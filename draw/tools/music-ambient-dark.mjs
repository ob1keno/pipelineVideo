// Тёмный эмбиент для «Матрицы»: низкий гул, минорные аккорды, редкие удары,
// металлические звоны. Всё синтезом, без сэмплов. Основа — audio.mjs из кита.
//   node tools/music-ambient-dark.mjs --out work/amb.wav --duration 12
import fs from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'work/amb.wav');
const DUR = Number(arg('duration', '12'));
const BPM = Number(arg('bpm', '44'));
const BEAT = 60 / BPM;   // 1.3636 с при 44
const SR = 44100;
const PK2 = Math.PI * 2;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

const rng = (s) => () => {
  s |= 0; s = (s + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r = rng(7);

const N = Math.floor(DUR * SR);
const dryL = new Float32Array(N), dryR = new Float32Array(N);
const sendL = new Float32Array(N), sendR = new Float32Array(N);

// ── ДРОН: два низких тона, расстроенных, очень медленное «дыхание» ──
// A1 (33) + тритон Eb2 (39) — самый напряжённый интервал
{
  let p1 = 0, p2 = 0, p3 = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const lfo = 0.55 + 0.45 * Math.sin(PK2 * t / 17 - 1.2);
    p1 += PK2 * mtof(33) / SR;
    p2 += PK2 * mtof(39) / SR;      // тритон — «злой» обертон
    p3 += PK2 * mtof(21) / SR;      // суб-октава, почти инфразвук
    const v = (Math.sin(p1) * 0.9 + Math.sin(p2) * 0.45 + Math.sin(p3) * 0.35) * 0.048 * lfo;
    dryL[i] += v; dryR[i] += v * 0.97;
  }
}

// ── ПЭД: минорная последовательность Dm - Bb - Gm - A ──────────
// Медленно, каждые 8 секунд, с длинным хвостом
const CHORDS = [
  [50, 57, 62, 65],   // Dm
  [46, 53, 58, 62],   // Bb
  [43, 50, 55, 58],   // Gm
  [45, 52, 57, 61],   // A (мажор — напряжение)
];
const CH_LEN = 8.0;
for (let c = 0, t0 = 0; t0 < DUR; c++, t0 += CH_LEN) {
  const notes = CHORDS[c % CHORDS.length];
  notes.forEach((m, k) => {
    const f0 = mtof(m);
    const len = CH_LEN + 5;
    const pan = (r() * 2 - 1) * 0.6;
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    const i0 = Math.floor(t0 * SR), i1 = Math.min(N, i0 + Math.floor(len * SR));
    // три расстроенных голоса на ноту
    for (const dc of [-9, 0, 9]) {
      const f = f0 * 2 ** (dc / 1200);
      let ph = r() * PK2;
      for (let i = i0; i < i1; i++) {
        const tt = (i - i0) / SR;
        const a = Math.min(1, tt / 4);                  // очень мягкая атака
        const rl = Math.min(1, (len - tt) / 6);         // длинный хвост
        ph += PK2 * f * (1 + 0.0015 * Math.sin(PK2 * 0.17 * tt + k)) / SR;
        const v = (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph)) * 0.010 * a * rl;
        dryL[i] += v * gl; dryR[i] += v * gr;
      }
    }
  });
}

// ── ФИЛЬТР: медленно открывается и закрывается, 300..1400 Гц ──
{
  let yl = 0, yr = 0;
  for (let i = 0; i < N; i++) {
    const fc = 300 + 1100 * (0.5 + 0.5 * Math.sin(PK2 * (i / SR) / 23 - 0.8));
    const a = 1 - Math.exp(-PK2 * fc / SR);
    yl += a * (dryL[i] - yl);
    yr += a * (dryR[i] - yr);
    dryL[i] = yl; dryR[i] = yr;
    sendL[i] += yl * 0.55; sendR[i] += yr * 0.55;
  }
}

