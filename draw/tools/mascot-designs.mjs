#!/usr/bin/env node
// Пять вариантов дизайна маскота, у каждого четыре эмоции.
// Задача: силуэт узнаётся с 20 px, эмоции читаются по бровям и форме глаз.
//   node tools/mascot-designs.mjs

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const OUT = 'out/covers';
fs.mkdirSync(OUT, { recursive: true });
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const C = {
  black: '#000000', navy: '#1D2B53', plum: '#7E2553',
  white: '#FFF1E8', lime: '#00E436', red: '#FF004D', yellow: '#FFEC27',
};
const PS = '"Press Start 2P",monospace';

// карточки: 4 колонки (эмоции) × 5 строк (дизайны)
const CW = 210, CH = 210, SC = 2;
const COLS = 4, ROWS = 5, GAP = 10, PAD = 20, LBL = 24, NAME = 150;
const W = PAD * 2 + NAME + COLS * CW * SC + (COLS - 1) * GAP;
const H = PAD * 2 + 40 + ROWS * (CH * SC + LBL) + (ROWS - 1) * GAP;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, W, H);

const rect = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const frame = (x, y, w, h, col, th = 2) => {
  rect(x, y, w, th, col); rect(x, y + h - th, w, th, col);
  rect(x, y, th, h, col); rect(x + w - th, y, th, h, col);
};
const txt = (s, x, y, size, col, align = 'left') => {
  ctx.font = `400 ${size}px ${PS}`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = col; ctx.fillText(s, x, y);
};

const EMOTIONS = ['РАДОСТЬ', 'ШОК', 'ЗЛОСТЬ', 'ГРУСТЬ'];

// ── A. ЭКРАН-ГОЛОВА ─────────────────────────────────────────────
// Голова — монитор, лицо на экране. Узнаётся по рамке и подставке.
function designA(x, y, px, emo) {
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  // антенна с шариком
  p(7, 0, 2, 2, C.yellow);
  p(8, 2, 1, 2, C.white);
  // корпус-монитор
  p(1, 4, 14, 9, C.navy);
  frame(x + 1 * px, y + 4 * px, 14 * px, 9 * px, C.white, px);
  // экран
  p(3, 6, 10, 5, C.black);
  // лицо на экране
  if (emo === 0) { // радость: глаза-галочки, улыбка
    p(4, 7, 2, 1, C.lime); p(5, 8, 1, 1, C.lime);
    p(9, 7, 2, 1, C.lime); p(9, 8, 1, 1, C.lime);
    p(6, 9, 4, 1, C.lime);
  } else if (emo === 1) { // шок: большие глаза, рот-квадрат
    p(4, 7, 2, 2, C.white); p(9, 7, 2, 2, C.white);
    p(6, 9, 4, 2, C.white);
  } else if (emo === 2) { // злость: брови и узкие глаза
    p(4, 7, 3, 1, C.red); p(8, 7, 3, 1, C.red);
    p(4, 8, 2, 1, C.red); p(9, 8, 2, 1, C.red);
    p(6, 9, 4, 1, C.red);
  } else { // грусть: глаза вниз, рот дугой
    p(4, 8, 2, 1, C.plum); p(9, 8, 2, 1, C.plum);
    p(6, 9, 4, 1, C.plum); p(6, 8, 1, 1, C.plum); p(9, 8, 1, 1, C.plum);
  }
  // подставка
  p(6, 13, 4, 1, C.white);
  p(5, 14, 6, 1, C.white);
}

