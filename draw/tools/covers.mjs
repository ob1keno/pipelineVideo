#!/usr/bin/env node
// Пять вариантов кликбейтной обложки для ролика 025 (голосовая заметка → текст).
// Рисует PNG 1080×1920 в out/covers/.
//   node tools/covers.mjs

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const W = 1080, H = 1920;
const OUT = 'out/covers';
fs.mkdirSync(OUT, { recursive: true });

for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const FONT = '"Tektur","Arial Black","DejaVu Sans",Arial,sans-serif';
const MONO = '"Science Gothic",Consolas,"DejaVu Sans Mono",monospace';
const CREAM = '#fff4dc', GOLD = '#f3b94d', GOLD_L = '#ffe3a1', GOLD_D = '#a8691a';
const EMBER = '#ff7a3d', ROSE = '#ff8fa3', AQUA = '#6fd3c8', DARK = '#150e07';

const rgb = (hex, a = 1) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function goldGrad(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, GOLD_L); g.addColorStop(.5, GOLD); g.addColorStop(1, GOLD_D);
  return g;
}
function bg(ctx, seed) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#150e07'); g.addColorStop(.55, '#1f140a'); g.addColorStop(1, '#080503');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gx = W / 2 + Math.sin(seed) * 220, gy = H * .38 + Math.cos(seed * 2) * 180;
  const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 950);
  rg.addColorStop(0, 'rgba(243,185,77,.22)'); rg.addColorStop(1, 'rgba(243,185,77,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(255,214,130,${.15 + .4 * rnd(i)})`;
    ctx.beginPath(); ctx.arc(rnd(i * 3) * W, rnd(i * 7) * H, .8 + 2 * rnd(i + 2), 0, Math.PI * 2); ctx.fill();
  }
}
function T(ctx, str, x, y, o = {}) {
  let { size = 80, weight = '900', color = CREAM, align = 'center', stroke = true, glow = 0, glowColor = GOLD, fitW = 0, font = FONT } = o;
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  if (fitW) { const w = ctx.measureText(str).width; if (w > fitW) { size *= fitW / w; ctx.font = `${weight} ${size}px ${font}`; } }
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (glow) { ctx.shadowColor = glowColor; ctx.shadowBlur = glow; }
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = size * .1; ctx.strokeStyle = 'rgba(8,5,3,.9)'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function label(ctx, txt, x, y, color = GOLD) {
  ctx.save();
  const w = 420, h = 74;
  rrect(ctx, x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(243,185,77,.12)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = rgb(color, .8); ctx.stroke();
  T(ctx, txt, x, y + 2, { size: 36, weight: '800', color, stroke: false });
  ctx.restore();
}
function mic(ctx, x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = 'round';
  rrect(ctx, -14, -34, 28, 52, 14); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -2, 28, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, 42); ctx.moveTo(-14, 42); ctx.lineTo(14, 42); ctx.stroke();
  ctx.restore();
}
function wave(ctx, cx, cy, w, hMax, amp) {
  const n = 35, gap = w / n;
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, GOLD_D); g.addColorStop(.5, GOLD_L); g.addColorStop(1, GOLD_D);
  ctx.fillStyle = g;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), env = .4 + .6 * Math.sin(k * Math.PI);
    const v = .25 + .75 * Math.abs(Math.sin(i * 1.7 + 2));
    const h = Math.max(8, hMax * amp * env * v);
    rrect(ctx, cx - w / 2 + i * gap + gap * .15, cy - h / 2, gap * .7, h, gap * .35);
    ctx.fill();
  }
}
function doc(ctx, x, y, w, h, alpha = 1, accent = GOLD) {
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.shadowColor = 'rgba(243,185,77,.5)'; ctx.shadowBlur = 40;
  rrect(ctx, x, y, w, h, 30); ctx.fillStyle = '#1c130a'; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 4; ctx.strokeStyle = accent; ctx.stroke();
  T(ctx, 'ЧЕРНОВИК ПОСТА', x + 34, y + 42, { size: 26, weight: '700', color: '#8f7b57', align: 'left', stroke: false });
  T(ctx, 'Новая видеокарта:', x + 34, y + 110, { size: 46, weight: '800', color: GOLD_L, align: 'left', fitW: w - 68 });
  T(ctx, 'что изменилось?', x + 34, y + 168, { size: 46, weight: '800', color: GOLD_L, align: 'left', fitW: w - 68 });
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = rgb([GOLD, AQUA, ROSE][i], .9);
    ctx.beginPath(); ctx.arc(x + 44, y + 240 + i * 62, 9, 0, Math.PI * 2); ctx.fill();
    rrect(ctx, x + 68, y + 232 + i * 62, (w - 130) * (i === 2 ? .66 : .92), 16, 8);
    ctx.fillStyle = 'rgba(255,244,220,.75)'; ctx.fill();
  }
  ctx.restore();
}
function arrow(ctx, x0, y0, x1, y1, w = 12, color = EMBER) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = 20;
  ctx.beginPath(); ctx.moveTo(x0, y0);
  const mx = (x0 + x1) / 2;
  ctx.quadraticCurveTo(mx, y0 - 40, x1, y1); ctx.stroke();
  const a = Math.atan2(y1 - (y0 - 40), x1 - mx);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - .5) * 34, y1 - Math.sin(a - .5) * 34);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a + .5) * 34, y1 - Math.sin(a + .5) * 34);
  ctx.stroke();
  ctx.restore();
}
function hudBadge(ctx) {
  ctx.save();
  rrect(ctx, W / 2 - 190, 84, 380, 62, 31);
  ctx.fillStyle = 'rgba(243,185,77,.12)'; ctx.fill();
  ctx.strokeStyle = 'rgba(243,185,77,.55)'; ctx.lineWidth = 2; ctx.stroke();
  T(ctx, 'ИИ НА ПРАКТИКЕ', W / 2, 116, { size: 30, weight: '700', color: GOLD, stroke: false });
  ctx.restore();
}
function save(ctx, name) {
  const canvas = ctx.canvas;
  fs.writeFileSync(path.join(OUT, name), canvas.toBuffer('image/png'));
  console.log('  ' + name);
}

