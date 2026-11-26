// Каталог всех маскотов: 5 плоских (PICO-8 кит) + 3 воксельных.
//   node tools/mascot-catalog.mjs
// Результат: out/mascots/catalog.png
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { drawMascot } from '../design-kits/mascot-alt/lib.mjs';
import { drawUshi } from '../design-kits/mascot-alt/voxel-ushi.mjs';
import { drawVoxel } from '../design-kits/mascot-alt/voxel-mascots.mjs';

const OUT = 'out/mascots';
fs.mkdirSync(OUT, { recursive: true });
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const COLS = 4, CELL = 440, PAD = 60;
const W = COLS * CELL + PAD * 2;   // 1880
const H = 1660;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

ctx.fillStyle = '#1D2B53';
ctx.fillRect(0, 0, W, H);

const FLAT = [
  { idx: 0, name: 'БОКС', role: 'универсальный' },
  { idx: 1, name: 'ШАР', role: 'дрон' },
  { idx: 2, name: 'ТВ', role: 'ретро' },
  { idx: 3, name: 'КОТ', role: 'маскот канала' },
  { idx: 4, name: 'ДИСК', role: 'носитель' },
];

const VOX = [
  { id: 'ushi', name: 'УШИ (3D)', role: 'воксель' },
  { id: 'kot', name: 'КОТ (3D)', role: 'сырой' },
  { id: 'shar', name: 'ШАР (3D)', role: 'воксель' },
];

function label(text, x, y, size, col = '#FFF1E8') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

label('МАСКОТЫ КАНАЛА', W / 2, 26, 30, '#FFF1E8');
label('5 ПЛОСКИХ + 3 ВОКСЕЛЬНЫХ', W / 2, 68, 16, '#FFEC27');

const ROW0 = 120;     // отступ сверху до первой строки
const ROW_H = 720;    // высота карточки

FLAT.forEach((m, i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const cx = PAD + col * CELL + CELL / 2;
  const baseY = ROW0 + row * ROW_H;
  // drawMascot: ox,oy в логических px (умножается на 4 внутри)
  drawMascot(ctx, m.idx, cx / 4 - 28, baseY / 4 + 100, 4, {
    eyes: i % 2 === 0 ? 'happy' : 'open',
    mouth: 'smile', t: 0.5, armR: [3, -3],
  });
  label(m.name, cx, baseY + 430, 15, '#FFF1E8');
  label(m.role, cx, baseY + 456, 9, '#FFEC27');
});

VOX.forEach((m, i) => {
  const col = (FLAT.length + i) % COLS;
  const cx = PAD + col * CELL + CELL / 2;
  const baseY = ROW0 + ROW_H;
  if (m.id === 'ushi') {
    drawUshi(ctx, cx / 4, (baseY + 150) / 4, { yaw: 0.4, vs: 5, pitch: 0.36 }, 4);
  } else {
    drawVoxel(ctx, m.id, cx / 4, (baseY + 150) / 4, { yaw: 0.4, vs: 5, pitch: 0.36 }, 4);
  }
  label(m.name, cx, baseY + 430, 15, '#FF77A8');
  label(m.role, cx, baseY + 456, 9, '#C2C3C7');
});

label('tools/mascot-catalog.mjs', W / 2, H - 30, 10, '#83769C');

fs.writeFileSync(path.join(OUT, 'catalog.png'), canvas.toBuffer('image/png'));
console.log('каталог: ' + path.join(OUT, 'catalog.png'));
