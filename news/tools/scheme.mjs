// Простые схемы для объясняющих роликов: рисуем сами, вместо стоковых картинок.
//
// usage:
//   node tools/scheme.mjs --kind pnp  --out reels/001-demo/shots/02-scheme.png
//   node tools/scheme.mjs --kind lock --out reels/001-demo/shots/03-lock.png
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  try { GlobalFonts.registerFromPath(path.join(dir, 'segoeuib.ttf'), 'Bold'); } catch {}
  try { GlobalFonts.registerFromPath(path.join(dir, 'segoeui.ttf'), 'UI'); } catch {}
}
const UI = '"UI", "Segoe UI", Arial, sans-serif';
const BOLD = '"Bold", "Segoe UI", Arial, sans-serif';

const W = 1080, H = 1920;
const out = arg('--out', 'out/scheme.png');
const kind = arg('--kind', 'pnp');

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

const bg = ctx.createRadialGradient(W / 2, H * 0.45, 120, W / 2, H * 0.45, 1150);
bg.addColorStop(0, '#101823');
bg.addColorStop(1, '#05070c');
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

const gold = '#ffc45a', blue = '#7fc8ff', green = '#7cf3c1', dim = 'rgba(200,214,235,.55)';

function round(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(s, x, y, size, color, weight = 700, align = 'center') {
  ctx.font = `${weight} ${size}px ${weight >= 700 ? BOLD : UI}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

if (kind === 'pnp') {
  // два класса задач: слева решают быстро, справа только проверяют
  const boxW = 820, boxH = 300, x = (W - boxW) / 2;

  round(x, 380, boxW, boxH, 40);
  ctx.fillStyle = 'rgba(124,243,193,.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,243,193,.65)';
  ctx.lineWidth = 4;
  ctx.stroke();
  text('P', x + 90, 530, 120, green);
  text('решает быстро', x + 250, 500, 46, '#eaf6f1', 600, 'left');
  text('ответ знает машина', x + 250, 560, 38, 'rgba(234,246,241,.6)', 500, 'left');

  round(x, 780, boxW, boxH, 40);
  ctx.fillStyle = 'rgba(255,196,90,.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,90,.7)';
  ctx.lineWidth = 4;
  ctx.stroke();
  text('NP', x + 100, 930, 120, gold);
  text('проверяет быстро', x + 270, 900, 46, '#fdf6e9', 600, 'left');
  text('а решает, может, и нет', x + 270, 960, 38, 'rgba(253,246,233,.6)', 500, 'left');

  // стрелка вопроса
  ctx.strokeStyle = dim;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(W / 2, 700);
  ctx.lineTo(W / 2, 760);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 22, 738);
  ctx.lineTo(W / 2, 770);
  ctx.lineTo(W / 2 + 22, 738);
  ctx.stroke();

  text('если проверить легко,', W / 2, 1180, 52, '#f3f6fa', 600);
  text('то решить тоже легко?', W / 2, 1260, 62, gold);
  text('никто не знает', W / 2, 1360, 44, dim, 500);
}

if (kind === 'lock') {
  // замок и ключ: подпись к кадру про пароли
  const cx = W / 2, top = 520;

  ctx.strokeStyle = gold;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(cx, top + 120, 120, Math.PI, 0);
  ctx.stroke();

  round(cx - 180, top + 110, 360, 300, 36);
  ctx.fillStyle = 'rgba(255,196,90,.14)';
  ctx.fill();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, top + 240, 34, 0, Math.PI * 2);
  ctx.fillStyle = gold;
  ctx.fill();
  round(cx - 12, top + 250, 24, 90, 12);
  ctx.fill();

  // ключ
  ctx.strokeStyle = 'rgba(200,214,235,.75)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx + 380, top + 620, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 340, top + 620);
  ctx.lineTo(cx - 120, top + 620);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 60, top + 620);
  ctx.lineTo(cx - 60, top + 700);
  ctx.moveTo(cx - 140, top + 620);
  ctx.lineTo(cx - 140, top + 690);
  ctx.stroke();

  text('на этом держатся', W / 2, 1420, 52, '#eef3f9', 600);
  text('пароли и банки', W / 2, 1500, 62, gold);
}

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, canvas.toBuffer('image/png'));
console.log(`scheme: ${kind} → ${out}`);
