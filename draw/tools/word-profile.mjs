// Where does the energy sit inside a spoken word? Used to verify stress placement objectively,
// because a stress mark in the text must actually move the emphasis in the audio.
// usage: node tools/word-profile.mjs <voice.wav> [--timings timings.json]
import fs from 'node:fs';

const file = process.argv[2];
const ti = process.argv.indexOf('--timings');
const timingsPath = ti >= 0 ? process.argv[ti + 1] : null;
if (!file) {
  console.error('usage: node tools/word-profile.mjs <voice.wav> [--timings timings.json]');
  process.exit(1);
}

const buf = fs.readFileSync(file);
let pos = 12, sr = 22050, channels = 1, bits = 16, dataOff = -1, dataLen = 0;
while (pos + 8 <= buf.length) {
  const id = buf.toString('ascii', pos, pos + 4);
  const size = buf.readUInt32LE(pos + 4);
  if (id === 'fmt ') { channels = buf.readUInt16LE(pos + 10); sr = buf.readUInt32LE(pos + 12); bits = buf.readUInt16LE(pos + 22); }
  else if (id === 'data') { dataOff = pos + 8; dataLen = Math.min(size, buf.length - dataOff); break; }
  pos += 8 + size + (size % 2);
}
const frames = Math.floor(dataLen / 2 / channels);
const mono = new Float32Array(frames);
for (let i = 0; i < frames; i++) {
  let s = 0;
  for (let c = 0; c < channels; c++) s += buf.readInt16LE(dataOff + (i * channels + c) * 2);
  mono[i] = s / channels / 32768;
}

const win = Math.round(sr * 0.02);
function profile(t0, t1) {
  const a = Math.max(0, Math.round(t0 * sr)), b = Math.min(frames, Math.round(t1 * sr));
  const rms = [];
  for (let i = a; i + win <= b; i += win) {
    let s = 0;
    for (let k = 0; k < win; k++) s += mono[i + k] * mono[i + k];
    rms.push({ t: (i - a) / sr, r: Math.sqrt(s / win) });
  }
  if (!rms.length) return null;
  const peak = Math.max(...rms.map(x => x.r));
  const thr = peak * 0.3;
  const voiced = rms.filter(x => x.r > thr);
  if (!voiced.length) return null;
  const sum = voiced.reduce((s, x) => s + x.r, 0);
  const centroid = voiced.reduce((s, x) => s + x.t * x.r, 0) / sum;
  const span = rms[rms.length - 1].t;
  return { centroid: span ? centroid / span : 0, loudest: voiced.slice().sort((x, y) => y.r - x.r)[0].t / (span || 1), dur: t1 - t0 };
}

let lines = null;
if (timingsPath && fs.existsSync(timingsPath)) lines = JSON.parse(fs.readFileSync(timingsPath, 'utf8')).lines;
if (!lines) { lines = [{ id: 'all', text: file, start: 0, end: frames / sr }]; }

console.log(`${file}  (centroid 0 = начало слова, 1 = конец; ударный слог даёт сдвиг к своему краю)`);
for (const l of lines) {
  const p = profile(l.start, l.end);
  if (!p) { console.log(`  ${l.text}  — нет озвученных кадров`); continue; }
  const words = String(l.text).trim().split(/\s+/).length;
  console.log(`  ${String(l.text).trim()}  |  centroid ${p.centroid.toFixed(2)}  loudest ${p.loudest.toFixed(2)}  (${p.dur.toFixed(2)}s, ${words} сл.-слов)`);
}
