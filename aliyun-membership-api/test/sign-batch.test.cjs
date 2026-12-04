const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app.cjs');
const { MemoryMembershipRepository } = require('../src/repository.cjs');
const { keyedHash } = require('../src/security.cjs');
const free = require('../config/free-experience-assets.json');
const origin = 'https://staging.learnyzenglish.com';
const config = { allowedOrigins: [origin], sessionSecret: 's'.repeat(48), codePepper: 'p'.repeat(48), signedUrlTtlSeconds: 600 };
const time = Date.parse('2026-12-03T00:00:00Z');
const memberKeys = ['content/HC-01-002/video.mp4', 'content/HC-01-002/audio.mp3', 'content/HC-01-002/guide.pdf'];
function setup(overrides = {}) {
  const code = 'YZ-TEST-ABCD-EFGH';
  const repository = new MemoryMembershipRepository({ [keyedHash(config.codePepper, code)]: { type: 'year', expiresAt: '2027-12-31T00:00:00Z' } });
  const signed = [];
  const app = createApp({ repository, config: { ...config, ...overrides }, now: () => time,
    objectSigner: { async sign(key, ttl) { signed.push({key, ttl}); if (key.includes('fail')) throw Error('internal detail'); return `https://signed.example/${key}`; } } });
  const request = (body, cookie = '', requestOrigin = origin) => app({ path: '/v1/content/sign-batch', method: 'POST', headers: { origin: requestOrigin, cookie }, body: JSON.stringify(body) });
  const login = async () => {
    const r = await app({ path: '/v1/membership/redeem', method: 'POST', headers: { origin }, body: JSON.stringify({code}) });
    assert.equal(r.statusCode, 200);
    return r.headers['Set-Cookie'].map(v => v.split(';')[0]).join('; ');
  };
  return {app, repository, signed, request, login};
}
test('free batch deduplicates keys, preserves no-store and expiry, without auth cookie', async () => {
  const {request, signed} = setup();
  const keys = free['SH-01-005'];
  const r = await request({sceneId: 'SH-01-005', objectKeys: [...keys, keys[0]]});
  assert.equal(r.statusCode, 200);
  assert.equal(signed.length, keys.length);
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.equal(r.headers['Set-Cookie'], undefined);
  assert.equal(JSON.parse(r.body).expiresAt, new Date(time + 600000).toISOString());
  assert.deepEqual(Object.keys(JSON.parse(r.body).assets), keys);
});
test('member batch checks account and device exactly once, renews once', async () => {
  const {request, repository, login} = setup(); const cookie = await login();
  let reads = 0, claims = 0;
  const get = repository.getCode.bind(repository), claim = repository.claimSession.bind(repository);
  repository.getCode = (...args) => { reads++; return get(...args); };
  repository.claimSession = (...args) => { claims++; return claim(...args); };
  const r = await request({sceneId: 'HC-01-002', objectKeys: memberKeys}, cookie);
  assert.equal(r.statusCode, 200); assert.equal(reads, 1); assert.equal(claims, 1);
  assert.equal(r.headers['Set-Cookie'].length, 1);
});
test('anonymous private or mixed free/private batch never signs any keys', async () => {
  const {request, signed} = setup();
  for (const body of [{sceneId:'HC-01-002', objectKeys:memberKeys}, {sceneId:'SH-01-005', objectKeys:[free['SH-01-005'][0], 'content/SH-01-005/secret.pdf']}]) {
    assert.equal((await request(body)).statusCode, 401);
  }
  assert.equal(signed.length, 0);
});
test('rejects malformed, oversized, cross-scene and traversal batches atomically', async () => {
  const {request, signed} = setup();
  const bad = [null, [], 'text', {}, {sceneId:12,objectKeys:memberKeys},
    ...[[], Array(9).fill(memberKeys[0]), [null], ['content/HC-01-003/video.mp4'], ['content/HC-01-002/../secret.pdf'], ['content/HC-01-002//video.mp4'], ['content/HC-01-002/video.exe'], ['content/HC-01-002/'+'x'.repeat(9000)+'.pdf']].map(objectKeys=>({sceneId:'HC-01-002',objectKeys}))];
  for (const body of bad) assert.equal((await request(body)).statusCode, 400);
  assert.equal(signed.length,0);
});
test('device limit and untrusted origin remain blocked', async () => {
  const {request, repository, login, signed} = setup(); const cookie = await login();
  repository.claimSession = async () => ({allowed:false});
  assert.equal((await request({sceneId:'HC-01-002', objectKeys:memberKeys},cookie)).statusCode,409);
  assert.equal((await request({sceneId:'SH-01-005', objectKeys:free['SH-01-005']},'', 'https://evil.example')).statusCode,403);
  assert.equal(signed.length,0);
});
test('optional signing failure is isolated; internal errors are not disclosed; TTL bounded', async () => {
  const {request, login, signed} = setup({signedUrlTtlSeconds:99999}); const cookie = await login();
  const failed = 'content/HC-01-002/fail-low.mp4';
  const r = await request({sceneId:'HC-01-002',objectKeys:[memberKeys[0],failed]},cookie);
  assert.equal(r.statusCode,200);
  const assets = JSON.parse(r.body).assets;
  assert.ok(assets[memberKeys[0]].url);
  assert.deepEqual(assets[failed],{error:'signing_failed'});
  assert.ok(signed.every(s=>s.ttl===900));
});
