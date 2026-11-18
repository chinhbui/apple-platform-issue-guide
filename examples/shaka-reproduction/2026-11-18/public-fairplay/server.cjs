const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = __dirname;
const fixtures=JSON.parse(fs.readFileSync(path.join(root,'fixtures.json')));
const liveStart=Date.now(),liveUrls=new Map(),liveCache=new Map();let liveCounter=0;
function livePath(url){for(const [id,u] of liveUrls)if(u===url)return `/live/${id}.m3u8`;const id=String(++liveCounter);liveUrls.set(id,url);return `/live/${id}.m3u8`;}
async function livePlaylist(url){
 if(!liveCache.has(url)){const response=await fetch(url);if(!response.ok)throw new Error('playlist unavailable');liveCache.set(url,await response.text());}
 let text=liveCache.get(url);
 if(text.includes('#EXT-X-STREAM-INF:'))return text.split('\n').filter(l=>!l.startsWith('#EXT-X-MEDIA:TYPE=SUBTITLES')).map(l=>{
   if(l.startsWith('#EXT-X-STREAM-INF:'))return l.replace(/,SUBTITLES="[^"]*"/g,'');
   if(l.startsWith('#EXT-X-MEDIA:'))return l.replace(/URI="([^"]+)"/,(_,u)=>`URI="${livePath(new URL(u,url).href)}"`);
   if(l&&!l.startsWith('#'))return livePath(new URL(l.trim(),url).href);return l;}).join('\n');
 const lines=text.split('\n'),first=lines.findIndex(l=>l.startsWith('#EXTINF:'));
 const header=lines.slice(0,first).filter(l=>!l.startsWith('#EXT-X-PLAYLIST-TYPE:')&&!l.startsWith('#EXT-X-MEDIA-SEQUENCE:'));
 const groups=[];for(let i=first;i<lines.length;i++)if(lines[i].startsWith('#EXTINF:')){const entry=[lines[i]];while(++i<lines.length){if(lines[i].startsWith('#EXTINF:')){i--;break;}if(lines[i]&&!lines[i].startsWith('#EXT-X-ENDLIST'))entry.push(lines[i]);if(lines[i]&&!lines[i].startsWith('#'))break;}groups.push(entry);}
 const duration=Number(groups[0][0].slice(8).split(',')[0]);
 const start=Math.min(groups.length-7,4+Math.floor((Date.now()-liveStart)/1000/duration));
 const body=groups.slice(start,start+6).flat().map(l=>l.startsWith('#')?l.replace(/URI="([^"]+)"/,(_,u)=>`URI="${new URL(u,url).href}"`):new URL(l,url).href);
 return [...header,`#EXT-X-MEDIA-SEQUENCE:${start}`,...body,''].join('\n');
}
const bundles = {old: path.join(root, '.cache/shaka-5.2.12.js'),
  '4.14.10': path.join(root, '.cache/shaka-4.14.10.js'),
  '4.13.3': path.join(root, '.cache/shaka-4.13.3.js'),
  '4.10.0': path.join(root, '.cache/shaka-4.10.0.js'),
  '5.1.0': path.join(root, '.cache/shaka-5.1.0.js'),
  '4.16.6': path.join(root, '.cache/shaka-4.16.6.js'),
  fixed: path.resolve(root, '../issue-56/private-source/dist/shaka-player.hevc-continuity.js')};
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if(url.pathname==='/live.m3u8'||url.pathname.startsWith('/live/')){
    const source=url.pathname==='/live.m3u8'?fixtures[Number(url.searchParams.get('fixture')||0)].manifest:liveUrls.get(url.pathname.split('/').pop().split('.')[0]);
    try{const text=await livePlaylist(source);res.setHeader('Content-Type','application/vnd.apple.mpegurl');res.setHeader('Cache-Control','no-store');res.end(text);}catch{res.writeHead(502);res.end('live fixture unavailable');}return;
  }
  if (req.method === 'POST' && url.pathname === '/results') {
    let body = '';req.on('data', x => {body += x;if(body.length > 2e6)req.destroy();});
    req.on('end', () => {try {const value = JSON.parse(body); const name = String(value.run).replace(/[^a-z0-9_-]/gi, '_');
      fs.writeFileSync(path.join(root, `results-${name}.json`), JSON.stringify(value, null, 2));res.end('saved');
    }catch{res.writeHead(400);res.end('invalid');}});return;
  }
  const requestedVersion=url.searchParams.get('version')||'old';
  const bundle=bundles[requestedVersion]||(/^\d+\.\d+\.\d+$/.test(requestedVersion)?path.join(root,`.cache/shaka-${requestedVersion}.js`):null);
  const file = url.pathname === '/shaka.js' ? bundle :
    path.join(root, {'/':'index.html','/index.html':'index.html','/run.js':'run.js','/fixtures.json':'fixtures.json'}[url.pathname] || 'missing');
  if (!file || !fs.existsSync(file)) {res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : file.endsWith('.html') ? 'text/html' : 'text/javascript');
  res.setHeader('Cache-Control','no-store');fs.createReadStream(file).pipe(res);
}).listen(9895, '127.0.0.1', () => console.log('Public FairPlay lab http://localhost:9895'));
