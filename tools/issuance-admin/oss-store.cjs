const { load } = require('./backend.cjs');
const { OssMembershipRepository, createOssClient } = load('src/repository.cjs');
const { OssPaymentRepository } = load('src/payments-repository.cjs');
const { keyedHash } = load('src/security.cjs');
const { deviceLimit } = load('config/membership.json');

class OssIssuanceStore {
  constructor(env) {
    for (const key of ['CODE_PEPPER', 'MEMBERSHIP_OSS_BUCKET', 'OSS_REGION', 'ALIBABA_CLOUD_ACCESS_KEY_ID', 'ALIBABA_CLOUD_ACCESS_KEY_SECRET']) {
      if (!env[key]) throw new Error(`缺少本机配置 ${key}`);
    }
    if (env.CODE_PEPPER.length < 32) throw new Error('CODE_PEPPER 长度不足');
    this.pepper = env.CODE_PEPPER;
    this.client = createOssClient(env, env.MEMBERSHIP_OSS_BUCKET);
    this.membership = new OssMembershipRepository(this.client, env.MEMBERSHIP_DATA_PREFIX);
    this.manualPrefix = `${this.membership.prefix}/issuance-manual`;
    // Read production payments only. Never invoke the Stripe writer or pool allocator.
    this.payments = new OssPaymentRepository(this.client, undefined, 'production');
  }
  key(id) { return `${this.manualPrefix}/${id}.json`; }
  async getManual(id) { return this.membership.readJson(this.key(id)); }
  async saveManual(row) {
    await this.client.put(this.key(row.id), Buffer.from(JSON.stringify(row)), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  async createManual(row) {
    try {
      await this.client.put(this.key(row.id), Buffer.from(JSON.stringify(row)), { headers: {
        'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'x-oss-forbid-overwrite': 'true',
      } }); return true;
    } catch (e) { if (e.status === 409 && e.code === 'FileAlreadyExists') return false; throw e; }
  }
  async objects(prefix) {
    const result = [];
    let token;
    do {
      const page = await this.client.listV2({ prefix, 'max-keys': 1000, ...(token ? { 'continuation-token': token } : {}) });
      result.push(...(page.objects || []));
      token = page.isTruncated ? page.nextContinuationToken : undefined;
      if (page.isTruncated && !token) throw new Error('OSS 分页响应不完整');
    } while (token);
    return result;
  }
  async list() {
    const [objects, issuance] = await Promise.all([this.objects(`${this.manualPrefix}/`), this.payments.readIssuance()]);
    const manual = [];
    // Bound concurrency on large ledgers.
    for (let i = 0; i < objects.length; i += 20) manual.push(...await Promise.all(objects.slice(i, i + 20).map(o => this.membership.readJson(o.name))));
    const stripe = [];
    for (let i = 0; i < issuance.events.length; i += 20) {
      const mapped = await Promise.all(issuance.events.slice(i, i + 20).filter(r => r.kind === 'issued').map(async r => {
        const [status, outbox] = await Promise.all([this.payments.getMailStatus(r.sessionId), this.payments.getMail(r.sessionId)]);
        return { id: r.sessionId, email: r.email, code: r.code, plan: r.planId, expiresAt: r.expiresAt, source: 'stripe',
          orderId: r.sessionId, note: '', mailStatus: status?.status || outbox?.status || 'unknown', createdAt: r.paidAt };
      }));
      stripe.push(...mapped);
    }
    return [...manual.filter(Boolean), ...stripe];
  }
  async codeExists(hash, code) {
    return Boolean(await this.membership.getCode(hash) || await this.payments.getIssuedCode(hash) || (await this.list()).some(r => r.code === code));
  }
  async createCode(hash, record) {
    await this.client.put(this.membership.codeKey(hash), Buffer.from(JSON.stringify(record)), { headers: {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'x-oss-forbid-overwrite': 'true',
    } });
  }
  async codeState(hash, row) {
    const record = await this.payments.getIssuedCode(hash) || await this.membership.getCode(hash);
    const objects = await this.objects(`${this.membership.prefix}/devices/${hash}/`);
    const activeAfter = Date.now() - 15 * 60 * 1000;
    return { available: Boolean(record), disabled: record?.disabled === true || Boolean(row.revokedAt),
      expiresAt: record?.expiresAt || row.expiresAt, devicesUsed: objects.filter(o => Date.parse(o.lastModified) >= activeAfter).length,
      deviceLimit };
  }
  async disableCode(hash) {
    const record = await this.membership.getCode(hash);
    if (!record) throw new Error('码库未找到该码，停用意图已归档，请核对');
    await this.membership.putCode(hash, { ...record, disabled: true });
  }
}
module.exports = { OssIssuanceStore };
