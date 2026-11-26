#!/usr/bin/env node
// Десять приёмов пиксельного текста на одном листе.
// Только шрифты с кириллицей: Press Start 2P, Pixelify Sans, DotGothic16.
//   node tools/pixel-styles.mjs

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

const logW = 270, logH = 480, SC = 4;      // логический кадр как в ролике
const CARDW = 270, CARDH = 330;
const COLS = 4, GAP = 12, PAD = 14;
const W = PAD * 2 + COLS * CARDW + (COLS - 1) * GAP;
const ROWS = 3;
const H = PAD * 2 + ROWS * (CARDH + 34) + (ROWS - 1) * GAP + 30;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, W, H);

const PS = '"Press Start 2P",monospace';
const PF = '"Pixelify Sans",sans-serif';
const DG = '"DotGothic16",monospace';

const C = {
  black: '#000000', navy: '#1D2B53', plum: '#7E2553',
  white: '#FFF1E8', lime: '#00E436', red: '#FF004D', yellow: '#FFEC27',
};

function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function ditherBg(c, x, y, w, h, c1, c2) {
  const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  c.fillStyle = c1; c.fillRect(x, y, w, h);
  c.fillStyle = c2;
  for (let j = 0; j < h; j++) {
    const d = Math.pow(j / h, 1.3);
    for (let i = 0; i < w; i++) if (B[j % 4][i % 4] / 16 < d) c.fillRect(x + i, y + j, 1, 1);
  }
}
function scanlines(c, x, y, w, h) {
  c.save(); c.globalAlpha = .22; c.fillStyle = '#000';
  for (let j = 0; j < h; j += 3) c.fillRect(x, y + j, w, 1);
  c.restore();
}
function txt(c, s, x, y, size, col, o = {}) {
  c.save();
  c.font = `${o.weight || 400} ${size}px ${o.font || PS}`;
  c.textAlign = o.align || 'center';
  c.textBaseline = 'middle';
  if (o.stroke) { c.lineJoin = 'round'; c.lineWidth = o.strokeW || size * .22; c.strokeStyle = o.stroke; c.strokeText(s, x, y); }
  if (o.shadow) { c.fillStyle = o.shadow; c.fillText(s, x + (o.sx ?? 2), y + (o.sy ?? 2)); }
  c.fillStyle = col; c.fillText(s, x, y);
  c.restore();
}

