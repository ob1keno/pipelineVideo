#!/usr/bin/env node
// Каталог пиксельных элементов для серии: иконки, бары, таблица, диаграммы, бейджи.
// Стиль 026: 7 цветов, логические пиксели, апскейл целым числом.
//   node tools/pixel-kit.mjs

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
const PX = 4;                      // масштаб «пикселя» каталога

// ---------- маски 12×12 ----------
const ICONS = {
  fire: `............
.....X......
....XXX.....
....XXX.....
...XXXXX....
...XXXXX....
..XXXXXXX...
..XXXXXXX...
.XXXXXXXXX..
..XXXXXXX...
...XXXXX....
....XXX.....`,
  clock: `....XXXX....
..XX....XX..
.X........X.
X...XXXX...X
X...X..X...X
X...X..X...X
X...XXXX...X
X..........X
.X........X.
..XX....XX..
....XXXX....
............`,
  money: `...XXXXXX...
..X......X..
.X.XXXXXX.X.
.X.X....X.X.
.X.X.XX.X.X.
.X.X....X.X.
.X.XXXXXX.X.
.X......X...
..X..X.X....
.X..X..X....
.XXXXXXX....
............`,
  check: `............
..........X.
.........XX.
........XX..
X......XX...
XX....XX....
.XX..XX.....
..XXXX......
...XX.......`,
  cross: `............
.XX......XX.
..XX....XX..
...XX..XX...
....XXXX....
.....XX.....
.....XX.....
....XXXX....
...XX..XX...
..XX....XX..
.XX......XX.`,
  question: `...XXXXXX...
..XX....XX..
..XX....XX..
........XX..
.......XX...
......XX....
.....XX.....
.....XX.....
............
.....XX.....
.....XX.....`,
  arrow: `............
.....XX.....
.....XX.....
.....XX.....
.....XX.....
.....XX.....
..XXXXXXXX..
...XXXXXX...
....XXXX....
.....XX.....`,
  mic: `....XXXX....
....XXXX....
....XXXX....
....XXXX....
....XXXX....
....XXXX....
..X.XXXX.X..
..X.XXXX.X..
...XXXXXX...
.....XX.....
.....XX.....
...XXXXXX...`,
  chip: `..XXXXXXXX..
.X........X.
.X.XX..XX.X.
.X.XX..XX.X.
.X........X.
.XXXXXXXXXX.
.X..XXXX..X.
.X.XX..XX.X.
.X.XX..XX.X.
.X........X.
..XXXXXXXX..`,
  folder: `............
.XXXX.......
.X..XXXXXX..
.X.......X..
.XXXXXXXXXX.
.X........X.
.X........X.
.X........X.
.XXXXXXXXXX.`,
  chart: `............
.........XX.
.........XX.
......XX.XX.
......XX.XX.
...XX.XX.XX.
...XX.XX.XX.
XX.XX.XX.XX.
XX.XX.XX.XX.
XXXXXXXXXXXX.`,
  shield: `............
..XXXXXXXX..
..X......X..
..X.XXXX.X..
..X.X..X.X..
..X.XXXX.X..
..X......X..
...X....X...
....X..X....
.....XX.....`,
  bulb: `....XXXX....
...X....X...
..X......X..
..X......X..
..X......X..
...X....X...
....XXXX....
....XXXX....
.....XX.....
.....XX.....
............
............`,
  lock: `....XXXX....
...X....X...
...X....X...
..XXXXXXXX..
..X......X..
..X..XX..X..
..X..XX..X..
..X..XX..X..
..X......X..
..XXXXXXXX..
............
............`,
  key: `..XXXXX.....
..X...X.....
..X...X.....
..XXXXX.....
....XX......
....XX......
....XX......
....XXX.....
....XX......
....XX......
............
............`,
};

const W = 1240, H = 1720;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

ctx.fillStyle = '#0b0805'; ctx.fillRect(0, 0, W, H);

function panel(x, y, w, h, title) {
  ctx.fillStyle = C.navy; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.globalAlpha = .5;
  ctx.fillStyle = C.white;
  for (let gy = 0; gy < h; gy += 8) for (let gx = 0; gx < w; gx += 8) if ((gx + gy) % 16 === 0) ctx.fillRect(x + gx, y + gy, 1, 1);
  ctx.restore();
  ctx.strokeStyle = C.white; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.font = `400 15px ${PS}`;
  ctx.fillStyle = C.yellow; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(title, x + 16, y + 14);
}
function icon(name, x, y, scale, col) {
  const m = ICONS[name].split('\n');
  ctx.fillStyle = col;
  m.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 'X') ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    }
  });
}
function label(t, x, y, size = 13, col = 'rgba(255,244,220,.65)') {
  ctx.font = `400 ${size}px "Tektur",Arial,sans-serif`;
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(t, x, y);
}

