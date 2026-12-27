// Commands: .menu .videocall .audiocall .vcgirl .vcmen .callend .autoanswer .prostatus
const fs = require('fs');
const os = require('os');
const path = require('path');
const panel = require('./panel');
const store = require('./store');
const calls = require('./calls');
const { menuText } = require('./menu');
const { changeVoice } = require('./voice');
const brand = require('./brand');
const startedAt = Date.now();
const VC = { vcgirl:'girl', girlvoice:'girl', vcwoman:'woman', womanvoice:'woman', vcchild:'child', vckid:'child', vcboy:'boy', boyvoice:'boy', vcmen:'men', vcman:'man', manvoice:'man', vcdeep:'deep', vccartoon:'cartoon', vcecho:'echo', vcrobot:'robot' };
const sentVoiceIds = new Set();

function parseCommand(text) {
  const t = String(text || '').trim();
  if (!t.startsWith('.')) return null;
  const [raw, ...rest] = t.slice(1).split(/\s+/);
  return { cmd: raw.toLowerCase(), args: rest, argText: rest.join(' ') };
}
const PRO_MSG = '🔒 Ye call system sirf PRO users ke liye hai. Owner se PRO lagwao.';
const textOf = (msg) => msg.message?.conversation || msg.message?.extendedTextMessage?.text || msg.message?.imageMessage?.caption || msg.message?.videoMessage?.caption || '';
const quotedOf = (msg) => msg.message?.extendedTextMessage?.contextInfo?.quotedMessage || null;

async function downloadQuoted(sock, msg, kind) {
  const q = quotedOf(msg);
  const content = q?.[kind] || msg.message?.[kind];
  if (!content) return null;
  const baileys = await import('baileys');
  const stream = await baileys.downloadContentFromMessage(content, kind === 'videoMessage' ? 'video' : 'audio');
  const ext = kind === 'videoMessage' ? 'mp4' : 'ogg';
  const file = path.join(os.tmpdir(), `call-${Date.now()}.${ext}`);
  const ws = fs.createWriteStream(file);
  for await (const chunk of stream) ws.write(chunk);
  await new Promise((r) => ws.end(r));
  return file;
}

