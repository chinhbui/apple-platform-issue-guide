const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
process.chdir(__dirname);
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report=JSON.parse(fs.readFileSync('logs/browser-hevc-compiled.json'));
const get=name=>report.results.find(row=>row.name===name);
const old=get('release-avc-warm');
assert(old.events.some(e=>e.event==='shakaError'&&e.code===3018));
for(const name of ['fixed-avc-warm','fixed-avc-cold-1.2','fixed-avc-seek-1.2','fixed-hevc-warm']){
 const row=get(name);assert(row.final.ended,name);assert(!row.timedOut,name);
 assert.deepEqual(row.pageErrors,[],name);
 assert(!row.events.some(e=>['shakaError','loadOrPlayException','error'].includes(e.event)),name);
}
for(const name of ['fixed-avc-warm','fixed-hevc-warm']){
 const row=get(name);assert.equal(row.final.frames,100,name);
 assert.deepEqual(row.final.buffered,[[0.08,4.08]],name);
}
assert.equal(hash(report.build.path),report.build.sha256);
const files=['lib/codec/h265.js','lib/util/ts_parser.js','lib/media/media_source_engine.js',
 'test/codec/h265_unit.js','test/media/media_source_engine_unit.js'];
const provenance={baseCommit:report.commit,patchSha256:hash('hevc-continuity-fix.patch'),
 bundle:report.build,workerSha256:hash('private-source/dist/shaka-player.transmuxer-worker.js'),
 source:files.map(file=>({file,sha256:hash(path.join('private-source',file))})),
 verified:{old3018:true,fixedAvcFrames:100,fixedHevcFrames:100,continuousBuffer:[0.08,4.08],seekControls:true}};
fs.writeFileSync('logs/hevc-compiled-verification.json',JSON.stringify(provenance,null,2));
console.log('Compiled candidate: AVC and HEVC 100 frames, continuous buffers, seek controls and artifact hashes pass.');
