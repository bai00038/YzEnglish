import { useSyncExternalStore } from "react";
import { loadKitAudioIndex, loadKitClipsIndex, normalizeKitText, type KitOccurrence } from "./kit";
import { fetchEpisodeDetail, fetchManifestScenes } from "./oss-content";
import { requestProtectedAssetUrl, SECURE_MEMBERSHIP_ENABLED } from "./membership";
import { connectTtsBoost } from './tts-volume';

let activeVideo: HTMLVideoElement | null = null;
let player: HTMLAudioElement | null = null;
let boostContext: AudioContext | null = null;
let mobileRequest: AbortController | null = null;
let disconnectBoost: (() => void) | null = null;

async function prepareTtsBoost() {
  try {
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return undefined;
    boostContext ??= new Context();
    // Called synchronously from the user's tap, before any data fetch.
    if (boostContext.state !== 'running') await boostContext.resume();
    return boostContext.state === 'running' ? boostContext : undefined;
  } catch { return undefined; } // Unsupported browsers retain normal playback.
}
let frame: number | null = null;
let request = 0;
let snapshot = { id: "", loading: false, error: "" };
const subscribers = new Set<() => void>();

function update(id = "", loading = false, error = "") {
  snapshot = { id, loading, error };
  subscribers.forEach(listener => listener());
}

export function stopKitAudio() {
  request += 1;
  activeVideo?.pause();
  activeVideo = null;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  mobileRequest?.abort();
  mobileRequest = null;
  disconnectBoost?.();
  disconnectBoost = null;
  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
  player = null;
  update();
}

// A later tap (including TTS) supersedes any pending source change.
export function kitPlaybackIntent() {
  const token = request;
  return () => token === request;
}

export function playKitVideo(video: HTMLVideoElement, onFailure: () => void) {
  stopKitAudio();
  // The detail player's muted follower must never leak into feed clips:
  // explicitly unmute before every play.
  video.muted = false;
  video.volume = 1;
  activeVideo = video;
  const current = kitPlaybackIntent();
  const attempt = (retries: number) => {
    video.muted = false;
    video.volume = 1;
    void video.play().catch(error => {
      if (!current() || !video.isConnected) return;
      // Rapid prev/next can interrupt the play promise (AbortError) or
      // momentarily lose the gesture allowance; retry briefly instead of
      // leaving the clip silently paused.
      if ((error.name === 'AbortError' || error.name === 'NotAllowedError') && retries > 0) {
        window.setTimeout(() => { if (current() && video.isConnected && video.paused) attempt(retries - 1); }, 250);
        return;
      }
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') onFailure();
    });
  };
  attempt(2);
}

function startRequest(id: string, interruptMedia = true) {
  const toggleOff = snapshot.id === id && !snapshot.error;
  stopKitAudio();
  if (toggleOff) return null;
  if (interruptMedia) document.querySelectorAll<HTMLMediaElement>("video, audio").forEach(media => media.pause());
  update(id, true);
  return request;
}

export interface ExampleControls { rate: number; loop: boolean; onEnded?: () => void }
export function syncExampleControls(controls: ExampleControls) {
  if (player && snapshot.id.startsWith("source:")) player.playbackRate = controls.rate;
}

async function playAudio(id: string, token: number, url: string, start = 0, end?: number, context?: AudioContext, controls?: ExampleControls) {
  if (request !== token) return;
  const audio = new Audio();
  player = audio;
  if (controls) audio.playbackRate = controls.rate;
  audio.preload = "auto";
  audio.onwaiting = () => { if (request === token) update(id, true); };
  audio.onplaying = () => { if (request === token) update(id); };
  if (context) {
    audio.crossOrigin = 'anonymous';
    try { disconnectBoost = connectTtsBoost(context, audio); }
    catch { await playAudio(id, token, url, start, end); return; }
  }
  const finish = () => {
    if (request !== token) return;
    if (!controls?.loop) { stopKitAudio(); controls?.onEnded?.(); return; }
    if (frame !== null) cancelAnimationFrame(frame);
    audio.currentTime = start;
    void audio.play().catch(() => { if (request === token) stopKitAudio(); });
    if (end !== undefined) frame = requestAnimationFrame(checkEnd);
  };
  const checkEnd = () => {
    if (request !== token || end === undefined) return;
    if (audio.currentTime >= end) finish();
    else frame = requestAnimationFrame(checkEnd);
  };
  audio.onended = finish;
  audio.onerror = () => {
    if (request !== token) return;
    if (context) {
      // If a future audio host lacks CORS, retry once with native playback.
      disconnectBoost?.(); disconnectBoost = null;
      audio.onerror = null;
      void playAudio(id, token, url, start, end);
      return;
    }
    stopKitAudio();
    update(id, false, "音频暂时无法播放，请重试");
  };
  const checkBoundary = () => {
    if (request === token && end !== undefined && audio.currentTime >= end) finish();
  };
  audio.ontimeupdate = checkBoundary;
  audio.onloadedmetadata = () => {
    if (request !== token) return;
    const begin = async () => {
      if (request !== token) return;
      try {
        await audio.play();
        if (request !== token) return;
        update(id);
        if (end !== undefined) checkEnd();
      } catch {
        if (request !== token) return;
        stopKitAudio();
        update(id, false, "播放未成功，请再次点击");
      }
    };
    if (start > 0) {
      audio.addEventListener("seeked", () => { void begin(); }, { once: true });
      audio.currentTime = start;
    } else {
      void begin();
    }
  };
  audio.src = url;
}

