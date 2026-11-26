#!/usr/bin/env node
// Создаёт новую пиксельную сцену из шаблона: папку, scene.mjs и script.json.
//
//   node tools/new-reel.mjs 035-tema "Как ИИ отвечает"
//
// Что делает:
//   1. копирует reels/_template-pixel/scene.mjs в reels/035-tema/scene.mjs
//   2. подставляет номер и название в комментарий
//   3. создаёт script.json с пятью пустыми фразами и рабочими настройками
//   4. создаёт папку work/035

import fs from 'node:fs';
import path from 'node:path';

const [dir, ...titleParts] = process.argv.slice(2);
if (!dir) {
  console.error('нужно имя папки: node tools/new-reel.mjs 035-tema "Название"');
  process.exit(1);
}
const title = titleParts.join(' ') || 'Без названия';
const num = dir.split('-')[0];
const reelDir = path.join('reels', dir);
if (fs.existsSync(reelDir)) {
  console.error('папка уже есть:', reelDir);
  process.exit(1);
}
fs.mkdirSync(reelDir, { recursive: true });
fs.mkdirSync(path.join('work', num), { recursive: true });

// сцена из шаблона
const tpl = fs.readFileSync('reels/_template-pixel/scene.mjs', 'utf8');
const scene = tpl
  .replace('// ИИ на практике · NNN · «НАЗВАНИЕ»', `// ИИ на практике · ${num} · «${title}»`)
  .replace("//   1. node tools/new-reel.mjs 035-tema \"Название\"", `//   1. сцена создана из шаблона (${dir})`);
fs.writeFileSync(path.join(reelDir, 'scene.mjs'), scene, 'utf8');

// скрипт озвучки: пять фраз под структуру шаблона
const script = {
  header: 'ИИ на практике',
  ctaTitle: 'Подпишись',
  ctaLink: 't.me/your_brand',
  speed: 1.02,
  gap: 0.3,
  pitch: 0.94,
  bpm: 96,
  notes: `${num} — ${title}. Создано из шаблона.`,
  lines: [
    { id: 'hook', text: '...' },
    { id: 'problem', text: '...' },
    { id: 'fix', text: '...' },
    { id: 'result', text: '...' },
    { id: 'cta', text: '...' },
  ],
};
fs.writeFileSync(path.join(reelDir, 'script.json'), JSON.stringify(script, null, 2) + '\n', 'utf8');

// заметка, что делать дальше
fs.writeFileSync(path.join(reelDir, 'TODO.md'),
  `# ${num} · ${title}

1. Вписать тексты в \`script.json\`.
2. Озвучить:
   \`\`\`
   node tools/tts.mjs --model-dir models/vits-piper-ru_RU-dmitri-medium --script reels/${dir}/script.json --out-dir work/${num}/voice
   \`\`\`
3. Посмотреть длины в \`work/${num}/voice/timings.json\` и поправить \`SCENES\` в \`scene.mjs\`.
4. Заменить заглушки в сценах (ЗАГОЛОВОК, ПЕРВОЕ ДЕЙСТВИЕ и т.д.).
5. Отрендерить:
   \`\`\`
   node tools/render.mjs --scene reels/${dir}/scene.mjs --fonts assets/fonts \\
        --voice work/${num}/voice/voice.wav --music work/${num}/music.wav \\
        --out work/${num}/final.mp4 --stills 1,3,6
   \`\`\`
6. Проверить кадры, потом публиковать в \`out/\`.
`, 'utf8');

console.log(`создано: ${reelDir}/scene.mjs, script.json, TODO.md`);
console.log(`папка сборки: work/${num}/`);
console.log('дальше: вписать тексты в script.json и запустить tts');
