#!/usr/bin/env node
// Роли маскота в кадре: 10 сценариев, где он действует, а не просто стоит.
//   node tools/mascot-roles.mjs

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

// карточка 270×480 как кадр ролика, апскейл 2
const CW = 270, CH = 480, SC = 2;
const COLS = 5, ROWS = 2, GAP = 16, PAD = 20, LBL = 26;
const W = PAD * 2 + COLS * CW * SC + (COLS - 1) * GAP;
const H = PAD * 2 + ROWS * (CH * SC + LBL) + (ROWS - 1) * GAP + 30;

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
const windowBox = (x, y, w, h, col = C.white) => {
  rect(x - 1, y - 1, w + 2, h + 2, C.black);
  frame(x, y, w, h, col, 2);
  rect(x + 2, y + 2, w - 4, h - 4, C.black);
};

// маскот: px размер пикселя, позы через руки
// arms: 'down' | 'point-left' | 'point-right' | 'up' | 'hold' | 'present' | 'peek'
function mascot(x, y, px, o = {}) {
  const { eyes = 'open', mouth = 'flat', arms = 'down', ant = C.red, body = C.yellow } = o;
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  p(7, 0, 2, 1, ant); p(7, 1, 2, 1, ant); p(6, 2, 4, 1, C.white);
  p(2, 3, 12, 8, C.white); p(2, 3, 12, 1, C.white); p(2, 10, 12, 1, C.plum);
  if (eyes === 'blink') { p(4, 6, 3, 1, C.navy); p(9, 6, 3, 1, C.navy); }
  else if (eyes === 'wide') { p(4, 5, 3, 4, C.navy); p(9, 5, 3, 4, C.navy); p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white); }
  else if (eyes === 'x') { p(4, 6, 3, 1, C.red); p(5, 5, 1, 3, C.red); p(9, 6, 3, 1, C.red); p(10, 5, 1, 3, C.red); }
  else { p(4, 5, 3, 3, C.navy); p(9, 5, 3, 3, C.navy); p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white); }

  if (mouth === 'smile') { p(6, 9, 4, 1, C.navy); p(5, 8, 1, 1, C.navy); p(10, 8, 1, 1, C.navy); }
  else if (mouth === 'open') { p(6, 8, 4, 2, C.navy); }

  p(3, 11, 10, 4, body); p(3, 11, 10, 1, C.white);
  p(7, 12, 2, 1, C.black); p(8, 13, 1, 1, C.black);

  // руки по позе
  if (arms === 'point-left') { p(-4, 9, 6, 2, body); p(-5, 8, 1, 1, C.white); p(13, 11, 2, 3, body); }
  else if (arms === 'point-right') { p(13, 9, 6, 2, body); p(18, 8, 1, 1, C.white); p(1, 11, 2, 3, body); }
  else if (arms === 'up') { p(1, 8, 2, 4, body); p(13, 8, 2, 4, body); }
  else if (arms === 'hold') { p(1, 10, 3, 2, body); p(12, 10, 3, 2, body); }
  else if (arms === 'present') { p(-2, 10, 4, 2, body); p(14, 10, 4, 2, body); }
  else { p(1, 11, 2, 3, body); p(13, 11, 2, 3, body); }

  p(3, 15, 4, 1, C.navy); p(9, 15, 4, 1, C.navy);
}

// фон кадра
function stage(x, y) {
  rect(x, y, CW, CH, C.navy);
  for (let j = 0; j < CH; j++) {
    const d = Math.pow(j / CH, 1.3) * 8;
    ctx.fillStyle = C.plum;
    for (let i = 0; i < CW; i++) if ((i + j) % 8 < d) ctx.fillRect(x + i, y + j, 1, 1);
  }
  frame(x, y, CW, CH, 'rgba(255,241,232,.25)', 1);
}