// ── B. КРУГЛОГОЛОВЫЙ С УШАМИ ─────────────────────────────────────
// Круглая голова, торчащие уши-динамики, крупные глаза.
function designB(x, y, px, emo) {
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  // уши
  p(0, 5, 2, 4, C.yellow);
  p(14, 5, 2, 4, C.yellow);
  p(0, 6, 1, 2, C.white);
  p(15, 6, 1, 2, C.white);
  // голова круг
  for (let j = -5; j <= 5; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, 30 - j * j)));
    p(8 - w, 7 + j, w * 2, 1, C.white);
  }
  // глаза крупные
  if (emo === 0) { p(4, 6, 3, 3, C.navy); p(10, 6, 3, 3, C.navy); p(4, 6, 1, 1, C.white); p(10, 6, 1, 1, C.white); p(6, 10, 5, 1, C.navy); p(5, 9, 1, 1, C.navy); p(11, 9, 1, 1, C.navy); }
  else if (emo === 1) { p(4, 5, 3, 4, C.navy); p(10, 5, 3, 4, C.navy); p(7, 10, 3, 2, C.navy); }
  else if (emo === 2) { p(4, 7, 3, 2, C.red); p(10, 7, 3, 2, C.red); p(3, 5, 4, 1, C.red); p(10, 5, 4, 1, C.red); p(6, 10, 5, 1, C.red); }
  else { p(4, 8, 3, 2, C.navy); p(10, 8, 3, 2, C.navy); p(6, 11, 5, 1, C.navy); p(5, 10, 1, 1, C.navy); p(11, 10, 1, 1, C.navy); }
  // румянец
  if (emo === 0) { rect(x + 3 * px, y + 9 * px, 2 * px, 1 * px, C.red); }
}

// ── C. КУБ С БОЛЬШИМ ЭКРАНОМ ────────────────────────────────────
// Квадратная голова, глаза-пиксели во всю ширину, рот-сегмент.
function designC(x, y, px, emo) {
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  // антенны-рожки
  p(3, 0, 1, 3, C.red); p(12, 0, 1, 3, C.red);
  p(3, 0, 1, 1, C.yellow); p(12, 0, 1, 1, C.yellow);
  // голова
  p(2, 3, 12, 8, C.white);
  frame(x + 2 * px, y + 3 * px, 12 * px, 8 * px, C.plum, px);
  // «щёки»-панели
  p(2, 9, 2, 2, C.plum); p(12, 9, 2, 2, C.plum);

  if (emo === 0) { // радость: глаза-дуги, широкий рот
    p(4, 6, 2, 1, C.navy); p(5, 5, 1, 1, C.navy);
    p(10, 6, 2, 1, C.navy); p(10, 5, 1, 1, C.navy);
    p(6, 8, 4, 2, C.navy);
  } else if (emo === 1) { // шок: квадратные глаза, рот-круг
    p(4, 5, 3, 3, C.navy); p(9, 5, 3, 3, C.navy);
    p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white);
    p(7, 9, 2, 2, C.navy);
  } else if (emo === 2) { // злость: наклонные глаза
    p(4, 5, 3, 1, C.red); p(5, 6, 2, 1, C.red);
    p(9, 5, 3, 1, C.red); p(9, 6, 2, 1, C.red);
    p(6, 9, 4, 1, C.red);
  } else { // грусть: глаза-точки вниз, рот маленький
    p(5, 7, 2, 1, C.navy); p(9, 7, 2, 1, C.navy);
    p(7, 9, 2, 1, C.navy);
  }
}

// ── D. КАПЛЯ / ПУЗЫРЬ ────────────────────────────────────────────
// Округлое тело-капля, маленькая голова внутри. Милый силуэт.
function designD(x, y, px, emo) {
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  // капля
  for (let j = -6; j <= 6; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, 40 - j * j)));
    p(8 - w, 7 + j, w * 2, 1, C.lime);
  }
  p(7, 0, 2, 3, C.lime);
  p(7, 0, 1, 1, C.yellow);
  // лицо-вырез
  p(4, 4, 8, 6, C.black);
  // глаза
  if (emo === 0) { p(5, 5, 2, 2, C.white); p(9, 5, 2, 2, C.white); p(6, 8, 4, 1, C.white); }
  else if (emo === 1) { p(5, 5, 2, 3, C.white); p(9, 5, 2, 3, C.white); p(7, 8, 2, 1, C.white); }
  else if (emo === 2) { p(5, 6, 2, 1, C.red); p(9, 6, 2, 1, C.red); p(5, 5, 1, 1, C.red); p(10, 5, 1, 1, C.red); }
  else { p(5, 6, 2, 1, C.white); p(9, 6, 2, 1, C.white); p(6, 8, 1, 1, C.white); p(9, 8, 1, 1, C.white); }
  // капли-ножки
  p(5, 14, 2, 1, C.lime); p(9, 14, 2, 1, C.lime);
}

