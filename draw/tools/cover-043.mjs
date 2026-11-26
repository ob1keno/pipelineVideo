#!/usr/bin/env node
// Кликбейтная обложка для 043: 1080×1920 (рилс) и 1080×1350 (пост).
//   node tools/cover-043.mjs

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
  black: '#000000', navy: '#1D2B53', plum: '#7E2553', grey: '#5F574F',
  light: '#C2C3C7', white: '#FFF1E8', red: '#FF004D', green: '#00E436',
  blue: '#29ADFF', lav: '#83769C', pink: '#FF77A8', yellow: '#FFEC27',
};
const FONT = '"Press Start 2P",monospace';
const U = 4;
const LW = 270, LH = 480;
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

// ---------- утилиты ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function makeCtx(w, h) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function rect(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.round(w * U), Math.round(h * U));
}

function txt(ctx, s, x, y, size, col, align = 'left') {
  ctx.font = `${size * U}px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = col;
  ctx.fillText(s, Math.round(x * U), Math.round(y * U));
}

// текст с чёрной обводкой — для кликбейта
function txtOutline(ctx, s, x, y, size, col, align = 'left', ow = 2) {
  ctx.font = `${size * U}px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = C.black;
  for (const [dx, dy] of [[-ow, 0], [ow, 0], [0, -ow], [0, ow], [-ow, -ow], [ow, ow], [-ow, ow], [ow, -ow]]) {
    ctx.fillText(s, Math.round(x * U + dx * U), Math.round(y * U + dy * U));
  }
  ctx.fillStyle = col;
  ctx.fillText(s, Math.round(x * U), Math.round(y * U));
}

function box(ctx, x, y, w, h, fill, border = C.white) {
  rect(ctx, x + 2, y, w - 4, h, border);
  rect(ctx, x, y + 2, w, h - 4, border);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, fill);
  rect(ctx, x + 1, y + 1, 1, 1, border);
  rect(ctx, x + w - 2, y + 1, 1, 1, border);
  rect(ctx, x + 1, y + h - 2, 1, 1, border);
  rect(ctx, x + w - 2, y + h - 2, 1, 1, border);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, fill);
}

// ---------- маскот «Бокс» ----------
const M = {
  pal: { a: '#C2C3C7', b: '#83769C', c: '#FFF1E8', r: '#FF004D', e: '#00E436' },
  head: ['......rr......', '......KK......', '.KKKKKKKKKKKK.', 'KccccccccccccK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
  eyes: [[3, 5], [9, 5]], mouth: [5, 7, 4], mouthRows: 2,
  body: ['.KKKKKKKK.', 'KaaaaaaaaK', 'KaffffffaK', 'KaffeeffaK', 'KaffffffaK', 'KbbbbbbbbK', '.KKKKKKKK.'],
};
const PAL0 = { K: '#000000', W: '#FFF1E8', L: '#C2C3C7', f: '#000000', Y: '#FFEC27', r: '#FF004D' };

function bres(x0, y0, x1, y1) {
  const pts = []; let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy;
  for (let i = 0; i < 200; i++) {
    pts.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return pts;
}

function drawMascot(ctx, ox, oy, s, pose = {}) {
  const pal = { ...PAL0, ...M.pal };
  const jump = pose.jump || 0;
  const pix = (gx, gy, col) => rect(ctx, ox + gx * s, oy + (gy - jump) * s, s, s, col);
  const map = (rows, gx, gy) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') pix(gx + i, gy + j, pal[ch] || '#FF00FF'); }));

  const Lh = 4, bodyH = M.body.length, bodyW = M.body[0].length;
  const headH = M.head.length, headW = M.head[0].length;
  const bodyBottom = -Lh, bodyTop = bodyBottom - bodyH, headTop = bodyTop - 1 - headH;
  const bL = -Math.floor(bodyW / 2), hL = -Math.floor(headW / 2);

  // тень
  rect(ctx, ox - 16 * s * .5, oy - .3 * s, 16 * s * .5, .45 * s, 'rgba(0,0,0,.35)');

  // ноги
  map(['KaK', 'KaK', 'KaK', 'KKK'], bL + 1, bodyBottom);
  map(['KaK', 'KaK', 'KaK', 'KKK'], bL + bodyW - 4, bodyBottom);

  map(M.body, bL, bodyTop);
  pix(-1, bodyTop - 1, C.black); pix(0, bodyTop - 1, C.black);
  map(M.head, hL, headTop);

  const ec = pal.e, ey = pose.eyes || 'open';
  M.eyes.forEach(([ex, eyy], k) => {
    const X = hL + ex, Y = headTop + eyy;
    if (ey === 'open') { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'wide') {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) pix(X + i, Y + j, ec);
      pix(X, Y, C.white);
    } else if (ey === 'happy') { pix(X, Y + 1, ec); pix(X + 1, Y, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'x') { pix(X, Y, C.red); pix(X + 1, Y + 1, C.red); pix(X + 1, Y, C.red); pix(X, Y + 1, C.red); }
  });

  const [mx, my, mw] = M.mouth, mX = hL + mx, mY = headTop + my, mo = pose.mouth || 'flat';
  if (mo === 'flat') for (let i = 0; i < mw; i++) pix(mX + i, mY, ec);
  if (mo === 'smile') { for (let i = 0; i < mw; i++) pix(mX + i, mY, ec); pix(mX, mY - 1, ec); pix(mX + mw - 1, mY - 1, ec); }
  if (mo === 'open') { for (let i = 1; i < mw - 1; i++) { pix(mX + i, mY, ec); pix(mX + i, mY + 1, ec); } }

  if (pose.crown) map(['K.K.K.K', 'KYKYKYK', 'KYYrYYK', 'KKKKKKK'], -3, headTop - 3);

  // руки
  const arm = (sx, sy, off) => {
    const MAXLEN = 8;
    let dxr = off[0], dyr = off[1];
    const len = Math.hypot(dxr, dyr) || 1;
    if (len > MAXLEN) { dxr = Math.round(dxr / len * MAXLEN); dyr = Math.round(dyr / len * MAXLEN); }
    const ex = sx + dxr, ey2 = sy + dyr;
    const set = new Map();
    bres(sx, sy, ex, ey2).forEach(([x, y]) => set.set(x + ',' + y, 'b'));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) set.set((ex + i) + ',' + (ey2 + j), 'c');
    const outline = new Set();
    set.forEach((_, k) => {
      const [x, y] = k.split(',').map(Number);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const kk = (x + i) + ',' + (y + j); if (!set.has(kk)) outline.add(kk);
      }
    });
    outline.forEach(k => { const [x, y] = k.split(',').map(Number); pix(x, y, C.black); });
    set.forEach((v, k) => { const [x, y] = k.split(',').map(Number); pix(x, y, v === 'b' ? pal.b : pal.c); });
  };
  arm(bL - 1, bodyTop + 2, pose.armL || [-1, 4]);
  arm(bL + bodyW, bodyTop + 2, pose.armR || [1, 4]);
}

