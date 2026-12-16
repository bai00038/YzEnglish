const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createServer } = require('../server.cjs');
test('HTTP contract, loopback host/origin checks, auth hook and static secret boundary', async () => {
  const calls = [];
  const service = Object.fromEntries(['issue', 'lookup', 'list', 'revoke'].map(name => [name, async input => { calls.push([name, input]); return { ok: true }; }]));
  service.export = async () => '\uFEFF"email"\r\n"a@example.com"'; service.expiry = () => '2027-12-04T00:00:00Z';
  const server = createServer({ service, adminToken: 'test-admin-token', mailConfigured: false });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(base + '/api/list')).status, 401);
    const headers = { 'X-Admin-Token': 'test-admin-token' };
    assert.equal((await fetch(base + '/api/list', { headers })).status, 200);
    assert.equal((await fetch(base + '/api/list', { headers: { ...headers, Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await fetch(base + '/api/list', { headers: { ...headers, 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal((await fetch(base, { headers: { Origin: 'https://external.example', 'Sec-Fetch-Site': 'cross-site' } })).status, 200);
    const badHostStatus = await new Promise((resolve, reject) => {
      const req = http.get(base + '/api/list', { headers: { ...headers, Host: 'evil.example' } }, res => { res.resume(); resolve(res.statusCode); });
      req.on('error', reject);
    });
    assert.equal(badHostStatus, 403);
    assert.equal((await fetch(base + '/api/issue', { method: 'POST', headers, body: '{}' })).status, 415);
    const response = await fetch(base + '/api/issue', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a@example.com', basis: '2026-12-04' }) });
    assert.equal(response.status, 200); assert.equal(calls.at(-1)[1].basis, '2026-12-04');
    await fetch(base + '/api/lookup?email=a%40example.com', { headers }); assert.equal(calls.at(-1)[0], 'lookup');
    await fetch(base + '/api/revoke', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{"code":"YZ-Y-AAAA-2222"}' }); assert.equal(calls.at(-1)[0], 'revoke');
    const csv = await fetch(base + '/api/export', { headers }); assert.equal(csv.headers.get('content-type'), 'text/csv; charset=utf-8'); assert.match(await csv.text(), /a@example.com/);
    const page = await fetch(base); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    const html = await page.text(); assert.match(html, /总账/); assert.doesNotMatch(html, /CODE_PEPPER|ACCESS_KEY_SECRET/);
    assert.equal((await fetch(base + '/.env.local')).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
test('without ADMIN_TOKEN local API runs without login', async () => {
  const server = createServer({ service: { list: async () => [] } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/list`)).status, 200); }
  finally { await new Promise(resolve => server.close(resolve)); }
});
