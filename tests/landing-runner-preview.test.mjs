import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mountRunnerClip} from '../js/runner-preview-clip.mjs';

test('the two previews use the shipped 3D clip and its poster',()=>{
  for(const file of ['index.html','landing.html']){
    const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const video=html.match(/<video[^>]+old-city\.mp4[^>]*>/)?.[0] || '';
    assert.ok(video.includes('preload="none"') && video.includes('poster="assets/runner/old-city.jpg"'));
  }
  const movie=readFileSync(new URL('../assets/runner/old-city.mp4',import.meta.url));
  assert.equal(movie.toString('ascii',4,8),'ftyp');
});

test('preview honors manual playback, reduced motion, visibility and active rounds',t=>{
  const doc=new EventTarget(),win=new EventTarget(),motion=new EventTarget();
  let visibility;doc.body={};doc.hidden=false;motion.matches=true;
  const globals={document:doc,window:win,matchMedia:()=>motion,
    IntersectionObserver:class {constructor(callback){visibility=value=>callback([{isIntersecting:value}]);}observe(){}disconnect(){}},
    MutationObserver:class {observe(){}disconnect(){}}};
  for(const [name,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  const toggle=new EventTarget();toggle.setAttribute=()=>{};
  let plays=0,paused=true;
  const video={isConnected:true,async play(){plays++;paused=false;},pause(){paused=true;}};
  const life=mountRunnerClip(video,toggle);
  visibility(true);assert.equal(plays,0);
  toggle.dispatchEvent(new Event('click'));assert.equal(plays,1);
  win.__lootlinguaRunnerInputActive=true;win.dispatchEvent(new Event('lootlingua:runner-input-active'));assert.ok(paused);
  win.__lootlinguaRunnerInputActive=false;win.dispatchEvent(new Event('lootlingua:runner-input-inactive'));assert.equal(plays,2);
  visibility(false);assert.ok(paused);visibility(true);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.ok(paused);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(plays,4);
  toggle.dispatchEvent(new Event('click'));visibility(false);visibility(true);assert.equal(plays,4);
  life.destroy();assert.ok(life.closed);assert.ok(paused);
});