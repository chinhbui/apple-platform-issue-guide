import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.dirname(fileURLToPath(import.meta.url)),id=Number(process.argv[2]);
const filters={41:'with audio segments not cut on a frame boundary',45:'calls mergeAndEvict on update when segment has partials',
  52:'AppleTransitionRegression|ContentWorkarounds|MediaSourceEngine',53:'DrmEngine',
  55:'with a stream data callback',56:'^(H265|TsParser|MediaSourceEngine)'};
let result;
if([38,43,54].includes(id)){
 const file={38:'regression.cjs',43:'ownership.cjs',54:'test.mjs'}[id];
 result=spawnSync(process.execPath,[path.join(root,'issue-'+id,file)],{cwd:root,stdio:'inherit'});
}else{
 if(!filters[id])throw new Error('Unsupported issue number');
 const source=path.join(root,'issue-'+id,id===56?'private-source':'source');
 if(!fs.existsSync(path.join(source,'node_modules')))throw new Error('Run node prepare.mjs '+id+' first');
 const settings={default_browsers:[],quick:true,filter:filters[id],logging:'error',log_level:'info',test_timeout:30000};
 result=spawnSync(process.execPath,[path.join(source,'node_modules/karma/bin/karma'),'start',path.join(root,'karma.cjs'),
   '--port','9879','--settings',JSON.stringify(settings)],{cwd:source,stdio:'inherit',
   env:{...process.env,SHAKA_REPRO_SOURCE:source}});
}
process.exitCode=result.status??1;
