import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
const require = createRequire(import.meta.url);
async function load(entry, env) {
  const { outputFiles } = await build({entryPoints:[entry],bundle:true,format:'cjs',platform:'node',write:false,jsx:'automatic',external:['react','react-router'],alias:{'@':new URL('../../src',import.meta.url).pathname},loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify(env)}});
  const m={exports:{}};new Function('require','module','exports',outputFiles[0].text)(require,m,m.exports);return m.exports;
}
test('production closed page has no checkout and keeps the existing member route',async()=>{
  const page=await load('src/app/pages/PurchasePage.tsx',{MODE:'production',VITE_TEST_MODE:'false',VITE_PURCHASES_OPEN:'false'});
  const html=renderToStaticMarkup(React.createElement(StaticRouter,null,React.createElement(page.PurchasePage)));
  assert.match(html,/会员购买即将开放/);assert.match(html,/href="\/my-learning"/);
  assert.doesNotMatch(html,/立即开通|payment-checkout|YZ20|测试阶段/);
});
test('closed modal keeps the redemption input and removes purchase buttons',async()=>{
  const panel=await load('src/app/components/MembershipUnlockModal.tsx',{MODE:'production',VITE_TEST_MODE:'false',VITE_PURCHASES_OPEN:'false'});
  const html=renderToStaticMarkup(React.createElement(StaticRouter,null,React.createElement(panel.MembershipUnlockPanel)));
  assert.match(html,/输入你的专属兑换码/);assert.match(html,/会员购买即将开放/);
  assert.doesNotMatch(html,/前往安全结账|选择时长，前往/);
});
test('closed client rejects a checkout before making a network request',async()=>{
  const client=await load('src/data/payments/client.ts',{MODE:'production',VITE_PURCHASES_OPEN:'false'});
  await assert.rejects(()=>client.startCheckout('year'),/purchases_not_open/);
});