async function handle(sock, myNumber, msg) {
  if (!msg.message || msg.key?.remoteJid === 'status@broadcast') return;
  const fromMe = !!msg.key?.fromMe;
  const sender = panel.norm(msg.key?.participantAlt || msg.key?.remoteJidAlt || msg.key?.participant || msg.key?.remoteJid || '');
  const chat = msg.key.remoteJid;
  const parsed = parseCommand(textOf(msg));
  if (!parsed) {
    const mode = store.get().settings?.vcModes?.[actor];
    if (mode && fromMe && msg.message?.audioMessage && !sentVoiceIds.has(msg.key?.id) && panel.isPro(actor)) {
      const file = await downloadQuoted(sock, msg, 'audioMessage').catch(() => null);
      const out = file && await changeVoice(file, mode).catch(() => null);
      if (out) {
        const sent = await sock.sendMessage(chat, { audio: { url: out }, mimetype: 'audio/mpeg', ptt: true }).catch(() => null);
        if (sent?.key?.id) sentVoiceIds.add(sent.key.id);
      }
    }
    return;
  }
  const { cmd, args } = parsed;
  const reply = (text) => sock.sendMessage(chat, { text }, { quoted: msg }).catch(() => {});
  const actor = fromMe ? myNumber : sender; // paired user khud command de to wahi PRO check

  if (cmd === 'menu' || cmd === 'help' || cmd === 'cmdlist' || cmd === 'allmenu') {
    const caption = menuText({ pro: panel.isPro(actor), pairUrl: process.env.PAIR_SITE_URL || '' });
    // Ashu jaisa: banner channel se forwarded (View Channel neeche), phir
    // purane MD bot wala dusra gana plain — gana forwarded nahi hota.
    await brand.sendBanner(sock, chat, caption, msg).catch(() => reply(caption));
    await brand.sendMenuSong(sock, chat).catch(() => {});
    return;
  }
  if (cmd === 'ping') {
    const t = Date.now();
    const up = Math.floor((Date.now() - startedAt) / 1000);
    return reply(`⚡ *Pong!* ${Date.now() - t}ms\n👑 AhmadShahzad Call MD\n⏱️ Uptime: ${Math.floor(up/3600)}h ${Math.floor(up%3600/60)}m ${up%60}s\n📞 Call system: ${panel.isPro(actor) ? 'PRO ✅' : 'PRO chahiye 🔒'}`);
  }
  if (cmd === 'alive') return reply('👑 *AhmadShahzad Call MD zinda hai* ✅\n📞 Video call • 🎧 Voice changer\n➤ `.menu` likho');
  if (cmd === 'vcmenu' || cmd === 'vclist') return reply('🎙️ *VOICE CHANGER*\n➤ `.vcgirl` 👧 `.vcwoman` 👩 `.vcchild` 🧒\n➤ `.vcboy` 👦 `.vcmen` 👨 `.vcdeep` 🗿\n➤ `.vccartoon` 🤪 `.vcecho` 📢 `.vcrobot` 🤖\nVoice reply karke command do, ya `.vcgirl on` hamesha ke liye. Band: `.vcoff`');
  if (cmd === 'vcoff' || cmd === 'vcstop') {
    const s = store.get(); s.settings.vcModes = s.settings.vcModes || {}; delete s.settings.vcModes[actor]; store.save();
    return reply('🎙️ Voice changer band kar diya.');
  }
  if (cmd === 'prostatus') return reply(panel.isPro(actor) ? '👑 Tum PRO user ho, call system chalega ✅' : PRO_MSG);
  if (cmd === 'callend' || cmd === 'endcall') return reply(calls.endCall(myNumber) ? '📞 Call band kar di.' : 'Koi call nahi chal rahi.');

  const callCmds = ['videocall', 'vidcall', 'audiocall', 'voicecall', 'autoanswer', ...Object.keys(VC)];
  if (!callCmds.includes(cmd)) return;
  if (!panel.isPro(actor)) return reply(PRO_MSG);

  if (cmd === 'autoanswer') {
    const s = store.get();
    s.settings.autoAnswer = (args[0] || '').toLowerCase() === 'on';
    store.save();
    return reply(`📞 Auto-answer ${s.settings.autoAnswer ? 'ON ✅' : 'OFF'}`);
  }
  if (VC[cmd]) {
    const mode = VC[cmd];
    if ((args[0] || '').toLowerCase() === 'on') {
      const s = store.get(); s.settings.vcModes = s.settings.vcModes || {}; s.settings.vcModes[actor] = mode; store.save();
      return reply(`🎙️ *${mode.toUpperCase()} MODE ON*\nAb jo voice note bhejoge wo khud ${mode} awaz me badal jayegi. Band: \`.vcoff\``);
    }
    if ((args[0] || '').toLowerCase() === 'off') {
      const s = store.get(); s.settings.vcModes = s.settings.vcModes || {}; delete s.settings.vcModes[actor]; store.save();
      return reply('🎙️ Voice changer band kar diya.');
    }
    const file = await downloadQuoted(sock, msg, 'audioMessage').catch(() => null);
    if (!file) return reply('Voice note reply karke command do, ya hamesha ke liye `.vcgirl on` likho.');
    const out = await changeVoice(file, mode).catch(() => null);
    if (!out) return reply('Voice change nahi hui, dobara try karo.');
    const sent = await sock.sendMessage(chat, { audio: { url: out }, mimetype: 'audio/mpeg', ptt: true }, { quoted: msg }).catch(() => null);
    if (sent?.key?.id) sentVoiceIds.add(sent.key.id);
    return;
  }
  // .videocall <number> (video reply) / .audiocall <number> [girl|men] (voice reply)
  const to = panel.norm(args[0]);
  if (!to || to.length < 10) return reply(cmd === 'videocall' ? 'Video reply karke likho: .videocall 923001234567' : 'Voice reply karke likho: .audiocall 923001234567 girl');
  if (cmd === 'videocall' || cmd === 'vidcall') {
    const file = await downloadQuoted(sock, msg, 'videoMessage').catch(() => null);
    if (!file) return reply('Pehle gallery video bhejo, usay reply karke .videocall number likho.');
    await reply(`🎬 Video call lag rahi hai ${to} par, gallery video chalegi...`);
    calls.placeCall({ sock, fromNumber: myNumber, toNumber: to, video: true, mediaPath: file })
      .then(() => reply('📞 Call khatam ho gayi.'))
      .catch(() => reply('Call nahi lagi, number/network check karo.'));
    return;
  }
  const mode = ['girl','men','woman','child','boy','man','deep','cartoon','echo','robot'].includes((args[1] || '').toLowerCase()) ? args[1].toLowerCase() : 'girl';
  const file = await downloadQuoted(sock, msg, 'audioMessage').catch(() => null);
  if (!file) return reply('Pehle voice note bhejo, usay reply karke .audiocall number girl likho.');
  const changed = await changeVoice(file, mode).catch(() => null);
  if (!changed) return reply('Voice change nahi hui, dobara try karo.');
  await reply(`🎧 Audio call lag rahi hai ${to} par, ${mode} voice chalegi...`);
  calls.placeCall({ sock, fromNumber: myNumber, toNumber: to, video: false, audioPath: changed })
    .then(() => reply('📞 Call khatam ho gayi.'))
    .catch(() => reply('Call nahi lagi, number/network check karo.'));
}
module.exports = { parseCommand, handle, PRO_MSG, VC };
