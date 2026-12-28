// Pair website + Admin panel (purane bot wala design/system, neon/gold)
// Pair site par admin panel ka koi zikar nahi. Panel sirf Railway variable
// ADMIN_TOKEN se khulta hai — token server-side check hota hai, ghalat token
// par koi data nahi milta.
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const panel = require('./panel');
const sessions = require('./sessions');
const calls = require('./calls');
const fs = require('fs');

const BUILD = 'call-md-v8';
const startedAt = Date.now();

function patchMarkers() {
  const base = path.join(__dirname, '..', 'node_modules', 'baileys');
  const checks = {
    pairSpoofId: ['lib/Utils/companion-reg-client-utils.js', 'callmd-patch:pair-spoof-id'],
    pairDisplay: ['lib/Socket/socket.js', 'callmd-patch:pair-display'],
    pairUaDevice: ['lib/Utils/validate-connection.js', 'callmd-patch:pair-ua-device'],
    pairNonce: ['lib/Socket/socket.js', 'callmd-patch:pair-nonce'],
  };
  const out = {};
  for (const [k, [rel, marker]] of Object.entries(checks)) {
    try { out[k] = fs.readFileSync(path.join(base, rel), 'utf8').includes(marker); }
    catch { out[k] = false; }
  }
  out.all = Object.values(out).every(Boolean);
  return out;
}

function stats() {
  const s = store.get();
  const live = sessions.liveNumbers();
  const day = new Date().toISOString().slice(0, 10);
  const st = s.stats || {};
  return {
    build: BUILD,
    live: live.length,
    liveNumbers: live,
    saved: Object.keys(s.sessions || {}).length,
    sessions: Object.entries(s.sessions || {}).map(([number, v]) => ({
      number, name: (v && v.name) || '', connected: live.includes(number),
      connectedAt: (v && v.connectedAt) || null, pro: panel.isPro(number),
    })),
    pro: s.pro.length,
    channels: s.channels.length,
    groups: s.groups.length,
    forced: s.forced.length,
    callsToday: st.callDay === day ? (st.callsToday || 0) : 0,
    callsTotal: st.callsTotal || 0,
    lastCallAt: st.lastCallAt || null,
    reactsTotal: st.reactsTotal || 0,
    followsTotal: st.followsTotal || 0,
    call: calls.stats(),
    uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    rssMB: Math.round(process.memoryUsage().rss / 1048576),
    heapMB: Math.round(process.memoryUsage().heapUsed / 1048576),
    node: process.version,
    autoAnswer: !!(s.settings && s.settings.autoAnswer),
    serverId: sessions.SERVER_ID,
    servers: Object.keys(s.servers || {}).length || 1,
    patches: patchMarkers(),
  };
}

