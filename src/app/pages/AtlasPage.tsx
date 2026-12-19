import { MembershipUnlockModal } from '../components/MembershipUnlockModal';
import { useMembershipAccess } from '@/data/membership';
import { trialLimit, trialKey, readTrial, visitAtlas, isTrialLocked } from '@/data/atlasTrial';
import './atlas-trial.css';
import { loadKitCatalogue } from '@/data/kit';
import { orderedEntries } from '@/data/kit-feed';
import { useAsyncData } from '@/data/useAsyncData';
import { AtlasVideo } from '../components/AtlasVideo';
// src/app/pages/AtlasPage.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, RotateCcw, ChevronLeft, ChevronRight, ChevronDown, ArrowRight, LockKeyhole, Scan } from 'lucide-react';
import '../../styles/kit.css';
import '../../styles/kit-feed.css';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';


import {
  AtlasHotspot,
  AtlasWord,
  AtlasManifest,
  AtlasTopicDetail,
  fetchAtlasManifest,
  fetchAtlasTopic,
  resolveAtlasAssetUrl,
} from '../../data/atlas';
import '../../styles/atlas.css';

const AtlasRoam = React.lazy(() => import('../components/AtlasRoam'));

interface DebugPoint {
  top: number;
  left: number;
}

function matchWord(detail: AtlasTopicDetail, query: string) {
  if (!query) return;
  for (const [index, slide] of detail.slides.entries()) {
    const word = (slide.pano_hotspots ?? slide.hotspots).find(h => [h.word, h.meaning_zh].some(t => t?.toLowerCase().includes(query)));
    if (word) return { index, id: word.id, label: [word.word, word.meaning_zh].join(" ") };
  }
}

function AtlasFilter({ title, value, options, onChange }: {
  title: string; value: string; options: string[]; onChange: (value: string) => void;
}) {
  return <label className="atlas-select" data-active={!!value}>
    <select aria-label={title} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{options.includes(title) ? "全部场景" : title}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
    <ChevronDown size={15} />
  </label>;
}

