const params = new URLSearchParams(location.search), status = document.querySelector('#status'), video = document.querySelector('video');
const data = {run: params.get('run') || 'control', userAgent: navigator.userAgent, version: shaka.Player.version, rows: [], state: 'ready'};
let player, done = false, progressStart=0, sampleTimer, routeTimer, routeStartIndex=0;
async function bounded(promise, phase, ms=20000){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>{log('phase.timeout',{phase,...snapshot()});reject(new Error(phase+' timeout'));},ms);})]);}finally{clearTimeout(timer);}}
const log = (kind, fields = {}) => {data.rows.push({at: Math.round(performance.now()), kind, ...fields});status.textContent = JSON.stringify(data, null, 2);};
async function save(state) {data.state = state;status.textContent = JSON.stringify(data, null, 2);await fetch('/results', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});}
function snapshot() {return {time:video.currentTime,readyState:video.readyState,paused:video.paused,error:video.error?.code||null,wireless:video.webkitCurrentPlaybackTargetIsWireless??null,source:video.currentSrc.startsWith('blob:')?'blob':video.currentSrc?'url':'empty',buffered:Array.from({length:video.buffered.length},(_,i)=>[video.buffered.start(i),video.buffered.end(i)])};}
for (const type of ['encrypted','waitingforkey','loadedmetadata','playing','waiting','stalled','ended','error']) video.addEventListener(type, () => log('media.'+type,snapshot()));
video.addEventListener('webkitplaybacktargetavailabilitychanged',e=>log('airplay.availability',{availability:e.availability}));
video.addEventListener('webkitcurrentplaybacktargetiswirelesschanged',()=>{
  const wireless=video.webkitCurrentPlaybackTargetIsWireless;
  log('airplay.wireless',{wireless,...snapshot()});save(data.state);
  clearInterval(routeTimer);
  if(!wireless)return;
  const started=performance.now(),initial=video.currentTime;
  routeTimer=setInterval(()=>{
    log('airplay.sample',snapshot());
    const elapsed=performance.now()-started;
    if(elapsed>=30000||video.error){
      clearInterval(routeTimer);
      const routeErrors=data.rows.slice(routeStartIndex).filter(r=>r.kind==='shaka.error'||r.kind==='media.error');
      const progressed=video.currentTime-initial>2&&!video.error&&routeErrors.length===0;
      log('airplay.complete',{...snapshot(),progress:video.currentTime-initial});
      save(routeErrors.length?'airplay-errors':progressed?'airplay-progress':'airplay-no-progress');
    }else if(Math.round(elapsed/1000)%5===0)save('airplay-observing');
  },1000);
});
document.querySelector('#airplay').onclick=()=>{routeStartIndex=data.rows.length;log('airplay.picker');video.webkitShowPlaybackTargetPicker();};
// Observe only event type, message type and key status; never retain SPC/CKC/initData.
const create = MediaKeys.prototype.createSession;
MediaKeys.prototype.createSession = function(...args) {const session=create.apply(this,args);log('eme.createSession');
  session.addEventListener('message', e=>log('eme.message',{type:e.messageType}));
  session.addEventListener('keystatuseschange',()=>{const statuses=[];session.keyStatuses.forEach(s=>statuses.push(s));log('eme.keystatuseschange',{statuses});});return session;};
