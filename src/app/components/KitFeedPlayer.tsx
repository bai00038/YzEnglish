import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { LoopToggle } from './LoopToggle';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  LoaderCircle,
  Play,
  Volume2,
} from 'lucide-react';
import type { FeedRow } from '@/data/kit-feed';
import { searchSpan, exampleHighlights } from '@/data/kit-feed';
import type { KitEntry, KitOccurrence } from '@/data/kit';
import { kitEntryForSense } from '@/data/scene-kit-matches';
import { canAccessKitSource } from '@/data/kit-access';
import {
  kitPlaybackIntent,
  playKitExample,
  playKitVideo,
  stopKitAudio,
  syncExampleControls,
  useKitAudio,
} from '@/data/kit-audio';
import { ClipAccessDenied, type VideoBuffer } from '@/data/kit-video';

const rates = [0.8, 1, 1.2];

export function Highlight({ text, q, entry }: { text: string; q: string; entry?: KitEntry }) {
  const keyword = !entry && searchSpan(text, q);
  const spans = entry ? exampleHighlights(text, q, entry) : keyword ? [keyword] : [];
  if (!spans.length) return <>{text}</>;
  return <>
    {spans.map(([start, end], i) => (
      <Fragment key={start}>
        {text.slice(i ? spans[i - 1][1] : 0, start)}
        <mark>{text.slice(start, end)}</mark>
      </Fragment>
    ))}
    {text.slice(spans[spans.length - 1][1])}
  </>;
}

type Props = {
  sceneSlug?: string;
  poster?: string;
  row: FeedRow;
  nextExample?: KitOccurrence;
  q: string;
  buffer: VideoBuffer;
  nextCard?: KitOccurrence;
  unlocked: boolean;
  unlock: () => void;
  autoPlay: boolean;
  previous: boolean;
  next: boolean;
  skipEntry?: () => void;
  advance?: () => void;
  move: (step: number) => void;
  rate: number;
  loop: boolean;
  changeRate: (value: number) => void;
  toggleLoop: () => void;
};

