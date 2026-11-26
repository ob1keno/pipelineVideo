#!/usr/bin/env node
// Лист: пять маскотов альтернативного кита в одном кадре сцены.
import fs from 'node:fs';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';

const OUT = 'out/covers';
fs.mkdirSync(OUT, { recursive: true });
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(require('node:path').join(dir, f)); } catch {}
  }
}

const NAMES = ['1 · БОКС', '2 · ШАР', '3 · ТВ', '4 · КОТОБОТ', '5 · ДИСКЕТА'];
const files = [0, 1, 2, 3, 4].map(i => `work/042/v${i}-still-7.png`);

const CW = 340, CH = Math.round(CW * 1920 / 1080);
const GAP = 14, PAD = 20, LBL = 40;
const W = PAD * 2 + files.length * CW + (files.length - 1) * GAP;
const H = PAD * 2 + CH + LBL + 30;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, W, H);

for (let i = 0; i < files.length; i++) {
  const img = await loadImage(files[i]);
  const x = PAD + i * (CW + GAP);
  ctx.drawImage(img, x, PAD, CW, CH);
  ctx.strokeStyle = 'rgba(255,241,232,.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, PAD, CW, CH);
  ctx.font = '400 20px "Press Start 2P",monospace';
  ctx.fillStyle = '#ffec27';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(NAMES[i], x, PAD + CH + 10);
}

ctx.font = '400 20px "Press Start 2P",monospace';
ctx.fillStyle = 'rgba(255,244,232,.55)';
ctx.textAlign = 'center';
ctx.fillText('МАСКОТ-АЛЬТЕРНАТИВА · 5 ВАРИАНТОВ В КАДРЕ', W / 2, H - 26);

fs.writeFileSync(`${OUT}/mascot-alt-kit.png`, canvas.toBuffer('image/png'));
console.log('лист:', W + '×' + H);
