const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { createIssuanceService, ServiceError } = require('./issuance-service.cjs');
const { OssIssuanceStore } = require('./oss-store.cjs');
const { readEnv } = require('./config.cjs');
const { load } = require('./backend.cjs');
const { loadMailConfig, sendMail } = load('src/payment-mail-send.cjs');

function equal(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function createServer({ service, adminToken = '', mailConfigured = false }) {
  return http.createServer(async (req, res) => {
    const host = req.headers.host;
    const address = req.socket.localAddress;
    const allowedHost = `127.0.0.1:${req.socket.localPort}`;
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'" };
    const reply = (status, body, type = 'application/json; charset=utf-8', extra = {}) => {
      res.writeHead(status, { ...headers, 'Content-Type': type, ...extra });
      res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
    };
    try {
      if (address !== '127.0.0.1' || host !== allowedHost) return reply(403, { error: '仅允许本机访问' });
      const url = new URL(req.url, `http://${allowedHost}`);
      if (url.pathname.startsWith('/api/')) {
        if (req.headers.origin && req.headers.origin !== `http://${allowedHost}`) return reply(403, { error: '拒绝跨站请求' });
        if (req.headers['sec-fetch-site'] === 'cross-site') return reply(403, { error: '拒绝跨站请求' });
        if (adminToken && !equal(req.headers['x-admin-token'], adminToken)) return reply(401, { error: '需要管理员 token' });
        if (req.method === 'GET') {
          if (url.pathname === '/api/list') return reply(200, await service.list({ query: url.searchParams.get('query') || '' }));
          if (url.pathname === '/api/lookup') return reply(200, await service.lookup({ email: url.searchParams.get('email') || '', code: url.searchParams.get('code') || '' }));
          if (url.pathname === '/api/export') return reply(200, await service.export(), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="issuance-ledger.csv"' });
          if (url.pathname === '/api/status') return reply(200, { mailConfigured });
          return reply(404, { error: '接口不存在' });
        }
        if (req.method !== 'POST' || !['/api/issue', '/api/revoke', '/api/expiry', '/api/mail/retry'].includes(url.pathname)) return reply(405, { error: '请求方法不支持' });
        if (!String(req.headers['content-type']).startsWith('application/json')) return reply(415, { error: '需要 JSON 请求' });
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 16384) throw new ServiceError(413, '请求过大');
        }
        let input;
        try { input = JSON.parse(raw); } catch { throw new ServiceError(400, 'JSON 无效'); }
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ServiceError(400, '请求无效');
        if (url.pathname === '/api/expiry') return reply(200, { expiresAt: service.expiry(input) });
        if (url.pathname === '/api/mail/retry') return reply(200, await service.retryMail(input));
        return reply(200, await service[url.pathname === '/api/issue' ? 'issue' : 'revoke'](input));
      }
      if (req.method !== 'GET') return reply(405, { error: '请求方法不支持' });
      const assets = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'] };
      const asset = assets[url.pathname];
      if (!asset) return reply(404, { error: '页面不存在' });
      reply(200, fs.readFileSync(path.join(__dirname, 'public', asset[0])), asset[1]);
    } catch (error) {
      // SDK errors can contain signed URLs/credentials; never expose them to UI.
      reply(error instanceof ServiceError ? error.status : 503, { error: error instanceof ServiceError ? error.message : '存储或服务暂不可用，请核对配置；若已提交发码，请先查总账再操作', ...(error.details || {}) });
    }
  });
}
function main() {
  const env = readEnv();
  const store = new OssIssuanceStore(env);
  const mailConfig = loadMailConfig(env);
  const service = createIssuanceService({ store, pepper: env.CODE_PEPPER, mailConfig, sendMail });
  const server = createServer({ service, adminToken: env.ADMIN_TOKEN, mailConfigured: Boolean(mailConfig) });
  const port = Number(env.ISSUANCE_ADMIN_PORT || 4317);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('端口无效');
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? '端口已占用，请关闭旧发码台或设置 ISSUANCE_ADMIN_PORT。' : '本地服务启动失败'); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log(`发码台已启动：${url}\n邮件：${mailConfig ? '已配置' : '未配置，签码与归档仍可用'}\n关闭此窗口或按 Control-C 停止。`);
    if (env.ISSUANCE_NO_OPEN !== '1' && process.platform === 'darwin') execFile('open', [url], () => {});
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
}
if (require.main === module) { try { main(); } catch { console.error('启动失败，请检查后端依赖及 .env.local 配置。'); process.exitCode = 1; } }
module.exports = { createServer };
