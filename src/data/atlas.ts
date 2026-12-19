// src/data/atlas.ts


export interface AtlasHotspot extends AtlasWord {
  top: number; // 百分比 0 - 100
  left: number; // 百分比 0 - 100
}

export interface AtlasWord {
  id: string;
  yaw?: number;
  pitch?: number;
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
  pano_url?: string;
  pano_preview_url?: string;
  pano_upscaled_url?: string;
  pano_hotspots?: AtlasWord[];
  pano_projection?: 'equirectangular';
  pano_initial_view?: { yaw: number; pitch: number };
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
  words: [string, string][];
  has_pano: boolean;
  keywords?: string[];
}

export interface AtlasManifest {
  schema: 1;
  updated_at?: string;
  topics: AtlasTopicSummary[];
}

const root = '/atlas-content/v1/';

export function resolveAtlasAssetUrl(url?: string): string {
  return url || '';
}

// Keep one catalogue snapshot per visit. Only immutable, versioned details are cached.
export async function fetchAtlasManifest(): Promise<AtlasManifest> {
  const response = await fetch(root + 'manifest.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('图鉴目录加载失败');
  const data = await response.json() as AtlasManifest;
  if (data.schema !== 1 || !Array.isArray(data.topics) || !data.topics.every(t =>
    /^[a-z0-9_-]+$/i.test(t.slug) && Array.isArray(t.words) &&
    t.data_url?.startsWith(root + 'scenes/' + t.slug + '/'))) throw new Error('图鉴目录格式有误');
  return data;
}

const details = new Map<string, AtlasTopicDetail>();
export async function fetchAtlasTopic(topic: AtlasTopicSummary): Promise<AtlasTopicDetail> {
  const cached = details.get(topic.data_url);
  if (cached) return cached;
  const response = await fetch(topic.data_url);
  if (!response.ok) throw new Error('图鉴加载失败');
  const detail = await response.json() as AtlasTopicDetail;
  if (detail.slug !== topic.slug || !Array.isArray(detail.slides) || !detail.slides.length) {
    throw new Error('图鉴数据格式有误');
  }
  details.set(topic.data_url, detail);
  return detail;
}
