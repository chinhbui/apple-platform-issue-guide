import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
globalThis.window={crypto:webcrypto};
globalThis.goog={provide(){},require(){},requireType(){}};
globalThis.shaka={media:{},util:{BufferUtils:{toUint8:x=>new Uint8Array(x)}},log:{}};
const bytes=new TextEncoder().encode('Shaka regression known plaintext across two CBC blocks');
const key=await webcrypto.subtle.importKey('raw',new Uint8Array(16).fill(37),'AES-CBC',false,['encrypt','decrypt']);
const sequences=[0,2**31-1,2**31,3000000000,2**32,2**32+1,Number.MAX_SAFE_INTEGER];
const rows=[];
for(const state of ['before','after']) {
  vm.runInThisContext(fs.readFileSync(`${state}.js`,'utf8'),{filename:`${state}.js`});
  for(const sequence of sequences) {
    const iv=new Uint8Array(16); let n=BigInt(sequence);
    for(let i=15;i>=0;i--){iv[i]=Number(n&255n);n>>=8n;}
    const ciphertext=await webcrypto.subtle.encrypt({name:'AES-CBC',iv},key,bytes);
    for(const explicit of [false,true]) {
      const aes={blockCipherMode:'CBC',bitsKey:128,cryptoKey:key,firstMediaSequenceNumber:sequence-1,iv:explicit?iv:undefined};
      const output=await shaka.media.SegmentUtils.aesDecrypt(ciphertext,aes,1);
      rows.push({state,sequence,explicit,match:Buffer.from(output).equals(Buffer.from(bytes))});
    }
  }
}
fs.writeFileSync('results.json',JSON.stringify(rows,null,2)+'\n');
const fixed=rows.filter(x=>x.state==='after'),controls=rows.filter(x=>x.explicit),bad=rows.filter(x=>x.state==='before'&&!x.explicit&&!x.match);
console.log(JSON.stringify({fixedPass:fixed.filter(x=>x.match).length,fixedTotal:fixed.length,explicitControlPass:controls.filter(x=>x.match).length,explicitControlTotal:controls.length,baselineFailures:bad.map(x=>x.sequence)},null,2));
if(!fixed.every(x=>x.match)||!controls.every(x=>x.match)||bad.length!==5)process.exitCode=1;
