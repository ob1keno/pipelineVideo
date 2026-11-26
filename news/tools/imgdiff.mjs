// Compare two frames: used to prove the loop seam (first frame vs last frame) is invisible.
// usage: node tools/imgdiff.mjs a.png b.png
import fs from 'node:fs';
import { loadImage, createCanvas } from '@napi-rs/canvas';

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error('usage: node tools/imgdiff.mjs a.png b.png');
  process.exit(1);
}
const ia = await loadImage(fs.readFileSync(a));
const ib = await loadImage(fs.readFileSync(b));
if (ia.width !== ib.width || ia.height !== ib.height) {
  console.log(`size mismatch: ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`);
  process.exit(1);
}
const cv = createCanvas(ia.width, ia.height);
const cx = cv.getContext('2d');
cx.drawImage(ia, 0, 0);
const da = cx.getImageData(0, 0, ia.width, ia.height).data;
cx.clearRect(0, 0, ia.width, ia.height);
cx.drawImage(ib, 0, 0);
const db = cx.getImageData(0, 0, ia.width, ia.height).data;

let sum = 0, max = 0, over8 = 0;
for (let i = 0; i < da.length; i += 4) {
  const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
  sum += d;
  if (d > max) max = d;
  if (d > 8) over8++;
}
const n = da.length / 4;
console.log(`mean abs diff ${(sum / n).toFixed(2)}/255   max ${max.toFixed(0)}   pixels over 8: ${(over8 / n * 100).toFixed(2)}%`);
