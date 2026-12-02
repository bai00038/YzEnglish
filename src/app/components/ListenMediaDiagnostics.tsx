import { useEffect, useRef, useState, type RefObject } from 'react';

// Opt-in, on-device diagnostics. Never include media URLs, signatures, cookies or membership data.
export function ListenMediaDiagnostics({ audioRef, expectedTitle }: {
  audioRef: RefObject<HTMLAudioElement | null>; expectedTitle: string;
}) {
  const expected = useRef(expectedTitle); expected.current = expectedTitle;
  const history = useRef<string[]>([]);
  const [rows, setRows] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const capture = useRef<(event: string) => void>(() => {});
  const header = `听 · 锁屏诊断 v20261201-1\n${navigator.userAgent}\n安全页面：${window.isSecureContext ? '是' : '否'}`;

  useEffect(() => {
    const collect = (event: string) => {
      const audio = audioRef.current;
      const session = navigator.mediaSession;
      let path = '';
      try { path = session?.metadata?.artwork?.[0]?.src ? new URL(session.metadata.artwork[0].src, location.origin).pathname : ''; } catch { path = '地址无效'; }
      const sample = [
        `${new Date().toLocaleTimeString()} ${event} / ${document.visibilityState}`,
        `预期标题：${expected.current}`,
        `媒体 API：${session ? '有' : '无'}；Metadata 构造器：${typeof MediaMetadata}`,
        `实际上报标题：${session?.metadata?.title || '（空）'}`,
        `艺术家：${session?.metadata?.artist || '（空）'}；封面：${path || '（空）'}`,
        `系统播放状态：${session?.playbackState ?? '不支持'}`,
        `音频：${audio?.paused ? '暂停' : '播放'}；readyState=${audio?.readyState ?? '-'}；时间=${Math.floor(audio?.currentTime || 0)}；错误=${audio?.error?.code ?? '无'}`,
      ].join('\n');
      history.current = [...history.current, sample].slice(-16);
      setRows(history.current);
    };
    capture.current = collect;
    collect('打开诊断');
    const cleanup: Array<() => void> = [];
    const on = (target: EventTarget | null, event: string, label: string, capturePhase = false) => {
      const listener = () => collect(label);
      target?.addEventListener(event, listener, capturePhase);
      cleanup.push(() => target?.removeEventListener(event, listener, capturePhase));
    };
    // Capture the state before the player's existing visibility recovery runs.
    on(document, 'visibilitychange', '切换前后台（同步前）', true);
    on(window, 'pageshow', '返回页面（同步前）', true);
    for (const event of ['loadedmetadata', 'playing', 'pause', 'ended', 'error']) on(audioRef.current, event, event);
    const image = new Image();
    image.onload = () => collect(`logo 可读取 ${image.naturalWidth}×${image.naturalHeight}`);
    image.onerror = () => collect('logo 读取失败');
    image.src = '/yz-english-logo.png';
    return () => { cleanup.forEach(dispose => dispose()); image.onload = null; image.onerror = null; };
  }, [audioRef]);

  return <section className="listen-diagnostics" aria-label="锁屏诊断">
    <h2>锁屏诊断</h2>
    <p>播放 → 锁屏约 10 秒 → 返回此页 → 复制诊断。</p>
    <button type="button" onClick={async () => {
      capture.current('复制时');
      try { await navigator.clipboard.writeText(`${header}\n\n${history.current.join('\n\n')}`); setCopied(true); }
      catch { setCopied(false); }
    }}>{copied ? '已复制诊断' : '复制诊断'}</button>
    <textarea aria-label="诊断内容" readOnly value={`${header}\n\n${rows.join('\n\n')}`} />
  </section>;
}
