// Multi-session: pair code only (QR nahi), Android identity, sessions durable.
// Pairing state machine saaf hai: connected sirf asal 'open' par kehte hain.
// Bug jo fix hua: pehle socket map mein daal kar fixed 2.5s baad code manga
// jata tha; code fail ho to socket map mein reh jata aur dobara mangne par
// jhoota "already connected" aata tha. Adhoori creds (registered nahi) bhi
// agli koshish ko 401 se gira deti thin — purane bot wali seekh: quarantine.
const fs = require('fs');
const path = require('path');
const os = require('os');
const store = require('./store');
const panel = require('./panel');
const calls = require('./calls');
const brand = require('./brand');

const SERVER_ID = process.env.SERVER_ID || 'server-1';
const sockets = new Map(); // number -> sock
const openSet = new Set(); // sirf asal connected
const states = new Map(); // number -> {status, code, at}
let onMessage = null;
let lastPairFail = null; // owner diag: aakhri pair fail ki asal wajah
const getLastPairFail = () => lastPairFail;
let pairDiag = []; // connection.update poora sequence (diag, code value nahi)
const getPairDiag = () => pairDiag.slice(-20);
const diag = (num, ev, code) => { pairDiag.push({ at: new Date().toISOString(), number: num, ev, code: code ?? null }); if (pairDiag.length > 100) pairDiag = pairDiag.slice(-100); console.log('[pair]', num, ev, code ?? ''); };
// Purane MD bot wala WA version system: LIVE WaWeb version, fetchLatestBaileysVersion
// NAHI (wo bundled purani version deta hai, WhatsApp 405 client-too-old se gira deta hai).
const WA_VERSION_FALLBACK = [2, 3000, 1056908692];
let waVersionCache = { at: 0, version: null, src: '' };
async function getWaVersion(baileys, fresh) {
  if (!fresh && waVersionCache.version && Date.now() - waVersionCache.at < 3 * 3600 * 1000) return waVersionCache.version;
  try {
    const r = await baileys.fetchLatestWaWebVersion({ signal: AbortSignal.timeout(10000) });
    if (!r || r.isLatest === false || !Array.isArray(r.version)) throw new Error('live version nahi mili');
    waVersionCache = { at: Date.now(), version: r.version, src: 'live' };
    return r.version;
  } catch {
    if (waVersionCache.version) return waVersionCache.version;
    waVersionCache = { at: 0, version: WA_VERSION_FALLBACK, src: 'fallback' };
    return WA_VERSION_FALLBACK;
  }
}
const PAIR_DEADLINE_MS = 40000, PAIR_ATTEMPT_MS = 15000, PAIR_SETTLE_MS = 4000, PAIR_GAP_MS = 1000;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
function raceTimeout(promise, ms, label) {
  let t; const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label + ' timeout')), ms); });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(t));
}
// Purane bot jaisa: deadline ke andar attempts, gap/backoff, code ke baad settle
// (socket zinda rahe tab hi code do, mara hua code user ko nahi).
async function requestCodeWithDeadline(sock, num, isAlive) {
  const deadlineAt = Date.now() + PAIR_DEADLINE_MS;
  let lastErr = null;
  while (Date.now() < deadlineAt) {
    if (!isAlive()) throw lastErr || new Error('socket band ho gaya');
    try {
      const code = await raceTimeout(sock.requestPairingCode(num), Math.min(PAIR_ATTEMPT_MS, deadlineAt - Date.now()), 'pair code');
      const settleEnd = Date.now() + PAIR_SETTLE_MS;
      while (Date.now() < settleEnd) { if (!isAlive()) throw new Error('code ke baad socket band'); await delay(250); }
      return code;
    } catch (e) {
      lastErr = e;
      const sc = e?.output?.statusCode || e?.statusCode;
      if (sc === 401 || sc === 403 || !isAlive()) throw e;
      await delay(PAIR_GAP_MS);
    }
  }
  throw lastErr || new Error('pair deadline khatam');
}
const setMessageHandler = (fn) => { onMessage = fn; };
const liveSockets = () => [...openSet].map((n) => sockets.get(n)).filter(Boolean);
const liveNumbers = () => [...openSet];
const pairState = (number) => {
  const num = panel.norm(number);
  if (openSet.has(num)) return { status: 'connected', number: num };
  const st = states.get(num);
  if (st) return { status: st.status, number: num, code: st.status === 'pairing' ? st.code : undefined };
  return { status: 'none', number: num };
};

