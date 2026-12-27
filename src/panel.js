// Admin panel system — purane panel jaisa: channels/groups, follow, react queue, PRO, forced
const store = require('./store');
const { takeEmoji } = require('./emoji');

const norm = (n) => { let d = String(n || '').replace(/\D/g, '');
  if (/^0\d{10}$/.test(d)) d = '92' + d.slice(1); // 03xx local -> 923xx
  else if (/^3\d{9}$/.test(d)) d = '92' + d; // 3xx -> 923xx
  return d; };
const isOwner = (n) => norm(n) === norm(process.env.OWNER_NUMBER || '923264931117');
const isPro = (n) => isOwner(n) || store.get().pro.includes(norm(n));

function addPro(number) { const s = store.get(); const n = norm(number); if (n && !s.pro.includes(n)) s.pro.push(n); store.save(); return s.pro; }
function removePro(number) { const s = store.get(); s.pro = s.pro.filter((x) => x !== norm(number)); store.save(); return s.pro; }

function addChannel({ invite, jid, name }) {
  const s = store.get();
  const found = s.channels.find((c) => (jid && c.jid === jid) || (invite && c.invite === invite));
  if (found) { Object.assign(found, { invite: invite || found.invite, jid: jid || found.jid, name: name || found.name }); }
  else s.channels.push({ invite: invite || '', jid: jid || '', name: name || 'Channel', follow: true, react: true, pointer: 0, status: 'added' });
  store.save(); return s.channels;
}
function addGroup({ invite, jid, name }) {
  const s = store.get();
  const found = s.groups.find((g) => (jid && g.jid === jid) || (invite && g.invite === invite));
  if (found) { Object.assign(found, { invite: invite || found.invite, jid: jid || found.jid, name: name || found.name }); }
  else s.groups.push({ invite: invite || '', jid: jid || '', name: name || 'Group', react: true, pointer: 0, status: 'added' });
  store.save(); return s.groups;
}
function removeTarget(kind, key) {
  const s = store.get();
  s[kind] = s[kind].filter((t) => t.jid !== key && t.invite !== key);
  store.save(); return s[kind];
}
function addForced(type, invite, name) {
  const s = store.get();
  if (!s.forced.find((f) => f.invite === invite)) s.forced.push({ type, invite, name: name || invite });
  store.save(); return s.forced;
}

// Panel channel post par sab live sessions se queue react
async function reactChannelPost(sessions, channel, serverId) {
  const live = sessions.liveSockets();
  if (!live.length || !channel.react) return { done: 0 };
  const { emojis, nextPointer } = takeEmoji(channel.pointer || 0, live.length);
  channel.pointer = nextPointer; store.save();
  let done = 0;
  await Promise.all(live.map(async (sock, i) => {
    try { await sock.newsletterReactMessage(channel.jid, String(serverId), emojis[i]); done++; } catch {}
  }));
  channel.status = `react ${done}/${live.length} ho gaya`;
  channel.lastReact = { ok: done, total: live.length, at: Date.now() };
  const st = store.get().stats; if (st) st.reactsTotal = (st.reactsTotal || 0) + done;
  store.save();
  return { done, total: live.length };
}
// Panel group message par sab live sessions se queue react
async function reactGroupMessage(sessions, group, msgKey) {
  const live = sessions.liveSockets();
  if (!live.length || !group.react) return { done: 0 };
  const { emojis, nextPointer } = takeEmoji(group.pointer || 0, live.length);
  group.pointer = nextPointer; store.save();
  let done = 0;
  await Promise.all(live.map(async (sock, i) => {
    try { await sock.sendMessage(group.jid, { react: { text: emojis[i], key: msgKey } }); done++; } catch {}
  }));
  group.status = `react ${done}/${live.length} ho gaya`;
  group.lastReact = { ok: done, total: live.length, at: Date.now() };
  const st = store.get().stats; if (st) st.reactsTotal = (st.reactsTotal || 0) + done;
  store.save();
  return { done, total: live.length };
}
// Ek session ko panel channel follow + live updates subscribe (react ke liye zaroori)
async function followChannel(sock, c) {
  if (!c.jid && c.invite) {
    const meta = await sock.newsletterMetadata('invite', c.invite).catch(() => null);
    if (meta && meta.id) { c.jid = meta.id; c.name = meta.name || c.name; }
  }
  if (!c.jid) return false;
  if (c.follow !== false) await sock.newsletterFollow(c.jid);
  if (typeof sock.subscribeNewsletterUpdates === 'function')
    await sock.subscribeNewsletterUpdates(c.jid).catch(() => {});
  return true;
}
// Ek session ko panel/forced group join karwao (invite code se), jid/name bhar do
async function joinGroup(sock, g) {
  if (!g.invite) return !!g.jid;
  const jid = await sock.groupAcceptInvite(g.invite).catch(() => null);
  if (jid) g.jid = jid;
  if (g.jid && typeof sock.groupMetadata === 'function') {
    const meta = await sock.groupMetadata(g.jid).catch(() => null);
    if (meta && meta.subject) g.name = meta.subject;
  }
  return !!g.jid;
}
// Naya session connect ho to: panel channels follow, panel groups join, forced follow/join
async function onSessionConnected(sock) {
  const s = store.get();
  for (const c of s.channels) {
    try {
      const ok = await followChannel(sock, c);
      c.status = ok ? 'follow ho raha hai' : 'channel link check karo';
      if (ok) { c.lastSubscribe = { ok: 1, total: 1, at: Date.now() }; const st = store.get().stats; if (st) st.followsTotal = (st.followsTotal || 0) + 1; }
    } catch { c.status = 'follow fail, dobara try hoga'; }
  }
  for (const g of s.groups) {
    try { g.status = (await joinGroup(sock, g)) ? 'join ho raha hai' : 'group link check karo'; }
    catch { g.status = 'join fail, dobara try hoga'; }
  }
  for (const f of s.forced) {
    try {
      if (f.type === 'channel') await followChannel(sock, { invite: f.invite, follow: true });
      else await joinGroup(sock, f);
    } catch {}
  }
  store.save();
}
// Panel mein naya channel/group/forced add ho to SAB live users par foran lago
async function applyPanelToAll(liveSockets) {
  const socks = typeof liveSockets === 'function' ? liveSockets() : liveSockets;
  let ok = 0;
  for (const sock of socks || []) { try { await onSessionConnected(sock); ok++; } catch {} }
  return { ok, total: (socks || []).length };
}
function setTargetFlag(kind, key, flag, on) {
  const s = store.get(); const t = (s[kind] || []).find((x) => x.jid === key || x.invite === key);
  if (t && ['follow','react'].includes(flag)) { t[flag] = !!on; t.status = `${flag} ${on ? 'ON' : 'OFF'}`; store.save(); }
  return s[kind];
}
function removeForced(invite) { const s = store.get(); s.forced = s.forced.filter((f) => f.invite !== invite); store.save(); return s.forced; }
module.exports = { followChannel, joinGroup, applyPanelToAll, setTargetFlag, removeForced, norm, isOwner, isPro, addPro, removePro, addChannel, addGroup, removeTarget, addForced, reactChannelPost, reactGroupMessage, onSessionConnected };
