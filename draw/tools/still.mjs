// Render a single frame at an exact time — 2 s instead of a full 50 s render.
// usage: node tools/still.mjs --scene reels/001-cinematic/scene.mjs --at 1.9 --out out/f.png [--timings t.json] [--style paper]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const scenePath = arg('--scene');
if (!scenePath) {
  console.error('usage: node tools/still.mjs --scene <scene.mjs> --at <seconds> --out <file.png>');
  process.exit(1);
}
const at = Number(arg('--at', '0'));
const out = arg('--out', 'out/still.png');
const timingsPath = arg('--timings', null);
const style = arg('--style', 'dark-clean');

for (const dir of [arg('--fonts', 'assets/fonts'), 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf|ttc)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const scene = await import(pathToFileURL(path.resolve(scenePath)).href);
if (!scene.meta || typeof scene.draw !== 'function') {
  console.error('scene must export meta and draw');
  process.exit(1);
}
let timings = null;
if (timingsPath && fs.existsSync(timingsPath)) timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));

const { W, H, FPS, DURATION } = scene.meta;
const canvas = createCanvas(W, H);
scene.draw(canvas.getContext('2d'), at, { W, H, FPS, DURATION, timings, scale: 1, style });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(path.resolve(out), canvas.toBuffer('image/png'));
console.log(`still t=${at}s -> ${out}`);
