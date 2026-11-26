// Собирает пять обложек в один контактный лист для быстрого сравнения.
import fs from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const files = [
  '025-cover-1-kasha.png',
  '025-cover-2-govori.png',
  '025-cover-3-18sec.png',
  '025-cover-4-do-posle.png',
  '025-cover-5-vopros.png',
];
const names = ['1 · каша → пост', '2 · не печатай', '3 · 18 секунд', '4 · до / после', '5 · «эээ, ну, короче»'];

const COLS = 3, CW = 520, CH = Math.round(CW * 1920 / 1080); // 924
const GAP = 26, PAD = 30, LABEL = 56;
const ROWS = 2;
const W = PAD * 2 + COLS * CW + (COLS - 1) * GAP;
const H = PAD * 2 + ROWS * (CH + LABEL) + (ROWS - 1) * GAP + 40;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, W, H);

for (let i = 0; i < files.length; i++) {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = PAD + col * (CW + GAP);
  const y = PAD + row * (CH + LABEL + GAP);
  const img = await loadImage('out/covers/' + files[i]);
  ctx.save();
  ctx.shadowColor = 'rgba(243,185,77,.35)';
  ctx.shadowBlur = 24;
  ctx.drawImage(img, x, y, CW, CH);
  ctx.restore();
  ctx.strokeStyle = 'rgba(243,185,77,.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, CW, CH);
  ctx.font = '700 30px "Tektur","Arial Black",Arial,sans-serif';
  ctx.fillStyle = '#f3b94d';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(names[i], x + 4, y + CH + 30);
}

ctx.font = '800 34px "Tektur","Arial Black",Arial,sans-serif';
ctx.fillStyle = 'rgba(255,244,220,.55)';
ctx.textAlign = 'center';
ctx.fillText('025 · «Голосовая заметка → текст» · 5 вариантов обложки', W / 2, H - 26);

fs.writeFileSync('out/covers/025-covers-all.png', canvas.toBuffer('image/png'));
console.log('лист:', W + '×' + H);
