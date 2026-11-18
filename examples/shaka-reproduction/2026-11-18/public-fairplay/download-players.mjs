import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const versions=process.argv.slice(2).length?process.argv.slice(2):
  ['4.10.0','4.13.3','4.14.10','4.16.6','4.16.11','5.0.4','5.1.0','5.2.12'];
const rows=[];
for(const version of versions){
  if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Explicit version required');
  const url='https://unpkg.com/shaka-player@'+version+'/dist/shaka-player.compiled.js';
  const response=await fetch(url);if(!response.ok)throw new Error('HTTP '+response.status+' '+url);
  const bytes=Buffer.from(await response.arrayBuffer());
  fs.mkdirSync(path.join(root,'.cache'),{recursive:true});
  fs.writeFileSync(path.join(root,'.cache','shaka-'+version+'.js'),bytes);
  rows.push({version,url,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
fs.writeFileSync(path.join(root,'.cache','download-provenance.json'),JSON.stringify(rows,null,2));
console.log('Downloaded '+rows.length+' explicitly versioned player bundles; hashes saved locally.');
