import type { BookListenTrack } from './bookListenIndex';

export function bookListenMetadata(title: string, origin: string): MediaMetadataInit {
  return { title, artist: 'YZ English', album: '《海外生活锦囊》第一册同步音频',
    artwork: [{ src: new URL('/yz-english-logo.png', origin).href, type: 'image/png' }] };
}

export interface ListenState { index: number; playing: boolean; loading: boolean; time: number; duration: number; error: string }
interface Options {
  tracks: readonly BookListenTrack[];
  allowed: () => boolean;
  sign: (track: BookListenTrack) => Promise<string>;
  change: (state: ListenState) => void;
  locked: () => void;
  session?: MediaSession;
  metadata?: (title: string) => MediaMetadata;
  visibility?: EventTarget;
  page?: EventTarget;
}

// A single native audio element, independent of lesson video/split playback.
export class BookListenPlayer {
  state: ListenState = { index: 0, playing: false, loading: false, time: 0, duration: 0, error: '' };
  loop = false;
  rate = 1;
  private generation = 0;
  private disposed = false;
  private readyIndex = -1;
  private urls = new Map<number, { url: string; until: number }>();
  private pending = new Map<number, Promise<string>>();
  private listeners: Array<[string, EventListener]> = [];
  private lifecycleDisposers: Array<() => void> = [];

