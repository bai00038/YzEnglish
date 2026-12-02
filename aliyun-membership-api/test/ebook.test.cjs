const test = require('node:test');
const assert = require('node:assert/strict');
const { createRuntime } = require('../src/runtime.cjs');
const { createApp } = require('../src/app.cjs');
const { loadConfig } = require('../src/config.cjs');
const { membershipMail } = require('../src/payment-mail.cjs');

const env = {
  ALLOWED_ORIGINS: 'https://staging.learnyzenglish.com',
  SESSION_SECRET: 's'.repeat(48), CODE_PEPPER: 'p'.repeat(48),
  OSS_REGION: 'oss-ap-southeast-1', OSS_BUCKET: 'fixture-content', MEMBERSHIP_OSS_BUCKET: 'fixture-membership',
  ALIBABA_CLOUD_ACCESS_KEY_ID: 'fixture-id', ALIBABA_CLOUD_ACCESS_KEY_SECRET: 'fixture-secret',
};
const request = (path = '/ebook/book1', method = 'GET') => ({ path, method, headers: {} });

test('ebook redirects anonymously to a fresh member-bucket PDF signature, not content bucket or query-selected object', async () => {
  const { app } = createRuntime(env);
  const result = await app(request('/ebook/book1?objectKey=_private/payments-production/pool.json&url=https://evil.example'));
  assert.equal(result.statusCode, 302);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  const url = new URL(result.headers.Location);
  assert.equal(url.hostname, 'fixture-membership.oss-ap-southeast-1.aliyuncs.com');
  assert.equal(url.pathname, '/ebook/book1.pdf');
  assert.equal(url.searchParams.get('x-oss-expires'), '86400');
  assert.ok(url.searchParams.get('x-oss-signature'));
  assert.ok(url.searchParams.get('x-oss-date'));
  assert.equal(url.searchParams.get('response-content-disposition'), 'attachment; filename="Yz-English-book1.pdf"');
  assert.equal((await app(request('/ebook/book2'))).statusCode, 404);
  assert.equal((await app(request('/ebook/book1', 'POST'))).statusCode, 404);
});

test('ebook signer failures return a safe retriable response without leaking secrets', async () => {
  const app = createApp({ config: {}, ebookSigner: { async sign() { throw new Error('private credential'); } } });
  const result = await app(request());
  assert.equal(result.statusCode, 503);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.equal(result.body, JSON.stringify({ error: 'ebook_unavailable' }));
});

test('ebook TTL is configurable and bounded', async () => {
  const { app } = createRuntime({ ...env, EBOOK_SIGNED_URL_TTL_SECONDS: '604800' });
  assert.equal(new URL((await app(request())).headers.Location).searchParams.get('x-oss-expires'), '604800');
  for (const ttl of ['0', '-1', 'NaN', '604801', '1.5']) {
    assert.throws(() => loadConfig({ ...env, EBOOK_SIGNED_URL_TTL_SECONDS: ttl }), /EBOOK_SIGNED_URL_TTL_SECONDS/);
  }
});

test('both mail formats use only the environment-specific first-party ebook link', () => {
  for (const [site, api] of [['https://staging.learnyzenglish.com', 'https://api-staging.learnyzenglish.com'], ['https://learnyzenglish.com', 'https://api.learnyzenglish.com']]) {
    for (const renewed of [false, true]) {
      const mail = membershipMail({ code: 'YZ-TEST-ABCD-EFGH', expiresAt: '2027-12-02T00:00:00Z', renewed }, site);
      assert.ok(mail.html.includes(`href="${api}/ebook/book1"`));
      assert.ok(mail.text.includes(`${api}/ebook/book1`));
      assert.ok(!/aliyuncs|Signature=|x-oss-signature/.test(mail.html + mail.text));
    }
  }
});
