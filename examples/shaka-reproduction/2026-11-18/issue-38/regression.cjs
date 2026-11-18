const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), assert = require("node:assert/strict"), crypto = require("node:crypto");
const parser = require("@babel/parser");
function methods(file, names, ctx) {
 const text=fs.readFileSync(file,"utf8"), ast=parser.parse(text), found={};
 function walk(n) { if(!n || typeof n!=="object")return; if(n.type==="ClassMethod"&&names.includes(n.key.name)) {const code=text.slice(n.start,n.end).replace(/^static /,"");found[n.key.name]=vm.runInContext(`({${code}})`,ctx)[n.key.name];console.log(JSON.stringify({file:path.relative(__dirname,file),method:n.key.name,line:n.loc.start.line,end:n.loc.end.line,sha256:crypto.createHash("sha256").update(text).digest("hex")}));}for(const [k,v] of Object.entries(n))if(k!=="loc")if(Array.isArray(v))v.forEach(walk);else walk(v); } walk(ast); assert.equal(Object.keys(found).length,names.length);return found;
}
let failed=0;
for(const side of ["before","after"]) {
 const StreamUtils={nextTrackId_:0,html5TrackToShakaTrack:t=>t};
 const ctx=vm.createContext({shaka:{util:{StreamUtils,LanguageUtils:{normalize:s=>s}}},goog:{asserts:{assert}}});
 Object.assign(StreamUtils,methods(path.join(__dirname,`source-${side}/lib/util/stream_utils.js`),["html5TrackId","html5AudioTrackToTrack"],ctx));
 const real=methods(path.join(__dirname,`source-${side}/lib/player.js`),["selectAudioTrack","switchHtml5Track_"],ctx);
 const track=(language="en",kind="")=>({id:"",label:"",language,kind,enabled:false});
 const cases={
  "empty native IDs deactivate previous":p=>{p.video_.audioTracks[0].enabled=true;p.switchHtml5Track_(p.video_.audioTracks[1]);assert.deepEqual(p.video_.audioTracks.map(t=>t.enabled),[false,true]);},
  "missing role permits selection":p=>{const b=p.video_.audioTracks[1];b.language="es";p.selectAudioTrack(StreamUtils.html5AudioTrackToTrack(b));assert.equal(b.enabled,true);},
  "same metadata preserves rendition identity":p=>{const b=p.video_.audioTracks[1];p.video_.audioTracks.forEach(t=>t.kind="main");p.selectAudioTrack(StreamUtils.html5AudioTrackToTrack(b));assert.deepEqual(p.video_.audioTracks.map(t=>t.enabled),[false,true]);},
  "A B A repeated switches remain exclusive":p=>{for(const i of [0,1,0,1,0]){p.switchHtml5Track_(p.video_.audioTracks[i]);assert.equal(p.video_.audioTracks.filter(t=>t.enabled).length,1);assert.equal(p.video_.audioTracks[i].enabled,true);}},
  "recover multiple enabled tracks":p=>{p.video_.audioTracks.forEach(t=>t.enabled=true);p.switchHtml5Track_(p.video_.audioTracks[1]);assert.deepEqual(p.video_.audioTracks.map(t=>t.enabled),[false,true]);}
 };
 for(const [name,run] of Object.entries(cases)) { const p={...real,video_:{audioTracks:[track(),track()]},manifest_:null,playhead_:null,config_:{accessibility:{handleForcedSubtitlesAutomatically:false}},getActiveHtml5VideoTrack_:()=>null,onVariantChanged_:()=>{},checkAudioTracksChanged_:()=>{}};let pass=true;try{run(p);}catch(e){pass=false;}console.log(`${side}: ${pass?"PASS":"FAIL"} ${name}`);if(pass!==(side==="after"))failed++; }
}
assert.equal(failed,0,"All five checks must fail before and pass after");console.log("PASS: 5 red / 5 green against actual pinned Shaka methods");
