// Pairing patches (purane MD bot wali chaar hisse wali presentation):
// 1) companion id Android par 9 -> 1
// 2) companion display Android (Chrome) -> Chrome (Android)
// 3) UA device Desktop -> Android (sirf Android identity par)
// 4) link_code_pairing_nonce ASCII '0' -> null byte
// Strict hai: koi pattern na mile to build FAIL, silent skip kabhi nahi.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'node_modules', 'baileys');
let changed = 0;
const applied = [];
function patch(rel, from, to, marker) {
  const file = path.join(root, rel);
  let s;
  try { s = fs.readFileSync(file, 'utf8'); }
  catch (e) { console.error('[patch] FAIL file nahi mili:', rel, e.message); process.exit(1); }
  if (s.includes(marker)) { applied.push(marker); console.log('[patch] pehle se laga:', marker); return; }
  if (!s.includes(from)) {
    console.error('[patch] FAIL pattern nahi mila:', rel, marker);
    process.exit(1);
  }
  fs.writeFileSync(file, s.replace(from, to));
  changed++;
  applied.push(marker);
  console.log('[patch] lag gaya:', rel, marker);
}
patch('lib/Utils/companion-reg-client-utils.js',
  "export const getCompanionPlatformId = (browser) => {\n    return getCompanionWebClientType(browser).toString();\n};",
  "export const getCompanionPlatformId = (browser) => {\n    const id = getCompanionWebClientType(browser).toString();\n    if (browser && browser[1] === 'Android' && id === '9') { return '1'; } /* callmd-patch:pair-spoof-id */\n    return id;\n};",
  'callmd-patch:pair-spoof-id');
patch('lib/Socket/socket.js',
  "content: `${browser[1]} (${browser[0]})`",
  "content: browser[1].toLocaleLowerCase().includes('android') ? `${browser[0]} (${browser[1]})` : `${browser[1]} (${browser[0]})` /* callmd-patch:pair-display */",
  'callmd-patch:pair-display');
patch('lib/Utils/validate-connection.js',
  "        device: 'Desktop',",
  "        device: config.browser[1].toLocaleLowerCase().includes('android') ? 'Android' : 'Desktop', /* callmd-patch:pair-ua-device */",
  'callmd-patch:pair-ua-device');
patch('lib/Socket/socket.js',
  "tag: 'link_code_pairing_nonce',\n                        attrs: {},\n                        content: '0'",
  "tag: 'link_code_pairing_nonce',\n                        attrs: {},\n                        content: Buffer.alloc(1) /* callmd-patch:pair-nonce */",
  'callmd-patch:pair-nonce');
// Har patch ka marker dobara verify; ek bhi missing ho to build fail.
const checks = [
  ['lib/Utils/companion-reg-client-utils.js', 'callmd-patch:pair-spoof-id'],
  ['lib/Socket/socket.js', 'callmd-patch:pair-display'],
  ['lib/Utils/validate-connection.js', 'callmd-patch:pair-ua-device'],
  ['lib/Socket/socket.js', 'callmd-patch:pair-nonce'],
];
for (const [rel, marker] of checks) {
  const s = fs.readFileSync(path.join(root, rel), 'utf8');
  if (!s.includes(marker)) { console.error('[patch] FAIL verify:', marker); process.exit(1); }
}
console.log('[patch] kul tabdeeli:', changed, '| markers:', applied.join(','));
