#!/usr/bin/env node
// Сводный каталог: все варианты маскота и волны в одном листе, 16 карточек.
//   node tools/mascot-all.mjs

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

const COLS = 4, CW = 290, CH = 300, GAP = 14, PAD = 22, LBL = 44;
const ROWS = 4;
const W = PAD * 2 + COLS * CW + (COLS - 1) * GAP;
const H = PAD * 2 + ROWS * (CH + LBL) + (ROWS - 1) * GAP + 20;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, W, H);

const rect = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const frame = (x, y, w, h, col, th = 3) => {
  rect(x, y, w, th, col); rect(x, y + h - th, w, th, col);
  rect(x, y, th, h, col); rect(x + w - th, y, th, h, col);
};
const txt = (s, x, y, size, col, align = 'left') => {
  ctx.font = `400 ${size}px ${PS}`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = col; ctx.fillText(s, x, y);
};

function mascot(x, y, px, o = {}) {
  const { eyes = 'open', mouth = 'flat', body = C.yellow, tint = C.white, extra = null, ant = C.red } = o;
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);
  p(7, 0, 2, 1, ant); p(7, 1, 2, 1, ant); p(6, 2, 4, 1, tint);
  p(2, 3, 12, 8, tint); p(2, 3, 12, 1, C.white); p(2, 10, 12, 1, C.plum);
  if (eyes === 'blink') { p(4, 6, 3, 1, C.navy); p(9, 6, 3, 1, C.navy); }
  else if (eyes === 'wide') { p(4, 5, 3, 4, C.navy); p(9, 5, 3, 4, C.navy); p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white); }
  else if (eyes === 'x') { p(4, 6, 3, 1, C.red); p(5, 5, 1, 3, C.red); p(9, 6, 3, 1, C.red); p(10, 5, 1, 3, C.red); }
  else { p(4, 5, 3, 3, C.navy); p(9, 5, 3, 3, C.navy); p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white); }
  p(3, 8, 1, 1, C.plum); p(12, 8, 1, 1, C.plum);
  if (mouth === 'smile') { p(6, 9, 4, 1, C.navy); p(5, 8, 1, 1, C.navy); p(10, 8, 1, 1, C.navy); }
  else if (mouth === 'sad') { p(6, 9, 4, 1, C.red); }
  else if (mouth === 'open') { p(6, 8, 4, 2, C.navy); }
  else { p(6, 9, 4, 1, C.navy); }
  p(3, 11, 10, 4, body); p(3, 11, 10, 1, C.white);
  p(7, 12, 2, 1, C.black); p(8, 13, 1, 1, C.black);
  p(1, 11, 2, 3, body); p(13, 11, 2, 3, body);
  if (extra === 'hello') { p(13, 9, 2, 2, body); p(14, 8, 1, 1, tint); }
  p(3, 15, 4, 1, C.navy); p(9, 15, 4, 1, C.navy);
}

function wave(x, y, w, h, col, foam, seed = 0) {
  for (let i = 0; i < w; i++) {
    const k = i / w;
    const crest = Math.sin(k * 3.1 + seed) * 0.5 + 0.5;
    const top = Math.round(y + h * (1 - crest) * 0.9);
    rect(x + i, top, 1, y + h - top, col);
  }
  for (let i = 0; i < w; i += 3) {
    const k = i / w;
    const crest = Math.sin(k * 3.1 + seed) * 0.5 + 0.5;
    if (crest < 0.75) continue;
    const top = Math.round(y + h * (1 - crest) * 0.9);
    const claw = 3 + Math.floor(Math.abs(Math.sin(i * 0.7 + seed)) * 8);
    rect(x + i, top - claw, 2, claw, foam);
  }
  for (let i = 0; i < w; i += 4) if ((i + seed * 30) % 40 < 18) rect(x + i, y + h - 2, 3, 2, foam);
}

// карточка
function card(x, y, w, h, bg, drawFn) {
  rect(x, y, w, h, bg);
  for (let j = 0; j < h; j++) {
    const d = Math.pow(j / h, 1.3);
    ctx.fillStyle = C.plum;
    for (let i = 0; i < w; i++) if ((i + j) % 8 < d * 6) ctx.fillRect(x + i, y + j, 1, 1);
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y + 3, w - 6, h - 6); ctx.clip();
  drawFn(x, y, w, h);
  ctx.restore();
  frame(x, y, w, h, C.white, 3);
}

