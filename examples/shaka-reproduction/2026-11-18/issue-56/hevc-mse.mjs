import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../package.json', import.meta.url))('playwright');
const server=http.createServer((q,r)=>{if(q.url==='/'){r.setHeader('Content-Type','text/html');return r.end('<video muted></video>');}try{r.end(fs.readFileSync(path.resolve('.','.'+q.url)));}catch{r.writeHead(404).end();}});
await new Promise(r=>server.listen(18706,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const results=[];
try{for(const state of ['before','after']){
 const page=await browser.newPage();await page.goto('http://127.0.0.1:18706/');
 const result=await page.evaluate(async state=>{
  const video=document.querySelector('video'),ms=new MediaSource(),events=[];
  video.src=URL.createObjectURL(ms);await new Promise(r=>ms.addEventListener('sourceopen',r,{once:true}));
  const sb=ms.addSourceBuffer('video/mp4; codecs="hvc1.1.6.L30.90"');sb.timestampOffset=-1.4;
  for(const name of ['0-init.mp4','0.m4s','1.m4s','2.m4s','3.m4s']){
   const b=await(await fetch(`/hevc-${state}/${name}`)).arrayBuffer();
   await new Promise((resolve,reject)=>{sb.addEventListener('updateend',resolve,{once:true});sb.addEventListener('error',reject,{once:true});sb.appendBuffer(b);});
   events.push({name,buffered:Array.from({length:sb.buffered.length},(_,i)=>[sb.buffered.start(i),sb.buffered.end(i)])});
  }
  ms.endOfStream();const ended=new Promise(r=>video.addEventListener('ended',()=>r(true),{once:true}));await video.play();
  const didEnd=await Promise.race([ended,new Promise(r=>setTimeout(()=>r(false),8000))]);
  return {state,ended:didEnd,frames:video.getVideoPlaybackQuality().totalVideoFrames,dropped:video.getVideoPlaybackQuality().droppedVideoFrames,events,error:video.error?.message};
 },state);
 results.push(result);console.log(JSON.stringify(result));await page.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}
fs.writeFileSync('logs/hevc-mse.json',JSON.stringify(results,null,2));
if(results[1].frames!==100||!results[1].ended)process.exitCode=1;
