import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Maximize, Minimize, Pause, Play } from 'lucide-react';
import type { SplitPlayer } from '@/lib/split-player';
import '@/styles/scene-video-controls.css';

export function formatVideoTime(seconds: number) {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

type FullscreenFrame = HTMLDivElement & { webkitRequestFullscreen?: () => void | Promise<void> };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void | Promise<void> };

// Presentation only: all transport commands are provided by the scene page.
// Never play/unmute the video here; the existing player owns the master clock.
export function SceneVideoControls({ player, frameRef, onToggle, onSeek }: {
  player: SplitPlayer;
  frameRef: RefObject<HTMLDivElement | null>;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
}) {
  const read = () => ({ paused: player.paused, time: player.currentTime, duration: player.duration });
  const [playback, setPlayback] = useState(read);
  const [visible, setVisible] = useState(true);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [webFullscreen, setWebFullscreen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedRef = useRef(playback.paused);
  const dragging = useRef(false);
  const keyboardInteraction = useRef(false);
  pausedRef.current = playback.paused;

  const reveal = useCallback(() => {
    setVisible(true);
    if (hideTimer.current !== null) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    if (pausedRef.current || dragging.current) return;
    hideTimer.current = setTimeout(() => {
      const keyboardFocus = keyboardInteraction.current && barRef.current?.contains(document.activeElement);
      if (!pausedRef.current && !dragging.current && !keyboardFocus) setVisible(false);
    }, 2500);
  }, []);

  useEffect(() => {
    const update = () => {
      const next = read();
      setPlayback(previous => previous.paused === next.paused && previous.time === next.time && previous.duration === next.duration ? previous : next);
    };
    const unsubscribe = player.on(update);
    // Metadata may arrive while paused, before the engine emits a time event.
    // Read duration from the master clock, never from the picture's clock.
    const video = frameRef.current?.querySelector('video');
    const media = [player.audio, video].filter((item): item is HTMLMediaElement => Boolean(item));
    for (const item of media) {
      item.addEventListener('loadedmetadata', update);
      item.addEventListener('durationchange', update);
    }
    update();
    return () => {
      unsubscribe();
      for (const item of media) {
        item.removeEventListener('loadedmetadata', update);
        item.removeEventListener('durationchange', update);
      }
    };
  }, [player, frameRef]);

  useEffect(() => {
    reveal();
    return () => { if (hideTimer.current !== null) clearTimeout(hideTimer.current); };
  }, [playback.paused, reveal]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const pointerActivity = () => { keyboardInteraction.current = false; reveal(); };
    const keyActivity = () => { keyboardInteraction.current = true; reveal(); };
    for (const name of ['pointerenter', 'pointermove', 'pointerdown']) frame.addEventListener(name, pointerActivity);
    frame.addEventListener('keydown', keyActivity);
    frame.addEventListener('focusin', reveal);
    frame.addEventListener('focusout', reveal);
    return () => {
      for (const name of ['pointerenter', 'pointermove', 'pointerdown']) frame.removeEventListener(name, pointerActivity);
      frame.removeEventListener('keydown', keyActivity);
      frame.removeEventListener('focusin', reveal);
      frame.removeEventListener('focusout', reveal);
    };
  }, [frameRef, reveal]);

  useEffect(() => {
    const doc = document as FullscreenDocument;
    const update = () => setFullscreen((doc.fullscreenElement ?? doc.webkitFullscreenElement) === frameRef.current);
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    return () => {
      document.removeEventListener('fullscreenchange', update);
      document.removeEventListener('webkitfullscreenchange', update);
    };
  }, [frameRef]);

  useEffect(() => {
    if (!webFullscreen) return;
    const frame = frameRef.current;
    const overflow = document.body.style.overflow;
    frame?.classList.add('is-web-fullscreen');
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setWebFullscreen(false); };
    document.addEventListener('keydown', escape);
    return () => {
      frame?.classList.remove('is-web-fullscreen');
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', escape);
    };
  }, [webFullscreen, frameRef]);

  async function toggleFullscreen() {
    reveal();
    const frame = frameRef.current as FullscreenFrame | null;
    const doc = document as FullscreenDocument;
    if (!frame) return;
    if (webFullscreen) { setWebFullscreen(false); return; }
    if (doc.fullscreenElement === frame || doc.webkitFullscreenElement === frame) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch { /* The browser may already have exited fullscreen. */ }
      return;
    }
    try {
      if (frame.requestFullscreen) { await frame.requestFullscreen(); return; }
      if (frame.webkitRequestFullscreen) { await frame.webkitRequestFullscreen(); return; }
    } catch { /* iPhone may not support element fullscreen; retain our UI below. */ }
    // Native video fullscreen would expose controls for the silent picture,
    // so the fallback expands the whole web player without changing audio.
    setWebFullscreen(true);
  }

  function finishDrag() {
    dragging.current = false;
    setPreviewTime(null);
    reveal();
  }

  const duration = Number.isFinite(playback.duration) ? Math.max(0, playback.duration) : 0;
  const time = Math.min(duration || Infinity, Math.max(0, previewTime ?? playback.time));
  const shown = playback.paused || visible;
  const expanded = fullscreen || webFullscreen;

  return <div className="scene-transport" data-controls-visible={shown}>
    <button type="button" className="scene-transport-surface" aria-label={playback.paused ? '点击画面播放整集' : '点击画面暂停播放'}
      onClick={() => { reveal(); onToggle(); }}>
      {playback.paused && <span className="scene-transport-center" aria-hidden="true"><Play size={22} fill="currentColor" strokeWidth={0} /></span>}
    </button>
    <div ref={barRef} className={`scene-transport-bar ${shown ? 'is-visible' : ''}`} aria-hidden={!shown}>
      <button type="button" className="scene-transport-button" aria-label={playback.paused ? '播放整集' : '暂停播放'} tabIndex={shown ? 0 : -1}
        onClick={() => { reveal(); onToggle(); }}>
        {playback.paused ? <Play size={20} fill="currentColor" strokeWidth={0} /> : <Pause size={20} fill="currentColor" strokeWidth={0} />}
      </button>
      <span className="scene-transport-time">{formatVideoTime(time)} / {formatVideoTime(duration)}</span>
      <input type="range" className="scene-transport-progress" aria-label="整集播放进度" aria-valuetext={`${formatVideoTime(time)} / ${formatVideoTime(duration)}`}
        min={0} max={duration || 0} step={0.1} value={duration ? time : 0} disabled={!duration} tabIndex={shown ? 0 : -1}
        style={{ '--scene-played': `${duration ? time / duration * 100 : 0}%` } as CSSProperties}
        onPointerDown={event => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); reveal(); }}
        onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
        onChange={event => {
          const next = Math.max(0, Math.min(duration, Number(event.target.value)));
          if (!Number.isFinite(next)) return;
          if (dragging.current) setPreviewTime(next);
          onSeek(next);
          reveal();
        }} />
      <button type="button" className="scene-transport-button" aria-label={expanded ? '退出全屏' : '全屏播放'} tabIndex={shown ? 0 : -1} onClick={() => { void toggleFullscreen(); }}>
        {expanded ? <Minimize size={20} /> : <Maximize size={20} />}
      </button>
    </div>
  </div>;
}