// ---------- фон ----------
function background(ctx, opts = {}) {
  const horizon = opts.horizon ?? 300;
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let y = horizon; y < LH; y += 2) {
    const tt = (y - horizon) / (LH - horizon);
    for (let x = 0; x < LW; x += 2) if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) rect(ctx, x, y, 2, 2, C.plum);
  }
  // лучи из-за заголовка — кликбейтный акцент
  if (opts.rays) {
    const cx = 135, cy = 120;
    ctx.save();
    ctx.globalAlpha = 0.10;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) {
      for (let r = 20; r < 300; r += 2) {
        rect(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.4, 3, 3, C.yellow);
      }
    }
    ctx.restore();
  }
  // звёзды
  let seed = 11; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rn() * LW), y = 20 + Math.floor(rn() * (horizon - 40));
    rect(ctx, x, y, 1, 1, i % 4 === 0 ? C.white : C.lav);
  }
  // земля
  rect(ctx, 0, LH - 32, LW, 32, C.grey);
  rect(ctx, 0, LH - 32, LW, 2, C.light);
  for (let r = 0; r < 3; r++) {
    const yy = LH - 24 + r * 8;
    rect(ctx, 0, yy, LW, 1, C.navy);
    for (let x = (r % 2) * 12; x < LW; x += 24) rect(ctx, x, yy, 1, 8, C.navy);
  }
}

// ---------- обложка ----------
function cover(ctx, opts) {
  background(ctx, { rays: true, horizon: opts.horizon });

  // ── верхняя строка ──
  txt(ctx, 'ИИ НА ПРАКТИКЕ', 8, 10, 8, C.white);
  txt(ctx, 'МИФ 1-1', 8, 22, 8, C.lav);

  // ── большой заголовок ──
  opts.lines.forEach(L => txtOutline(ctx, L[0], 135, L[1], L[2], L[3], 'center', 2));

  // ── плашка ──
  if (opts.plate) {
    const pw = 96, ph = 30;
    box(ctx, 135 - pw / 2, opts.plateY, pw, ph, C.red, C.white);
    txt(ctx, opts.plate, 135, opts.plateY + 8, 9, C.white, 'center');
  }

  // ── маскот ──
  drawMascot(ctx, 60, LH - 36, 5, { eyes: 'wide', mouth: 'open', armL: [-4, -4], armR: [4, -4], crown: opts.crown });

  // ── подпись внизу ──
  txtOutline(ctx, opts.bottom, 170, LH - 52, 7, C.green, 'center', 2);
}

// ── вариант 1: 9:16 для рилса ──
{
  const { canvas, ctx } = makeCtx(LW * U, LH * U);
  cover(ctx, {
    horizon: 320,
    lines: [
      ['ОН СКАЖЕТ', 46, 8, C.white],
      ['«ДА!»', 66, 22, C.yellow],
      ['НА ЛЮБУЮ', 106, 13, C.red],
      ['ГЛУПОСТЬ', 128, 15, C.white],
    ],
    plate: 'МИФ', plateY: 156, crown: true,
    bottom: 'ПРОВЕРЬ САМ',
  });
  fs.writeFileSync(`${OUT}/043-cover-reels.png`, canvas.toBuffer('image/png'));
}

// ── вариант 2: 4:5 для поста ──
{
  const W = LW * U, H = Math.round(W * 5 / 4);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.scale(1, H / (LH * U));
  cover(ctx, {
    horizon: 360,
    lines: [
      ['ИИ СОГЛАСИТСЯ', 40, 8, C.white],
      ['С ЛЮБЫМ', 58, 15, C.yellow],
      ['БРЕДОМ', 80, 15, C.red],
    ],
    plate: 'ПРОВЕРЬ', plateY: 106, crown: true,
    bottom: 'ЛОВУШКА МОДЕЛИ',
  });
  ctx.restore();
  fs.writeFileSync(`${OUT}/043-cover-post.png`, canvas.toBuffer('image/png'));
}

console.log('обложки: 043-cover-reels.png, 043-cover-post.png');
