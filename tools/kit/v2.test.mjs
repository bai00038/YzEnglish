import test from 'node:test';
import assert from 'node:assert/strict';
import { sortKitExpressions, sortKitChunks, kitSceneCount, kitExpressionFilters, filterKitExpressions } from '../../src/data/kit-v2.ts';
import { canAccessKitEntry, canAccessKitExample, canAccessKitSource, kitEntriesForKind } from '../../src/data/kit-access.ts';

const entry = (id, fields = {}) => ({id, text: id, kind:'expression', occurrences:[{sceneId:'one',isFreeExperience:false}], ...fields});
const scenes = n => Array.from({length:n},(_,i)=>({sceneId:`scene-${i}`}));

test('drawers follow catalogue order, hide every empty function dynamically, and count frames/other across the whole layer',()=>{
  const catalogue={expressions:[entry('a',{function:'help',isFrame:true}),entry('b',{function:'help',speakerSide:'other'}),entry('c',{function:'info'})],expressionFunctions:[{id:'info',labelZh:'询问信息'},{id:'complain',labelZh:'表达不满'},{id:'help',labelZh:'开口求助'}]};
  assert.deepEqual(kitExpressionFilters(catalogue).map(f=>[f.id,f.count]),[['all',3],['frames',1],['info',1],['help',2],['other',1]]);
  catalogue.expressions.push(entry('d',{function:'complain'}));
  assert.deepEqual(kitExpressionFilters(catalogue).map(f=>f.id),['all','frames','info','complain','help','other']);
});

test('frames precede nonframes; ranked families/groups stay adjacent; blocks use unique scene frequency then length',()=>{
  const values=[entry('standalone',{occurrences:scenes(20)}),entry('group-tail',{group:'a',groupRank:2}),entry('frame-tail',{isFrame:true,frameFamily:'ask',frameFamilyRank:2}),entry('group-head',{group:'a',groupRank:1,occurrences:scenes(22)}),entry('frame-head',{isFrame:true,frameFamily:'ask',frameFamilyRank:1,occurrences:scenes(3)}),entry('short',{isFrame:true,occurrences:scenes(2)})];
  const before=structuredClone(values);
  assert.deepEqual(sortKitExpressions(values).map(e=>e.id),['frame-head','frame-tail','short','group-head','group-tail','standalone']);
  assert.deepEqual(values,before);
  assert.equal(kitSceneCount(entry('repeat',{occurrences:[...scenes(2),...scenes(2)]})),2);
  assert.deepEqual(sortKitChunks([entry('longer'),entry('x'),entry('frequent',{occurrences:scenes(2)})]).map(e=>e.id),['frequent','x','longer']);
});

test('all expression filters preserve exactly the full-layer free prefix and do not reorder the input',()=>{
  const expressions=Array.from({length:30},(_,i)=>entry(`e${i}`,{function:i%2?'help':'info',isFrame:i%3===0,speakerSide:i%4===0?'other':'self',occurrences:scenes(i+1)}));
  const catalogue={expressions,chunks:[],words:[]};
  for(const filter of ['all','frames','other','help','info']) {
    for(const item of filterKitExpressions(expressions,filter)) {
      assert.equal(canAccessKitEntry(catalogue,item,false),expressions.indexOf(item)<10,`${filter}/${item.id}`);
      assert.equal(canAccessKitEntry(catalogue,item,true),true);
    }
  }
  assert.deepEqual(filterKitExpressions(expressions,'all'),expressions);
  assert.equal(filterKitExpressions(expressions,'help').filter(e=>canAccessKitEntry(catalogue,e,false)).length,5);
});

test('fixed collocations sort the full layer before applying the ten-entry trial boundary',()=>{
  const chunks=Array.from({length:15},(_,i)=>entry(`c${i}`,{kind:'chunk',occurrences:scenes(i+1)}));
  const catalogue={expressions:[],chunks,words:[]};
  kitEntriesForKind(catalogue,'chunk').forEach((item,index)=>assert.equal(canAccessKitEntry(catalogue,item,false),index<10));
  assert.equal(canAccessKitEntry(catalogue,chunks[0],false),false);
  assert.equal(canAccessKitEntry(catalogue,chunks[14],false),true);
});

test('a granted entry trial enables original examples without granting full-episode access or other entries',()=>{
  const source={isFreeExperience:false};
  assert.equal(canAccessKitExample(source,false,true),true);
  assert.equal(canAccessKitExample(source,false,false),false);
  assert.equal(canAccessKitSource(source,false),false);
  assert.equal(canAccessKitExample(source,true,false),true);
  assert.equal(canAccessKitExample({isFreeExperience:true},false),true);
});

test('within an adjacent group, scene frequency and shorter text precede metadata rank',()=>{
  const entries=[entry('rare',{group:'a',groupRank:1}),entry('frequent',{group:'a',groupRank:2,occurrences:scenes(3)}),entry('x',{group:'a',groupRank:9})];
  assert.deepEqual(sortKitExpressions(entries).map(e=>e.id),['frequent','x','rare']);
});