function readCreds(authDir) {
  try { return JSON.parse(fs.readFileSync(path.join(authDir, 'creds.json'), 'utf8')); } catch { return null; }
}
const isRegistered = (c) => !!(c && c.registered === true && c.account);

// Adhoori/corrupt auth side par rakho (delete nahi), taake fresh pairing ho.
// Registered session ko kabhi haath nahi lagta.
function quarantineStale(authDir, num) {
  const credsPath = path.join(authDir, 'creds.json');
  if (!fs.existsSync(credsPath)) return false;
  if (isRegistered(readCreds(authDir))) return false;
  const dest = `${authDir}.stale-${Date.now()}`;
  try { fs.renameSync(authDir, dest); } catch { return false; }
  // purane stale sirf 3 rakho
  try {
    const root = path.dirname(authDir);
    fs.readdirSync(root).filter((d) => d.startsWith(`${num}.stale-`)).sort().slice(0, -3)
      .forEach((d) => fs.rmSync(path.join(root, d), { recursive: true, force: true }));
  } catch {}
  return true;
}

function cleanup(num, sock) {
  if (sockets.get(num) === sock) sockets.delete(num);
  openSet.delete(num);
  states.delete(num);
  try { sock?.end(undefined); } catch {}
}

async function startSession(number, { wantPairCode = false } = {}) {
  const num = panel.norm(number);
  if (openSet.has(num)) return { already: true, status: 'connected', number: num };
  const st = states.get(num);
  if (st?.status === 'pairing' && st.code && Date.now() - st.at < 3 * 60 * 1000)
    return { number: num, pairCode: st.code, status: 'pairing' };
  if (st?.status === 'starting') return { number: num, status: 'starting' };
  if (sockets.has(num) && !wantPairCode) return { number: num, status: 'connecting' };
  if (sockets.has(num)) cleanup(num, sockets.get(num)); // purana atka socket saaf

  const authDir = path.join(store.DATA_DIR, 'auth', num);
  const registered = isRegistered(readCreds(authDir));
  if (wantPairCode && !registered) quarantineStale(authDir, num);
  if (!wantPairCode && !registered) return { number: num, status: 'none' }; // adhoora restore nahi
  fs.mkdirSync(authDir, { recursive: true });
  states.set(num, { status: 'starting', at: Date.now() });

  const baileys = await import('baileys');
  const makeWASocket = baileys.default;
  const { useMultiFileAuthState, DisconnectReason } = baileys;
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const version = await getWaVersion(baileys, wantPairCode && !registered); diag(num, 'wa-version ' + version.join('.') + ' ' + waVersionCache.src);
  const sock = makeWASocket({
    version, auth: state,
    browser: ['Chrome', 'Android', ''],
    connectTimeoutMs: 60000, defaultQueryTimeoutMs: 60000, keepAliveIntervalMs: 20000,
    retryRequestDelayMs: 250, maxMsgRetryCount: 3, emitOwnEvents: false, fireInitQueries: true,
    generateHighQualityLinkPreview: false,
    printQRInTerminal: false, syncFullHistory: false, markOnlineOnConnect: false,
  });
  sockets.set(num, sock);
  sock.ev.on('creds.update', saveCreds);

  let readyResolve;
  const ready = new Promise((r) => { readyResolve = r; });
  sock.ev.on('connection.update', async (u) => {
    diag(num, u.connection || (u.qr ? 'qr-ready' : 'update'), u.lastDisconnect?.error?.output?.statusCode);
    if (u.qr || u.connection === 'open') readyResolve();
    if (u.connection === 'open') {
      openSet.add(num);
      states.set(num, { status: 'connected', at: Date.now() });
      const s = store.get();
      s.sessions[num] = { connectedAt: new Date().toISOString(), name: sock.user?.name || '', serverId: SERVER_ID, leaseAt: Date.now() };
      store.save();
      panel.onSessionConnected(sock).catch(() => {});
      calls.watchIncoming(sock, num);
      brand.sendConnected(sock, num).catch(() => {});
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      const wasOpen = openSet.has(num);
      cleanup(num, sock);
      readyResolve();
      if (code === 515 || code === DisconnectReason.restartRequired) {
        // pair-success ke baad 515: foran reconnect, wahi creds (purana bot)
        diag(num, '515-reconnect');
        setTimeout(() => startSession(num).catch(() => {}), 1000).unref?.();
      } else if (code === DisconnectReason.loggedOut) {
        const s = store.get(); delete s.sessions[num]; store.save();
        quarantineStale(authDir, num);
      } else if (wasOpen || registered || isRegistered(readCreds(authDir))) {
        setTimeout(() => startSession(num).catch(() => {}), 4000).unref?.();
      }
      if (code === 405 || code === 428) waVersionCache = { at: 0, version: null, src: '' };
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const msg of messages) {
      try { if (!type || type === 'notify') await handlePanelReact(sock, msg); } catch {}
      if (onMessage) { try { await onMessage(sock, num, msg); } catch (e) { console.log('[cmd]', e.message); } }
    }
  });

  if (wantPairCode && !registered) {
    try {
      // Socket asal ready (qr event) honay ka intezar, fixed andaza nahi
      await Promise.race([ready, new Promise((_, rej) => setTimeout(() => rej(new Error('socket ready nahi hua')), 20000))]);
      if (sockets.get(num) !== sock) throw new Error('socket band ho gaya');
      const pairCode = await requestCodeWithDeadline(sock, num, () => sockets.get(num) === sock); diag(num, 'code-issued');
      states.set(num, { status: 'pairing', code: pairCode, at: Date.now() });
      setTimeout(() => { if (!openSet.has(num) && sockets.get(num) === sock) cleanup(num, sock); }, 3 * 60 * 1000).unref?.();
      return { number: num, pairCode, status: 'pairing' };
    } catch (e) {
      lastPairFail = {
        at: new Date().toISOString(), number: num,
        statusCode: e?.output?.statusCode || e?.statusCode || null,
        code: e?.code || null,
        message: String(e?.message || e).slice(0, 500),
      };
      cleanup(num, sock); // fail par state saaf, jhoota connected kabhi nahi
      throw e;
    }
  }
  return { number: num, status: registered ? 'connecting' : 'starting' };
}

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

