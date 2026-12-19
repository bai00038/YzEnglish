import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pack, seed, read, validate } from './content.mjs';
import { visitAtlas, isTrialLocked, readTrial } from '../../src/data/atlasTrial.ts';

test('any six distinct scenes, repeat visits, seventh scene and membership', async t => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value)
  }});
  t.after(() => Reflect.deleteProperty(globalThis, 'localStorage'));
  const choices = ['12','8','2','1','11','7'];
  for (const slug of [...choices,'8','12','9']) await visitAtlas(slug);
  assert.deepEqual(readTrial(), choices);
  for (const slug of choices) assert.equal(isTrialLocked(readTrial(), slug, false), false);
  assert.equal(isTrialLocked(readTrial(), '9', false), true);
  assert.equal(isTrialLocked(readTrial(), '9', true), false);
});

test('search uses the displayed vocabulary including panoramic points', () => {
  const topics = seed('public-staging/atlas-demo');
  const kitchen = topics.find(t => t.slug === 'TJ-02-001');
  assert.equal(kitchen.word_count, 30);
  assert.ok(kitchen.words.some(([word]) => word === 'frying pan'));
  assert.throws(() => validate([...topics, kitchen]), /Duplicate/);
});

test('standalone upload, versioning, invalid coordinates and missing audio', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const file = path.join(root,'data.json');
  const point = { id:'pan', word:'pan', meaning_zh:'锅', example:'A pan.', example_zh:'一口锅。',
    top:40, left:50, audio_url:'pan.mp3', example_audio_url:'pan.mp3' };
  const data = {slug:'new',code:'A1',title:'试用',category:'厨房',
    slides:[{id:'one',image_url:'cover.jpg',hotspots:[point]}]};
  const save = () => fs.writeFileSync(file, JSON.stringify(data));
  for (const name of ['cover.jpg','pan.mp3']) fs.writeFileSync(path.join(root,name),'fixture');
  save();
  const item = pack(root,root);
  const url = read(path.join(root,item.data_url.split('/v1/')[1])).slides[0].hotspots[0].audio_url;
  assert.equal(url, item.data_url.replace('data.json','pan.mp3'));
  fs.writeFileSync(path.join(root,'pan.mp3'),'changed');
  assert.notEqual(pack(root).data_url, item.data_url);
  point.top = 101;
  save();
  assert.throws(() => pack(root), /coordinates/);
  point.top = 50;
  point.audio_url = 'missing.mp3';
  save();
  assert.throws(() => pack(root), /ENOENT/);
});
