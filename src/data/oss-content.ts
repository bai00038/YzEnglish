import type {
  CultureTip,
  DialogueLine,
  Expression,
  Scene,
  SceneCollection,
  SceneContent,
  TipType,
} from "./types";
import playbackAssets from "./scene-playback-assets.json";
import { isSceneNew } from "./scene-badges";
import { stagingSceneAccess } from "./staging-scene-access";
import { CURRENT_SCENE_METADATA, DEFAULT_COLLECTIONS, PLANNED_FREE_SCENES } from "./content-collections";

// ---------------------------------------------------------------------------
// OSS content source — the static replacement for Supabase.
//
// The site is a static frontend: at runtime it fetches the episode manifest
// from OSS, then fetches each episode's scene.json on demand. Adding a new
// episode = uploading its content package to OSS + appending one entry to
// the manifest — no rebuild, no redeploy.
//
// The manifest this module reads is content/manifest.json on OSS. The
// collection fields and upload rules are documented in
// tools/oss-manifest/UPLOAD-SCHEMA.md and validated before publishing by
// tools/oss-manifest/validate-collections.mjs.
//
// Env overrides (local dev only):
//   VITE_MANIFEST_URL  — point at a local fixture, e.g. /dev-fixtures/manifest.json
//   VITE_CONTENT_BASE  — base URL prefix when VITE_MANIFEST_URL is unset
// ---------------------------------------------------------------------------

const CONTENT_BASE = import.meta.env.VITE_CONTENT_BASE ?? "https://go.learnyzenglish.com";

export const MANIFEST_URL =
  import.meta.env.VITE_MANIFEST_URL ?? `${CONTENT_BASE}/content/manifest.json`;

function contentJsonUrl(url: string): string {
  if (!import.meta.env.DEV) return url;
  return url.replace(/^https:\/\/go\.learnyzenglish\.com\/content\//, "/dev-content/");
}

function contentImageUrl(url?: string): string | undefined {
  return url ? contentJsonUrl(url) : undefined;
}

// Keep the established Brunch artwork available while the planned episode is
// still missing a cover URL in the remote manifest.
const PHOTO_URL_OVERRIDES: Record<string, string> = {
  "DL-01-007": "/scenes/DL-01-007-brunch-eggs.jpg",
};

// Every published scene ships a cover-card.webp next to its cover image
// (the publish pipeline uploads it with the scene package), so card covers
// always derive the WebP twin — no per-scene opt-in list to maintain.

function cardCoverUrl(entry: ManifestScene): string | undefined {
  const original = PHOTO_URL_OVERRIDES[entry.externalId] ?? entry.photo;
  if (!original) {
    return `https://yz-english-videos.oss-ap-southeast-1.aliyuncs.com/content/${entry.externalId}/cover-card.webp`;
  }
  const optimized = original.replace(/\/cover\.(?:jpe?g|png)(?:\?.*)?$/i, "/cover-card.webp");
  return optimized === original
    ? `https://yz-english-videos.oss-ap-southeast-1.aliyuncs.com/content/${entry.externalId}/cover-card.webp`
    : optimized;
}

function videoPosterUrl(photo?: string): string | undefined {
  if (!photo) return undefined;
  return /\/cover\.(?:jpe?g|png)(?:\?.*)?$/i.test(photo)
    ? photo.replace(/\/cover\.(?:jpe?g|png)(?:\?.*)?$/i, "/cover-poster.webp")
    : undefined;
}

export interface ManifestScene {
  id: number;
  slug: string;
  titleEn: string;
  titleZh: string;
  category: string;
  region: string;
  level: string;
  duration: string;
  sentenceCount?: number;
  featured: boolean;
  // ISO 8601 timestamp with timezone. NEW displays until Toronto midnight.
  publishedAt?: string;
  // Editorial flag; set manually when a scene has strong viewing numbers.
  isHot?: boolean;
  // Legacy flag, no longer used to decide whether NEW is shown.
  isNew?: boolean;
  desc: string;
  photo?: string;
  video_url?: string;
  audioUrl?: string;
  lowUrl?: string;
  pdfUrl?: string;
  externalId: string;
  dataUrl?: string;
  collectionId?: string;
  collectionOrder?: number;
  tags?: string[];
  searchKeywords?: string[];
  status?: "live" | "coming";
  isFreeExperience?: boolean;
}

interface ContentManifest {
  schemaVersion: number;
  updatedAt: string;
  scenes: ManifestScene[];
  collections?: SceneCollection[];
}

// One cached in-flight request — every hook on a page shares it.
let manifestPromise: Promise<ContentManifest> | null = null;

async function fetchContentManifest(): Promise<ContentManifest> {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const res = await fetch(MANIFEST_URL, { cache: "no-store" });
      if (!res.ok) throw new Error(`manifest fetch failed (${res.status}): ${MANIFEST_URL}`);
      const json = (await res.json()) as ContentManifest;
      if (!json || !Array.isArray(json.scenes)) throw new Error(`manifest has no scenes array: ${MANIFEST_URL}`);
      const remoteIds = new Set(json.scenes.map(scene => scene.externalId));
      return {
        ...json,
        scenes: [
          ...json.scenes,
          ...PLANNED_FREE_SCENES.filter(scene => !remoteIds.has(scene.externalId)),
        ].map(scene => ({
          ...(playbackAssets as Record<string, { audioUrl: string; lowUrl: string }>)[scene.externalId],
          ...stagingSceneAccess(scene, import.meta.env.MODE),
        })),
      };
    })();
    manifestPromise.catch(() => { manifestPromise = null; });
  }
  return manifestPromise;
}

