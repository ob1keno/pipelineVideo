// График акций для роликов: рисует PNG 1080×1920 по данным JSON, без внешних сервисов.
//
// usage:
//   node tools/chart.mjs --data reels/025-nvidia/nvda.json --out reels/025-nvidia/shots/chart.png \
//        --marks "2026-11-12:ушёл,2026-11-20:дно,2026-11-23:вернулся" --label NVDA
//
// данные: { "symbol": "NVDA", "rows": [{ "date": "2026-11-23", "close": 165.01 }, ...] }
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const W = 1080, H = 1920;

for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  try { GlobalFonts.registerFromPath(path.join(dir, 'segoeuib.ttf'), 'SegoeUIBlack'); } catch {}
  try { GlobalFonts.registerFromPath(path.join(dir, 'segoeuib.ttf'), 'SegoeUI'); } catch {}
  try { GlobalFonts.registerFromPath(path.join(dir, 'segoeui.ttf'), 'SegoeUI'); } catch {}
}
const UI = '"Segoe UI", Arial, sans-serif';
const HEAVY = '"Segoe UI Black", "Arial Black", Arial, sans-serif';

const dataPath = arg('--data');
const outPath = arg('--out');
if (!dataPath || !outPath) {
  console.error('usage: node tools/chart.mjs --data <json> --out <png> [--marks "date:label,..."] [--label NVDA]');
  process.exit(2);
}

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const rows = data.rows.filter(r => typeof r.close === 'number');
const label = arg('--label', data.symbol || '');
const marks = (arg('--marks', '') || '').split(',').filter(Boolean).map(s => {
  const i = s.lastIndexOf(':');
  return { date: s.slice(0, i).trim(), text: s.slice(i + 1).trim() };
});

// рамка графика внутри кадра, с полями под подпись сверху и снизу
const X0 = 90, X1 = W - 90;
const Y0 = 800, Y1 = 1440;

const vals = rows.map(r => r.close);
const min = Math.min(...vals), max = Math.max(...vals);
const pad = (max - min) * 0.12 || 1;
const lo = min - pad, hi = max + pad;
const px = i => X0 + (i / Math.max(1, rows.length - 1)) * (X1 - X0);
const py = v => Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0);

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

// фон
const bg = ctx.createLinearGradient(0, 0, 0, H);
bg.addColorStop(0, '#0d1017');
bg.addColorStop(0.55, '#0a0c12');
bg.addColorStop(1, '#05060a');
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

// сетка и подписи по горизонтали
ctx.textBaseline = 'middle';
ctx.font = `500 26px ${UI}`;
for (let k = 0; k <= 4; k++) {
  const v = lo + ((hi - lo) * k) / 4;
  const y = py(v);
  ctx.strokeStyle = 'rgba(255,255,255,.07)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X0, y); ctx.lineTo(X1, y); ctx.stroke();
  ctx.fillStyle = 'rgba(200,205,215,.45)';
  ctx.textAlign = 'right';
  ctx.fillText(v.toFixed(1), X0 - 16, y);
}

// площадь под линией
const area = ctx.createLinearGradient(0, Y0, 0, Y1);
area.addColorStop(0, 'rgba(255,196,90,.34)');
area.addColorStop(1, 'rgba(255,196,90,0)');
ctx.beginPath();
ctx.moveTo(px(0), py(rows[0].close));
rows.forEach((r, i) => ctx.lineTo(px(i), py(r.close)));
ctx.lineTo(px(rows.length - 1), Y1);
ctx.lineTo(px(0), Y1);
ctx.closePath();
ctx.fillStyle = area;
ctx.fill();

// линия
ctx.beginPath();
rows.forEach((r, i) => (i ? ctx.lineTo(px(i), py(r.close)) : ctx.moveTo(px(i), py(r.close))));
ctx.strokeStyle = '#ffc45a';
ctx.lineWidth = 7;
ctx.lineJoin = 'round';
ctx.lineCap = 'round';
ctx.stroke();

// дата по оси X: первая, три равных промежутка, последняя
ctx.textAlign = 'center';
ctx.font = `500 24px ${UI}`;
let lastLabelX = -1e9;
rows.forEach((r, i) => {
  const step = Math.max(1, Math.floor((rows.length - 1) / 3));
  if (i % step !== 0 && i !== rows.length - 1) return;
  if (px(i) - lastLabelX < 130) return;   // вплотную к прошлой подписи не рисуем
  lastLabelX = px(i);
  const [, m, d] = r.date.split('-');
  ctx.fillStyle = 'rgba(200,205,215,.45)';
  ctx.fillText(`${d}.${m}`, px(i), Y1 + 44);
});

// метки событий
const legend = [];
marks.forEach((m, k) => {
  const i = rows.findIndex(r => r.date === m.date);
  if (i < 0) return;
  const x = px(i), y = py(rows[i].close);
  ctx.strokeStyle = 'rgba(255,255,255,.28)';
  ctx.setLineDash([8, 10]);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, Y0 - 40); ctx.lineTo(x, Y1); ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#05060a';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffc45a';
  ctx.stroke();

  ctx.font = `700 30px ${UI}`;
  const tw = ctx.measureText(m.text).width;
  const padX = 22, bh = 62;
  // подпись не у точки (справа места нет и плашки наезжают), а отдельной легендой ниже графика
  legend.push({ text: m.text, date: m.date });
});

// легенда под графиком: у правого края подписи наезжали друг на друга
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
legend.forEach((item, i) => {
  const y = 600 + i * 54;
  const [, mm, dd] = item.date.split('-');
  ctx.beginPath();
  ctx.arc(X0 + 10, y, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffc45a';
  ctx.fill();
  ctx.font = `600 30px ${UI}`;
  ctx.fillStyle = '#f5f2ea';
  ctx.fillText(item.text, X0 + 36, y);
  const w = ctx.measureText(item.text).width;
  ctx.font = `500 28px ${UI}`;
  ctx.fillStyle = 'rgba(200,205,215,.55)';
  ctx.fillText(`${dd}.${mm}`, X0 + 52 + w, y);
});

// шапка
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
ctx.font = `800 64px ${HEAVY}`;
ctx.fillStyle = '#f5f2ea';
ctx.fillText(label, X0, 470);

// итоговое изменение за период
const first = rows[0].close, last = rows[rows.length - 1].close;
const prev = rows.length > 1 ? rows[rows.length - 2].close : first;
const change = ((last - prev) / prev) * 100;   // реакция рынка за день, а не итог периода
ctx.textAlign = 'right';
ctx.font = `800 58px ${HEAVY}`;
ctx.fillStyle = change >= 0 ? '#7cf3c1' : '#ff8f8f';
ctx.fillText(`${change >= 0 ? '+' : ''}${change.toFixed(0)}%`, X1, 462);
ctx.font = `500 26px ${UI}`;
ctx.fillStyle = 'rgba(200,205,215,.5)';
ctx.fillText('за день', X1, 510);

fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
console.log(`chart: ${outPath} · ${rows.length} точек · ${first} → ${last} · за последний день ${change.toFixed(1)}%`);

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
