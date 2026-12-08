import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { LockKeyhole, Play, Search, SkipBack, SkipForward } from 'lucide-react';
import { PageHeading } from '@/app/components/PageHeading';
import { ListenMediaDiagnostics } from '@/app/components/ListenMediaDiagnostics';
import { LoopToggle } from '@/app/components/LoopToggle';
import { ListenUnlockModal } from '@/app/components/ListenUnlockModal';
import { EmptyState, LoadingState } from '@/app/components/DataState';
import { fetchManifestScenes } from '@/data/oss-content';
import { useAsyncData } from '@/data/useAsyncData';
import { requestProtectedAssetUrl, useMembershipAccess } from '@/data/membership';
import { bookAudioPath, bookListenEpisode, filterBookListenTracks, resolveBookListenTracks } from '@/data/bookListenIndex';
import { BookListenPlayer, bookListenMetadata, type ListenState } from '@/data/book-listen-player';
import '@/styles/listen.css';

const fetchTracks = async () => resolveBookListenTracks(await fetchManifestScenes());
const rates = [0.8, 1, 1.2];
function clock(seconds: number) {
  const time = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;
}

export function ListenPage() {
  const { search } = useLocation();
  const [retry, setRetry] = useState(0);
  const { data: tracks, loading, error } = useAsyncData(fetchTracks, [retry]);
  const { isUnlocked } = useMembershipAccess();
  const unlocked = useRef(isUnlocked); unlocked.current = isUnlocked;
  const audio = useRef<HTMLAudioElement>(null);
  const player = useRef<BookListenPlayer | null>(null);
  const playerCard = useRef<HTMLElement>(null);
  const rows = useRef(new Map<number, HTMLButtonElement>());
  const [state, setState] = useState<ListenState>({ index: 0, playing: false, loading: false, time: 0, duration: 0, error: '' });
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [loop, setLoop] = useState(false);
  const [rate, setRate] = useState(1);
  const [scrub, setScrub] = useState<number | null>(null);

  useEffect(() => {
    if (!audio.current || !tracks) return;
    const controller = new BookListenPlayer(audio.current, {
      tracks, allowed: () => unlocked.current,
      sign: track => requestProtectedAssetUrl(track.sceneId, bookAudioPath(track.sceneId)),
      change: setState, locked: () => setModalOpen(true),
      session: navigator.mediaSession,
      metadata: typeof MediaMetadata === 'undefined' ? undefined : title => new MediaMetadata(bookListenMetadata(title, window.location.origin)),
      visibility: document, page: window,
    });
    player.current = controller;
    return () => { controller.destroy(); player.current = null; };
  }, [tracks]);
  useEffect(() => {
    if (!tracks || !player.current) return;
    const bookNo = bookListenEpisode(search);
    player.current.cue((bookNo ?? 1) - 1);
    setQuery('');
    const frame = requestAnimationFrame(() => {
      const row = bookNo && rows.current.get(bookNo);
      const top = row ? window.scrollY + row.getBoundingClientRect().top - (playerCard.current?.offsetHeight ?? 0) - 28 : 0;
      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [tracks, search]);
  useEffect(() => { if (!isUnlocked) player.current?.refreshAccess(); }, [isUnlocked]);
  useEffect(() => { setScrub(null); }, [state.index]);

  const current = tracks?.[state.index];
  const visible = filterBookListenTracks(tracks ?? [], query);
  const parts = [...new Set(visible.map(track => track.part))];
  const select = (index: number) => { setScrub(null); void player.current?.select(index); };
  const seek = () => { if (scrub !== null) player.current?.seek(scrub); setScrub(null); };

  return <div className="listen-page">
    <header className="listen-heading">
      <div className="listen-brand-row">
        <img className="listen-brand-logo" src="/yz-english-lockup-v1.png" alt="YZ English" width={575} height={179} />
        <span className="listen-brand-divider" aria-hidden="true" />
        <PageHeading className="listen-title">听</PageHeading>
      </div>
      <p>《海外生活锦囊》第一册同步音频</p>
    </header>
    <label className="listen-search">
      <Search size={18} aria-hidden="true" />
      <input type="search" aria-label="按目录编号或标题搜索" placeholder="输入目录编号或标题" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <audio ref={audio} preload="metadata" className="listen-audio" />
    {loading ? <LoadingState label="正在加载音频目录…" /> : error ? <div className="listen-error" role="alert">
      <p>音频目录暂时无法加载，请稍后重试。</p><button onClick={() => setRetry(value => value + 1)}>重新加载</button>
    </div> : current ? <>
      <section ref={playerCard} className="listen-player" aria-label="音频播放器" aria-busy={state.loading}>
        <div className="listen-player-heading">
          <div className="listen-player-heading-text">
            <p className="listen-player-part">{current.part} · 第 {current.bookNo} 集</p>
            <h2>{current.title}</h2>
          </div>
          <div className="listen-record" data-playing={state.playing && !state.loading}>
            <img src="/yz-english-logo.png" alt="YZ English" width={32} height={32} draggable={false} />
          </div>
        </div>
        <input className="listen-progress" type="range" aria-label="播放进度" min={0} max={state.duration || 1} step={0.1}
          value={scrub ?? state.time} disabled={!state.duration}
          style={{ '--listen-progress': `${state.duration ? (scrub ?? state.time) / state.duration * 100 : 0}%` } as React.CSSProperties}
          onChange={event => { const time = Number(event.target.value); setScrub(time); player.current?.seek(time); }}
          onPointerUp={seek} onKeyUp={seek} onBlur={seek} />
        <p className="listen-time"><span>{clock(scrub ?? state.time)}</span><span>{state.duration ? clock(state.duration) : current.duration}</span></p>
        <div className="listen-controls">
          <button className="listen-skip" aria-label="上一集" disabled={state.index === 0} onClick={() => select(state.index - 1)}><SkipBack size={21} fill="currentColor" /></button>
          <button className="listen-play" aria-label={state.playing || state.loading ? '暂停' : '播放'} onClick={() => void player.current?.toggle()}>
            {state.loading ? <span className="listen-loading" aria-hidden="true" /> : state.playing ? <svg width={25} height={25} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11" /></svg> : <Play size={25} fill="currentColor" />}
          </button>
          <button className="listen-skip" aria-label="下一集" disabled={state.index === (tracks?.length ?? 0) - 1} onClick={() => select(state.index + 1)}><SkipForward size={21} fill="currentColor" /></button>
          <LoopToggle enabled={loop} onChange={value => { setLoop(value); if (player.current) player.current.loop = value; }} single inverse label="循环本集" className="listen-pill" />
          <button className="listen-pill" aria-label={`播放速度 ${rate.toFixed(1)} 倍，点击切换`} onClick={() => { const value = rates[(rates.indexOf(rate) + 1) % rates.length]; setRate(value); player.current?.setRate(value); }}>{rate.toFixed(1)}×</button>
        </div>
        {state.error && <p role="alert" className="listen-player-error">{state.error}</p>}
      </section>
      <div className="listen-directory" aria-label="第一册音频目录">
        {!visible.length ? <EmptyState title="没有找到对应集数" subtitle="试试其他目录编号或标题关键词" /> : parts.map(part => <section key={part} className="listen-part">
          <h2>{part}</h2>
          <ol>{visible.filter(track => track.part === part).map(track => {
            const active = current.bookNo === track.bookNo;
            const locked = track.bookNo !== 1 && !isUnlocked;
            return <li key={track.bookNo}><button ref={element => { if (element) rows.current.set(track.bookNo, element); else rows.current.delete(track.bookNo); }} className={`listen-row${active ? ' is-current' : ''}`} aria-current={active ? 'true' : undefined}
              aria-label={`第 ${track.bookNo} 集，${track.title}，${track.duration}`} onClick={() => select(track.bookNo - 1)}>
              <span className="listen-number">{track.bookNo}</span><span className="listen-row-title">{track.title}</span>
              {active && state.playing && <span className="listen-equalizer" aria-label="正在播放"><i /><i /><i /></span>}
              {track.bookNo === 1 ? <span className="listen-free-label">免费听</span> : locked ? <LockKeyhole size={14} className="listen-row-lock" aria-label="会员解锁后可听" /> : null}
              <span className="listen-row-duration">{track.duration}</span>
            </button></li>;
          })}</ol>
        </section>)}
      </div>
    </> : null}
    {current && new URLSearchParams(search).get('debug') === 'media' && <ListenMediaDiagnostics audioRef={audio} expectedTitle={current.title} />}
    <ListenUnlockModal open={modalOpen} onOpenChange={setModalOpen} />
  </div>;
}
