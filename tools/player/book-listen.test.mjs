import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from 'esbuild';
function load(file) {
  const code = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  const m = { exports: {} }; new Function('module', 'exports', code)(m, m.exports); return m.exports;
}
const { BookListenPlayer, bookListenMetadata } = load('src/data/book-listen-player.ts');
const { bookListenIndex, resolveBookListenTracks, filterBookListenTracks, bookAudioPath, bookListenEpisode } = load('src/data/bookListenIndex.ts');
const tracks = resolveBookListenTracks(bookListenIndex.map(entry => ({ externalId: entry.sceneId, titleZh: `标题 ${entry.bookNo}`, titleEn: `Title ${entry.bookNo}`, duration: '1:00' })));
class Audio extends EventTarget {
  attrs = new Map(); paused = true; duration = 60; currentTime = 0; playbackRate = 1; plays = 0; ended = false;
  get src() { return this.attrs.get('src') ?? ''; }
  set src(value) { this.attrs.set('src', value); }
  getAttribute(key) { return this.attrs.get(key) ?? null; }
  removeAttribute(key) { this.attrs.delete(key); }
  load() { this.currentTime = 0; this.ended = false; }
  async play() { this.paused = false; this.ended = false; this.plays++; this.dispatchEvent(new Event('play')); }
  pause() { if (this.paused) return; this.paused = true; this.dispatchEvent(new Event('pause')); }
  finish() { this.pause(); this.ended = true; this.currentTime = this.duration; this.dispatchEvent(new Event('ended')); }
}
const flush = () => new Promise(resolve => setImmediate(resolve));
test('lock-screen metadata carries the current title and the same circular logo as an absolute artwork URL', () => {
  const metadata = bookListenMetadata('咨询租房', 'https://staging.learnyzenglish.com/listen?ep=2');
  assert.equal(metadata.title, '咨询租房'); assert.equal(metadata.artist, 'YZ English');
  assert.equal(metadata.album, '《海外生活锦囊》第一册同步音频');
  assert.deepEqual(metadata.artwork, [{ src: 'https://staging.learnyzenglish.com/yz-english-logo.png', type: 'image/png' }]);
});
test('metadata is restored on play, loadedmetadata, visibility changes and pageshow, and stays current after next track', async t => {
  const visibility = new EventTarget(), page = new EventTarget();
  const f = setup(t, { visibility, page, metadata: title => bookListenMetadata(title, 'https://staging.learnyzenglish.com') });
  await f.player.select(1);
  for (const event of ['loadedmetadata', 'playing']) {
    f.session.metadata = null; f.audio.dispatchEvent(new Event(event));
    assert.equal(f.session.metadata.title, '标题 2'); assert.equal(f.session.playbackState, 'playing');
  }
  for (const [target, event] of [[visibility, 'visibilitychange'], [page, 'pageshow']]) {
    f.session.metadata = null; target.dispatchEvent(new Event(event));
    assert.equal(f.session.metadata.title, '标题 2'); assert.ok(f.session.metadata.artwork[0].src.endsWith('/yz-english-logo.png'));
  }
  f.player.pause(); f.session.metadata = null; await f.player.toggle(); assert.equal(f.session.metadata.title, '标题 2');
  f.handlers.nexttrack(); await flush(); f.session.metadata = null; visibility.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.session.metadata.title, '标题 3');
  f.player.destroy(); visibility.dispatchEvent(new Event('visibilitychange')); page.dispatchEvent(new Event('pageshow'));
  assert.equal(f.session.metadata, null);
});
test('QR links accept only first-volume book numbers', () => {
  for (const bookNo of [1, 10, 38, 50]) assert.equal(bookListenEpisode(`?ep=${bookNo}`), bookNo);
  for (const search of ['', '?ep=', '?ep=0', '?ep=51', '?ep=-1', '?ep=2.5', '?ep=NCP-001', '?ep=1e1', '?ep=10abc']) assert.equal(bookListenEpisode(search), null);
});
function setup(t, overrides = {}) {
  const audio = new Audio(), handlers = {}, signed = []; let allowed = true, locked = 0;
  const session = { setActionHandler: (key, value) => { handlers[key] = value; }, setPositionState: value => { session.position = value; } };
  const options = { tracks, allowed: () => allowed, locked: () => locked++, change: () => {}, session,
    metadata: title => ({ title, artist: 'YZ English' }),
    sign: async track => { signed.push(track.bookNo); return `https://audio.test${bookAudioPath(track.sceneId)}`; }, ...overrides };
  const player = new BookListenPlayer(audio, options); t.after(() => player.destroy());
  return { player, audio, handlers, signed, session, revoke: () => { allowed = false; }, grant: () => { allowed = true; }, get locked() { return locked; } };
}
test('book contains exactly the supplied 50 entries and part boundaries', () => {
  const expected = [
    'NCP-001 HO-01-001 HO-01-003 HO-01-004 HO-03-005 HO-02-001 CA-01-001 TR-02-003 HO-03-003 HO-03-006',
    'SH-01-005 FD-01-001 FD-01-002 FD-01-003 DL-01-007 FD-01-005 FD-01-011 DL-01-010 DL-01-001 DL-02-009',
    'SH-01-007 SH-01-009 SH-01-010 SH-01-011 SH-01-012 SH-02-001 SH-02-002 SH-02-004 SH-03-003 SH-01-006',
    'PE-02-003 SF-01-001 SF-02-002 SF-02-003 SF-03-001 SF-03-003 SF-04-003 SF-04-002',
    'HC-02-001 HC-01-002 HC-04-002 HC-03-004 HC-03-006 HC-06-003 HC-06-001 HC-01-004 HC-05-003',
    'ST-01-002 ST-01-004 ST-06-004',
  ].flatMap((part, index) => part.split(' ').map(sceneId => ({ sceneId, part: ['落地安家', '吃喝日常', '购物退换', '育儿家校', '看病就医', '社交闲聊'][index] })));
  assert.deepEqual(bookListenIndex, expected.map((entry, index) => ({ bookNo: index + 1, ...entry })));
  assert.equal(new Set(bookListenIndex.map(entry => entry.sceneId)).size, 50);
});
test('manifest supplies titles/durations; unrelated entries never enter the book', () => {
  const manifest = tracks.map(track => ({ externalId: track.sceneId, titleZh: track.title, titleEn: track.titleEn, duration: track.duration }));
  manifest[0].titleZh = '新标题'; manifest[0].duration = '2:34';
  const result = resolveBookListenTracks([...manifest, { externalId: 'EXTRA', titleZh: '其他集', duration: '3:00' }]);
  assert.equal(result.length, 50); assert.equal(result[0].title, '新标题'); assert.equal(result[0].duration, '2:34');
  assert.throws(() => resolveBookListenTracks(manifest.slice(1)), /目录暂不完整/);
});
test('number search uses substring; title search is case insensitive and never matches scene IDs', () => {
  assert.deepEqual(filterBookListenTracks(tracks, '1').map(track => track.bookNo), [1,10,11,12,13,14,15,16,17,18,19,21,31,41]);
  assert.deepEqual(filterBookListenTracks(tracks, '  TITLE 50 ').map(track => track.bookNo), [50]);
  assert.equal(filterBookListenTracks(tracks, 'NCP-001').length, 0);
});
test('QR cues select/highlight without autoplay or membership prompts; explicit play uses the selected episode', async t => {
  const f = setup(t);
  f.player.cue(37); assert.equal(f.player.state.index, 37); assert.equal(f.player.state.loading, false);
  assert.equal(f.audio.plays, 0); assert.equal(f.audio.src, ''); assert.deepEqual(f.signed, []); assert.equal(f.locked, 0);
  await f.player.toggle(); assert.equal(f.audio.plays, 1); assert.equal(f.player.state.index, 37); assert.equal(f.signed[0], 38);
  f.revoke(); f.player.cue(49); assert.equal(f.player.state.index, 49); assert.equal(f.locked, 0); assert.equal(f.audio.src, '');
  await f.player.toggle(); assert.equal(f.locked, 1); assert.equal(f.audio.plays, 1);
});
test('QR cue cancels earlier signing without allowing late autoplay', async t => {
  let resolve;
  const f = setup(t, { sign: () => new Promise(done => { resolve = done; }) });
  const pending = f.player.select(0); f.player.cue(49); resolve('https://audio.test/old.mp3'); await pending;
  assert.equal(f.audio.plays, 0); assert.equal(f.player.state.index, 49); assert.equal(f.audio.src, '');
});
test('book #1 plays anonymously and remains free through membership refresh, looping and lock-screen play', async t => {
  const f = setup(t); f.revoke(); await f.player.toggle();
  assert.equal(f.audio.plays, 1); assert.equal(f.locked, 0); assert.deepEqual(f.signed, [1]);
  f.player.refreshAccess(); assert.equal(f.audio.paused, false);
  f.player.loop = true; f.audio.finish(); assert.equal(f.audio.plays, 2);
  f.handlers.pause(); f.handlers.play(); await flush(); assert.equal(f.audio.plays, 3);
});
test('every other book number is gated, even if its scene is free elsewhere on the site', async t => {
  const f = setup(t); f.revoke();
  for (let index = 1; index < 50; index++) await f.player.select(index);
  assert.equal(f.locked, 49); assert.equal(f.audio.plays, 0); assert.deepEqual(f.signed, []); assert.equal(f.audio.src, '');
});
test('anonymous #1 stops at the paywall without pre-signing or auto-opening an unlock dialog; unlocking enables continuation', async t => {
  const f = setup(t); f.revoke(); await f.player.select(0); await flush(); f.audio.finish();
  assert.equal(f.player.state.index, 0); assert.equal(f.audio.paused, true); assert.equal(f.locked, 0); assert.deepEqual(f.signed, [1]);
  f.grant(); await f.player.toggle(); await flush(); f.audio.finish();
  assert.equal(f.player.state.index, 1); assert.equal(f.audio.paused, false);
});
test('revoking membership stops paid audio while retaining the book #1 exception', async t => {
  const f = setup(t); await f.player.select(1); f.revoke(); f.player.refreshAccess();
  assert.equal(f.audio.paused, true); assert.equal(f.audio.src, '');
  await f.player.select(0); assert.equal(f.audio.paused, false);
});
test('cross-part continuation uses full book sequence even after filtering; #50 stops', async t => {
  const f = setup(t); filterBookListenTracks(tracks, '10');
  await f.player.select(9); await flush(); f.audio.finish();
  assert.equal(f.player.state.index, 10); assert.equal(f.audio.paused, false); // cached next URL plays within ended
  await f.player.select(49); f.audio.finish(); await flush();
  assert.equal(f.player.state.index, 49); assert.equal(f.audio.paused, true);
});
test('loop overrides next including #50, preserves speed, then disabled loop resumes sequence', async t => {
  const f = setup(t); await f.player.select(9); f.player.loop = true; f.player.setRate(1.2);
  f.audio.finish(); assert.equal(f.player.state.index, 9); assert.equal(f.audio.currentTime, 0); assert.equal(f.audio.paused, false);
  assert.equal(f.audio.playbackRate, 1.2); f.player.loop = false; await flush(); f.audio.finish();
  assert.equal(f.player.state.index, 10); assert.equal(f.audio.playbackRate, 1.2);
  await f.player.select(49); f.player.loop = true; f.audio.finish(); assert.equal(f.audio.paused, false); assert.equal(f.player.state.index, 49);
});
test('dragging seeks, rates apply on the same audio element, Media Session changes tracks and metadata', async t => {
  const f = setup(t); await f.player.select(0); f.audio.dispatchEvent(new Event('loadedmetadata'));
  f.player.seek(23); assert.equal(f.audio.currentTime, 23);
  for (const rate of [0.8,1,1.2]) { f.player.setRate(rate); assert.equal(f.audio.playbackRate, rate); }
  f.handlers.nexttrack(); await flush(); assert.equal(f.player.state.index, 1);
  assert.deepEqual(f.session.metadata, { title: '标题 2', artist: 'YZ English' });
  f.handlers.previoustrack(); await flush(); assert.equal(f.player.state.index, 0);
  f.handlers.pause(); assert.equal(f.audio.paused, true); f.handlers.play(); await flush(); assert.equal(f.audio.paused, false);
});
test('last selection wins, and pause during signing cancels pending autoplay', async t => {
  const resolves = [];
  const f = setup(t, { sign: () => new Promise(resolve => resolves.push(resolve)) });
  const first = f.player.select(0), second = f.player.select(3);
  resolves[1]('https://audio.test/new.mp3'); await second;
  resolves[0]('https://audio.test/old.mp3'); await first;
  assert.equal(f.audio.src, 'https://audio.test/new.mp3'); assert.equal(f.audio.plays, 1);
  const third = f.player.select(6); f.player.pause(); resolves.at(-1)('https://audio.test/cancelled.mp3'); await third;
  assert.equal(f.audio.plays, 1); assert.equal(f.audio.paused, true);
});
test('revoking access during signing, or disposing the page, prevents late playback', async t => {
  let resolve;
  const f = setup(t, { sign: () => new Promise(done => { resolve = done; }) });
  const request = f.player.select(1); f.revoke(); resolve('https://audio.test/a.mp3'); await request;
  assert.equal(f.audio.plays, 0); assert.equal(f.locked, 1);
  const g = setup(t, { sign: () => new Promise(done => { resolve = done; }) });
  const pending = g.player.select(0); g.player.destroy(); resolve('https://audio.test/a.mp3'); await pending;
  assert.equal(g.audio.plays, 0); assert.equal(g.audio.src, ''); assert.equal(g.handlers.nexttrack, null);
});
test('server rejects stale membership display state without playback', async t => {
  const f = setup(t, { sign: async () => { throw Object.assign(new Error('membership_required'), { code: 'membership_required' }); } });
  await f.player.select(0); assert.equal(f.audio.plays, 0); assert.equal(f.locked, 1); assert.equal(f.audio.src, '');
});
test('network/signature and media failures remain retryable', async t => {
  let fail = true;
  const f = setup(t, { sign: async () => { if (fail) throw new Error('network'); return 'https://audio.test/ok.mp3'; } });
  await f.player.select(0); assert.match(f.player.state.error, /重试/); assert.equal(f.audio.plays, 0);
  fail = false; await f.player.toggle(); assert.equal(f.audio.plays, 1);
  f.audio.pause(); f.audio.dispatchEvent(new Event('error')); assert.match(f.player.state.error, /重试/);
  await f.player.toggle(); assert.equal(f.audio.plays, 2);
});
test('expired pre-signed URLs are renewed rather than reused for next episode', async t => {
  let signs = 0;
  const f = setup(t, { sign: async () => `https://audio.test/a.mp3?Expires=1&attempt=${++signs}` });
  await f.player.select(0); await flush(); const before = signs;
  f.audio.finish(); await flush(); assert.ok(signs > before); assert.equal(f.player.state.index, 1);
});
