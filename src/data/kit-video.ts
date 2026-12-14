import type { KitOccurrence } from './kit';

interface Clip {
  file: string;
  start: number;
  end: number;
  text: string;
}
export interface VideoExample { url: string; text: string }

export function indexVideoClips(sceneId: string, data: unknown) {
  const files = new Map<string, Clip>();
  const clips: Clip[] = [];
  for (const row of Array.isArray(data) ? data : []) {
    if (row?.sceneId !== sceneId || typeof row.file !== 'string' ||
        !row.file.startsWith(sceneId + '@') || !/^@[0-9]+(?:\.[0-9]+)?\.mp4$/.test(row.file.slice(sceneId.length)) ||
        !Number.isFinite(row.start) || !Number.isFinite(row.end) || row.start < 0 || row.end <= row.start ||
        typeof row.text !== 'string' || !row.text.trim()) continue;
    files.set(row.file, row);
    clips.push(row);
  }
  // Normalize trailing zeros only after checking the literal filename.
  const times = new Map(clips.map(clip => [Number(clip.file.slice(sceneId.length + 1, -4)), clip]));
  return (anchor: number) => {
    const exact = files.get(`${sceneId}@${anchor}.mp4`) ?? times.get(anchor);
    if (exact) return exact;
    const containing = clips.find(clip => clip.start <= anchor && anchor < clip.end);
    if (containing) return containing;
    let nearest: Clip | undefined;
    for (const clip of clips) {
      const distance = Math.abs(clip.start - anchor);
      if (distance <= .25 && (!nearest || distance < Math.abs(nearest.start - anchor))) nearest = clip;
    }
    return nearest;
  };
}

async function fetchIndex(sceneId: string) {
  const base = `https://go.learnyzenglish.com/content/video-clips/${sceneId}/`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(base + 'clips-index.json', { signal: controller.signal, cache: 'no-cache' });
    if (!response.ok) return null;
    const match = indexVideoClips(sceneId, await response.json());
    return { base, match };
  } catch { return null; }
  finally { clearTimeout(timeout); }
}

const indexes = new Map<string, { expires: number; result: ReturnType<typeof fetchIndex> }>();

export async function loadVideoExample({ sceneId, anchor_start }: KitOccurrence): Promise<VideoExample | null> {
  if (anchor_start == null || !/^[a-zA-Z0-9_-]+$/.test(sceneId)) return null;
  let cached = indexes.get(sceneId);
  if (!cached || cached.expires <= Date.now()) {
    cached = { expires: Date.now() + 300_000, result: fetchIndex(sceneId) };
    indexes.set(sceneId, cached);
  }
  const index = await cached.result;
  if (!index) { cached.expires = Math.min(cached.expires, Date.now() + 30_000); return null; }
  const clip = index.match(anchor_start);
  return clip ? { url: index.base + clip.file, text: clip.text } : null;
}

// One buffer per library review. Keep only the two immediate neighbours, sharing
// one download if two distinct anchors resolve to the same video.
export function createVideoBuffer() {
  const downloads = new Map<string, { targets: Set<KitOccurrence>; abort: AbortController; result: Promise<Blob | null> }>();
  let generation = 0;

  function discardExcept(targets: KitOccurrence[]) {
    for (const [url, item] of downloads) {
      if (!targets.some(target => item.targets.has(target))) {
        item.abort.abort();
        downloads.delete(url);
      }
    }
  }

  return {
    clear() {
      generation++;
      discardExcept([]);
    },
    async preload(current: string, nextSource?: KitOccurrence, nextCard?: KitOccurrence) {
      const token = ++generation;
      const targets = [nextSource, nextCard].filter((o): o is KitOccurrence => o?.anchor_start != null);
      discardExcept(targets);
      await Promise.all(targets.map(async occurrence => {
        const clip = await loadVideoExample(occurrence);
        if (token !== generation || !clip || clip.url === current) return;
        const existing = downloads.get(clip.url);
        if (existing) {
          existing.targets.add(occurrence);
          return;
        }
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 8000);
        const result = fetch(clip.url, { signal: abort.signal })
          .then(response => response.ok ? response.blob() : null)
          .catch(() => null)
          .finally(() => clearTimeout(timer));
        downloads.set(clip.url, { targets: new Set([occurrence]), abort, result });
      }));
    },
    async load(occurrence: KitOccurrence) {
      const clip = await loadVideoExample(occurrence);
      if (!clip) return null;
      const blob = await downloads.get(clip.url)?.result;
      return { ...clip, blob };
    },
  };
}
export type VideoBuffer = ReturnType<typeof createVideoBuffer>;