// Play real silence through the same output path as the first syllable.
// Waiting on a timer alone would leave the phone's audio output idle.
async function playMobilePhrase(id: string, token: number, url: string, context: AudioContext) {
  const controller = new AbortController();
  mobileRequest = controller;
  const response = await fetch(url, { signal: controller.signal });
  if (!response.ok) throw new Error('Phrase unavailable');
  const decoded = await context.decodeAudioData(await response.arrayBuffer());
  if (request !== token) return;
  const lead = Math.round(decoded.sampleRate * 0.15);
  const tail = Math.round(decoded.sampleRate * 0.03); // Allow the limiter to drain.
  const padded = context.createBuffer(decoded.numberOfChannels, lead + decoded.length + tail, decoded.sampleRate);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    padded.getChannelData(channel).set(decoded.getChannelData(channel), lead);
  }
  const source = context.createBufferSource();
  source.buffer = padded;
  const disconnect = connectTtsBoost(context, source);
  source.onended = () => { if (request === token) stopKitAudio(); };
  disconnectBoost = () => {
    source.onended = null;
    disconnect();
  };
  source.start();
  update(id);
}

export async function playKitTts(text: string, audioUrl?: string | null, options?: { boost?: boolean; interruptMedia?: boolean }) {
  const id = `tts:${normalizeKitText(text)}`;
  const token = startRequest(id, options?.interruptMedia);
  if (token === null) return;
  const context = options?.boost ? prepareTtsBoost() : Promise.resolve(undefined);
  try {
    const index = await loadKitAudioIndex();
    audioUrl = index[normalizeKitText(text)]?.audioUrl ?? audioUrl;
    if (!audioUrl) throw new Error("短语发音制作中");
    const output = await context;
    if (request !== token) return;
    if (output && window.matchMedia('(max-width: 768px), (pointer: coarse)').matches) {
      try {
        await playMobilePhrase(id, token, audioUrl, output);
        return;
      } catch {
        if (request !== token) return;
        disconnectBoost?.();
        disconnectBoost = null;
        // Retain streaming playback for unsupported formats or blocked fetches.
      }
    }
    await playAudio(id, token, audioUrl, 0, undefined, output);
  } catch (error) {
    if (request === token) update(id, false, error instanceof Error ? error.message : "发音加载失败");
  }
}

export async function playKitExample(occurrence: KitOccurrence, options?: { interruptMedia?: boolean; controls?: ExampleControls }) {
  if (occurrence.anchor_start === null) return;
  const id = `source:${occurrence.sceneId}:${occurrence.anchor_start}`;
  const token = startRequest(id, options?.interruptMedia);
  if (token === null) return;
  try {
    const clips = await loadKitClipsIndex();
    const clipUrl = clips[`${occurrence.sceneId}@${occurrence.anchor_start.toFixed(2)}`]?.audioUrl;
    if (clipUrl) { await playAudio(id, token, clipUrl, 0, undefined, undefined, options?.controls); return; }
  } catch { /* no clip index or clip missing: fall through to the video seek path */ }
  try {
    const entries = await fetchManifestScenes();
    const entry = entries.find(scene => scene.externalId === occurrence.sceneId);
    if (!entry?.video_url) throw new Error("这集的原声暂未就绪");
    const scene = await fetchEpisodeDetail(entry);
    const start = occurrence.anchor_start;
    const ranges = [
      ...(scene.content?.dialogue ?? []).map(line => ({ start: line.start, end: line.end })),
      ...(scene.subtitleCues ?? []).map(cue => ({ start: cue.start, end: cue.end })),
    ].filter((range): range is { start: number; end: number } =>
      typeof range.start === "number" && typeof range.end === "number" && range.end > range.start);
    const range = ranges.find(item => Math.abs(item.start - start) < 0.04)
      ?? ranges.find(item => item.start <= start && item.end > start);
    if (!range) throw new Error("这句的播放结束时间暂未就绪");
    let url = entry.video_url;
    if (SECURE_MEMBERSHIP_ENABLED) {
      url = await requestProtectedAssetUrl(occurrence.sceneId, url);
    }
    await playAudio(id, token, url, start, range.end, undefined, options?.controls);
  } catch (error) {
    if (request === token) update(id, false, error instanceof Error ? error.message : "原声加载失败");
  }
}

export function useKitAudio() {
  return useSyncExternalStore(
    listener => { subscribers.add(listener); return () => { subscribers.delete(listener); }; },
    () => snapshot,
  );
}