// ── E. ТЕЛЕВИЗОР С РУЧКАМИ ──────────────────────────────────────
// Голова-телевизор, ручки-крутилки сбоку, «уши»-кнопки.
function designE(x, y, px, emo) {
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  // корпус
  p(0, 3, 16, 10, C.plum);
  frame(x, y + 3 * px, 16 * px, 10 * px, C.white, px);
  // экран
  p(2, 5, 9, 6, C.black);
  // ручки
  p(12, 6, 2, 2, C.yellow);
  p(12, 9, 2, 1, C.white);
  // ножки
  p(2, 13, 3, 1, C.white); p(11, 13, 3, 1, C.white);

  if (emo === 0) { p(3, 7, 2, 2, C.lime); p(8, 7, 2, 2, C.lime); p(4, 10, 5, 1, C.lime); }
  else if (emo === 1) { p(3, 6, 3, 3, C.white); p(8, 6, 3, 3, C.white); p(5, 10, 3, 1, C.white); }
  else if (emo === 2) { p(3, 7, 3, 1, C.red); p(8, 7, 3, 1, C.red); p(4, 10, 5, 1, C.red); }
  else { p(3, 8, 2, 1, C.plum); p(8, 8, 2, 1, C.plum); p(4, 10, 5, 1, C.plum); }
}

const DESIGNS = [
  ['A · ЭКРАН', 'голова-монитор, лицо на экране', designA],
  ['B · УШИ', 'круглая голова, крупные глаза', designB],
  ['C · КУБ', 'квадрат, рожки, глаза во всю ширину', designC],
  ['D · КАПЛЯ', 'круглый милый силуэт', designD],
  ['E · ТЕЛЕВИЗОР', 'корпус с ручками и ножками', designE],
];

const px = 12;              // размер пикселя маскота
const mW = 16 * px, mH = 16 * px;

txt('5 ВАРИАНТОВ МАСКОТА · 4 ЭМОЦИИ', PAD, PAD - 4, 16, C.yellow);

DESIGNS.forEach(([name, sub, fn], row) => {
  const y0 = PAD + 40 + row * (CH * SC + LBL + GAP);

  // подпись слева
  txt(name, PAD, y0 + 40, 14, C.yellow);
  txt(sub.slice(0, 22), PAD, y0 + 62, 10, 'rgba(255,244,232,.5)');
  txt(sub.slice(22), PAD, y0 + 76, 10, 'rgba(255,244,232,.5)');

  EMOTIONS.forEach((emo, col) => {
    const x0 = PAD + NAME + col * (CW * SC + GAP);
    // фон карточки
    rect(x0, y0, CW * SC, CH * SC, C.navy);
    ctx.fillStyle = C.plum;
    for (let j = 0; j < CH * SC; j++) {
      const d = Math.pow(j / (CH * SC), 1.3) * 6;
      for (let i = 0; i < CW * SC; i++) if ((i + j) % 8 < d) ctx.fillRect(x0 + i, y0 + j, 1, 1);
    }
    frame(x0, y0, CW * SC, CH * SC, 'rgba(255,241,232,.3)', 2);

    // маскот по центру
    ctx.save();
    ctx.translate(x0 + (CW * SC - mW) / 2, y0 + (CH * SC - mH) / 2 + 6);
    fn(0, 0, px, col);
    ctx.restore();

    // подпись эмоции
    txt(emo, x0 + 8, y0 + CH * SC - 18, 9, C.white);
  });
});

fs.writeFileSync(path.join(OUT, 'mascot-designs.png'), canvas.toBuffer('image/png'));
console.log('лист:', W + '×' + H);
