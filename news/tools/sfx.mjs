#!/usr/bin/env node
// 8-битный аудио-кит: синтезирует WAV-эффекты квадратной волной и шумом.
// Без внешних файлов — всё считается кодом.
//
//   node tools/sfx.mjs                    # пересобрать весь кит в assets/sfx
//   node tools/sfx.mjs --list             # показать, что есть
//
// Звуки: pop, click, select, hit, hitSoft, error, success, coin, blip, whoosh, tick, glitch, powerup

import fs from 'node:fs';
import path from 'node:path';

const SR = 48000;
const OUT = 'assets/sfx';

// ---------- генераторы ----------
const t = i => i / SR;
const clamp = (v, a = -1, b = 1) => Math.min(b, Math.max(a, v));

function square(phase, duty = 0.5) {
  return (phase % 1) < duty ? 1 : -1;
}
function saw(phase) {
  return 2 * (phase % 1) - 1;
}
function tri(phase) {
  const p = phase % 1;
  return p < .5 ? 4 * p - 1 : 3 - 4 * p;
}
function noise() {
  return Math.random() * 2 - 1;
}

// огибающая: быстрый вход, экспоненциальный спад
function env(n, sr = SR, attack = 0.002, decay = 0.12) {
  const a = Math.max(1, Math.round(attack * sr));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const aa = i < a ? i / a : 1;
    const dd = Math.exp(-Math.max(0, i - a) / (decay * sr));
    out[i] = aa * dd;
  }
  return out;
}

function buf(dur) {
  return new Float32Array(Math.round(dur * SR));
}

// тон с частотным скольжением
function tone(b, { f0 = 440, f1 = f0, dur = 0.1, duty = 0.5, wave = 'square', gain = .5, decay = .1, attack = .002, start = 0 }) {
  const n = Math.round(dur * SR), off = Math.round(start * SR);
  let phase = 0;
  const e = env(n, SR, attack, decay);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const f = f0 + (f1 - f0) * k;
    phase += f / SR;
    const v = wave === 'square' ? square(phase, duty) : wave === 'saw' ? saw(phase) : tri(phase);
    const idx = off + i;
    if (idx < b.length) b[idx] += v * e[i] * gain;
  }
  return b;
}

function noiseBurst(b, { dur = 0.08, gain = .4, decay = .05, hp = 0, start = 0 }) {
  const n = Math.round(dur * SR), off = Math.round(start * SR);
  const e = env(n, SR, .001, decay);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    let v = noise();
    if (hp) { const cur = v - prev * hp; prev = v; v = cur; }
    const idx = off + i;
    if (idx < b.length) b[idx] += v * e[i] * gain;
  }
  return b;
}

function arp(b, notes, { step = 0.05, dur = 0.07, gain = .42, wave = 'square', duty = .5 } = {}) {
  notes.forEach((f, i) => tone(b, { f0: f, dur, gain, wave, duty, decay: dur * .9, start: i * step }));
  return b;
}

// ---------- конкретные звуки ----------
const SOUNDS = {
  // появление окна — короткий восходящий «блуп»
  pop: () => tone(buf(0.09), { f0: 320, f1: 760, dur: 0.07, gain: .55, decay: .05 }),
  // щелчок меню
  click: () => noiseBurst(buf(0.04), { dur: 0.03, gain: .5, decay: .012, hp: .5 }),
  // выбор/подтверждение
  select: () => arp(buf(0.14), [660, 990], { step: 0.045, dur: 0.06, gain: .45 }),
  // удар: шум + низкий квадрат
  hit: () => {
    const b = buf(0.26);
    noiseBurst(b, { dur: 0.09, gain: .55, decay: .03, hp: .3 });
    tone(b, { f0: 190, f1: 60, dur: 0.22, gain: .6, decay: .07, wave: 'square' });
    return b;
  },
  // мягкий удар
  hitSoft: () => {
    const b = buf(0.16);
    noiseBurst(b, { dur: 0.05, gain: .35, decay: .02 });
    tone(b, { f0: 260, f1: 120, dur: 0.13, gain: .4, decay: .05 });
    return b;
  },
  // ошибка: две нисходящие ноты
  error: () => {
    const b = buf(0.26);
    tone(b, { f0: 420, dur: 0.10, gain: .45, decay: .05 });
    tone(b, { f0: 280, dur: 0.14, gain: .45, decay: .07, start: 0.10 });
    return b;
  },
  // успех: восходящее арпеджио
  success: () => arp(buf(0.42), [523, 659, 784, 1046], { step: 0.07, dur: 0.11, gain: .4 }),
  // монетка
  coin: () => arp(buf(0.24), [988, 1319], { step: 0.06, dur: 0.09, gain: .4, duty: .25 }),
  // блип текста
  blip: () => tone(buf(0.03), { f0: 880, dur: 0.022, gain: .3, duty: .25, decay: .012 }),
  // переход-свист
  whoosh: () => {
    const b = buf(0.32);
    noiseBurst(b, { dur: 0.3, gain: .35, decay: .12, hp: .2 });
    tone(b, { f0: 700, f1: 140, dur: 0.3, gain: .22, decay: .13, wave: 'tri' });
    return b;
  },
  // тик счётчика
  tick: () => noiseBurst(buf(0.03), { dur: 0.02, gain: .35, decay: .008, hp: .6 }),
  // глитч
  glitch: () => {
    const b = buf(0.22);
    for (let k = 0; k < 6; k++) {
      tone(b, { f0: 200 + Math.random() * 900, dur: 0.03, gain: .28, duty: .15, decay: .02, start: k * 0.032 });
    }
    noiseBurst(b, { dur: 0.2, gain: .18, decay: .06, hp: .4 });
    return b;
  },
  // усиление
  powerup: () => {
    const b = buf(0.5);
    tone(b, { f0: 330, f1: 1320, dur: 0.45, gain: .38, duty: .25, decay: .2 });
    return b;
  },
};

// ---------- WAV ----------
function toWav(samples) {
  const n = samples.length;
  const bytes = 44 + n * 2;
  const b = Buffer.alloc(bytes);
  b.write('RIFF', 0); b.writeUInt32LE(bytes - 8, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(clamp(samples[i], -1, 1) * 32767), 44 + i * 2);
  return b;
}

// ---------- main ----------
if (process.argv.includes('--list')) {
  console.log(Object.keys(SOUNDS).join('  '));
  process.exit(0);
}

fs.mkdirSync(OUT, { recursive: true });
const index = [];
for (const [name, make] of Object.entries(SOUNDS)) {
  const s = make();
  // нормализация по пику
  let peak = 0;
  for (const v of s) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? 0.85 / peak : 1;
  for (let i = 0; i < s.length; i++) s[i] *= g;
  const file = path.join(OUT, name + '.wav');
  fs.writeFileSync(file, toWav(s));
  index.push({ name, dur: +(s.length / SR).toFixed(3), file });
  console.log(`${name.padEnd(10)} ${(s.length / SR).toFixed(3)} с`);
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2), 'utf8');
console.log(`\nготово: ${index.length} звуков в ${OUT}`);
