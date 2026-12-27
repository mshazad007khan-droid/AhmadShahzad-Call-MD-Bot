// Call engine — official baileys-voip, ek waqt mein 1 call (RAM bounded), line wala system
// Download/call mana nahi: dusri call line mein lagti hai, bari par chalti hai.
const fs = require('fs');
const store = require('./store');

const MAX_SECONDS = Number(process.env.CALL_MAX_SECONDS || 180);
let queue = Promise.resolve();
let active = null; // {number, call, startedAt, timer}
let janitorStats = { cleanups: 0, lastAt: null };

function janitor() {
  try { if (global.gc) global.gc(); } catch {}
  janitorStats.cleanups++; janitorStats.lastAt = new Date().toISOString();
}
setInterval(janitor, 10 * 60 * 1000).unref?.();

async function loadVoip() {
  // baileys-voip ESM hai, dynamic import
  return import('baileys-voip');
}

// sock: caller ka apna paired session. mediaPath: gallery video ya changed voice file.
function placeCall({ sock, fromNumber, toNumber, video, mediaPath, audioPath }) {
  const job = async () => {
    const voip = await loadVoip();
    const calls = voip.createCallManager(sock);
    const jid = `${String(toNumber).replace(/\D/g, '')}@s.whatsapp.net`;
    const call = await calls.place(jid, { video: !!video, fps: 15 });
    active = { number: fromNumber, call, startedAt: Date.now(), timer: null };
    try { const st = store.get().stats; const day = new Date().toISOString().slice(0,10); if (st.callDay !== day) { st.callDay = day; st.callsToday = 0; } st.callsTotal = (st.callsTotal||0)+1; st.callsToday = (st.callsToday||0)+1; st.lastCallAt = new Date().toISOString(); store.save(); } catch {}
    active.timer = setTimeout(() => { try { call.hangup(); } catch {} }, MAX_SECONDS * 1000);
    try {
      await voip.entersState(call, voip.CallStatus.Active, 45000);
      if (video && mediaPath) {
        const vp = voip.createVideoPlayer();
        call.subscribe(vp);
        vp.play(voip.createVideoResource(mediaPath, { width: 640, height: 360, fps: 15 }));
      }
      const sound = audioPath || (video ? mediaPath : null);
      if (sound) {
        const ap = voip.createAudioPlayer();
        call.subscribe(ap);
        ap.play(voip.createAudioResource(sound));
      }
      await voip.entersState(call, voip.CallStatus.Ended, MAX_SECONDS * 1000).catch(() => {});
    } finally {
      clearTimeout(active?.timer);
      try { call.hangup(); } catch {}
      active = null;
      janitor();
      // media temp 10 minute baad saaf, bot ko farq nahi
      setTimeout(() => { for (const p of [mediaPath, audioPath]) { try { if (p) fs.unlinkSync(p); } catch {} } janitor(); }, 10 * 60 * 1000).unref?.();
    }
    return { ok: true };
  };
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

function endCall(fromNumber) {
  if (active && String(active.number) === String(fromNumber)) {
    try { active.call.hangup(); } catch {}
    return true;
  }
  return false;
}

// Incoming call auto-answer (admin/PRO setting), greeting voice/video
const watched = new WeakSet();
function watchIncoming(sock, ownerNumber) {
  if (watched.has(sock)) return; watched.add(sock);
  loadVoip().then((voip) => {
    const calls = voip.createCallManager(sock);
    calls.on('incoming', async (offer) => {
      const s = store.get();
      if (!s.settings.autoAnswer) return;
      try {
        const call = await offer.accept({ video: !!offer.isVideo });
        await voip.entersState(call, voip.CallStatus.Active, 30000);
        if (offer.isVideo && process.env.GREETING_VIDEO) {
          const vp = voip.createVideoPlayer(); call.subscribe(vp);
          vp.play(voip.createVideoResource(process.env.GREETING_VIDEO, { width: 640, height: 360, fps: 15 }));
        }
        if (process.env.GREETING_AUDIO) {
          const ap = voip.createAudioPlayer(); call.subscribe(ap);
          ap.play(voip.createAudioResource(process.env.GREETING_AUDIO));
        }
        setTimeout(() => { try { call.hangup(); } catch {} }, MAX_SECONDS * 1000);
      } catch {}
    });
  }).catch(() => {});
}
module.exports = { placeCall, endCall, watchIncoming, janitor, stats: () => ({ active: !!active, ...janitorStats }) };
