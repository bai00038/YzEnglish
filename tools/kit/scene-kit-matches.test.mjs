import test from 'node:test';
import assert from 'node:assert/strict';
import { findSceneKitMarks, kitEntryForSense } from '../../src/data/scene-kit-matches.ts';
const source=(sceneId='A',text='Do you have a card?',time=1,extra={})=>({sceneId,anchor_line:text,displayExample:text,anchor_start:time,...extra});
const word=(id,text,extra={})=>({id,kind:'word',text,key:text,meaningZh:'默认词义',occurrences:[source('OTHER')],...extra});
const chunk=(text,sceneId='A',extra={})=>({id:`chunk-${text}`,kind:'chunk',key:text,text,meaningZh:'词伙释义',occurrences:[source(sceneId)],...extra});
const catalogue=(words=[],expressions=[],chunks=[])=>({words,expressions,chunks,collections:[]});
const describe=(text,marks)=>marks.map(mark=>[mark.markKind,text.slice(mark.start,mark.end)]);

test('vocabulary matches globally with casing, inflections and boundaries preserved',()=>{
  const c=catalogue([word('molar','molar'),word('child','child')]);
  const text='MOLARS and children, not premolars.';
  const matches=findSceneKitMarks(text,'NEW',99,c);
  assert.deepEqual(describe(text,matches),[['word','MOLARS'],['word','children']]);
  assert(matches.every(m=>m.occurrence.sceneId==='NEW'&&m.occurrence.anchor_start===99));
});
test('current occurrence sense wins; missing/invalid indexes fall back without mutating catalogue data',()=>{
  const entry=word('bank','bank',{meaningZh:'银行',senses:['银行',{meaningZh:'河岸',pos:'n.',note:'河边'}],occurrences:[source('A','The bank is closed.',1,{sense:0}),source('A','We sat on the bank.',5,{sense:1})]});
  const before=structuredClone(entry);
  assert.equal(findSceneKitMarks('We sat on the bank.','A',5,catalogue([entry]))[0].entry.meaningZh,'河岸');
  assert.equal(findSceneKitMarks('The bank is closed.','A',1,catalogue([entry]))[0].entry.meaningZh,'银行');
  assert.equal(findSceneKitMarks('bank','UNKNOWN',5,catalogue([entry]))[0].entry.meaningZh,'银行');
  for(const sense of [undefined,-1,99,1.5])assert.equal(kitEntryForSense(entry,{sense}).meaningZh,'银行');
  assert.deepEqual(entry,before);
});
test('expression-layer sentences and frames never produce dialogue marks',()=>{
  for(const text of ['Morning!','What size would you like?','Could you please confirm your date of birth?']){
    const expression={id:text,kind:'expression',text,meaningZh:'表达释义',isFrame:true,occurrences:[source('A',text)]};
    assert.deepEqual(findSceneKitMarks(text,'A',1,catalogue([],[expression])),[]);
  }
});
test('chunks require a registered lesson, while words remain global',()=>{
  const text='Please bite down.';
  const c=catalogue([word('please','please')],[],[chunk('bite down','HC-06-001')]);
  assert.deepEqual(describe(text,findSceneKitMarks(text,'HC-06-001',15.3,c)),[['word','Please'],['chunk','bite down']]);
  assert.deepEqual(describe(text,findSceneKitMarks(text,'OTHER',15.3,c)),[['word','Please']]);
});
test('registered chunks can appear on a new line of the same lesson, retaining current line/time',()=>{
  const entry=chunk('bite down','HC-06-001',{occurrences:[source('HC-06-001','It hurts when I bite down.',15.3)]});
  const [mark]=findSceneKitMarks('Please bite down again.','HC-06-001',40,catalogue([],[],[entry]));
  assert.equal(mark.entry.id,entry.id);assert.equal(mark.occurrence.anchor_start,40);assert.equal(mark.occurrence.displayExample,'Please bite down again.');
});
test('chunk cards preserve catalogue identity, meaning, audio and examples',()=>{
  const entry=chunk('a dull ache','HC-06-001',{audioUrl:'/ache.mp3',occurrences:[source('HC-06-001'),source('B')]});
  const [mark]=findSceneKitMarks("It's a dull ache.",'HC-06-001',11.66,catalogue([],[],[entry]));
  assert.equal(mark.entry,entry);assert.equal(mark.entry.audioUrl,'/ache.mp3');assert.equal(mark.entry.meaningZh,'词伙释义');assert.equal(mark.entry.occurrences.length,2);
});
test('chunks exclude inner words and retain every original space',()=>{
  const text='Do you have a loyalty card?';
  const marks=findSceneKitMarks(text,'A',1,catalogue([word('loyalty','loyalty'),word('card','card')],[],[chunk('loyalty card')]));
  assert.deepEqual(describe(text,marks),[['chunk','loyalty card']]);assert.equal('words' in marks[0],false);
  assert.equal(text.slice(0,marks[0].start)+text.slice(marks[0].start,marks[0].end)+text.slice(marks[0].end),text);
});
test('SH-01-005 reusable bags is one chunk and outside vocabulary remains',()=>{
  const text='Two reusable bags. Receipt, please.';
  const marks=findSceneKitMarks(text,'SH-01-005',18.4,catalogue([word('reusable','reusable'),word('bag','bag'),word('receipt','receipt')],[],[chunk('reusable bags','SH-01-005')]));
  assert.deepEqual(describe(text,marks),[['chunk','reusable bags'],['word','Receipt']]);assert(marks.every(mark=>!('words' in mark)));
});
test('a partial chunk overlap cannot swallow a shorter word outside the chunk',()=>{
  const text='red reusable bags';
  const marks=findSceneKitMarks(text,'A',1,catalogue([word('compound','red reusable'),word('red','red'),word('bag','bag')],[],[chunk('reusable bags')]));
  assert.deepEqual(describe(text,marks),[['word','red'],['chunk','reusable bags']]);
});
test('linger and lingers match the same word card globally',()=>{
  const entry=word('word-linger','linger');const c=catalogue([entry]);
  for(const text of ['Does it linger?','It lingers.']){
    const [mark]=findSceneKitMarks(text,'NEW',22.55,c);
    assert.equal(mark.entry.id,'word-linger');assert.equal(mark.markKind,'word');
  }
});
test('secondary senses do not inherit first-meaning usage notes',()=>{
  const entry=word('bank','bank',{meaningZh:'银行',note:'金融机构',senses:['银行','河岸']});
  assert.equal(kitEntryForSense(entry,{sense:1}).note,undefined);assert.equal(kitEntryForSense(entry,{sense:0}).note,'金融机构');
});
test('the same global word retains its card identity across unrelated lessons',()=>{
  const entry=word('word-loyalty','loyalty');const c=catalogue([entry]);
  assert.equal(findSceneKitMarks('loyalty','FIRST',1,c)[0].entry.id,findSceneKitMarks('loyalty','SECOND',9,c)[0].entry.id);
});
