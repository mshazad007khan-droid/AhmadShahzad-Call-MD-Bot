// Multi-session: pair code only (QR nahi), Android identity, sessions DATA_DIR mein durable
const fs = require('fs');
const path = require('path');
const store = require('./store');
const panel = require('./panel');
const calls = require('./calls');

const sockets = new Map(); // number -> sock
const openSet = new Set(); // sirf asal connected numbers
const pending = new Map(); // number -> {code, at}
let onMessage = null;
const setMessageHandler = (fn) => { onMessage = fn; };
const liveSockets = () => [...openSet].map((n) => sockets.get(n)).filter(Boolean);
const liveNumbers = () => [...openSet];

async function startSession(number, { wantPairCode = false } = {}) {
  const num = panel.norm(number);
  if (sockets.has(num)) return { already: true, number: num };
  const baileys = await import('baileys');
  const makeWASocket = baileys.default;
  const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = baileys;
  const authDir = path.join(store.DATA_DIR, 'auth', num);
  fs.mkdirSync(authDir, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({
    version,
    auth: state,
    // Android identity presentation (purane bot wali seekh)
    browser: ['Chrome', 'Android', ''],
    printQRInTerminal: false,
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });
  sockets.set(num, sock);
  sock.ev.on('creds.update', saveCreds);
  let pairCode = null;
  if (wantPairCode && !state.creds.registered) {
    await new Promise((r) => setTimeout(r, 2500));
    pairCode = await sock.requestPairingCode(num);
    pending.set(num, { code: pairCode, at: Date.now() });
    setTimeout(() => { if (!openSet.has(num) && sockets.get(num) === sock) { try { sock.end(undefined); } catch {} sockets.delete(num); pending.delete(num); } }, 3 * 60 * 1000).unref?.();
  }
  sock.ev.on('connection.update', async (u) => {
    if (u.connection === 'open') {
      openSet.add(num);
      const s = store.get();
      s.sessions[num] = { connectedAt: new Date().toISOString(), name: sock.user?.name || '' };
      store.save();
      pending.delete(num);
      panel.onSessionConnected(sock).catch(() => {});
      calls.watchIncoming(sock, num);
      try {
        const banner = path.join(__dirname, '..', 'public', 'assets', 'banner.jpg');
        await sock.sendMessage(`${num}@s.whatsapp.net`, {
          image: fs.existsSync(banner) ? { url: banner } : undefined,
          caption: `👑 *AhmadShahzad Call MD* connect ho gaya ✅\n.menu likho, call system PRO users ke liye hai.`,
        });
      } catch {}
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      sockets.delete(num); openSet.delete(num);
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(() => startSession(num).catch(() => {}), 4000);
      } else {
        const s = store.get(); delete s.sessions[num]; store.save();
      }
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const msg of messages) {
      try { if (!type || type === 'notify') await handlePanelReact(sock, msg); } catch {}
      if (onMessage) { try { await onMessage(sock, num, msg); } catch (e) { console.log('[cmd]', e.message); } }
    }
  });
  return { number: num, pairCode };
}

// Panel channel/group post par auto react (ek hi session dispatch kare, dedupe)
const reacted = new Set();
async function handlePanelReact(sock, msg) {
  const jid = msg.key?.remoteJid || '';
  const s = store.get();
  if (jid.endsWith('@newsletter')) {
    const ch = s.channels.find((c) => c.jid === jid && c.react);
    const serverId = msg.newsletterServerId || msg.newsletter_server_id || msg.serverId || msg.server_id || msg.key?.server_id || msg.key?.serverId || msg.key?.newsletterServerId;
    if (!ch || !serverId) return;
    const k = `ch:${jid}:${serverId}`;
    if (reacted.has(k)) return; reacted.add(k);
    await panel.reactChannelPost({ liveSockets }, ch, serverId);
  } else if (jid.endsWith('@g.us') && !msg.key?.fromMe) {
    const g = s.groups.find((x) => x.jid === jid && x.react);
    if (!g) return;
    const k = `gc:${jid}:${msg.key.id}`;
    if (reacted.has(k)) return; reacted.add(k);
    if (reacted.size > 5000) reacted.clear();
    await panel.reactGroupMessage({ liveSockets }, g, msg.key);
  }
}

// Restart par sab saved sessions wapas (local creds pehle, tez)
async function restoreAll() {
  const authRoot = path.join(store.DATA_DIR, 'auth');
  let nums = [];
  try { nums = fs.readdirSync(authRoot).filter((d) => /^\d{10,15}$/.test(d)); } catch {}
  const s = store.get();
  for (const n of Object.keys(s.sessions || {})) if (!nums.includes(n)) nums.push(n);
  let i = 0;
  for (const n of nums) {
    setTimeout(() => startSession(n).catch(() => {}), i * 300);
    i++;
  }
  return nums.length;
}
module.exports = { startSession, restoreAll, liveSockets, liveNumbers, setMessageHandler, pending };
