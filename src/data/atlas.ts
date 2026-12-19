// src/data/atlas.ts
import { MANIFEST_URL } from './oss-content';

export interface AtlasHotspot {
  id: string;
  top: number; // 百分比 0 - 100
  left: number; // 百分比 0 - 100
  word: string;
  meaning_zh?: string;
  phonetic?: string;
  example: string;
  example_zh?: string;
  note?: string;
  audio_url?: string;
  example_audio_url?: string;
}

export interface AtlasSlide {
  id: string;
  tab_name: string;
  room_intro?: string;
  mobile_center_crop?: boolean; // Only when all hotspots are inside the central half.
  image_url: string;
  aspect_ratio: string; // 例如 "3 / 4" 或 "16 / 9"
  video_url?: string;
  subtitles?: { start: number; end: number; en: string; zh: string }[];
  hotspots: AtlasHotspot[];
}

export interface AtlasTopicDetail {
  slug: string;
  code: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  slides: AtlasSlide[];
}

export interface AtlasTopicSummary {
  slug: string;
  code: string;
  title: string;
  subtitle: string;
  category: string;
  cover_url: string;
  slide_count: number;
  word_count: number;
  data_url: string;
  keywords?: string[];
}

export interface AtlasManifest {
  updated_at?: string;
  topics: AtlasTopicSummary[];
}

const LOCAL_DEMO_MANIFEST_URL = '/atlas-demo/manifest.json';

/**
 * 推导远程 OSS 的 atlas/manifest.json 地址
 * 开发环境自动走 /dev-content/atlas/manifest.json 代理，生产环境复用 MANIFEST_URL 的基地址
 */
function getRemoteAtlasManifestUrl(): string {
  if (import.meta.env.DEV) {
    return '/dev-content/atlas/manifest.json';
  }
  if (MANIFEST_URL) {
    return MANIFEST_URL.replace(/\/[^/]+$/, '/atlas/manifest.json');
  }
  return LOCAL_DEMO_MANIFEST_URL;
}

/**
 * 规范化资源 URL：开发环境将远程 OSS 路径映射到本地代理（如有需要），或直接保留相对路径
 */
export function resolveAtlasAssetUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (import.meta.env.DEV && MANIFEST_URL) {
    try {
      const remoteOrigin = new URL(MANIFEST_URL).origin;
      if (url.startsWith(remoteOrigin)) {
        return url.replace(remoteOrigin, '/dev-content');
      }
    } catch {
      // MANIFEST_URL 本身为相对路径时忽略
    }
  }
  return url;
}

let cachedManifest: AtlasManifest | null = null;
const cachedTopics = new Map<string, AtlasTopicDetail>();

export async function fetchAtlasManifest(): Promise<AtlasManifest> {
  if (cachedManifest) return cachedManifest;

  const remoteUrl = getRemoteAtlasManifestUrl();
  try {
    const res = await fetch(remoteUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Remote manifest HTTP ${res.status}`);
    const data = (await res.json()) as AtlasManifest;
    if (!Array.isArray(data.topics)) throw new Error('Invalid remote atlas manifest');
    cachedManifest = data;
    return data;
  } catch {
    // 远程尚未上传或网络不可达时，无缝兜底读取本地 /atlas-demo/manifest.json
    const fallbackRes = await fetch(LOCAL_DEMO_MANIFEST_URL);
    if (!fallbackRes.ok) {
      throw new Error('Failed to load both remote and local demo atlas manifest.');
    }
    const fallbackData = (await fallbackRes.json()) as AtlasManifest;
    cachedManifest = fallbackData;
    return fallbackData;
  }
}

export async function fetchAtlasTopicBySlug(slug: string): Promise<AtlasTopicDetail> {
  if (cachedTopics.has(slug)) {
    return cachedTopics.get(slug)!;
  }

  const manifest = await fetchAtlasManifest();
  const topicMeta = manifest.topics.find((t) => t.slug === slug);

  const candidateUrls: string[] = [];
  if (topicMeta?.data_url) {
    candidateUrls.push(resolveAtlasAssetUrl(topicMeta.data_url));
  }
  if (import.meta.env.DEV) {
    candidateUrls.push(`/dev-content/atlas/${slug}/data.json`);
  }
  candidateUrls.push(`/atlas-demo/${slug}/data.json`);

  for (const url of candidateUrls) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const detail = (await res.json()) as AtlasTopicDetail;
      if (detail && Array.isArray(detail.slides)) {
        cachedTopics.set(slug, detail);
        return detail;
      }
    } catch {
      // 继续尝试下一个候选路径
    }
  }

  throw new Error(`Atlas topic "${slug}" not found.`);
}