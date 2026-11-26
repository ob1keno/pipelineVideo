#!/usr/bin/env node
// Нарезка листа волн по АЛЬФА-каналу (файл уже без фона).
//   node tools/slice-waves.mjs
//
// Находит полосы непрозрачных пикселей → ряды, внутри ряда — кадры.

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const SRC = process.argv[2] || 'work/source.png';   // путь к исходной картинке
const OUT = 'assets/waves';
const PAD = 1;
const A_MIN = 16;          // порог альфы

const img = await loadImage(SRC);
const W = img.width, H = img.height;
const src = createCanvas(W, H);
const sctx = src.getContext('2d');
sctx.imageSmoothingEnabled = false;
sctx.drawImage(img, 0, 0);
const d = sctx.getImageData(0, 0, W, H).data;

const isInk = (x, y) => d[(y * W + x) * 4 + 3] > A_MIN;

// полосы подряд идущих непустых линий
function bands(counts, minGap = 2, minLen = 8) {
  const out = [];
  let start = -1, gap = 0;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > 0) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap >= minGap) { out.push([start, i - gap]); start = -1; gap = 0; }
    }
  }
  if (start >= 0) out.push([start, counts.length - 1 - gap]);
  return out.filter(([a, b]) => b - a + 1 >= minLen);
}

const rowInk = new Array(H).fill(0);
const colInk = new Array(W).fill(0);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (isInk(x, y)) { rowInk[y]++; colInk[x]++; }
  }
}

const rows = bands(rowInk, 2, 10);
console.log('рядов:', rows.length, rows.map(([a, b]) => `${a}-${b}`).join(' | '));

fs.mkdirSync(OUT, { recursive: true });
const meta = { rows: [], note: 'нарезка по альфе' };

rows.forEach(([y0, y1], ri) => {
  // волны в ряду соприкасаются, поэтому делим ширину на равные кадры
  const N = Number(process.argv[2] || 8);
  const step = Math.floor(W / N);
  const segs = [];
  for (let i = 0; i < N; i++) segs.push([i * step, Math.min(W - 1, (i + 1) * step - 1)]);
  console.log(`ряд ${ri + 1}: кадров ${segs.length}, высота ${y1 - y0 + 1}`);

  const dir = path.join(OUT, 'row' + (ri + 1));
  fs.mkdirSync(dir, { recursive: true });
  const boxes = [];

  segs.forEach(([x0, x1], ci) => {
    // без обрезки по вертикали: все кадры ряда одной высоты, вода на одной линии
    const bx = Math.max(0, x0 - PAD);
    const by = y0;
    const bw = Math.min(W - bx, x1 - x0 + 1 + PAD * 2);
    const bh = y1 - y0 + 1;

    const frame = createCanvas(bw, bh);
    const fctx = frame.getContext('2d');
    const fdata = fctx.createImageData(bw, bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const si = ((by + y) * W + (bx + x)) * 4;
        const di = (y * bw + x) * 4;
        fdata.data[di] = d[si];
        fdata.data[di + 1] = d[si + 1];
        fdata.data[di + 2] = d[si + 2];
        fdata.data[di + 3] = d[si + 3];
      }
    }
    fctx.putImageData(fdata, 0, 0);
    fs.writeFileSync(path.join(dir, `frame${ci + 1}.png`), frame.toBuffer('image/png'));
    boxes.push({ w: bw, h: bh });
  });

  meta.rows.push({ row: ri + 1, frames: boxes.length, boxes });
});

fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(meta, null, 2), 'utf8');
console.log('готово:', OUT);