// ---------- 1. КАША → ПОСТ ----------
function cover1() {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  bg(ctx, 1.2); hudBadge(ctx);
  T(ctx, 'ИЗ КАШИ', W / 2, 300, { size: 108, fitW: 940 });
  T(ctx, 'В ГОЛОВЕ', W / 2, 420, { size: 108, fitW: 940, color: EMBER, glow: 22, glowColor: EMBER });
  T(ctx, '→', W / 2, 520, { size: 100, color: GOLD_L });
  T(ctx, 'ГОТОВЫЙ ПОСТ', W / 2, 640, { size: 92, fitW: 960, color: goldGrad(ctx, 590, 700), glow: 24 });
  // слева голос, справа документ
  ctx.save(); ctx.translate(W / 2, 1180);
  rrect(ctx, -470, -250, 470, 500, 28); ctx.fillStyle = '#1c130a'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = ROSE; ctx.stroke();
  mic(ctx, -360, -170, 1.0, ROSE);
  T(ctx, 'ГОЛОС', -200, -170, { size: 40, weight: '800', color: ROSE, align: 'left' });
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = 'rgba(255,143,163,.85)';
    rrect(ctx, -430, -70 + i * 74, 360 * (.6 + .4 * rnd(i)), 22, 11); ctx.fill();
  }
  ctx.restore();
  arrow(ctx, W / 2 - 20, 1180, W / 2 + 120, 1180, 14);
  ctx.save(); ctx.translate(W / 2 + 60, 1180); doc(ctx, 40, -250, 430, 500, 1, GOLD); ctx.restore();
  T(ctx, '18 СЕКУНД ЗАПИСИ', W / 2, 1600, { size: 62, fitW: 940, color: CREAM, glow: 14 });
  T(ctx, 'И ГОТОВО', W / 2, 1690, { size: 62, fitW: 940, color: GOLD, glow: 18 });
  save(ctx, '025-cover-1-kasha.png');
}

// ---------- 2. НЕ ПЕЧАТАЙ. ГОВОРИ ----------
function cover2() {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  bg(ctx, 2.4); hudBadge(ctx);
  T(ctx, 'НЕ ПЕЧАТАЙ.', W / 2, 320, { size: 110, fitW: 960, color: CREAM });
  T(ctx, 'ГОВОРИ.', W / 2, 450, { size: 150, fitW: 980, color: goldGrad(ctx, 390, 520), glow: 30 });
  // перечёркнутая клавиатура
  ctx.save(); ctx.translate(W / 2, 820);
  rrect(ctx, -400, -160, 800, 320, 26); ctx.fillStyle = '#1c130a'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(150,131,102,.8)'; ctx.stroke();
  for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) {
    rrect(ctx, -370 + k * 104, -130 + r * 96, 90, 76, 12);
    ctx.fillStyle = 'rgba(150,131,102,.28)'; ctx.fill();
  }
  ctx.strokeStyle = EMBER; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.shadowColor = EMBER; ctx.shadowBlur = 26;
  ctx.beginPath(); ctx.moveTo(-380, -160); ctx.lineTo(380, 160); ctx.stroke();
  ctx.restore();
  // микрофон крупно
  ctx.save(); ctx.translate(W / 2, 1280);
  ctx.shadowColor = GOLD; ctx.shadowBlur = 60;
  ctx.fillStyle = goldGrad(ctx, -150, 150);
  ctx.beginPath(); ctx.arc(0, 0, 170, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  mic(ctx, W / 2, 1280, 3.2, '#1a1209');
  wave(ctx, W / 2, 1600, 820, 180, 1);
  save(ctx, '025-cover-2-govori.png');
}