export function fetchManifestScenes(): Promise<ManifestScene[]> {
  return fetchContentManifest().then(manifest => manifest.scenes);
}

export function fetchManifestCollections(): Promise<SceneCollection[]> {
  return fetchContentManifest().then(manifest =>
    (manifest.collections?.length ? manifest.collections : DEFAULT_COLLECTIONS)
      .slice()
      .filter(collection => !collection.hidden)
      .sort((a, b) => a.shelfOrder - b.shelfOrder)
  );
}

// List-level Scene: everything the library cards need, no per-episode
// fetch. `content` stays undefined until fetchEpisodeDetail() fills it.
export function manifestEntryToScene(entry: ManifestScene): Scene {
  const fallback = CURRENT_SCENE_METADATA[entry.externalId];
  return {
    id: entry.id,
    externalId: entry.externalId,
    slug: entry.slug,
    titleEn: entry.titleEn,
    titleZh: entry.titleZh,
    category: entry.category,
    region: entry.region,
    level: entry.level,
    duration: entry.duration,
    sentenceCount: entry.sentenceCount,
    featured: entry.featured,
    isNew: isSceneNew(entry.publishedAt),
    isHot: entry.isHot === true,
    publishedAt: entry.publishedAt,
    desc: entry.desc,
    photo: contentImageUrl(cardCoverUrl(entry)),
    videoPoster: contentImageUrl(videoPosterUrl(entry.photo)),
    pdfUrl: entry.pdfUrl ?? undefined,
    video_url: entry.video_url ?? undefined,
    audioUrl: entry.audioUrl ?? undefined,
    lowUrl: entry.lowUrl ?? undefined,
    collectionId: entry.collectionId ?? fallback?.collectionId,
    collectionOrder: entry.collectionOrder ?? fallback?.collectionOrder,
    tags: entry.tags ?? fallback?.tags ?? [],
    searchKeywords: entry.searchKeywords ?? [],
    status: entry.status ?? fallback?.status ?? "live",
    isFreeExperience: entry.isFreeExperience ?? fallback?.isFreeExperience ?? false,
  };
}

// ---------------------------------------------------------------------------
// Detail normalization — two scene.json schemas exist on OSS:
//
//  1. "flat" (HC-01-002, SH-01-004, FD-01-001): already shaped like the
//     site's Scene type, with content.sceneSetup/learningGoal/dialogue/
//     expressions/vocabulary/tips. Passed through, with the manifest as
//     the authority for identity fields (id/slug/titles/category/level/
//     duration/desc/photo/pdfUrl) and the video URL — both the manifest
//     and some scene.json files still carry pre-migration video paths.
//  2. "pipeline" (FD-01-002): the new content-pipeline shape with nested
//     scene/opener/dialogue/key_expressions/canada_tip sections. Mapped
//     field-by-field below; anything the pipeline doesn't author (timings,
//     cover, PDF) degrades gracefully instead of being invented.
// ---------------------------------------------------------------------------

function normalizeTipType(raw: unknown): TipType {
  return raw === "culture_tip" ? "culture_tip" : "key_expression";
}

function normalizeTips(raw: unknown): CultureTip[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Array<Record<string, unknown>>).map(tip => ({
    type: typeof tip.type === "string" ? tip.type : "",
    tipType: normalizeTipType(tip.tipType),
    title: typeof tip.title === "string" ? tip.title : "",
    titleZh: typeof tip.titleZh === "string" ? tip.titleZh : "",
    body: typeof tip.body === "string" ? tip.body : "",
    bodyZh: typeof tip.bodyZh === "string" ? tip.bodyZh : "",
  }));
}

