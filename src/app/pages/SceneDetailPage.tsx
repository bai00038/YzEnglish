import { siteLanguage, translatedSubtitle } from "@/config/site-language";
import { useSplitPlayer } from "@/lib/split-player";
import { sentencePlaybackRange } from "@/lib/split-player/sentence-range";
import { useScenePlayback } from "@/app/components/ScenePlaybackProvider";
import { LoopToggle } from "@/app/components/LoopToggle";
import { PageHeading } from "@/app/components/PageHeading";
import { buildSceneHref, getSceneNavigation } from "@/data/scene-navigation";
import { useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { ChevronRight, ChevronLeft, Download, Info, LoaderCircle, LockKeyhole, Play, Volume2 } from "lucide-react";
import { useSceneDetail } from "@/data/scenes-access";
import { useCollection } from "@/data/collections-access";
import { getSceneCategoryLabel, getSceneCardCategoryLabelEn } from "@/data/scene-categories";
import { ErrorState } from "@/app/components/DataState";
import { AsyncPageSkeleton } from "@/app/components/AsyncPageSkeleton";
import { DictationPractice, type DictationLineInput } from "@/app/components/DictationPractice";
import { MembershipUnlockModal } from "@/app/components/MembershipUnlockModal";
import "@/styles/kit.css";
import { playKitTts, stopKitAudio, useKitAudio } from "@/data/kit-audio";
import { normalizeKitText } from "@/data/kit";
import { useMobileStudyVideo } from "@/app/hooks/useMobileStudyVideo";
import "@/styles/scene-study.css";
import { SentenceListeningCard } from "@/app/components/SentenceListeningCard";
import { SceneVideoControls } from "@/app/components/SceneVideoControls";
import { SceneKitText } from "@/app/components/SceneKitText";
import { buildSceneSpeakers, normalizeSpeaker, SPEAKER_STYLES } from "@/data/speakerRoles";
import { getSceneProgressId, readLearningProgress, updateLearningPosition, writeLearningProgress, type LearningStep } from "@/data/learning-progress";
import { membershipErrorMessage, requestProtectedAssetUrl, SECURE_MEMBERSHIP_ENABLED, useMembershipAccess } from "@/data/membership";
import { BATCH_SIGNING_ENABLED, requestSceneAssetBatch, requireBatchAsset } from '@/data/scene-asset-urls';
import type { CultureTipItem, KeyExpressionItem } from "@/data/types";

// Key Expressions card — expressionEn/expressionZh, the only two fields
// KeyExpressionItem has (public.key_expressions.usage_en/usage_zh/
// example_en/example_zh were dropped entirely — see
// supabase/migrations/0026_simplify_key_expressions_and_culture_tips.sql).
// Fixed short height, two per row on desktop.
function KeyExpressionCard({
  item,
  isFirstRow,
  isLastRow,
  isLastItem,
  enGloss = false,
}: {
  item: KeyExpressionItem;
  isFirstRow: boolean;
  isLastRow: boolean;
  isLastItem: boolean;
  enGloss?: boolean;
}) {
  const audio = useKitAudio();
  const selected = audio.id === `tts:${normalizeKitText(item.expressionEn)}`;
  const active = selected && !audio.error;
  const playExpression = () => { void playKitTts(item.expressionEn, undefined, { boost: true, interruptMedia: false }); };
  return (
    <div className={`group block w-full text-left border-b border-dashed border-primary/15 py-4 first:pt-0 ${isFirstRow ? "md:pt-0" : ""} ${isLastRow ? "md:border-b-0 md:pb-0" : ""} ${isLastItem ? "border-b-0 pb-0" : ""}`}>
      <div className="flex items-start gap-3">
        <button type="button" className="min-w-0 flex-1 cursor-pointer text-left font-serif text-[20px] leading-snug text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary" aria-label={`听发音 ${item.expressionEn}`} aria-pressed={active} onClick={playExpression}>{item.expressionEn}</button>
        <button type="button" className="phrase-audio-control" aria-label={`听发音 ${item.expressionEn}`} aria-pressed={active}
          onClick={playExpression}>
          <span className={`mt-1 block flex-none transition-opacity ${active ? "text-primary opacity-100" : "text-primary opacity-50 group-hover:opacity-100"}`}>
            {active && audio.loading ? <LoaderCircle size={16} className="animate-spin" /> : <Volume2 size={17} />}
          </span>
          {selected && audio.error && <span role="status" className="phrase-audio-error">{audio.error}</span>}
        </button>
      </div>
      <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{enGloss && item.explanationEn ? item.explanationEn : item.expressionZh}</p>
    </div>
  );
}

// Culture & Local Tips card — bodyEn/bodyZh, the only two fields
// CultureTipItem has (public.culture_tips.title_en/title_zh were dropped
// entirely — see
// supabase/migrations/0026_simplify_key_expressions_and_culture_tips.sql).
// The card header is always "Tip N", generated from this item's 1-based
// position in the already sort_order-ascending array (see
// cultureTipItems in SceneDetailPage below).
function CultureTipCard({ item, tipNumber, en = false }: { item: CultureTipItem; tipNumber: number; en?: boolean }) {
  return (
    <div className="border-b border-dashed border-primary/15 py-4 first:pt-0 last:border-0 last:pb-0">
      <div className="flex items-start gap-2">
        <Info size={14} className="mt-1 flex-shrink-0 text-primary" />
        <p className="font-serif text-[19px] leading-snug text-primary">Local note {tipNumber}</p>
      </div>
      <p className="mt-2 text-[14px] font-semibold leading-relaxed text-foreground">{item.bodyEn}</p>
      {item.bodyZh && !en && <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{item.bodyZh}</p>}
    </div>
  );
}

function StepHeading({ number, title, hint, titleId }: { number: string; title: string; hint: string; titleId?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 max-[480px]:mb-4 max-[480px]:gap-x-3">
      <span className="font-serif text-[29px] italic leading-none text-primary/55 max-[1024px]:hidden">{number}</span>
      <h2 id={titleId} tabIndex={titleId ? -1 : undefined} className="text-[20px] font-black tracking-tight text-primary max-[1024px]:font-bold md:text-[22px]">{title}</h2>
      <p className="text-[13px] font-medium text-muted-foreground md:text-[14px]">{hint}</p>
    </div>
  );
}

// Playback-speed control — the same rate applies to normal continuous
// playback, single-line playback, repeat playback, and any future
// dictation mode, since they all drive the shared audio master clock
// (see the playbackRate effect below). 1 is always the default.
const PLAYBACK_RATES = [0.8, 1, 1.2] as const;
const SUBTITLE_STORAGE_KEY = "yzenglish:videoSubtitleMode";
const subtitleOptions = [
  ["off", "Off"], ["en", "EN"],
  ["local", siteLanguage.subtitles.local], ["dual", siteLanguage.subtitles.dual],
] as const;
type SubtitleMode = typeof subtitleOptions[number][0];

function readSubtitleMode(): SubtitleMode {
  try {
    const saved = window.localStorage.getItem(SUBTITLE_STORAGE_KEY);
    return subtitleOptions.find(([mode]) => mode === saved)?.[0] ?? "dual";
  } catch {
    return "dual";
  }
}

const PLAYBACK_RATE_STORAGE_KEY = "yzenglish:playbackRate";

function sanitizePdfFilenamePart(value: string) {
  return value
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

const STUDY_TABS = [
  { key: "listening", num: "01", en: "Sentence Listening", zh: "单句精听" },
  { key: "dictation", num: "02", en: "Dictation", zh: "听写" },
] as const;
type StudyTabKey = (typeof STUDY_TABS)[number]["key"];

export function SceneDetailPage({ bilingualMode, setBilingualMode }: {
  bilingualMode: boolean;
  setBilingualMode: (v: boolean) => void;
}) {
  const { slug } = useParams<{ slug: string }>();
  const { pathname } = useLocation();
  const en = pathname.startsWith("/en/");
  const prefix = en ? "/en" : "";
  const player = useSplitPlayer();
  const { openScene, episodeLoop, setEpisodeLoop } = useScenePlayback();
  const [searchParams] = useSearchParams();
  const sceneNavigation = getSceneNavigation(searchParams);
  const adjacentSceneHref = (nextSlug: string) => `${prefix}${buildSceneHref(nextSlug, { from: sceneNavigation.from })}`;
  const returnTo = en && !sceneNavigation.from ? "/en/explore" : sceneNavigation.returnTo;
  const returnLabel = en ? (sceneNavigation.from ? "Back to My Learning" : "Back to Scenes") : sceneNavigation.returnLabel;
  const sectionLabel = en ? (sceneNavigation.from ? "My Learning" : "Scenes") : sceneNavigation.section;
  const { data, loading, error } = useSceneDetail(slug ?? "");
  const { isUnlocked } = useMembershipAccess();
  const [membershipModalOpen, setMembershipModalOpen] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descOverflows, setDescOverflows] = useState(false);
  const mobileDescRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // Offer the 展开 toggle only when the two-line clamp actually
    // hides text; a description that fits shows no toggle at all.
    if (descriptionExpanded) return;
    const el = mobileDescRef.current;
    if (!el) return;
    const measure = () => setDescOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [descriptionExpanded, data]);
  const [episodeBarHidden, setEpisodeBarHidden] = useState(false);
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      setEpisodeBarHidden(Boolean(target?.closest("input, textarea, [contenteditable='true']")));
    };
    const onFocusOut = () => setEpisodeBarHidden(false);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
  const scene = data?.scene ?? null;
  const progressSceneId = scene ? getSceneProgressId(scene) : "";
  const shouldResumeProgress = searchParams.get("resume") === "1";
  const { data: collection } = useCollection(scene?.collectionId ?? "");
  const content = scene?.content;
  const related = data?.related ?? [];
  // Language module data — sourced from public.key_expressions/
  // public.culture_tips (falling back to legacy scenes.tips only when a
  // scene has no rows in the new tables yet; see "Temporary legacy Tips
  // fallback" in src/data/scenes-access.ts). Already sort_order-ascending
  // as fetched/derived there — never re-sorted or filtered by title here.
  const keyExpressionItems = content?.keyExpressions ?? [];
  const cultureTipItems = content?.cultureTips ?? [];
  const prevScene = data?.prevScene ?? undefined;
  const nextScene = data?.nextScene ?? undefined;
  const canAccessMemberContent = scene?.isFreeExperience === true || isUnlocked;
  const [protectedVideoUrl, setProtectedVideoUrl] = useState<string | null>(null);
  const [protectedPdfUrl, setProtectedPdfUrl] = useState<string | null>(null);
  const [protectedAssetError, setProtectedAssetError] = useState("");
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [pdfDownloadError, setPdfDownloadError] = useState("");
  const requiresSignedAssets = Boolean(scene && SECURE_MEMBERSHIP_ENABLED);

  const pdfDownloadFilename = useMemo(() => {
    if (!scene) return "YZEnglish讲义.pdf";
    const collectionName = sanitizePdfFilenamePart(collection?.name ?? "YZEnglish");
    const episodeNumber = String(scene.collectionOrder ?? 0).padStart(2, "0");
    const chineseTitle = sanitizePdfFilenamePart(scene.titleZh || "课程讲义");
    return `${collectionName}${episodeNumber}-${chineseTitle}.pdf`;
  }, [collection?.name, scene]);

  // Unique speakers for this scene, in first-occurrence order, each with a
  // stable color — shared by the legend and every dialogue row below.
  const sceneSpeakers = useMemo(
    () => buildSceneSpeakers(content?.dialogue ?? []),
    [content?.dialogue]
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoFrameRef = useRef<HTMLDivElement | null>(null);
  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video;
    player.attachVideo(video);
  }, [player]);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [videoPaused, setVideoPaused] = useState(true);
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>(() => en ? "en" : readSubtitleMode());
  function selectSubtitle(mode: SubtitleMode) {
    setSubtitleMode(mode);
    try {
      window.localStorage.setItem(SUBTITLE_STORAGE_KEY, mode);
    } catch { /* Storage may be unavailable in private browsing. */ }
  }
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [studyTab, setStudyTab] = useState<StudyTabKey>("listening");
  const [repeatLine, setRepeatLine] = useState(false);
  const repeatLineRef = useRef(false);
  const studySectionRef = useRef<HTMLDivElement>(null);
  const { videoDocked, keyboardOpen, viewportTop, enterStudy } = useMobileStudyVideo(studySectionRef, Boolean(content && canAccessMemberContent && protectedVideoUrl));
  // Continuous video playback may update subtitles, but the sentence
  // listening card stays on sentence 1 until the learner intentionally
  // starts or interacts with sentence-listening practice.
  const [sentenceListeningActive, setSentenceListeningActive] = useState(false);
  // Selected playback speed — applies to the one shared <video> element no
  // matter which mode is driving it (continuous play, single-line play,
  // repeat, future dictation), so it lives here rather than per-mode.
  // Restored from localStorage so a user's chosen speed survives reloads;
  // never derived from/applied to start_time or end_time.
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    if (typeof window === "undefined") return 1;
    try {
      const saved = Number(window.localStorage.getItem(PLAYBACK_RATE_STORAGE_KEY));
      return (PLAYBACK_RATES as readonly number[]).includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });
  // Set when a dialogue line is clicked, so it stays highlighted once
  // single-line playback pauses at its end_time (at which point
  // videoCurrentTime has moved past the line's own range, and
  // activeDialogueLineIndex below would otherwise go null). Cleared as
  // soon as normal continuous playback starts (see the <video> onPlay
  // handler), so time-based tracking takes back over.
  const [pinnedLineIndex, setPinnedLineIndex] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setProtectedAssetError("");
    if (!scene || !canAccessMemberContent) {
      setProtectedVideoUrl(null); setProtectedPdfUrl(null);
      return () => { cancelled = true; };
    }
    if (player.track?.id !== progressSceneId) setProtectedVideoUrl(null);
    const savedTime = shouldResumeProgress ? readLearningProgress(progressSceneId).videoTime : 0;
    void Promise.all([
      openScene(scene, collection?.scenes ?? [scene], sceneNavigation.from, savedTime),
      !scene.pdfUrl ? Promise.resolve(null) : requiresSignedAssets
        ? BATCH_SIGNING_ENABLED
          ? requestSceneAssetBatch(scene).then(assets => requireBatchAsset(assets, scene.pdfUrl))
          : requestProtectedAssetUrl(scene.externalId!, scene.pdfUrl)
        : Promise.resolve(scene.pdfUrl),
    ]).then(([track, pdfUrl]) => {
      if (cancelled || !track) return;
      setProtectedVideoUrl(track.videoUrl); setProtectedPdfUrl(pdfUrl);
      setVideoCurrentTime(player.currentTime); setVideoPaused(player.paused);
    }).catch(error => { if (!cancelled) setProtectedAssetError(membershipErrorMessage(error)); });
    return () => { cancelled = true; };
  }, [canAccessMemberContent, requiresSignedAssets, scene, collection, openScene, player, progressSceneId, shouldResumeProgress, sceneNavigation.from]);

  function saveLearningPosition(step: LearningStep, videoTime?: number) {
    if (!progressSceneId) return;
    const current = readLearningProgress(progressSceneId);
    updateLearningPosition(progressSceneId, {
      lastStep: step,
      videoTime: videoTime ?? player.currentTime ?? current.videoTime,
    });
  }

  function jumpToSection(step: LearningStep) {
    const section = document.getElementById(`section-${step}`);
    if (!section) return;
    saveLearningPosition(step);
    const titleId = section.getAttribute("aria-labelledby");
    const focusTarget = titleId ? document.getElementById(titleId) ?? section : section;
    focusTarget.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: "instant", block: "start" });
  }

  async function downloadScenePdf() {
    if (!protectedPdfUrl || pdfDownloading) return;
    setPdfDownloading(true);
    setPdfDownloadError("");
    try {
      const response = await fetch(protectedPdfUrl);
      if (!response.ok) throw new Error(`PDF download failed: ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = pdfDownloadFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);

      if (progressSceneId) {
        writeLearningProgress(progressSceneId, {
          downloadedPdf: true,
          lastStep: "pdf",
          videoTime: player.currentTime,
        });
      }
    } catch {
      setPdfDownloadError(en ? "Download failed. Please try again." : "下载准备失败，请稍后重试");
    } finally {
      setPdfDownloading(false);
    }
  }

  // Switching scenes re-renders this same component with new data (the
  // route param changes, not the component identity) — without this, a
  // stale videoCurrentTime from the previous scene would briefly compute
  // an activeSubtitleLine/activeDialogueLineIndex against the NEW scene's
  // lines before the new <video> element reports its own real position.
  useEffect(() => {
    setVideoCurrentTime(player.track?.id === progressSceneId ? player.currentTime : 0);
    setVideoPaused(player.track?.id === progressSceneId ? player.paused : true);
    setPinnedLineIndex(null);
    setSentenceListeningActive(false);
    setStudyTab("listening");
    cancelRangePlayback();
    // A freshly-loaded <video> element defaults to 1× — reapply the
    // user's selected speed so switching scenes doesn't silently reset it.
    player.setRate(playbackRate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene?.id]);

  // Member scenes open the single shared unlock modal on entry. Closing
  // it reveals the real lesson page underneath; protected controls can
  // reopen this same modal without rendering a second paywall in-page.
  useEffect(() => {
    if (scene && !canAccessMemberContent) setMembershipModalOpen(true);
  }, [scene?.id, canAccessMemberContent]);

  useEffect(() => {
    if (!scene || !progressSceneId || !shouldResumeProgress) return;
    const saved = readLearningProgress(progressSceneId);
    const sectionId = {
      watch: "section-watch",
      dialogue: "section-dialogue",
      language: "section-language",
      pdf: "section-pdf",
    }[saved.lastStep];
    const timeoutId = window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "auto", block: "start" });
    }, 80);
    return () => window.clearTimeout(timeoutId);
  }, [progressSceneId, scene, shouldResumeProgress]);

  // Applies the selected speed to the shared player immediately on
  // change, and persists it — this is the ONLY place playbackRate is
  // written to the element outside of the scene-switch/loadedmetadata
  // safety nets below, so continuous play, single-line play, repeat, and
  // seeking all inherit it without any per-mode handling.
  useEffect(() => {
    player.setRate(playbackRate);
    try {
      window.localStorage.setItem(PLAYBACK_RATE_STORAGE_KEY, String(playbackRate));
    } catch {
      // localStorage unavailable (e.g. private browsing) — speed still
      // applies for this session, just isn't remembered next time.
    }
  }, [playbackRate]);

  useEffect(() => {
    repeatLineRef.current = repeatLine;
    player.setRangeRepeat(repeatLine);
  }, [repeatLine]);

  useEffect(() => {
    if (!progressSceneId) return;
    // Scrolling only updates the resume destination. It never contributes
    // to the action-based completion percentage.
    const steps: Array<{ id: string; step: LearningStep }> = [
      { id: "section-watch", step: "watch" },
      { id: "section-dialogue", step: "dialogue" },
      { id: "section-language", step: "language" },
      { id: "section-pdf", step: "pdf" },
    ];
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter(entry => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const config = steps.find(item => item.id === visible.target.id);
      if (!config) return;
      const current = readLearningProgress(progressSceneId);
      updateLearningPosition(progressSceneId, {
        lastStep: config.step,
        videoTime: player.currentTime ?? current.videoTime,
      });
    }, { threshold: 0.35, rootMargin: "-12% 0px -45% 0px" });
    steps.forEach(({ id }) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [progressSceneId]);

  // Once the study heading reaches roughly the middle of the viewport on a
  // downward scroll, settle it just below the sticky navigation. This is a
  // one-way, once-per-pass assist rather than a page-wide scroll lock: the
  // learner can keep scrolling through the lesson normally, and scrolling
  // back above the video re-arms the gentle snap for the next pass.
  useEffect(() => {
    let lastScrollY = window.scrollY;
    let hasSnapped = false;
    let frameId: number | null = null;

    const checkPosition = () => {
      frameId = null;
      const section = studySectionRef.current;
      if (!section || window.matchMedia('(max-width: 768px)').matches) return;

      const currentScrollY = window.scrollY;
      const scrollingDown = currentScrollY > lastScrollY;
      lastScrollY = currentScrollY;
      const sectionTop = section.getBoundingClientRect().top;

      if (sectionTop > window.innerHeight * 0.8) hasSnapped = false;
      if (
        scrollingDown &&
        !hasSnapped &&
        sectionTop > 96 &&
        sectionTop <= window.innerHeight * 0.55
      ) {
        hasSnapped = true;
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    const handleScroll = () => {
      if (frameId === null) frameId = window.requestAnimationFrame(checkPosition);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, []);

  // True unmount (navigating away from this page entirely) — the
  // scene-switch effect above only fires on a scene?.id change, not on
  // unmount, so a single-line frame watcher still in flight needs its
  // own cleanup here or it keeps polling a detached <video> element.
  useEffect(() => {
    return () => cancelRangePlayback();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rendered ourselves (not via native <track>/TextTrack) — the browser's
  // own caption box repositions itself depending on whether the native
  // control bar is currently visible, which reads as the subtitle jumping
  // up and down during playback. A fixed-position div sidesteps that
  // entirely. Text comes from content.dialogue via highlightedLineIndex
  // below — the same Dialogue_Lines data and active-line calculation the
  // Dialogue section itself highlights with, so the overlay can never show
  // a different (stale) line than the transcript.

  // Maps a Learn-the-Dialogue line index -> its {start, end} window in the
  // scene video, driving both "click this line to jump the video there"
  // and "highlight/auto-scroll to whichever line the video is on right
  // now" — one shared source of truth for both.
  //
  // Two structures can produce this map, and a scene is always entirely
  // on one or the other (see applyDialogueLinesOverride in
  // src/data/scenes-access.ts, which replaces the whole dialogue array
  // atomically):
  //
  // - New: scenes migrated to the dialogue_lines table (see
  //   supabase/migrations/0012_add_dialogue_lines.sql) carry start/end
  //   directly on each line — one row there is already one dialogue line
  //   AND one subtitle cue, so no matching is needed at all.
  // - Legacy: scenes still on the old scenes.dialogue/subtitle_cues jsonb
  //   pair, where a dialogue line and its Dialogue_Lines cues aren't
  //   always 1:1 (a line was sometimes authored as several shorter timed
  //   cues, e.g. "Excuse me. Do you have this in a small?" as two rows).
  //   Both lists are in the same chronological order, so this walks them
  //   together: for each dialogue line, greedily consume consecutive
  //   cues, concatenating their English text, until it exactly equals the
  //   line's English text. That run's first cue.start / last cue.end
  //   becomes the line's playable range. A line that never reaches an
  //   exact match (wording drift, or no Dialogue_Lines coverage at all)
  //   is left unmapped rather than guessing — no button/highlight, rather
  //   than a wrong audio range.
  //
  // Either way, a scene with neither structure populated ("没有时间码的
  // 旧场景不会报错") just returns an empty Map — every line renders as
  // plain, non-interactive text.
  // Exact, human-calibrated start/end for each line — straight from
  // dialogue_lines (or, for legacy scenes, matched verbatim against
  // subtitle_cues) with NO padding whatsoever. These are the AUTHORED
  // ranges: they decide which lines are playable at all, and they are
  // the input to the padded copies below. Playback itself uses
  // dialogueLinePlaybackRanges — authored ends track subtitle/word
  // boundaries, which sit slightly BEFORE the acoustic end of the
  // final syllable (trailing consonants, breath), so stopping exactly
  // at end_time audibly clipped line endings across the library
  // (verified 2026-11-13 on the three free-experience episodes).
  const dialogueLineRawRanges = useMemo(() => {
    const map = new Map<number, { start: number; end: number }>();
    const lines = content?.dialogue;
    if (!lines || lines.length === 0) return map;

    const hasNativeTiming = lines.some(line => typeof line.start === "number" && typeof line.end === "number");

    if (hasNativeTiming) {
      lines.forEach((line, lineIndex) => {
        if (typeof line.start === "number" && typeof line.end === "number" && line.end > line.start) {
          map.set(lineIndex, { start: line.start, end: line.end });
        }
      });
    } else {
      const cues = scene?.subtitleCues;
      if (cues && cues.length > 0) {
        const normalize = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
        let cueIndex = 0;

        lines.forEach((line, lineIndex) => {
          const target = normalize(line.en);
          let acc = "";
          let start: number | null = null;
          let end: number | null = null;
          let j = cueIndex;
          while (j < cues.length && acc.length < target.length) {
            acc = acc.length > 0 ? `${acc} ${normalize(cues[j].en)}` : normalize(cues[j].en);
            if (start === null) start = cues[j].start;
            end = cues[j].end;
            j++;
          }
          if (acc === target && start !== null && end !== null) {
            map.set(lineIndex, { start, end });
            cueIndex = j;
          }
        });
      }
    }

    return map;
  }, [content?.dialogue, scene?.subtitleCues]);

  // Padded copy of dialogueLineRawRanges, used ONLY to decide which line
  // to highlight/auto-scroll to while the video is playing continuously
  // (see activeDialogueLineIndex below) — NEVER to control playback.
  // Dialogue_Lines' timestamps aren't frame-accurate for *display*
  // purposes — clipped first words and a highlight that drops out a beat
  // early both come from the raw start/end running a little tight. Nudge
  // start earlier and end later by a small pre/post-roll to recover the
  // edges, but never past a neighboring line's OWN (un-padded) boundary —
  // that clamp keeps every line's window non-overlapping (required for
  // activeDialogueLineIndex to ever match at most one line at a time).
  const dialogueLineAudioRanges = useMemo(() => {
    const map = new Map<number, { start: number; end: number }>();
    const PRE_ROLL = 0.15;
    const POST_ROLL = 0.15;
    const ordered = Array.from(dialogueLineRawRanges.entries()).sort((a, b) => a[0] - b[0]);
    ordered.forEach(([lineIndex, range], i) => {
      const prevEnd = i > 0 ? ordered[i - 1][1].end : 0;
      const nextStart = i < ordered.length - 1 ? ordered[i + 1][1].start : Infinity;
      map.set(lineIndex, {
        start: Math.max(0, prevEnd, range.start - PRE_ROLL),
        end: Math.min(nextStart, range.end + POST_ROLL),
      });
    });

    return map;
  }, [dialogueLineRawRanges]);

  // Only pad the start. Listening and dictation stop at the original end.
  const dialogueLinePlaybackRanges = useMemo(() => {
    const map = new Map<number, { start: number; end: number }>();
    const ordered = Array.from(dialogueLineRawRanges.entries()).sort((a, b) => a[0] - b[0]);
    ordered.forEach(([lineIndex, range], i) => {
      const playback = sentencePlaybackRange(range, ordered[i - 1]?.[1].end);
      if (playback) map.set(lineIndex, playback);
    });
    return map;
  }, [dialogueLineRawRanges]);

  // Whichever dialogue line's window currently contains the video's
  // playhead — null between lines (a pause) or once playback runs past
  // the last mapped line. This alone drives the Dialogue section's
  // highlight, auto-scroll, and the "now playing" text treatment; there
  // is no separate "which line did I click" state to keep in sync with
  // it, since clicking a line seeks the video to that line's own start.
  const activeDialogueLineIndex = useMemo(() => {
    for (const [lineIndex, range] of dialogueLineAudioRanges) {
      if (videoCurrentTime >= range.start && videoCurrentTime < range.end) return lineIndex;
    }
    return null;
  }, [dialogueLineAudioRanges, videoCurrentTime]);

  // What the Dialogue section actually highlights/scrolls to: the clicked
  // line while it's pinned (during and just after single-line playback),
  // otherwise whichever line the video's own playhead is currently in.
  const highlightedLineIndex = pinnedLineIndex !== null ? pinnedLineIndex : activeDialogueLineIndex;

  // The video subtitle overlay's text — same line, same index, as whatever
  // the Dialogue section highlights just above. No separate subtitle
  // dataset or timing match: content.dialogue is the one source both read.
  const activeSubtitleLine = highlightedLineIndex !== null ? content?.dialogue[highlightedLineIndex] ?? null : null;
  const englishSubtitle = subtitleMode === "en" || subtitleMode === "dual" ? activeSubtitleLine?.en : "";
  const localSubtitle = activeSubtitleLine && (subtitleMode === "local" || subtitleMode === "dual")
    ? translatedSubtitle(activeSubtitleLine) : "";

  // Set only by clicking a dialogue line — "play just this line, then
  // stop" — never by the big play button or the native control bar, so
  // normal continuous playback never auto-pauses at every line boundary.
  // Cleared the moment the video actually pauses for any reason (see the
  // <video> element's onPause below), so a stale target from a
  // previously-clicked line can never fire again after later, unrelated
  // playback resumes past that same timestamp. This is also what the
  // frame watcher below checks each tick to know single-line mode is
  // still (still means: not superseded, not manually paused) in effect.
  const activeEndRef = useRef<number | null>(null);
  const activeLineIndexRef = useRef<number | null>(null);

  // Sentence timing is owned by the same audio clock as continuous play.
  function cancelRangePlayback() {
    player.clearRange(); activeEndRef.current = null; activeLineIndexRef.current = null;
  }
  function toggleEpisodePlayback() {
    if (!player.paused) { player.pause(); return; }
    stopKitAudio();
    cancelRangePlayback();
    saveLearningPosition("watch");
    void player.playEpisode();
  }
  function seekEpisode(seconds: number) {
    cancelRangePlayback();
    player.setMode("episode");
    setPinnedLineIndex(null);
    player.seek(seconds);
    saveLearningPosition("watch", seconds);
  }
  function playDialogueLine(lineIndex: number, range: { start: number; end: number }, allowRepeat = true, trace?: Parameters<typeof player.playRange>[3]) {
    stopKitAudio();
    activeEndRef.current = range.end; activeLineIndexRef.current = lineIndex;
    setPinnedLineIndex(lineIndex);
    player.playRange({ ...range, id: String(lineIndex) }, studyTab === "dictation" ? "dictation" : "listening", allowRepeat && repeatLineRef.current, trace);
  }

  const playableDialogueLineIndexes = useMemo(
    () => Array.from(dialogueLineRawRanges.keys()).sort((a, b) => a - b),
    [dialogueLineRawRanges]
  );
  const currentStudyLineIndex = sentenceListeningActive && highlightedLineIndex !== null && dialogueLineRawRanges.has(highlightedLineIndex)
    ? highlightedLineIndex
    : (playableDialogueLineIndexes[0] ?? null);
  const currentStudyLinePosition = currentStudyLineIndex === null
    ? -1
    : playableDialogueLineIndexes.indexOf(currentStudyLineIndex);
  const currentStudyLine = currentStudyLineIndex === null
    ? null
    : (content?.dialogue[currentStudyLineIndex] ?? null);
  const currentStudySpeakerKey = currentStudyLine ? normalizeSpeaker(currentStudyLine.speaker) : "";
  const currentStudySpeaker = currentStudyLine ? sceneSpeakers.get(currentStudySpeakerKey) : undefined;
  const currentStudyIsLearner = ["you", "aria", "customer", "patient", "parent", "guest", "shopper"].includes(currentStudySpeakerKey);
  const currentStudySpeakerLabel = currentStudyLine
    ? (currentStudyIsLearner ? "You" : (currentStudySpeaker?.en ?? currentStudyLine.speaker))
    : "";
  const isCurrentStudyLinePlaying = !videoPaused
    && currentStudyLineIndex !== null
    && pinnedLineIndex === currentStudyLineIndex;

  useEffect(() => {
    if (!progressSceneId) return;
    return player.on(event => {
      if (event.track?.id !== progressSceneId) return;
      setRangeLoading(player.rangeLoading);
      setVideoCurrentTime(event.time); setVideoPaused(event.paused);
      if (event.mode === "episode" && event.type === "play") {
        activeEndRef.current = null; activeLineIndexRef.current = null; setPinnedLineIndex(null);
      }
      if (event.type === "pause") { activeEndRef.current = null; activeLineIndexRef.current = null; }
      if (event.type === "rangeend" && event.range?.id !== undefined) {
        markSentenceCompleted(Number(event.range.id), event.time);
      }
    });
  }, [player, progressSceneId]);

  function playStudyLine(lineIndex: number) {
    const range = dialogueLinePlaybackRanges.get(lineIndex);
    if (!range) return;
    let trace: Parameters<typeof player.playRange>[3];
    if (import.meta.env.MODE === "staging") {
      const click = performance.now();
      const label = `[sentence] ${scene.externalId} #${lineIndex + 1} click=${click.toFixed(1)}`;
      console.info(`${label} start=${range.start.toFixed(3)} end=${range.end.toFixed(3)}`);
      trace = (event, media) => {
        console.info(`${label} ${event}=${performance.now().toFixed(1)} ready=${media.readyState} time=${media.currentTime.toFixed(3)} paused=${media.paused}`);
      };
    }
    setSentenceListeningActive(true);
    saveLearningPosition("dialogue", range.start);
    playDialogueLine(lineIndex, range, true, trace);
  }

  function startSentenceListening() {
    saveLearningPosition("dialogue");
    player.setMode("listening");
    setSentenceListeningActive(true);
    repeatLineRef.current = false;
    setRepeatLine(false);
    setStudyTab("listening");

    const firstLineIndex = playableDialogueLineIndexes[0];
    if (firstLineIndex !== undefined) {
      playStudyLine(firstLineIndex);
    } else {
      player.pause();
      cancelRangePlayback();
    }

    window.requestAnimationFrame(() => {
      if (!enterStudy()) {
        studySectionRef.current?.scrollIntoView({ behavior: window.matchMedia('(max-width: 768px)').matches ? "instant" : "auto", block: "start" });
      }
    });
  }

  function toggleCurrentStudyLine() {
    if (rangeLoading || isCurrentStudyLinePlaying) {
      player.pause();
      return;
    }
    if (currentStudyLineIndex !== null) playStudyLine(currentStudyLineIndex);
  }

  function moveStudyLine(offset: number) {
    if (playableDialogueLineIndexes.length === 0) return;
    const nextPosition = Math.min(
      playableDialogueLineIndexes.length - 1,
      Math.max(0, currentStudyLinePosition + offset)
    );
    playStudyLine(playableDialogueLineIndexes[nextPosition]);
  }

  // Switching between "单句精听"/Sentence Listening and "听写"/Dictation
  // never touches the <video> element itself (no unmount/remount, no
  // second instance) — it only needs to stop whatever playback mode was
  // active so the two tabs don't fight over the same video, while keeping
  // the user's selected playbackRate untouched.
  function switchStudyTab(tab: StudyTabKey) {
    if (tab === studyTab) return;
    saveLearningPosition("dialogue");
    player.pause();
    cancelRangePlayback();
    if (tab === "dictation") {
      // Dictation always starts as a fresh pass from sentence 1. Repeating
      // a hidden sentence after changing modes would be confusing, so the
      // mode also starts with sentence looping explicitly off.
      repeatLineRef.current = false;
      setRepeatLine(false);
    }
    player.setMode(tab === "dictation" ? "dictation" : "listening");
    setStudyTab(tab);
  }

  // Lines the Dictation tab can practice: only ones with an exact,
  // unpadded playable range (dialogueLineRawRanges — never the padded
  // dialogueLineAudioRanges, which exists solely for continuous-playback
  // highlighting) AND actual English text. `index` is each line's
  // position in content.dialogue — the stable id DictationPractice keys
  // its localStorage records by and passes back to playDictationLine.
  const dictationLines: DictationLineInput[] = useMemo(() => {
    const lines = content?.dialogue;
    if (!lines) return [];
    return lines
      .map((line, index) => ({ line, index }))
      .filter(({ line, index }) => dialogueLineRawRanges.has(index) && line.en.trim().length > 0)
      .map(({ line, index }) => {
        const speaker = sceneSpeakers.get(normalizeSpeaker(line.speaker));
        return {
          index,
          en: line.en,
          anchorStart: dialogueLineRawRanges.get(index)?.start,
          zh: line.zh,
          speakerLabel: (speaker?.en ?? line.speaker).toUpperCase(),
          speakerStyle: speaker?.style ?? SPEAKER_STYLES[0],
        };
      });
  }, [content?.dialogue, dialogueLineRawRanges, sceneSpeakers]);

  function markSentenceCompleted(lineIndex: number, videoTime: number) {
    if (!progressSceneId) return;
    writeLearningProgress(progressSceneId, {
      completedSentenceIndexes: [lineIndex],
      sentencesTotal: playableDialogueLineIndexes.length,
      dictationAvailable: dictationLines.length > 0,
      lastStep: "dialogue",
      videoTime,
    });
  }

  function markDictationCompleted() {
    if (!progressSceneId) return;
    writeLearningProgress(progressSceneId, {
      dictationDone: true,
      completedAt: new Date().toISOString(),
      sentencesTotal: playableDialogueLineIndexes.length,
      dictationAvailable: dictationLines.length > 0,
      lastStep: "dialogue",
      videoTime: player.currentTime,
    });
  }

  // Reuses the exact same single-line player used by "单句精听" (see
  // playDialogueLine above) with the line's playback range — no second
  // playback path.
  function playDictationLine(lineIndex: number, once = false) {
    const range = dialogueLinePlaybackRanges.get(lineIndex);
    if (!range) return;
    saveLearningPosition("dialogue", range.start);
    playDialogueLine(lineIndex, range, !once);
  }

  // video.pause() itself triggers the <video>'s onPause handler above,
  // which already calls cancelRangePlayback() — so this alone is enough
  // to immediately stop whatever the dictation tab's frame watcher was
  // still polling toward, with no separate cleanup path to keep in sync.
  function stopDictationPlayback() {
    player.pause();
  }

  if (loading) {
    return (
      <div className="scene-page async-page-shell mx-auto max-w-[1180px] bg-background px-3 py-4 md:px-8 md:py-5">
        <AsyncPageSkeleton label={en ? "Loading scene…" : "正在加载场景…"} video />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24">
        <ErrorState message={error} />
      </div>
    );
  }

  // Covers two cases the client can't (and shouldn't be able to)
  // distinguish: a slug that never existed, and a real scene whose status
  // isn't "published" — Row Level Security (see
  // supabase/migrations/0004_rls_policies.sql) already hides
  // draft/ready_to_review/hidden scenes from anon/authenticated queries
  // entirely, so both cases surface here as scene === null. One friendly
  // message for both avoids leaking which slugs correspond to real,
  // not-yet-public scenes.
  if (!scene) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center">
        <img src="/images/scene-coming-soon.webp" alt="" className="w-44 sm:w-52 mx-auto mb-5" />
        <p className="text-sm font-semibold text-foreground">This scene is being prepared</p>
        {!en && <p className="text-xs text-muted-foreground mt-1">该场景正在准备中，敬请期待。</p>}
        <Link to={returnTo} className="text-xs font-bold text-primary inline-flex items-center gap-0.5 mt-4 hover:opacity-70 transition-opacity">
          {returnLabel} <ChevronRight size={12} />
        </Link>
      </div>
    );
  }

  const sectionShortcuts: Array<{ step: LearningStep; label: string }> = [
    { step: "watch", label: en ? `Video ${scene.duration}` : `视频 ${scene.duration}` },
    { step: "dialogue", label: en ? `${content?.dialogue.length ?? 0} lines` : `逐句 ${content?.dialogue.length ?? 0} 句` },
    { step: "language", label: en ? `${keyExpressionItems.length} expressions` : `词汇 ${keyExpressionItems.length} 个` },
    ...(!en ? [{ step: "pdf" as LearningStep, label: "讲义 PDF" }] : []),
  ];

  return (
    <div className={`scene-page async-page-shell mx-auto max-w-[1180px] bg-background px-3 py-4 md:px-8 md:py-5 ${videoDocked ? "is-video-docked" : ""} ${keyboardOpen ? "is-keyboard-open" : ""}`}
      style={{ "--scene-viewport-top": `${viewportTop}px` } as CSSProperties}>
      <div className="scene-shell mx-auto max-w-[1180px] overflow-hidden rounded-[28px] border border-primary/15 bg-card shadow-[0_12px_40px_rgba(15,53,39,0.04)]">

      {/* Breadcrumb */}
      <div className="scene-section-pad scene-breadcrumb px-5 pt-4 md:px-10 md:pt-5">
        <div className="scene-breadcrumb-row flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 text-[12px] font-semibold text-muted-foreground md:text-[13px]">
          <Link to={returnTo} className="inline-flex items-center gap-1 text-primary transition-opacity hover:opacity-65">
            <ChevronLeft size={15} /> {returnLabel}
          </Link>
          <nav aria-label={en ? "Scene path" : "场景路径"} className="scene-breadcrumb-path flex items-center gap-1">
            <Link to={returnTo} className="transition-colors hover:text-primary">{sectionLabel}</Link>
            <span aria-hidden="true">/</span>
            {!sceneNavigation.from && <>{scene.collectionId ? (
              <Link to={`${prefix}/collections/${scene.collectionId}`} className="transition-colors hover:text-primary">
                {en ? (collection?.titleEn || collection?.name) : (collection?.name ?? getSceneCategoryLabel(scene.category))}
              </Link>
            ) : (
              <span>{en ? getSceneCardCategoryLabelEn(scene.collectionId, scene.category) : getSceneCategoryLabel(scene.category)}</span>
            )}
            <span aria-hidden="true">/</span></>}
            <span className="text-primary">{en ? scene.titleEn : scene.titleZh}</span>
          </nav>
        </div>
      </div>

      {/* ─── Lesson identity block (sits between breadcrumb and chapter nav) ─── */}
      <div className="scene-section-pad scene-identity px-5 pb-4 pt-3 max-[480px]:pb-3 max-[480px]:pt-2 md:px-10 md:pb-5 md:pt-4">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-8">
          <div className="min-w-0 max-w-[760px]">
            <PageHeading className="scene-title">{en ? scene.titleEn : scene.titleZh}</PageHeading>
            {!en && <p className="scene-desktop-description mt-2 max-w-[690px] text-[14px] leading-relaxed text-[#3A4A42] md:text-[15px]">
              {scene.desc || scene.titleEn}
            </p>}
          </div>
          <div className="scene-desktop-pills flex flex-wrap gap-2 lg:flex-nowrap lg:justify-self-end">
            {sectionShortcuts.map(({ step, label }) => (
              <button key={step} type="button" disabled={!content} aria-controls={content ? `section-${step}` : undefined} onClick={() => jumpToSection(step)} className="whitespace-nowrap rounded-full border border-border bg-white px-3.5 py-1.5 text-center text-[12px] font-bold text-primary transition-colors enabled:cursor-pointer enabled:hover:border-primary/35 enabled:hover:bg-primary/5 disabled:opacity-60">
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="scene-mobile-meta hidden text-[13px] leading-relaxed text-muted-foreground">
          {sectionShortcuts.map(({ step, label }, index) => (
            <span key={step}>
              {index > 0 && " · "}
              <button type="button" disabled={!content} aria-controls={content ? `section-${step}` : undefined} onClick={() => jumpToSection(step)} className="text-[13px] font-medium text-primary enabled:cursor-pointer enabled:hover:underline disabled:opacity-60">
                {label}
              </button>
            </span>
          ))}
        </div>
      </div>

      {!content ? (
        <div className="pb-24">
          <section className="scene-section-pad px-5 pt-2 pb-20 md:px-10">
            <StepHeading number="01" title={en ? "Watch" : "看视频"} hint={en ? "Watch it through first; subtitles can be switched anytime" : "先完整看一遍，字幕随时开关"} />
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-10 text-center">
              <p className="text-sm font-semibold text-foreground">Full lesson content for this scene is coming soon.</p>
              {!en && <p className="text-xs text-muted-foreground mt-1">该场景的完整学习内容即将上线。</p>}
              <Link to={`${prefix}/explore`} className="text-xs font-bold text-primary inline-flex items-center gap-0.5 mt-4 hover:opacity-70 transition-opacity">
                Explore other scenes <ChevronRight size={12} />
              </Link>
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* ═══════════════════════════════════════════
              CENTRED CONTENT LAYOUT (no sidebar)
              ═══════════════════════════════════════════ */}
          <div>

            {/* ─────────────────────────────────────────────
                Video + playback speed + study tabs
                ───────────────────────────────────────────── */}
            <section id="section-watch" tabIndex={-1} className="scene-section-pad scene-watch scroll-mt-24 px-5 pb-10 max-[480px]:pb-8 md:px-10 md:pb-12">

              <div className="scene-watch-heading"><StepHeading number="01" title={en ? "Watch" : "看视频"} hint={en ? "Watch it through first; subtitles can be switched anytime" : "先完整看一遍，字幕随时开关"} /></div>

              {/* ── Scene video area — always the same 16:9 video-shaped frame.
                  scene.photo is only ever used as the <video> poster (cover
                  image) or, before scene.video_url is synced from the Google
                  Sheet, as a poster-style background — never shown as a bare
                  standalone image. ── */}
              <div className="scene-video-slot" style={{ aspectRatio: "16 / 9" }}>
              <div ref={videoFrameRef} className="scene-video-frame relative w-full overflow-hidden rounded-[20px] bg-black shadow-[0_16px_40px_rgba(15,53,39,0.12)]" style={{ aspectRatio: "16 / 9" }}>
                {videoDocked && keyboardOpen && <div className="scene-keyboard-video-bar">
                  <span>{en ? scene.titleEn : (scene.titleZh || scene.titleEn)}</span>
                </div>}
                {!canAccessMemberContent ? (
                  <button
                    type="button"
                    onClick={() => setMembershipModalOpen(true)}
                    className="group relative h-full w-full overflow-hidden text-left"
                    aria-label={en ? "Members only. Enter your code to unlock" : "会员内容，点击输入兑换码解锁"}
                  >
                    {(scene.videoPoster ?? scene.photo) ? (
                      <img
                        src={scene.videoPoster ?? scene.photo}
                        alt={scene.title_zh}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                        draggable={false}
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-primary/80 to-primary" />
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/38">
                      <span className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-primary/90 px-5 py-3 text-sm font-black text-white shadow-lg backdrop-blur-sm md:text-base">
                        <LockKeyhole size={18} />
                        {en ? "Members only · Enter code to unlock" : "会员内容 · 点击输入兑换码解锁"}
                      </span>
                    </div>
                  </button>
                ) : scene.video_url && protectedAssetError ? (
                  <div className="flex h-full w-full items-center justify-center bg-primary px-6 text-center text-sm font-bold text-white">
                    {protectedAssetError}
                  </div>
                ) : scene.video_url && !protectedVideoUrl ? (
                  <div className="flex h-full w-full items-center justify-center bg-primary px-6 text-center text-sm font-bold text-white">
                    {en ? "Preparing secure playback…" : "正在准备安全播放地址…"}
                  </div>
                ) : protectedVideoUrl ? (
                  <div className="relative w-full h-full">
                    <video
                      ref={attachVideo}
                      disablePictureInPicture
                      playsInline
                      preload="metadata"
                      poster={scene.videoPoster ?? scene.photo ?? undefined}
                      className="h-full w-full object-contain"
                      draggable={false}
                      onContextMenu={(event) => event.preventDefault()}
                      onDragStart={(event) => event.preventDefault()}
                    >
                      Your browser does not support video playback.
                    </video>
                    <SceneVideoControls player={player} frameRef={videoFrameRef} onToggle={toggleEpisodePlayback} onSeek={seekEpisode} />
                    {(englishSubtitle || localSubtitle) && (
                      <div className="scene-video-subtitle absolute inset-x-0 bottom-14 md:bottom-16 flex justify-center px-6 pointer-events-none">
                        <div className="max-w-[90%] rounded-lg bg-black/70 px-4 py-2 text-center text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                          {englishSubtitle && <p lang="en" className="text-base leading-snug md:text-lg">{englishSubtitle}</p>}
                          {localSubtitle && <p lang={siteLanguage.code} className={englishSubtitle ? "mt-1 text-sm leading-snug text-white/85 md:text-base" : "text-base leading-snug md:text-lg"}>{localSubtitle}</p>}
                        </div>
                      </div>
                    )}
                    <div className="scene-video-controls">
                      <LoopToggle enabled={episodeLoop} onChange={setEpisodeLoop} overlay />
                      {dialogueLineAudioRanges.size > 0 && (
                      <div className="scene-subtitle-switch" role="group" aria-label={siteLanguage.subtitles.group}>
                        {subtitleOptions.filter(([mode]) => !en || mode === "off" || mode === "en").map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => selectSubtitle(mode)}
                            aria-pressed={subtitleMode === mode}
                            className={`scene-subtitle-option ${subtitleMode === mode ? "bg-white text-black" : "text-white hover:bg-white/20"}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      )}
                    </div>

                  </div>
                ) : (scene.videoPoster ?? scene.photo) ? (
                  <div className="relative w-full h-full">
                    <img
                      src={scene.videoPoster ?? scene.photo}
                      alt={`${scene.titleEn} scene cover`}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <p className="text-white text-xs font-bold px-3 py-1.5 rounded-full bg-black/40">{en ? "Video coming soon" : "Video coming soon · 视频准备中"}</p>
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center">
                    <p className="text-white text-sm font-bold">{scene.titleEn}</p>
                    <p className="text-white/70 text-xs mt-1">{en ? "Video coming soon" : "Video coming soon · 视频准备中"}</p>
                  </div>
                )}
              </div>

              </div>
              {!en && <div className="scene-mobile-description mt-3 hidden">
                <p ref={mobileDescRef} className={`text-[13px] leading-relaxed text-[#3A4A42] ${descriptionExpanded ? "" : "line-clamp-2"}`}>
                  {scene.desc || scene.titleEn}
                </p>
                {(descriptionExpanded || descOverflows) && (
                  <button type="button" onClick={() => setDescriptionExpanded(value => !value)} className="mt-1 text-[12px] font-medium text-primary">
                    {descriptionExpanded ? "收起" : "展开"}
                  </button>
                )}
              </div>}

              <div className="scene-start-listening mt-4 flex flex-wrap items-center justify-center gap-3 max-[480px]:mt-3">
                <button
                  type="button"
                  onClick={() => canAccessMemberContent ? startSentenceListening() : setMembershipModalOpen(true)}
                  disabled={canAccessMemberContent && playableDialogueLineIndexes.length === 0}
                  className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-white px-5 py-2.5 text-[13px] font-black text-primary shadow-[0_8px_20px_rgba(15,53,39,0.08)] transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 md:px-6 md:py-3 md:text-[14px]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {en ? "Start sentence listening" : "开始单句精听"}
                  <span className="text-muted-foreground">{en ? `${playableDialogueLineIndexes.length} lines` : `${playableDialogueLineIndexes.length} 句`}</span>
                  <span aria-hidden="true">↓</span>
                </button>

              </div>

              {/* ── Study mode tabs ── */}
              <section ref={studySectionRef} id="section-dialogue" tabIndex={-1} className="scene-study-section scroll-mt-24 max-[480px]:scroll-mt-20">
                <div className="scene-study-heading mt-7 mb-5 flex flex-wrap items-center justify-between gap-4 max-[480px]:mt-5 max-[480px]:mb-4 max-[480px]:gap-3">
                  <StepHeading number="02" title={en ? "Sentence listening & shadowing" : "逐句精听跟读"} hint={en ? "Listen line by line, then say it out loud" : "一句一句精听，听一句跟读一句，真正开口说出来"} />
                  <div className="flex items-center rounded-full border border-border bg-white p-1">
                {STUDY_TABS.map(tab => {
                  const isActive = studyTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => canAccessMemberContent ? switchStudyTab(tab.key) : setMembershipModalOpen(true)}
                      className="cursor-pointer rounded-full px-4 py-2 text-[12px] font-bold transition-colors"
                      style={isActive
                        ? { backgroundColor: "#0F3527", color: "#FFFFFF" }
                        : { color: "var(--muted-foreground)" }
                      }
                    >
                      {en ? tab.en : tab.zh}
                    </button>
                  );
                })}
                  </div>
                </div>

              {!canAccessMemberContent ? (
                <button
                  type="button"
                  onClick={() => setMembershipModalOpen(true)}
                  className="block w-full rounded-[24px] border border-border bg-white p-4 text-left shadow-[0_14px_38px_rgba(15,53,39,0.08)] md:p-6"
                >
                  {content.dialogue[0] ? (
                    <div className="rounded-[18px] bg-secondary px-5 py-6 md:px-8">
                      <p className="text-[12px] font-black uppercase tracking-[.14em] text-muted-foreground">{en ? "Free preview · First line" : "第一句免费预览"}</p>
                      <p className="mt-3 font-serif text-[23px] leading-snug text-primary md:text-[29px]">{content.dialogue[0].en}</p>
                      {content.dialogue[0].zh && !en && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{content.dialogue[0].zh}</p>}
                    </div>
                  ) : null}
                  <div className="mt-3 space-y-2">
                    {content.dialogue.slice(1, 4).map((line, index) => (
                      <div key={index} className="flex items-center gap-3 rounded-[14px] border border-border bg-background px-4 py-3 text-muted-foreground">
                        <LockKeyhole size={15} className="flex-none" />
                        <span className="h-2.5 flex-1 rounded-full bg-primary/10" />
                        <span className="text-xs font-bold">{en ? "Members" : "会员专属"}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-center text-sm font-black text-primary">{en ? "Unlock full sentence listening & dictation →" : "解锁完整逐句精听与听写 →"}</p>
                </button>
              ) : studyTab === "dictation" ? (
                <DictationPractice
                  sceneId={scene.id}
                  externalSceneId={scene.externalId ?? ''}
                  lines={dictationLines}
                  onPlayLine={playDictationLine}
                  onStopPlayback={stopDictationPlayback}
                  onComplete={markDictationCompleted}
                  playbackRate={playbackRate}
                  onPlaybackRateChange={setPlaybackRate}
                  repeatLine={repeatLine}
                  onRepeatLineChange={value => {
                    repeatLineRef.current = value;
                    setRepeatLine(value);
                  }}
                  bilingualMode={en ? false : bilingualMode}
                  onBilingualModeChange={setBilingualMode}
                  isLoading={rangeLoading}
                  isPlaying={!videoPaused && pinnedLineIndex !== null}
                  en={en}
                />
              ) : (
                <SentenceListeningCard
                  line={currentStudyLine ?? null}
                  englishContent={currentStudyLine && <SceneKitText text={currentStudyLine.en} sceneId={scene.externalId ?? ""} isFreeExperience={scene.isFreeExperience === true}
                    anchorStart={currentStudyLineIndex === null ? undefined : dialogueLineRawRanges.get(currentStudyLineIndex)?.start} />}
                  speakerLabel={currentStudySpeakerLabel}
                  speakerZh={currentStudyIsLearner ? "你" : (currentStudySpeaker?.zh || currentStudySpeakerLabel)}
                  en={en}
                  isLearner={currentStudyIsLearner}
                  position={currentStudyLinePosition}
                  total={playableDialogueLineIndexes.length}
                  isLoading={rangeLoading}
                  isPlaying={isCurrentStudyLinePlaying}
                  onTogglePlay={toggleCurrentStudyLine}
                  onPrevious={() => moveStudyLine(-1)}
                  onNext={() => moveStudyLine(1)}
                  onReplay={() => {
                    const firstLineIndex = playableDialogueLineIndexes[0];
                    if (firstLineIndex !== undefined) playStudyLine(firstLineIndex);
                  }}
                  playbackRate={playbackRate}
                  onPlaybackRateChange={setPlaybackRate}
                  repeatLine={repeatLine}
                  onRepeatLineChange={value => {
                    repeatLineRef.current = value;
                    setRepeatLine(value);
                  }}
                  bilingualMode={en ? false : bilingualMode}
                  onBilingualModeChange={setBilingualMode}
                />
              )}
              </section>

            </section>

            {/* ─────────────────────────────────────────────
                STAGE 03 · Learn the Language
                ───────────────────────────────────────────── */}
            <section id="section-language" aria-labelledby="scene-language-title" className="scene-section-pad scroll-mt-24 px-5 pb-12 max-[480px]:pb-9 md:px-10 md:pb-16">
              <StepHeading number="03" title={en ? "Key language" : "知识点"} hint={en ? "What to take away from this lesson" : "这一课真正要带走的"} titleId="scene-language-title" />
              <div className="flex flex-col gap-3">
                {/* Key Expressions — from public.key_expressions (or its legacy-tips fallback) */}
                {keyExpressionItems.length > 0 && (
                  <div className="rounded-[20px] border border-border bg-white p-5 md:px-7 md:py-6">
                    <h3 className="mb-6 text-[18px] font-black text-primary">{en ? "Key expressions" : "核心表达"}</h3>
                    <div className="relative overflow-hidden rounded-[16px]">
                      <div className={`grid grid-cols-1 gap-x-8 transition-all md:grid-cols-2 ${!canAccessMemberContent ? "pointer-events-none select-none blur-[7px] opacity-40" : ""}`} aria-hidden={!canAccessMemberContent}>
                        {keyExpressionItems.map((item, i) => {
                          const lastRowStart = keyExpressionItems.length - (keyExpressionItems.length % 2 || 2);
                          return (
                            <KeyExpressionCard
                              key={i}
                              item={item}
                              enGloss={en}
                              isFirstRow={i < 2}
                              isLastRow={i >= lastRowStart}
                              isLastItem={i === keyExpressionItems.length - 1}
                            />
                          );
                        })}
                      </div>
                      {!canAccessMemberContent && (
                        <button
                          type="button"
                          onClick={() => setMembershipModalOpen(true)}
                          className="absolute inset-0 flex items-center justify-center bg-white/35 backdrop-blur-[2px]"
                        >
                          <span className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-black text-white shadow-lg">
                            <LockKeyhole size={16} /> {en ? "Unlock all key expressions" : "解锁完整核心表达"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

              </div>
            </section>

            {/* ─────────────────────────────────────────────
                LIGHT SECTION: PDF · Related · Prev/Next
                ───────────────────────────────────────────── */}
            <section className="scene-section-pad scene-resources px-5 pb-10 max-[480px]:pb-8 md:px-10 md:pb-12">
              <div>

                {/* PDF download — scene.pdfUrl comes straight from Supabase scenes.pdf_url;
                    never hardcoded and never guessed from the scene id/slug. */}
                {!en && (<section id="section-pdf" aria-labelledby="scene-pdf-title" className="scroll-mt-24 mb-12 flex flex-col gap-6 rounded-[24px] bg-primary px-6 py-8 text-white max-[480px]:mb-9 max-[480px]:gap-4 max-[480px]:py-6 md:flex-row md:items-center md:justify-between md:px-8">
                  <div className="max-w-[720px]">
                    <h2 id="scene-pdf-title" tabIndex={-1} className="text-[11px] font-black uppercase tracking-[0.18em] text-white/65">{en ? "Step 04 · Lesson PDF" : "Step 04 · 本期讲义 PDF"}</h2>
                    <p className="mt-4 font-sans text-[27px] font-semibold leading-tight md:text-[34px]">{en ? "Take this lesson with you" : "把这一课带走，贴在冰箱上练"}</p>
                    <p className="mt-3 text-[14px] leading-relaxed text-white/70">{en ? "Full dialogue and key expressions, ready to review anytime." : "完整双语对话 + 核心表达，下载后随时复习。"}</p>
                  </div>
                  {!canAccessMemberContent ? (
                    <button
                      type="button"
                      onClick={() => setMembershipModalOpen(true)}
                      className="inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-6 py-4 text-[14px] font-black text-primary transition-transform hover:scale-[1.02]"
                    >
                      <LockKeyhole size={16} /> {en ? "Members only" : "会员内容 · 开通会员后可学"}
                    </button>
                  ) : protectedPdfUrl ? (
                    <button
                      type="button"
                      onClick={() => void downloadScenePdf()}
                      disabled={pdfDownloading}
                      className="flex flex-shrink-0 items-center justify-center gap-2 rounded-full px-6 py-4 text-[14px] font-black transition-transform hover:scale-[1.02]"
                      style={{ backgroundColor: "#C8F169", color: "#12241C" }}
                    >
                      {pdfDownloading ? (en ? "Downloading…" : "正在下载…") : (en ? "Download lesson PDF" : "下载 PDF 讲义")} <Download size={15} />
                    </button>
                  ) : scene.pdfUrl && !protectedAssetError ? (
                    <span
                      className="flex flex-shrink-0 items-center justify-center gap-2 rounded-full px-6 py-4 text-[14px] font-black opacity-75"
                      style={{ backgroundColor: "#C8F169", color: "#12241C" }}
                    >
                      {en ? "Preparing secure download…" : "正在准备安全下载…"}
                    </span>
                  ) : (
                    <span
                      className="flex flex-shrink-0 items-center justify-center gap-2 rounded-full px-6 py-4 text-[14px] font-black opacity-60"
                      style={{ backgroundColor: "#C8F169", color: "#12241C" }}
                    >
                      {en ? "Coming soon" : "即将上线"}
                    </span>
                  )}
                  {pdfDownloadError && (
                    <p className="text-[12px] font-semibold text-red-200">{pdfDownloadError}</p>
                  )}
                </section>)}

                {/* Related Scenes */}
                {related.length > 0 && (
                  <div className="mb-10">
                    <div className="flex items-center gap-2 mb-5">
                      <div className="w-0.5 h-4 rounded-full bg-primary" />
                      <span className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">{en ? "Related Scenes" : "Related Scenes · 相关场景"}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {related.map(r => (
                        <Link key={r.id} to={adjacentSceneHref(r.slug)}
                          className="flex items-start gap-3 border border-border rounded-xl p-3.5 bg-card text-left hover:border-primary/30 hover:shadow-sm transition-all">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-foreground leading-snug">{r.titleEn}</p>
                            {!en && <p className="text-xs text-muted-foreground mt-0.5">{r.titleZh}</p>}
                          </div>
                          <ChevronRight size={13} className="text-muted-foreground flex-shrink-0 mt-0.5" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Previous / next live episode in this collection */}
                {scene.collectionId && (
                  <div className="hidden gap-4 md:grid md:grid-cols-2">
                    {prevScene ? (
                      <Link
                        to={adjacentSceneHref(prevScene.slug)}
                        className="group flex min-h-[142px] flex-col justify-between rounded-[22px] border border-primary/15 bg-white p-6 text-left transition-colors hover:bg-secondary"
                      >
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          {en ? "Previous episode" : "Previous episode · 上一集"}
                        </span>
                        <div className="mt-5 flex items-end gap-4">
                          <span className="mb-0.5 flex-shrink-0 text-[27px] font-light leading-none text-primary transition-transform group-hover:-translate-x-1" aria-hidden="true">←</span>
                          <div className="min-w-0">
                            <p className="font-sans text-[20px] font-bold leading-snug text-primary">
                              {en ? prevScene.titleEn : prevScene.titleZh}
                            </p>
                            {!en && <p className="mt-1 truncate text-[12px] font-semibold text-muted-foreground">
                              {prevScene.titleEn}
                            </p>}
                          </div>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex min-h-[142px] flex-col justify-between rounded-[22px] border border-primary/15 bg-white p-6">
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          {en ? "Current episode" : "Current episode · 当前集"}
                        </span>
                        <div className="mt-5">
                          <p className="font-sans text-[20px] font-bold leading-snug text-primary">
                            {en ? "You are on the first episode" : "当前正在学习第一集"}
                          </p>
                          <p className="mt-1 text-[12px] font-semibold text-muted-foreground">{en ? scene.titleEn : scene.titleZh}</p>
                        </div>
                      </div>
                    )}

                    {nextScene ? (
                      <Link
                        to={adjacentSceneHref(nextScene.slug)}
                        className="group flex min-h-[142px] flex-col justify-between rounded-[22px] border border-primary/15 bg-white p-6 text-left transition-colors hover:bg-secondary md:text-right"
                      >
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          {en ? "Next episode" : "Next episode · 下一集"}
                        </span>
                        <div className="mt-5 flex items-end justify-between gap-4">
                          <div className="min-w-0 flex-1 md:text-right">
                            <p className="font-sans text-[20px] font-bold leading-snug text-primary">
                              {en ? nextScene.titleEn : nextScene.titleZh}
                            </p>
                            {!en && <p className="mt-1 truncate text-[12px] font-semibold text-muted-foreground">
                              {nextScene.titleEn}
                            </p>}
                          </div>
                          <span className="mb-0.5 flex-shrink-0 text-[27px] font-light leading-none text-primary transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex min-h-[142px] flex-col justify-between rounded-[22px] border border-primary/15 bg-white p-6 text-left md:text-right">
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          {en ? "Collection complete" : "Collection complete · 合集进度"}
                        </span>
                        <div className="mt-5">
                          <p className="font-sans text-[20px] font-bold leading-snug text-primary">
                            {en ? "You are on the last episode of this collection" : "当前已是本合集最后一集"}
                          </p>
                          <p className="mt-1 text-[12px] font-semibold text-muted-foreground">{en ? scene.titleEn : scene.titleZh}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              </div>
            </section>

          </div>
        </>
      )}
      </div>
      {scene && scene.collectionId && (prevScene || nextScene) ? (
        <>
          <div aria-hidden="true" className="scene-episode-bar-spacer h-[70px] lg:h-[76px]" />
          <nav aria-label={en ? "Previous / next episode" : "上一集 / 下一集"} className={`fixed inset-x-0 bottom-[var(--mobile-nav-height)] z-40 border-t border-primary/15 bg-white/95 shadow-[0_-10px_36px_rgba(15,53,39,0.10)] backdrop-blur-md lg:bottom-0 ${episodeBarHidden ? "hidden" : ""}`}>
            <div className="mx-auto flex h-[64px] max-w-[1180px] items-center gap-2 px-3 sm:gap-3 sm:px-5 lg:px-8">
              {prevScene ? (
                <Link to={adjacentSceneHref(prevScene.slug)} className="inline-flex h-11 shrink-0 items-center gap-0.5 rounded-full border border-primary/25 px-3.5 text-[13px] font-bold text-primary transition-colors hover:bg-secondary">
                  <ChevronLeft size={16} />{en ? "Previous" : "上一集"}
                </Link>
              ) : (
                <span className="inline-flex h-11 shrink-0 items-center gap-0.5 rounded-full border border-primary/10 px-3.5 text-[13px] font-bold text-muted-foreground/45">
                  <ChevronLeft size={16} />{en ? "Previous" : "上一集"}
                </span>
              )}
              <p className="hidden min-w-0 flex-1 truncate text-center text-[12px] font-semibold text-muted-foreground sm:block">
                {en ? `${collection?.titleEn || collection?.name || ""} · Episode ${scene.collectionOrder ?? "—"}` : `${collection?.name ? `${collection.name} · ` : ""}第 ${scene.collectionOrder ?? "—"} 集`}
              </p>
              {nextScene ? (
                <Link to={adjacentSceneHref(nextScene.slug)} className="inline-flex h-11 min-w-0 flex-1 shrink items-center justify-center gap-1 rounded-full bg-primary px-4 text-[13px] font-bold text-white transition-opacity hover:opacity-90 sm:flex-initial">
                  <span className="truncate">{en ? `Next: ${nextScene.titleEn}` : `下一集：${nextScene.titleZh}`}</span>
                  <ChevronRight size={16} className="shrink-0" />
                </Link>
              ) : (
                <Link to={returnTo} className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-4 text-[13px] font-bold text-white transition-opacity hover:opacity-90">
                  {returnLabel}<ChevronRight size={16} className="shrink-0" />
                </Link>
              )}
            </div>
          </nav>
        </>
      ) : null}
      <MembershipUnlockModal open={membershipModalOpen} onOpenChange={setMembershipModalOpen} />
    </div>
  );
}
