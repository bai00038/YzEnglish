import test from 'node:test';
import assert from 'node:assert/strict';
import {assetBatchWithFallback} from '../../src/data/asset-signing-fallback.ts';
const expiry=new Date(600000).toISOString();
test('available batch avoids all singles',async()=>{
 let singles=0; const result=await assetBatchWithFallback(['a'],async()=>({assets:{a:{url:'https://signed/a'}},expiresAt:expiry}),async()=>{singles++;},()=>0);
 assert.equal(singles,0);assert.equal(result.assets.a.url,'https://signed/a');
});
test('failed batch falls back to old signer for each object, retaining access denial',async()=>{
 const calls=[];const result=await assetBatchWithFallback(['a','locked'],async()=>{throw Error('404');},async key=>{calls.push(key);if(key==='locked')throw Object.assign(Error(),{code:'membership_required'});return 'https://signed/a';},()=>0);
 assert.deepEqual(calls,['a','locked']);assert.equal(result.assets.a.url,'https://signed/a');assert.equal(result.assets.locked.error,'membership_required');assert.equal(Date.parse(result.expiresAt),60000);
});
test('partial batch retries only failed objects',async()=>{
 const calls=[];await assetBatchWithFallback(['a','b'],async()=>({assets:{a:{url:'https://signed/a'},b:{error:'signing_failed'}},expiresAt:expiry}),async key=>{calls.push(key);return 'https://signed/b';},()=>0);assert.deepEqual(calls,['b']);
});
