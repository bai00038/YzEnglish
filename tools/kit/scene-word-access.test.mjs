import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
const require=createRequire(import.meta.url);
const code=(await build({entryPoints:['src/app/components/SceneKitText.tsx'],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react'],define:{'import.meta.env':'{}'},loader:{'.css':'empty'},alias:{'@':new URL('../../src',import.meta.url).pathname},plugins:[{name:'access-fixtures',setup(b){
  b.onLoad({filter:/[\\/]data[\\/]membership.ts$/},()=>({contents:'export const useMembershipAccess=()=>({isUnlocked:false});',loader:'ts'}));
  b.onLoad({filter:/[\\/]components[\\/](?:KitLearningActions|MembershipUnlockModal).tsx$/},args=>({contents:`export const ${args.path.endsWith('KitLearningActions.tsx')?'KitLearningActions':'MembershipUnlockModal'}=()=>null;`,loader:'ts'}));
  b.onLoad({filter:/[\\/]data[\\/]kit-audio.ts$/},()=>({contents:'export const playKitExample=()=>{}; export const playKitTts=()=>{}; export const useKitAudio=()=>({});',loader:'ts'}));
}}]})).outputFiles[0].text;
function nodes(node){return !node||typeof node!=='object'?[]:[node,...React.Children.toArray(node.props?.children).flatMap(nodes)];}
function scenario(sceneId,isFreeExperience) {
  const entry={id:'word-card',kind:'word',key:'card',text:'card',meaningZh:'卡',occurrences:[{sceneId,anchor_start:0,anchor_line:'card',displayExample:'card'}]};
  const slots=[];let cursor=0;let memo;
  const hooks={...React,useEffect(){},useLayoutEffect(){},useMemo:fn=>fn(),useRef:()=>({current:null}),useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=i===1?{words:[entry],expressions:[],chunks:[],collections:[]}:typeof initial==='function'?initial():initial;return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];}};
  const m={exports:{}};
  new Function('require','module','exports','window',code)(id=>id==='react'?hooks:require(id),m,m.exports,{matchMedia:()=>({matches:true})});
  const render=()=>{cursor=0;return m.exports.SceneKitText({text:'card',sceneId,anchorStart:0,isFreeExperience});};
  const trigger=nodes(render()).find(n=>n.type==='button'&&n.props.className?.startsWith('scene-kit-word'));
  let stopped=false;trigger.props.onClick({stopPropagation(){stopped=true;},currentTarget:{}});
  const all=nodes(render());return {all,stopped};
}
test('all three free lessons open a word card for anonymous visitors without opening membership',()=>{
  for(const id of ['FD-01-001','ST-01-001','SH-01-005']){
    const {all,stopped}=scenario(id,true);assert.ok(stopped);
    assert.equal(all.find(n=>n.type==='button'&&n.props.className?.startsWith('scene-kit-word')).props['aria-expanded'],true);
    assert.equal(all.find(n=>n.type?.name==='MembershipUnlockModal').props.open,false);
  }
});
test('member-only scenes retain their anonymous membership gate',()=>{
  const {all}=scenario('HC-06-001',false);
  assert.notEqual(all.find(n=>n.type==='button'&&n.props.className?.startsWith('scene-kit-word')).props['aria-expanded'],true);
  assert.equal(all.find(n=>n.type?.name==='MembershipUnlockModal').props.open,true);
});
