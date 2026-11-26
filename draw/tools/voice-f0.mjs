// Median fundamental frequency (F0) of a WAV — an objective proxy for "how thin the voice sounds".
// Russian male speech usually sits around 100-125 Hz; higher reads as thin.
// usage: node tools/voice-f0.mjs work/voice/voice.wav
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/voice-f0.mjs <file.wav>');
  process.exit(1);
}
const buf = fs.readFileSync(file);
if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
  console.error('not a RIFF/WAVE file');
  process.exit(1);
}

// walk the chunks — never assume the data chunk starts at byte 44
let pos = 12, sr = 22050, channels = 1, bits = 16, dataOff = -1, dataLen = 0;
while (pos + 8 <= buf.length) {
  const id = buf.toString('ascii', pos, pos + 4);
  const size = buf.readUInt32LE(pos + 4);
  if (id === 'fmt ') {
    channels = buf.readUInt16LE(pos + 10);
    sr = buf.readUInt32LE(pos + 12);
    bits = buf.readUInt16LE(pos + 22);
  } else if (id === 'data') {
    dataOff = pos + 8;
    dataLen = Math.min(size, buf.length - dataOff);
    break;
  }
  pos += 8 + size + (size % 2);
}
if (dataOff < 0 || bits !== 16) {
  console.error(`unsupported wav (data=${dataOff}, bits=${bits})`);
  process.exit(1);
}

const frames = Math.floor(dataLen / 2 / channels);
const mono = new Float32Array(frames);
for (let i = 0; i < frames; i++) {
  let s = 0;
  for (let c = 0; c < channels; c++) s += buf.readInt16LE(dataOff + (i * channels + c) * 2);
  mono[i] = s / channels / 32768;
}

// --- frame the signal, keep the voiced part -----------------------------------
const win = Math.round(sr * 0.04), hop = Math.round(sr * 0.01);
const minLag = Math.floor(sr / 350), maxLag = Math.floor(sr / 70);
const rmsList = [];
for (let i = 0; i + win <= frames; i += hop) {
  let s = 0;
  for (let k = 0; k < win; k++) s += mono[i + k] * mono[i + k];
  rmsList.push(Math.sqrt(s / win));
}
const peak = Math.max(...rmsList);
const thr = peak * 0.28;

const f0s = [];
for (let fi = 0; fi < rmsList.length; fi++) {
  if (rmsList[fi] < thr) continue;
  const off = fi * hop;
  let bestLag = -1, bestR = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let num = 0, den1 = 0, den2 = 0;
    for (let k = 0; k + lag < win; k++) {
      const a = mono[off + k], b = mono[off + k + lag];
      num += a * b; den1 += a * a; den2 += b * b;
    }
    const r = num / Math.sqrt(den1 * den2 + 1e-12);
    if (r > bestR) { bestR = r; bestLag = lag; }
  }
  if (bestLag > 0 && bestR > 0.45) f0s.push(sr / bestLag);
}

if (!f0s.length) {
  console.log(`${file}: no voiced frames found`);
  process.exit(1);
}
f0s.sort((a, b) => a - b);
const q = p => f0s[Math.min(f0s.length - 1, Math.floor(p * f0s.length))];
const median = q(0.5);
console.log(`${file}: voiced frames ${f0s.length}/${rmsList.length}  median F0 ${median.toFixed(1)} Hz  p10-p90 ${q(0.1).toFixed(0)}-${q(0.9).toFixed(0)} Hz`);