export default function AtlasPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const kit = useAsyncData(loadKitCatalogue, []);
  const feedEntries = useMemo(() => kit.data && orderedEntries(kit.data), [kit.data]);
  const navigate = useNavigate();
  const [draft, setDraft] = useState<URLSearchParams | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const params = draft ?? searchParams;
  const query = (params.get('q') || '').trim().toLowerCase();
  const category = params.get('category') || '';
  const format = params.get('format') || '';
  const filtersActive = !!(query || category || format);
  const { isUnlocked } = useMembershipAccess();
  const [visited, setVisited] = useState(readTrial);
  const lastOpen = useRef('');
  const member = useRef(isUnlocked);
  member.current = isUnlocked;
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === trialKey) setVisited(readTrial());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const locked = (id: string) => isTrialLocked(visited, id, isUnlocked);
  const updateFilter = (key = '', value = '') => {
    const next = new URLSearchParams(params);
    if (!key) for (const k of ['q', 'category', 'format', 'video']) next.delete(k);
    else if (value) next.set(key, value);
    else next.delete(key);
    if (key) setDraft(next);
    else {
      setDraft(null);
      navigate({ search: next.toString() }, { replace: true, preventScrollReset: true });
    }
  };
  const expanded = !!draft;
  useEffect(() => {
    if (!expanded) return;
    const dismiss = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) setDraft(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setDraft(null); }
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);
  const isDebugMode = import.meta.env.DEV && searchParams.get('debug') === 'true';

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

  const playback = useRef(0);
  const [audioError, setAudioError] = useState('');
  const [speaking, setSpeaking] = useState<'word' | 'example' | null>(null);
  const [isVideoOpen, setIsVideoOpen] = useState<boolean>(false);

  // ?debug=true 取点坐标状态
  const [debugPoint, setDebugPoint] = useState<DebugPoint | null>(null);
  const [debugCopied, setDebugCopied] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioRate = useRef(1);
  const changeAudioRate = useCallback((rate: number) => {
    audioRate.current = rate;
    const audio = audioRef.current;
    if (audio) audio.defaultPlaybackRate = audio.playbackRate = rate;
  }, []);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const imageSwipe = useRef<{ x: number; y: number } | null>(null);

  // 单词和例句共用一个播放器。切换时也中止尚未加载完成的音频。
  const resetPlayer = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audio.hasAttribute('src')) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }, []);

  const stopAudio = useCallback(() => {
    playback.current++;
    setAudioError('');
    resetPlayer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(null);
  }, [resetPlayer]);

  // 播放指定热点发音：优先 OSS audio_url，本地无音频时无缝回退 speechSynthesis 朗读英文词条
  const playHotspotAudio = useCallback(
    (hotspot: AtlasWord, part: 'word' | 'example' = 'word', ended?: () => void) => {
      stopAudio();

      const token = playback.current;
      setSpeaking(part);
      const finish = (failed = false) => {
        if (token !== playback.current) return;
        setSpeaking(null);
        if (failed) setAudioError('发音暂不可用');
        ended?.();
      };
      let triedSpeech = false;
      const speakFallback = () => {
        if (token !== playback.current || triedSpeech) return;
        triedSpeech = true;
        resetPlayer();
        if (!('speechSynthesis' in window)) return finish(true);
        const voice = new SpeechSynthesisUtterance(hotspot[part]);
        voice.lang = 'en-CA';
        voice.rate = audioRate.current;
        voice.onend = () => finish();
        voice.onerror = () => finish(true);
        window.speechSynthesis.speak(voice);
      };
      const url = resolveAtlasAssetUrl(part === 'word' ? hotspot.audio_url : hotspot.example_audio_url);
      if (!url) return speakFallback();
      const audio = audioRef.current ??= new Audio();
      audio.defaultPlaybackRate = audioRate.current;
      audio.src = url;
      audio.playbackRate = audioRate.current;
      audio.onended = () => finish();
      audio.onerror = speakFallback;
      audio.play().catch(speakFallback);
    },
    [resetPlayer, stopAudio]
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

  const topics = manifest?.topics ?? [];
  const ready = !!manifest;
  const matches = topics.filter(item => {
    if (category && category !== item.category) return false;
    if (format && format !== (item.slide_count > 1 ? '多图' : '单图')) return false;
    return !query || [item.code, item.title, item.subtitle, item.category, ...(item.keywords ?? [])].some(t => t?.toLowerCase().includes(query))
      || item.words.some(pair => pair.some(t => t.toLowerCase().includes(query)));
  });
  const current = topics.find(item => item.slug === slug);
  const blocked = !!current && locked(current.slug);
  const onReady = useCallback(() => {
    if (!slug) return;
    lastOpen.current = slug;
    if (!isUnlocked && !visited.includes(slug)) {
      visitAtlas(slug).then(setVisited).catch(() => setDetailError('无法保存试用记录，请允许浏览器存储后重试。'));
    }
  }, [slug, isUnlocked, visited]);
  const position = matches.findIndex(item => item.slug === slug);
  const firstMatch = matches[0]?.slug;
  const goToTopic = (next: string) => {
    stopAudio();
    panel.current?.querySelector("input")?.blur();
    setDraft(null);
    navigate({ pathname: '/atlas/' + next, search: params.toString() },
      { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    if (draft || !slug || !filtersActive || !ready) return;
    if (position < 0 && firstMatch) goToTopic(firstMatch);
    else if (!firstMatch && !detailLoading && topic?.slug === slug) setDraft(new URLSearchParams(searchParams));
  }, [slug, ready, position, firstMatch, searchParams, topic, detailLoading]);
  useEffect(() => {
    if (draft || !topic || topic.slug !== slug || !query) return;
    const hit = matchWord(topic, query);
    setActiveSlideIndex(hit?.index ?? Math.max(0, topic.slides.findIndex(s => s.tab_name?.toLowerCase().includes(query))));
  }, [topic, slug, searchParams]);

  // 加载详情页数据
  useEffect(() => {
    if (!current || blocked) {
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

    fetchAtlasTopic(current)
      .then((data) => {
        if (cancelled) return;
        setTopic(data);

        const first = data.slides[0]?.hotspots[0];
        setActiveSlideIndex(0);
        setSelectedHotspotId(first?.id ?? null);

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
  }, [current, blocked, stopAudio]);

  // Warm only adjacent images so the next set of hotspots appears with its picture.
  useEffect(() => {
    if (!topic || topic.slides.length < 2) return;
    const count = topic.slides.length;
    const neighbors = new Set([(activeSlideIndex + 1) % count, (activeSlideIndex + count - 1) % count]);
    for (const index of neighbors) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = resolveAtlasAssetUrl(topic.slides[index].image_url);
    }
  }, [topic, activeSlideIndex]);

  // 切换 slide 时默认选中该页第一个词条，并清空取点红点
  const handleSelectSlide = useCallback(
    (index: number) => {
      if (!topic) return;
      const clamped = Math.max(0, Math.min(index, topic.slides.length - 1));
      stopAudio();
      setActiveSlideIndex(clamped);

      setDebugPoint(null);
      const nextFirst = topic.slides[clamped]?.hotspots?.[0];
      setSelectedHotspotId(nextFirst ? nextFirst.id : null);
    },
    [topic, stopAudio, isDebugMode]
  );

  const handleSelectHotspot = (hotspot: AtlasHotspot) => {
    setSelectedHotspotId(hotspot.id);
    playHotspotAudio(hotspot);
  };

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
  const exit = () => {
    stopAudio();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/', { replace: true });
  };
  const loading = (message: string) => <main className="atlas-wait">
    <p role="status">{message}</p>
    {(detailError || listError) && <button onClick={() => window.location.reload()}>重新加载</button>}
    <button onClick={exit}>退出图鉴</button>
  </main>;
  if (listLoading || listError || !topics.length) return loading(listError || (listLoading ? '正在加载生活图鉴…' : '暂无生活图鉴'));
  if (!slug) {
    const resume = isUnlocked ? matches[0] ?? topics[0] : matches.find(item => visited.includes(item.slug));
    if (resume) return <Navigate replace to={{ pathname: '/atlas/' + resume.slug, search: searchParams.toString() }} />;
    return <main className="atlas-choices">
      <button onClick={exit}>← 返回</button>
      <h1>生活图鉴<span>已选 {visited.length} / {trialLimit}</span></h1>
      <p>免费任选 {trialLimit} 个图鉴，重复进入不占名额。</p>
      {filtersActive && <button onClick={() => updateFilter()}>清空筛选</button>}
      <div>{matches.map(item => <button key={item.slug} onClick={() => goToTopic(item.slug)}>
        <img src={item.cover_url} alt="" loading="lazy" />
        <strong>{item.title.replace(/图鉴$/, '')}</strong>
        {locked(item.slug) && <LockKeyhole aria-label="会员解锁" size={16}/>}
      </button>)}</div>
    </main>;
  }
  if (!current) return loading('该图鉴暂不可用');
  if (blocked) return <MembershipUnlockModal open onOpenChange={open => {
    if (open || member.current) return;
    const back = lastOpen.current;
    navigate(back && !locked(back) ? '/atlas/' + back : '/atlas', { replace: true });
  }}/>;
  if (detailError) return loading(detailError);
  if (topic?.slug !== slug || !currentSlide || detailLoading) return loading('正在加载图鉴…');
  const hasMultipleSlides = slides.length > 1;
  const ratio = currentSlide.aspect_ratio || '3 / 4';
  const resolvedVideoUrl = resolveAtlasAssetUrl(currentSlide.video_url);
  // Keep the authoring surface in original image coordinates.
  if (isDebugMode) return <main className="atlas-page"><div className="atlas-container">
              <div className="atlas-canvas-column">
                <div
                  ref={stageRef}
                  className="atlas-image-stage is-debug-mode"
                  style={{ aspectRatio: ratio }}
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

  </div></main>;

  const applied = searchParams.get('q')?.trim().toLowerCase() || '';
  const target = matchWord(topic, applied);
  return <main>
    <React.Suspense fallback={loading('正在加载图鉴…')}>
      <AtlasRoam onReady={onReady} key={slug + '/' + activeSlideIndex} title={topic.title} slide={currentSlide}
        feedEntries={feedEntries} kitError={!!kit.error}
        changeAudioRate={changeAudioRate} playing={speaking} error={audioError} play={playHotspotAudio} stop={stopAudio} exit={exit}
        targetId={target?.index === activeSlideIndex ? target.id : undefined}
        toolbar={<div className="atlas-tools" ref={panel}>
        <button type="button" className="atlas-filter-toggle" aria-label={expanded ? "收起筛选" : "筛选"} aria-expanded={expanded}
          aria-controls="atlas-filters" data-active={filtersActive}
          onClick={() => setDraft(expanded ? null : new URLSearchParams(searchParams))}>
          <SlidersHorizontal size={17}/><span>{expanded ? '收起' : '筛选'}</span>
        </button>
        <div id="atlas-filters" className="atlas-filter-panel">
        <form onSubmit={e => { e.preventDefault(); if (ready && firstMatch) goToTopic(firstMatch); }}>
          <div className="finder-search"><input type="search" onClick={() => { if (!draft) setDraft(new URLSearchParams(searchParams)); }} aria-label="搜索图鉴" placeholder="搜索场景、编号或中英文词汇"
            value={params.get('q') || ''} onChange={e => updateFilter('q', e.target.value)} />
            <button aria-label="搜索" disabled={!ready || !firstMatch}><Search size={20}/></button>
          </div>
          <div className="atlas-dropdowns">
            <AtlasFilter title="生活场景" value={category} options={[...new Set(topics.map(t => t.category).filter(Boolean))]}
              onChange={v => updateFilter('category', v)} />
            {new Set(topics.map(t => t.slide_count > 1)).size > 1 && <AtlasFilter title="图片数量" value={format} options={['单图', '多图']} onChange={v => updateFilter('format', v)} />}
          </div>

        <div className="finder-count"><span role="status">{listError || (ready ? matches.length + ' 个图鉴' : '正在查找…')}</span>
          <button type="button" disabled={!filtersActive} onClick={() => updateFilter()}><RotateCcw size={14}/>清空</button>
        </div>
        </form>
        {draft && <div className="atlas-results" role="region" tabIndex={0} aria-label="搜索结果">
        <div className="finder-results">
          {ready && !matches.length && <p>没有匹配的图鉴，试试其他关键词或清空筛选。</p>}
          {ready && matches.map(item => {
            const hit = query && item.words.find(pair => pair.some(t => t.toLowerCase().includes(query)));
            return <button key={item.slug} aria-current={item.slug === slug}
            onClick={() => goToTopic(item.slug)}>
            <img src={resolveAtlasAssetUrl(item.cover_url)} alt="" loading="lazy" />
            <span>{item.title.replace(/\s*图鉴\s*$/, '') || item.title}<small>{(hit && hit.join(' ')) || item.subtitle || item.category}</small></span>
            {locked(item.slug) ? <LockKeyhole size={17} aria-label="会员解锁"/> : item.has_pano
              ? <Scan size={18} aria-label="全景"/> : <ArrowRight size={17}/>}
          </button>;
          })}
        </div>
        </div>}
        </div>
      </div>}
        video={resolvedVideoUrl ? handleOpenVideo : undefined}
        previous={ready && position > 0 ? () => goToTopic(matches[position - 1].slug) : undefined}
        next={ready && position >= 0 && matches[position + 1] ? () => goToTopic(matches[position + 1].slug) : undefined}
        slides={slides} slideIndex={activeSlideIndex} changeSlide={handleSelectSlide} />
    </React.Suspense>
      {/* 原地居中视频浮窗 Modal */}
      {isVideoOpen && resolvedVideoUrl && (
        <AtlasVideo src={resolvedVideoUrl} title={topic?.title || '完整视频'}
          subtitles={currentSlide?.subtitles} onClose={() => setIsVideoOpen(false)} />
      )}
    </main>;
}
