// Durable state: MongoDB (agar MONGODB_URI hai) + local JSON cache.
// Mongo down ho to bot local se chalta hai, wapas aane par sync.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'state.json');

const DEFAULTS = {
  channels: [],   // {jid, invite, name, follow:true, react:true, pointer:0, status}
  groups: [],     // {jid, invite, name, react:true, pointer:0, status}
  pro: [],        // numbers jin ko admin panel se PRO laga hai
  forced: [],     // {type:'channel'|'group', invite, name}
  settings: { autoAnswer: false, greeting: 'Assalamualaikum! AhmadShahzad Call MD' },
  sessions: {},   // number -> {connectedAt, name, serverId, leaseAt}
  servers: {},    // serverId -> {lastSeen, live, host} (10-server registry)
  stats: { callsTotal: 0, callsToday: 0, callDay: '', reactsTotal: 0, followsTotal: 0, lastCallAt: null },
};

let state = structuredClone(DEFAULTS);
let mongoCol = null;
let saveTimer = null;

async function initStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try { state = { ...structuredClone(DEFAULTS), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  if (process.env.MONGODB_URI) {
    try {
      const { MongoClient } = require('mongodb');
      const client = new MongoClient(process.env.MONGODB_URI, { family: 4, serverSelectionTimeoutMS: 8000 });
      await client.connect();
      mongoCol = client.db().collection('callbot_state');
      const doc = await mongoCol.findOne({ _id: 'main' });
      if (doc && doc.state) { state = { ...structuredClone(DEFAULTS), ...doc.state }; writeLocal(); }
      else await mongoCol.updateOne({ _id: 'main' }, { $set: { state } }, { upsert: true });
      console.log('[store] MongoDB connected, state durable hai');
    } catch (e) { console.log('[store] Mongo nahi mila, local state se chal raha hai:', e.message); }
  }
  state.settings = { ...structuredClone(DEFAULTS.settings), ...(state.settings || {}) };
  state.stats = { ...structuredClone(DEFAULTS.stats), ...(state.stats || {}) };
  for (const k of ['channels','groups','pro','forced']) if (!Array.isArray(state[k])) state[k] = [];
  if (!state.sessions || typeof state.sessions !== 'object') state.sessions = {};
  return state;
}
function writeLocal() { try { fs.writeFileSync(FILE, JSON.stringify(state, null, 2)); } catch {} }
function save() {
  writeLocal();
  if (mongoCol) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      mongoCol.updateOne({ _id: 'main' }, { $set: { state } }, { upsert: true }).catch(() => {});
    }, 800);
  }
}
const get = () => state;
module.exports = { initStore, save, get, DATA_DIR };
