const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const fixtures=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures.json')));
async function playlist(url,role){const response=await fetch(url),text=await response.text();
 const keys=[...text.matchAll(/^#EXT-X-KEY:(.+)$/gm)].map(m=>({method:m[1].match(/METHOD=([^,]+)/)?.[1],format:m[1].match(/KEYFORMAT="([^"]+)"/)?.[1]||'identity',uriHash:hash(m[1].match(/URI="([^"]+)"/)?.[1]||'')}));
 let clock=0;const boundaries=[];for(const line of text.split('\n')){if(line.trim()==='#EXT-X-DISCONTINUITY')boundaries.push(clock);if(line.startsWith('#EXTINF:'))clock+=Number(line.slice(8).split(',')[0]);}
 return {role,status:response.status,bytes:Buffer.byteLength(text),sha256:hash(text),keys,discontinuities:boundaries.length,boundaries,duration:clock,text};}
(async()=>{const results=[];for(const fixture of fixtures){try{const master=await playlist(fixture.manifest,'master'),lists=[master];
 const audio=master.text.match(/^#EXT-X-MEDIA:TYPE=AUDIO[^\n]*URI="([^"]+)"/m)?.[1];
 const video=master.text.match(/^#EXT-X-STREAM-INF:[^\n]*\n([^#\n][^\n]*)/m)?.[1];
 if(audio)lists.push(await playlist(new URL(audio.trim(),fixture.manifest),'audio'));
 if(video)lists.push(await playlist(new URL(video.trim(),fixture.manifest),'video'));
 const cert=await fetch(fixture.config.drm.advanced['com.apple.fps'].serverCertificateUri),bytes=Buffer.from(await cert.arrayBuffer());
 results.push({name:fixture.name,playlists:lists.map(({text,...rest})=>rest),certificate:{status:cert.status,bytes:bytes.length,sha256:hash(bytes)},distinctAudioVideoKeys:audio&&video?lists[1].keys.filter(k=>k.method!=='NONE').some(a=>lists[2].keys.filter(k=>k.method!=='NONE').some(v=>a.uriHash!==v.uriHash)):null});
 }catch(e){results.push({name:fixture.name,error:e.name});}}
 fs.writeFileSync(path.join(__dirname,'http-audit.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));})().catch(e=>{console.error(e.name);process.exitCode=1;});
