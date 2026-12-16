const { test } = require('node:test');
const assert = require('node:assert/strict');
const { OssIssuanceStore } = require('../oss-store.cjs');
test('Stripe issuance read adapter normalizes schema without calling writers', async () => {
  const store = Object.create(OssIssuanceStore.prototype);
  store.manualPrefix = 'private/issuance-manual'; store.objects = async () => [{ name: 'manual-row' }];
  store.membership = { readJson: async () => ({ id: 'm1', source: 'manual' }) };
  store.payments = { readIssuance: async () => ({ events: [
    { kind: 'issued', sessionId: 'cs_1', email: 'a@example.com', code: 'YZ-Y-AAAA-2222', planId: 'year', expiresAt: '2027-12-04T00:00:00Z', paidAt: '2026-12-04T00:00:00Z' },
    { kind: 'other' },
  ] }), getMailStatus: async () => ({ status: 'sent' }), getMail: async () => ({ status: 'pending_configuration' }) };
  const rows = await store.list(); assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], { id: 'cs_1', email: 'a@example.com', code: 'YZ-Y-AAAA-2222', plan: 'year', expiresAt: '2027-12-04T00:00:00Z', source: 'stripe', orderId: 'cs_1', note: '', mailStatus: 'sent', createdAt: '2026-12-04T00:00:00Z' });
});
test('OSS listing follows all continuation pages', async () => {
  const store = Object.create(OssIssuanceStore.prototype); const calls = [];
  store.client = { async listV2(input) { calls.push(input); return input['continuation-token'] ? { objects: [{ name: 'second' }], isTruncated: false } : { objects: [{ name: 'first' }], isTruncated: true, nextContinuationToken: 'next' }; } };
  assert.equal((await store.objects('prefix/')).length, 2); assert.equal(calls[1]['continuation-token'], 'next');
});
