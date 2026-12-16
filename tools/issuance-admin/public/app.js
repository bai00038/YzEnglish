const $ = id => document.getElementById(id);
// These are the only migration settings. Token is memory-only, never in URL/storage.
const client = { baseURL: '', token: '' };
const statuses = { sent: '已发送（通道已受理）', pending_configuration: '待配置邮件', no_email: '未填邮箱（仅生成码）', failed: '发送失败（码已保留）', sending: '发送状态待核对', unknown: '未知' };

const plans = { year: '年卡', two_year: '双年卡', trial: '7天体验卡' };
let pending = null;
let retryRequest = null;
let expiryVersion = 0;
let expiryPending = false;
const date = v => v ? new Date(v).toLocaleDateString('zh-CN', { timeZone: 'UTC' }) : '—';
const text = (tag, value) => { const el = document.createElement(tag); el.textContent = value; return el; };
async function api(path, body) {
  const response = await fetch(client.baseURL + path, {
    method: body ? 'POST' : 'GET', headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...(client.token ? { 'X-Admin-Token': client.token } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (!response.ok) { const data = await response.json(); const error = new Error(data.error); error.data = data; error.status = response.status; throw error; }
  return path === '/api/export' ? response.blob() : response.json();
}
function result(message, error = false) {
  $('issue-result').className = `result${error ? ' error' : ''}`;
  $('issue-result').replaceChildren(text('div', message));
}
async function updateExpiry() {
  const version = ++expiryVersion;
  expiryPending = true;
  $('issue-button').disabled = true;
  try {
    const value = await api('/api/expiry', { plan: document.querySelector('[name=plan]:checked').value, basis: $('basis').value });
    if (version === expiryVersion) { $('expires').value = value.expiresAt.slice(0, 10); expiryPending = false; }
  } catch (e) { if (version === expiryVersion) result(e.message, true); }
  finally { if (version === expiryVersion) $('issue-button').disabled = expiryPending; }
}
async function list() {
  $('list-status').textContent = '正在读取会员桶流水…';
  try {
    const rows = await api(`/api/list?query=${encodeURIComponent($('list-query').value)}`);
    $('record-count').textContent = `· ${rows.length} 笔`;
    $('ledger-body').replaceChildren(...rows.map(r => {
      const tr = document.createElement('tr');
      const values = [[r.email || '（无邮箱）', date(r.createdAt)], [r.code, ''], [plans[r.plan] || r.plan, date(r.expiresAt)], [r.source === 'manual' ? '手动' : 'Stripe', r.orderId || ''], [statuses[r.mailStatus] || r.mailStatus, ''], [r.note || '—', r.revokedAt ? '已停用' : r.issuanceStatus && r.issuanceStatus !== 'ready' ? `签码状态：${r.issuanceStatus}` : '']];
      for (const [value, detail] of values) { const td = text('td', value); if (detail) td.append(text('small', detail)); tr.append(td); }
      return tr;
    }));
    $('list-status').textContent = rows.length ? '真相源：会员桶中的手动流水与 Stripe 流水。CSV 为导出副本。' : '没有匹配的发码记录。';
  } catch (e) { $('list-status').textContent = e.message; }
}
async function lookup() {
  $('lookup-results').replaceChildren(text('p', '正在查询…'));
  try {
    const rows = await api(`/api/lookup?email=${encodeURIComponent($('lookup-query').value)}`);
    $('lookup-results').replaceChildren(...(rows.length ? rows.map(r => {
      const el = document.createElement('article'); el.className = 'lookup-card';
      el.append(text('div', r.email), text('code', r.code), text('div', `${plans[r.plan] || r.plan} · ${date(r.expiresAt)} 到期`),
        text('div', `当前设备 ${r.devicesUsed} / ${r.deviceLimit}（近 15 分钟活跃） · ${r.source === 'manual' ? '手动' : 'Stripe'}`),
        text('span', r.active ? '有效' : r.disabled ? '已停用 / 停用待核对' : r.available === false ? '码库未就绪' : '已过期'));
      el.append(text('div', `邮件：${statuses[r.mailStatus] || r.mailStatus}`));
      if (r.source === 'manual' && r.email && r.active && ['pending_configuration', 'failed'].includes(r.mailStatus)) {
        const retry = text('button', '重试发送原码邮件'); retry.type = 'button'; retry.className = 'quiet';
        retry.onclick = async () => {
          retry.disabled = true;
          try { const row = await api('/api/mail/retry', { id: r.id }); result(`原码邮件：${statuses[row.mailStatus] || row.mailStatus}`); await Promise.all([lookup(), list()]); }
          catch (e) { el.append(text('p', e.message)); }
          finally { retry.disabled = false; }
        }; el.append(retry);
      }
      if (r.source === 'manual' && !r.disabled) {
        const button = text('button', '停用此码'); button.type = 'button'; button.className = 'quiet';
        button.onclick = async () => {
          if (!window.confirm(`确认停用 ${r.code}？`)) return;
          button.disabled = true;
          try { await api('/api/revoke', { code: r.code }); await lookup(); await list(); }
          catch (e) { el.append(text('p', e.message)); button.disabled = false; }
        }; el.append(button);
      }
      return el;
    }) : [text('p', '未找到此邮箱或会员码。')]));
  } catch (e) { $('lookup-results').replaceChildren(text('p', e.message)); }
}
async function submitIssue(input) {
  $('issue-button').disabled = true; $('confirm-duplicate').disabled = true;
  result('正在签码、归档并处理邮件，请勿关闭页面…');
  try {
    const row = await api('/api/issue', input);
    pending = null; retryRequest = null; $('duplicate').classList.add('hidden');
    const incomplete = row.issuanceStatus !== 'ready';
    result(incomplete ? '该请求已有未完成流水，请核对总账，勿再次发码。' : `已生成并归档 · ${row.email || '仅生成码（未填邮箱）'}`, incomplete);
    const copyBtn = text('button', '复制激活码');
    copyBtn.type = 'button';
    copyBtn.className = 'quiet';
    copyBtn.onclick = async () => { await navigator.clipboard.writeText(row.code); copyBtn.textContent = '已复制 ✓'; };
    $('issue-result').append(text('strong', row.code), copyBtn, text('div', `${plans[row.plan]} · 到期 ${date(row.expiresAt)}`), text('div', `邮件：${statuses[row.mailStatus] || row.mailStatus}`));
    if (row.email && row.mailStatus !== 'sent') $('issue-result').append(text('div', '尚未确认邮件送达，请勿将本状态当作发送成功。'));
    $('lookup-query').value = row.email || row.code; await Promise.all([list(), lookup()]);
  } catch (e) {
    if (e.status === 409 && e.data.confirmExisting) {
      pending = { ...input, confirmExisting: e.data.confirmExisting };
      $('duplicate-records').replaceChildren(...e.data.existing.filter(r => r.active).map(r => text('div', `${r.code} · ${date(r.expiresAt)} 到期`)));
      $('duplicate').classList.remove('hidden'); result('已有有效码，尚未新发。请确认或取消。');
    } else result(`${e.message}。如请求中断，再次提交同一表单会查询原请求；请先核对总账。`, true);
  } finally { $('issue-button').disabled = expiryPending; $('confirm-duplicate').disabled = false; }
}
$('issue-form').onsubmit = event => {
  event.preventDefault();
  if (expiryPending) return;
  const values = { email: $('email').value, plan: document.querySelector('[name=plan]:checked').value, basis: $('basis').value, expiresAt: $('expires').value, note: $('note').value };
  const signature = JSON.stringify(values);
  if (!retryRequest || retryRequest.signature !== signature) retryRequest = { signature, requestId: crypto.randomUUID() };
  pending = null; $('duplicate').classList.add('hidden');
  submitIssue({ ...values, requestId: retryRequest.requestId });
};
$('issue-form').oninput = () => { pending = null; $('duplicate').classList.add('hidden'); };
$('confirm-duplicate').onclick = () => { if (pending) submitIssue(pending); };
$('cancel-duplicate').onclick = () => { pending = null; retryRequest = null; $('duplicate').classList.add('hidden'); result('已取消，未新增会员码。'); };
$('lookup-form').onsubmit = event => { event.preventDefault(); lookup(); };
$('list-form').onsubmit = event => { event.preventDefault(); list(); };
$('refresh').onclick = list;
$('export').onclick = async () => {
  try { const blob = await api('/api/export'); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'issuance-ledger.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  catch (e) { $('list-status').textContent = e.message; }
};
$('auth-button').onclick = () => $('auth-dialog').showModal();
$('close-auth').onclick = () => $('auth-dialog').close();
$('auth-form').onsubmit = event => { event.preventDefault(); client.token = $('admin-token').value; $('admin-token').value = ''; $('auth-dialog').close(); initialize(); };
document.querySelectorAll('[name=plan]').forEach(input => { input.onchange = updateExpiry; });
$('basis').onchange = updateExpiry;
const today = new Date(); $('basis').value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
async function initialize() {
  try { const status = await api('/api/status'); $('configuration').textContent = status.mailConfigured ? '邮件通道已配置。发码后请查看每笔邮件的实际状态。' : '邮件通道待配置：仍可生成会员码并归档，邮件将标记为「待配置邮件」。'; $('configuration').className = `notice${status.mailConfigured ? ' configured' : ''}`; }
  catch (e) { $('configuration').textContent = e.message; }
  await Promise.all([updateExpiry(), list()]);
}
initialize();
