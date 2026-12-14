import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  LoaderCircle,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { FeedRow } from '@/data/kit-feed';
import { searchSpan } from '@/data/kit-feed';
import type { KitOccurrence } from '@/data/kit';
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
import type { VideoBuffer } from '@/data/kit-video';
import { KitLearningActions } from './KitLearningActions';
import { PhraseAudioButton } from './PhraseAudioButton';

export function Highlight({ text, q }: { text: string; q: string }) {
  const span = searchSpan(text, q, true);
  return span ? (
    <>
      {text.slice(0, span[0])}
      <mark>{text.slice(...span)}</mark>
      {text.slice(span[1])}
    </>
  ) : (
    <>{text}</>
  );
}

type Props = {
  sceneSlug?: string;
  row: FeedRow;
  example: number;
  q: string;
  buffer: VideoBuffer;
  nextCard?: KitOccurrence;
  unlocked: boolean;
  unlock: () => void;
  autoPlay: boolean;
  previous: boolean;
  next: boolean;
  move: (step: number) => void;
  changeExample: (index: number) => void;
  rate: number;
  loop: boolean;
  changeRate: () => void;
  toggleLoop: () => void;
};

export function KitFeedPlayer({
  sceneSlug,
  row,
  example,
  q,
  buffer,
  nextCard,
  unlocked,
  unlock,
  autoPlay,
  previous,
  next,
  move,
  changeExample,
  rate,
  loop,
  changeRate,
  toggleLoop,
}: Props) {
  const source = row.sources[example];
  const entry = kitEntryForSense(row.entry, source);
  const [clip, setClip] = useState<{ src: string; text: string } | null>();
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef({ rate, loop });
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
    void buffer.load(source).then((result) => {
      if (disposed) return;
      if (!result) {
        fallback();
        return;
      }
      if (result.blob) url = URL.createObjectURL(result.blob);
      setClip({ src: url ?? result.url, text: result.text });
    });
    return () => {
      disposed = true;
      stopKitAudio();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, buffer]);
  function play(restart = false) {
    if (clip === undefined) {
      intent.current = kitPlaybackIntent();
      return;
    }
    if (!clip) {
      if (restart) stopKitAudio();
      playAudio();
      return;
    }
    const el = video.current;
    if (!el) return;
    if (!restart && !el.paused) {
      intent.current = undefined;
      el.pause();
      return;
    }
    if (restart) el.currentTime = 0;
    playKitVideo(el, fallback);
    intent.current = kitPlaybackIntent();
  }
  useEffect(() => {
    if (clip && intent.current?.()) play();
  }, [clip]);
  useEffect(() => {
    if (clip !== undefined) void buffer.preload(clip?.src ?? '', row.sources[example + 1], nextCard);
  }, [clip, buffer, row, example, nextCard]);
  const exampleText = source.displayExample || source.anchor_line || entry.text;
  const line =
    clip && !searchSpan(clip.text, q) && searchSpan(exampleText, q) ? exampleText : clip?.text || exampleText;
  const episode = source.slug || sceneSlug;
  const slug = '/scenes/' + episode;
  const guard = (event: React.MouseEvent) => {
    stopKitAudio();
    if (!canAccessKitSource(source, unlocked)) {
      event.preventDefault();
      unlock();
    }
  };
  return (
    <article className="feed-card">
      <button className="feed-screen" aria-label={active ? '暂停' : '播放原声'} onClick={() => play()}>
        {clip === undefined ? (
          <LoaderCircle className="animate-spin" aria-label="加载片段" />
        ) : clip ? (
          <video
            ref={video}
            src={clip.src}
            playsInline
            preload="auto"
            loop={loop}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={fallback}
            onEnded={() => {
              intent.current = undefined;
              setPlaying(false);
            }}
          />
        ) : (
          <span className="feed-quote">
            <Volume2 />
            {line}
          </span>
        )}
        {clip && !playing && (
          <span className="feed-play">
            <Play size={25} fill="currentColor" />
          </span>
        )}
        {clip && <span className="feed-caption">{clip.text}</span>}
        {audioActive && <small>{audio.error || (audio.loading ? '加载原声…' : '正在播放 · 点击暂停')}</small>}
      </button>
      <div className="feed-copy">
        {source.contextLine && searchSpan(source.contextLine, q) && (
          <p>
            <Highlight text={source.contextLine} q={q} />
          </p>
        )}
        <p className="feed-line">
          <Highlight text={line} q={q} />
        </p>
        <div className="feed-term">
          <strong>
            <Highlight text={entry.text} q={q} />
          </strong>
          <PhraseAudioButton text={entry.text} audioUrl={entry.audioUrl} />
          <KitLearningActions iconOnly entryId={entry.id} sceneId={source.sceneId} onRequestUnlock={unlock} />
        </div>
        <p className="feed-meaning">
          <Highlight text={entry.meaningZh} q={q} />
        </p>
        <div className="feed-origin">
          {episode && (
            <Link to={slug} onClick={guard}>
              {source.sceneId} · {source.titleZh} <ArrowUpRight size={14} />
            </Link>
          )}
          {row.sources.length > 1 && (
            <div>
              <button aria-label="上一条例句" disabled={!example} onClick={() => changeExample(example - 1)}>
                <ChevronLeft />
              </button>
              {example + 1} / {row.sources.length}
              <button
                aria-label="下一条例句"
                disabled={example + 1 === row.sources.length}
                onClick={() => changeExample(example + 1)}
              >
                <ChevronRight />
              </button>
            </div>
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
              跳到整集精听
            </Link>
          )}
          <div className="feed-controls">
            <button disabled={!previous} onClick={() => move(-1)}>
              <ChevronLeft />
              上一个
            </button>
            <button onClick={() => play(true)}>
              <RotateCcw />
              重播
            </button>
            <button onClick={changeRate} aria-label={'倍速 ' + rate + 'x'}>
              {rate}x
            </button>
            <button aria-pressed={loop} onClick={toggleLoop}>
              <Repeat />
              循环
            </button>
            <button disabled={!next} onClick={() => move(1)}>
              下一个
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
