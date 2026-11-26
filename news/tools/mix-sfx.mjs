#!/usr/bin/env node
// Накладывает 8-битные эффекты на дорожку по cue-листу и подмешивает музыку.
//
//   node tools/mix-sfx.mjs --music work/027/music.wav --cues work/027/cues.json \
//        --duration 23.6 --out work/027/music-sfx.wav
//
// cues.json: [{ "t": 2.45, "sfx": "hit", "gain": 1.0 }, ...]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const SR = 48000;

function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF') throw new Error('не WAV: ' + file);
  let p = 12, fmt = null, data = null;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('битый WAV: ' + file);
  const n = Math.floor(data.length / (fmt.bits / 8) / fmt.ch);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (fmt.bits === 16) out[i] = (data.readInt16LE(i * 2 * fmt.ch) / 32768);
    else if (fmt.bits === 8) out[i] = (data[i * fmt.ch] - 128) / 128;
  }
  return { sr: fmt.sr, ch: fmt.ch, samples: out };
}

function resample(samples, from, to) {
  if (from === to) return samples;
  const n = Math.round(samples.length * to / from);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * from / to;
    const i0 = Math.floor(x), i1 = Math.min(samples.length - 1, i0 + 1);
    out[i] = samples[i0] * (1 - (x - i0)) + samples[i1] * (x - i0);
  }
  return out;
}

function toWav(samples, sr = SR) {
  const n = samples.length;
  const bytes = 44 + n * 2;
  const b = Buffer.alloc(bytes);
  b.write('RIFF', 0); b.writeUInt32LE(bytes - 8, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return b;
}

const duration = Number(arg('duration', '0'));
if (!duration) { console.error('нужен --duration'); process.exit(1); }
const N = Math.round(duration * SR);
const mix = new Float32Array(N);

// музыка (если есть) как основа
const musicPath = arg('music', '');
if (musicPath && fs.existsSync(musicPath)) {
  const m = readWav(musicPath);
  const s = resample(m.samples, m.sr, SR);
  for (let i = 0; i < Math.min(N, s.length); i++) mix[i] += s[i] * 0.9;
}

// эффекты
const cuesPath = arg('cues', '');
let count = 0;
if (cuesPath && fs.existsSync(cuesPath)) {
  const cues = JSON.parse(fs.readFileSync(cuesPath, 'utf8'));
  const cache = new Map();
  for (const c of cues) {
    const file = path.join('assets/sfx', c.sfx + '.wav');
    if (!fs.existsSync(file)) { console.warn('нет звука:', c.sfx); continue; }
    if (!cache.has(c.sfx)) {
      const w = readWav(file);
      cache.set(c.sfx, resample(w.samples, w.sr, SR));
    }
    const s = cache.get(c.sfx);
    const off = Math.round(c.t * SR);
    const g = (c.gain ?? 1) * 0.5;
    for (let i = 0; i < s.length; i++) {
      const idx = off + i;
      if (idx >= 0 && idx < N) mix[idx] += s[i] * g;
    }
    count++;
  }
}

// нормализация и мягкий лимитер
let peak = 0;
for (const v of mix) peak = Math.max(peak, Math.abs(v));
const g = peak > 0.98 ? 0.98 / peak : 1;
for (let i = 0; i < N; i++) mix[i] = Math.tanh(mix[i] * g * 1.1) * 0.95;

const out = arg('out', 'work/mix-sfx.wav');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, toWav(mix));
console.log(`${out}: ${duration.toFixed(2)} с, эффектов ${count}`);
