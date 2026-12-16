import { createKitRemoteLoader, isKitAudioIndex, isKitCatalogue } from "./kit-remote";
import bundledCatalogue from "./kit/catalogue.json";
import bundledClipsIndex from "./kit/clips-index.json";
import bundledAudioIndex from "./kit/audio-index.json";
import meaningEnMap from "./kit-meaning-en.json";
import { fetchManifestScenes } from "./oss-content";

export interface KitOccurrence {
  sceneId: string;
  titleZh: string;
  titleEn?: string;
  collectionId: string;
  collectionOrder: number;
  slug: string | null;
  videoUrl: string | null;
  dataUrl: string | null;
  isFreeExperience: boolean;
  anchor_line?: string;
  anchor_start: number | null;
  displayExample: string;
  sense?: number;
  contextLine?: string;
  contextStart?: number;
}

export interface KitEntry {
  id: string;
  key: string;
  kind: "expression" | "chunk" | "word";
  chunkType?: string;
  function?: string;
  isFrame?: boolean;
  frameFamily?: string | null;
  frameFamilyRank?: number | null;
  group?: string | null;
  groupRank?: number | null;
  speakerSide?: "self" | "other";
  text: string;
  variants?: string[];
  meaningZh: string;
  meaningEn?: string;
  senses?: (string | { meaningZh: string; pos?: string; note?: string; phonetic?: string })[];
  explanation?: string;
  phonetic?: string;
  pos?: string;
  note?: string;
  audioUrl: string | null;
  occurrences: KitOccurrence[];
}

export interface KitCatalogue {
  expressionFunctions?: { id: string; labelZh: string }[];
  expressions: KitEntry[];
  chunks: KitEntry[];
  words: KitEntry[];
  collections: { id: string; name: string; titleEn: string; tagId: string; shelfOrder: number }[];
}

export function normalizeKitText(value: string) {
  return value.toLowerCase().replace(/\p{P}/gu, "").replace(/\s+/g, " ").trim();
}

function kitDataUrl(file: string) {
  return import.meta.env.DEV ? `/dev-content/kit/${file}` : `https://go.learnyzenglish.com/content/kit/${file}`;
}

const loadRemoteKitCatalogue = createKitRemoteLoader<KitCatalogue>({
  url: kitDataUrl("catalogue.json"),
  bundled: async () => bundledCatalogue as KitCatalogue,
  validate: (value): value is KitCatalogue => isKitCatalogue(value),
  requireFresh: true,
  timeoutMs: 15000,
});

export async function loadKitCatalogue(): Promise<KitCatalogue> {
  const [raw, titleEnByScene] = await Promise.all([
    loadRemoteKitCatalogue(),
    fetchManifestScenes()
      .then(scenes => new Map(scenes.map(scene => [scene.externalId, scene.titleEn])))
      .catch(() => new Map<string, string>()),
  ]);
  const withEn = (entries: KitEntry[]) => entries.map(entry => ({
    ...entry,
    meaningEn: entry.meaningEn ?? (meaningEnMap as Record<string, string>)[entry.id],
    occurrences: entry.occurrences.map(occurrence => ({
      ...occurrence,
      titleEn: occurrence.titleEn ?? titleEnByScene.get(occurrence.sceneId),
    })),
  }));
  const catalogue = { ...raw, expressions: withEn(raw.expressions), chunks: withEn(raw.chunks), words: withEn(raw.words) };
  const localWords = new Map(bundledCatalogue.words.map(entry => [entry.key, entry]));
  return { ...catalogue, words: catalogue.words.map(entry => {
    const local = localWords.get(entry.key) as KitEntry | undefined;
    return { ...entry, pos: entry.pos ?? local?.pos, note: entry.note ?? local?.note };
  }) };
}

export const loadKitClipsIndex = createKitRemoteLoader<Record<string, { audioUrl: string }>>({
  url: kitDataUrl("clips-index.json"),
  bundled: async () => bundledClipsIndex,
  validate: isKitAudioIndex,
});

export const loadKitAudioIndex = createKitRemoteLoader<Record<string, { audioUrl: string }>>({
  url: import.meta.env.MODE === "staging" ? "/kit/audio-index-v2-staging.json" : kitDataUrl("audio-index.json"),
  bundled: async () => bundledAudioIndex,
  validate: isKitAudioIndex,
});

export function matchesKitSearch(entry: KitEntry, query: string) {
  const text = query.toLowerCase().trim();
  return entry.text.toLowerCase().includes(text) || entry.meaningZh.toLowerCase().includes(text);
}