// Multi-server registry: har server heartbeat deta hai; session lease jis
// server ke paas taza hai wahi usay kholta hai (10 server design-ready).
function heartbeat() {
  const s = store.get();
  s.servers = s.servers || {};
  s.servers[SERVER_ID] = { lastSeen: Date.now(), live: openSet.size, host: os.hostname() };
  for (const n of openSet) if (s.sessions[n]) { s.sessions[n].serverId = SERVER_ID; s.sessions[n].leaseAt = Date.now(); }
  store.save();
}

async function restoreAll() {
  const authRoot = path.join(store.DATA_DIR, 'auth');
  let nums = [];
  try { nums = fs.readdirSync(authRoot).filter((d) => /^\d{10,15}$/.test(d)); } catch {}
  const s = store.get();
  nums = nums.filter((n) => {
    if (!isRegistered(readCreds(path.join(authRoot, n)))) return false;
    const lease = s.sessions?.[n];
    // dusre server ke paas taza lease hai to yahan mat kholo
    if (lease?.serverId && lease.serverId !== SERVER_ID && Date.now() - (lease.leaseAt || 0) < 90000) return false;
    return true;
  });
  nums.forEach((n, i) => setTimeout(() => startSession(n).catch(() => {}), i * 300).unref?.());
  heartbeat();
  setInterval(heartbeat, 30000).unref?.();
  return nums.length;
}
module.exports = { startSession, restoreAll, liveSockets, liveNumbers, setMessageHandler, pairState, quarantineStale, isRegistered, getLastPairFail, getPairDiag, getWaVersion, requestCodeWithDeadline, WA_VERSION_FALLBACK, SERVER_ID };
