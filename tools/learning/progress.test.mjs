import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import vm from 'node:vm';import fs from 'node:fs';
const compiled=(await build({entryPoints:['src/data/learning-progress.ts'],bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'test-store',setup(b){b.onResolve({filter:/member-learning$/},()=>({path:'store',namespace:'stub'}));b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='react'?'export const useEffect=()=>{};export const useState=()=>[0,()=>{}];':`export const memberProgress=()=>globalThis.cloud;export const memberProgressStorageKey=id=>globalThis.cloud?'detail_'+id:'yz_progress_'+id;export const recordMemberProgress=(id,value)=>{globalThis.calls.push({id,value});if(globalThis.cloud)globalThis.cloud[id]=value;};`,loader:'js'}));}}]})).outputFiles[0].text;
function client(saved=new Map(),cloud=null){const exports={},calls=[];const storage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),get length(){return saved.size},key:i=>[...saved.keys()][i]};const window=new EventTarget();window.localStorage=storage;const c=vm.createContext({module:{exports},exports,window,CustomEvent,cloud,calls});vm.runInContext(compiled,c);return{api:c.module.exports,saved,calls};}
test('video metrics and sentence completion alone never grant watched or completed; ended grants watched only',()=>{
 const c=client();let p=c.api.writeLearningProgress('new',{videoPercent:100});assert.equal(p.percent,99);assert.equal(p.watchedAt,undefined);assert.equal(p.completedAt,undefined);
 p=c.api.writeLearningProgress('new',{videoPercent:100,watchedAt:'2026-12-05T10:00:00Z'});assert.ok(p.watchedAt);assert.ok(p.percent<100);
 p=c.api.writeLearningProgress('new',{sentencesTotal:1,completedSentenceIndexes:[0],dictationAvailable:false});assert.ok(p.percent<100);
});
test('practice result completes without watching; reload and subsequent video ticks cannot undo it',()=>{
 const c=client();let p=c.api.writeLearningProgress('direct',{dictationDone:true,completedAt:'2026-12-05T10:01:00Z',sentencesTotal:5,dictationAvailable:true});assert.equal(p.percent,100);assert.equal(p.videoPercent,0);assert.equal(p.watchedAt,undefined);
 const reload=client(c.saved);p=reload.api.writeLearningProgress('direct',{videoPercent:10});assert.equal(p.percent,100);assert.ok(p.completedAt);
});
test('legacy percent-only and action-based 100 records stay completed; unfinished legacy records are not promoted',()=>{
 for(const record of [{percent:100},{percent:100,videoPercent:100,sentencesTotal:0},{percent:100,dictationDone:true}]){
  const c=client(new Map([['yz_progress_old',JSON.stringify({...record,updatedAt:'2026-12-01T10:00:00Z'})]]));assert.equal(c.api.readLearningProgress('old').percent,100);assert.equal(c.api.writeLearningProgress('old',{videoPercent:0}).percent,100);
 }
 const c=client(new Map([['yz_progress_half',JSON.stringify({percent:30,videoPercent:100,updatedAt:'2026-12-01T10:00:00Z'})]]));assert.ok(c.api.readLearningProgress('half').percent<100);
});
test('cloud-only badges work on another device; legacy cloud 100 preserved; payload carries milestones',()=>{
 const c=client(new Map(),{watched:{percent:30,completionVersion:2,watchedAt:'2026-12-05T10:00:00Z',updatedAt:'2026-12-05T10:00:00Z'},old:{percent:100,updatedAt:'2026-12-01T10:00:00Z'}});
 assert.ok(c.api.readLearningProgress('watched').watchedAt);assert.equal(c.api.readLearningProgress('old').percent,100);
 c.api.writeLearningProgress('direct',{completedAt:'2026-12-05T10:02:00Z'});assert.equal(c.calls.at(-1).value.percent,100);assert.equal(c.calls.at(-1).value.completionVersion,2);assert.ok(c.calls.at(-1).value.completedAt);
});
