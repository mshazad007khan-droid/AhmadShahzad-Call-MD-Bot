// Voice changer — ffmpeg filters, authentic girl/men awaz ki koshish
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// asetrate pitch badalta hai, atempo speed wapas, equalizer formant feel deta hai
const FILTERS = {
  girl: 'asetrate=44100*1.35,aresample=44100,atempo=0.82,equalizer=f=3000:width_type=o:width=2:g=4,equalizer=f=180:width_type=o:width=2:g=-6,acompressor',
  men: 'asetrate=44100*0.78,aresample=44100,atempo=1.18,equalizer=f=140:width_type=o:width=2:g=5,equalizer=f=3500:width_type=o:width=2:g=-4,acompressor',
  child: 'asetrate=44100*1.55,aresample=44100,atempo=0.78,equalizer=f=4000:width_type=o:width=2:g=4',
  robot: 'asetrate=44100*0.9,aresample=44100,atempo=1.05,afftfilt=real=\'hypot(re,im)*sin(0)\':imag=\'hypot(re,im)*cos(0)\':win_size=512:overlap=0.75',
  woman: 'asetrate=44100*1.22,aresample=44100,atempo=0.88,equalizer=f=2500:width_type=o:width=2:g=3,acompressor',
  boy: 'asetrate=44100*1.15,aresample=44100,atempo=0.95,acompressor',
  man: 'asetrate=44100*0.85,aresample=44100,atempo=1.1,equalizer=f=160:width_type=o:width=2:g=4,acompressor',
  deep: 'asetrate=44100*0.65,aresample=44100,atempo=1.3,equalizer=f=100:width_type=o:width=2:g=6,acompressor',
  cartoon: 'asetrate=44100*1.45,aresample=44100,atempo=0.85,equalizer=f=4000:width_type=o:width=2:g=5',
  echo: 'aresample=44100,aecho=0.8:0.88:60:0.4,acompressor',
  normal: 'aresample=44100,acompressor',
};
function filterFor(mode) { return FILTERS[mode] || FILTERS.normal; }

function changeVoice(inputPath, mode = 'girl') {
  return new Promise((resolve, reject) => {
    const out = path.join(os.tmpdir(), `vc-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`);
    execFile('ffmpeg', ['-y', '-i', inputPath, '-af', filterFor(mode), '-ar', '44100', '-b:a', '128k', out],
      { timeout: 60000 }, (err) => {
        if (err) return reject(err);
        if (!fs.existsSync(out)) return reject(new Error('voice change fail'));
        resolve(out);
      });
  });
}
module.exports = { FILTERS, filterFor, changeVoice };