const generate=MediaKeySession.prototype.generateRequest;
MediaKeySession.prototype.generateRequest=function(...args){
  log('eme.generateRequest.call');
  try{const promise=generate.apply(this,args);promise.then(()=>log('eme.generateRequest.resolve'),e=>log('eme.generateRequest.reject',{name:e.name}));return promise;}
  catch(e){log('eme.generateRequest.throw',{name:e.name});throw e;}
};
document.querySelector('#run').onclick = async () => {
  document.querySelector('#run').disabled=true;
  try {
    shaka.polyfill.installAll();
    if(params.get('legacy')==='1') shaka.polyfill.PatchedMediaKeysApple.install();
    const fixtures=await (await fetch('/fixtures.json')).json(), fixture=fixtures[Number(params.get('fixture')||0)];
    data.fixture=fixture.name;data.mode=params.get('legacy')==='1'?'legacy':'modern';
    player=new shaka.Player();await player.attach(video);
    const config=fixture.config;
    let activeHeaders=config.drm.advanced['com.apple.fps'].headers||{};
    delete config.drm.advanced['com.apple.fps'].headers;
    const fairplay=shaka.drm?.FairPlay||shaka.util.FairPlayUtils;
    if(Number(params.get('fixture'))>=2&&fairplay){
      player.getNetworkingEngine().registerRequestFilter(fairplay.ezdrmFairPlayRequest);
      player.getNetworkingEngine().registerResponseFilter(fairplay.commonFairPlayResponse);
      if(params.get('legacy')==='1')config.drm.initDataTransform=fairplay.ezdrmInitDataTransform;
    }
    if(params.has('mse'))config.streaming={...config.streaming,useNativeHlsForFairPlay:params.get('mse')!=='1'};
    player.configure(config);
    player.addEventListener('error',e=>log('shaka.error',{code:e.detail.code,category:e.detail.category}));
    player.addEventListener('buffering',e=>log('shaka.buffering',{buffering:e.buffering}));
    player.getNetworkingEngine().registerRequestFilter((type,request)=>{if(type===2)Object.assign(request.headers,activeHeaders);log('network.request',{type});});
    player.getNetworkingEngine().registerResponseFilter((type,r)=>log('network.response',{type,status:r.status}));
    log('load.start');await save('loading');
    const trials=Number(params.get('trials')||1);
    const watchdog=setTimeout(()=>{if(!done){done=true;clearInterval(sampleTimer);log('timeout',snapshot());save('timeout');}},Math.max(45000,trials*15000));
    const manifest=params.get('live')==='1'?location.origin+'/live.m3u8?fixture='+Number(params.get('fixture')||0):fixture.manifest;
    await bounded(player.load(manifest,params.has('start')?Number(params.get('start')):null),'load');log('load.complete',{...snapshot(),live:player.isLive()});await bounded(video.play(),'play');progressStart=video.currentTime;
    sampleTimer=setInterval(()=>log('sample',snapshot()),1000);
    await new Promise(resolve=>setTimeout(resolve,Number(params.get('duration')||12000)));
    for(let trial=1;trial<trials;trial++){
      log('trial.complete',{trial,...snapshot()});await save('running');
      if(video.error||video.currentTime<0.5){log('trial.failed',{trial});throw new Error('Trial did not progress');}
      await player.unload();await bounded(player.load(fixture.manifest),'reload');await bounded(video.play(),'replay');progressStart=video.currentTime;
      await new Promise(resolve=>setTimeout(resolve,2500));
    }
    if(params.get('sequence')==='1') {await player.unload();log('sequence.unloaded');
      const next=fixtures[params.has('next')?Number(params.get('next')):Number(params.get('fixture')||0)];
      activeHeaders=next.config.drm.advanced['com.apple.fps'].headers||{};delete next.config.drm.advanced['com.apple.fps'].headers;
      player.configure(next.config);log('sequence.next',{fixture:next.name});
      await bounded(player.load(next.manifest),'next-load');await bounded(video.play(),'next-play');progressStart=video.currentTime;await new Promise(resolve=>setTimeout(resolve,10000));}
    if(!done){done=true;clearTimeout(watchdog);clearInterval(sampleTimer);log('control.complete',{...snapshot(),progress:video.currentTime-progressStart});await save(video.currentTime-progressStart>2&&!video.error&&!data.rows.some(r=>r.kind==='shaka.error'||(r.kind==='media.error'&&r.error))?'playback-progress':'no-progress');}
  }catch(e){done=true;clearInterval(sampleTimer);log('failure',{code:e.code||null,name:e.name||null});await save('failed');}
};
