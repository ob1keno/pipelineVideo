// Эмбиент для медитативных роликов: дрон, медленные пэды, редкие колокольчики и мягкий простор.
// Отдельный инструмент, потому что tools/music.mjs — ритмичный трек для серии про ИИ (кик, хэт,
// бас), и переделывать его под 90 секунд созерцания не стоит.
//
// usage: node tools/ambient.mjs --out work/ambient.wav --duration 90 [--key 55] [--seed 3]
import fs from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const out = arg('--out', 'work/ambient.wav');
const duration = Number(arg('--duration', '90'));
const root = Number(arg('--key', '55'));       // основной тон, Гц (A1)
const seed0 = Number(arg('--seed', '3'));
const SR = 44100;

let seed = seed0 >>> 0;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

const N = Math.round(duration * SR);
const L = new Float32Array(N), R = new Float32Array(N);
const add = (i, l, r) => { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } };

// Полутоновая сетка от основного тона: пентатоника — спокойно и без «кислых» интервалов.
const semi = k => root * Math.pow(2, k / 12);
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

// --- 1. Дрон: три расстроенных синуса + медленная амплитудная модуляция ---------------------
const drone = [
  { f: root, a: .16, m: .012 },
  { f: root * 1.5, a: .07, m: .017 },
  { f: root * 2.005, a: .05, m: .009, },
  { f: root * 0.5, a: .12, m: .006 },
];
for (const d of drone) {
  const ph = rnd() * Math.PI * 2, mPh = rnd() * Math.PI * 2;
  const w = 2 * Math.PI * d.f / SR, mw = 2 * Math.PI * d.m;
  for (let i = 0; i < N; i++) {
    const env = .75 + .25 * Math.sin(mw * i / SR + mPh);
    const v = Math.sin(w * i + ph) * d.a * env;
    add(i, v * .9, v * 1.1);                   // лёгкая стерео-разница
  }
}

// --- 2. Пэды: аккорд живёт ~22 с, следующий входит с кроссфейдом ----------------------------
const CHORDS = [
  [0, 7, 12, 19], [ -5, 3, 10, 15], [ -3, 5, 12, 17], [ 2, 7, 14, 21],
];
const chordLen = duration / CHORDS.length;
for (let ci = 0; ci < CHORDS.length; ci++) {
  const start = ci * chordLen, len = chordLen * 1.35;
  for (const st of CHORDS[ci]) {
    const f = semi(st + 12) * 2;               // пэд выше дрона
    const w = 2 * Math.PI * f / SR;
    const ph = rnd() * Math.PI * 2, det = 1 + (rnd() - .5) * .004;
    const i0 = Math.round(start * SR), i1 = Math.min(N, Math.round((start + len) * SR));
    for (let i = i0; i < i1; i++) {
      const x = (i - i0) / SR, rel = x / len;
      const env = Math.min(1, x / 6) * Math.pow(1 - rel, 1.6) * .035;   // мягкая атака 6 с
      const v = (Math.sin(w * i + ph) + Math.sin(w * det * i + ph * 1.3)) * .5 * env;
      add(i, v * .85, v * 1.15);
    }
  }
}

// --- 3. Колокольчики: редкие затухающие тоны с обертонами ----------------------------------
const bellTimes = [];
for (let t = 6; t < duration - 4; t += 6 + rnd() * 6) bellTimes.push(t);
for (const bt of bellTimes) {
  const f = semi(PENTA[Math.floor(rnd() * PENTA.length)] + 24);
  const i0 = Math.round(bt * SR), len = 5.5;
  const w1 = 2 * Math.PI * f / SR, w2 = 2 * Math.PI * f * 2.01 / SR, w3 = 2 * Math.PI * f * 3.03 / SR;
  const pan = .3 + rnd() * .4;
  for (let i = i0; i < Math.min(N, i0 + len * SR); i++) {
    const x = (i - i0) / SR;
    const env = Math.exp(-x * 1.1) * (1 - Math.exp(-x * 40));
    const v = (Math.sin(w1 * i) * .6 + Math.sin(w2 * i) * .25 + Math.sin(w3 * i) * .12) * env * .045;
    add(i, v * (1 - pan), v * pan);
  }
}

// --- 4. Простор: две задержки с затуханием (дешёвый аналог реверба) -------------------------
for (const [dly, g] of [[0.19, .32], [0.31, .22], [0.47, .13]]) {
  const d = Math.round(dly * SR);
  for (let i = d; i < N; i++) { L[i] += L[i - d] * g; R[i] += R[i - d] * g * 1.07; }
}

// --- 5. Мягкий фильтр (one-pole low-pass) и фейды по краям ----------------------------------
let lpL = 0, lpR = 0;
const aCoef = .18;
for (let i = 0; i < N; i++) {
  lpL += (L[i] - lpL) * aCoef; lpR += (R[i] - lpR) * aCoef;
  const t = i / SR;
  const fade = Math.min(1, t / 4) * Math.min(1, (duration - t) / 5);
  L[i] = lpL * fade; R[i] = lpR * fade;
}

// --- 6. Нормализация по пику и запись WAV --------------------------------------------------
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const norm = peak > 0 ? .82 / peak : 1;
const n = N * 2;
const buf = Buffer.alloc(44 + n * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * norm * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * norm * 32767))), 46 + i * 4);
}
fs.writeFileSync(out, buf);
console.log(`ambient: ${out} ${duration}s, дрон + ${CHORDS.length} пэда + ${bellTimes.length} колокольчиков, пик ${(norm * peak).toFixed(2)}`);
