import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { ChevronLeft, ChevronRight, LoaderCircle, LockKeyhole, Pause, Play, Volume2 } from 'lucide-react';
import { KitLearningActions } from './KitLearningActions';
import { PhraseAudioButton } from './PhraseAudioButton';
import type { KitEntry, KitOccurrence } from '@/data/kit';
import { createVideoBuffer, type VideoBuffer, type VideoExample } from '@/data/kit-video';
import { kitPlaybackIntent, playKitVideo, playKitExample, stopKitAudio, useKitAudio } from '@/data/kit-audio';
import { canAccessKitExample, canAccessKitSource } from '@/data/kit-access';
import { useMembershipAccess } from '@/data/membership';
import { MembershipUnlockModal } from './MembershipUnlockModal';
import '@/styles/kit.css';

export function KitPageLayout({ children, home = false, cardMode = false, className = '' }: { children: ReactNode; home?: boolean; cardMode?: boolean; className?: string }) {
  return <section className={`kit-page ${home ? 'kit-home' : cardMode ? 'kit-card-page' : ''} ${className}`}>{children}</section>;
}

export interface StudyExample {
  index: number;
  select: (index: number) => void;
}

interface VideoOptions {
  buffer?: VideoBuffer;
  nextCard?: KitOccurrence;
  autoPlayVideo?: boolean;
}

