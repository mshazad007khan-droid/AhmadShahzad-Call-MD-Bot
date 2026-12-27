// Brand system — Ashu menu jaisa: banner channel se forwarded, View Channel
// neeche client khud dikhata hai. Menu song forwarded NAHI hota, plain audio.
const fs = require('fs');
const path = require('path');

const CHANNEL_INVITE = process.env.MENU_CHANNEL_INVITE || '0029VbCx2Sb5q08a3fe3KZ42';
const BANNER = path.join(__dirname, '..', 'public', 'assets', 'banner.jpg');
const SONG = path.join(__dirname, '..', 'assets', 'menu-song.mp3');
let cache = null; // {jid, name, code}
let failedAt = 0;

const extractJid = (v) => {
  try {
    const t = typeof v === 'string' ? v : JSON.stringify(v || '');
    const m = t.match(/120363\d{12}@newsletter/) || t.match(/120363\d{12}(?!\d)/);
    return m ? (m[0].includes('@') ? m[0] : m[0] + '@newsletter') : null;
  } catch { return null; }
};

async function channelInfo(sock) {
  if (cache && cache.code === CHANNEL_INVITE) return cache;
  if (Date.now() - failedAt < 60000) return null;
  try {
    const meta = await Promise.race([
      sock.newsletterMetadata('invite', CHANNEL_INVITE),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
    ]);
    const jid = extractJid(meta?.id || meta?.jid) || extractJid(meta);
    if (!jid) throw new Error('jid nahi mila');
    const name = meta?.name || meta?.thread_metadata?.name?.text || 'AhmadShahzad Call MD';
    cache = { jid, name, code: CHANNEL_INVITE };
    return cache;
  } catch (e) {
    const jid = extractJid(e?.message || e);
    if (jid) { cache = { jid, name: 'AhmadShahzad Call MD', code: CHANNEL_INVITE }; return cache; }
    failedAt = Date.now();
    console.log('[brand] channel resolve fail:', e.message);
    return null;
  }
}

async function forwardedContext(sock) {
  const ch = await channelInfo(sock);
  if (!ch) return null;
  return {
    forwardingScore: 999,
    isForwarded: true,
    forwardedNewsletterMessageInfo: { newsletterJid: ch.jid, newsletterName: ch.name, serverMessageId: 143 },
  };
}

// Banner + caption channel se forwarded hokar (menu aur connected dono)
async function sendBanner(sock, jid, caption, quoted) {
  const contextInfo = await forwardedContext(sock).catch(() => null);
  const content = fs.existsSync(BANNER)
    ? { image: { url: BANNER }, caption }
    : { text: caption };
  if (contextInfo) content.contextInfo = contextInfo;
  try {
    return await sock.sendMessage(jid, content, quoted ? { quoted } : undefined);
  } catch {
    delete content.contextInfo;
    return sock.sendMessage(jid, content, quoted ? { quoted } : undefined);
  }
}

// Menu song: purane MD bot wala dusra gana, plain — forwarded bilkul nahi
async function sendMenuSong(sock, jid) {
  if (!fs.existsSync(SONG)) return false;
  await sock.sendMessage(jid, { audio: { url: SONG }, mimetype: 'audio/mpeg', ptt: false });
  return true;
}

async function sendConnected(sock, number) {
  const caption = `╭━━━❖ 👑 ❖━━━╮\n   *AHMADSHAHZAD CALL MD*\n╰━━━❖ 👑 ❖━━━╯\n\n✅ *AhmadShahzad Call MD is connect* ✅\n\n📞 Video call par gallery video\n🎧 Audio call par voice changer\n👑 Call system sirf PRO users ke liye\n\n➤ \`.menu\` likho, saari commands dekho\n➤ \`.ping\` — bot speed check\n\n👑 *OWNER: AHMADSHAHZAD* 👑`;
  return sendBanner(sock, `${number}@s.whatsapp.net`, caption);
}

module.exports = { CHANNEL_INVITE, extractJid, channelInfo, forwardedContext, sendBanner, sendMenuSong, sendConnected, _reset: () => { cache = null; failedAt = 0; } };