const VARIANTS = [
  { title: '1 · КЛАССИКА', sub: 'Press Start 2P на синем',
    draw(x, y, w, h) {
      ditherBg(ctx, x, y, w, h, C.navy, C.plum);
      txt(ctx, 'ТЫ —', x + w / 2, y + 110, 26, C.white);
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 150, 26, C.red);
      txt(ctx, 'МИРОВОГО УРОВНЯ', x + w / 2, y + 195, 11, C.yellow);
    } },
  { title: '2 · АРКАДА', sub: 'красное на чёрном, 2 строки',
    draw(x, y, w, h) {
      ctx.fillStyle = C.black; ctx.fillRect(x, y, w, h);
      txt(ctx, 'ТЫ —', x + w / 2, y + 120, 30, C.yellow);
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 165, 30, C.red);
      txt(ctx, 'ВСТАВЬ МОНЕТУ', x + w / 2, y + 220, 9, C.white);
    } },
  { title: '3 · ОБВОДКА', sub: 'толстая обводка, жирный',
    draw(x, y, w, h) {
      ditherBg(ctx, x, y, w, h, C.plum, C.black);
      txt(ctx, 'ТЫ —', x + w / 2, y + 130, 32, C.yellow, { stroke: C.black, strokeW: 8 });
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 180, 32, C.lime, { stroke: C.black, strokeW: 8 });
    } },
  { title: '4 · ТЕНЬ', sub: 'смещённая тень, SNES',
    draw(x, y, w, h) {
      ctx.fillStyle = C.navy; ctx.fillRect(x, y, w, h);
      txt(ctx, 'ТЫ —', x + w / 2, y + 130, 28, C.white, { shadow: C.black, sx: 3, sy: 3 });
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 176, 28, C.yellow, { shadow: C.red, sx: 3, sy: 3 });
    } },
  { title: '5 · МЯГКИЙ', sub: 'Pixelify Sans, прописные',
    draw(x, y, w, h) {
      ditherBg(ctx, x, y, w, h, C.navy, C.black);
      txt(ctx, 'Ты — эксперт', x + w / 2, y + 130, 34, C.white, { font: PF, weight: 700 });
      txt(ctx, 'мирового уровня', x + w / 2, y + 176, 28, C.lime, { font: PF, weight: 600 });
    } },
  { title: '6 · ПЛАШКА', sub: 'текст как кнопка',
    draw(x, y, w, h) {
      ctx.fillStyle = C.navy; ctx.fillRect(x, y, w, h);
      const t = 'ЭКСПЕРТ';
      ctx.font = `400 26px ${PS}`;
      const tw = ctx.measureText(t).width + 44;
      ctx.fillStyle = C.yellow;
      ctx.fillRect(x + w / 2 - tw / 2, y + 112, tw, 44);
      ctx.strokeStyle = C.black; ctx.lineWidth = 4;
      ctx.strokeRect(x + w / 2 - tw / 2, y + 112, tw, 44);
      txt(ctx, t, x + w / 2, y + 136, 26, C.black);
      txt(ctx, 'НАЖМИ, ЧТОБЫ ПРОВЕРИТЬ', x + w / 2, y + 200, 8, C.white);
    } },
  { title: '7 · ТОЧЕЧНЫЙ', sub: 'DotGothic16, японский CRT',
    draw(x, y, w, h) {
      ctx.fillStyle = '#101a12'; ctx.fillRect(x, y, w, h);
      txt(ctx, 'ТЫ — ЭКСПЕРТ', x + w / 2, y + 130, 22, C.lime, { font: DG });
      txt(ctx, 'МИРОВОГО УРОВНЯ', x + w / 2, y + 172, 17, C.white, { font: DG });
      scanlines(ctx, x, y, w, h);
    } },
  { title: '8 · ИНВЕРСИЯ', sub: 'белое поле, тёмный текст',
    draw(x, y, w, h) {
      ctx.fillStyle = C.white; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = C.navy; ctx.lineWidth = 4; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
      txt(ctx, 'ТЫ —', x + w / 2, y + 130, 30, C.navy);
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 176, 30, C.red);
    } },
  { title: '9 · СКАНЛАЙНЫ', sub: 'CRT-полосы поверх',
    draw(x, y, w, h) {
      ditherBg(ctx, x, y, w, h, C.plum, C.navy);
      txt(ctx, 'ТЫ —', x + w / 2, y + 128, 28, C.yellow);
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 174, 28, C.white);
      scanlines(ctx, x, y, w, h);
    } },
  { title: '10 · СЕТКА', sub: 'пиксельная сетка + рамка',
    draw(x, y, w, h) {
      ditherBg(ctx, x, y, w, h, C.navy, C.plum);
      ctx.save(); ctx.globalAlpha = .25; ctx.fillStyle = C.white;
      for (let gy = 0; gy < h; gy += 8) for (let gx = 0; gx < w; gx += 8) ctx.fillRect(x + gx, y + gy, 1, 1);
      ctx.restore();
      ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
      txt(ctx, 'ТЫ —', x + w / 2, y + 132, 24, C.white);
      txt(ctx, 'ЭКСПЕРТ', x + w / 2, y + 172, 24, C.red);
    } },
];

VARIANTS.forEach((v, i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = PAD + col * (CARDW + GAP);
  const y = PAD + row * (CARDH + 34 + GAP);

  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, CARDW, CARDH); ctx.clip();
  v.draw(x, y, CARDW, CARDH);
  ctx.restore();

  ctx.font = '700 15px "Tektur",Arial,sans-serif';
  ctx.fillStyle = C.yellow;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(v.title, x, y + CARDH + 6);
  ctx.font = '400 13px "Tektur",Arial,sans-serif';
  ctx.fillStyle = 'rgba(255,244,220,.5)';
  ctx.fillText(v.sub, x, y + CARDH + 22);
});

ctx.font = '800 20px "Tektur",Arial,sans-serif';
ctx.fillStyle = 'rgba(255,244,220,.6)';
ctx.textAlign = 'center'; ctx.textBaseline = 'top';
ctx.fillText('10 приёмов пиксельного текста · только шрифты с кириллицей', W / 2, H - 26);

fs.writeFileSync(path.join(OUT, 'pixel-text-styles.png'), canvas.toBuffer('image/png'));
console.log('лист:', W + '×' + H);
