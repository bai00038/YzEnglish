import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const nativeRequire = createRequire(import.meta.url);
const code = (await build({entryPoints:['src/app/components/SceneVideoControls.tsx'],bundle:true,format:'cjs',platform:'node',write:false,
  alias:{'@':new URL('../../src',import.meta.url).pathname},external:['react'],loader:{'.css':'empty'},jsx:'automatic'})).outputFiles[0].text;
function load(react = React) {
  const m={exports:{}};new Function('require','module','exports',code)(name=>name==='react'?react:nativeRequire(name),m,m.exports);return m.exports;
}
const {SceneVideoControls,formatVideoTime}=load();
const props=(overrides={})=>({player:{paused:true,currentTime:23,duration:65},frameRef:{current:null},onToggle(){},onSeek(){},...overrides});
const render=p=>renderToStaticMarkup(React.createElement(SceneVideoControls,p));
test('timestamps are finite whole seconds with padded seconds',()=>{
  assert.equal(formatVideoTime(23.9),'0:23');assert.equal(formatVideoTime(65),'1:05');
  assert.equal(formatVideoTime(NaN),'0:00');assert.equal(formatVideoTime(Infinity),'0:00');assert.equal(formatVideoTime(-2),'0:00');
});
test('controls use the audio master time, expose no audio controls and show central play only when paused',()=>{
  const html=render(props());assert.match(html,/0:23.*1:05/);assert.match(html,/max="65"/);assert.match(html,/value="23"/);
  assert.match(html,/scene-transport-center/);assert.match(html,/aria-label="播放整集"/);assert.match(html,/aria-label="全屏播放"/);
  assert.doesNotMatch(html,/静音|音量|Volume|Mute|倍速|设置/);
  const playing=render(props({player:{paused:false,currentTime:28,duration:65}}));
  assert.doesNotMatch(playing,/scene-transport-center/);assert.match(playing,/aria-label="暂停播放"/);
  const unloaded=render(props({player:{paused:true,currentTime:0,duration:NaN}}));assert.match(unloaded,/disabled=""/);assert.match(unloaded,/0:00.*0:00/);
});
function elements(node) {return !node||typeof node!=='object'?[]:[node,...React.Children.toArray(node.props?.children).flatMap(elements)];}
test('picture and button invoke the supplied episode transport; slider clamps seeking without controlling audio',()=>{
  const hooks={...React,useEffect(){},useState:initial=>[typeof initial==='function'?initial():initial,()=>{}],useRef:current=>({current}),useCallback:fn=>fn};
  const {SceneVideoControls:Controls}=load(hooks);
  let toggles=0;const seeks=[];
  const tree=Controls(props({onToggle:()=>toggles++,onSeek:value=>seeks.push(value)}));const all=elements(tree);
  all.find(n=>n.props?.className==='scene-transport-surface').props.onClick();
  all.find(n=>n.props?.['aria-label']==='播放整集').props.onClick();assert.equal(toggles,2);
  const slider=all.find(n=>n.type==='input');
  for(const value of ['17.5','200','-5','invalid']) slider.props.onChange({target:{value}});
  assert.deepEqual(seeks,[17.5,65,0]);
});
