const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createIssuanceService, expiry, columns } = require('../issuance-service.cjs');
const { load } = require('../backend.cjs');
const { keyedHash } = load('src/security.cjs');
const { membershipMail } = load('src/payment-mail.cjs');
const pepper = 'test-pepper-'.repeat(4);
const clock = () => new Date('2026-12-04T17:00:00Z');
function fixture(options = {}) {
  const rows = new Map(), codes = new Map();
  const store = {
    async list() { return [...rows.values()].map(r => structuredClone(r)); },
    async getManual(id) { return structuredClone(rows.get(id) || null); },
    async createManual(r) { if (rows.has(r.id)) return false; rows.set(r.id, structuredClone(r)); return true; },
    async saveManual(r) { rows.set(r.id, structuredClone(r)); },
    async codeExists(hash) { return codes.has(hash); },
    async createCode(hash, r) { assert.ok([...rows.values()].some(e => keyedHash(pepper, e.code) === hash), 'archive precedes code'); codes.set(hash, structuredClone(r)); },
    async codeState(hash, row) { const r = codes.get(hash); return { available: Boolean(r), disabled: Boolean(r?.disabled || row.revokedAt), expiresAt: r?.expiresAt, devicesUsed: 2, deviceLimit: 3 }; },
    async disableCode(hash) { codes.get(hash).disabled = true; },
  };
  return { rows, codes, store, service: createIssuanceService({ store, pepper, now: clock, ...options }) };
}
const request = () => ({ email: 'Owner@example.com', plan: 'year', basis: '2026-12-04', note: '验收测试' });
test('issue: schema, canonical email, code library, missing mail config', async () => {
  const f = fixture(); const r = await f.service.issue(request());
  for (const key of columns) assert.ok(Object.hasOwn(r, key), key);
  assert.match(r.code, /^YZ-Y-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.equal(r.email, 'owner@example.com'); assert.equal(r.source, 'manual');
  assert.equal(r.mailStatus, 'pending_configuration'); assert.equal(r.expiresAt, '2027-12-04T00:00:00.000Z');
  const code = [...f.codes.values()][0]; assert.equal(code.type, 'year'); assert.equal(code.maxDevices, 3);
});
test('lookup: email and code return all codes and devices', async () => {
  const f = fixture(); const r = await f.service.issue(request());
  for (const query of [{ email: 'OWNER@example.com' }, { code: r.code.toLowerCase() }]) {
    const found = await f.service.lookup(query); assert.equal(found.length, 1); assert.equal(found[0].devicesUsed, 2); assert.equal(found[0].active, true);
  }
});
test('duplicate issuance requires current server confirmation; cancellation adds nothing', async () => {
  const f = fixture(); await f.service.issue(request());
  let token;
  await assert.rejects(f.service.issue(request()), e => { assert.equal(e.status, 409); token = e.details.confirmExisting; return true; });
  assert.equal(f.rows.size, 1);
  const second = await f.service.issue({ ...request(), confirmExisting: token }); assert.ok(second.code); assert.equal(f.rows.size, 2);
  await assert.rejects(f.service.issue({ ...request(), confirmExisting: token }), e => e.status === 409);
});
test('same-email concurrent unconfirmed issues cannot silently duplicate', async () => {
  const f = fixture(); const results = await Promise.allSettled([f.service.issue(request()), f.service.issue(request())]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(f.rows.size, 1);
});
test('request ID retries replay original code without another mail or archive', async () => {
  let sent = 0; const f = fixture({ mailConfig: {}, sendMail: async () => { sent++; } });
  const input = { ...request(), requestId: 'a-request-id-00000001' };
  const first = await f.service.issue(input), second = await f.service.issue(input);
  assert.equal(first.code, second.code); assert.equal(second.replayed, true); assert.equal(sent, 1); assert.equal(f.rows.size, 1);
});
test('mail uses automatic template, ebook section, required manual subject', async () => {
  let sent; const f = fixture({ mailConfig: {}, sendMail: async mail => { sent = mail; } });
  const row = await f.service.issue(request()); assert.equal(row.mailStatus, 'sent'); assert.equal(sent.subject, '你的会员码');
  const automatic = membershipMail({ ...row, sessionId: row.id, planName: '年卡' }, 'https://learnyzenglish.com');
  assert.equal(sent.html, automatic.html); assert.equal(sent.text, automatic.text); assert.match(sent.text, /下载电子书/);
});
test('mail transport failure leaves valid code and failed ledger status', async () => {
  const f = fixture({ mailConfig: {}, sendMail: async () => { throw Error('transport failure'); } });
  const row = await f.service.issue(request()); assert.equal(row.mailStatus, 'failed'); assert.equal(f.codes.size, 1); assert.equal((await f.store.getManual(row.id)).mailStatus, 'failed');
});
test('archive failure prevents any code creation', async () => {
  const f = fixture(); f.store.createManual = async () => { throw Error('storage down'); };
  await assert.rejects(f.service.issue(request())); assert.equal(f.codes.size, 0);
});
test('code write failure is archived and not silently retried', async () => {
  const f = fixture(); f.store.createCode = async () => { throw Error('storage down'); };
  const input = { ...request(), requestId: 'a-request-id-00000002' };
  await assert.rejects(f.service.issue(input), e => e.details.record.issuanceStatus === 'code_write_failed');
  const replay = await f.service.issue(input); assert.equal(replay.issuanceStatus, 'code_write_failed'); assert.equal(f.codes.size, 0);
});
test('revoke: durable marker and code disabled; no more active duplicate warning', async () => {
  const f = fixture(); const r = await f.service.issue(request());
  await f.service.revoke({ code: r.code }); const records = await f.service.lookup({ email: r.email });
  assert.equal(records[0].disabled, true); assert.equal(records[0].active, false); assert.ok(records[0].revokedAt);
  await f.service.issue(request()); assert.equal(f.rows.size, 2);
});
test('unified list and CSV contain both sources and protect spreadsheet formula cells', async () => {
  const f = fixture(); await f.service.issue({ ...request(), note: '=HYPERLINK("x")' });
  f.rows.set('cs_example', { id: 'cs_example', email: 'paid@example.com', code: 'YZ-Y-PAID-2222', plan: 'two_year', expiresAt: '2028-12-04T00:00:00Z', source: 'stripe', orderId: 'cs_example', note: '', mailStatus: 'sent', createdAt: clock().toISOString() });
  assert.equal((await f.service.list()).length, 2); assert.equal((await f.service.list({ query: 'cs_example' }))[0].source, 'stripe');
  const csv = await f.service.export(); assert.ok(csv.startsWith('\uFEFF')); assert.match(csv, /manual/); assert.match(csv, /stripe/); assert.match(csv, /'=HYPERLINK/);
  await assert.rejects(f.service.revoke({ code: 'YZ-Y-PAID-2222' }), e => e.status === 409);
});
test('expiry: two years, leap-day clamp, purchase basis, custom date and validation', () => {
  assert.equal(expiry({ plan: 'two_year', basis: '2026-12-04' }, clock()), '2028-12-04T00:00:00.000Z');
  assert.equal(expiry({ plan: 'year', basis: '2028-02-29' }, clock()), '2029-02-28T00:00:00.000Z');
  assert.equal(expiry({ plan: 'year', expiresAt: '2027-01-01' }, clock()), '2027-01-01T23:59:59.999Z');
  assert.throws(() => expiry({ plan: 'invalid' }, clock()));
  assert.throws(() => expiry({ plan: 'year', expiresAt: '2020-01-01' }, clock()));
});
test('pending mail can be retried after configuration without generating another code', async () => {
  const f = fixture(); const row = await f.service.issue(request()); let sent = 0;
  const configured = createIssuanceService({ store: f.store, pepper, now: clock, mailConfig: {}, sendMail: async () => { sent++; } });
  const retried = await configured.retryMail({ id: row.id }); assert.equal(retried.code, row.code); assert.equal(retried.mailStatus, 'sent');
  await configured.retryMail({ id: row.id }); assert.equal(sent, 1); assert.equal(f.codes.size, 1); assert.equal(f.rows.size, 1);
});
test('ambiguous sending state cannot be resent blindly', async () => {
  const f = fixture(); const row = await f.service.issue(request()); row.mailStatus = 'sending'; await f.store.saveManual(row);
  await assert.rejects(f.service.retryMail({ id: row.id }), e => e.status === 409);
});
