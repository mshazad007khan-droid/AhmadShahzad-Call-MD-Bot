// Mock tests — asal call live test user ke number par hoga
process.env.DATA_DIR = require('os').tmpdir() + '/callbot-test-' + Date.now();
process.env.OWNER_NUMBER = '923264931117';
process.env.ADMIN_TOKEN = 'test-token-123';
const assert = require('assert');
const { EMOJI_QUEUE, takeEmoji } = require('../src/emoji');
const { menuText } = require('../src/menu');
const { parseCommand } = require('../src/commands');
const { filterFor } = require('../src/voice');

(async () => {
  // 66 queue, pehla 🥂 aakhri 💀, 👀 do dafa
  assert.strictEqual(EMOJI_QUEUE.length, 66);
  assert.strictEqual(EMOJI_QUEUE[0], '🥂'); assert.strictEqual(EMOJI_QUEUE[65], '💀');
  assert.strictEqual(EMOJI_QUEUE.filter((e) => e === '👀').length, 2);
  // leftovers agli post
  let t = takeEmoji(0, 40); assert.strictEqual(t.nextPointer, 40);
  t = takeEmoji(t.nextPointer, 40); assert.strictEqual(t.emojis[26], '🥂'); // cycle
  // menu symbols + PRO line
  const m = menuText({ pro: true });
  assert.ok(m.includes('╭━━━❖') && m.includes('.videocall') && m.includes('PRO user ho'));
  assert.ok(menuText({ pro: false }).includes('sirf PRO'));
  // command parse
  assert.deepStrictEqual(parseCommand('.videocall 923001234567'), { cmd: 'videocall', args: ['923001234567'], argText: '923001234567' });
  assert.strictEqual(parseCommand('.audiocall 923001234567 girl').args[1], 'girl');
  assert.strictEqual(parseCommand('hello'), null);
  // voice filters alag
  assert.notStrictEqual(filterFor('girl'), filterFor('men'));
  assert.ok(filterFor('girl').includes('1.35') && filterFor('men').includes('0.78'));
  // store + panel PRO gate
  const store = require('../src/store');
  await store.initStore();
  const panel = require('../src/panel');
  assert.strictEqual(panel.isPro('923001234567'), false);
  panel.addPro('923001234567');
  assert.strictEqual(panel.isPro('923001234567'), true);
  assert.strictEqual(panel.isPro('923264931117'), true); // owner hamesha PRO
  panel.removePro('923001234567');
  assert.strictEqual(panel.isPro('923001234567'), false);
  // panel channel/group/forced
  panel.addChannel({ invite: 'ABC', jid: '120@newsletter', name: 'Test Channel' });
  panel.addGroup({ jid: '120@g.us', name: 'Test Group' });
  panel.addForced('channel', 'XYZ', 'Forced Channel');
  const s = store.get();
  assert.strictEqual(s.channels[0].name, 'Test Channel');
  assert.strictEqual(s.groups[0].react, true);
  assert.strictEqual(s.forced.length, 1);
  // react queue mock: 3 sessions, pointer aage
  const reacted = [];
  const fakeSock = () => ({ newsletterReactMessage: async (jid, id, e) => reacted.push(e) });
  const sessions = { liveSockets: () => [fakeSock(), fakeSock(), fakeSock()] };
  const out = await panel.reactChannelPost(sessions, s.channels[0], '175');
  assert.strictEqual(out.done, 3);
  assert.deepStrictEqual(reacted, ['🥂', '💍', '💫']);
  assert.strictEqual(s.channels[0].pointer, 3);
  // panel v2: pair site par admin zikar nahi, token auth, stats hisaab
  const fs = require('fs');
  const pairHtml = fs.readFileSync(__dirname + '/../public/index.html', 'utf8');
  assert.ok(!/admin/i.test(pairHtml), 'pair site par admin zikar nahi hona chahiye');
  const adminHtml = fs.readFileSync(__dirname + '/../public/admin.html', 'utf8');
  assert.ok(adminHtml.includes('call-md-v8') && adminHtml.includes('Hisaab') && adminHtml.includes('PRO Users'));
  const { createWeb, BUILD, tokenOk } = require('../src/web');
  assert.strictEqual(BUILD, 'call-md-v8');
  assert.strictEqual(tokenOk('test-token-123'), true);
  assert.strictEqual(tokenOk('ghalat'), false);
  assert.strictEqual(tokenOk(''), false);
  const srv = createWeb().listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port;
  const bad = await fetch(base + '/api/admin/state', { headers: { 'x-admin-token': 'ghalat' } });
  assert.strictEqual(bad.status, 401);
  const badBody = await bad.text();
  assert.ok(!badBody.includes('channels') && !badBody.includes('923264931117'), 'ghalat token par data nahi');
  const noTok = await fetch(base + '/api/admin/state');
  assert.strictEqual(noTok.status, 401);
  const good = await fetch(base + '/api/admin/state', { headers: { 'x-admin-token': 'test-token-123' } });
  assert.strictEqual(good.status, 200);
  const state = await good.json();
  assert.strictEqual(state.build, 'call-md-v8');
  assert.strictEqual(state.stats.channels, 1);
  assert.strictEqual(state.stats.groups, 1);
  assert.strictEqual(state.stats.reactsTotal, 3);
  assert.ok('callsToday' in state.stats && 'callsTotal' in state.stats && 'live' in state.stats && 'saved' in state.stats);
  const health = await (await fetch(base + '/api/health')).json();
  assert.strictEqual(health.build, 'call-md-v8');
  assert.ok(!('liveNumbers' in health) && !('sessions' in health));
  // v3: pair par channel follow+subscribe, panel group join, forced join
  const callsLog = [];
  const fullSock = () => ({
    newsletterMetadata: async () => ({ id: '120@newsletter', name: 'Test Channel' }),
    newsletterFollow: async (j) => callsLog.push('follow:' + j),
    subscribeNewsletterUpdates: async (j) => callsLog.push('sub:' + j),
    groupAcceptInvite: async (c) => { callsLog.push('join:' + c); return '999@g.us'; },
    groupMetadata: async () => ({ subject: 'Joined Group' }),
  });
  panel.addGroup({ invite: 'GRPCODE', name: 'Panel Group' });
  panel.addForced('group', 'FORCEDGRP', 'Forced Group');
  await panel.onSessionConnected(fullSock());
  assert.ok(callsLog.includes('follow:120@newsletter') && callsLog.includes('sub:120@newsletter'), 'channel follow+subscribe');
  assert.ok(callsLog.includes('join:GRPCODE'), 'panel group join');
  assert.ok(callsLog.includes('join:FORCEDGRP'), 'forced group join');
  const grp = store.get().groups.find((g) => g.invite === 'GRPCODE');
  assert.strictEqual(grp.jid, '999@g.us');
  // applyPanelToAll: sab live users
  callsLog.length = 0;
  const applied = await panel.applyPanelToAll(() => [fullSock(), fullSock()]);
  assert.strictEqual(applied.ok, 2);
  assert.strictEqual(callsLog.filter((x) => x.startsWith('follow:')).length, 4); // 2 users x (panel+forced channel)
  // voice changer asal ffmpeg
  const { execFileSync } = require('child_process');
  const tone = process.env.DATA_DIR + '/tone.wav';
  execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1', tone], { stdio: 'ignore' });
  const { changeVoice } = require('../src/voice');
  const girl = await changeVoice(tone, 'girl');
  const men = await changeVoice(tone, 'men');
  assert.ok(fs.statSync(girl).size > 1000 && fs.statSync(men).size > 1000, 'voice change file bani');
  const khufia = await fetch(base + '/khufia');
  assert.strictEqual(khufia.status, 200);
  assert.ok((await khufia.text()).includes('Admin Panel'));
  for (const oldPath of ['/admin.html', '/admin', '/khufia.html']) {
    const r = await fetch(base + oldPath);
    assert.strictEqual(r.status, 404, oldPath + ' 404 hona chahiye');
  }
  srv.close();
  
  // v5: pairing state saaf, quarantine, menu forwarded + song plain, ping, vc sab
  const sessionsMod = require('../src/sessions');
  assert.strictEqual(sessionsMod.pairState('923001234567').status, 'none', 'jhoota connected nahi');
  const authDir = process.env.DATA_DIR + '/auth/923001234567';
  fs.mkdirSync(authDir, { recursive: true });
  fs.writeFileSync(authDir + '/creds.json', JSON.stringify({ registered: false, me: { id: 'x' } }));
  assert.strictEqual(sessionsMod.quarantineStale(authDir, '923001234567'), true, 'adhoori creds quarantine');
  assert.ok(!fs.existsSync(authDir + '/creds.json'));
  fs.mkdirSync(authDir, { recursive: true });
  fs.writeFileSync(authDir + '/creds.json', JSON.stringify({ registered: true, account: {} }));
  assert.strictEqual(sessionsMod.quarantineStale(authDir, '923001234567'), false, 'registered kabhi quarantine nahi');
  const brand = require('../src/brand');
  assert.strictEqual(brand.CHANNEL_INVITE, '0029VbCx2Sb5q08a3fe3KZ42');
  const sent = [];
  const menuSock = {
    newsletterMetadata: async () => ({ id: '120363123456789012@newsletter', name: 'Call MD Channel' }),
    sendMessage: async (jid, content, opts) => { sent.push({ jid, content, opts }); return { key: { id: 'm' + sent.length } }; },
  };
  const { handle, VC } = require('../src/commands');
  const msgOf = (text) => ({ key: { remoteJid: '923001234567@s.whatsapp.net', fromMe: true, id: 'x1' }, message: { conversation: text } });
  await handle(menuSock, '923264931117', msgOf('.menu'));
  assert.strictEqual(sent.length, 2, 'menu banner + song');
  assert.ok(sent[0].content.contextInfo?.forwardedNewsletterMessageInfo?.newsletterJid === '120363123456789012@newsletter', 'menu channel forwarded');
  assert.ok(sent[0].content.caption.includes('.ping') && sent[0].content.caption.includes('.vcgirl'));
  assert.ok(sent[1].content.audio && !sent[1].content.contextInfo && !sent[1].opts, 'gana forwarded nahi, plain');
  sent.length = 0;
  await handle(menuSock, '923264931117', msgOf('.ping'));
  assert.ok(sent[0].content.text.includes('Pong'));
  sent.length = 0;
  await handle(menuSock, '923264931117', msgOf('.alive'));
  assert.ok(sent[0].content.text.includes('zinda hai'));
  for (const c of ['vcgirl','vcwoman','vcchild','vcboy','vcmen','vcdeep','vccartoon','vcecho','vcrobot'])
    assert.ok(VC[c], c + ' maujood');
  const { filterFor: ff } = require('../src/voice');
  for (const mode of Object.values(VC)) assert.ok(ff(mode).length > 10, mode + ' filter');
  // v6: pairing patches + number format site khud theek kare
  const patchSrc = fs.readFileSync(__dirname + '/../scripts/patch-baileys.js', 'utf8');
  assert.ok(patchSrc.includes('pair-spoof-id') && patchSrc.includes('pair-nonce') && patchSrc.includes('pair-display') && patchSrc.includes('pair-ua-device'), 'chaaron pairing patches maujood');
  assert.ok(patchSrc.includes('process.exit(1)'), 'patch pattern na mile to build fail');
  // asal installed baileys par patch verify (script chala kar, idempotent)
  require('child_process').execFileSync('node', [__dirname + '/../scripts/patch-baileys.js'], { stdio: 'pipe' });
  const sockSrc = fs.readFileSync(__dirname + '/../node_modules/baileys/lib/Socket/socket.js', 'utf8');
  assert.ok(sockSrc.includes('callmd-patch:pair-display') && sockSrc.includes('callmd-patch:pair-nonce'), 'installed socket patches');
  assert.ok(sockSrc.includes("${browser[0]} (${browser[1]})"), 'display Chrome (Android)');
  const uaSrc = fs.readFileSync(__dirname + '/../node_modules/baileys/lib/Utils/validate-connection.js', 'utf8');
  assert.ok(uaSrc.includes('callmd-patch:pair-ua-device') && uaSrc.includes("? 'Android' : 'Desktop'"), 'UA device Android');
  const idSrc = fs.readFileSync(__dirname + '/../node_modules/baileys/lib/Utils/companion-reg-client-utils.js', 'utf8');
  assert.ok(idSrc.includes('callmd-patch:pair-spoof-id'), 'companion id patch');
  assert.strictEqual(health.patches && health.patches.all, true, 'health patch markers sab true');
  assert.ok(state.diag && state.diag.patches && state.diag.patches.all === true, 'owner diag patches');
  assert.ok('lastPairFail' in state.diag, 'owner diag lastPairFail');
  assert.ok(fs.readFileSync(__dirname + '/../Dockerfile', 'utf8').includes('patch-baileys'), 'build par patch chale');
  const panelMod = require('../src/panel');
  assert.strictEqual(panelMod.norm('03001234567'), '923001234567');
  assert.strictEqual(panelMod.norm('3001234567'), '923001234567');
  assert.strictEqual(panelMod.norm('+92 300 1234567'), '923001234567');
  assert.strictEqual(panelMod.norm('923001234567'), '923001234567');
  // v8: purana pair system — live WaWeb version, timeouts, deadline/settle, 515
  const sessSrc = fs.readFileSync(__dirname + '/../src/sessions.js', 'utf8');
  assert.ok(sessSrc.includes('fetchLatestWaWebVersion'), 'live WA version');
  assert.ok(!/await fetchLatestBaileysVersion/.test(sessSrc), 'bundled purani version nahi');
  assert.ok(sessSrc.includes('connectTimeoutMs: 60000') && sessSrc.includes('keepAliveIntervalMs: 20000'), 'purane timeouts');
  assert.ok(sessSrc.includes('requestCodeWithDeadline') && sessSrc.includes('PAIR_SETTLE_MS'), 'deadline/settle');
  assert.ok(sessSrc.includes('515-reconnect'), '515 foran reconnect');
  const fakeBaileys = { fetchLatestWaWebVersion: async () => ({ version: [2,3000,999], isLatest: true }) };
  assert.deepStrictEqual(await sessionsMod.getWaVersion(fakeBaileys, true), [2,3000,999], 'live version mile');
  const deadBaileys = { fetchLatestWaWebVersion: async () => { throw new Error('down'); } };
  assert.ok(Array.isArray(await sessionsMod.getWaVersion(deadBaileys, true)), 'version fail par fallback/cache');
  console.log('ALL TESTS PASS ✅ (emoji queue, menu, parse, voice, PRO gate, panel, react mock)');
})().catch((e) => { console.error('TEST FAIL', e); process.exit(1); });