  constructor(private audio: HTMLAudioElement, private options: Options) {
    const on = (name: string, handler: () => void) => {
      this.listeners.push([name, handler]); audio.addEventListener(name, handler);
    };
    on('play', () => { this.update({ playing: true, loading: false }); this.refreshSession(); });
    on('pause', () => { this.update({ playing: false }); this.sessionState('paused'); });
    on('waiting', () => this.update({ loading: true }));
    on('playing', () => { this.update({ loading: false }); this.refreshSession(); });
    on('canplay', () => this.update({ loading: false }));
    on('timeupdate', () => {
      this.update({ time: audio.currentTime });
      this.position();
      // Refresh the upcoming signed URL near the end, including after a long pause.
      if (audio.duration - audio.currentTime < 30) this.prepareNext();
    });
    const duration = () => this.update({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
    on('loadedmetadata', () => { duration(); this.refreshSession(); }); on('durationchange', duration);
    on('ended', () => {
      this.update({ playing: false, loading: false });
      if (this.loop) { audio.currentTime = 0; void this.toggle(); }
      else if (this.state.index < options.tracks.length - 1 && this.canAccess(this.state.index + 1)) void this.select(this.state.index + 1);
      else { this.update({ loading: false }); this.sessionState('paused'); }
    });
    on('error', () => {
      if (!audio.getAttribute('src')) return;
      this.readyIndex = -1;
      this.urls.delete(this.state.index);
      this.update({ playing: false, loading: false, error: '音频加载失败，请点播放重试。' });
    });
    this.action('play', () => { if (!this.state.playing) void this.toggle(); });
    this.action('pause', () => this.pause());
    this.action('previoustrack', () => { void this.select(this.state.index - 1); });
    this.action('nexttrack', () => { void this.select(this.state.index + 1); });
    // Republish after mobile browsers suspend/resume the page or rebuild Now Playing.
    const restore = () => this.refreshSession();
    for (const [target, event] of [[options.visibility, 'visibilitychange'], [options.page, 'pageshow']] as const) {
      target?.addEventListener(event, restore);
      this.lifecycleDisposers.push(() => target?.removeEventListener(event, restore));
    }
  }

  private publishMetadata() {
    if (this.options.session && this.options.metadata) this.options.session.metadata = this.options.metadata(this.options.tracks[this.state.index].title);
  }
  private refreshSession() {
    if (this.disposed || this.readyIndex !== this.state.index) return;
    this.publishMetadata();
    this.sessionState(this.audio.paused ? 'paused' : 'playing');
    this.position();
  }

  private action(name: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    try { this.options.session?.setActionHandler(name, handler); } catch { /* Optional platform API. */ }
  }
  private sessionState(value: MediaSessionPlaybackState) {
    if (this.options.session) this.options.session.playbackState = value;
  }
  private position() {
    const { duration, currentTime, playbackRate } = this.audio;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try { this.options.session?.setPositionState?.({ duration, position: Math.min(currentTime, duration), playbackRate }); } catch { /* Optional. */ }
  }
  private update(patch: Partial<ListenState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch }; this.options.change(this.state);
  }
  private canAccess(index = this.state.index) {
    return this.options.tracks[index]?.bookNo === 1 || this.options.allowed();
  }
  refreshAccess() { if (!this.canAccess()) this.stop(); }
  private checkAccess(index = this.state.index) {
    if (this.disposed) return false;
    if (this.canAccess(index)) return true;
    this.stop(); this.options.locked(); return false;
  }
  private getUrl(index: number): string | Promise<string> {
    const cached = this.urls.get(index);
    if (cached && cached.until > Date.now() + 10_000) return cached.url;
    const pending = this.pending.get(index);
    if (pending) return pending;
    const request = this.options.sign(this.options.tracks[index]).then(url => {
      // Never reuse an expired OSS URL (support both signature versions).
      const params = new URL(url, 'https://local.invalid').searchParams;
      const date = params.get('x-oss-date');
      const signedAt = date && /^\d{8}T\d{6}Z$/.test(date)
        ? Date.parse(`${date.slice(0,4)}-${date.slice(4,6)}-${date.slice(6,8)}T${date.slice(9,11)}:${date.slice(11,13)}:${date.slice(13,15)}Z`) : NaN;
      const expiry = Number(params.get('Expires')) * 1000
        || signedAt + Number(params.get('x-oss-expires')) * 1000;
      if (!this.disposed) this.urls.set(index, { url, until: Math.min(expiry || Infinity, Date.now() + 4 * 60_000) });
      return url;
    }).finally(() => this.pending.delete(index));
    this.pending.set(index, request); return request;
  }
  private prepareNext() {
    const index = this.state.index + 1;
    if (index >= this.options.tracks.length || !this.canAccess(index) || this.disposed) return;
    // Signing ahead allows ended to set src + play synchronously while locked.
    void Promise.resolve(this.getUrl(index)).catch(() => { /* A foreground attempt reports errors. */ });
  }
  private async play(generation: number) {
    try {
      this.audio.playbackRate = this.rate;
      await this.audio.play();
    } catch (error) { this.failure(error, generation); }
  }
  private failure(error: unknown, generation: number) {
    if (generation !== this.generation || this.disposed) return;
    if (error instanceof Error && error.name === 'AbortError') return;
    const code = (error as { code?: string })?.code;
    this.update({ playing: false, loading: false, error: code === 'membership_required' ? '' : '暂时无法播放，请点播放重试。' });
    if (code === 'membership_required' || code === 'session_limit_reached') { this.stop(); this.options.locked(); }
  }

  // QR navigation selects a lesson without signing, unlocking or starting audio.
  // The next explicit play uses the normal membership check and signed URL flow.
  cue(index: number) {
    if (this.disposed || index < 0 || index >= this.options.tracks.length) return;
    ++this.generation;
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.readyIndex = -1;
    this.update({ index, playing: false, loading: false, time: 0, duration: 0, error: '' });
    this.publishMetadata();
    this.sessionState('none');
  }

  async select(index: number) {
    if (index < 0 || index >= this.options.tracks.length || !this.checkAccess(index)) return;
    const generation = ++this.generation;
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.readyIndex = -1;
    this.update({ index, playing: false, loading: true, time: 0, duration: 0, error: '' });
    try {
      const candidate = this.getUrl(index);
      const url = typeof candidate === 'string' ? candidate : await candidate;
      if (generation !== this.generation || !this.checkAccess(index)) return;
      this.audio.src = url; this.readyIndex = index;
      this.publishMetadata();
      void this.play(generation);
      this.prepareNext();
    } catch (error) { this.failure(error, generation); }
  }
  async toggle() {
    if (!this.checkAccess()) return;
    if (this.state.playing || this.state.loading) { this.pause(); return; }
    if (this.readyIndex !== this.state.index) { await this.select(this.state.index); return; }
    if (this.audio.ended) this.audio.currentTime = 0;
    this.update({ error: '', loading: true });
    void this.play(++this.generation); this.prepareNext();
  }
  pause() { ++this.generation; this.audio.pause(); this.update({ playing: false, loading: false }); }
  seek(time: number) {
    if (this.readyIndex < 0 || !Number.isFinite(this.audio.duration)) return;
    this.audio.currentTime = Math.max(0, Math.min(time, this.audio.duration));
    this.update({ time: this.audio.currentTime }); this.position();
  }
  setRate(rate: number) { this.rate = rate; this.audio.playbackRate = rate; this.position(); }
  stop() {
    this.pause(); this.readyIndex = -1; this.urls.clear();
    this.audio.removeAttribute('src'); this.audio.load(); this.sessionState('none');
    this.update({ time: 0, duration: 0 });
  }
  destroy() {
    this.stop(); this.disposed = true;
    for (const [event, handler] of this.listeners) this.audio.removeEventListener(event, handler);
    for (const dispose of this.lifecycleDisposers) dispose();
    for (const action of ['play', 'pause', 'previoustrack', 'nexttrack'] as MediaSessionAction[]) this.action(action, null);
    if (this.options.session) { this.options.session.metadata = null; try { this.options.session.setPositionState?.(); } catch { /* Optional. */ } }
  }
}