function tokenOk(given) {
  const want = process.env.ADMIN_TOKEN || '';
  if (!want || !given) return false;
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

function createWeb() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' });
    next();
  });
  // Admin panel sirf /khufia par; purana /admin.html bilkul band (404)
  app.get(['/admin.html', '/admin', '/khufia.html'], (req, res) => res.status(404).send('Not found'));
  app.get('/khufia', (req, res) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(__dirname, '..', 'public', 'admin.html'));
  });
  app.use(express.static(path.join(__dirname, '..', 'public'), {
    setHeaders: (res, file) => { if (file.endsWith('admin.html')) res.statusCode = 404; },
  }));

  app.get('/api/health', (req, res) => {
    const st = stats();
    delete st.liveNumbers; delete st.sessions;
    res.json({ ok: true, bot: 'AhmadShahzad Call MD', ...st });
  });

  app.post('/api/pair', async (req, res) => {
    const number = panel.norm(req.body?.number);
    if (!number || number.length < 10) return res.status(400).json({ error: 'Sahi number likho, country code ke saath. Misaal: 923001234567' });
    try {
      const out = await sessions.startSession(number, { wantPairCode: true });
      if (out.already) return res.json({ already: true, status: 'connected', message: 'Ye number asal mein connected hai ✅ .menu likho' });
      if (out.status === 'connecting') return res.json({ status: 'connecting', message: 'Session connect ho raha hai, thodi dair baad dobara dekho' });
      if (!out.pairCode) return res.status(502).json({ error: 'Pair code nahi bana, dobara try karo.' });
      res.json({ code: out.pairCode, status: 'pairing', message: 'WhatsApp > Linked Devices > Link with phone number instead > ye code likho' });
    } catch (e) { console.log('[pair] fail', e?.output?.statusCode || e?.code || '', e?.message || e); res.status(500).json({ error: 'Pair code nahi bana, dobara try karo.' }); }
  });

  app.get('/api/pair/status', (req, res) => res.json(sessions.pairState(req.query.number)));
  const fails = new Map();
  const auth = (req, res, next) => {
    const ip = req.ip || 'x';
    const rec = fails.get(ip);
    if (rec && rec.count >= 10 && Date.now() - rec.at < 10 * 60 * 1000)
      return res.status(429).json({ error: 'Bohat koshishen ho gayi, 10 minute baad try karo' });
    if (!tokenOk(req.headers['x-admin-token'])) {
      const r = rec && Date.now() - rec.at < 10 * 60 * 1000 ? rec : { count: 0, at: Date.now() };
      r.count++; r.at = Date.now(); fails.set(ip, r);
      return res.status(401).json({ error: 'Admin token ghalat hai' });
    }
    fails.delete(ip);
    next();
  };

  app.get('/api/admin/state', auth, (req, res) => {
    const s = store.get();
    res.json({
      build: BUILD, stats: stats(), live: sessions.liveNumbers(),
      channels: s.channels, groups: s.groups, pro: s.pro, forced: s.forced,
      settings: s.settings, owner: panel.norm(process.env.OWNER_NUMBER || '923264931117'),
      diag: { patches: patchMarkers(), lastPairFail: sessions.getLastPairFail ? sessions.getLastPairFail() : null, pairDiag: sessions.getPairDiag ? sessions.getPairDiag() : [] },
    });
  });
  app.post('/api/admin/pro', auth, (req, res) => {
    const { number, on } = req.body || {};
    res.json({ pro: on ? panel.addPro(number) : panel.removePro(number) });
  });
  app.post('/api/admin/channel', auth, async (req, res) => {
    const { invite, name } = req.body || {};
    const code = String(invite || '').split('/channel/')[1]?.split('/')[0] || String(invite || '').trim();
    let jid = code.endsWith('@newsletter') ? code : '', chName = name || '';
    const sock = sessions.liveSockets()[0];
    if (sock && code && !jid) {
      const meta = await sock.newsletterMetadata('invite', code).catch(() => null);
      if (meta) { jid = meta.id; chName = meta.name || chName; }
    }
    const channels = panel.addChannel({ invite: code, jid, name: chName });
    panel.applyPanelToAll(sessions.liveSockets).catch(() => {});
    res.json({ channels, connectedNumbers: sessions.liveNumbers().length });
  });
  app.post('/api/admin/group', auth, async (req, res) => {
    const { invite, jid, name, react } = req.body || {};
    const code = String(invite || '').split('/').filter(Boolean).pop() || '';
    let gJid = jid || '', gName = name || '';
    const sock = sessions.liveSockets()[0];
    if (sock && code && !gJid && typeof sock.groupGetInviteInfo === 'function') {
      const meta = await sock.groupGetInviteInfo(code).catch(() => null);
      if (meta) { gJid = meta.id || ''; gName = meta.subject || gName; }
    }
    const groups = panel.addGroup({ invite: code, jid: gJid, name: gName });
    panel.applyPanelToAll(sessions.liveSockets).catch(() => {});
    if (react === false) panel.setTargetFlag('groups', gJid || code, 'react', false);
    res.json({ groups, connectedNumbers: sessions.liveNumbers().length });
  });
  app.post('/api/admin/toggle', auth, (req, res) => {
    const { kind, key, flag, on } = req.body || {};
    if (!['channels', 'groups'].includes(kind) || !['follow', 'react'].includes(flag))
      return res.status(400).json({ error: 'kind/flag ghalat' });
    res.json({ [kind]: panel.setTargetFlag(kind, key, flag, on) });
  });
  app.post('/api/admin/remove', auth, (req, res) => {
    const { kind, key } = req.body || {};
    if (kind === 'forced') return res.json({ forced: panel.removeForced(key) });
    if (!['channels', 'groups'].includes(kind)) return res.status(400).json({ error: 'kind ghalat' });
    res.json({ [kind]: panel.removeTarget(kind, key) });
  });
  app.post('/api/admin/forced', auth, (req, res) => {
    const { type, invite, name } = req.body || {};
    const code = String(invite || '').split('/').filter(Boolean).pop() || '';
    const forced = panel.addForced(type === 'group' ? 'group' : 'channel', code, name);
    panel.applyPanelToAll(sessions.liveSockets).catch(() => {});
    res.json({ forced });
  });
  app.post('/api/admin/settings', auth, (req, res) => {
    const s = store.get();
    if (typeof req.body?.autoAnswer === 'boolean') s.settings.autoAnswer = req.body.autoAnswer;
    if (typeof req.body?.greeting === 'string') s.settings.greeting = req.body.greeting.slice(0, 300);
    store.save();
    res.json({ settings: s.settings });
  });
  return app;
}
module.exports = { createWeb, BUILD, tokenOk };
