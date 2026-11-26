#!/usr/bin/env node
// Проверка среды по чек-листу: Node, canvas, шрифты, ffmpeg, сборка mp4.
//   node tools/env-proof.mjs
//
// Пишет отчёт в out/env-proof.json и картинку out/env-proof.png.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const OUT = 'out';
fs.mkdirSync(OUT, { recursive: true });
const R = { ok: {}, fail: [], notes: [] };
const check = (name, fn) => {
  try { const v = fn(); R.ok[name] = v; return v; }
  catch (e) { R.fail.push({ name, error: e.message }); return null; }
};

// ── 1. Node и пакеты ────────────────────────────────────────────
check('node', () => process.version);
check('npm-cache', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  return Object.keys(pkg.dependencies || {}).join(', ');
});
check('canvas-version', () => {
  const pkg = JSON.parse(fs.readFileSync('node_modules/@napi-rs/canvas/package.json', 'utf8'));
  return pkg.version;
});

// ── 2. ffmpeg ───────────────────────────────────────────────────
check('ffmpeg', () => {
  const v = execFileSync('ffmpeg', ['-version']).toString().split('\n')[0];
  return v.trim();
});

// ── 3. Шрифты и кириллица ───────────────────────────────────────
const FONT_DIR = 'assets/fonts';
let fontCount = 0;
check('fonts-dir', () => {
  const files = fs.readdirSync(FONT_DIR).filter(f => /\.ttf$/i.test(f));
  fontCount = files.length;
  for (const f of files) {
    try { GlobalFonts.registerFromPath(path.join(FONT_DIR, f)); } catch { /* ignore */ }
  }
  const families = [...new Set(GlobalFonts.families.map(f => f.family))];
  return { files: files.length, families };
});

// ── 4. Рисуем PNG с проверкой всего сразу ───────────────────────
const W = 900, H = 620;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// фон
ctx.fillStyle = '#1D2B53';
ctx.fillRect(0, 0, W, H);

// красный квадрат (тест из чек-листа)
ctx.fillStyle = '#FF004D';
ctx.fillRect(40, 40, 120, 120);

// чёрная обводка квадрата
ctx.strokeStyle = '#000000';
ctx.lineWidth = 8;
ctx.strokeRect(40, 40, 120, 120);

// пиксельная сетка 4× — проверка nearest-neighbor
ctx.fillStyle = '#00E436';
for (let i = 0; i < 8; i++) ctx.fillRect(200 + i * 20, 40, 16, 16);
ctx.fillStyle = '#FFEC27';
for (let i = 0; i < 8; i++) ctx.fillRect(200 + i * 20, 64, 16, 16);

// кириллица в Press Start 2P
ctx.fillStyle = '#FFF1E8';
ctx.font = '28px "Press Start 2P", monospace';
ctx.textBaseline = 'top';
ctx.fillText('ПРОВЕРКА СРЕДЫ', 40, 200);
ctx.font = '20px "Press Start 2P", monospace';
ctx.fillText('КИРИЛЛИЦА РАБОТАЕТ', 40, 250);
ctx.fillStyle = '#83769C';
ctx.fillText('ЙЦУКЕН · ЁЖИК · ЩУКА', 40, 285);

// версии текстом
ctx.fillStyle = '#FFF1E8';
ctx.font = '18px "Press Start 2P", monospace';
ctx.fillText('node ' + process.version, 40, 350);
const ff = R.ok.ffmpeg ? R.ok.ffmpeg.split(' ')[2].split('-')[0] : 'нет';
ctx.fillText('ffmpeg ' + ff, 40, 385);
ctx.fillText('canvas ' + (R.ok['canvas-version'] || '?'), 40, 420);
ctx.fillText('fonts ' + fontCount, 40, 455);

// статус
ctx.fillStyle = R.fail.length === 0 ? '#00E436' : '#FF004D';
ctx.font = '24px "Press Start 2P", monospace';
ctx.fillText(R.fail.length === 0 ? 'ВСЁ ОК' : 'ЕСТЬ ОШИБКИ', 40, 520);

fs.writeFileSync(path.join(OUT, 'env-proof.png'), canvas.toBuffer('image/png'));

// ── 5. Сборка mp4 из кадров через ffmpeg ────────────────────────
check('mp4-encode', () => {
  const tmp = 'work/env-proof';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const c2 = createCanvas(270 * 4, 480 * 4);
  const x2 = c2.getContext('2d');
  x2.imageSmoothingEnabled = false;
  for (let f = 0; f < 30; f++) {
    x2.fillStyle = '#1D2B53';
    x2.fillRect(0, 0, 1080, 1920);
    x2.fillStyle = '#FF004D';
    x2.fillRect(100 + f * 20, 800, 200, 200);
    x2.fillStyle = '#FFF1E8';
    x2.font = '48px "Press Start 2P", monospace';
    x2.fillText('КАДР ' + f, 120, 300);
    fs.writeFileSync(`${tmp}/f${String(f).padStart(4, '0')}.png`, c2.toBuffer('image/png'));
  }
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', `${tmp}/f%04d.png`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', `${tmp}/proof.mp4`]);
  const size = fs.statSync(`${tmp}/proof.mp4`).size;
  fs.copyFileSync(`${tmp}/proof.mp4`, path.join(OUT, 'env-proof.mp4'));
  fs.rmSync(tmp, { recursive: true, force: true });
  return { frames: 30, bytes: size };
});

// ── отчёт ───────────────────────────────────────────────────────
fs.writeFileSync(path.join(OUT, 'env-proof.json'), JSON.stringify(R, null, 2), 'utf8');

console.log('\n=== ПРОВЕРКА СРЕДЫ ===\n');
for (const [k, v] of Object.entries(R.ok)) {
  const val = typeof v === 'object' ? JSON.stringify(v) : v;
  console.log(`  ✓ ${k.padEnd(16)} ${String(val).slice(0, 90)}`);
}
if (R.fail.length) {
  console.log('\n  ОШИБКИ:');
  R.fail.forEach(f => console.log(`  ✗ ${f.name}: ${f.error}`));
}
console.log(`\n  картинка: out/env-proof.png`);
console.log(`  видео:    out/env-proof.mp4`);
console.log(`  отчёт:    out/env-proof.json`);
