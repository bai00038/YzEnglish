const crypto = require('node:crypto');
const { load } = require('./backend.cjs');
const { keyedHash, normalizeCode } = load('src/security.cjs');
const { randomCodeBody } = load('src/code-format.cjs');
const { addYears } = load('src/payment-issuance.cjs');
const { membershipMail } = load('src/payment-mail.cjs');
const { deviceLimit } = load('config/membership.json');
const plans = load('config/payment-plans.json');

const allPlans = [
  ...plans,
  { id: 'trial', name: '7天体验卡', days: 7, amount: 390, currency: 'cny', period: '7天' },
];

function addDays(value, days) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

function trialMail(record, origin) {
  const link = `${origin}/my-learning#membership-code=${encodeURIComponent(record.code)}`;
  const expiry = new Date(record.expiresAt).toLocaleDateString('zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
  const host = new URL(origin).hostname;
  const text = `Yz English\nReal scenes for real life.\n你的 7 天体验码已备好\n以下是你的专属体验码，输入后即可体验全站 145+ 真实生活场景、逐句精听、挖空听写与锦囊库沉浸刷。\n体验码：${record.code}\n7天体验卡 · 有效期至 ${expiry}\n1. 打开 ${host}\n2. 进入「我的学习」\n3. 输入上面的体验码，即刻开始\n去输入体验码：${link}\n每个体验码最多同时在 ${deviceLimit} 台设备上使用，请不要转发给他人。`;
  const html = `<body style="margin:0;padding:0;background:#E9E4D8;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E9E4D8;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#FFFFFF;border-radius:20px;overflow:hidden;"><tr><td style="background:#0F3527;padding:22px 40px 18px 40px;"><div style="font-family:Helvetica,Arial,sans-serif;font-size:20px;font-weight:700;color:#F2EDE4;">Yz English<span style="color:#4E9F3D;">.</span></div><div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:13px;color:#B9C6BC;margin-top:3px;">Real scenes for real life.</div></td></tr><tr><td style="padding:22px 40px 0 40px;"><div style="font-family:Georgia,'Songti SC','SimSun',serif;font-size:25px;line-height:1.3;color:#0F3527;">你的 7 天体验码已备好</div><p style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;line-height:1.8;color:#42554B;margin:8px 0 0 0;">输入下面的专属体验码，即可体验全站 145+ 真实生活场景、逐句精听、挖空听写与锦囊库沉浸刷。</p></td></tr><tr><td style="padding:18px 40px 0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFF4EC;border-radius:16px;"><tr><td align="center" style="padding:18px 16px 16px 16px;"><div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;font-size:12px;letter-spacing:3px;color:#3A5F27;">你的专属体验码</div><div style="font-family:Menlo,Consolas,'SF Mono',monospace;font-size:22px;font-weight:700;letter-spacing:1px;color:#0F3527;word-break:break-all;margin:10px 0 8px 0;">${record.code}</div><div style="display:inline-block;background:#FFFFFF;border-radius:999px;padding:5px 14px;font-family:'PingFang SC','Microsoft YaHei',sans-serif;font-size:12.5px;color:#42554B;">7天体验卡 · 有效期至 ${expiry}</div></td></tr></table></td></tr><tr><td style="padding:18px 40px 0 40px;font-family:'PingFang SC','Microsoft YaHei',sans-serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#23211C;"><tr><td width="30" valign="top" style="padding:4px 0;"><b>1.</b></td><td style="padding:4px 0;">打开 <b>${host}</b></td></tr><tr><td width="30" valign="top" style="padding:4px 0;"><b>2.</b></td><td style="padding:4px 0;">进入 <b>「我的学习」</b></td></tr><tr><td width="30" valign="top" style="padding:4px 0;"><b>3.</b></td><td style="padding:4px 0;">输入上面的体验码，即刻开始</td></tr></table></td></tr><tr><td style="padding:18px 40px 26px 40px;"><a href="${link}" style="display:block;background:#0F3527;color:#FFFFFF;font-family:'PingFang SC','Microsoft YaHei',sans-serif;font-size:15px;font-weight:700;text-align:center;text-decoration:none;padding:13px 0;border-radius:999px;">去输入体验码</a><p style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;font-size:12.5px;line-height:1.8;color:#6F7C74;margin:16px 0 0 0;">每个体验码最多同时在 ${deviceLimit} 台设备上使用，请不要转发给他人。</p></td></tr></table></td></tr></table></body>`;
  return { sessionId: record.sessionId, to: record.email, subject: '你的 7 天体验码', html, text, status: 'pending_configuration', sentAt: null };
}


class ServiceError extends Error {
  constructor(status, message, details = {}) { super(message); this.status = status; this.details = details; }
}
function expiry({ plan, basis, expiresAt }, now = new Date()) {
  const selected = allPlans.find(p => p.id === plan);
  if (!selected) throw new ServiceError(400, '请选择年卡、双年卡或体验卡');
  const base = basis || now.toISOString();
  if (!Number.isFinite(Date.parse(base))) throw new ServiceError(400, '购买日期无效');
  const value = expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(expiresAt) ? `${expiresAt}T23:59:59.999Z` : expiresAt;
  const result = value || (selected.days ? addDays(base, selected.days) : addYears(base, selected.years));

  if (!Number.isFinite(Date.parse(result)) || Date.parse(result) <= now.getTime()) throw new ServiceError(400, '到期日须晚于当前时间');
  return new Date(result).toISOString();
}
const columns = ['id', 'email', 'code', 'plan', 'expiresAt', 'source', 'orderId', 'note', 'mailStatus', 'createdAt'];
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// Framework-free service. The repository owns all durable state; no local ledger.
function createIssuanceService({ store, pepper, mailConfig = null, sendMail, origin = 'https://learnyzenglish.com', now = () => new Date() }) {
  const queues = new Map();
  async function list({ query = '' } = {}) {
    const rows = await store.list();
    const q = String(query).trim().toLowerCase();
    return rows.filter(row => !q || Object.values(row).some(v => String(v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  async function lookup({ email = '', code = '' } = {}) {
    const term = String(email || code).trim();
    if (!term) throw new ServiceError(400, '请输入邮箱或会员码');
    const all = await list();
    const matched = all.filter(r => (r.email && r.email.toLowerCase() === term.toLowerCase()) || r.code === normalizeCode(term));
    const emails = new Set(matched.map(r => r.email.toLowerCase()).filter(Boolean));
    const records = all.filter(r => (r.email && emails.has(r.email.toLowerCase())) || matched.some(m => m.id === r.id));
    return Promise.all(records.map(async row => {
      const state = await store.codeState(keyedHash(pepper, row.code), row);
      return { ...row, ...state, active: !state.disabled && state.available !== false && Date.parse(state.expiresAt || row.expiresAt) > now().getTime() };
    }));
  }

  function confirmation(email, records) {
    return keyedHash(pepper, JSON.stringify([email, records.filter(r => r.active).map(r => [r.id, r.code, r.expiresAt]).sort()]));
  }
  async function deliver(row) {
    if (!row.email || !mailConfig) return row;
    const mail = row.plan === 'trial'
      ? trialMail({ ...row, sessionId: row.id }, origin)
      : membershipMail({ ...row, sessionId: row.id, planName: allPlans.find(p => p.id === row.plan).name }, origin);
    mail.subject = row.plan === 'trial' ? '你的 7 天体验码' : '你的会员码';

    // Persist the ambiguous transport window before sending; never auto-retry it.
    row.mailStatus = 'sending';
    await store.saveManual(row);
    try { await sendMail(mail, mailConfig); row.mailStatus = 'sent'; }
    catch { row.mailStatus = 'failed'; }
    await store.saveManual(row);
    return row;
  }
  async function issueInternal(input, email) {
    const expiresAt = expiry(input, now());
    if (typeof input.note !== 'undefined' && (typeof input.note !== 'string' || input.note.length > 2000)) throw new ServiceError(400, '备注最多 2000 字');
    const requestId = input.requestId || crypto.randomUUID();
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) throw new ServiceError(400, '请求编号无效');
    const prior = await store.getManual(requestId);
    if (prior) {
      if (prior.email !== email || prior.plan !== input.plan || prior.note !== (input.note || '')) throw new ServiceError(409, '请求编号已用于其他发码');
      return { ...prior, replayed: true };
    }
    if (email) {
      const existing = await lookup({ email });
      if (existing.some(r => r.active) && input.confirmExisting !== confirmation(email, existing)) {
        throw new ServiceError(409, '此人已有有效码', { existing, confirmExisting: confirmation(email, existing) });
      }
    }

    let code;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = normalizeCode(`YZ-Y-${randomCodeBody()}`);
      if (!await store.codeExists(keyedHash(pepper, candidate), candidate)) { code = candidate; break; }
    }
    if (!code) throw new ServiceError(503, '会员码分配失败，请重试');
    const row = {
      id: requestId, email, code, plan: input.plan, expiresAt, source: 'manual', orderId: null,
      note: input.note || '', mailStatus: email ? 'pending_configuration' : 'no_email', createdAt: now().toISOString(), issuanceStatus: 'preparing'
      , createdAt: now().toISOString(), issuanceStatus: 'preparing'
    };
    // Archive BEFORE provisioning. Failures never leave an untraceable issued code.
    if (!await store.createManual(row)) return issueInternal(input, email);
    const hash = keyedHash(pepper, code);
    try {
      await store.createCode(hash, {
        type: input.plan === 'trial' ? 'month' : 'year',
        planName: allPlans.find(p => p.id === input.plan).name,
        expiresAt,
        maxDevices: deviceLimit,
        disabled: false,
        createdAt: row.createdAt,
      });

    } catch {
      row.issuanceStatus = 'code_write_failed';
      await store.saveManual(row);
      throw new ServiceError(503, '签码未完成，已留存待核对流水，请勿重复发码', { record: row });
    }
    row.issuanceStatus = 'ready';
    await store.saveManual(row);
    return deliver(row);
  }
  async function issue(input) {
    const email = String(input.email || '').trim().toLowerCase();
    if (email && (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))) {
      throw new ServiceError(400, '请输入有效邮箱');
    }
    // Serialize same-person actions in this host. OSS conditional creates also
    // protect request IDs and code allocation across hosts.
    const queueKey = email || '__no_email__';
    const previous = queues.get(queueKey) || Promise.resolve();
    const task = previous.catch(() => { }).then(() => issueInternal(input, email));
    queues.set(queueKey, task);
    try { return await task; } finally { if (queues.get(queueKey) === task) queues.delete(queueKey); }
  }

  async function revoke({ code }) {
    const normalized = normalizeCode(code);
    const rows = (await list()).filter(r => r.code === normalized);
    if (!rows.length) throw new ServiceError(404, '未找到会员码');
    if (rows.some(r => r.source !== 'manual')) throw new ServiceError(409, 'v1 仅支持停用手动码；Stripe 码需后续后台支持');
    const row = await store.getManual(rows[0].id);
    row.revokedAt ||= now().toISOString();
    // Durable intent first, then disable; retry completes an interrupted revoke.
    await store.saveManual(row);
    await store.disableCode(keyedHash(pepper, normalized));
    return { code: normalized, disabled: true, revokedAt: row.revokedAt };
  }
  async function retryMail({ id }) {
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(String(id || ''))) throw new ServiceError(400, '流水编号无效');
    const key = `mail:${id}`;
    if (queues.has(key)) return queues.get(key);
    const task = (async () => {
      const row = await store.getManual(id);
      if (!row) throw new ServiceError(404, '未找到手动流水');
      if (!row.email) throw new ServiceError(409, '该记录未填写邮箱，无法发送邮件');
      if (row.mailStatus === 'sent') return row;
      if (!['pending_configuration', 'failed'].includes(row.mailStatus)) throw new ServiceError(409, '发送状态待核对，请先确认邮件是否已发出');
      if (row.issuanceStatus !== 'ready' || row.revokedAt || Date.parse(row.expiresAt) <= now().getTime()) throw new ServiceError(409, '码未就绪、已停用或已过期，不发送邮件');
      const state = await store.codeState(keyedHash(pepper, row.code), row);
      if (!state.available || state.disabled) throw new ServiceError(409, '码库未就绪或已停用，不发送邮件');
      return deliver(row);
    })();
    queues.set(key, task);
    try { return await task; } finally { queues.delete(key); }
  }
  return {
    issue, lookup, list, revoke, retryMail, expiry: input => expiry(input, now()),
    async export() { return '\uFEFF' + [columns.map(csvCell).join(','), ...(await list()).map(r => columns.map(c => csvCell(r[c])).join(','))].join('\r\n'); }
  };
}
module.exports = { createIssuanceService, ServiceError, expiry, columns };
