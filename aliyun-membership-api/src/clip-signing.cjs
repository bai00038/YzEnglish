const { json } = require('./http.cjs');
const { filterFeed, orderedEntries, levelGroup, emptyFilters } = require('../../src/data/kit-feed.ts');
const { indexVideoClips } = require('../../src/data/kit-clip-index.ts');
const { freeClipScene, canPlayFeedRow, FEED_TRIAL_LIMIT } = require('../../src/data/kit-trial.ts');

const TTL = 600;
const pathPattern = /^content\/video-clips\/([A-Z]{2,4}-(?:\d{2}-)?\d{3})\/\1@\d+(?:\.\d+)?\.mp4$/;
const scenePattern = /^[A-Z]{2,4}-(?:\d{2}-)?\d{3}$/;

function createClipSigning({ objectSigner, authenticate, renewedSessionCookie, now }) {
  // Read only known metadata via the runtime OSS client, including private indexes.
  const cache = new Map();
  function cached(key, parse) {
    const old = cache.get(key);
    if (old && now() < old.until) return old.promise;
    const item = { until: now() + 60000 };
    item.promise = objectSigner.readJson(key).then(parse).catch(error => {
      if (cache.get(key) === item) cache.delete(key);
      throw error;
    });
    cache.set(key, item);
    return item.promise;
  }

  async function resolve({ sceneId, anchor_start }) {
    if (!scenePattern.test(sceneId) || !Number.isFinite(anchor_start)) return null;
    const prefix = 'content/video-clips/' + sceneId + '/';
    const match = await cached(prefix + 'clips-index.json', data => indexVideoClips(sceneId, data))
      .catch(error => {
        if (error.status === 404 || error.code === 'NoSuchKey') return () => null;
        throw error;
      });
    const clip = match(anchor_start);
    return clip ? { key: prefix + clip.file, text: clip.text } : null;
  }

  async function results(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    const filters = { ...emptyFilters };
    for (const key of Object.keys(filters)) {
      const value = input[key] ?? '';
      if (typeof value !== 'string' || value.length > 256) return null;
      filters[key] = value;
    }
    const { entries, collections } = await cached('content/kit/catalogue.json', data => ({
      entries: orderedEntries(data), collections: new Set(data.collections.map(c => c.id)),
    }));
    if (filters.scene && !collections.has(filters.scene)) return null;
    const levels = filters.level ? await cached('content/manifest.json', data =>
      new Map(data.scenes.map(s => [s.externalId, levelGroup(s.level)]))) : new Map();
    return filterFeed(entries, levels, filters);
  }

  return async function sign(request, body, cors) {
    const fail = (status, error) => json(status, { error }, cors);
    const invalid = () => fail(400, 'invalid_object');
    const ids = body.exampleKeys;
    const single = body.objectKey !== undefined;
    const keys = single ? [body.objectKey] : body.objectKeys;
    const items = ids ?? keys;
    if (!Array.isArray(items) || !items.length || items.length > 3 ||
        items.some(k => typeof k !== 'string' || !k || k.length > 256) ||
        (ids !== undefined && keys !== undefined) || (single && body.objectKeys !== undefined)) return invalid();
    let auth;
    try {
      let assets;
      if (ids) {
        // Derive position, scene and anchor from trusted catalogue rows, never client ranks.
        const rows = await results(body.filters);
        if (!rows) return invalid();
        const indexes = ids.map(id => rows.findIndex(row => row.exampleKey === id));
        if (indexes.some(i => i < 0)) return invalid();
        if (indexes.some(i => !canPlayFeedRow(i, rows[i].source.sceneId, false))) {
          auth = await authenticate(request);
          if (auth.error) return fail(auth.error === 'session_limit_reached' ? 409 : 401, auth.error);
        }
        assets = await Promise.all(indexes.map(async i => {
          try {
            const clip = await resolve(rows[i].source);
            if (!clip) return null;
            return { ...clip, url: await objectSigner.sign(clip.key, TTL) };
          } catch { return { error: 'signing_failed' }; }
        }));
      } else {
        const scenes = keys.map(key => pathPattern.exec(key)?.[1]);
        if (scenes.some(id => !id || (body.sceneId !== undefined && body.sceneId !== id))) return invalid();
        if (scenes.some(id => !freeClipScene(id))) {
          auth = await authenticate(request);
          if (auth.error) {
            if (auth.error === 'session_limit_reached') return fail(409, auth.error);
            const rows = await results(body.filters);
            if (!rows) return invalid();
            const eligible = rows.slice(0, FEED_TRIAL_LIMIT).filter(r => scenes.includes(r.source.sceneId));
            const trial = await Promise.all(eligible.map(r => resolve(r.source)));
            if (keys.some((key,i) => !freeClipScene(scenes[i]) && !trial.some(c => c?.key === key)))
              return fail(401, 'membership_required');
            auth = null;
          }
        }
        assets = await Promise.all(keys.map(async key => ({ url: await objectSigner.sign(key, TTL) })));
      }
      const payload = single ? assets[0] : { assets: Object.fromEntries(items.map((key,i) => [key, assets[i]])) };
      const response = json(200, { ...payload, expiresAt: new Date(now() + TTL * 1000).toISOString() }, cors);
      if (auth) response.headers['Set-Cookie'] = [renewedSessionCookie(auth)];
      return response;
    } catch { return fail(503, 'signing_unavailable'); }
  };
}
module.exports = { createClipSigning };
