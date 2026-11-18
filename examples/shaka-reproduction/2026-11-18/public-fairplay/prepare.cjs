const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const parser = require("@babel/parser");
const source = require('node:child_process').execFileSync('curl', ['-fLs', 'https://raw.githubusercontent.com/shaka-project/shaka-player/5e16349ab38819107597506066de9f2e3f0f6a82/demo/common/assets.js'], {encoding:'utf8'});
const fixtures = [];
function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type === 'CallExpression' && n.callee?.property?.name === 'setExtraConfig') {
    let base = n.callee.object;
    while (base.type === 'CallExpression' && base.callee.type === 'MemberExpression') base = base.callee.object;
    const name = base.type === 'NewExpression' && base.arguments[0]?.value;
    if (name && /^Tears of Steel \(HLS AVC - FairPlay/.test(name)) {
      fixtures.push({name, manifest: base.arguments[2].value,
        config: vm.runInNewContext('(' + source.slice(n.arguments[0].start, n.arguments[0].end) + ')')});
    }
  }
  for (const [key, value] of Object.entries(n)) if (key !== 'loc') {
    if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') walk(value);
  }
}
walk(parser.parse(source));
for (const f of fixtures) f.config.drm.servers = {'com.apple.fps': 'https://drm-fairplay-licensing.axprod.net/AcquireLicense'};
for (const name of ['mixed-fairplay', 'fairplay-mixed']) fixtures.push({name, manifest: `https://friendly-creponne-991405.netlify.app/${name}.m3u8`,
  config: {drm: {servers: {'com.apple.fps': 'https://fps.ezdrm.com/api/licenses/b99ed9e5-c641-49d1-bfa8-43692b686ddb'},
    advanced: {'com.apple.fps': {serverCertificateUri: 'https://fps.ezdrm.com/demo/video/eleisure.cer'}}}, streaming: {useNativeHlsForFairPlay: false}}});
fs.writeFileSync(path.join(__dirname, 'fixtures.json'), JSON.stringify(fixtures, null, 2));
console.log(`Prepared ${fixtures.length} official public fixture configurations; public demo authorization retained locally, not logged.`);
