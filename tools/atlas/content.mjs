import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const prefix = 'atlas-content/v1';
export const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 20);
function check(ok, message) { if (!ok) throw new Error(message); }
const text = value => typeof value === 'string' && !!value.trim();
const range = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const id = v => text(v) && /^[a-z0-9][a-z0-9_-]*$/i.test(v);
function list(values, field) {
  check(Array.isArray(values) && values.length, 'Missing ' + field);
  const seen = new Set();
  for (const value of values) {
    check(id(value.id) && !seen.has(value.id), 'Invalid or duplicate ' + field + ' id: ' + value.id);
    seen.add(value.id);
  }
  return values;
}

// The same importer accepts the existing demo tree and standalone scene folders.
export function pack(folder, out, meta = {}) {
  const root = fs.realpathSync(folder);
  const data = read(path.join(root, 'data.json'));
  const { slug, code, title } = data;
  const category = data.category || meta.category;
  check(id(slug) && id(code) && text(title) && text(category), 'Missing slug, code, title or category');
  check(!meta.slug || meta.slug === slug, 'Mismatched topic: ' + slug);
  const files = new Map();
  function asset(url, kind) {
    check(text(url), slug + ': missing ' + kind);
    const base = '/atlas-demo/' + slug + '/';
    const file = url.startsWith(base) ? url.slice(base.length) : url;
    const ext = path.extname(file).toLowerCase();
    const types = { image: ['.jpg','.jpeg','.webp','.png','.avif'], audio: ['.mp3','.m4a','.wav','.ogg'], video: ['.mp4','.webm'] };
    check(types[kind].includes(ext) && file.split('/').every(p => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(p)), 'Invalid asset: ' + url);
    const source = fs.realpathSync(path.join(root, file));
    check(source.startsWith(root + path.sep) && fs.statSync(source).isFile() && fs.statSync(source).size, 'Invalid file: ' + url);
    files.set(file, source);
    return file;
  }
  const cover = asset(data.cover_url || meta.cover_url || 'cover.jpg', 'image');
  const keywords = new Set([...(data.keywords || []), ...(meta.keywords || [])]);
  const words = [];
  const media = [];
  function bind(obj, key, kind) {
    const file = asset(obj[key], kind);
    media.push({obj, key, file});
  }
  for (const s of list(data.slides, 'slides')) {
    bind(s, 'image_url', 'image');
    if (s.tab_name) keywords.add(s.tab_name);
    if (s.video_url) bind(s, 'video_url', 'video');
    if (s.pano_url) {
      check(s.pano_projection === 'equirectangular', 'Expected equirectangular panorama');
      for (const key of ['pano_url', 'pano_preview_url', 'pano_upscaled_url']) if (s[key]) bind(s, key, 'image');
      const view = s.pano_initial_view;
      if (view) check(range(view.yaw,-180,180) && range(view.pitch,-90,90), 'Invalid initial view');
    }
    const visible = s.pano_url ? s.pano_hotspots ?? s.hotspots : s.hotspots;
    list(visible, 'hotspots');
    for (const group of new Set([s.hotspots, visible])) {
      if (!group && s.pano_url) { s.hotspots = []; continue; }
      if (group !== visible && group.length) list(group, 'flat hotspots');
      for (const h of group) {
        check([h.word,h.meaning_zh,h.example,h.example_zh].every(text), 'Incomplete word: ' + h.id);
        const spherical = s.pano_url && group === visible;
        check(spherical ? range(h.yaw,-180,180) && range(h.pitch,-90,90)
          : range(h.left,0,100) && range(h.top,0,100), 'Invalid coordinates: ' + h.id);
        for (const key of ['audio_url','example_audio_url']) bind(h, key, 'audio');
        if (group === visible) words.push([h.word, h.meaning_zh]);
      }
    }
  }
  check([...keywords].every(text), 'Invalid keywords');
  const hash = createHash('sha256').update(JSON.stringify(data)).update(cover);
  for (const [file, source] of files) hash.update(file).update(digest(fs.readFileSync(source)));
  const version = hash.digest('hex').slice(0, 20);
  const key = 'scenes/' + slug + '/' + version;
  const base = '/' + prefix + '/' + key + '/';
  for (const {obj, key, file} of media) obj[key] = base + file;
  data.cover_url = base + cover;
  data.category = category;
  if (out) {
    const dest = path.join(out, key);
    for (const [file, source] of files) {
      fs.mkdirSync(path.dirname(path.join(dest,file)), {recursive:true});
      fs.copyFileSync(source, path.join(dest,file));
    }
    fs.writeFileSync(path.join(dest,'data.json'), JSON.stringify(data));
  }
  return { slug, code, title, subtitle: meta.subtitle || data.subtitle || '', category,
    keywords: [...keywords], words, has_pano: data.slides.some(s => !!s.pano_url),
    slide_count: data.slides.length, word_count: words.length, cover_url: data.cover_url, data_url: base + 'data.json' };
}

export function validate(topics) {
  for (const field of ['slug','code']) {
    check(new Set(topics.map(t => t[field])).size === topics.length, 'Duplicate ' + field);
  }
  for (const t of topics) {
    check(id(t.slug) && id(t.code) && Array.isArray(t.words) && t.words.length &&
      t.data_url.startsWith('/' + prefix + '/scenes/' + t.slug + '/'), 'Invalid topic ' + t.slug);
  }
  return topics;
}

export function seed(source, out) {
  return validate(read(path.join(source, 'manifest.json')).topics.map(meta => {
    check(id(meta.slug), 'Invalid source slug');
    return pack(path.join(source, meta.slug), out, meta);
  }));
}
