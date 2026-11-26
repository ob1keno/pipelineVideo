#!/usr/bin/env node
// Обложка сообщества ВК: пиксельные волны, Фудзи, кот-робот и шар-бот.
//   node tools/cover-vk.mjs
//
// Даёт 1590×400 (стандарт обложки сообщества) и 1920×768 (десктоп).

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';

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
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

// ── маскоты (из design-kits/mascot-alt/lib.mjs) ──────────────────
const PAL0 = { K: '#000000', W: '#FFF1E8', L: '#C2C3C7', f: '#000000', Y: '#FFEC27', r: '#FF004D' };
const MASCOTS = {
  kot: {
    pal: { a: '#83769C', b: '#5F574F', c: '#C2C3C7', p: '#FF77A8', e: '#FFF1E8' }, legs: true, top: 2, tail: true,
    head: ['KK..........KK', 'KpK........KpK', 'KppKKKKKKKKppK', 'KaaccccccccaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[4, 5], [8, 5]], mouth: [5, 7, 4], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KaWWWWaK', 'KaWWWWaK', 'KbbbbbbK', '.KKKKKK.'],
  },
  shar: {
    pal: { a: '#29ADFF', b: '#1B6AA8', c: '#BDEBFF', r: '#FF77A8', e: '#FFF1E8' }, legs: false, hover: 3, top: 0,
    head: ['....KrrK....', '..KKccccKK..', '.KccaaaaaaK.', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', '.KaaaaaaaaK.', '..KKbbbbKK..', '....KKKK....'],
    eyes: [[3, 3], [7, 3]], mouth: [5, 5, 2], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KbbbbbbK', '.KKKKKK.'],
  },
};
const CROWN = ['K.K.K.K', 'KYKYKYK', 'KYYrYYK', 'KKKKKKK'];
const LEG = ['KaK', 'KaK', 'KaK', 'KKK'];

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

// ── контекст рисования ──────────────────────────────────────────
function makeCtx(w, h) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function makeP(ctx, ox = 0, oy = 0) {
  return (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round((ox + x) * U), Math.round((oy + y) * U), Math.round(w * U), Math.round(h * U));
  };
}

