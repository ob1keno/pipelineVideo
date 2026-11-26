#!/usr/bin/env node
// Экспорт спрайтов кита в PNG с прозрачным фоном: отдельные файлы + контактный лист.
//   node tools/sprite-export.mjs
//
// Результат: assets/sprites/<name>.png (RGBA, ×16) и assets/sprites/_sheet.png

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import * as K from './pixel-lib.mjs';

const OUT = 'assets/sprites';
fs.mkdirSync(OUT, { recursive: true });
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const SCALE = 16;
const CELL = 12;                 // логический размер спрайта
const WHITE = K.C.white;

// каждый спрайт: функция(ctx) в координатах 0..12, уже с прозрачным фоном
const SPRITES = {};

// иконки из библиотеки
K.ICON_NAMES.forEach(name => {
  SPRITES['icon-' + name] = (ctx) => K.icon(ctx, name, 0, 2, 1, WHITE);
});

// робот (две позы)
SPRITES['robot-idle'] = (ctx) => K.robot(ctx, 0, 0, 1, 0);
SPRITES['robot-sad'] = (ctx) => K.robot(ctx, 0, 0, 1, 1);

// сердце
SPRITES['heart'] = (ctx) => K.heart(ctx, 2, 3, 2, K.C.red);

// плашки-бейджи (рисуем в 12 логических)
SPRITES['badge-myth'] = (ctx) => {
  K.rect(ctx, 0, 3, 12, 6, K.C.red);
  K.frame(ctx, 0, 3, 12, 6, WHITE, 1);
};
SPRITES['badge-true'] = (ctx) => {
  K.rect(ctx, 0, 3, 12, 6, K.C.lime);
  K.frame(ctx, 0, 3, 12, 6, WHITE, 1);
};

// стрелки для «до/после»
SPRITES['arrow-right'] = (ctx) => {
  K.rect(ctx, 0, 5, 8, 2, WHITE);
  K.rect(ctx, 8, 3, 1, 6, WHITE);
  K.rect(ctx, 9, 4, 1, 4, WHITE);
  K.rect(ctx, 10, 5, 1, 2, WHITE);
};
SPRITES['arrow-down'] = (ctx) => {
  K.rect(ctx, 5, 0, 2, 7, WHITE);
  K.rect(ctx, 3, 7, 6, 1, WHITE);
  K.rect(ctx, 4, 8, 4, 1, WHITE);
  K.rect(ctx, 5, 9, 2, 1, WHITE);
};

// звёзды рейтинга
SPRITES['star'] = (ctx) => {
  const m = [
    '.....X......',
    '.....X......',
    '....XXX.....',
    '....XXX.....',
    'XXXXXXXXXXXX',
    '.XXXXXXXXXX.',
    '..XXXXXXXX..',
    '...XXXXXX...',
    '..XXX..XXX..',
    '..XX....XX..',
  ];
  ctx.fillStyle = K.C.yellow;
  m.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === 'X') ctx.fillRect(i, j + 1, 1, 1);
  });
};

// Записываем PNG: спрайт рисуется в маленьком canvas 12×12, потом апскейл ×16 без сглаживания
function renderSprite(fn) {
  const small = createCanvas(CELL, CELL);
  const sctx = small.getContext('2d');
  sctx.imageSmoothingEnabled = false;
  sctx.clearRect(0, 0, CELL, CELL);
  fn(sctx);

  const big = createCanvas(CELL * SCALE, CELL * SCALE);
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(small, 0, 0, CELL * SCALE, CELL * SCALE);
  return big;
}

const names = Object.keys(SPRITES);
const files = [];
for (const name of names) {
  const canvas = renderSprite(SPRITES[name]);
  const file = path.join(OUT, name + '.png');
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  files.push({ name, file, size: CELL * SCALE });
  console.log(`${name.padEnd(18)} ${CELL * SCALE}×${CELL * SCALE}`);
}

// контактный лист
const COLS = 6;
const PAD = 16, GAPX = 14, GAPY = 30, LBL = 18;
const CW = CELL * SCALE;
const rows = Math.ceil(names.length / COLS);
const SW = PAD * 2 + COLS * CW + (COLS - 1) * GAPX;
const SH = PAD * 2 + rows * (CW + GAPY + LBL);
const sheet = createCanvas(SW, SH);
const sc = sheet.getContext('2d');
sc.imageSmoothingEnabled = false;
// шахматка под прозрачность
for (let y = 0; y < SH; y += 8) for (let x = 0; x < SW; x += 8) {
  sc.fillStyle = ((x / 8 + y / 8) % 2) ? '#141414' : '#1d1d1d';
  sc.fillRect(x, y, 8, 8);
}

names.forEach((name, i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = PAD + col * (CW + GAPX);
  const y = PAD + row * (CW + GAPY + LBL);
  const img = renderSprite(SPRITES[name]);
  sc.drawImage(img, x, y);
  sc.font = '600 12px "Tektur",Arial,sans-serif';
  sc.fillStyle = 'rgba(255,244,220,.75)';
  sc.textAlign = 'left';
  sc.textBaseline = 'top';
  sc.fillText(name.replace('icon-', ''), x, y + CW + 6);
});

fs.writeFileSync(path.join(OUT, '_sheet.png'), sheet.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ scale: SCALE, cell: CELL, sprites: files.map(f => ({ name: f.name, size: f.size })) }, null, 2), 'utf8');

console.log(`\n${names.length} спрайтов в ${OUT} + _sheet.png (${SW}×${SH})`);