export function KitFeedPlayer({
  sceneSlug,
  poster,
  row,
  nextExample,
  q,
  buffer,
  nextCard,
  unlocked,
  unlock,
  autoPlay,
  previous,
  next,
  skipEntry,
  advance,
  move,
  rate,
  loop,
  changeRate,
  toggleLoop,
}: Props) {
  const en = useLocation().pathname.startsWith('/en');
  const source = row.source;
  const entry = kitEntryForSense(row.entry, source);
  const [clip, setClip] = useState<{ src: string; text: string } | null>();
  const [denied, setDenied] = useState(false);
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef({ rate, loop, onEnded: advance });
  useEffect(() => {
    controls.current.onEnded = advance;
  }, [advance]);
  const audio = useKitAudio();
  const audioActive = audio.id === 'source:' + source.sceneId + ':' + source.anchor_start;
  const active = playing || (audioActive && !audio.error);
  const intent = useRef<(() => boolean) | undefined>(undefined);
  const playAudio = () => void playKitExample(source, { controls: controls.current });
  const fallback = () => {
    if (intent.current?.()) playAudio();
    intent.current = undefined;
    setClip(null);
    setPlaying(false);
  };
  useEffect(() => {
    Object.assign(controls.current, { rate, loop });
    if (video.current) video.current.playbackRate = rate;
    syncExampleControls(controls.current);
  }, [rate, loop, clip]);
  useEffect(() => {
    let disposed = false;
    let url: string | undefined;
    if (autoPlay) intent.current = kitPlaybackIntent();
    setDenied(false);
    setPlaying(false);
    video.current?.pause();
    setClip(undefined);
    void buffer.load(source, nextExample, nextCard).then((result) => {
      if (disposed) return;
      if (!result) {
        fallback();
        return;
      }
      if (result.blob) url = URL.createObjectURL(result.blob);
      setClip({ src: url ?? result.url, text: result.text });
    }).catch(error => {
      if (disposed) return;
      if (error instanceof ClipAccessDenied) {
        intent.current = undefined;
        setDenied(true);
        unlock();
      } else fallback();
    });
    return () => {
      disposed = true;
      stopKitAudio();
      // Delay revoking: the persistent video element may still hold this
      // blob as its src during the switch; revoking immediately can kill
      // the audio track in Safari while the picture keeps going.
      if (url) window.setTimeout(() => URL.revokeObjectURL(url!), 8000);
    };
  }, [source, buffer]);
  function play() {
    if (denied) return unlock();
    if (clip === undefined) {
      intent.current = kitPlaybackIntent();
      return;
    }
    if (!clip) {
      playAudio();
      return;
    }
    const el = video.current;
    if (!el) return;
    if (!el.paused) {
      intent.current = undefined;
      el.pause();
      return;
    }
    playKitVideo(el, fallback);
    intent.current = kitPlaybackIntent();
  }
  useEffect(() => {
    if (clip && intent.current?.()) play();
  }, [clip]);
  useEffect(() => {
    if (clip !== undefined) void buffer.preload(clip?.src ?? '', nextExample, nextCard);
  }, [clip, buffer, nextExample, nextCard]);
  const line = source.displayExample || source.anchor_line || entry.text;
  const episode = source.slug || sceneSlug;
  const slug = (en ? '/en/scenes/' : '/scenes/') + episode;
  const guard = (event: React.MouseEvent) => {
    stopKitAudio();
    if (!canAccessKitSource(source, unlocked)) {
      event.preventDefault();
      unlock();
    }
  };
  return (
    <article className="feed-card">
      <button className="feed-screen" onContextMenu={event => event.preventDefault()} aria-label={en ? (denied ? 'Enter a membership code to unlock' : active ? 'Pause' : 'Play audio') : (denied ? '输入会员码解锁' : active ? '暂停' : '播放原声')} onClick={() => play()}>
        {denied ? <span className="feed-quote">{en ? "Enter a membership code to unlock" : "输入会员码解锁"}</span> : (
          <>
            {/* Persistent element across prev/next: a fresh element that
                only plays after async loading loses iOS's unmuted-play
                allowance from the tap, so sound silently dies. */}
            <video
              ref={video}
              src={clip?.src}
              poster={poster}
              controlsList="nodownload"
              disablePictureInPicture
              playsInline
              preload="auto"
              loop={loop}
              muted={false}
              onLoadedMetadata={(event) => {
                event.currentTarget.defaultMuted = false;
                event.currentTarget.muted = false;
                event.currentTarget.volume = 1;
              }}
              onPlaying={(event) => {
                setPlaying(true);
                event.currentTarget.muted = false;
                event.currentTarget.volume = 1;
              }}
              onPause={() => setPlaying(false)}
              onError={() => { if (clip) fallback(); }}
              onEnded={() => {
                if (!loop && intent.current?.()) advance?.();
                intent.current = undefined;
                setPlaying(false);
              }}
            />
            {clip === undefined && (
              <LoaderCircle className="animate-spin" style={{ position: 'absolute', zIndex: 1 }} aria-label={en ? "Loading clip" : "加载片段"} />
            )}
            {clip === null && (
              <span className="feed-quote">
                <Volume2 />
                <span><Highlight text={line} q={q} entry={entry} /></span>
              </span>
            )}
          </>
        )}
        {clip && !playing && (
          <span className="feed-play">
            <Play size={25} fill="currentColor" />
          </span>
        )}
        {clip && (
          <span className="feed-caption">
            <Highlight text={clip.text} q={q} entry={entry} />
          </span>
        )}
        {audioActive && <small>{audio.error || (audio.loading ? (en ? 'Loading audio…' : '加载原声…') : (en ? 'Playing · tap to pause' : '正在播放 · 点击暂停'))}</small>}
      </button>
      <div className="feed-copy">
        <div className="feed-transcript">
          <div className="feed-term">
            <strong>
              <Highlight text={entry.text} q={q} />
            </strong>
            {(en ? entry.meaningEn : entry.meaningZh) && <span className="feed-meaning">
              <Highlight text={(en ? entry.meaningEn : entry.meaningZh)!} q={q} />
            </span>}
          </div>
        </div>
        <div className="feed-origin">
          {episode && (
            <Link to={slug} onClick={guard}>
              {source.sceneId}{en ? (source.titleEn ? ` · ${source.titleEn}` : "") : ` · ${source.titleZh}`} <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
        <div className="feed-actions">
          {episode && (
            <Link
              className="feed-primary"
              to={slug + '#section-dialogue'}
              state={{ fromKit: true }}
              onClick={guard}
            >
              <Headphones size={17} />
              {en ? "Study the full scene" : "整集精听"}
            </Link>
          )}
          <FeedControls previous={previous} next={next} move={move} skipEntry={skipEntry}>
            <div className="feed-speeds" role="group" aria-label={en ? "Speed" : "速度"}>
              {rates.map((speed) => (
                <button key={speed} aria-pressed={rate === speed} onClick={() => changeRate(speed)}>
                  {speed}×
                </button>
              ))}
            </div>
            <LoopToggle single label={en ? 'Loop this line' : undefined} enabled={loop} onChange={toggleLoop} />
          </FeedControls>
        </div>
      </div>
    </article>
  );
}

export function FeedControls({
  previous, next, move, skipEntry, children,
}: Pick<Props, 'previous' | 'next' | 'move' | 'skipEntry'> & { children?: React.ReactNode }) {
  const en = useLocation().pathname.startsWith('/en');
  return (
    <div className="feed-controls">
      <button className="feed-step" aria-label={en ? "Previous" : "上一个"} title={en ? "Previous" : "上一个"} disabled={!previous} onClick={() => move(-1)}>
        <ChevronLeft />
      </button>
      {children}
      <button className="feed-step" aria-label={en ? "Next" : "下一个"} title={en ? "Next" : "下一个"} disabled={!next} onClick={() => move(1)}>
        <ChevronRight />
      </button>
      <button className="feed-skip" disabled={!skipEntry} onClick={skipEntry}>
        {en ? "Next phrase" : "下一个表达"} <ChevronRight />
      </button>
    </div>
  );
}
