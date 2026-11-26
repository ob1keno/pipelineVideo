// Phase 0b probe: can we rasterize frames in-process (no browser, no child-process pipes)?
// Draws the same kind of scene as smoke.html, but with Skia via @napi-rs/canvas.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] || 'frames';
fs.mkdirSync(outDir, { recursive: true });

const FONT_CANDIDATES = [
  'C:/Windows/Fonts/segoeui.ttf',
  'C:/Windows/Fonts/segoeuib.ttf',
  'C:/Windows/Fonts/arial.ttf',
  'C:/Windows/Fonts/arialbd.ttf',
  'C:/Windows/Fonts/consola.ttf',
];
let registered = 0;
for (const p of FONT_CANDIDATES) {
  if (!fs.existsSync(p)) continue;
  try { GlobalFonts.registerFromPath(p); registered++; } catch (e) { console.log('register failed', p, e.message); }
}
console.log('fonts registered:', registered, '| families:', GlobalFonts.families.length);

const W = 1080, H = 1920, FPS = 30, DUR = 2;
const cv = createCanvas(W, H);
const ctx = cv.getContext('2d');

const FONT = '"Segoe UI", Arial, sans-serif';
const FG = '#f2f4f8', ACC = '#7cf3c1', ACC2 = '#ffd166', DIM = '#5b6377';
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeOutCubic = v => 1 - Math.pow(1 - v, 3);
const easeOutExpo = v => v >= 1 ? 1 : 1 - Math.pow(2, -10 * v);

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const ITEMS = ['промпт', 'код', 'кадры → mp4'];

function draw(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0e1119');
  g.addColorStop(1, '#07080c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const p1 = seg(t, 0.05, 1.1);
  if (p1 > 0) {
    const s = 0.88 + 0.12 * easeOutCubic(p1);
    ctx.save();
    ctx.translate(W / 2, 520);
    ctx.scale(s, s);
    ctx.globalAlpha = clamp01(p1 * 2.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = FG;
    ctx.font = '800 108px ' + FONT;
    ctx.fillText('МОУШН', 0, -66);
    ctx.fillStyle = ACC;
    ctx.fillText('ИЗ КОДА', 0, 54);
    ctx.restore();
    const uw = easeOutCubic(seg(t, 0.5, 1.1)) * 540;
    ctx.fillStyle = ACC;
    ctx.fillRect(W / 2 - uw / 2, 656, uw, 10);
  }

  for (let i = 0; i < ITEMS.length; i++) {
    const p = seg(t, 0.9 + i * 0.28, 1.25 + i * 0.28);
    if (p <= 0) continue;
    const e = easeOutCubic(p);
    const y = 880 + i * 160;
    ctx.save();
    ctx.globalAlpha = e;
    ctx.translate((1 - e) * 90, 0);
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    roundRect(ctx, 120, y, W - 240, 128, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 2;
    roundRect(ctx, 120, y, W - 240, 128, 28);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ACC2;
    ctx.font = '700 52px ' + FONT;
    ctx.fillText(String(i + 1).padStart(2, '0'), 168, y + 64);
    ctx.fillStyle = FG;
    ctx.font = '600 60px ' + FONT;
    ctx.fillText(ITEMS[i], 276, y + 64);
    ctx.restore();
  }

  const p3 = seg(t, 1.5, 1.9);
  if (p3 > 0) {
    ctx.save();
    ctx.globalAlpha = easeOutExpo(p3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DIM;
    ctx.font = '500 46px ' + FONT;
    ctx.fillText('Skia в Node · без браузера', W / 2, 1440);
    ctx.restore();
  }
}

draw(Number(process.env.STILL_T || 1.0));
if (process.env.STILL_T !== undefined) {
  fs.writeFileSync(path.join(outDir, 'still.png'), cv.toBuffer('image/png'));
  console.log('still written for t=' + process.env.STILL_T);
  process.exit(0);
}

const total = FPS * DUR;
const t0 = Date.now();
for (let i = 0; i < total; i++) {
  draw(i / FPS);
  fs.writeFileSync(path.join(outDir, 'f' + String(i).padStart(5, '0') + '.png'), cv.toBuffer('image/png'));
}
const el = (Date.now() - t0) / 1000;
console.log(`frames ${total} in ${el.toFixed(1)}s = ${(total / el).toFixed(1)} fps (draw + PNG write)`);