function ExampleBlock({ occurrence, feedUrl, buffer, nextSource, nextCard, autoPlayVideo, autoPlay, onRequireAccess, onRequireSourceAccess }: VideoOptions & {
  occurrence: KitOccurrence;
  feedUrl?: string;
  nextSource?: KitOccurrence;
  autoPlay?: () => boolean;
  onRequireSourceAccess: (occurrence: KitOccurrence) => boolean;
  onRequireAccess: (occurrence: KitOccurrence) => boolean;
}) {
  const en = useLocation().pathname.startsWith('/en');
  const audio = useKitAudio();
  // undefined reserves the video area until the index resolves; only null shows the quote.
  const [clip, setClip] = useState<(VideoExample & { src: string }) | null | undefined>(buffer ? undefined : null);
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const playOnLoad = useRef(autoPlay);
  const requested = useRef<(() => boolean) | undefined>(undefined);
  const playExample = () => {
    if (onRequireAccess(occurrence)) void playKitExample(occurrence);
  };
  useEffect(() => {
    if (!buffer) return;
    let cancelled = false;
    let localUrl: string | undefined;
    const intent = kitPlaybackIntent();
    void buffer.load(occurrence).then(result => {
      if (cancelled) return;
      if (!result) {
        setClip(null);
        if (playOnLoad.current?.()) void playKitExample(occurrence);
        return;
      }
      if (result.blob) localUrl = URL.createObjectURL(result.blob);
      if (autoPlayVideo) playOnLoad.current = intent;
      setClip({ url: result.url, text: result.text, src: localUrl ?? result.url });
    });
    return () => {
      cancelled = true;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [occurrence, buffer]);
  const fallback = () => {
    const retry = requested.current?.() || playOnLoad.current?.();
    playOnLoad.current = undefined;
    requested.current = undefined;
    setClip(null);
    if (retry && onRequireAccess(occurrence)) void playKitExample(occurrence);
  };
  const toggleVideo = () => {
    const media = video.current;
    if (!media || !onRequireAccess(occurrence)) return;
    if (!media.paused) { requested.current = undefined; media.pause(); return; }
    playKitVideo(media, fallback);
    requested.current = kitPlaybackIntent();
  };
  useEffect(() => {
    if (!clip || !video.current || !playOnLoad.current?.()) return;
    playOnLoad.current = undefined;
    toggleVideo();
  }, [clip]);
  const hasAnchor = occurrence.anchor_start !== null;
  const id = `source:${occurrence.sceneId}:${occurrence.anchor_start}`;
  const active = audio.id === id && !audio.error;
  return <div className={clip !== null ? 'kit-example has-video' : 'kit-example'}>
    {clip === undefined ? <div className="kit-video kit-video-loading" role="status" aria-label={en ? "Loading example" : "加载例句"}>
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
    </div> : clip ? <button type="button" className="kit-video" onClick={toggleVideo}
      aria-label={en ? (playing ? 'Pause clip' : 'Play clip') : (playing ? '暂停例句视频' : '播放例句视频')} aria-pressed={playing}>
      <video ref={video} playsInline preload="auto" src={clip.src} onError={fallback}
        onPlaying={() => {
          setPlaying(true);
          void buffer?.preload(clip.url, nextSource, nextCard);
        }}
        onPause={() => { requested.current = undefined; setPlaying(false); }}
        onEnded={() => { requested.current = undefined; setPlaying(false); }} />
      {!playing && <span className="kit-video-play"><Play size={20} fill="currentColor" aria-hidden="true" /></span>}
      <span className="kit-video-caption">{clip.text}</span>
    </button> : <>
    {hasAnchor && <button type="button" className="kit-original-audio"
      aria-label={en ? (active ? "Stop audio" : "Play audio") : (active ? "停止原声" : "播放原声")} title={en ? (active ? "Stop audio" : "Play / replay audio") : (active ? "停止原声" : "播放／重播原声")}
      aria-pressed={active} aria-busy={active && audio.loading} onClick={playExample}>
      {active && audio.loading ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : active ? <Pause size={17} fill="currentColor" strokeWidth={0} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
    </button>}
    <div className="kit-example-copy">
    {occurrence.contextLine && <p className="kit-context-line">{occurrence.contextLine}</p>}
    {hasAnchor ? <button type="button" className="kit-example-sentence kit-sentence-play"
      aria-label={en ? `${active ? "Stop audio" : "Play audio"}: ${occurrence.displayExample}` : `${active ? "停止原声" : "播放原声"}：${occurrence.displayExample}`}
      aria-pressed={active} onClick={playExample}>
      “{occurrence.displayExample}”
    </button> : <p className="kit-example-sentence">“{occurrence.displayExample}”</p>}
    </div>
    </>}
    <div className="kit-example-meta"><div className="kit-source-info">
      <span>{en ? "From" : "出自"} <b>{occurrence.sceneId}</b></span>{" "}
      {en
        ? occurrence.titleEn && <b className="kit-source-title">{occurrence.titleEn}</b>
        : <b className="kit-source-title">《{occurrence.titleZh}》</b>}
    </div>
      <div className="kit-source-links">
      {occurrence.slug && <Link to={`${en ? '/en' : ''}/scenes/${occurrence.slug}`} onClick={event => { if (!onRequireSourceAccess(occurrence)) event.preventDefault(); }}>{en ? "Study this scene" : "去学这集"} <ChevronRight size={13} /></Link>}
      {feedUrl && <Link to={feedUrl} onClick={() => stopKitAudio()}>{en ? "Immerse" : "沉浸刷"} <ChevronRight size={13} /></Link>}
      </div>
    </div>
    {clip === null && <p className="kit-tap-hint kit-original-status" role="status">
      {audio.id === id && audio.error
        ? audio.error
        : active ? (audio.loading ? (en ? "Loading audio…" : "正在加载原声…") : (en ? "Playing · tap the sentence or speaker to stop" : "原声播放中 · 点击句子或喇叭停止")) : ""}
    </p>}
  </div>;
}

export function EntryCard({ entry, studyExample, buffer, nextCard, autoPlayVideo, side = false, onNavigate, personalActions = true, onRequestUnlock, footerAction, headerAction, allowExampleAudio = false }: VideoOptions & { studyExample?: StudyExample; entry: KitEntry; side?: boolean; onNavigate?: () => void; personalActions?: boolean; onRequestUnlock?: () => void; footerAction?: ReactNode; headerAction?: ReactNode; allowExampleAudio?: boolean }) {
  const en = useLocation().pathname.startsWith('/en');
  const { isUnlocked } = useMembershipAccess();
  const [unlockOpen, setUnlockOpen] = useState(false);
  const requireExampleAccess = (occurrence: KitOccurrence) => {
    if (canAccessKitExample(occurrence, isUnlocked, allowExampleAudio)) return true;
    stopKitAudio(); setUnlockOpen(true); return false;
  };
  const requireSourceAccess = (occurrence: KitOccurrence) => {
    if (canAccessKitSource(occurrence, isUnlocked)) return true;
    stopKitAudio(); setUnlockOpen(true); return false;
  };
  useEffect(() => { if (isUnlocked) setUnlockOpen(false); }, [isUnlocked]);
  const [localIndex, setLocalIndex] = useState(0);
  const sourceIndex = studyExample && entry.occurrences[studyExample.index] ? studyExample.index : localIndex;
  const feedUrl = studyExample ? (en ? '/en/kit?' : '/kit?') + new URLSearchParams({
    mode: 'feed', q: entry.text.trim().replace(/[.?!…]+$/, ''), entry: `${entry.id}:${sourceIndex}`,
  }) : undefined;
  const touchStart = useRef<{ clientX: number; clientY: number } | null>(null);
  const occurrences = entry.occurrences;
  const autoPlay = useRef<(() => boolean) | undefined>(undefined);
  // Only the library supplies this entitlement after checking the full category order.
  const canShowVideo = (source: KitOccurrence) => !!buffer && !side && allowExampleAudio &&
    entry.kind !== 'word' && source.anchor_start != null;
  const source = occurrences[sourceIndex];
  const videoEnabled = canShowVideo(source);
  const sourceDotsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = sourceDotsRef.current;
    const selected = row?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (!row || !selected || side) return;
    row.scrollTo({ left: selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2 });
  }, [sourceIndex, side]);
  const moveSource = (next: number) => {
    const nextIndex = Math.max(0, Math.min(occurrences.length - 1, next));
    if (side || nextIndex === sourceIndex) return;
    stopKitAudio();
    if (studyExample) studyExample.select(nextIndex);
    else setLocalIndex(nextIndex);
    const nextSource = occurrences[nextIndex];
    autoPlay.current = undefined;
    if (nextSource.anchor_start !== null && requireExampleAccess(nextSource)) {
      if (canShowVideo(nextSource)) autoPlay.current = kitPlaybackIntent();
      else void playKitExample(nextSource);
    }
  };
  return <article className={side ? "kit-entry-card is-side" : "kit-entry-card"} onClick={side ? onNavigate : undefined} aria-hidden={side || undefined}>
    <div className="kit-entry-top"><div><div className="kit-entry-name"><h2>{entry.text}</h2></div>
      {entry.phonetic && <p className="kit-phonetic">{entry.phonetic}</p>}
      <p className="kit-meaning" aria-hidden={!(en ? entry.meaningEn : entry.meaningZh) || undefined}>{(en ? entry.meaningEn : entry.meaningZh) ?? ""}</p></div>
      <span className="kit-entry-buttons">
        <PhraseAudioButton text={entry.text} audioUrl={entry.audioUrl} />
        {!side && headerAction}
        {!side && !footerAction && !headerAction && personalActions && <KitLearningActions iconOnly onRequestUnlock={onRequestUnlock} entryId={entry.id} sceneId={source.sceneId} />}
      </span>
    </div>
    {!en && entry.kind === "expression" && entry.explanation && <p className="kit-explanation"><span>讲解</span>{entry.explanation}</p>}
    <div className="kit-example-slider" onTouchStart={event => { touchStart.current = event.touches.length === 1 ? event.touches[0] : null; }}
      onTouchEnd={event => {
        if (touchStart.current === null) return;
        const delta = event.changedTouches[0].clientX - touchStart.current.clientX;
        const vertical = event.changedTouches[0].clientY - touchStart.current.clientY;
        touchStart.current = null;
        if (Math.abs(delta) > 45 && (!allowExampleAudio || Math.abs(delta) > Math.abs(vertical))) moveSource(sourceIndex + (delta < 0 ? 1 : -1));
      }}>
      <ExampleBlock key={`${sourceIndex}-${videoEnabled}`} occurrence={source} feedUrl={feedUrl} buffer={videoEnabled ? buffer : undefined}
        nextSource={occurrences[sourceIndex + 1]} nextCard={nextCard} autoPlayVideo={sourceIndex === 0 && !autoPlay.current && autoPlayVideo}
        autoPlay={autoPlay.current} onRequireAccess={requireExampleAccess} onRequireSourceAccess={requireSourceAccess} />
    </div>
    {occurrences.length > 1 && <div className="kit-source-controls kit-source-pager">
      <button type="button" className="kit-source-arrow" aria-label={en ? "Previous example" : "上一条原句"} disabled={sourceIndex === 0} onClick={() => moveSource(sourceIndex - 1)}><ChevronLeft size={18} /></button>
      <div className="kit-source-dots" ref={sourceDotsRef} role="group" aria-label={en ? "Switch example" : "切换原句"}>
        {occurrences.map((source, index) => <button type="button" key={`${source.sceneId}-${index}`}
          aria-label={en ? `Example ${index + 1} of ${occurrences.length}` : `第 ${index + 1} 条原句，共 ${occurrences.length} 条`} aria-current={sourceIndex === index ? "true" : undefined}
          onClick={() => moveSource(index)}><span /></button>)}
      </div>
      <button type="button" className="kit-source-arrow" aria-label={en ? "Next example" : "下一条原句"} disabled={sourceIndex === occurrences.length - 1} onClick={() => moveSource(sourceIndex + 1)}><ChevronRight size={18} /></button>
    </div>}
    {!side && footerAction}
    {!side && <MembershipUnlockModal open={unlockOpen} onOpenChange={setUnlockOpen} />}
  </article>;
}

// The library and personal notebook share the card, carousel and navigation.
export function EntryCardReview({ current, studyExample, audioOnly = false, autoPlayVideo, previous, next, index, total, onMove, slideDir = 0, sourceLabel, extraAction, personalActions = true, onRequestUnlock, cardAction, headerAction, nextLocked = false, previousLocked = false, allowExampleAudio = false }: {
  studyExample?: StudyExample;
  audioOnly?: boolean; autoPlayVideo?: boolean; current: KitEntry; previous?: KitEntry; next?: KitEntry; index: number; total: number; onMove: (direction: number) => void;
  slideDir?: number; sourceLabel?: string; extraAction?: ReactNode; personalActions?: boolean; onRequestUnlock?: () => void; cardAction?: ReactNode; headerAction?: ReactNode; nextLocked?: boolean; previousLocked?: boolean; allowExampleAudio?: boolean;
}) {
  const en = useLocation().pathname.startsWith('/en');
  const [buffer] = useState(createVideoBuffer);
  useEffect(() => () => buffer.clear(), [buffer, allowExampleAudio, current.kind]);
  const nextCard = !nextLocked && next?.kind === current.kind ? next.occurrences[0] : undefined;
  return <>
    <div className="kit-progress"><span>{en ? `${index + 1} of ${total}` : `第 ${index + 1} 个 · 共 ${total} 个`}{sourceLabel ? ` · ${sourceLabel}` : ''}</span></div>
    <div key={current.id} className={`kit-stage kit-carousel ${slideDir > 0 ? 'kit-anim-next' : slideDir < 0 ? 'kit-anim-prev' : ''}`}>
      {previous ? previousLocked ? <button type="button" className="kit-entry-card is-side kit-locked-peek" onClick={() => onMove(-1)} aria-label={en ? "Enter a membership code to unlock the previous entry" : "输入会员码解锁上一个条目"}><LockKeyhole size={28} /><span>{en ? "Enter a code to keep practicing" : "输入会员码，继续练习"}</span></button> : <EntryCard entry={previous} side onNavigate={() => onMove(-1)} /> : <div className="kit-peek-spacer" aria-hidden="true" />}
      <EntryCard entry={current} studyExample={studyExample} buffer={audioOnly ? undefined : buffer} nextCard={nextCard} autoPlayVideo={autoPlayVideo}
        allowExampleAudio={allowExampleAudio} personalActions={personalActions} onRequestUnlock={onRequestUnlock} footerAction={cardAction} headerAction={headerAction} />
      {next ? nextLocked ? <button type="button" className="kit-entry-card is-side kit-locked-peek" onClick={() => onMove(1)} aria-label={en ? "Enter a membership code to unlock the next entry" : "输入会员码解锁下一个条目"}><LockKeyhole size={28} /><span>{en ? "Enter a code to keep practicing" : "输入会员码，继续练习"}</span></button>
        : <EntryCard entry={next} side onNavigate={() => onMove(1)} /> : <div className="kit-peek-spacer" aria-hidden="true" />}
    </div>
    <div className="kit-card-navigation">
      <button type="button" disabled={index === 0} onClick={() => onMove(-1)}>{en ? "‹ Previous" : "‹ 上一个"}</button>
      {extraAction}
      <button type="button" className="kit-primary" disabled={index === total - 1} onClick={() => onMove(1)}>{en ? "Next ›" : "下一个 ›"}</button>
    </div>
  </>;
}
