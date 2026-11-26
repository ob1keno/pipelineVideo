#!/usr/bin/env node
// Собирает папку передачи: только то, что нужно другому агенту.
//   node tools/pack-handoff.mjs [--out handoff] [--zip]
//
// Копирует ядро конвейера без секретов, node_modules, моделей и готовых роликов.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const OUT = arg('out', 'handoff');
const makeZip = args.includes('--zip');

const ROOT = process.cwd();
if (!fs.existsSync('tools/pixel-lib.mjs')) {
  console.error('запускать из корня ai-reels');
  process.exit(1);
}

// что копируем: [путь, рекурсивно?, фильтр]
const ITEMS = [
  ['tools', true],
  ['reels/_template-pixel', true],
  ['reels/040-sycophancy-waves', true],
  ['reels/043-sycophancy-alt2', true],
  ['design-kits/mascot-alt', true, (f) => !f.endsWith('.zip')],
  ['assets/fonts', true, (f) => /\.(ttf|otf)$/i.test(f)],
  ['assets/sfx', true],
  ['assets/sprites', true],
  ['assets/waves', true],
  ['assets/refs', true, (f) => /\.(png|jpg)$/i.test(f) && !f.includes('-1x')],
  ['out/covers', true, (f) => /\.png$/.test(f)],
  ['DESIGN-KIT.md', false],
  ['README.md', false],
  ['HANDOFF.md', false],
  ['TOPICS.md', false],
  ['TEXTS.md', false],
  ['NEXT-SESSION.md', false],
  ['package.json', false],
];

// что никогда не попадает
const DENY = [/\.env/, /node_modules/, /\.git\//, /\.npm-cache/, /models\//, /^work\//, /^out\/044/];

function copyItem(rel, recursive, filter) {
  const src = path.join(ROOT, rel);
  if (!fs.existsSync(src)) { console.log('  нет:', rel); return 0; }
  let n = 0;
  const walk = (from, to) => {
    const st = fs.statSync(from);
    if (st.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      for (const e of fs.readdirSync(from)) {
        const f = path.join(from, e);
        const t = path.join(to, e);
        if (DENY.some(r => r.test(f.replace(/\\/g, '/')))) continue;
        if (filter && !filter(e)) continue;
        if (!recursive) continue;
        walk(f, t);
      }
    } else {
      if (filter && !filter(from)) return;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      n++;
    }
  };
  walk(src, path.join(ROOT, OUT, rel));
  return n;
}

fs.rmSync(path.join(ROOT, OUT), { recursive: true, force: true });
fs.mkdirSync(path.join(ROOT, OUT), { recursive: true });

let total = 0;
for (const [rel, rec, filter] of ITEMS) {
  const n = copyItem(rel, rec, filter);
  total += n;
  console.log(`  ${rel.padEnd(34)} ${n} файлов`);
}

// манифест
const manifest = {
  packedAt: new Date().toISOString(),
  files: total,
  node: process.version,
  note: 'Секреты (.env.local), модели, node_modules и готовые ролики не входят.',
};
fs.writeFileSync(path.join(ROOT, OUT, 'PACK-MANIFEST.json'), JSON.stringify(manifest, null, 2), 'utf8');

console.log(`\nвсего файлов: ${total}`);
console.log(`папка: ${OUT}/`);

if (makeZip) {
  const zip = `${OUT}.zip`;
  try {
    execFileSync('powershell', ['-NoProfile', '-Command',
      `Compress-Archive -Path '${OUT}/*' -DestinationPath '${zip}' -Force`], { stdio: 'ignore' });
    const size = fs.statSync(zip).size;
    console.log(`архив: ${zip}  ${(size / 1024 / 1024).toFixed(1)} МБ`);
  } catch (e) {
    console.log('zip не создан:', e.message.slice(0, 80));
  }
}
