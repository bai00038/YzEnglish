// src/app/pages/AtlasPage.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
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

export default function AtlasPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const isDebugMode = searchParams.get('debug') === 'true';

  // ==================== 列表页状态 ====================
  const [manifest, setManifest] = useState<AtlasManifest | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [listLoading, setListLoading] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  // ==================== 详情页状态 ====================
  const [topic, setTopic] = useState<AtlasTopicDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isVideoOpen, setIsVideoOpen] = useState<boolean>(false);

  // ?debug=true 取点坐标状态
  const [debugPoint, setDebugPoint] = useState<DebugPoint | null>(null);
  const [debugCopied, setDebugCopied] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  // 停止当前所有发音（OSS 音频 + 浏览器 speechSynthesis）
  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  // 播放指定热点发音：优先 OSS audio_url，本地无音频时无缝回退 speechSynthesis 朗读英文词条
  const playHotspotAudio = useCallback(
    (hotspot: AtlasHotspot) => {
      stopAudio();

      const speakFallback = () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        const utterance = new SpeechSynthesisUtterance(hotspot.word);
        utterance.lang = 'en-CA';
        utterance.rate = 0.94;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      };

      const resolvedAudio = resolveAtlasAssetUrl(hotspot.audio_url);
      if (resolvedAudio) {
        const audio = new Audio(resolvedAudio);
        audioRef.current = audio;
        setIsSpeaking(true);
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => {
          setIsSpeaking(false);
          speakFallback();
        };
        audio.play().catch(() => {
          setIsSpeaking(false);
          speakFallback();
        });
      } else {
        speakFallback();
      }
    },
    [stopAudio]
  );

  // 加载列表页数据
  useEffect(() => {
    if (slug) return;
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
  }, [slug]);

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
        const firstHotspot = data.slides[0]?.hotspots?.[0];
        setSelectedHotspotId(firstHotspot ? firstHotspot.id : null);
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
    [topic, stopAudio]
  );

  // 点击圆点或词条胶囊：切换高亮 + 立即自动播放发音
  const handleSelectHotspot = useCallback(
    (hotspot: AtlasHotspot) => {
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

  // 触控左右滑动切换多图
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || !topic || topic.slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;

    if (Math.abs(deltaX) < 42) return;
    if (deltaX < 0) {
      handleSelectSlide((activeSlideIndex + 1) % topic.slides.length);
    } else {
      handleSelectSlide((activeSlideIndex - 1 + topic.slides.length) % topic.slides.length);
    }
  };

  // ==================== 渲染分支 1：专题列表页 /atlas ====================
  if (!slug) {
    const topics = manifest?.topics ?? [];
    const categories = ['全部', ...Array.from(new Set(topics.map((t) => t.category).filter(Boolean)))];
    const filteredTopics =
      selectedCategory === '全部'
        ? topics
        : topics.filter((t) => t.category === selectedCategory);

    return (
      <main className="atlas-page">
        <div className="atlas-container">
         <PageHeading subtitle="LIFE ATLAS">生活图鉴</PageHeading>
<p className="atlas-topic-subtitle">点亮画面里的呼吸灯圆点，听地道加拿大家庭与日常物品的纯英文表达</p>


          {categories.length > 1 && (
            <div className="atlas-filter-bar" role="tablist" aria-label="图鉴分类">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`atlas-filter-chip ${selectedCategory === cat ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {listLoading && <p>正在加载生活图鉴...</p>}
          {listError && <p role="alert">{listError}</p>}

          {!listLoading && !listError && (
            <div className="atlas-grid">
              {filteredTopics.map((item) => (
                <Link
                  key={item.slug}
                  to={`/atlas/${item.slug}`}
                  className="atlas-topic-card"
                >
                  <div className="atlas-topic-cover-wrap">
                    <img
                      src={resolveAtlasAssetUrl(item.cover_url)}
                      alt={item.title}
                      className="atlas-topic-cover"
                      loading="lazy"
                    />
                    <span className="atlas-topic-badge">{item.code}</span>
                  </div>
                  <div className="atlas-topic-body">
                    <h2 className="atlas-topic-title">{item.title}</h2>
                    <p className="atlas-topic-subtitle">{item.subtitle}</p>
                    <div className="atlas-topic-meta">
                      <span>{item.category}</span>
                      <span>
                        {item.slide_count} 张实景 · {item.word_count} 个词条
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    );
  }

  // ==================== 渲染分支 2：交互点读详情页 /atlas/:slug ====================
  const slides = topic?.slides ?? [];
  const currentSlide = slides[activeSlideIndex] ?? slides[0];
  const hotspots = currentSlide?.hotspots ?? [];
  const activeHotspot =
    hotspots.find((h) => h.id === selectedHotspotId) ?? hotspots[0] ?? null;
  const hasMultipleSlides = slides.length > 1;
  const resolvedVideoUrl = resolveAtlasAssetUrl(currentSlide?.video_url);

  return (
    <main className="atlas-page">
      <div className="atlas-container">
        <div className="atlas-detail-topbar">
          <Link to="/atlas" className="atlas-back-btn">
            ← 返回生活图鉴
          </Link>
          {topic?.code && <span className="atlas-code-pill">{topic.code}</span>}
        </div>

        {detailLoading && <p>正在加载交互图鉴...</p>}
        {detailError && <p role="alert">{detailError}</p>}

        {!detailLoading && !detailError && topic && currentSlide && (
          <>
            <PageHeading subtitle={topic.code || 'LIFE ATLAS'}>{topic.title}</PageHeading>
{topic.subtitle && <p className="atlas-topic-subtitle">{topic.subtitle}</p>}


            {/* 多图时显示空间/分页标签；单图时自动隐藏 */}
            {hasMultipleSlides && (
              <div className="atlas-slide-tabs" role="tablist" aria-label="图鉴分屏切换">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeSlideIndex}
                    className={`atlas-slide-tab ${idx === activeSlideIndex ? 'is-active' : ''}`}
                    onClick={() => handleSelectSlide(idx)}
                  >
                    {s.tab_name}
                  </button>
                ))}
              </div>
            )}

            <div className="atlas-stage-layout">
              {/* 左栏：严格锁定宽高比的互动画面 */}
              <div className="atlas-canvas-column">
                <div
                  ref={stageRef}
                  className={`atlas-image-stage ${isDebugMode ? 'is-debug-mode' : ''}`}
                  style={{ aspectRatio: currentSlide.aspect_ratio || '3 / 4' }}
                  onClick={handleStageClick}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  <img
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

                  {/* 多图切换箭头与底部指示点 */}
                  {hasMultipleSlides && (
                    <>
                      <button
                        type="button"
                        className="atlas-nav-arrow is-prev"
                        aria-label="Previous slide"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSlide(
                            (activeSlideIndex - 1 + slides.length) % slides.length
                          );
                        }}
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        className="atlas-nav-arrow is-next"
                        aria-label="Next slide"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSlide((activeSlideIndex + 1) % slides.length);
                        }}
                      >
                        ›
                      </button>
                      <div className="atlas-slide-dots">
                        {slides.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            aria-label={s.tab_name}
                            className={`atlas-slide-dot ${
                              idx === activeSlideIndex ? 'is-active' : ''
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectSlide(idx);
                            }}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {/* ?debug=true 取点红点标记 */}
                  {isDebugMode && debugPoint && (
                    <span
                      className="atlas-debug-marker"
                      style={{ top: `${debugPoint.top}%`, left: `${debugPoint.left}%` }}
                    />
                  )}
                </div>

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

              {/* 右栏 / 下方：100% 纯英文沉浸详情卡 */}
              <section className="atlas-detail-card" aria-live="polite">
                {currentSlide.room_intro && (
                  <p className="atlas-room-intro">{currentSlide.room_intro}</p>
                )}

                {/* 单词胶囊快速切换 */}
                <div className="atlas-word-pills" role="list" aria-label="Vocabulary hotspots">
                  {hotspots.map((hs) => {
                    const isSelected = activeHotspot?.id === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        className={`atlas-word-pill ${isSelected ? 'is-active' : ''}`}
                        onClick={() => handleSelectHotspot(hs)}
                      >
                        {hs.word}
                      </button>
                    );
                  })}
                </div>

                {activeHotspot && (
                  <div className="atlas-active-entry">
                    <div className="atlas-entry-header">
                      <div>
                        <h2 className="atlas-entry-word">{activeHotspot.word}</h2>
                        {activeHotspot.phonetic && (
                          <span className="atlas-entry-phonetic">
                            {activeHotspot.phonetic}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        className={`atlas-replay-btn ${isSpeaking ? 'is-playing' : ''}`}
                        onClick={() => playHotspotAudio(activeHotspot)}
                      >
                        {isSpeaking ? '🔊 Playing...' : '▶ Replay'}
                      </button>
                    </div>

                    <div className="atlas-entry-block">
                      <span className="atlas-entry-label">In Context</span>
                      <p className="atlas-entry-example">“{activeHotspot.example}”</p>
                    </div>

                                       <Link
                      to={`/kit?mode=feed&q=${encodeURIComponent(activeHotspot.word)}`}
                      className="atlas-kit-link"
                    >
                      See “{activeHotspot.word}” in Real Sentences →
                    </Link>

                  </div>
                )}

                {/* 当前 slide 配置了 video_url 时显示原地视频播放按钮 */}
                {resolvedVideoUrl && (
                  <button
                    type="button"
                    className="atlas-watch-video-btn"
                    onClick={handleOpenVideo}
                  >
                    ▶ Watch Full Video
                  </button>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {/* 原地居中视频浮窗 Modal */}
      {isVideoOpen && resolvedVideoUrl && (
        <div
          className="atlas-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={topic?.title || 'Full Video'}
          onClick={() => setIsVideoOpen(false)}
        >
          <div
            className="atlas-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="atlas-modal-header">
              <h3 className="atlas-modal-title">
                {topic?.title} — {currentSlide?.tab_name}
              </h3>
              <button
                type="button"
                className="atlas-modal-close"
                aria-label="Close video"
                onClick={() => setIsVideoOpen(false)}
              >
                ✕
              </button>
            </div>
            <video
              src={resolvedVideoUrl}
              className="atlas-modal-video"
              controls
              autoPlay
              playsInline
            />
          </div>
        </div>
      )}
    </main>
  );
}