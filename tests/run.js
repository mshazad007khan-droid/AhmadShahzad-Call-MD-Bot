// Mock tests — asal call live test user ke number par hoga
process.env.DATA_DIR = require('os').tmpdir() + '/callbot-test-' + Date.now();
process.env.OWNER_NUMBER = '923264931117';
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
  console.log('ALL TESTS PASS ✅ (emoji queue, menu, parse, voice, PRO gate, panel, react mock)');
})().catch((e) => { console.error('TEST FAIL', e); process.exit(1); });
