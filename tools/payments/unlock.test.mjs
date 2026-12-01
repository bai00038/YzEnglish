import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
const require = createRequire(import.meta.url);
async function panel(testMode = false) {
  const result = await build({ entryPoints: ['src/app/components/MembershipUnlockModal.tsx'], bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic',
    alias: { '@': new URL('../../src', import.meta.url).pathname }, external: ['react', 'react-router'],
    plugins: [{ name: 'isolated-unlock', setup(b) {
      b.onLoad({ filter: /[\\/]config[\\/]site\.ts$/ }, () => ({ contents: `export const TEST_MODE = ${testMode};`, loader: 'ts' }));
      b.onLoad({ filter: /[\\/]data[\\/]membership\.ts$/ }, () => ({ contents: `
        export const redeemMembershipCode = code => globalThis.__redeemForTest(code);
        export const membershipTypeLabel = () => '年会员';
        export const membershipErrorMessage = () => '网络暂时无法连接，请检查网络后重试';`, loader: 'ts' }));
    } }], define: { 'import.meta.env': '{}' } });
  const slots = [];let cursor = 0;
  const hooks = { ...React, useId: () => 'test-code', useState: initial => {
    const i = cursor++;if (!(i in slots)) slots[i] = initial;
    return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
  } };
  const m = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(id => id === 'react' ? hooks : require(id), m, m.exports);
  return () => { cursor = 0;return m.exports.MembershipUnlockPanel({}); };
}
function nodes(node) {
  if (node == null || typeof node !== 'object') return [];
  return [node, ...React.Children.toArray(node.props?.children).flatMap(nodes)];
}
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : React.Children.toArray(node?.props?.children).map(text).join('');
test('blank and invalid codes have red inline feedback; blank never calls redemption; purchase link is available in both modes', async t => {
  let calls = 0;const before = globalThis.__redeemForTest;globalThis.__redeemForTest = async () => { calls++;return null; };
  t.after(() => { globalThis.__redeemForTest = before; });
  for (const testMode of [false, true]) {
    const render = await panel(testMode);let tree = render();
    assert.ok(nodes(tree).some(n => n.props?.to === '/membership' && text(n).includes('还没有会员码？了解一下会员')));
    const input = () => nodes(tree).find(n => n.type === 'input');
    const submit = async () => { await nodes(tree).find(n => n.type === 'form').props.onSubmit({ preventDefault() {} });tree = render(); };
    const initialCalls = calls;input().props.onChange({ target: { value: '  ' } });tree = render();await submit();
    assert.equal(calls, initialCalls);assert.ok(text(tree).includes('请输入会员码'));
    let feedback = nodes(tree).find(n => n.props?.role === 'alert');assert.match(feedback.props.className, /A13D32/);assert.equal(input().props['aria-invalid'], true);
    input().props.onChange({ target: { value: 'INVALID-CODE' } });tree = render();assert.equal(input().props['aria-invalid'], false);
    await submit();assert.equal(calls, initialCalls + 1);assert.ok(text(tree).includes('兑换码无效或已过期'));
    feedback = nodes(tree).find(n => n.props?.role === 'alert');assert.match(feedback.props.className, /A13D32/);
    assert.equal(input().props['aria-describedby'], feedback.props.id);
    if (!testMode) {assert.match(text(tree), /年卡¥149／年/);assert.match(text(tree), /双年卡¥249／两年/);assert.doesNotMatch(text(tree), /终身|月会员|¥99|¥199|¥12.9/);}
    else assert.match(text(tree), /会员暂未开放购买/);
  }
});
