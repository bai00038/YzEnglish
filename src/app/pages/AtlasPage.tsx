import { AtlasVideo } from '../components/AtlasVideo';
// src/app/pages/AtlasPage.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, RotateCcw, X, ChevronLeft, ChevronRight, ChevronDown, ArrowRight, CirclePlay, Pause, Play, Volume2 } from 'lucide-react';
import '../../styles/kit.css';
import '../../styles/kit-feed.css';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { PageHeading } from '../components/PageHeading';

import {
  AtlasHotspot,
  AtlasManifest,
  AtlasTopicDetail,
  fetchAtlasManifest,
  fetchAtlasTopicBySlug,
  resolveAtlasAssetUrl,
} from '../../data/atlas';
import '../../styles/atlas.css';

interface DebugPoint {
  top: number;
  left: number;
}

function matchWord(detail: AtlasTopicDetail, query: string) {
  if (!query) return;
  for (const [index, slide] of detail.slides.entries()) {
    const word = slide.hotspots.find(h => [h.word, h.meaning_zh].some(t => t?.toLowerCase().includes(query)));
    if (word) return { index, id: word.id };
  }
}

function AtlasFilter({ title, value, options, onChange }: {
  title: string; value: string; options: string[]; onChange: (value: string) => void;
}) {
  return <label className="feed-select" data-active={!!value}>
    <select aria-label={title} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{title}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
    <ChevronDown size={15} />
  </label>;
}

