import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const code=(await build({entryPoints:['src/app/hooks/useMobileStudyVideo.ts'],bundle:true,platform:'node',format:'cjs',write:false,external:['react']})).outputFiles[0].text;
function setup({initialTop=500, headingOffset=0, videoTop=0}={}) {
  let cursor=0, top=initialTop, frameId=0;
  const slots=[], effects=[], frames=new Map(), listeners=new Map(), scrolls=[];
  const add=(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn);};
  const remove=(name,fn)=>listeners.get(name)?.delete(fn);
  const emit=(name,event={})=>{for(const fn of listeners.get(name)||[])fn(event);};
  const effect=(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((v,n)=>v!==old.deps[n])){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn();});}};
  const react={useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=v;}];},useRef(initial){const i=cursor++;return slots[i]??=( {current:initial} );},useCallback(fn){cursor++;return fn;},useEffect:effect,useLayoutEffect:effect};
  const section={getBoundingClientRect:()=>({top}),querySelector:()=>({getBoundingClientRect:()=>({top:top+headingOffset})}),closest:()=>({querySelector:()=>({getBoundingClientRect:()=>({height:219.375,bottom:videoTop+219.375})})})};
  const sectionRef={current:section};
  const window={innerWidth:390,innerHeight:844,matchMedia:()=>({matches:true,addEventListener(){},removeEventListener(){}}),
    addEventListener:add,removeEventListener:remove,clearTimeout(){},setTimeout(){return 1;},
    requestAnimationFrame(fn){frames.set(++frameId,fn);return frameId;},cancelAnimationFrame(id){frames.delete(id);},
    scrollBy(value){scrolls.push(value);top-=value.top;emit('scroll');}};
  const document={activeElement:null,addEventListener:add,removeEventListener:remove};
  const viewport={height:844,offsetTop:0,addEventListener:add,removeEventListener:remove};window.visualViewport=viewport;
  class Input { closest(){return {}; } }
  const input=new Input();
  const m={exports:{}};
  new Function('require','module','exports','window','document','HTMLInputElement','HTMLTextAreaElement',code)(()=>react,m,m.exports,window,document,Input,class{});
  const render=()=>{cursor=0;const value=m.exports.useMobileStudyVideo(sectionRef,true);while(effects.length)effects.shift()();return value;};
  return {render,scrolls,emit,focusInput(){document.activeElement=input;emit('focusin');},blurInput(){document.activeElement=null;emit('focusout');},resizeKeyboard(height){viewport.height=height;emit('resize');},headingTop:()=>top+headingOffset,setTop(value){top=value;},flush(){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());}};
}
test('docking aligns once; its own scroll event, repeated entry and viewport drift do not trigger corrections',()=>{
  const s=setup();const initial=s.render();initial.enterStudy();s.render();s.flush();
  assert.equal(s.scrolls.length,1);
  assert.equal(s.scrolls[0].top,264.625);
  for(const top of [228,224,231,225,227]) {s.setTop(top);s.emit('scroll');}
  initial.enterStudy();s.flush();s.render();
  assert.equal(s.scrolls.length,1);
});
test('next touch gesture releases docking; leaving the existing dead zone permits a new pass',()=>{
  const s=setup();s.render().enterStudy();s.render();s.flush();
  s.emit('touchstart',{touches:[{clientY:400}]});
  s.emit('touchmove',{touches:[{clientY:380}]});s.render();
  s.setTop(450);s.emit('scroll'); // leave the existing 100px re-arm zone
  s.setTop(210);s.emit('scroll');s.render();s.flush();
  assert.equal(s.scrolls.length,2);
});

test('approaching from above or below aligns the actual heading to the same video-bottom gap',()=>{
  for (const initialTop of [100,500]) {
    const s=setup({initialTop,headingOffset:28,videoTop:12});s.render();
    s.setTop(initialTop<200?270:210);s.emit('scroll');s.render();
    // The CTA/layout may shift before the committed frame is painted.
    s.setTop(initialTop<200?330:190);s.flush();
    assert.equal(s.scrolls.length,1);
    assert.equal(s.headingTop(),12+219.375+16);
    s.emit('scroll');s.flush();assert.equal(s.scrolls.length,1);
  }
});

test('native input focus suspends docking without collapsing video before the keyboard actually opens',()=>{
  const s=setup();s.render();s.focusInput();
  assert.equal(s.render().keyboardOpen,false);
  s.setTop(210);s.emit('scroll');s.render();s.flush();
  assert.equal(s.scrolls.length,0);
  s.resizeKeyboard(500);assert.equal(s.render().keyboardOpen,true);
  s.resizeKeyboard(750);assert.equal(s.render().keyboardOpen,true); // animation noise must not toggle layout
  s.resizeKeyboard(844);assert.equal(s.render().keyboardOpen,false);
  s.blurInput();s.render();s.flush();assert.equal(s.scrolls.length,0);
});
