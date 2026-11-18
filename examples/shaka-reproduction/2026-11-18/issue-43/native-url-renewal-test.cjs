const assert=require("node:assert/strict");
const {createNativeUrlRenewal}=require("./native-url-renewal.js");
function setup(extra={}) {
 let time=100000, nextId=0;const timers=new Map(),loads=[],errors=[];
 const video={paused:false,currentTime:42,playCalls:0,pauseCalls:0,play(){this.playCalls++;this.paused=false;return Promise.resolve();},pause(){this.pauseCalls++;this.paused=true;}};
 const player={isLive:()=>false,seekRange:()=>({start:0,end:100}),load:async(...args)=>{loads.push(args);}};
 const options={player,video,getFreshUrl:async()=>({url:"https://example.invalid/new",expiresAt:time+120000}),initialExpiresAt:160000,leadMs:30000,onError:e=>errors.push(e),now:()=>time,setTimer:(fn,ms)=>{timers.set(++nextId,{fn,at:time+ms});return nextId;},clearTimer:id=>timers.delete(id),...extra};
 const control=createNativeUrlRenewal(options);
 return {control,video,player,loads,errors,timers,options,setTime:t=>{time=t;},async advance(t){time=t;for(const[id,v]of [...timers])if(v.at<=time){timers.delete(id);v.fn();}await new Promise(resolve=>setImmediate(resolve));}};
}
(async()=>{
 let h=setup();await h.advance(129999);assert.equal(h.loads.length,0);await h.advance(130000);assert.deepEqual(h.loads,[["https://example.invalid/new",42]]);assert.equal(h.video.playCalls,1);assert.equal(h.timers.size,1);h.control.stop();assert.equal(h.timers.size,0);console.log("PASS proactive expiry renewal, VOD position, playing state and next scheduling");
 h=setup();h.video.paused=true;await h.control.renewNow();assert.equal(h.video.pauseCalls,1);assert.equal(h.video.playCalls,0);h.control.stop();console.log("PASS paused VOD remains paused");
 h=setup();h.player.isLive=()=>true;h.video.currentTime=90;let old=true;h.player.seekRange=()=>old?{start:50,end:100}:{start:150,end:200};h.player.load=async(...args)=>{h.loads.push(args);old=false;};await h.control.renewNow();assert.equal(h.loads[0][1],null);assert.equal(h.video.currentTime,190);h.control.stop();console.log("PASS live-edge offset preserved against refreshed seek range");
 h=setup();h.player.isLive=()=>true;h.video.currentTime=0;let count=0;h.player.seekRange=()=>++count===1?{start:0,end:100}:{start:195,end:200};await h.control.renewNow();assert.equal(h.video.currentTime,195);h.control.stop();console.log("PASS old live offset clamps into available window");
 h=setup();h.player.isLive=()=>true;h.video.currentTime=90;let rangeCalls=0;h.player.seekRange=()=>++rangeCalls===1?{start:50,end:100}:{start:0,end:0};h.player.load=async()=>{h.video.currentTime=190;};await h.control.renewNow();assert.equal(h.video.currentTime,190);h.control.stop();console.log("PASS unavailable post-load seek range preserves native position");
 let resolve;h=setup({getFreshUrl:()=>new Promise(r=>resolve=r)});const first=h.control.renewNow(),second=h.control.renewNow();assert.equal(first,second);h.video.paused=true;resolve({url:"https://example.invalid/new",expiresAt:300000});await first;assert.equal(h.video.pauseCalls,1);assert.equal(h.loads.length,1);h.control.stop();console.log("PASS concurrent renewal deduplicates and observes latest pre-load pause intent");
 h=setup({getFreshUrl:async()=>({url:"https://example.invalid/new",expiresAt:130001})});await assert.rejects(h.control.renewNow(),/expiry/);assert.equal(h.loads.length,0);assert.equal(h.timers.size,0);console.log("PASS inadequate TTL rejected before reload without retry");
 h=setup();h.player.load=async()=>{throw new Error("load failed");};await h.advance(130000);assert.equal(h.errors.length,1);assert.equal(h.timers.size,0);await assert.rejects(h.control.renewNow(),/stopped/);console.log("PASS load failure is reported once and stops automatic renewal");
 h=setup();h.video.play=async()=>{throw new Error("autoplay denied");};await assert.rejects(h.control.renewNow(),/autoplay/);assert.equal(h.timers.size,0);console.log("PASS autoplay rejection surfaces without retry");
 h=setup({getFreshUrl:()=>new Promise(r=>resolve=r)});const waiting=h.control.renewNow();h.control.stop();resolve({url:"https://example.invalid/new",expiresAt:300000});assert.equal((await waiting).status,"stopped");assert.equal(h.loads.length,0);console.log("PASS stop while fetching prevents reload");
})().catch(e=>{console.error(e);process.exitCode=1;});