// ---------- 1. иконки ----------
panel(30, 30, 1180, 380, 'ИКОНКИ 12×12 · масштаб 4');
const iconNames = Object.keys(ICONS).slice(0, 15);
iconNames.forEach((n, i) => {
  const col = i % 5, row = Math.floor(i / 5);
  const x = 90 + col * 230, y = 100 + row * 100;
  const c = [C.white, C.lime, C.red, C.yellow, C.white][i % 5];
  icon(n, x, y, 4, c);
  label(n, x + 24, y + 64);
});

// ---------- 2. бары ----------
panel(30, 430, 1180, 300, 'БАРЫ И ПРОГРЕСС');
function segBar(x, y, w, h, fill, col, bg = '#0d1230') {
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = bg; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  const cells = Math.floor((w - 6) / 4);
  const on = Math.round(cells * Math.min(1, Math.max(0, fill)));
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i < on ? col : 'rgba(255,241,232,.12)';
    ctx.fillRect(x + 4 + i * 4, y + 4, 2, h - 8);
  }
}
segBar(70, 490, 340, 26, .92, C.lime); label('ЗАДАЧА 92%', 240, 522);
segBar(70, 560, 340, 26, .08, C.red); label('ТИТУЛ 8%', 240, 592);
segBar(70, 630, 340, 26, .55, C.yellow); label('ПОЛЬЗА 55%', 240, 662);

// гладкие бары
[['ОПЫТ', .7, C.lime], ['РИСК', .45, C.red], ['ВРЕМЯ', .25, C.yellow]].forEach(([t, v, col], i) => {
  const x = 480, y = 490 + i * 70;
  ctx.font = `400 12px ${PS}`; ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y + 12);
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x + 110, y, 300, 24);
  ctx.fillStyle = '#0d1230'; ctx.fillRect(x + 112, y + 2, 296, 20);
  ctx.fillStyle = col; ctx.fillRect(x + 114, y + 4, Math.round(292 * v), 16);
});

// двусторонний бар
const bx = 920, by = 520;
ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(bx, by, 220, 24);
ctx.fillStyle = C.red; ctx.fillRect(bx + 110 - Math.round(108 * .3), by + 2, Math.round(108 * .3), 20);
ctx.fillStyle = C.lime; ctx.fillRect(bx + 112, by + 2, Math.round(108 * .7), 20);
label('МИНУС / ПЛЮС', bx + 110, by + 34);

// ---------- 3. таблица ----------
panel(30, 760, 1180, 330, 'ТАБЛИЦА · сравнение вариантов');
const cols = ['', 'ЦЕНА', 'ВРЕМЯ', 'РЕЗУЛЬТАТ'];
const rows = [
  ['ВАРИАНТ А', 'ВЫСОКАЯ', '3 МЕС', 'СРЕДНИЙ'],
  ['ВАРИАНТ Б', 'НИЗКАЯ', '1 МЕС', 'ВЫСОКИЙ'],
  ['ВАРИАНТ В', 'СРЕДНЯЯ', '2 МЕС', 'НИЗКИЙ'],
];
const tx = 70, ty = 820, cw = 270, ch = 62;
for (let r = 0; r <= rows.length; r++) {
  for (let c = 0; c < cols.length; c++) {
    const x = tx + c * cw, y = ty + r * ch;
    if (r === 0) { ctx.fillStyle = C.plum; ctx.fillRect(x, y, cw, ch); }
    ctx.strokeStyle = C.white; ctx.lineWidth = 3;
    ctx.strokeRect(x, y, cw, ch);
    const txt = r === 0 ? cols[c] : rows[r - 1][c];
    ctx.font = `${r === 0 ? 400 : 400} ${r === 0 ? 13 : 12}px ${r === 0 ? PS : '"Tektur",Arial,sans-serif'}`;
    ctx.fillStyle = r === 0 ? C.yellow : (c === 3 && txt === 'ВЫСОКИЙ' ? C.lime : C.white);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + 14, y + ch / 2);
  }
}
// отметки в таблице
icon('check', tx + 3 * cw + cw - 46, ty + ch + 18, 2, C.lime);