const ROLES = [
  ['1 · ВЕДУЩИЙ', 'справа, окно слева', (x, y) => {
    mascot(x + 150, y + 250, 5, { mouth: 'open', arms: 'down' });
    windowBox(x + 20, y + 180, 120, 70);
    txt('ПРИВЕТ', x + 32, y + 196, 6, C.lime);
    txt('ЭТО Я', x + 32, y + 214, 6, C.white);
  }],
  ['2 · ПОКАЗЫВАЕТ', 'указывает на объект', (x, y) => {
    mascot(x + 30, y + 300, 5, { mouth: 'smile', arms: 'point-right' });
    windowBox(x + 150, y + 290, 100, 60, C.yellow);
    txt('ЭТО', x + 164, y + 304, 6, C.yellow);
    txt('БАГ', x + 164, y + 322, 6, C.white);
    rect(x + 136, y + 320, 10, 2, C.yellow);
  }],
  ['3 · ДЕРЖИТ ПЛАШКУ', 'табличка в руках', (x, y) => {
    mascot(x + 105, y + 250, 5, { mouth: 'smile', arms: 'hold' });
    rect(x + 55, y + 340, 160, 44, C.plum);
    frame(x + 55, y + 340, 160, 44, C.white, 2);
    txt('МИФ', x + 135, y + 352, 8, C.white, 'center');
  }],
  ['4 · РЕАГИРУЕТ', 'шок рядом с результатом', (x, y) => {
    mascot(x + 30, y + 300, 5, { eyes: 'wide', mouth: 'open', arms: 'up' });
    windowBox(x + 130, y + 300, 120, 56, C.red);
    txt('ОШИБКА', x + 190, y + 316, 6, C.red, 'center');
  }],
  ['5 · ЗАГЛЯДЫВАЕТ', 'снизу в окно', (x, y) => {
    windowBox(x + 35, y + 140, 200, 90);
    txt('ЧТО ТУТ?', x + 135, y + 168, 6, C.white, 'center');
    mascot(x + 105, y + 236, 5, { eyes: 'wide', mouth: 'open', arms: 'up' });
    rect(x + 95, y + 228, 80, 6, C.navy);
  }],
  ['6 · СИДИТ НА БАРЕ', 'на диаграмме', (x, y) => {
    // бары
    const vals = [.5, .8, .35];
    vals.forEach((v, i) => {
      const bh = Math.round(120 * v);
      rect(x + 50 + i * 60, y + 380 - bh, 40, bh, i === 1 ? C.lime : C.plum);
      frame(x + 50 + i * 60, y + 380 - bh, 40, bh, C.white, 2);
    });
    mascot(x + 108, y + 380 - 120 - 40, 4, { mouth: 'smile', arms: 'down' });
  }],
  ['7 · ТОЛКАЕТ', 'двигает объект', (x, y) => {
    mascot(x + 40, y + 290, 5, { mouth: 'flat', arms: 'point-right' });
    rect(x + 140, y + 300, 90, 60, C.plum);
    frame(x + 140, y + 300, 90, 60, C.white, 2);
    txt('ТЕКСТ', x + 185, y + 320, 6, C.white, 'center');
    rect(x + 128, y + 326, 14, 3, C.yellow);
  }],
  ['8 · НА ГРЕБНЕ', 'вход и выход канала', (x, y) => {
    // волна
    for (let i = 0; i < CW; i++) {
      const top = y + 340 - Math.round(Math.sin(i * .04) * 26) - 20;
      rect(x + i, top, 1, CH - (top - y), C.plum);
    }
    mascot(x + 100, y + 250, 5, { mouth: 'smile', arms: 'up' });
    rect(x + 80, y + 336, 70, 5, C.yellow);
  }],
  ['9 · В УГЛУ', 'маленький комментатор', (x, y) => {
    windowBox(x + 30, y + 200, 210, 120);
    txt('ОСНОВНОЙ', x + 50, y + 225, 7, C.white);
    txt('ТЕКСТ', x + 50, y + 250, 7, C.white);
    txt('КАДРА', x + 50, y + 275, 7, C.yellow);
    mascot(x + 200, y + 350, 4, { eyes: 'blink', mouth: 'smile', arms: 'down' });
  }],
  ['10 · РЯДОМ С ЛОГО', 'финал ролика', (x, y) => {
    mascot(x + 30, y + 200, 5, { mouth: 'smile', arms: 'point-right' });
    txt('YOURBRAND', x + 130, y + 210, 7, C.white);
    txt('ПОДПИШИСЬ', x + 130, y + 240, 5, C.red);
    frame(x + 120, y + 270, 130, 30, C.yellow, 2);
    txt('@your_brand', x + 185, y + 280, 5, C.yellow, 'center');
  }],
];

ROLES.forEach(([title, sub, fn], i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = PAD + col * (CW * SC + GAP);
  const y = PAD + row * (CH * SC + LBL + GAP);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(SC, SC);
  stage(0, 0);
  fn(0, 0);
  ctx.restore();

  txt(title, x, y + CH * SC + 4, 11, C.yellow);
  txt(sub, x, y + CH * SC + 18, 9, 'rgba(255,244,232,.5)');
});

txt('РОЛИ МАСКОТА В КАДРЕ', W / 2, H - 20, 12, 'rgba(255,244,232,.55)', 'center');

fs.writeFileSync(path.join(OUT, 'mascot-roles.png'), canvas.toBuffer('image/png'));
console.log('лист:', W + '×' + H);
