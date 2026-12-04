export type SignedAssetBatch = {
  assets: Record<string, { url?: string; error?: string }>;
  expiresAt: string;
};

/** Memory-only, session-scoped cache. Pending requests cannot survive logout. */
export function createAssetSigningCache(
  fetchBatch: (sceneId: string, keys: string[]) => Promise<SignedAssetBatch>,
  now = () => Date.now(),
) {
  const ready = new Map<string, SignedAssetBatch>();
  const pending = new Map<string, Promise<SignedAssetBatch>>();
  let generation = 0;
  return {
    clear() { generation++; ready.clear(); pending.clear(); },
    get(sceneId: string, objectKeys: string[]) {
      const keys = [...new Set(objectKeys)].sort();
      const key = JSON.stringify([sceneId, keys]);
      const cached = ready.get(key);
      if (cached && Date.parse(cached.expiresAt) > now() + 60_000) return Promise.resolve(cached);
      ready.delete(key);
      const active = pending.get(key);
      if (active) return active;
      const version = generation;
      const request = Promise.resolve().then(() => fetchBatch(sceneId, keys)).then(result => {
        if (version !== generation) throw new Error('authorization_changed');
        // Optional failures are returned for caller-specific fallback, never cached.
        if (keys.every(k => Boolean(result.assets[k]?.url)) && Date.parse(result.expiresAt) > now() + 60_000) {
          if (ready.size >= 24) ready.delete(ready.keys().next().value!);
          ready.set(key, result);
        }
        return result;
      }).finally(() => { if (pending.get(key) === request) pending.delete(key); });
      pending.set(key, request);
      return request;
    },
  };
}