// ---------- 4. диаграммы ----------
panel(30, 1110, 580, 400, 'ДИАГРАММА · столбцы');
const bars = [['А', .85, C.lime], ['Б', .55, C.yellow], ['В', .30, C.red], ['Г', .65, C.white]];
bars.forEach(([t, v, col], i) => {
  const x = 100 + i * 120, base = 1466, hh = Math.round(230 * v);
  ctx.fillStyle = '#0d1230'; ctx.fillRect(x, base - 230, 70, 230);
  ctx.fillStyle = col; ctx.fillRect(x, base - hh, 70, hh);
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x, base - 230, 70, 230);
  for (let yy = base - hh; yy < base; yy += 12) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + 2, yy, 66, 2); }
  ctx.font = `400 13px ${PS}`; ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(t, x + 35, base + 12);
  ctx.font = `400 11px "Tektur",Arial,sans-serif`; ctx.fillStyle = col;
  ctx.fillText(Math.round(v * 100) + '%', x + 35, base - 230 - 22);
});

panel(630, 1110, 580, 400, 'ДИАГРАММА · кольцо и линия');
// кольцо из сегментов
const cx = 790, cy = 1290, R = 92, Rin = 50;
const segs = [[.45, C.lime], [.3, C.yellow], [.25, C.red]];
let a0 = -Math.PI / 2;
segs.forEach(([part, col]) => {
  const a1 = a0 + part * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, R, a0, a1); ctx.arc(cx, cy, Rin, a1, a0, true); ctx.closePath();
  ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = C.navy; ctx.lineWidth = 4; ctx.stroke();
  a0 = a1;
});
ctx.fillStyle = C.navy; ctx.beginPath(); ctx.arc(cx, cy, Rin - 6, 0, Math.PI * 2); ctx.fill();
ctx.font = `400 16px ${PS}`; ctx.fillStyle = C.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
ctx.fillText('100%', cx, cy);

// линия
const pts = [.2, .45, .3, .6, .55, .85, .7];
const lx = 950, ly = 1400, lw = 220, lh = 150;
ctx.strokeStyle = 'rgba(255,241,232,.25)'; ctx.lineWidth = 2;
ctx.strokeRect(lx, ly - lh, lw, lh);
ctx.strokeStyle = C.yellow; ctx.lineWidth = 4; ctx.beginPath();
pts.forEach((p, i) => {
  const x = lx + (lw / (pts.length - 1)) * i, y = ly - lh * p;
  i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
});
ctx.stroke();
pts.forEach((p, i) => {
  const x = lx + (lw / (pts.length - 1)) * i, y = ly - lh * p;
  ctx.fillStyle = C.white; ctx.fillRect(x - 5, y - 5, 10, 10);
});

// ---------- 5. бейджи и чек-лист ----------
panel(30, 1530, 1180, 160, 'БЕЙДЖИ · ЧЕК-ЛИСТ');
const badges = [['МИФ', C.red], ['ПРАВДА', C.lime], ['ПРОВЕРЕНО', C.yellow], ['ОПАСНО', C.red]];
badges.forEach(([t, col], i) => {
  const x = 70 + i * 200, y = 1580;
  ctx.fillStyle = col; ctx.fillRect(x, y, 170, 40);
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x, y, 170, 40);
  ctx.font = `400 12px ${PS}`; ctx.fillStyle = C.black; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(t, x + 85, y + 20);
});
// чек-лист
[['ЗАДАЧА', true], ['ЧИТАТЕЛЬ', true], ['ФОРМАТ', false]].forEach(([t, on], i) => {
  const x = 920, y = 1570 + i * 40;
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.strokeRect(x, y, 30, 30);
  if (on) icon('check', x + 4, y + 4, 2, C.lime);
  ctx.font = `400 12px ${PS}`; ctx.fillStyle = on ? C.white : 'rgba(255,241,232,.4)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(t, x + 42, y + 16);
});

ctx.font = `800 20px "Tektur",Arial,sans-serif`;
ctx.fillStyle = 'rgba(255,244,220,.6)';
ctx.textAlign = 'center'; ctx.textBaseline = 'top';
ctx.fillText('пиксельный набор для роликов · 7 цветов · целые масштабы', W / 2, H - 4);

fs.writeFileSync(path.join(OUT, 'pixel-ui-kit.png'), canvas.toBuffer('image/png'));
console.log('каталог:', W + '×' + H);
