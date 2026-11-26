#!/usr/bin/env node
// Макеты вокруг волны: робот-сёрфер, японская волна, абстракция, аватар, паттерн.
//   node tools/mascot-wave.mjs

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

const canvas = createCanvas(1240, 1780);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, 1240, 1780);

function rect(x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function frame(x, y, w, h, col, th = 4) {
  rect(x, y, w, th, col); rect(x, y + h - th, w, th, col);
  rect(x, y, th, h, col); rect(x + w - th, y, th, h, col);
}
function txt(s, x, y, size, col, align = 'left') {
  ctx.font = `400 ${size}px ${PS}`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}

// ---------- маскот ----------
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

// ---------- японская волна ----------
// Укиё-э в пикселе: гребень с «когтями» пены, пенный след, мелкая рябь.
function wave(x, y, w, h, col, foam, seed = 0) {
  // тело волны
  for (let i = 0; i < w; i++) {
    const k = i / w;
    const crest = Math.sin(k * 3.1 + seed) * 0.5 + 0.5;
    const top = Math.round(y + h * (1 - crest) * 0.9);
    rect(x + i, top, 1, y + h - top, col);
  }
  // «когти» пены на гребне
  for (let i = 0; i < w; i += 3) {
    const k = i / w;
    const crest = Math.sin(k * 3.1 + seed) * 0.5 + 0.5;
    if (crest < 0.75) continue;
    const top = Math.round(y + h * (1 - crest) * 0.9);
    const claw = 4 + Math.floor(Math.abs(Math.sin(i * 0.7 + seed)) * 10);
    rect(x + i, top - claw, 2, claw, foam);
    if (i % 6 === 0) rect(x + i - 1, top - claw - 3, 2, 3, foam);
  }
  // пенный след внизу
  for (let i = 0; i < w; i += 4) {
    const k = (i + seed * 30) % 40;
    if (k < 18) rect(x + i, y + h - 3, 3, 3, foam);
  }
}

function box1(x, y, w, h, title, sub) {
  rect(x, y, w, h, C.navy);
  for (let j = 0; j < h; j++) {
    const d = Math.pow(j / h, 1.3);
    ctx.fillStyle = C.plum;
    for (let i = 0; i < w; i++) if ((i + j) % 8 < d * 8) ctx.fillRect(x + i, y + j, 1, 1);
  }
  frame(x, y, w, h, C.white, 4);
  txt(title, x + 16, y + 14, 14, C.yellow);
  txt(sub, x + 16, y + 34, 12, 'rgba(255,244,232,.55)');
}

// 1. РОБОТ НА ГРЕБНЕ
box1(30, 30, 560, 420, '1 · НА ГРЕБНЕ', 'маскот на волне: «быть на волне»');
wave(30, 210, 560, 200, C.plum, C.white, 0.6);
mascot(230, 150, 12, { eyes: 'open', mouth: 'smile', extra: 'hello', ant: C.yellow });
// доска
rect(210, 344, 120, 10, C.yellow);
rect(210, 354, 120, 4, C.plum);

// 2. ЯПОНСКАЯ ВОЛНА (укиё-э)
box1(650, 30, 560, 420, '2 · УКИЁ-Э', 'гравюра Хокусая в пикселе');
wave(650, 180, 560, 240, C.navy, C.white, 1.2);
// солнце
const sx = 1050, sy = 110, sr = 34;
for (let j = -sr; j <= sr; j++) {
  const w2 = Math.round(Math.sqrt(Math.max(0, sr * sr - j * j)));
  if (w2) rect(sx - w2, sy + j, w2 * 2, 1, C.yellow);
}
mascot(700, 250, 8, { eyes: 'wide', mouth: 'open' });

// 3. АБСТРАКЦИЯ
box1(30, 480, 560, 420, '3 · YOURBRAND', 'точка, горизонт событий, притяжение');
// диск с искажением
const gx2 = 310, gy2 = 660, gr = 120;
for (let j = -gr; j <= gr; j++) {
  const w2 = Math.round(Math.sqrt(Math.max(0, gr * gr - j * j)));
  if (!w2) continue;
  for (let i = -w2; i <= w2; i++) {
    const d = Math.hypot(i, j) / gr;
    if (d > 0.55) rect(gx2 + i, gy2 + j, 1, 1, d > 0.85 ? C.plum : C.navy);
    else if (d > 0.38) rect(gx2 + i, gy2 + j, 1, 1, C.yellow);
  }
}
// «притяжение»: линии к центру
ctx.strokeStyle = 'rgba(255,236,39,.35)'; ctx.lineWidth = 2;
for (let i = 0; i < 12; i++) {
  const a = i / 12 * Math.PI * 2;
  ctx.beginPath();
  ctx.moveTo(gx2 + Math.cos(a) * 170, gy2 + Math.sin(a) * 170);
  ctx.lineTo(gx2 + Math.cos(a) * 128, gy2 + Math.sin(a) * 128);
  ctx.stroke();
}
mascot(70, 560, 7, { eyes: 'wide', mouth: 'open', ant: C.yellow });

// 4. АВАТАР С ВОЛНОЙ
box1(650, 480, 560, 420, '4 · АВАТАР', 'волна + маскот, для профиля');
const cx = 930, cy = 660, r = 140;
for (let j = -r; j <= r; j++) {
  const w2 = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
  if (w2) rect(cx - w2, cy + j, w2 * 2, 1, C.navy);
}
ctx.save();
ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
wave(cx - r, cy + 20, r * 2, 120, C.plum, C.white, 0.9);
ctx.restore();
ctx.strokeStyle = C.yellow; ctx.lineWidth = 6;
ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
mascot(cx - 72, cy - 96, 9, { eyes: 'open', mouth: 'smile', ant: C.yellow });

// 5. ПАТТЕРН
box1(30, 930, 1180, 260, '5 · ПАТТЕРН ДЛЯ ФОНА', 'волна повторяется: подложка ленты и обложек');
for (let row = 0; row < 2; row++) {
  for (let col = 0; col < 4; col++) {
    wave(50 + col * 290, 990 + row * 90, 280, 70, row ? C.plum : C.navy, C.white, col * 0.8 + row);
  }
}

// 6. ЛОГОТИП С ВОЛНОЙ
box1(30, 1220, 1180, 320, '6 · ЛОГОТИП', 'название на волне');
wave(30, 1380, 1180, 160, C.plum, C.white, 0.4);
mascot(60, 1300, 9, { eyes: 'open', mouth: 'smile', ant: C.yellow });
ctx.font = `400 58px ${PS}`;
ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
ctx.fillText('YOURBRAND', 230, 1310);
ctx.font = `400 16px ${PS}`;
ctx.fillStyle = C.yellow;
ctx.fillText('ИИ НА ПРАКТИКЕ · НА ВОЛНЕ', 232, 1388);

// 7. подписи смыслов
txt('ТРИ СМЫСЛА НАЗВАНИЯ', 620, 1600, 14, C.yellow, 'center');
const MEAN = [
  ['AI + SWARM', 'рой агентов'],
  ['WAVE', 'японская волна, быть на волне'],
  ['IN', 'внутри: одинокий объект'],
];
MEAN.forEach(([k, v], i) => {
  const yy = 1640 + i * 40;
  txt(k, 300, yy, 13, C.lime, 'right');
  txt(v, 330, yy, 11, 'rgba(255,244,232,.6)');
});

fs.writeFileSync(path.join(OUT, 'mascot-wave.png'), canvas.toBuffer('image/png'));
console.log('макеты: out/covers/mascot-wave.png');
