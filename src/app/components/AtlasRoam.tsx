import { emptyFilters, filterFeed } from '@/data/kit-feed';
import type { KitEntry } from '@/data/kit';
import { useCallback, useMemo, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CirclePlay, List, Search, AudioLines, Play, Pause, RefreshCw, Volume2, X } from 'lucide-react';
import { resolveAtlasAssetUrl, type AtlasWord, type AtlasSlide } from '@/data/atlas';
import { createAtlasTour, type PlayAudio, type TourState } from './atlasTour';
import { bindAtlasGestures } from './atlasPanZoom';
import '@/styles/atlas-roam.css';

type Part = 'word' | 'example';
type Props = {
  onReady: () => void;
  feedEntries?: KitEntry[];
  kitError: boolean;
  title: string;
  slide: AtlasSlide;
  playing: Part | null;
  error: string;
  play: PlayAudio;
  changeAudioRate: (rate: number) => void;
  stop: () => void;
  exit: () => void;
  targetId?: string;
  toolbar: React.ReactNode;
  video?: () => void;
  previous?: () => void;
  next?: () => void;
  slides: AtlasSlide[];
  slideIndex: number;
  changeSlide: (index: number) => void;
};
const textKey = 'yzenglish:atlasRoamText';

export default function AtlasRoam({ onReady, feedEntries, kitError, title, slide, playing, error, play, changeAudioRate, stop, exit,
  targetId, toolbar, video, previous, next, slides, slideIndex, changeSlide }: Props) {
  const { key: navigationKey } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const words = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  function openWords() {
    const sheet = words.current!;
    const rect = trigger.current!.getBoundingClientRect();
    sheet.style.setProperty('--anchor-x', (rect.left + rect.width / 2) + 'px');
    sheet.style.setProperty('--anchor-bottom', (innerHeight - rect.top + 10) + 'px');
    sheet.showModal();
    if (matchMedia('(min-width: 901px) and (pointer: fine)').matches) {
      sheet.querySelector('input')?.focus({ preventScroll: true });
    } else {
      sheet.querySelector<HTMLElement>('.finder-title strong')?.focus({ preventScroll: true });
    }
    sheet.querySelector('.word-rows')?.scrollTo(0, 0);
  }
  const flat = !slide.pano_url;
  const card = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const camera = useRef<ReturnType<typeof bindAtlasGestures> | null>(null);
  const hotspots = slide.pano_hotspots ?? slide.hotspots;
  // Only the explicit comparison link requests the larger image.
  const [params] = useSearchParams();
  const hdUrl = params.get('pano') === '2x' && slide.pano_upscaled_url
    ? slide.pano_upscaled_url : slide.pano_url;
  const [hdFailed, setHdFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  useLayoutEffect(() => {
    if (status === 'ready') onReady();
  }, [status, onReady]);
  const [text, setText] = useState(() => {
    try { return localStorage.getItem(textKey) !== 'off'; } catch { return true; }
  });
  const [selected, select] = useState<AtlasWord>();
  const feedQuery = selected?.word.trim();
  // Match the feed's unfiltered search. No scene levels are needed without a level filter.
  const count = useMemo(() => feedEntries && feedQuery
    ? filterFeed(feedEntries, new Map(), { ...emptyFilters, q: feedQuery }).length : 0,
    [feedEntries, feedQuery]);
  const [open, show] = useState(false);
  const [tourState, setTourState] = useState<TourState>('idle');
  const [rate, setRate] = useState(1);
  useLayoutEffect(() => () => changeAudioRate(1), [changeAudioRate]);
  const touring = tourState === 'playing';
  const tourLabel = { idle: '自动漫游', playing: '暂停漫游', paused: '继续漫游', done: '重新漫游' }[tourState];
  const tour = useMemo(() => createAtlasTour(hotspots, index => {
    camera.current?.focusWord(index);
    select(hotspots[index]);
    show(true);
  }, play, state => {
    if (state === 'paused') {
      camera.current?.stopMotion();
      stop();
    }
    setTourState(state);
  }), [hotspots, play, stop]);
  useLayoutEffect(() => {
    tour.setRate(rate);
    changeAudioRate(rate);
  }, [rate, tour, changeAudioRate]);
  useLayoutEffect(() => {
    const hide = () => { if (document.hidden) tour.pause(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      tour.pause();
    };
  }, [tour, navigationKey]);

  const closeCard = useCallback(() => {
    show(false);
    if (window.matchMedia('(max-width: 900px)').matches) stop();
  }, [stop]);

  const choose = useCallback((index: number) => {
    tour.pause();
    const word = hotspots[index];
    if (!word) return closeCard();
    show(true);
    camera.current?.focusWord(index);
    select(word);
    play(word);
  }, [hotspots, play, tour, closeCard]);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    // Leave the first button for keyboard navigation instead of highlighting it on entry.
    if (window.matchMedia('(max-width: 900px), (pointer: coarse)').matches) {
      modal.focus({ preventScroll: true });
    }
    return () => { stop(); modal.close(); };
  }, [stop]);
  useLayoutEffect(() => {
    const preview = new Image();
    const hd = new Image();
    const display = (image: HTMLImageElement) => {
      camera.current = bindAtlasGestures(view.current!, surface.current!, plane.current!, image, hotspots, choose, flat,
        slides.length > 1 ? delta => changeSlide(slideIndex + delta) : undefined, slide.pano_initial_view);
      setStatus('ready');
    };
    const failed = () => {
      if (camera.current) setHdFailed(true);
      else setStatus('failed');
    };
    hd.crossOrigin = preview.crossOrigin = 'anonymous';
    hd.onload = () => {
      try {
        if (camera.current) camera.current.replaceImage(hd);
        else display(hd);
      } catch { failed(); }
    };
    hd.onerror = failed;
    const loadHd = () => { hd.src = resolveAtlasAssetUrl(flat ? slide.image_url : hdUrl); };
    if (!flat && slide.pano_preview_url && !camera.current) {
      preview.onload = () => {
        try { display(preview); } catch { /* Still try the full image. */ }
        loadHd();
      };
      preview.onerror = loadHd;
      preview.src = resolveAtlasAssetUrl(slide.pano_preview_url);
    } else loadHd();
    return () => {
      preview.onload = preview.onerror = hd.onload = hd.onerror = null;
    };
  }, [attempt, slide, hotspots, choose, hdUrl, flat, slides.length, slideIndex, changeSlide]);

  // Retrying only the HD download must not tear down the preview.
  useLayoutEffect(() => () => {
    camera.current?.destroy();
    camera.current = null;
  }, [slide, hotspots, choose]);

  useLayoutEffect(() => {
    if (!card.current || !selected || !open || !text) return;
    const anchor = card.current;
    const label = anchor.querySelector<HTMLElement>('.roam-head strong')!;
    const fit = () => {
      label.style.removeProperty('white-space');
      label.style.removeProperty('font-size');
      const size = parseFloat(getComputedStyle(label).fontSize);
      if (label.scrollWidth > label.clientWidth && label.clientWidth) {
        label.style.fontSize = Math.max(16, Math.floor(size * (label.clientWidth - 1) / label.scrollWidth)) + 'px';
        if (label.scrollWidth > label.clientWidth) label.style.whiteSpace = 'normal';
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(anchor);
    const desktop = window.matchMedia('(min-width: 901px) and (pointer: fine)');
    let detach: (() => void) | undefined;
    const update = () => {
      detach?.();
      anchor.classList.toggle('is-following', desktop.matches);
      fit();
      detach = desktop.matches ? camera.current?.followCard(anchor, hotspots.indexOf(selected)) : undefined;
    };
    update();
    desktop.addEventListener('change', update);
    return () => {
      observer.disconnect();
      desktop.removeEventListener('change', update);
      detach?.();
    };
  }, [selected, open, text, hotspots, status]);

  useLayoutEffect(() => {
    if (!targetId || status !== 'ready') return;
    const i = hotspots.findIndex(h => h.id === targetId);
    if (i < 0) return;
    camera.current?.focusWord(i);
    select(hotspots[i]);
    show(true);
  }, [status, targetId, hotspots, navigationKey]);

  function toggleText() {
    setText(!text);
    try { localStorage.setItem(textKey, text ? 'off' : 'on'); } catch { /* Session only */ }
  }
  function sound(part: Part) {
    const active = playing === part;
    const label = part === 'word' ? '单词' : '例句';
    return <button type="button" className={'roam-sound roam-' + part}
      aria-label={(active ? '停止' : '播放') + label} aria-pressed={active}
      disabled={!selected} onClick={() => selected && (active ? stop() : play(selected, part))}>
      {active ? <Pause size={18} fill="currentColor" /> : <Volume2 size={part === 'word' ? 20 : 22} />}
    </button>;
  }

  const needle = term.trim().toLowerCase();
  const rows = hotspots.map((word, index) => ({word, index})).filter(({word}) =>
    !needle || [word.word, word.meaning_zh].some(value => value?.toLowerCase().includes(needle)));
  return <dialog className="atlas-roam" ref={dialog} onCancel={e => { if (e.target === e.currentTarget) exit(); }} aria-label="生活图鉴">
    <header onClickCapture={e => {
      if (!(e.target as Element).closest('.roam-tour, .roam-toggle, .tour-rate')) tour.pause();
    }} onFocusCapture={e => { if (e.target.closest('.atlas-tools')) tour.pause(); }}>
      <button type="button" className="roam-back" aria-label="退出图鉴" onClick={exit}><ArrowLeft size={21} /></button>
      <h2 aria-label={title}>{!flat && title.endsWith('图鉴') && title.length > 2
        ? <>{title.slice(0, -2)}<span className="roam-title-suffix">图鉴</span></> : title}</h2>
      {toolbar}
      {video && <button className="roam-film" aria-label="观看完整视频" onClick={video}>
        <CirclePlay size={21}/><span>观看完整视频</span>
      </button>}
      {hdFailed && <button type="button" className="roam-hd" aria-label="重试高清加载"
        onClick={() => { setHdFailed(false); retry(n => n + 1); }}>
        <RefreshCw size={16} />重试高清
      </button>}
      {!flat && hotspots.length > 0 && <button type="button" className="roam-tour" disabled={status !== 'ready'}
        aria-label={tourLabel} title={tourLabel} data-playing={touring}
        onClick={() => touring ? tour.pause() : camera.current && tour.start(camera.current.yaw, camera.current.pitch)}>
        {touring ? <Pause size={16} fill="currentColor"/> : tourState === 'done'
          ? <RefreshCw size={16}/> : <Play size={15} fill="currentColor"/>}
        <span className="tour-full">{tourLabel}</span>
        <span className="tour-short">{tourState === 'idle' ? '漫游' : tourLabel.slice(0, 2)}</span>
      </button>}
      {!flat && hotspots.length > 0 && <select className="tour-rate" aria-label="漫游倍速" title="调整朗读速度和漫游间隔"
        value={rate} onChange={e => setRate(Number(e.currentTarget.value))}>
        {[0.8, 1, 1.2, 1.5, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
      </select>}
      <button type="button" className="roam-toggle" role="switch" aria-checked={text}
        aria-label="词卡与例句" title="显示或隐藏词卡和例句文字" onClick={toggleText}><b>词卡与例句</b><b className="toggle-short">文字</b><span /></button>
    </header>
    <div className="roam-stage" onPointerDownCapture={() => tour.pause()} onWheelCapture={() => tour.pause()}
      onKeyDownCapture={e => { if (e.key.startsWith('Arrow') || ['+', '=', '-'].includes(e.key)) tour.pause(); }} data-flat={flat} ref={view} tabIndex={0} role="group" aria-label={flat ? slide.tab_name || title : '全景图，方向键旋转，加减键缩放'}>
      <div className="roam-surface" ref={surface} aria-hidden="true" />
      <div className="roam-plane" ref={plane} style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}>
        {hotspots.map((h, index) => <button key={h.id} type="button" aria-label={h.word}
          aria-pressed={selected === h} className={'atlas-hotspot' + (selected === h ? ' is-selected' : '')}
          onClick={event => { if (event.detail === 0) choose(index); }}>
          <span className="atlas-hotspot-ring" /><span className="atlas-hotspot-core" />
        </button>)}
      </div>
      {status === 'loading' && <span className="roam-loader" role="status" aria-label="正在加载图片" />}
      {status === 'failed' && <button type="button" className="roam-retry" aria-label="图片加载失败，重试"
        onClick={() => { setStatus('loading'); retry(n => n + 1); }}>
        <RefreshCw size={20} />图片加载失败，点击重试
      </button>}
    </div>
    <div className="roam-panel">
      {text && selected && open && <div ref={card} className="roam-anchor" onClickCapture={() => tour.pause()}>
        <div key={selected.id} className="roam-card" aria-live="polite">
          <div className="roam-head"><strong lang="en">
            <button type="button" className="roam-read" title="播放单词" onClick={() => play(selected, 'word')}>{selected.word}</button>
          </strong>{sound('word')}
            <button type="button" aria-label="收起单词卡" onClick={closeCard}><X size={19} /></button>
          </div>
          <div className="roam-meaning">{selected.phonetic && <span>{selected.phonetic}</span>}{selected.meaning_zh}</div>
          {selected.note && <p lang="en">{selected.note}</p>}
        </div>
      </div>}
      <footer onClickCapture={() => tour.pause()}>
        <div className="roam-controls">
          <button aria-label="上一个图鉴" disabled={!previous} onClick={previous}><ChevronLeft size={20}/></button>
          <button aria-label="下一个图鉴" disabled={!next} onClick={next}><ChevronRight size={20}/></button>
          <button className="roam-list" aria-label="全部词汇" ref={trigger} aria-haspopup="dialog" onClick={openWords}>
            <List size={18}/><span>全部词汇 · {hotspots.length}</span>
          </button>
          {selected && (count > 0
            ? <Link className="roam-feed" to={'/kit?mode=feed&q=' + encodeURIComponent(feedQuery!)}>
                沉浸刷 · {count}<ArrowRight size={15}/>
              </Link>
            : <span className="roam-feed" role="link" aria-disabled="true"
                title={kitError ? '例句暂不可用' : feedEntries ? '暂无匹配例句' : '正在查找例句'}>
                沉浸刷<ArrowRight size={15} aria-hidden="true"/>
              </span>)}
        </div>
        <div className="roam-sentence" data-listen={!text} data-collapsed={!!selected && !open && text}>
          {!selected ? <p className="roam-hint">{flat ? '点一点图中的物件，听听怎么说' : '转一转，点一点房间里的物件'}</p> : text ? <div aria-live="polite">
            <p lang="en"><button type="button" className="roam-read" title="播放例句"
              onClick={() => play(selected, 'example')}>{selected.example}</button></p>
            <p>{selected.example_zh}</p>
          </div> : null}
          {text && playing === 'word' && !open && <AudioLines aria-label="正在播放单词" size={20} />}
          {selected && sound('example')}
          {error && <span role="alert">{error}</span>}
        </div>
      </footer>
    </div>
    {slides.length > 1 && <div className="roam-slides" role="group" aria-label="切换图片">
      {slides.map((item,i) => <button key={item.id} aria-label={item.tab_name || '第' + (i+1) + '张'}
        aria-current={i === slideIndex} onClick={() => changeSlide(i)}><span/></button>)}
    </div>}
    <dialog ref={words} onClose={() => setTerm('')} className="atlas-finder roam-vocab" aria-label="全部词汇"
      onClick={e => { if (e.target === e.currentTarget) words.current?.close(); }}>
      <div>
        <div className="finder-title"><strong tabIndex={-1}>全部词汇 · {hotspots.length}</strong>
          <button aria-label="关闭词汇" onClick={() => words.current?.close()}><X size={20}/></button>
        </div>
        <label className="word-search"><Search size={17}/>
          <input type="search" placeholder="搜索英文或中文释义" aria-label="搜索本图词汇"
            value={term} onChange={e => { setTerm(e.target.value); words.current?.querySelector('.word-rows')?.scrollTo(0, 0); }} />
        </label>
        <div className="word-rows">
          {!rows.length && <p role="status">没有匹配的词汇</p>}
          {rows.map(({word: h, index}) =>
            <button key={h.id} aria-pressed={selected === h} onClick={() => {
              words.current?.close();
              choose(index);
            }}><span>{h.word}</span><small>{h.meaning_zh}</small></button>)}
        </div>
      </div>
    </dialog>
  </dialog>;
}
