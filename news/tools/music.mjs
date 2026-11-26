// Generative music bed for reels: pure Node PCM synthesis, no cloud, no samples, no licensing.
// usage: node tools/music.mjs --out work/music.wav --duration 13.5 [--bpm 90] [--seed 7]
import fs from 'node:fs';

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const out = arg('--out', 'work/music.wav');
const duration = Number(arg('--duration', '13.5'));
const bpm = Number(arg('--bpm', '88'));
const seed = Number(arg('--seed', '7'));
const SR = 44100;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(seed);

const n = Math.round(duration * SR);
const buf = new Float32Array(n);
const add = (i, v) => { if (i >= 0 && i < n) buf[i] += v; };

const beat = 60 / bpm;
const bar = beat * 4;

// --- voices ------------------------------------------------------------------
function kick(at, gain = 0.9) {
  const len = Math.round(0.28 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 16);
    const f = 52 + 95 * Math.exp(-t * 34);
    add(at + i, Math.sin(2 * Math.PI * f * t) * env * gain);
  }
}
function hat(at, gain = 0.16) {
  const len = Math.round(0.05 * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const noise = rnd() * 2 - 1;
    const hp = noise - prev; prev = noise;              // crude high-pass: emphasises the top end
    add(at + i, hp * Math.exp(-t * 90) * gain);
  }
}
function bass(at, freq, dur, gain = 0.28) {
  const len = Math.round(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 60) * Math.exp(-t * 2.2);
    const saw = 2 * ((freq * t) % 1) - 1;
    add(at + i, (Math.sin(2 * Math.PI * freq * t) * 0.6 + saw * 0.4) * env * gain);
  }
}
function pad(at, freqs, dur, gain = 0.05) {
  const len = Math.round(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 3) * Math.min(1, (dur - t) * 2);
    let v = 0;
    for (const f of freqs) v += Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t);
    add(at + i, (v / freqs.length) * env * gain);
  }
}

// --- arrangement: 8-bar loop, kick on 1 and 3, hats on off-beats -----------------
const bars = Math.ceil(duration / bar);
const rootNotes = [55.0, 65.41, 49.0, 58.27];           // A1, C2, G1, Bb1
for (let b = 0; b < bars; b++) {
  const barAt = b * bar;
  const root = rootNotes[b % rootNotes.length];
  kick(Math.round(barAt * SR));
  kick(Math.round((barAt + beat * 2) * SR), 0.75);
  for (let k = 0; k < 8; k++) {
    if (k % 2 === 1) hat(Math.round((barAt + (k * beat) / 2) * SR), 0.12);
  }
  bass(Math.round(barAt * SR), root, beat * 1.6);
  bass(Math.round((barAt + beat * 2) * SR), root * 1.5, beat * 1.2, 0.22);
  pad(Math.round(barAt * SR), [root * 4, root * 5, root * 6], bar * 0.9);
}

// --- soft-clip + tail fade ----------------------------------------------------
let peak = 0;
for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf[i]));
const norm = peak > 0 ? 0.85 / peak : 1;
const fade = Math.round(0.4 * SR);
for (let i = 0; i < n; i++) {
  let v = Math.tanh(buf[i] * norm * 1.2) * 0.8;
  if (i < fade) v *= i / fade;
  if (i > n - fade) v *= (n - i) / fade;
  buf[i] = v;
}

// --- write --------------------------------------------------------------------
const outBuf = Buffer.alloc(44 + n * 2);
outBuf.write('RIFF', 0); outBuf.writeUInt32LE(36 + n * 2, 4); outBuf.write('WAVE', 8);
outBuf.write('fmt ', 12); outBuf.writeUInt32LE(16, 16); outBuf.writeUInt16LE(1, 20);
outBuf.writeUInt16LE(1, 22); outBuf.writeUInt32LE(SR, 24); outBuf.writeUInt32LE(SR * 2, 28);
outBuf.writeUInt16LE(2, 32); outBuf.writeUInt16LE(16, 34); outBuf.write('data', 36);
outBuf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) outBuf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), 44 + i * 2);
fs.mkdirSync(out.replace(/[^\\/]+$/, ''), { recursive: true });
fs.writeFileSync(out, outBuf);
console.log(`music: ${out} ${duration}s @ ${bpm}bpm, ${bars} bars, peak ${(peak * norm).toFixed(2)}`);