function makeTxt(ctx, ox = 0, oy = 0) {
  return (s, x, y, size, col, align = 'left', outline = 0) => {
    ctx.font = `${size * U}px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = align;
    const px = Math.round((ox + x) * U), py = Math.round((oy + y) * U);
    if (outline > 0) {
      ctx.fillStyle = C.black;
      for (const [dx, dy] of [[-outline, 0], [outline, 0], [0, -outline], [0, outline], [-outline, -outline], [outline, outline], [-outline, outline], [outline, -outline]]) {
        ctx.fillText(s, px + dx * U, py + dy * U);
      }
    }
    ctx.fillStyle = col;
    ctx.fillText(s, px, py);
  };
}

function drawMascot(ctx, P, key, ox, oy, s, pose = {}) {
  const M = MASCOTS[key];
  const pal = { ...PAL0, ...M.pal };
  const jump = pose.jump || 0;
  const pix = (gx, gy, col) => P(ox + gx * s, oy + (gy - jump) * s, s, s, col);
  const map = (rows, gx, gy) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') pix(gx + i, gy + j, pal[ch] || '#FF00FF'); }));

  const hover = M.hover || 0, Lh = M.legs ? 4 : 0;
  const bodyH = M.body.length, bodyW = M.body[0].length;
  const headH = M.head.length, headW = M.head[0].length;
  const bodyBottom = -(hover + Lh), bodyTop = bodyBottom - bodyH, headTop = bodyTop - 1 - headH;
  const bL = -Math.floor(bodyW / 2), hL = -Math.floor(headW / 2);

  P(ox - 12 * s * .5, oy - .3 * s, 12 * s * .5, .45 * s, 'rgba(0,0,0,.35)');

  if (M.legs) {
    map(LEG, bL + 1, bodyBottom);
    map(LEG, bL + bodyW - 4, bodyBottom);
  } else {
    pix(-1, bodyBottom, C.red); pix(0, bodyBottom, C.red);
    pix(0, bodyBottom + 1, C.yellow); pix(-1, bodyBottom + 2, C.white);
  }

  map(M.body, bL, bodyTop);
  pix(-1, bodyTop - 1, C.black); pix(0, bodyTop - 1, C.black);
  map(M.head, hL, headTop);

  const ec = pal.e, ey = pose.eyes || 'open';
  M.eyes.forEach(([ex, eyy], k) => {
    const X = hL + ex, Y = headTop + eyy;
    if (ey === 'open') { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'happy') { pix(X, Y + 1, ec); pix(X + 1, Y, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'blink') { pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'wink') { if (k === 0) { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); } else { pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); } }
  });

  const [mx, my, mw] = M.mouth, mX = hL + mx, mY = headTop + my, mo = pose.mouth || 'flat';
  if (mo === 'flat') for (let i = 0; i < mw; i++) pix(mX + i, mY, ec);
  if (mo === 'smile') { for (let i = 0; i < mw; i++) pix(mX + i, mY, ec); pix(mX, mY - 1, ec); pix(mX + mw - 1, mY - 1, ec); }
  if (mo === 'open') { for (let i = 0; i < mw; i++) { pix(mX + i, mY, ec); if (M.mouthRows > 1) pix(mX + i, mY + 1, ec); } }

  if (pose.crown) map(CROWN, -3, headTop + M.top - 3);

  if (M.tail) {
    const set = bres(bL + bodyW, bodyBottom - 2, bL + bodyW + 3, bodyBottom - 6);
    set.forEach(([x, y]) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pix(x + dx, y + dy, C.black); });
    set.forEach(([x, y]) => pix(x, y, pal.a));
  }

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
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const kk = (x + i) + ',' + (y + j); if (!set.has(kk)) outline.add(kk); }
    });
    outline.forEach(k => { const [x, y] = k.split(',').map(Number); pix(x, y, C.black); });
    set.forEach((v, k) => { const [x, y] = k.split(',').map(Number); pix(x, y, v === 'b' ? pal.b : pal.c); });
  };
  arm(bL - 1, bodyTop + 2, pose.armL || [-1, 4]);
  arm(bL + bodyW, bodyTop + 2, pose.armR || [1, 4]);
}

// ── Фудзи ───────────────────────────────────────────────────────
function fuji(P, cx, baseY, halfW, height) {
  for (let dy = 0; dy < height; dy++) {
    const t = dy / height;
    const w = Math.round(halfW * Math.pow(t, 0.75));
    const y = baseY - height + dy;
    // тело темнее неба, иначе сливается
    P(cx - w, y, w * 2, 1, '#2A1A33');
    // снежная шапка
    if (t < 0.3) P(cx - w, y, w * 2, 1, C.white);
    else if (t < 0.36) {
      const sw = Math.round(w * (0.36 - t) / 0.06);
      P(cx - w, y, w - sw, 1, C.white);
      P(cx + w - (w - sw), y, w - sw, 1, C.white);
    }
    // контур
    P(cx - w, y, 1, 1, C.light);
    P(cx + w - 1, y, 1, 1, C.light);
  }
}

// ── волна из спрайта ────────────────────────────────────────────
async function drawWaves(ctx, P, LW, waterY, opts = {}) {
  const frames = [];
  for (let i = 1; i <= 8; i++) {
    frames.push(await loadImage(`assets/waves/row3/frame${i}.png`));
  }
  const w = opts.w ?? 130;
  const n = Math.ceil(LW / w) + 2;
  for (let i = 0; i < n; i++) {
    const f = frames[i % frames.length];
    const h = Math.round(w * f.height / f.width);
    const x = -w + i * (w + 2);
    ctx.drawImage(f, Math.round(x * U), Math.round((waterY - h) * U), Math.round((w + 3) * U), Math.round(h * U));
  }
}

// ── небо ────────────────────────────────────────────────────────
function sky(P, LW, LH, horizon) {
  P(0, 0, LW, LH, C.navy);
  for (let y = horizon; y < LH; y += 2) {
    const tt = (y - horizon) / (LH - horizon);
    for (let x = 0; x < LW; x += 2) {
      if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) P(x, y, 2, 2, C.plum);
    }
  }
  let seed = 5; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) {
    P(Math.floor(rn() * LW), Math.floor(rn() * horizon * .8), 1, 1, i % 3 === 0 ? C.white : C.lav);
  }
}

// ══════════════════════════════════════════════════════════════
//  Вариант 1: 1590×400 — обложка сообщества ВК
// ══════════════════════════════════════════════════════════════
{
  const W = 1590, H = 400;
  const LW = Math.ceil(W / U), LH = Math.ceil(H / U);   // 398 × 100
  const { canvas, ctx } = makeCtx(W, H);
  const P = makeP(ctx);
  const T = makeTxt(ctx);
  const horizon = 74;

  sky(P, LW, LH, horizon);

  // Фудзи слева
  fuji(P, 62, 92, 48, 62);

  // луна
  for (let j = -9; j <= 9; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, 81 - j * j)));
    if (w) P(372 - w, 16 + j, w * 2, 1, C.yellow);
  }
  for (let j = -6; j <= 6; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, 36 - j * j)));
    if (w) P(372 - w, 16 + j, w * 2, 1, C.white);
  }

  // волны внизу
  await drawWaves(ctx, P, LW, 98, { w: 96 });

  // коты и шар на волнах
  drawMascot(ctx, P, 'kot', 148, 98, 2, { eyes: 'happy', mouth: 'smile', armR: [5, -4], crown: true });
  drawMascot(ctx, P, 'shar', 186, 94, 2, { eyes: 'wink', mouth: 'smile', armL: [-5, -3], armR: [5, -3] });

  // текст справа
  // блок на 20% меньше: 110×67 вместо 138×84
  P(232, 14, 112, 68, 'rgba(10,8,20,0.70)');
  T('YOURBRAND', 237, 19, 5.1, C.white, 'left', 1);
  T('СОЛО', 237, 33, 9.6, C.yellow, 'left', 1);
  T('ИИ НА ПРАКТИКЕ', 238, 58, 2.7, C.light, 'left', 1);
  T('ПИКСЕЛЬ · БЕЗ ДИЗАЙНЕРА', 238, 66, 2.4, C.light, 'left', 1);
  T('@YOUR_BRAND', 238, 74, 2.9, C.green, 'left', 1);

  fs.writeFileSync(`${OUT}/vk-cover-1590x400.png`, canvas.toBuffer('image/png'));
  // копия ровно под телефонную зону
  const safe = createCanvas(1196, 400);
  const sctx = safe.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  sctx.drawImage(canvas, 197, 0, 1196, 400, 0, 0, 1196, 400);
  fs.writeFileSync(`${OUT}/vk-cover-1196x400-safe.png`, safe.toBuffer('image/png'));
  console.log('ВК 1590×400 + безопасная 1196×400 готовы');
}

// ══════════════════════════════════════════════════════════════
//  Вариант 2: 1920×768 — десктопная обложка
// ══════════════════════════════════════════════════════════════
{
  const W = 1920, H = 768;
  const LL = 4;                                  // логический пиксель 4
  const LW = Math.ceil(W / LL), LH = Math.ceil(H / LL);   // 480 × 192
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const P = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x * LL), Math.round(y * LL), Math.round(w * LL), Math.round(h * LL)); };
  const T = (s, x, y, size, col, align = 'left', outline = 0) => {
    ctx.font = `${size * LL}px ${FONT}`;
    ctx.textBaseline = 'top'; ctx.textAlign = align;
    const px = Math.round(x * LL), py = Math.round(y * LL);
    if (outline > 0) {
      ctx.fillStyle = C.black;
      for (const [dx, dy] of [[-outline, 0], [outline, 0], [0, -outline], [0, outline], [-outline, -outline], [outline, outline], [-outline, outline], [outline, -outline]]) ctx.fillText(s, px + dx * LL, py + dy * LL);
    }
    ctx.fillStyle = col; ctx.fillText(s, px, py);
  };

  const horizon = 140;
  sky(P, LW, LH, horizon);
  fuji(P, 96, 176, 78, 104);

  // волны
  const frames = [];
  for (let i = 1; i <= 8; i++) frames.push(await loadImage(`assets/waves/row3/frame${i}.png`));
  const w = 130;
  for (let i = -1; i < Math.ceil(LW / w) + 2; i++) {
    const f = frames[(i + 8) % 8];
    const h = Math.round(w * f.height / f.width);
    ctx.drawImage(f, Math.round((-w + i * (w + 2)) * LL), Math.round((186 - h) * LL), Math.round((w + 3) * LL), Math.round(h * LL));
  }

  drawMascot(ctx, (x, y, ww, hh, col) => P(x, y, ww, hh, col), 'kot', 186, 186, 3, { eyes: 'happy', mouth: 'smile', armR: [5, -4], crown: true });
  drawMascot(ctx, (x, y, ww, hh, col) => P(x, y, ww, hh, col), 'shar', 268, 178, 3, { eyes: 'wink', mouth: 'smile', armL: [-5, -3], armR: [5, -3] });

  // текст
  P(330, 20, 130, 112, 'rgba(10,8,20,0.55)');
  T('YOURBRAND', 336, 26, 8, C.white, 'left', 2);
  T('СОЛО', 336, 50, 15, C.yellow, 'left', 2);
  T('ИИ НА ПРАКТИКЕ', 338, 94, 4, C.light, 'left', 1);
  T('ПИКСЕЛЬ · БЕЗ ДИЗАЙНЕРА', 338, 106, 3.4, C.light, 'left', 1);
  T('@YOUR_BRAND', 338, 120, 4.4, C.green, 'left', 1);

  fs.writeFileSync(`${OUT}/vk-cover-1920x768.png`, canvas.toBuffer('image/png'));
  console.log('ВК 1920×768 готов');
}