export default function AtlasPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setParams] = useSearchParams();
  const navigate = useNavigate();
  const query = (searchParams.get('q') || '').trim().toLowerCase();
  const category = searchParams.get('category') || '';
  const format = searchParams.get('format') || '';
  const video = searchParams.get('video') || '';
  const [expanded, setExpanded] = useState(!!searchParams.get("q"));
  const [draft, setDraft] = useState(searchParams.get('q') || '');
  const [catalogue, setCatalogue] = useState<Map<string, AtlasTopicDetail> | null>(null);
  const filtersActive = !!(query || category || format || video);
  const needsDetails = !!(query || video);
  const submitted = searchParams.get('q') || '';
  useEffect(() => setDraft(submitted), [submitted]);
  function updateFilter(key = '', value = '') {
    const params = new URLSearchParams(searchParams);
    if (!key) {
      for (const k of ['q', 'category', 'format', 'video']) params.delete(k);
      setDraft('');
    } else if (value) params.set(key, value);
    else params.delete(key);
    setParams(params, { replace: true, preventScrollReset: true });
  }
  const isDebugMode = searchParams.get('debug') === 'true';

  // ==================== 列表页状态 ====================
  const [manifest, setManifest] = useState<AtlasManifest | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // ==================== 详情页状态 ====================
  const [topic, setTopic] = useState<AtlasTopicDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const playback = useRef(0);
  const [audioError, setAudioError] = useState('');
  const [speaking, setSpeaking] = useState<'word' | 'example' | null>(null);
  const isSpeaking = speaking === 'word';
  const readingExample = speaking === 'example';
  const [isVideoOpen, setIsVideoOpen] = useState<boolean>(false);

  // ?debug=true 取点坐标状态
  const [debugPoint, setDebugPoint] = useState<DebugPoint | null>(null);
  const [debugCopied, setDebugCopied] = useState<boolean>(false);

  const pendingStep = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [focusRequest, requestFocus] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = dotsRef.current;
    const dot = row?.children[activeSlideIndex] as HTMLElement | undefined;
    if (row && dot && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = dot.offsetLeft - (row.clientWidth - dot.offsetWidth) / 2;
    }
  }, [activeSlideIndex, topic]);

  const imageSwipe = useRef<{ x: number; y: number } | null>(null);

  // 停止当前所有发音（OSS 音频 + 浏览器 speechSynthesis）
  const stopAudio = useCallback(() => {
    playback.current++;
    setAudioError('');
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(null);
  }, []);

  // 播放指定热点发音：优先 OSS audio_url，本地无音频时无缝回退 speechSynthesis 朗读英文词条
  const playHotspotAudio = useCallback(
    (hotspot: AtlasHotspot, part: 'word' | 'example' = 'word') => {
      stopAudio();

      const token = playback.current;
      setSpeaking(part);
      const finish = (failed = false) => {
        if (token !== playback.current) return;
        setSpeaking(null);
        if (failed) setAudioError('发音暂不可用');
      };
      let triedSpeech = false;
      const speakFallback = () => {
        if (token !== playback.current || triedSpeech) return;
        triedSpeech = true;
        if (!('speechSynthesis' in window)) return finish(true);
        const voice = new SpeechSynthesisUtterance(hotspot[part]);
        voice.lang = 'en-CA';
        voice.onend = () => finish();
        voice.onerror = () => finish(true);
        window.speechSynthesis.speak(voice);
      };
      const url = resolveAtlasAssetUrl(part === 'word' ? hotspot.audio_url : hotspot.example_audio_url);
      if (!url) return speakFallback();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => finish();
      audio.onerror = speakFallback;
      audio.play().catch(speakFallback);
    },
    [stopAudio]
  );

  // 加载列表页数据
  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    setListError(null);

    fetchAtlasManifest()
      .then((data) => {
        if (!cancelled) setManifest(data);
      })
      .catch((err) => {
        if (!cancelled) setListError(err instanceof Error ? err.message : '加载生活图鉴失败');
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Only load additional topic JSON when the manifest lacks the requested fields.
  useEffect(() => {
    if (!slug || !manifest || !needsDetails || catalogue) return;
    let cancelled = false;
    const details = new Map<string, AtlasTopicDetail>();
    async function load() {
      for (const item of manifest!.topics) {
        if (cancelled) return;
        try { details.set(item.slug, await fetchAtlasTopicBySlug(item.slug)); }
        catch { /* An unavailable topic should not block other results. */ }
      }
      if (!cancelled) setCatalogue(details);
    }
    void load();
    return () => { cancelled = true; };
  }, [!!slug, manifest, needsDetails, catalogue]);

  const topics = manifest?.topics ?? [];
  const ready = !!manifest && (!needsDetails || !!catalogue);
  const matches = topics.filter(item => {
    if (category && category !== item.category) return false;
    if (format && format !== (item.slide_count > 1 ? '多图' : '单图')) return false;
    const detail = catalogue?.get(item.slug);
    if (video && (!detail || video !== (detail.slides.some(s => s.video_url) ? '有视频' : '无视频'))) return false;
    return !query || [item.code, item.title, item.subtitle, item.category, ...(item.keywords ?? [])].some(t => t?.toLowerCase().includes(query))
      || !!detail && (matchWord(detail, query) || (detail.keywords ?? []).some(t => t.toLowerCase().includes(query)) || detail.slides.some(s => s.tab_name?.toLowerCase().includes(query)));
  });
  const position = matches.findIndex(item => item.slug === slug);
  const firstMatch = matches[0]?.slug;
  const showResult = !filtersActive || !manifest || (ready && position >= 0);
  const goToTopic = (next: string) => navigate({ pathname: '/atlas/' + next, search: searchParams.toString() },
    { replace: true, preventScrollReset: true });
  useEffect(() => {
    if (slug && filtersActive && ready && position < 0 && firstMatch) goToTopic(firstMatch);
  }, [slug, filtersActive, ready, position, firstMatch, searchParams]);
  useEffect(() => {
    if (!slug || !filtersActive) return;
    stopAudio();
    if (!topic || topic.slug !== slug || !query) return;
    const hit = matchWord(topic, query);
    const index = hit?.index ?? Math.max(0, topic.slides.findIndex(s => s.tab_name?.toLowerCase().includes(query)));
    setActiveSlideIndex(index);
    setSelectedHotspotId(hit?.id ?? topic.slides[index]?.hotspots[0]?.id ?? null);
  }, [topic, slug, query, filtersActive, stopAudio]);

  // 加载详情页数据
  useEffect(() => {
    if (!slug) {
      stopAudio();
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setActiveSlideIndex(0);
    setDebugPoint(null);
    setIsVideoOpen(false);
    stopAudio();

    fetchAtlasTopicBySlug(slug)
      .then((data) => {
        if (cancelled) return;
        setTopic(data);
        const pending = pendingStep.current;
        pendingStep.current = null;
        const first = data.slides[0]?.hotspots[0];
        setActiveSlideIndex(0);
        setSelectedHotspotId(first?.id ?? null);
        if (first && pending === slug) playHotspotAudio(first);
      })
      .catch((err) => {
        if (!cancelled) setDetailError(err instanceof Error ? err.message : '未找到该图鉴专题');
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
      stopAudio();
    };
  }, [slug, stopAudio]);

  // Warm only adjacent images so the next set of hotspots appears with its picture.
  useEffect(() => {
    if (!topic || topic.slides.length < 2 || !showResult) return;
    const count = topic.slides.length;
    const neighbors = new Set([(activeSlideIndex + 1) % count, (activeSlideIndex + count - 1) % count]);
    for (const index of neighbors) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = resolveAtlasAssetUrl(topic.slides[index].image_url);
    }
  }, [topic, activeSlideIndex, showResult]);

  // 切换 slide 时默认选中该页第一个词条，并清空取点红点
  const handleSelectSlide = useCallback(
    (index: number) => {
      if (!topic) return;
      const clamped = Math.max(0, Math.min(index, topic.slides.length - 1));
      stopAudio();
      setActiveSlideIndex(clamped);
      if (!isDebugMode) requestFocus(n => n + 1);
      setDebugPoint(null);
      const nextFirst = topic.slides[clamped]?.hotspots?.[0];
      setSelectedHotspotId(nextFirst ? nextFirst.id : null);
    },
    [topic, stopAudio, isDebugMode]
  );

  // Keep the active object and the word controls in view after a learner action.
  useEffect(() => {
    if (!focusRequest || !slug || detailLoading || !showResult || topic?.slug !== slug) return;
    const stage = stageRef.current;
    if (!stage || !window.matchMedia('(max-width: 600px)').matches) return;
    const layout = stage.closest('.atlas-stage-layout');
    if (!layout) return;
    const frame = requestAnimationFrame(() => {
      requestFocus(0);
      const box = layout.getBoundingClientRect();
      const dot = stage.querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
      const top = 74;
      const bottom = window.innerHeight - 80;
      if (box.top >= top && box.bottom <= bottom) return;
      const offset = Math.min(dot ? dot.top - top : Infinity,
        Math.max(box.top - top, box.bottom - bottom));
      if (Math.abs(offset) > 2) window.scrollBy({ top: offset, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, slug, detailLoading, topic, showResult]);

  // 点击圆点或词汇列表：切换高亮 + 立即自动播放发音
  const handleSelectHotspot = useCallback(
    (hotspot: AtlasHotspot) => {
      requestFocus(n => n + 1);
      setSelectedHotspotId(hotspot.id);
      playHotspotAudio(hotspot);
    },
    [playHotspotAudio]
  );

  // 打开视频浮窗时自动暂停单词音频
  const handleOpenVideo = () => {
    stopAudio();
    setIsVideoOpen(true);
  };

  // ?debug=true 模式下点击图片计算 top/left 百分比（保留 1 位小数）
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDebugMode || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const rawLeft = ((e.clientX - rect.left) / rect.width) * 100;
    const rawTop = ((e.clientY - rect.top) / rect.height) * 100;

    const left = Number(Math.max(0, Math.min(100, rawLeft)).toFixed(1));
    const top = Number(Math.max(0, Math.min(100, rawTop)).toFixed(1));

    setDebugPoint({ top, left });
    setDebugCopied(false);
  };

  const debugJsonSnippet = useMemo(() => {
    if (!debugPoint) return '';
    return JSON.stringify(
      {
        id: 'hs-new',
        top: debugPoint.top,
        left: debugPoint.left,
        word: 'new item',
        phonetic: '/njuː ˈaɪtəm/',
        example: 'Point and tap to hear how locals say it.',
        note: 'Short everyday English usage note.',
        audio_url: '',
      },
      null,
      2
    );
  }, [debugPoint]);

  const handleCopyDebugJson = async () => {
    if (!debugJsonSnippet) return;
    try {
      await navigator.clipboard.writeText(debugJsonSnippet);
      setDebugCopied(true);
      setTimeout(() => setDebugCopied(false), 1800);
    } catch {
      // 忽略剪贴板权限异常
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    imageSwipe.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = imageSwipe.current;
    imageSwipe.current = null;
    if (!start || !topic || topic.slides.length <= 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
    const target = activeSlideIndex + (dx < 0 ? 1 : -1);
    if (target >= 0 && target < topic.slides.length) handleSelectSlide(target);
  };

  const slides = topic?.slides ?? [];
  const currentSlide = slides[activeSlideIndex] ?? slides[0];
  const hotspots = currentSlide?.hotspots ?? [];
  const activeHotspot =
    hotspots.find((h) => h.id === selectedHotspotId) ?? hotspots[0] ?? null;
  const wordIndex = hotspots.indexOf(activeHotspot);
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>('.atlas-chip.is-active');
    if (row && chip && row.scrollWidth > row.clientWidth) {
      row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
    }
  }, [activeHotspot?.id, activeSlideIndex]);

  // Open the first topic without leaving a catalogue entry in browser history.
  if (!slug) {
    const first = topics[0];
    if (first) return <Navigate replace to={{ pathname: '/atlas/' + first.slug, search: searchParams.toString() }} />;
    return <main className="atlas-page"><div className="atlas-container">
      <p role="status">{listLoading ? '正在加载生活图鉴…' : listError || '暂无生活图鉴'}</p>
      {listError && <button type="button" onClick={() => window.location.reload()}>重新加载</button>}
    </div></main>;
  }

  const sequence = slides.flatMap((slide, index) => slide.hotspots.map(word => ({ index, word })));
  const cursor = sequence.findIndex(item => item.index === activeSlideIndex && item.word === activeHotspot);
  const nextTopic = position >= 0 ? matches[position + 1] : undefined;
  const jumpTopic = (delta: number) => {
    const target = matches[position + delta];
    if (position < 0 || !target) return;
    stopAudio();
    pendingStep.current = query ? null : target.slug;
    requestFocus(n => n + 1);
    goToTopic(target.slug);
  };
  const moveWord = (delta: number) => {
    const target = sequence[cursor + delta];
    if (!target) return;
    if (target.index !== activeSlideIndex) handleSelectSlide(target.index);
    handleSelectHotspot(target.word);
  };
  const hasMultipleSlides = slides.length > 1;
  const gallery = hasMultipleSlides && !isDebugMode;
  const ratio = currentSlide?.aspect_ratio || '3 / 4';
  const resolvedVideoUrl = resolveAtlasAssetUrl(currentSlide?.video_url);

  const videoLink = resolvedVideoUrl && (
    <button type="button" className="atlas-video-link" onClick={handleOpenVideo}>
      <CirclePlay size={17} />观看完整视频
    </button>
  );
  const feedLink = activeHotspot && (
    <Link className="atlas-feed-link" to={`/kit?mode=feed&q=${encodeURIComponent(activeHotspot.word)}`}>
      沉浸刷 <ArrowRight size={15} aria-hidden="true" />
    </Link>
  );

  return (
    <main className="atlas-page">
      <div className="atlas-container">
        <div className="feed-filters atlas-filters" data-expanded={expanded}>
          <form className="feed-search" role="search" onSubmit={e => {
            e.preventDefault();
            updateFilter('q', draft.trim());
          }}>
            <input type="search" aria-label="搜索图鉴" placeholder="搜索图鉴、编号或中英文词汇"
              value={draft} onChange={e => {
                setDraft(e.target.value);
                if (!e.target.value) updateFilter('q');
              }} />
            {draft && <button type="button" className="feed-search-clear" aria-label="清除搜索"
              onClick={() => { setDraft(''); updateFilter('q'); }}><X size={15} /></button>}
            <button className="feed-search-submit" type="submit" aria-label="搜索"><Search size={18} /></button>
          </form>
          <div className="feed-dropdowns">
            <AtlasFilter title="生活场景" value={category} options={[...new Set(topics.map(t => t.category).filter(Boolean))]}
              onChange={v => updateFilter('category', v)} />
            {new Set(topics.map(t => t.slide_count > 1)).size > 1 && <AtlasFilter title="图片数量" value={format} options={['单图', '多图']} onChange={v => updateFilter('format', v)} />}
            {topics.length > 2 && <AtlasFilter title="配套视频" value={video} options={['有视频', '无视频']} onChange={v => updateFilter('video', v)} />}
          </div>
          <div className="feed-count">
            <span role="status">{ready ? matches.length + ' 个图鉴' : '加载中…'}</span>
            <button type="button" className="feed-filter-toggle" aria-expanded={expanded} onClick={() => {
                setExpanded(!expanded);
                if (expanded) requestAnimationFrame(() => {
                  stageRef.current?.closest('.atlas-stage-layout')?.scrollIntoView({ block: 'start' });
                });
              }}>
              <SlidersHorizontal size={14} />
              {expanded ? '收起' : '筛选'}
              <ChevronDown size={14} style={{ transform: expanded ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
              {filtersActive && <i aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => updateFilter()}><RotateCcw size={13} />清空</button>
          </div>
        </div>
        {listError && <p role="alert">筛选暂不可用，请刷新重试。</p>}
        {needsDetails && catalogue && catalogue.size < topics.length && <p role="status">部分图鉴未加载，筛选结果可能不完整。</p>}
        {filtersActive && !ready && !listError && <p role="status">正在筛选图鉴…</p>}
        {filtersActive && ready && !matches.length && <div className="atlas-no-results">
          <strong>没有匹配的图鉴</strong><button onClick={() => updateFilter()}>清空筛选</button>
        </div>}
        {detailLoading && <p>正在加载交互图鉴...</p>}
        {showResult && detailError && <p role="alert">{detailError}</p>}

        {showResult && !detailLoading && !detailError && topic && currentSlide && (
          <>
            <div className="sr-only"><PageHeading>{topic.title}</PageHeading></div>
            <div className="atlas-stage-layout">
              {/* 左栏：严格锁定宽高比的互动画面 */}
              <div className={`atlas-canvas-column${gallery ? ' atlas-gallery' : currentSlide.mobile_center_crop && !isDebugMode ? ' atlas-centered' : ''}`}>
                <div
                  ref={stageRef}
                  className={`atlas-image-stage ${isDebugMode ? 'is-debug-mode' : ''}`}
                  style={{ aspectRatio: ratio,
                    width: gallery ? `min(100cqw, calc(100cqh * ${ratio}))` : undefined }}
                  onTouchCancel={() => { imageSwipe.current = null; }}
                  onClick={handleStageClick}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  <img
                    key={currentSlide.id}
                    src={resolveAtlasAssetUrl(currentSlide.image_url)}
                    alt={currentSlide.tab_name || topic.title}
                    className="atlas-stage-img"
                    draggable={false}
                  />

                  {/* 呼吸灯圆点：只渲染圆环与高亮圆点，画面不弹任何文字气泡 */}
                  {hotspots.map((hs) => {
                    const isSelected = activeHotspot?.id === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        aria-label={`Listen to ${hs.word}`}
                        aria-pressed={isSelected}
                        className={`atlas-hotspot ${isSelected ? 'is-selected' : ''}`}
                        style={{ top: `${hs.top}%`, left: `${hs.left}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectHotspot(hs);
                        }}
                      >
                        <span className="atlas-hotspot-ring" />
                        <span className="atlas-hotspot-core" />
                      </button>
                    );
                  })}

                  {/* ?debug=true 取点红点标记 */}
                  {isDebugMode && debugPoint && (
                    <span
                      className="atlas-debug-marker"
                      style={{ top: `${debugPoint.top}%`, left: `${debugPoint.left}%` }}
                    />
                  )}
                </div>

                {hasMultipleSlides && (
                  <div className="atlas-image-nav kit-nav-controls" role="group" aria-label="切换图鉴图片">
                    <button type="button" className="kit-source-arrow" aria-label="上一张图片"
                      disabled={activeSlideIndex === 0} onClick={() => handleSelectSlide(activeSlideIndex - 1)}>
                      <ChevronLeft size={18} />
                    </button>
                    <div className="kit-source-dots" ref={dotsRef}>
                      {slides.map((slide, index) => (
                        <button type="button" key={slide.id} title={slide.tab_name}
                          aria-label={`第 ${index + 1} 张，共 ${slides.length} 张 · ${slide.tab_name}`}
                          aria-current={index === activeSlideIndex ? 'true' : undefined}
                          onClick={() => { if (index !== activeSlideIndex) handleSelectSlide(index); }}>
                          <span />
                        </button>
                      ))}
                    </div>
                    <button type="button" className="kit-source-arrow" aria-label="下一张图片"
                      disabled={activeSlideIndex === slides.length - 1} onClick={() => handleSelectSlide(activeSlideIndex + 1)}>
                      <ChevronRight size={18} />
                    </button>
                  </div>
                )}

                {/* ?debug=true 作者取点坐标面板 */}
                {isDebugMode && (
                  <div className="atlas-debug-panel">
                    <div className="atlas-debug-header">
                      <span className="atlas-debug-badge">
                        DEBUG 取点模式 ·{' '}
                        {debugPoint
                          ? `top: ${debugPoint.top}%, left: ${debugPoint.left}%`
                          : '点击上方图片任意位置获取百分比坐标'}
                      </span>
                      {debugPoint && (
                        <button
                          type="button"
                          className="atlas-debug-copy-btn"
                          onClick={handleCopyDebugJson}
                        >
                          {debugCopied ? '已复制 JSON' : '复制 JSON 片段'}
                        </button>
                      )}
                    </div>
                    {debugPoint && (
                      <pre className="atlas-debug-code">{debugJsonSnippet}</pre>
                    )}
                  </div>
                )}
              </div>

              <section className="atlas-study" aria-label="本图词汇">
                {activeHotspot && (
                  <article className="kit-entry-card"
                    onTouchStart={e => {
                      const t = e.touches[0];
                      swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
                    }}
                    onTouchCancel={() => { swipe.current = null; }}
                    onTouchEnd={e => {
                      const start = swipe.current;
                      swipe.current = null;
                      if (!start) return;
                      const dx = e.changedTouches[0].clientX - start.x;
                      const dy = e.changedTouches[0].clientY - start.y;
                      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) moveWord(dx < 0 ? 1 : -1);
                    }}>
                    <div className="atlas-toolbar">
                      <span className="atlas-picker">
                        本图词汇 · <span>{wordIndex + 1}/{hotspots.length}</span>
                      </span>
                      {videoLink}
                    </div>
                    <div className="atlas-reading" key={currentSlide.id + '/' + activeHotspot.id}>
                      <div className="kit-entry-top">
                        <div aria-live="polite">
                          <h2>{activeHotspot.word}</h2>
                          {activeHotspot.phonetic && <p className="kit-phonetic">{activeHotspot.phonetic}</p>}
                        </div>
                        <span className="phrase-audio-control">
                          <button type="button" className="phrase-audio-button" aria-pressed={isSpeaking}
                            aria-label={`${isSpeaking ? '停止发音' : '听发音'} ${activeHotspot.word}`}
                            onClick={() => isSpeaking ? stopAudio() : playHotspotAudio(activeHotspot)}>
                            {isSpeaking ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                          </button>
                        </span>
                      </div>
                      <div className="atlas-definition">
                        <p className="kit-meaning">{activeHotspot.meaning_zh}</p>
                        {feedLink}
                      </div>
                      <div className="atlas-context">
                        <div className="atlas-example-row">
                          <p className="kit-example-sentence">“{activeHotspot.example}”</p>
                          <button className="atlas-speaker" type="button" aria-pressed={readingExample}
                            aria-label={readingExample ? '停止朗读例句' : '朗读英文例句'}
                            onClick={() => readingExample ? stopAudio() : playHotspotAudio(activeHotspot, 'example')}>
                            {readingExample ? <Pause size={16} fill="currentColor" /> : <Volume2 size={19} />}
                          </button>
                        </div>
                        <p className="kit-meaning atlas-example-zh">{activeHotspot.example_zh || '\u00a0'}</p>
                      </div>
                      {audioError && <small role="status">{audioError}</small>}
                    </div>
                    <div className="atlas-chips" ref={chipsRef} aria-label="本图词汇列表" onTouchStart={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}>
                      {hotspots.map(h => (
                        <button key={h.id} type="button"
                          className={`atlas-chip${h.id === activeHotspot.id ? ' is-active' : ''}`}
                          aria-pressed={h.id === activeHotspot.id}
                          onClick={() => handleSelectHotspot(h)}>
                          {h.word}
                        </button>
                      ))}
                    </div>
                    <div className="atlas-playbar kit-nav-controls">
                      <button type="button" className="atlas-prev kit-secondary" disabled={position <= 0} onClick={() => jumpTopic(-1)}>‹ 上一个</button>
                      <button type="button" className="atlas-next kit-primary" disabled={!nextTopic} onClick={() => jumpTopic(1)}>下一个 ›</button>
                    </div>
                  </article>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {/* 原地居中视频浮窗 Modal */}
      {isVideoOpen && resolvedVideoUrl && (
        <AtlasVideo src={resolvedVideoUrl} title={topic?.title || '完整视频'}
          subtitles={currentSlide?.subtitles} onClose={() => setIsVideoOpen(false)} />
      )}
    </main>
  );
}