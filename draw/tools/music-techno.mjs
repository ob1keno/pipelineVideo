// 8-bit psy-trance для роликов: чистый PCM-синтез в Node, без сэмплов.
//   node tools/music-psy.mjs --out work/psy.wav --duration 10.5 --bpm 145
//
// Что внутри: четыре кика на такт, rolling bass 16-ми, off-beat хэт,
// acid-лид с меняющейся скважностью и арпеджио по аккордам.
import fs from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'work/psy.wav');
const DUR = Number(arg('duration', '10.5'));
const BPM = Number(arg('bpm', '142'));
const SEED = Number(arg('seed', '11'));
const SR = 44100;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);

const N = Math.round(DUR * SR);
const buf = new Float32Array(N);
const add = (i, v) => { if (i >= 0 && i < N) buf[i] += v; };

const beat = 60 / BPM;
const bar = beat * 4;
const step = beat / 4;                    // 16-я нота

// ── голоса ──────────────────────────────────────────────────────

// кик: резкий, с падением высоты
function kick(at, gain = 1.0) {
  const len = Math.round(0.22 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 22);
    const f = 45 + 130 * Math.exp(-t * 45);
    add(at + i, Math.sin(2 * Math.PI * f * t) * env * gain);
    // щелчок в атаке
    if (t < 0.004) add(at + i, (rnd() * 2 - 1) * 0.3 * (1 - t / 0.004) * gain);
  }
}

// треугольный бас — rolling
function bassTri(at, freq, dur, gain = 0.30) {
  const len = Math.round(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 200) * Math.exp(-t * 9);
    const ph = (freq * t) % 1;
    const tri = 4 * Math.abs(ph - 0.5) - 1;
    add(at + i, tri * env * gain);
    add(at + i, Math.sin(2 * Math.PI * freq * t) * env * gain * 0.5);
  }
}

// off-beat открытый хэт
function hatOpen(at, gain = 0.13) {
  const len = Math.round(0.09 * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const nz = rnd() * 2 - 1;
    const hp = nz - prev; prev = nz;
    add(at + i, hp * Math.exp(-t * 28) * gain);
  }
}

// закрытый хэт
function hatClosed(at, gain = 0.07) {
  const len = Math.round(0.03 * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const nz = rnd() * 2 - 1;
    const hp = nz - prev; prev = nz;
    add(at + i, hp * Math.exp(-t * 120) * gain);
  }
}

// acid: квадрат с меняющейся скважностью + лёгкий резонанс
function acid(at, freq, dur, duty = 0.5, gain = 0.16, decay = 14) {
  const len = Math.round(dur * SR);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 400) * Math.exp(-t * decay);
    ph += freq / SR;
    const v = (ph % 1) < duty ? 1 : -1;
    // резонансная «звенящая» добавка
    add(at + i, v * env * gain + Math.sin(2 * Math.PI * freq * 2 * t) * env * gain * 0.25);
  }
}

// лид: квадрат с вибрато, мягкая атака
function lead(at, freq, dur, gain = 0.12) {
  const len = Math.round(dur * SR);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 60) * Math.min(1, (dur - t) * 30);
    const vib = 1 + 0.002 * Math.sin(2 * Math.PI * 4.2 * t);   // почти без вибрато
    ph += (freq * vib) / SR;
    add(at + i, ((ph % 1) < 0.5 ? 1 : -1) * env * gain);
  }
}

// пэд: треугольник, чтобы не спорил с лидом
function pad(at, freqs, dur, gain = 0.035) {
  const len = Math.round(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 2) * Math.min(1, (dur - t) * 2);
    let v = 0;
    for (const f of freqs) v += Math.sin(2 * Math.PI * f * t);
    add(at + i, (v / freqs.length) * env * gain);
  }
}

// райзер — восходящий шум перед сменой секции
function riser(at, dur, gain = 0.10) {
  const len = Math.round(dur * SR);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR, k = t / dur;
    const nz = rnd() * 2 - 1;
    const hp = nz - prev; prev = nz;
    add(at + i, hp * k * k * gain);
  }
}

// ── гармония: Am — F — C — G (по такту) ─────────────────────────
const A2 = 110, F2 = 87.31, C3 = 130.81, G2 = 98;
// андалузский ход: Am – G – F – E. Никакого мажора, только напряжение.
const PROG = [
  { root: A2, chord: [A2, 130.81, 164.81] },        // Am   A-C-E
  { root: 98, chord: [98, 123.47, 146.83] },        // G    G-B-D
  { root: F2, chord: [87.31, 110, 130.81] },        // F    F-A-C
  { root: 82.41, chord: [82.41, 103.83, 123.47] },  // E    E-G#-B  (доминанта)
];

// acid-паттерн в полутонах от корня (16 шагов)
// минорная секста и тритон вместо «весёлой» терции
const ACID_PAT = [0, 0, -5, 0, 6, 0, -5, 0, 0, 0, 6, 0, 1, 0, -5, 6];

