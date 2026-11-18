import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../package.json', import.meta.url))('playwright');
let state='before';
const server=http.createServer((q,r)=>{if(q.url==='/'){
 r.setHeader('Content-Type','text/html');return r.end('<video muted></video><script>window.CLOSURE_BASE_PATH="/private-source/node_modules/google-closure-library/closure/goog/";</script><script src="/private-source/node_modules/google-closure-library/closure/goog/base.js"></script><script src="/private-source/dist/deps.js"></script><script src="/private-source/shaka-player.uncompiled.js"></script>');
}try{let f=path.resolve('.','.'+q.url);if(['before','offset'].includes(state)&&q.url.endsWith('/lib/codec/h265.js'))f='h265-before.js';if(['before','rasl'].includes(state)&&q.url.endsWith('/lib/util/ts_parser.js'))f='ts-parser-before.js';if(['before','rasl'].includes(state)&&q.url.endsWith('/lib/media/media_source_engine.js'))f='mse-before.js';r.setHeader('Content-Type',q.url.endsWith('.js')?'text/javascript':q.url.endsWith('.m3u8')?'application/vnd.apple.mpegurl':'application/octet-stream');r.end(fs.readFileSync(f));}catch{r.writeHead(404).end();}});
await new Promise(r=>server.listen(18707,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});const results=[];
try{for(state of ['before','rasl','offset','combined']){
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:18707/');
 await page.waitForFunction(()=>window.shaka?.Player!=null);
 const result=await page.evaluate(async()=>{
  const video=document.querySelector('video'),events=[];
  const controls=[];
  const fixture=await(await fetch('/fixtures/hevc/2.ts')).arrayBuffer();
  for(const [name,previous] of [
    ['cold',null],
    ['contiguous',{streamId:1,endTime:2,discontinuitySequence:0}],
    ['stream switch',{streamId:2,endTime:2,discontinuitySequence:0}],
    ['discontinuity',{streamId:1,endTime:2,discontinuitySequence:1}],
    ['nonconsecutive',{streamId:1,endTime:1,discontinuitySequence:0}],
  ]) {
   const engine=Object.create(shaka.media.MediaSourceEngine.prototype);
   engine.tsParsers_=new Map();engine.lastVideoSegment_=previous;
   const info=engine.getTimestampAndDispatchMetadata('video',fixture,{startTime:2,endTime:3,discontinuitySequence:0},{id:1},'video/mp2t');
   controls.push({name,continues:info.startsMidGop});
  }
  const d=Object.getOwnPropertyDescriptor(SourceBuffer.prototype,'timestampOffset');Object.defineProperty(SourceBuffer.prototype,'timestampOffset',{...d,set(v){events.push({event:'offset',value:v});d.set.call(this,v);}});
  const append=SourceBuffer.prototype.appendBuffer;SourceBuffer.prototype.appendBuffer=function(b){events.push({event:'append',bytes:b.byteLength,offset:this.timestampOffset});return append.call(this,b);};
  shaka.polyfill.installAll();const player=new shaka.Player();await player.attach(video);player.addEventListener('error',e=>events.push({event:'error',code:e.detail.code}));
  await player.load('/fixtures/hevc/index.m3u8');const ended=new Promise(r=>video.addEventListener('ended',()=>r(true),{once:true}));await video.play();
  const didEnd=await Promise.race([ended,new Promise(r=>setTimeout(()=>r(false),8000))]);const out={ended:didEnd,frames:video.getVideoPlaybackQuality().totalVideoFrames,buffered:Array.from({length:video.buffered.length},(_,i)=>[video.buffered.start(i),video.buffered.end(i)]),events,controls};await player.destroy();return out;
 });results.push({state,...result,errors});console.log(JSON.stringify(results.at(-1)));await page.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync('logs/hevc-player.json',JSON.stringify(results,null,2));}
