// Стена кода: визуал для историй про большие объёмы («17 миллионов строк»).
// Синтетическая картинка, а не скриншот чужого файла: безопасно и всегда в нужном разрешении.
//
// usage: node tools/codewall.mjs --out reels/029-riemann/shots/05-code.jpg [--seed 7] [--title "Lean"]
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);
const out = arg('--out');
if (!out) { console.error('usage: node tools/codewall.mjs --out <png|jpg>'); process.exit(2); }

for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  try { GlobalFonts.registerFromPath(path.join(dir, 'consola.ttf'), 'Code'); } catch {}
  try { GlobalFonts.registerFromPath(path.join(dir, 'consolab.ttf'), 'CodeBold'); } catch {}
}

const W = 1080, H = 1920;
const seed = Number(arg('--seed', '7'));
let s = seed;
const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

const bg = ctx.createLinearGradient(0, 0, 0, H);
bg.addColorStop(0, '#070a0f');
bg.addColorStop(0.5, '#05070b');
bg.addColorStop(1, '#03040a');
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

const words = ['lemma', 'theorem', 'have', 'exact', 'obtain', 'by', 'rw', 'simp', 'norm_num',
  'apply', 'intro', 'cases', 'induct', 'refine', 'set_option', 'unfold', 'calc', 'let',
  'zfc', 'zeta', 'LFunction', 'Dirichlet', 'Weil', 'noncomputable', 'instance', 'deriv',
  'continuous', 'differentiable', 'integral', 'sum', 'eigenvalue'];
const tokens = ['h₁', 'h₂', 'hψ', 'ε', 'δ', 'α', 'β', 'θ', 'f', 'g', 'ρ', 'χ', 'Λ', 'μ', 'ζ', 'π'];

let y = 60;
const lineH = 34;
while (y < H - 40) {
  let x = 56;
  const depth = 1 + Math.floor(rnd() * 2);
  ctx.font = `26px Code`;
  ctx.fillStyle = 'rgba(120,160,255,.22)';
  const indent = '  '.repeat(depth);
  ctx.fillText(indent, x, y);
  x += ctx.measureText(indent).width;

  const parts = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < parts && x < W - 120; i++) {
    const pick = rnd();
    let text, color;
    if (pick < 0.42) { text = words[Math.floor(rnd() * words.length)]; color = 'rgba(126,231,255,.55)'; }
    else if (pick < 0.72) { text = tokens[Math.floor(rnd() * tokens.length)] + (rnd() < 0.5 ? String(Math.floor(rnd() * 99)) : ''); color = 'rgba(200,214,255,.42)'; }
    else { text = '0x' + Math.floor(rnd() * 1e8).toString(16); color = 'rgba(140,255,190,.35)'; }
    ctx.font = `26px Code`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    x += ctx.measureText(text).width + 18;
  }

  // режим «срыва»: короткие строки с замаскированным матом, как в трассах рассуждений
  if (flag('--curse') && rnd() < 0.18) {
    const bursts = ['f*** f*** f***', 'f*** again', '***', 'why is this failing', 'f*** f***'];
    ctx.font = `600 30px CodeBold`;
    ctx.fillStyle = 'rgba(255,120,90,.85)';
    ctx.fillText(bursts[Math.floor(rnd() * bursts.length)], 56 + rnd() * 260, y);
    y += lineH;
  }

  // редкие вспышки: строка длиннее обычной
  if (rnd() < 0.12) {
    ctx.fillStyle = 'rgba(255,196,90,.5)';
    ctx.fillText('-- ' + ['checked', 'QED', 'sorry-free', 'verified'][Math.floor(rnd() * 4)], x + 10, y);
  }
  y += lineH;
}

// затемнение по краям, чтобы текст поверх читался
const top = ctx.createLinearGradient(0, 0, 0, 700);
top.addColorStop(0, 'rgba(4,6,10,.97)');
top.addColorStop(1, 'rgba(4,6,10,0)');
ctx.fillStyle = top;
ctx.fillRect(0, 0, W, 700);

const bot = ctx.createLinearGradient(0, H - 900, 0, H);
bot.addColorStop(0, 'rgba(4,6,10,0)');
bot.addColorStop(1, 'rgba(4,6,10,.96)');
ctx.fillStyle = bot;
ctx.fillRect(0, H - 900, W, 900);

const isJpg = out.toLowerCase().endsWith('.jpg');
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, isJpg ? canvas.toBuffer('image/jpeg', 92) : canvas.toBuffer('image/png'));
console.log(`codewall: ${out}`);
