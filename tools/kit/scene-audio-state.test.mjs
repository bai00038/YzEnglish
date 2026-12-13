import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
const code=(await build({entryPoints:['src/data/kit-audio.ts'],bundle:true,write:false,format:'cjs',platform:'node',external:['react'],plugins:[{name:'media-fixture',setup(b){
 b.onLoad({filter:/[\\/]data[\\/]kit.ts$/},()=>({contents:`export const normalizeKitText=t=>t.toLowerCase();export const loadKitAudioIndex=async()=>({card:{audioUrl:'/card.mp3'}});export const loadKitClipsIndex=async()=>({'A@1.00':{audioUrl:'/clip.mp3'}});`,loader:'ts'}));
 b.onLoad({filter:/[\\/]data[\\/]oss-content.ts$/},()=>({contents:`export const fetchEpisodeDetail=async()=>({});export const fetchManifestScenes=async()=>[];`,loader:'ts'}));
 b.onLoad({filter:/[\\/]data[\\/]membership.ts$/},()=>({contents:`export const SECURE_MEMBERSHIP_ENABLED=false;export const requestProtectedAssetUrl=async()=>'';`,loader:'ts'}));
}}]})).outputFiles[0].text;
function fixture(){
 let lessonPauses=0;
 class Audio{pause(){} removeAttribute(){} load(){} set src(value){this.url=value;} get src(){return this.url;}}
 const m={exports:{}};
 new Function('require','module','exports','document','Audio','cancelAnimationFrame',code)(createRequire(import.meta.url),m,m.exports,{querySelectorAll:()=>[{pause(){lessonPauses++;}}]},Audio,()=>{});
 return {api:m.exports,pauses:()=>lessonPauses};
}
test('popover pronunciation and examples preserve lesson playback; ordinary kit playback retains exclusive audio',async()=>{
 const {api,pauses}=fixture();
 await api.playKitTts('card',null,{interruptMedia:false});assert.equal(pauses(),0);
 await api.playKitExample({sceneId:'A',anchor_start:1},{interruptMedia:false});assert.equal(pauses(),0);
 await api.playKitTts('card');assert.equal(pauses(),1);
 await api.playKitExample({sceneId:'A',anchor_start:1});assert.equal(pauses(),2);
 api.stopKitAudio();assert.equal(pauses(),2);
});
