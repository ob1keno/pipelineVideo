#!/usr/bin/env node
// Пикселизация изображения в палитру кита с дизерингом Флойда—Стейнберга.
//   node tools/pixelize.mjs --in assets/refs/great-wave2.jpg --out assets/refs/great-wave-px.png \
//        --w 270 --h 480 --crop 0.0,0.0,0.62,1.0 --colors navy,plum,white,black
//
// --crop: x,y,w,h в долях исходника (0..1). По умолчанию весь кадр.

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const C = {
  black: [0, 0, 0], navy: [0x1D, 0x2B, 0x53], plum: [0x7E, 0x25, 0x53],
  white: [0xFF, 0xF1, 0xE8], lime: [0x00, 0xE4, 0x36],
  red: [0xFF, 0x00, 0x4D], yellow: [0xFF, 0xEC, 0x27],
};

const inFile = arg('in', 'assets/refs/great-wave2.jpg');
const outFile = arg('out', 'assets/refs/out.png');
const W = Number(arg('w', '270'));
const H = Number(arg('h', '480'));
const SCALE = Number(arg('scale', '4'));
const crop = arg('crop', '0,0,1,1').split(',').map(Number);
const names = arg('colors', 'navy,plum,white').split(',').map(s => s.trim());
const palette = names.map(n => C[n] || C.navy);
const doDither = arg('dither', '1') !== '0';

const img = await loadImage(inFile);
const [cx, cy, cw, ch] = crop;
const sx = Math.floor(img.width * cx), sy = Math.floor(img.height * cy);
const sw = Math.floor(img.width * cw), sh = Math.floor(img.height * ch);

// первый проход: ресайз до логического размера
const small = createCanvas(W, H);
const sctx = small.getContext('2d');
sctx.imageSmoothingEnabled = true;
sctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
const data = sctx.getImageData(0, 0, W, H);
const px = data.data;

// квантование с ошибкой, распределяемой по соседям
const buf = new Float32Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  buf[i * 3] = px[i * 4];
  buf[i * 3 + 1] = px[i * 4 + 1];
  buf[i * 3 + 2] = px[i * 4 + 2];
}

function nearest(r, g, b) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i];
    const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

const out = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const idx = nearest(r, g, b);
    const [pr, pg, pb] = palette[idx];
    out[(y * W + x) * 4] = pr;
    out[(y * W + x) * 4 + 1] = pg;
    out[(y * W + x) * 4 + 2] = pb;
    out[(y * W + x) * 4 + 3] = 255;

    if (!doDither) continue;
    const er = r - pr, eg = g - pg, eb = b - pb;
    const spread = (dx, dy, k) => {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) return;
      const j = (ny * W + nx) * 3;
      buf[j] += er * k; buf[j + 1] += eg * k; buf[j + 2] += eb * k;
    };
    spread(1, 0, 7 / 16);
    spread(-1, 1, 3 / 16);
    spread(0, 1, 5 / 16);
    spread(1, 1, 1 / 16);
  }
}

// логический кадр
const logical = createCanvas(W, H);
const lctx = logical.getContext('2d');
const idata = lctx.createImageData(W, H);
idata.data.set(out);
lctx.putImageData(idata, 0, 0);

// апскейл целым числом без сглаживания
const big = createCanvas(W * SCALE, H * SCALE);
const bctx = big.getContext('2d');
bctx.imageSmoothingEnabled = false;
bctx.drawImage(logical, 0, 0, W * SCALE, H * SCALE);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, big.toBuffer('image/png'));
// и логический размер отдельно
fs.writeFileSync(outFile.replace(/\.png$/, '-1x.png'), logical.toBuffer('image/png'));
console.log(`${outFile}: ${W * SCALE}×${H * SCALE}, палитра ${names.join(', ')}`);
