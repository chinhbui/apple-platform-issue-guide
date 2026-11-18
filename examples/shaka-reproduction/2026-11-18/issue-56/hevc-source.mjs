import fs from 'node:fs';
import vm from 'node:vm';
globalThis.shaka={util:{},codec:{},transmuxer:{},metadata:{},media:{},log:{warning(){},debug(){},error(){},alwaysWarn(){}},device:{}};
globalThis.goog={provide(n){let o=globalThis;for(const p of n.split('.'))o=o[p]??={};},require(){},requireType(){},DEBUG:false,asserts:{assert(b,s){if(!b)throw Error(s);}}};
Map.prototype.getOrInsertComputed??=function(k,f){if(!this.has(k))this.set(k,f(k));return this.get(k);};
shaka.util.ManifestParserUtils={ContentType:{VIDEO:'video',AUDIO:'audio'}};
shaka.transmuxer.TransmuxerEngine={registerTransmuxer(){},PluginPriority:{PREFERRED:1}};
const repo='private-source';
const state=process.argv[2]||'before';
for(const p of ['util/buffer_utils','util/uint8array_utils','util/exp_golomb','util/lazy','util/error','transmuxer/transmuxer_utils','codec/h264','codec/h265','util/ts_parser','util/mp4_generator','transmuxer/base_transmuxer','transmuxer/ts_transmuxer'])vm.runInThisContext(fs.readFileSync(p==='codec/h265'&&state==='before'?'h265-before.js':`${repo}/lib/${p}.js`,'utf8'),{filename:p});
const t=new shaka.transmuxer.TsTransmuxer('video/mp2t');
const rows=[];let active;
const C=shaka.codec.H265,parse=C.parseFrame;
C.parseFrame=function(nalus,frame){const ok=parse.call(this,nalus,frame);const retained=[];for(let o=0;o<frame.data.length;){const n=new DataView(frame.data.buffer,frame.data.byteOffset+o).getUint32(0);retained.push(frame.data[o+4]>>1&63);o+=4+n;}rows.push({segment:active,input:nalus.map(n=>n.type),retained,ok});return ok;};
fs.mkdirSync(`hevc-${state}`,{recursive:true});
const stream={id:1,encrypted:false,drmInfos:[],language:'und',width:128,height:72,codecs:'hvc1.1.6.L30.90'};
for(active=0;active<4;active++){
 const reference={discontinuitySequence:0,startTime:active,endTime:active+1,getUris:()=>[`${active}.ts`]};
 const out=await t.transmux(fs.readFileSync(`fixtures/hevc/${active}.ts`),stream,reference,4.16,'video');
 if(out.init)fs.writeFileSync(`hevc-${state}/${active}-init.mp4`,out.init);
 fs.writeFileSync(`hevc-${state}/${active}.m4s`,out.data);
}
const leading=rows.filter(r=>r.input.some(n=>n===8||n===9));
const missing=leading.filter(r=>!r.retained.some(n=>n===8||n===9));
fs.writeFileSync(`logs/hevc-${state}-nal.json`,JSON.stringify({rows,leadingPictures:leading.length,droppedLeadingSlices:missing.length},null,2));
console.log({state,accessUnits:rows.length,leadingPictures:leading.length,droppedLeadingSlices:missing.length});
if(missing.length)process.exitCode=1;