const CARDS = [
  ['1 · ПОРТРЕТ', (x, y, w, h) => mascot(x + w / 2 - 96, y + 40, 12, { mouth: 'smile', extra: 'hello' })],
  ['2 · ВЕДУЩИЙ', (x, y, w, h) => {
    mascot(x + 30, y + 70, 8, { mouth: 'open' });
    rect(x + 150, y + 50, 120, 80, C.black);
    frame(x + 150, y + 50, 120, 80, C.lime, 3);
    txt('Я ПРОВЕРИЛ', x + 160, y + 62, 8, C.lime);
    txt('И ВОТ ЧТО', x + 160, y + 78, 8, C.white);
    txt('ВЫШЛО', x + 160, y + 94, 8, C.white);
  }],
  ['3 · РОЙ', (x, y, w, h) => {
    mascot(x + 95, y + 60, 10, { mouth: 'smile' });
    [[x + 30, y + 40], [x + 210, y + 36], [x + 24, y + 190], [x + 220, y + 196]].forEach(([mx, my], i) => {
      mascot(mx, my, 5, { eyes: i % 2 ? 'blink' : 'open', ant: i % 2 ? C.lime : C.red });
      ctx.strokeStyle = 'rgba(255,236,39,.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 143, y + 130); ctx.lineTo(mx + 40, my + 40); ctx.stroke();
    });
  }],
  ['4 · АВАТАР', (x, y, w, h) => {
    const cx = x + w / 2, cy = y + h / 2, r = 100;
    for (let j = -r; j <= r; j++) {
      const w2 = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
      if (w2) rect(cx - w2, cy + j, w2 * 2, 1, C.navy);
    }
    ctx.strokeStyle = C.yellow; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    mascot(cx - 60, cy - 66, 8, { mouth: 'smile', ant: C.yellow });
  }],
  ['5 · НА ГРЕБНЕ', (x, y, w, h) => {
    wave(x, y + 120, w, 130, C.plum, C.white, 0.6);
    mascot(x + w / 2 - 70, y + 40, 9, { mouth: 'smile', extra: 'hello', ant: C.yellow });
    rect(x + w / 2 - 50, y + 172, 100, 8, C.yellow);
  }],
  ['6 · УКИЁ-Э', (x, y, w, h) => {
    wave(x, y + 90, w, 160, C.navy, C.white, 1.2);
    const sx = x + w - 70, sy = y + 60, sr = 26;
    for (let j = -sr; j <= sr; j++) {
      const w2 = Math.round(Math.sqrt(Math.max(0, sr * sr - j * j)));
      if (w2) rect(sx - w2, sy + j, w2 * 2, 1, C.yellow);
    }
    mascot(x + 40, y + 150, 6, { eyes: 'wide', mouth: 'open' });
  }],
  ['7 · YOURBRAND', (x, y, w, h) => {
    const cx = x + w / 2, cy = y + h / 2 + 10, r = 92;
    for (let j = -r; j <= r; j++) {
      const w2 = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
      if (!w2) continue;
      for (let i = -w2; i <= w2; i++) {
        const d = Math.hypot(i, j) / r;
        if (d > 0.55) rect(cx + i, cy + j, 1, 1, d > 0.85 ? C.plum : C.navy);
        else if (d > 0.38) rect(cx + i, cy + j, 1, 1, C.yellow);
      }
    }
    ctx.strokeStyle = 'rgba(255,236,39,.3)'; ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 130, cy + Math.sin(a) * 130);
      ctx.lineTo(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98);
      ctx.stroke();
    }
    mascot(x + 14, y + 200, 5, { eyes: 'wide', mouth: 'open', ant: C.yellow });
  }],
  ['8 · АВАТАР-ВОЛНА', (x, y, w, h) => {
    const cx = x + w / 2, cy = y + h / 2, r = 100;
    for (let j = -r; j <= r; j++) {
      const w2 = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
      if (w2) rect(cx - w2, cy + j, w2 * 2, 1, C.navy);
    }
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    wave(cx - r, cy + 20, r * 2, 90, C.plum, C.white, 0.9);
    ctx.restore();
    ctx.strokeStyle = C.yellow; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    mascot(cx - 48, cy - 70, 6, { mouth: 'smile', ant: C.yellow });
  }],
  ['9 · ПАТТЕРН', (x, y, w, h) => {
    for (let row = 0; row < 3; row++) for (let c = 0; c < 2; c++) {
      wave(x + 10 + c * 145, y + 40 + row * 90, 140, 60, row % 2 ? C.plum : C.navy, C.white, c * .8 + row * .4);
    }
  }],
  ['10 · ЛОГОТИП', (x, y, w, h) => {
    wave(x, y + 170, w, 80, C.plum, C.white, 0.4);
    mascot(x + 16, y + 90, 6, { mouth: 'smile', ant: C.yellow });
    txt('YOURBRAND', x + 100, y + 100, 18, C.white);
    txt('НА ВОЛНЕ', x + 100, y + 130, 9, C.yellow);
  }],
  ['11 · СИНЯЯ ВОЛНА', (x, y, w, h) => {
    rect(x, y, w, h, C.navy);
    wave(x, y + 110, w, 140, C.plum, C.white, 1.6);
    mascot(x + w / 2 - 56, y + 46, 7, { mouth: 'smile' });
  }],
  ['12 · ЗЕЛЁНАЯ ВОЛНА', (x, y, w, h) => {
    rect(x, y, w, h, C.navy);
    wave(x, y + 110, w, 140, C.lime, C.white, 1.6);
    mascot(x + w / 2 - 56, y + 46, 7, { mouth: 'smile', body: C.white });
  }],
  ['13 · ЭМОЦИИ', (x, y, w, h) => {
    const E = [
      { eyes: 'open', mouth: 'smile' },
      { eyes: 'wide', mouth: 'open' },
      { eyes: 'blink', mouth: 'flat' },
      { eyes: 'x', mouth: 'sad', ant: C.red },
      { eyes: 'open', mouth: 'open' },
    ];
    E.forEach((o, i) => mascot(x + 14 + (i % 3) * 92, y + 30 + Math.floor(i / 3) * 120, 6, o));
  }],
  ['14 · СЁРФ', (x, y, w, h) => {
    wave(x, y + 130, w, 120, C.plum, C.white, 0.2);
    // доска под наклоном
    for (let i = 0; i < 40; i++) rect(x + 100 + i * 2, y + 190 - i * 0.6, 3, 6, C.yellow);
    mascot(x + 130, y + 60, 7, { mouth: 'smile', eyes: 'wide' });
  }],
  ['15 · РОЙ НА ВОЛНЕ', (x, y, w, h) => {
    wave(x, y + 180, w, 90, C.plum, C.white, 0.8);
    mascot(x + w / 2 - 50, y + 60, 8, { mouth: 'smile' });
    [[x + 20, y + 40], [x + 225, y + 50], [x + 30, y + 190]].forEach(([mx, my], i) => {
      mascot(mx, my, 5, { eyes: i ? 'blink' : 'open', ant: i ? C.lime : C.red });
    });
  }],
  ['16 · БЕЗ ФОНА', (x, y, w, h) => {
    // шахматка — прозрачность
    for (let j = 0; j < h; j += 10) for (let i = 0; i < w; i += 10) {
      rect(x + i, y + j, 10, 10, ((i / 10 + j / 10) % 2) ? '#1a1a1a' : '#232323');
    }
    mascot(x + w / 2 - 80, y + 50, 10, { mouth: 'smile', ant: C.yellow });
  }],
];

CARDS.forEach(([title, fn], i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = PAD + col * (CW + GAP);
  const y = PAD + row * (CH + LBL + GAP);
  card(x, y, CW, CH, C.navy, fn);
  txt(title, x, y + CH + 8, 11, C.yellow);
});

fs.writeFileSync(path.join(OUT, 'mascot-all.png'), canvas.toBuffer('image/png'));
console.log('каталог:', W + '×' + H, '— 16 вариантов');
