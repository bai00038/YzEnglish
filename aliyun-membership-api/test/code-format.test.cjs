const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const path = require('node:path');
const { CODE_ALPHABET, randomCodeBody } = require('../src/code-format.cjs');
const { createCodePool } = require('../src/payment-issuance.cjs');
const { membershipMail } = require('../src/payment-mail.cjs');
const bodyPattern = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;

test('31-character code alphabet and grouped format are shared by both pool environments', () => {
  assert.equal(CODE_ALPHABET.length, 31);assert.equal(new Set(CODE_ALPHABET).size, 31);assert.doesNotMatch(CODE_ALPHABET, /[ILO01]/);
  for (let i = 0; i < 200; i++) assert.match(randomCodeBody(), bodyPattern);
  for (const [environment, prefix, size] of [['staging', 'YZ-TEST-', 100], ['production', 'YZ-Y-', 10000]]) {
    const codes = createCodePool(environment);assert.equal(codes.length, size);assert.equal(new Set(codes).size, size);
    for (const code of codes) { assert.ok(code.startsWith(prefix));assert.match(code.slice(prefix.length), bodyPattern); }
  }
});

test('manual CLI preserves prefix, custom code, membership type and expiry without contacting OSS', async () => {
  const script = path.resolve(__dirname, '../scripts/create-code.cjs'), nativeRequire = createRequire(script);
  for (const args of [[], ['--code', 'yz-special-custom'], ['--type', 'founder']]) {
    const outputs = [], records = [];
    const context = { require: name => name === '../src/repository.cjs' ? {
      createOssClient: () => ({}), OssMembershipRepository: class {
        async getCode() { return null; }
        async putCode(hash, record) { records.push({ hash, record }); }
      },
    } : nativeRequire(name), process: { argv: ['node', script, '--expires', '2027-12-01T00:00:00Z', ...args],
      env: { CODE_PEPPER: 'fixture-pepper-only-at-least-32-characters', MEMBERSHIP_OSS_BUCKET: 'fixture-bucket' } },
    console: { log: value => outputs.push(value), error: message => { throw new Error(message); } } };
    const source = fs.readFileSync(script, 'utf8').replace('main().catch(error => {', 'globalThis.finished = main().catch(error => {');
    vm.runInNewContext(source, context);await context.finished;
    const code = outputs.at(-1);
    if (args.includes('--code')) assert.equal(code, 'YZ-SPECIAL-CUSTOM');
    else { assert.ok(code.startsWith('YZ-'));assert.match(code.slice(3), bodyPattern); }
    assert.equal(records.length, 1);assert.equal(records[0].record.maxDevices, 3);
    assert.equal(records[0].record.type, args.includes('founder') ? 'founder' : 'month');
    assert.equal(records[0].record.expiresAt, args.includes('founder') ? null : '2027-12-01T00:00:00Z');
  }
});

test('purchase and renewal mail use exact new copy in HTML and text while retaining subject and code button', () => {
  for (const renewed of [false, true]) {
    const mail = membershipMail({ sessionId: 'fixture', email: 'fixture@example.com', code: 'YZ-Y-7DN4-X8K2', expiresAt: '2027-12-01T00:00:00Z', planName: '年卡', renewed }, 'https://staging.learnyzenglish.com');
    assert.equal(mail.subject, '你的专属会员码');
    for (const content of [mail.html, mail.text]) {
      for (const copy of [renewed ? '续费成功' : '会员已开通',
        renewed ? '你的原会员码保持不变，有效期已顺延。' : '谢谢你的信任。以下是你的专属会员码，输入后即可解锁全部场景，开始练习吧。',
        '每个专属会员码最多同时在 3 台设备上使用，请不要转发给他人。', '如果遇到问题，在网站「联系我们」里找到我们，我们会尽快帮你处理。', '你的电子书已备好', '《海外生活锦囊》第一册（全 50 集，PDF）',
        '去输入会员码', 'YZ-Y-7DN4-X8K2']) assert.ok(content.includes(copy), copy);
    }
    assert.ok(mail.html.includes('/my-learning#membership-code=YZ-Y-7DN4-X8K2'));
  }
});
