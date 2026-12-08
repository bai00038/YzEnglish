import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const require = createRequire(import.meta.url);
async function compile(mode, env={}) {
 return (await build({stdin:{contents:`export * from './src/config/supporter-offer';export * from './src/app/components/SupporterOffer';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react/*','react-router','lucide-react'],alias:{'@':'./src'},define:{'import.meta.env':JSON.stringify({MODE:mode,...env})},plugins:[{name:'membership',setup(b){b.onResolve({filter:/data\/membership$/},()=>({path:'member',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const useMembershipAccess=()=>({isUnlocked:globalThis.member});'}));}}],loader:{'.css':'empty'}})).outputFiles[0].text;
}
const staging = await compile('staging');
function load(now='2026-12-05T12:00:00-05:00', member=false, code=staging) {
 const RealDate=Date;
 class Clock extends RealDate { constructor(...args){super(...(args.length ? args : [Date.parse(now)]));} static now(){return RealDate.parse(now);} }
 const context=vm.createContext({module:{exports:{}},exports:{},require,Date:Clock,Intl,member});vm.runInContext(code,context);return context.module.exports;
}
// These are real component renders, not string checks of the implementation.
function hint(api){return renderToStaticMarkup(React.createElement(api.SupporterOfferHint));}
test('campaign boundaries are inclusive start / exclusive end and invalid/disabled campaigns stay off',()=>{
 const api=load(), c=api.SUPPORTER_OFFER;assert.equal(api.isOfferActive(c,Date.parse(c.startsAt)-1),false);assert.equal(api.isOfferActive(c,Date.parse(c.startsAt)),true);assert.equal(api.isOfferActive(c,Date.parse(c.endsAt)-1),true);assert.equal(api.isOfferActive(c,Date.parse(c.endsAt)),false);assert.equal(api.isOfferActive({...c,enabled:false},Date.parse(c.startsAt)),false);assert.equal(api.isOfferActive({...c,startsAt:'bad'},Date.parse(c.startsAt)),false);
});
test('checkout hint shares scheduling and membership eligibility; dates use Toronto even in UTC',()=>{
 assert.match(hint(load()),/YZ20/);assert.match(hint(load()),/12月7日截止/);assert.equal(hint(load('2026-12-04T12:00:00-05:00')),'');assert.equal(hint(load('2026-12-08T00:00:00-05:00')),'');assert.equal(hint(load('2026-12-05T12:00:00-05:00',true)),'');
});
test('expired yesterday and disabled configuration remove the hint; each new campaign has a new dismissal key',()=>{
 const api=load();api.SUPPORTER_OFFER.startsAt='2026-12-02T00:00:00-05:00';api.SUPPORTER_OFFER.endsAt='2026-12-05T00:00:00-05:00';assert.equal(hint(api),'');const current=load();current.SUPPORTER_OFFER.enabled=false;assert.equal(hint(current),'');assert.notEqual(api.offerDismissalKey(api.SUPPORTER_OFFER),api.offerDismissalKey({...api.SUPPORTER_OFFER,id:'next'}));assert.notEqual(api.offerDismissalKey(api.SUPPORTER_OFFER),api.offerDismissalKey({...api.SUPPORTER_OFFER,endsAt:'2027-01-01T00:00:00-05:00'}));
});
test('production campaign is closed independently of staging preview',async()=>{
 const api=load(undefined,false,await compile('production'));assert.equal(api.SUPPORTER_OFFER.enabled,false);assert.equal(hint(api),'');
});

test('live campaign matches Stripe deadline and discounted checkout hint',async()=>{
 const code=await compile('production',{VITE_SUPPORTER_OFFER_ENABLED:'true',VITE_SUPPORTER_OFFER_ID:'first-supporters-20261207',VITE_SUPPORTER_OFFER_STARTS_AT:'2026-12-07T00:00:00-05:00',VITE_SUPPORTER_OFFER_ENDS_AT:'2026-12-10T23:59:00-05:00'});
 assert.match(hint(load('2026-12-07T16:00:00-05:00',false,code)),/12月10日截止/);
 assert.equal(hint(load('2026-12-10T23:59:00-05:00',false,code)),'');
 assert.equal(hint(load('2026-12-06T23:59:59-05:00',false,code)),'');
});
