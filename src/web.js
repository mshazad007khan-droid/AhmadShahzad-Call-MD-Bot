// Pair website + Admin panel (purane design jaisa neon/gold)
const express = require('express');
const path = require('path');
const store = require('./store');
const panel = require('./panel');
const sessions = require('./sessions');
const calls = require('./calls');

function createWeb() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/health', (req, res) => {
    const s = store.get();
    res.json({
      ok: true, bot: 'AhmadShahzad Call MD', build: 'call-md-v1',
      live: sessions.liveNumbers().length, saved: Object.keys(s.sessions).length,
      pro: s.pro.length, channels: s.channels.length, groups: s.groups.length,
      call: calls.stats(), rssMB: Math.round(process.memoryUsage().rss / 1048576),
    });
  });

  // Pair code only, QR nahi
  app.post('/api/pair', async (req, res) => {
    const number = panel.norm(req.body?.number);
    if (!number || number.length < 10) return res.status(400).json({ error: 'Sahi number likho, country code ke saath. Misaal: 923001234567' });
    try {
      const out = await sessions.startSession(number, { wantPairCode: true });
      if (out.already) return res.json({ already: true, message: 'Ye number pehle se connected hai ✅' });
      res.json({ code: out.pairCode, message: 'WhatsApp > Linked Devices > Link with phone number instead > ye code likho' });
    } catch (e) { res.status(500).json({ error: 'Pair code nahi bana, dobara try karo.' }); }
  });

  const auth = (req, res, next) => {
    if (!process.env.ADMIN_TOKEN || req.headers['x-admin-token'] !== process.env.ADMIN_TOKEN)
      return res.status(401).json({ error: 'Admin token ghalat hai' });
    next();
  };
  app.get('/api/admin/state', auth, (req, res) => {
    const s = store.get();
    res.json({ ...s, live: sessions.liveNumbers() });
  });
  app.post('/api/admin/pro', auth, (req, res) => {
    const { number, on } = req.body || {};
    res.json({ pro: on ? panel.addPro(number) : panel.removePro(number) });
  });
  app.post('/api/admin/channel', auth, async (req, res) => {
    const { invite, name } = req.body || {};
    const code = String(invite || '').split('/channel/')[1]?.split('/')[0] || String(invite || '').trim();
    let jid = '', chName = name || '';
    const sock = sessions.liveSockets()[0];
    if (sock && code) {
      const meta = await sock.newsletterMetadata('invite', code).catch(() => null);
      if (meta) { jid = meta.id; chName = meta.name || chName; }
    }
    const channels = panel.addChannel({ invite: code, jid, name: chName });
    if (sock) panel.onSessionConnected(sock).catch(() => {});
    res.json({ channels });
  });
  app.post('/api/admin/group', auth, (req, res) => {
    const { invite, jid, name } = req.body || {};
    const code = String(invite || '').split('/').filter(Boolean).pop() || '';
    res.json({ groups: panel.addGroup({ invite: code, jid: jid || '', name }) });
  });
  app.post('/api/admin/remove', auth, (req, res) => {
    const { kind, key } = req.body || {};
    if (!['channels', 'groups'].includes(kind)) return res.status(400).json({ error: 'kind ghalat' });
    res.json({ [kind]: panel.removeTarget(kind, key) });
  });
  app.post('/api/admin/forced', auth, (req, res) => {
    const { type, invite, name } = req.body || {};
    const code = String(invite || '').split('/').filter(Boolean).pop() || '';
    res.json({ forced: panel.addForced(type === 'group' ? 'group' : 'channel', code, name) });
  });
  app.post('/api/admin/settings', auth, (req, res) => {
    const s = store.get();
    Object.assign(s.settings, req.body || {});
    store.save();
    res.json({ settings: s.settings });
  });
  return app;
}
module.exports = { createWeb };
