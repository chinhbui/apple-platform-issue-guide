import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../package.json', import.meta.url));
const {chromium}=require('playwright');
const root=process.cwd();
const commit='ed8e14db624bea92239f46ec24fa319149e20699';
const fixed=process.env.SHAKA_FIXED_BUNDLE || `sources/shaka-player-${commit}/dist/shaka-player.fixed10703.js`;
const reportPath=process.env.SHAKA_TEST_REPORT || 'logs/browser-fixed.json';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
if(!fs.existsSync(fixed))throw Error(`Build missing: ${fixed}`);
const network=[];
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><video muted playsinline width="512" height="288"></video>');}
 if(req.url==='/favicon.ico'){res.writeHead(204);return res.end();}
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+'/')){res.writeHead(403);return res.end();}
 try{const bytes=fs.readFileSync(file);network.push({url:req.url,status:200,bytes:bytes.length,sha256:sha(bytes),wall:Date.now()});res.setHeader('Content-Type',file.endsWith('.m3u8')?'application/vnd.apple.mpegurl':file.endsWith('.js')?'text/javascript':file.endsWith('.ts')?'video/mp2t':'application/octet-stream');res.end(bytes);}catch{network.push({url:req.url,status:404,wall:Date.now()});res.writeHead(404).end();}
});
await new Promise(r=>server.listen(18705,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const report={date:new Date().toISOString(),commit,build:{path:fixed,sha256:sha(fs.readFileSync(fixed))},browser:browser.version(),results:[],network};
const cases=[
 {name:'release-avc-warm',bundle:'sources/shaka-5.2.12.js',fixture:'exact',start:0},
 {name:'fixed-avc-warm',bundle:fixed,fixture:'exact',start:0},
 {name:'fixed-avc-cold-1.2',bundle:fixed,fixture:'exact',start:1.2},
 {name:'fixed-avc-seek-1.2',bundle:fixed,fixture:'exact',start:0,seek:1.2},
 {name:'fixed-hevc-warm',bundle:fixed,fixture:'hevc',start:0},
];
try{
for(const c of cases){
 console.log('RUN',c.name);const page=await browser.newPage();const consoleLog=[];const errors=[];page.on('console',m=>consoleLog.push({type:m.type(),message:m.text()}));page.on('pageerror',e=>errors.push(e.stack));
 await page.goto('http://127.0.0.1:18705/');
 await page.evaluate(()=>{
  window.events=[];window.done=false;window.loadSettled=false;const v=document.querySelector('video');
  window.state=()=>({wall:performance.now(),time:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:null,ready:v.readyState,ended:v.ended,frames:v.getVideoPlaybackQuality().totalVideoFrames,dropped:v.getVideoPlaybackQuality().droppedVideoFrames,buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)])});
  for(const name of ['loadedmetadata','playing','waiting','stalled','ended','error','seeking','seeked'])v.addEventListener(name,()=>{events.push({event:name,...state(),error:v.error?{code:v.error.code,message:v.error.message}:null});if(name==='ended'||name==='error')done=true;});
  const append=SourceBuffer.prototype.appendBuffer;SourceBuffer.prototype.appendBuffer=function(b){events.push({event:'appendBuffer',bytes:b.byteLength,...state()});this.addEventListener('updateend',()=>events.push({event:'updateend',...state()}),{once:true});return append.call(this,b);};
 });
 await page.addScriptTag({url:'http://127.0.0.1:18705/'+c.bundle});
 const capability=await page.evaluate(()=>({avc:MediaSource.isTypeSupported('video/mp4; codecs="avc1.4d500b"'),hevc:MediaSource.isTypeSupported('video/mp4; codecs="hvc1.1.6.L30.90"')}));
 await page.evaluate(c=>{
  shaka.polyfill.installAll();const v=document.querySelector('video');window.player=new shaka.Player();
  events.push({event:'version',version:shaka.Player.version});
  player.addEventListener('error',e=>{events.push({event:'shakaError',code:e.detail.code,data:e.detail.data,severity:e.detail.severity,...state()});if(e.detail.severity===2)done=true;});
  if(c.seek){window.seekIssued=false;const timer=setInterval(()=>{if(done)return clearInterval(timer);if(!seekIssued&&v.currentTime>=0.4){seekIssued=true;events.push({event:'requestedSeek',target:c.seek,...state()});v.currentTime=c.seek;clearInterval(timer);}},30);}
  (async()=>{try{await player.attach(v);await player.load(`/fixtures/${c.fixture}/index.m3u8`,c.start);loadSettled=true;events.push({event:'loadResolved',...state()});await v.play();}catch(e){loadSettled=true;events.push({event:'loadOrPlayException',code:e.code,message:e.message,...state()});done=true;}})();
 },c);
 let timedOut=false;try{await page.waitForFunction(()=>done,null,{timeout:20000});}catch{timedOut=true;}
 const r={...c,capability,timedOut,events:await page.evaluate(()=>events),final:await page.evaluate(()=>state()),consoleLog,pageErrors:errors};
 report.results.push(r);fs.writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({name:r.name,final:r.final,timedOut,errors:r.events.filter(x=>/Error|Exception/.test(x.event))}));
 await page.evaluate(()=>player.destroy()).catch(()=>{});await page.close();
}
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(reportPath,JSON.stringify(report,null,2));}
