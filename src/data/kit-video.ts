import type { KitOccurrence } from './kit';
import type { FeedRow, Filters } from './kit-feed';

export interface VideoExample { url: string; text: string }
type Asset = VideoExample & { key: string };
type Batch = { assets: Record<string, Asset | null>; expiresAt: string };
type Options = { api: string; rows: FeedRow[]; filters: Filters };
type Slot = { expires: number; promise: Promise<Asset | null> };
export class ClipAccessDenied extends Error {}

// Only keep signatures in memory for this result set and membership state.
export function createVideoBuffer(options?: Options) {
  const ids = new Map(options?.rows.map(row => [row.source, row.exampleKey]));
  const slots = new Map<KitOccurrence, Slot>();
  const downloads = new Map<string, { targets: Set<KitOccurrence>; abort: AbortController; result: Promise<Blob> }>();
  const pending = new Set<AbortController>();
  let generation = 0;

  async function sign(keys: string[]): Promise<Batch> {
    if (!options?.api) throw Error('Signing unavailable');
    const controller = new AbortController();
    pending.add(controller);
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(options.api + '/v1/content/sign', {
        method: 'POST', credentials: 'include', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exampleKeys: keys, filters: options.filters }),
      });
      if (response.status === 401 || response.status === 409) throw new ClipAccessDenied();
      if (!response.ok) throw Error('Clip signing failed');
      return await response.json();
    } finally {
      clearTimeout(timer);
      pending.delete(controller);
    }
  }

  function reserve(targets: KitOccurrence[]) {
    const missing = [...new Set(targets)].filter(target => ids.has(target) && target.anchor_start != null &&
      (slots.get(target)?.expires ?? 0) <= Date.now() + 60000);
    if (!missing.length) return;
    const batch = sign(missing.map(target => ids.get(target)!));
    for (const target of missing) {
      const slot: Slot = { expires: Infinity, promise: batch.then(data => {
        slot.expires = Date.parse(data.expiresAt) || 0;
        const asset = data.assets[ids.get(target)!];
        if (asset && !asset.url) throw Error('Missing clip signature');
        return asset;
      }) };
      slots.set(target, slot);
      // A preloaded neighbour may never be selected.
      void slot.promise.catch(() => { if (slots.get(target) === slot) slots.delete(target); });
    }
  }

  function discardExcept(targets: KitOccurrence[]) {
    for (const target of slots.keys()) if (!targets.includes(target)) slots.delete(target);
    for (const [key, item] of downloads) {
      if (!targets.some(target => item.targets.has(target))) {
        item.abort.abort();
        downloads.delete(key);
      }
    }
  }

  async function download(target: KitOccurrence, asset: Asset) {
    const existing = downloads.get(asset.key);
    if (existing) {
      existing.targets.add(target);
      return existing.result;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    const result = (async () => {
      let response = await fetch(asset.url, { signal: abort.signal });
      if ((response.status === 401 || response.status === 403) && !abort.signal.aborted) {
        const key = ids.get(target)!;
        const fresh = (await sign([key])).assets[key];
        if (fresh?.url) response = await fetch(fresh.url, { signal: abort.signal });
      }
      if (!response.ok) throw Error('Clip unavailable');
      return response.blob();
    })().finally(() => clearTimeout(timer));
    downloads.set(asset.key, { targets: new Set([target]), abort, result });
    void result.catch(() => {
      if (downloads.get(asset.key)?.abort === abort) downloads.delete(asset.key);
    });
    return result;
  }

  return {
    clear() {
      generation++;
      discardExcept([]);
      for (const controller of pending) controller.abort();
    },
    async load(current: KitOccurrence, next?: KitOccurrence, nextCard?: KitOccurrence) {
      const targets = [current, next, nextCard].filter((o): o is KitOccurrence => !!o);
      const token = ++generation;
      discardExcept(targets);
      reserve(targets);
      try {
        const clip = await slots.get(current)?.promise;
        if (!clip || token !== generation) return null;
        // An already playing clip stays on its local blob even across URL expiry.
        const blob = await download(current, clip);
        return { ...clip, blob };
      } catch (error) {
        if (error instanceof ClipAccessDenied) throw error;
        return null;
      }
    },
    async preload(_current: string, ...neighbours: (KitOccurrence | undefined)[]) {
      const token = generation;
      await Promise.all(neighbours.map(async target => {
        if (!target) return;
        try {
          const clip = await slots.get(target)?.promise;
          if (token === generation && clip) await download(target, clip);
        } catch { /* Retry when promoted to the current clip. */ }
      }));
    },
  };
}
export type VideoBuffer = ReturnType<typeof createVideoBuffer>;
