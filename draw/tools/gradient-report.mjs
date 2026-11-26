// Анализ градиентов в кадре: сколько реально различимых ступеней и где они.
//
// Зачем: ролики построены на плавных тёмных градиентах, а именно там кодировщик «экономит» и
// рисует ступени (banding). Цифры PSNR этого не показывают — нужен разбор по уровням яркости.
//
// usage: node tools/gradient-report.mjs <файл.png> [--box x,y,w,h] [--rows]
import fs from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const file = process.argv[2];
if (!file) { console.error('нужен путь к PNG'); process.exit(1); }
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const boxArg = arg('--box', null);

const img = await loadImage(fs.readFileSync(file));
const W = img.width, H = img.height;
const c = createCanvas(W, H);
const ctx = c.getContext('2d');
ctx.drawImage(img, 0, 0);
const data = ctx.getImageData(0, 0, W, H).data;

// Область анализа: по умолчанию — вертикальная полоса слева, где у нас фон без графики,
// либо явно заданный прямоугольник.
let [bx, by, bw, bh] = boxArg
  ? boxArg.split(',').map(Number)
  : [40, Math.round(H * 0.12), Math.round(W * 0.22), Math.round(H * 0.5)];

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const colors = new Map();          // упакованный RGB → сколько пикселей
const rows = new Map();            // y → множество уровней яркости

for (let y = by; y < Math.min(by + bh, H); y++) {
  for (let x = bx; x < Math.min(bx + bw, W); x++) {
    const i = (y * W + x) * 4;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    colors.set(key, (colors.get(key) || 0) + 1);
    const l = Math.round(lum(data[i], data[i + 1], data[i + 2]));
    if (!rows.has(y)) rows.set(y, new Set());
    rows.get(y).add(l);
  }
}

const px = Math.min(bw, W - bx) * Math.min(bh, H - by);
const uniq = colors.size;
const top = [...colors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

// Главная метрика бандинга — не средние по строке (симметричный шум их не меняет), а доля
// пикселей, у которых сосед СНИЗУ ровно того же цвета: на ступенчатом градиенте это почти 100%
// (широкие одноцветные полосы), после дизеринга — около половины. Именно эту разницу видит глаз.
let sameBelow = 0, pairs = 0;
const rowRuns = [];
for (let y = by; y < Math.min(by + bh, H) - 1; y++) {
  let run = 1, maxRun = 1;
  for (let x = bx; x < Math.min(bx + bw, W); x++) {
    const i = (y * W + x) * 4, j = ((y + 1) * W + x) * 4;
    pairs++;
    if (data[i] === data[j] && data[i + 1] === data[j + 1] && data[i + 2] === data[j + 2]) sameBelow++;
    if (x > bx) {
      const p = (y * W + x - 1) * 4;
      if (data[i] === data[p] && data[i + 1] === data[p + 1] && data[i + 2] === data[p + 2]) run++;
      else { maxRun = Math.max(maxRun, run); run = 1; }
    }
  }
  rowRuns.push(Math.max(maxRun, run));
}
const longestRun = Math.max(...rowRuns);

// Плавность по вертикали: сколько пикселей приходится на один уровень яркости (чем больше
// «плато», тем шире ступень) и как часто уровень меняется.
const levels = [...rows.entries()].map(([y, s]) => ({ y, n: s.size, avg: [...s].reduce((a, b) => a + b, 0) / s.size }));
let plateaus = 0, steps = 0;
for (let i = 1; i < levels.length; i++) {
  const d = Math.abs(levels[i].avg - levels[i - 1].avg);
  if (d < 0.5) plateaus++; else steps++;
}
const stepSizes = [];
for (let i = 1; i < levels.length; i++) {
  const d = Math.abs(levels[i].avg - levels[i - 1].avg);
  if (d >= 0.5) stepSizes.push(d);
}
stepSizes.sort((a, b) => a - b);

console.log(`${file.split(/[\\/]/).pop()} — область ${bw}×${bh} в (${bx},${by})`);
console.log(`  уникальных цветов: ${uniq} на ${px} пикселей (${(uniq / px * 1000).toFixed(2)} на 1000 px)`);
console.log(`  сосед снизу того же цвета: ${(sameBelow / pairs * 100).toFixed(1)}%  ← главный признак бандинга`);
console.log(`  самая длинная одноцветная полоса в строке: ${longestRun} px`);
console.log(`  строк без изменения яркости (плато по среднему): ${plateaus} из ${levels.length - 1}`);
console.log(`  типичный шаг между строками: ${stepSizes.length ? stepSizes[Math.floor(stepSizes.length / 2)].toFixed(2) : '—'} (медиана), макс ${stepSizes.length ? stepSizes[stepSizes.length - 1].toFixed(2) : '—'}`);
console.log(`  самые частые цвета: ${top.map(([k, n]) => `#${k.toString(16).padStart(6, '0')}×${n}`).join(', ')}`);