// Speaker label for the dialogue legend — the pipeline's raw role names
// ("Aria", "Restaurant") mapped the same way the legacy sheets did.
const SPEAKER_ZH: Record<string, string> = {
  Aria: "你",
  Restaurant: "餐厅",
};

function speakerZhFor(speaker: string): string {
  return SPEAKER_ZH[speaker] ?? speaker;
}

interface PipelineLine {
  translations?: Record<string, string>;
  speaker?: string;
  en?: string;
  zh?: string;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function matchLineTiming(lines: PipelineLine[], timing?: Array<{start: number; end: number; en?: string}>) {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[‘’‛]/g, "'")
      .replace(/[^a-z0-9'\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  // Match timing by text (not index) — the video subtitles may be a
  // shortened version of the full dialogue in scene.json. Only lines
  // with matching text get tap-to-play; others render as plain text.
  //
  // Monotonic greedy walk: each dialogue line consumes consecutive cues
  // whose texts concatenate to exactly the line's text (handles "Looks
  // that way. Oh, the line's moving." spanning two cues). A line that
  // never reaches an exact match is left unmapped rather than guessing —
  // a wrong audio range is worse than no range. This is the same
  // discipline as the legacy cue matcher in SceneDetailPage, and it fixes
  // the substring bleed where e.g. "Thank you." also matched the
  // unrelated cue "Thank you for your help.", producing a 6-second
  // playback window for a 1-second line (NCP-001).
  const cues = (timing ?? [])
    .filter(entry => entry != null)
    .map(entry => ({
      start: entry.start,
      end: entry.end,
      text: typeof entry.en === "string" ? norm(entry.en) : "",
    }))
    .filter(
      c =>
        typeof c.start === "number" &&
        typeof c.end === "number" &&
        c.end > c.start &&
        c.text.length > 0
    );

  const lineRanges = new Map<number, { start: number; end: number }>();
  let cueIndex = 0;
  lines.forEach((l, i) => {
    const target = norm(str(l.en));
    if (!target) return;
    let acc = "";
    let start: number | null = null;
    let end: number | null = null;
    let j = cueIndex;
    while (j < cues.length && acc.length < target.length) {
      acc = acc.length > 0 ? `${acc} ${cues[j].text}` : cues[j].text;
      if (start === null) start = cues[j].start;
      end = cues[j].end;
      j++;
    }
    if (acc === target && start !== null && end !== null) {
      lineRanges.set(i, { start, end });
      cueIndex = j;
    }
  });

  return lineRanges;
}

function mapPipelineDetail(
  json: Record<string, unknown>,
  entry: ManifestScene,
  timing?: Array<{ card: number; start: number; end: number; en?: string }>
): Scene {
  const sceneMeta = (json.scene ?? {}) as Record<string, unknown>;
  const opener = (json.opener ?? {}) as Record<string, unknown>;
  const dialogue = (json.dialogue ?? {}) as Record<string, unknown>;
  const lines = (Array.isArray(dialogue.lines) ? dialogue.lines : []) as PipelineLine[];
  const keyExpressions = (Array.isArray(json.key_expressions) ? json.key_expressions : []) as Array<
    Record<string, unknown>
  >;
  const canadaTip = (json.canada_tip ?? {}) as Record<string, unknown>;

  const lineRanges = matchLineTiming(lines, timing);
  const dialogueLines: DialogueLine[] = lines.map((l, i) => {
    const lineEn = str(l.en);
    const t = lineRanges.get(i);
    return {
      speaker: str(l.speaker),
      speakerZh: speakerZhFor(str(l.speaker)),
      en: lineEn,
      zh: str(l.zh),
      translations: l.translations,
      // Per-line timings from the episode's timing.json (if text matches) —
      // enables tap-to-play on the detail page. Absent = plain text.
      ...(t && typeof t.start === "number" && typeof t.end === "number"
        ? { start: t.start, end: t.end }
        : {}),
    };
  });

  const expressions: Expression[] = keyExpressions.map(k => ({
    label: "",
    en: str(k.expression),
    zh: str(k.meaning_zh),
    note: str(k.explanation_en),
  }));

  // Legacy-shaped tips so the detail page's existing keyExpressions/
  // cultureTips derivation keeps working unchanged.
  const tips: CultureTip[] = [
    ...keyExpressions.map(k => ({
      type: "key_expression",
      tipType: "key_expression" as TipType,
      title: str(k.expression),
      titleZh: str(k.meaning_zh),
      body: str(k.explanation_en),
      bodyZh: "",
    })),
    ...(canadaTip && (canadaTip.title_en || canadaTip.body_zh)
      ? [
          {
            type: "canada_tip",
            tipType: "culture_tip" as TipType,
            title: str(canadaTip.title_en),
            titleZh: str(canadaTip.title_zh),
            body: str(canadaTip.example_en),
            bodyZh: str(canadaTip.body_zh),
          },
        ]
      : []),
  ];

  const learningGoals = Array.isArray(opener.learning_goals)
    ? (opener.learning_goals as unknown[]).filter((g): g is string => typeof g === "string")
    : [];

  const content: SceneContent = {
    sceneSetup: { en: str(dialogue.context_en), zh: str(dialogue.context_zh) },
    learningGoal: { en: learningGoals.join(" · "), zh: "" },
    dialogue: dialogueLines,
    expressions,
    vocabulary: [],
    tips,
  };

  return {
    ...manifestEntryToScene(entry),
    // Prefer pipeline-authored titles when the manifest left a field empty.
    titleEn: entry.titleEn || str(sceneMeta.title_en),
    titleZh: entry.titleZh || str(sceneMeta.title_zh),
    content,
  };
}

function mapFlatDetail(json: Record<string, unknown>, entry: ManifestScene): Scene {
  const rawContent = (json.content ?? {}) as Record<string, unknown>;
  const content: SceneContent = {
    sceneSetup: {
      en: str((rawContent.sceneSetup as Record<string, unknown> | undefined)?.en),
      zh: str((rawContent.sceneSetup as Record<string, unknown> | undefined)?.zh),
    },
    learningGoal: {
      en: str((rawContent.learningGoal as Record<string, unknown> | undefined)?.en),
      zh: str((rawContent.learningGoal as Record<string, unknown> | undefined)?.zh),
    },
    dialogue: (Array.isArray(rawContent.dialogue) ? rawContent.dialogue : []) as DialogueLine[],
    expressions: (Array.isArray(rawContent.expressions) ? rawContent.expressions : []) as Expression[],
    vocabulary: Array.isArray(rawContent.vocabulary) ? rawContent.vocabulary : [],
    tips: normalizeTips(rawContent.tips),
  };

  return {
    ...manifestEntryToScene(entry),
    subtitleCues: Array.isArray(json.subtitleCues) ? json.subtitleCues : undefined,
    content,
  };
}

function isPipelineSchema(json: Record<string, unknown>): boolean {
  const dialogue = json.dialogue as Record<string, unknown> | undefined;
  return (
    typeof json.scene === "object" &&
    json.scene !== null &&
    typeof dialogue === "object" &&
    dialogue !== null &&
    Array.isArray(dialogue.lines) &&
    !("content" in json)
  );
}

export async function fetchEpisodeDetail(entry: ManifestScene): Promise<Scene> {
  if (!entry.dataUrl) {
    // Episode listed without a detail file (graceful): list-level scene,
    // no content — the detail page shows its empty state, never a crash.
    return manifestEntryToScene(entry);
  }
  const detailUrl = contentJsonUrl(entry.dataUrl);
  const res = await fetch(detailUrl);
  if (!res.ok) {
    throw new Error(`scene.json fetch failed (${res.status}): ${detailUrl}`);
  }
  const json = (await res.json()) as Record<string, unknown>;
  // Both schemas prefer fresh, text-matched episode timings from
  // timing.json (same OSS folder as scene.json). Absent = plain text,
  // never a crash.
  let timing: Array<{ card: number; start: number; end: number; en?: string }> | undefined;
  try {
    const timingUrl = contentJsonUrl(entry.dataUrl.replace(/\/[^/]+$/, "/timing.json"));
    const timingRes = await fetch(timingUrl, { cache: "no-store" });
    if (timingRes.ok) {
      const timingJson = (await timingRes.json()) as Array<{
        card: number;
        start: number;
        end: number;
        en?: string;
      }>;
      if (Array.isArray(timingJson)) {
        timing = timingJson;
      }
    }
  } catch {
    // timing.json optional — detail page renders without tap-to-play
  }
  if (isPipelineSchema(json)) return mapPipelineDetail(json, entry, timing);
  const scene = mapFlatDetail(json, entry);
  if (scene.content && timing?.length) {
    const lines = scene.content.dialogue;
    const remote = matchLineTiming(lines, timing);
    const fallback = matchLineTiming(lines, scene.subtitleCues ?? undefined);
    scene.content.dialogue = lines.map((line, i) => {
      const range = remote.get(i) ?? (line.start == null || line.end == null ? fallback.get(i) : undefined);
      return range ? { ...line, ...range } : line;
    });
  }
  return scene;
}
