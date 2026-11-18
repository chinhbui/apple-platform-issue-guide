import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=path.dirname(fileURLToPath(import.meta.url));
const id=Number(process.argv[2]),red=process.argv.includes('--red');
const configs={
  41:['ed721ac20382315c4a93cf18a546ab7e9b49e222','d6ab74d30cde3968acc2d2bda1a519bb211c55c1','lib/media/media_source_engine.js'],
  45:['2e13ea2c4192d89c5523eb942bc9de1f575c12fd','52e7da0be9e61c9c1ed92df68df3ccc6df2b2a70','lib/hls/hls_parser.js'],
  53:['a2cf89b531832016130f494a1c2e3170576d2379','5e16349ab38819107597506066de9f2e3f0f6a82','lib/drm/drm_engine.js'],
  55:['4753b11dfef70863bd1d3a3546636f0afdd22037','658c4671bf056f5c5b7c5f24bf6a5ba30cd8e344','lib/net/networking_engine.js'],
  52:['7e827ac3fcc0fba52ee4495b99746e646c445502'],
  56:['ed8e14db624bea92239f46ec24fa319149e20699'],
};
const raw=(sha,file)=>'https://raw.githubusercontent.com/shaka-project/shaka-player/'+sha+'/'+file;
async function download(url,file){
  const r=await fetch(url);if(!r.ok)throw new Error('HTTP '+r.status+' '+url);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()));
}
function run(command,args,cwd){execFileSync(command,args,{cwd,stdio:'inherit'});}
if(id===38){
  for(const [side,sha] of [['before','aba5ba58221e7a9bf039ae928dc59dd95ce363a8'],['after','773eb27dc69e5ceaab83b2042134524bc581384d']])
    for(const file of ['lib/player.js','lib/util/stream_utils.js'])
      await download(raw(sha,file),path.join(root,'issue-38/source-'+side,file));
}else if(id===43){
  await download(raw('b2e35a6fefc784e52523e1ef1a25f11dcd53256e','lib/player.js'),path.join(root,'issue-43/player-v4.3.3.js'));
}else{
  const config=configs[id];if(!config)throw new Error('Supported issue numbers:38,41,43,45,52,53,55,56');
  const [sha,before,file]=config;
  const source=path.join(root,'issue-'+id,id===56?'private-source':'source');
  const marker=path.join(source,'.reproduction-source.json');
  if(!fs.existsSync(marker)){
    if(fs.existsSync(source))throw new Error('Unmarked source directory; refusing to overwrite '+source);
    const archive=path.join(root,'.cache',sha+'.tar.gz');
    if(!fs.existsSync(archive))await download('https://codeload.github.com/shaka-project/shaka-player/tar.gz/'+sha,archive);
    fs.mkdirSync(source,{recursive:true});run('tar',['-xzf',archive,'--strip-components=1','-C',source],root);
    fs.writeFileSync(marker,JSON.stringify({sha})+'\n');
  }else if(JSON.parse(fs.readFileSync(marker)).sha!==sha)throw new Error('Source pin mismatch');
  if(file)await download(raw(red?before:sha,file),path.join(source,file));
  if(id===52||id===56){
    const patch=path.join(root,'issue-'+id,id===52?'production.patch':'hevc-continuity-fix.patch');
    const text=fs.readFileSync(patch,'utf8');
    const files=[...text.matchAll(/^diff --git a\/(.+) b\/.+$/gm)].map(m=>m[1]);
    for(const f of files)await download(raw(sha,f),path.join(source,f));
    if(!red)run('git',['apply',patch],source);
    else if(id===56)run('git',['apply','--include=test/codec/h265_unit.js',patch],source);
    if(id===52)for(const name of fs.readdirSync(path.join(root,'issue-52/regression-tests')))
      fs.copyFileSync(path.join(root,'issue-52/regression-tests',name),path.join(source,'test/media',name));
  }
  run('npm',['ci','--no-audit','--no-fund'],source);
  run('uv',['run','build/gendeps.py'],source);
  run('uv',['run','build/generateLocalizations.py'],source);
  fs.writeFileSync(path.join(root,'issue-'+id,'prepared.json'),JSON.stringify({sha,red,source:path.relative(root,source)},null,2)+'\n');
}
console.log('Prepared issue '+id+' ('+(red?'baseline':'fixed')+').');
