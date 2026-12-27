// Pairing patches (purane MD bot wali seekh, baileys 7.2 par bhi laagu):
// 1) Android tuple ['Chrome','Android',''] par companion platform id 9
//    (OTHER_WEB_CLIENT) banta hai, WhatsApp companion_hello reject kar deta
//    hai -> requestPairingCode throw -> "pair code nahi bana". Id 1 (CHROME)
//    accept hota hai, socket identity Android hi rehti hai.
// 2) link_code_pairing_nonce mein ASCII '0' ki jagah null byte chahiye,
//    warna code dikhta hai magar phone link nahi karta.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'node_modules', 'baileys');
let changed = 0;
function patch(rel, from, to, marker) {
  const file = path.join(root, rel);
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes(marker)) return;
  if (!s.includes(from)) { console.warn('[patch] pattern nahi mila:', rel); return; }
  fs.writeFileSync(file, s.replace(from, to));
  changed++;
  console.log('[patch] lag gaya:', rel, marker);
}
patch('lib/Utils/companion-reg-client-utils.js',
  "export const getCompanionPlatformId = (browser) => {\n    return getCompanionWebClientType(browser).toString();\n};",
  "export const getCompanionPlatformId = (browser) => {\n    const id = getCompanionWebClientType(browser).toString();\n    if (browser && browser[1] === 'Android' && id === '9') { return '1'; } /* callmd-patch:pair-spoof-id */\n    return id;\n};",
  'callmd-patch:pair-spoof-id');
patch('lib/Socket/socket.js',
  "tag: 'link_code_pairing_nonce',\n                        attrs: {},\n                        content: '0'",
  "tag: 'link_code_pairing_nonce',\n                        attrs: {},\n                        content: Buffer.alloc(1) /* callmd-patch:pair-nonce */",
  'callmd-patch:pair-nonce');
console.log('[patch] kul tabdeeli:', changed);
