const { createApp } = require("./app.cjs");
const { loadConfig } = require("./config.cjs");
const { loadPaymentConfig } = require('./payments-config.cjs');
const { createPaymentApp } = require('./payments.cjs');
const { loadMailConfig } = require('./payment-mail-send.cjs');
const { MemoryPaymentRepository, OssPaymentRepository } = require('./payments-repository.cjs');
const { json } = require('./http.cjs');
const { MemoryMembershipRepository, OssMembershipRepository, createOssClient } = require("./repository.cjs");

function createRuntime(env = process.env) {
  const config = loadConfig(env);
  const contentClient = config.repositoryMode === "oss" ? createOssClient(env, env.OSS_BUCKET) : null;
  const membershipClient = config.repositoryMode === "oss"
    ? createOssClient(env, env.MEMBERSHIP_OSS_BUCKET)
    : null;
  const repository = membershipClient
    ? new OssMembershipRepository(membershipClient, config.membershipDataPrefix)
    : new MemoryMembershipRepository();
  const objectSigner = {
    async readJson(key) {
      const response = await contentClient.get(key, { timeout: 5000 });
      return JSON.parse(response.content.toString('utf8'));
    },
    async sign(objectKey, ttl) {
      if (!contentClient) throw new Error("OSS signing is unavailable in memory mode");
      return contentClient.signatureUrlV4("GET", ttl, {}, objectKey);
    },
  };
  const ebookSigner = {
    async sign(ttl) {
      if (!membershipClient) throw new Error("OSS signing is unavailable in memory mode");
      return membershipClient.signatureUrlV4("GET", ttl, {
        queries: { 'response-content-disposition': 'attachment; filename="Yz-English-book1.pdf"' },
      }, "ebook/book1.pdf");
    },
  };
  const membershipApp = createApp({ repository, objectSigner, ebookSigner, config });
  const paymentConfig = loadPaymentConfig(env);
  const paymentRepository = paymentConfig && (membershipClient
    ? new OssPaymentRepository(membershipClient, paymentConfig.prefix, paymentConfig.environment)
    : new MemoryPaymentRepository(paymentConfig.environment));
  if (paymentRepository) {
    const getExistingCode = repository.getCode.bind(repository);
    // New paid codes use the same redeem/session/learning API and device rules.
    // Read only this environment's private payment ledger; never scan another pool.
    repository.getCode = async hash => await paymentRepository.getIssuedCode(hash) || getExistingCode(hash);
  }
  const paymentApp = paymentConfig && createPaymentApp({
    stripe: new (require('stripe'))(paymentConfig.secretKey, { maxNetworkRetries: 2, timeout: 15000 }),
    repository: paymentRepository, config: paymentConfig, codePepper: config.codePepper,
    mailConfig: loadMailConfig(env),
  });
  const app = request => String(request.path || '').split('?')[0].startsWith('/v1/payments/')
    ? (paymentApp ? paymentApp(request) : json(503, { error: 'payments_unavailable' }))
    : membershipApp(request);
  return { app, config, repository, paymentRepository };

}

module.exports = { createRuntime };
