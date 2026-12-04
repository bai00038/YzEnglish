import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessKitEntry, canAccessKitSource, kitEntriesForKind } from '../../src/data/kit-access.ts';

function fixture() {
  return {collections: [], ...Object.fromEntries(['expressions','chunks','words'].map((key,i)=>[key,
    Array.from({length:25},(_,index)=>({id:`${key}-${index}`,kind:['expression','chunk','word'][i],occurrences:[{collectionId:index<5?'A':'B'}]}))]))};
}
test('each category grants exactly its live first ten, without truncating members or counts',()=>{
  const catalogue=fixture(), before=structuredClone(catalogue);
  for(const kind of ['expression','chunk','word']) {
    const entries=kitEntriesForKind(catalogue,kind);
    entries.forEach((entry,index)=>{
      assert.equal(canAccessKitEntry(catalogue,entry,false),index<10);
      assert.equal(canAccessKitEntry(catalogue,entry,true),true);
    });
    assert.equal(entries.length,25);
  }
  assert.deepEqual(catalogue,before);
});
test('filter/search cannot create ten more free entries; fresh remote order determines access',()=>{
  const catalogue=fixture();
  const entries=catalogue.words.filter(e=>e.occurrences.some(o=>o.collectionId==='B'));
  assert.equal(entries.filter(e=>canAccessKitEntry(catalogue,e,false)).length,5);
  assert.equal(canAccessKitEntry(catalogue,catalogue.words[10],false),false);
  assert.equal(canAccessKitEntry(catalogue,{id:'unknown',kind:'word'},false),false);
  const oldFirst=catalogue.words[0], oldEleventh=catalogue.words[10];
  catalogue.words=[oldEleventh,...catalogue.words.filter(e=>e!==oldEleventh)];
  assert.equal(canAccessKitEntry(catalogue,oldEleventh,false),true);
  assert.equal(canAccessKitEntry(catalogue,oldFirst,false),true);
  assert.equal(canAccessKitEntry(catalogue,catalogue.words[10],false),false);
});
test('short categories remain complete and source audio uses scene access, not trial entry access',()=>{
  const catalogue=fixture();catalogue.words=catalogue.words.slice(0,3);
  assert.ok(catalogue.words.every(e=>canAccessKitEntry(catalogue,e,false)));
  assert.equal(canAccessKitSource({isFreeExperience:true},false),true);
  assert.equal(canAccessKitSource({isFreeExperience:false},false),false);
  assert.equal(canAccessKitSource({},false),false);
  assert.equal(canAccessKitSource({isFreeExperience:false},true),true);
});