// ── СЕРДЦЕБИЕНИЕ: низкий удар, два подряд — «тук-тук» ────────
function heartbeat(t0, amp) {
  const beat = (off, a) => {
    const i0 = Math.floor((t0 + off) * SR), i1 = Math.min(N, i0 + Math.floor(0.6 * SR));
    let ph = 0;
    for (let i = i0; i < i1; i++) {
      const tt = (i - i0) / SR;
      ph += PK2 * (34 + 30 * Math.exp(-tt * 20)) / SR;
      const v = (Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * Math.exp(-tt * 5.5) * a * Math.min(1, tt * 400);
      dryL[i] += v; dryR[i] += v; sendL[i] += v * 0.15; sendR[i] += v * 0.15;
    }
  };
  beat(0, amp);
  beat(0.21, amp * 0.66);
}

// ── МЕТАЛЛИЧЕСКИЙ ЗВОН: негармонические обертоны, как в «Clubbed to Death»
const bell = (t0, m, pan, amp, rev = 0.9) => {
  const f = mtof(m);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  const i0 = Math.floor(t0 * SR), i1 = Math.min(N, i0 + 6 * SR);
  for (let i = i0; i < i1; i++) {
    const tt = (i - i0) / SR;
    let v = 0;
    // отношения частот реального колокола
    for (const [q, a, d] of [[1, 1, 0.55], [2.76, 0.42, 1.1], [5.4, 0.2, 2.0], [8.93, 0.09, 3.4]]) {
      v += a * Math.sin(PK2 * f * q * tt) * Math.exp(-tt * d);
    }
    v *= amp * Math.min(1, tt * 300);
    dryL[i] += v * gl * (1 - rev * 0.6); dryR[i] += v * gr * (1 - rev * 0.6);
    sendL[i] += v * gl * rev; sendR[i] += v * gr * rev;
  }
};

// ── РАЙЗЕР: шум с открывающимся фильтром ─────────────────────
function riser(t0, t1, amp) {
  const i0 = Math.floor(t0 * SR), i1 = Math.min(N, Math.floor(t1 * SR)), L = Math.max(1, i1 - i0);
  let ya = 0, yb = 0, ph = 0;
  for (let i = i0; i < i1; i++) {
    const k = (i - i0) / L;
    const fc = 200 * Math.pow(24, k);
    const a = 1 - Math.exp(-PK2 * fc / SR);
    ya += a * (r() * 2 - 1 - ya);
    yb += a * (r() * 2 - 1 - yb);
    ph += PK2 * (120 + 900 * k * k) / SR;
    const g = amp * k * k * Math.min(1, (1 - k) * 50);
    const s = Math.sin(ph) * 0.4;
    dryL[i] += (ya * 1.4 + s) * g * 0.5; dryR[i] += (yb * 1.4 + s) * g * 0.5;
    sendL[i] += (ya + s) * g * 0.8; sendR[i] += (yb + s) * g * 0.8;
  }
}

// ── ПАРТИТУРА: под появление колонок (0..4 с) и заголовок (3.6..) ──
// сердцебиение с самого начала — оно и задаёт «тревогу»
for (let t = 0; t < DUR; t += BEAT) heartbeat(t, 0.52 + 0.10 * Math.min(1, t / 5));

// колонки рождаются до 4.4 с — райзер ведёт к этому моменту
riser(0.2, BEAT * 2, 0.14);
riser(BEAT * 2.6, BEAT * 3.4, 0.20);

// звоны: редкие, появляются с 2 с и учащаются
const PENT = [69, 72, 74, 76, 79, 81, 84, 88];
let tt = 2.0;
while (tt < DUR - 1.5) {
  bell(tt, PENT[Math.floor(r() * 8)] - (r() < 0.35 ? 12 : 0), r() * 1.6 - 0.8, 0.030 + 0.02 * r());
  tt += 2.2 + r() * 2.8;
}

// акцент на появлении заголовка
bell(3.7, 57, -0.3, 0.10, 1.0);
bell(3.75, 64, 0.3, 0.08, 1.0);
bell(6.5, 69, 0, 0.07, 1.0);

// ── РЕВЕР ШРЁДЕРА: 6 гребенчатых + 2 all-pass, разные задержки L/R ──
function reverb(x, off) {
  const out = new Float32Array(N);
  const comb = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => (d + off) * 1.8 | 0)
    .map((d) => ({ b: new Float32Array(d), i: 0, lp: 0 }));
  const ap = [556, 441].map((d) => ({ b: new Float32Array(d + off), i: 0 }));
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (const c of comb) {
      const y = c.b[c.i];
      c.lp = y * 0.72 + c.lp * 0.28;
      c.b[c.i] = x[i] + c.lp * 0.9;
      if (++c.i >= c.b.length) c.i = 0;
      s += y;
    }
    s *= 0.2;
    for (const a of ap) {
      const v = a.b[a.i];
      const w = s + 0.5 * v;
      s = -0.5 * w + v;
      a.b[a.i] = w;
      if (++a.i >= a.b.length) a.i = 0;
    }
    out[i] = s;
  }
  return out;
}

const wl = reverb(sendL, 0), wr = reverb(sendR, 23);
const L = new Float32Array(N), R = new Float32Array(N);
let pk = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = Math.min(1, t / 2.5) * Math.min(1, (DUR - t) / 4);
  L[i] = (dryL[i] + wl[i] * 1.1) * g;
  R[i] = (dryR[i] + wr[i] * 1.1) * g;
  pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
}
const k = 0.9 / (pk || 1);
for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; }

// ── WAV ──────────────────────────────────────────────────────
const n = N;
const b = Buffer.alloc(44 + n * 4);
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8);
b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
b.write('data', 36); b.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) {
  b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
  b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
}
fs.writeFileSync(OUT, b);
console.log(`эмбиент дарк: ${OUT} ${DUR}s, пик 0.90`);
