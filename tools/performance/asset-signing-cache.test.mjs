import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetSigningCache } from '../../src/data/asset-signing-cache.ts';
const result = (keys, expiresAt=600000) => ({assets:Object.fromEntries(keys.map(k=>[k,{url:`https://signed.example/${k}`}])), expiresAt:new Date(expiresAt).toISOString()});
test('coalesces concurrent callers and normalized key sets; separates scenes', async()=>{
  let calls=0;
  const cache=createAssetSigningCache(async(_scene,keys)=>{calls++;return result(keys);},()=>0);
  const a=cache.get('a',['video','pdf','video']), b=cache.get('a',['pdf','video']);
  assert.equal(a,b); await a; await cache.get('a',['video','pdf']); assert.equal(calls,1);
  await cache.get('b',['video','pdf']); assert.equal(calls,2);
});
test('expires one minute early and clears when authorization changes',async()=>{
  let now=0,calls=0;
  const cache=createAssetSigningCache(async(_scene,keys)=>{calls++;return result(keys,now+600000);},()=>now);
  await cache.get('a',['video']); now=540000; await cache.get('a',['video']); assert.equal(calls,2);
  cache.clear(); await cache.get('a',['video']); assert.equal(calls,3);
});
test('logout rejects pre-logout pending result and does not clear the new pending request',async()=>{
  const releases=[];
  const cache=createAssetSigningCache((_scene,keys)=>new Promise(resolve=>releases.push(()=>resolve(result(keys)))),()=>0);
  const a=cache.get('a',['video']); await Promise.resolve(); cache.clear();
  const rejected=assert.rejects(a,/authorization_changed/);
  const b=cache.get('a',['video']); await Promise.resolve(); releases[0](); await rejected;
  assert.equal(cache.get('a',['video']),b); releases[1](); await b;
});
test('does not cache optional failures or rejected fetches',async()=>{
  let calls=0;
  const cache=createAssetSigningCache(async()=>{calls++;if(calls===1)throw Error('network');return {assets:{video:{error:'signing_failed'}},expiresAt:new Date(600000).toISOString()};},()=>0);
  await assert.rejects(cache.get('a',['video']),/network/);
  await cache.get('a',['video']); await cache.get('a',['video']); assert.equal(calls,3);
});