// ---------- 3. ЦИФРА 18 СЕК ----------
function cover3() {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  bg(ctx, 3.6); hudBadge(ctx);
  T(ctx, '18 СЕКУНД', W / 2, 340, { size: 130, fitW: 980, color: goldGrad(ctx, 270, 410), glow: 28 });
  T(ctx, 'КРИВОЙ ЗАПИСИ', W / 2, 480, { size: 84, fitW: 960, color: CREAM });
  label(ctx, '→ ЭТО ВЕСЬ ТЕКСТ', W / 2, 600, AQUA);
  ctx.save(); ctx.translate(W / 2, 1120);
  doc(ctx, -420, -340, 840, 690, 1, GOLD);
  ctx.restore();
  T(ctx, 'Я ДАЖЕ НЕ ПЕРЕПИСЫВАЛ', W / 2, 1600, { size: 58, fitW: 960, color: EMBER, glow: 18, glowColor: EMBER });
  T(ctx, 'ИИ РАЗЛОЖИЛ ВСЁ САМ', W / 2, 1690, { size: 50, fitW: 960, color: CREAM });
  save(ctx, '025-cover-3-18sec.png');
}

// ---------- 4. ДО / ПОСЛЕ ----------
function cover4() {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  bg(ctx, 4.8); hudBadge(ctx);
  T(ctx, 'ГОЛОСОВУХА', W / 2, 300, { size: 108, fitW: 960, color: ROSE, glow: 20, glowColor: ROSE });
  T(ctx, 'СТАЛА ПОСТОМ', W / 2, 424, { size: 96, fitW: 980, color: goldGrad(ctx, 370, 480), glow: 24 });
  // до: облачко голосового
  ctx.save(); ctx.translate(W / 2 - 250, 900);
  rrect(ctx, -280, -300, 560, 600, 34); ctx.fillStyle = '#1c130a'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = ROSE; ctx.stroke();
  mic(ctx, -190, -220, 1.1, ROSE);
  T(ctx, '00:18', 60, -220, { size: 46, weight: '800', color: ROSE, font: MONO });
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(255,143,163,.8)';
    rrect(ctx, -230, -130 + i * 84, 460 * (.55 + .45 * rnd(i + 3)), 24, 12); ctx.fill();
  }
  ctx.restore();
  // после: документ
  ctx.save(); ctx.translate(W / 2 + 250, 900);
  doc(ctx, -280, -300, 560, 600, 1, AQUA);
  ctx.restore();
  T(ctx, 'ПОСЛЕ', W / 2 + 250, 1280, { size: 54, weight: '800', color: AQUA });
  T(ctx, 'ДО', W / 2 - 250, 1280, { size: 54, weight: '800', color: ROSE });
  T(ctx, 'ОДИН ЗАПРОС', W / 2, 1560, { size: 76, fitW: 940, color: CREAM, glow: 16 });
  T(ctx, 'НИЧЕГО НЕ ПЕЧАТАЛ', W / 2, 1660, { size: 58, fitW: 940, color: GOLD });
  save(ctx, '025-cover-4-do-posle.png');
}

// ---------- 5. ВОПРОС-КЛИКБЕЙТ ----------
function cover5() {
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  bg(ctx, 6.2); hudBadge(ctx);
  T(ctx, 'КАК ИЗ', W / 2, 280, { size: 82, fitW: 940, color: CREAM });
  T(ctx, '«ЭЭЭ, НУ, КОРОЧЕ»', W / 2, 420, { size: 84, fitW: 980, color: ROSE, glow: 20, glowColor: ROSE });
  T(ctx, 'ПОЛУЧИТЬ', W / 2, 540, { size: 78, fitW: 940, color: CREAM });
  T(ctx, 'ГОТОВЫЙ ПОСТ', W / 2, 660, { size: 104, fitW: 980, color: goldGrad(ctx, 600, 720), glow: 26 });
  // облако обрывков вокруг микрофона
  const frags = ['эээ', 'ну', 'короче', 'как бы', 'то есть'];
  ctx.save(); ctx.translate(W / 2, 1080);
  for (let i = 0; i < frags.length; i++) {
    const a = i / frags.length * Math.PI * 2 + .3;
    const x = Math.cos(a) * 360, y = Math.sin(a) * 250;
    ctx.save(); ctx.translate(x, y); ctx.rotate((rnd(i) - .5) * .3);
    const w = 190, h = 76;
    rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = '#241609'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,143,163,.85)'; ctx.stroke();
    T(ctx, frags[i], 0, 2, { size: 34, weight: '700', color: CREAM, stroke: false });
    ctx.restore();
  }
  ctx.shadowColor = GOLD; ctx.shadowBlur = 60;
  ctx.fillStyle = goldGrad(ctx, -140, 140);
  ctx.beginPath(); ctx.arc(0, 0, 150, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  mic(ctx, W / 2, 1080, 2.8, '#1a1209');
  label(ctx, '2 КЛИКА В НЕЙРОСЕТИ', W / 2, 1520, AQUA);
  T(ctx, 'ПРОВЕРЕНО НА СЕБЕ', W / 2, 1660, { size: 56, fitW: 940, color: EMBER, glow: 16, glowColor: EMBER });
  save(ctx, '025-cover-5-vopros.png');
}

console.log('обложки:');
cover1(); cover2(); cover3(); cover4(); cover5();
console.log('\nготово →', OUT);