// мелодия лида по тактам (8-е, 8 шагов; null = пауза)
// короткая мрачная фраза, много пауз — не «детская мелодия»
const LEAD_PAT = [
  [0, null, null, 6, null, null, 3, null],
  [0, null, null, -5, null, null, 6, null],
  [0, null, null, 1, null, null, -5, null],
  [0, null, 6, null, 3, null, 1, null],
];

const semi = (f, st) => f * Math.pow(2, st / 12);

// ── аранжировка ─────────────────────────────────────────────────
const bars = Math.ceil(DUR / bar);
const introBars = 1;                        // 1 такт без кика — вступление

for (let b = 0; b < bars; b++) {
  const barAt = b * bar;
  const barS = Math.round(barAt * SR);
  const P = PROG[b % PROG.length];
  const isIntro = b < introBars;
  const isBreak = b === bars - 2;                    // предпоследний такт — сброс
  const isLast = b === bars - 1;

  // саб-синус: низ под кик, даёт «вес»
function sub(at, freq, dur, gain = 0.22) {
  const len = Math.round(dur * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t * 80) * Math.exp(-t * 3.5);
    add(at + i, Math.sin(2 * Math.PI * freq * t) * env * gain);
  }
}

// том: низкий удар для «злости»
function tom(at, gain = 0.18) {
  const len = Math.round(0.16 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.exp(-t * 18);
    const f = 90 + 60 * Math.exp(-t * 30);
    add(at + i, Math.sin(2 * Math.PI * f * t) * env * gain);
  }
}

// ── кик: на каждой четверти (в интро — только половина)
  if (!isIntro && !isBreak) {
    for (let k = 0; k < 4; k++) kick(Math.round((barAt + k * beat) * SR), k === 0 ? 1.0 : 0.92);
    sub(barS, P.root, bar * 0.85, 0.24);
  } else {
    kick(Math.round(barAt * SR), 0.8);
  }

  // ── rolling bass: 16-е, нота меняется по аккорду
  for (let s = 0; s < 16; s++) {
    const at = Math.round((barAt + s * step) * SR);
    const note = s % 8 === 6 ? 12 : 0;               // «подъём» на 7-й ноте
    bassTri(at, semi(P.root, note), step * 0.85, s % 4 === 0 ? 0.16 : 0.30);   // на кике бас приглушён
  }

  // ── хэты: открытый на 8-х off-beat, закрытый на 16-х
  for (let s = 0; s < 16; s++) {
    const at = Math.round((barAt + s * step) * SR);
    if (s % 4 === 2) hatOpen(at, 0.14);              // off-beat открытый
    if (s === 8) tom(at, 0.16);                      // том на второй половине
    if (s === 12) tom(at, 0.12);                     // и на четвёртой
    if (s % 2 === 1 && s % 4 !== 2) hatClosed(at, 0.06);
  }

  // ── acid: 16-е по паттерну, яркость меняется по такту
  if (!isIntro) {
    const duty = 0.35 + 0.25 * Math.sin(b * 0.9);    // «открытие фильтра»
    for (let s = 0; s < 16; s++) {
      const st = ACID_PAT[s];
      const at = Math.round((barAt + s * step) * SR);
      acid(at, semi(P.root * 4, st), step * 0.7, duty, 0.17, s % 4 === 0 ? 8 : 16);
    }
  }

  // ── лид отключён: техно-дарк без мелодии
  if (false && b >= 2) {
    const mel = LEAD_PAT[b % LEAD_PAT.length];
    mel.forEach((st, k) => {
      if (st === null) return;
      const at = Math.round((barAt + k * beat / 2) * SR);
      lead(at, semi(P.root * 2, st), beat * 0.42, 0.13);
    });
  }

  // ── пэд: аккорд на весь такт
  pad(barS, P.chord, bar * 0.95, isIntro ? 0.05 : 0.028);

  // ── райзер перед каждым 4-м тактом
  if (isBreak) riser(Math.round(barAt * SR), bar, 0.14);
  else if (b > 0 && b % 4 === 3) riser(Math.round((barAt + bar * 0.55) * SR), bar * 0.45, 0.09);
}

// ── мастер: лёгкая сатурация + пик + фейды ─────────────────────
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(buf[i]));
const norm = peak > 0 ? 0.9 / peak : 1;
const fade = Math.round(0.25 * SR);
for (let i = 0; i < N; i++) {
  let v = Math.tanh(buf[i] * norm * 1.4) * 0.85;
  if (i < fade) v *= i / fade;
  if (i > N - fade) v *= (N - i) / fade;
  buf[i] = v;
}

// ── WAV ─────────────────────────────────────────────────────────
const out = Buffer.alloc(44 + N * 2);
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 2, 4); out.write('WAVE', 8);
out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20);
out.writeUInt16LE(1, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28);
out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
out.write('data', 36); out.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) {
  const v = Math.max(-1, Math.min(1, buf[i]));
  out.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
}
fs.mkdirSync(OUT.replace(/[\\/][^\\/]+$/, ''), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`psy: ${OUT} ${DUR.toFixed(1)}s @ ${BPM}bpm, ${bars} тактов, пик ${(0.9).toFixed(2)}`);
