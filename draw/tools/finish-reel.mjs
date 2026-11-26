// Финальный прогон ролика одной командой: запись заказчика → проверка распознаванием → музыка →
// тайминги в папку ролика (со сверкой хеша) → рендер → что смотреть.
//
// Зачем: при финале пять шагов делались руками, и каждый из них уже один раз ломался —
// забытая копия timings.json (в 003 лежали три разных файла), BPM, разошедшийся с музыкой,
// проверка озвучки, запущенная после рендера вместо «до», перезапись занятого out/*.mp4.
// Здесь порядок жёстко зашит, а расхождение текста останавливает прогон до рендера.
//
// usage:
//   node tools/finish-reel.mjs --reel reels/005-context --in <папка с 01…06 | один файл>
//        [--draft] [--skip-import] [--force] [--no-check]
//
//   --draft         черновой рендер (половинный размер, jpeg) для быстрой проверки порядка
//   --skip-import   не импортировать заново: взять уже готовую work/<ролик>/customer-voice
//   --force         передать в render.mjs: рендерить вопреки отрицательному вердикту
//   --no-check      передать в voice-import: импорт без проверки (тогда он не подтверждён)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = n => process.argv.includes(n);

const reelDir = arg('--reel');
const inPath = arg('--in');
const draft = flag('--draft');
const skipImport = flag('--skip-import');
if (!reelDir) {
  console.error('usage: node tools/finish-reel.mjs --reel reels/NNN-имя --in <папка|файл> [--draft] [--skip-import] [--force] [--no-check]');
  process.exit(1);
}
const reelAbs = path.resolve(reelDir);
const slug = path.basename(reelAbs);
const scriptPath = path.join(reelAbs, 'script.json');
const scenePath = path.join(reelAbs, 'scene.mjs');
for (const f of [scriptPath, scenePath]) {
  if (!fs.existsSync(f)) { console.error('нет файла: ' + f); process.exit(1); }
}
if (!skipImport && !inPath) { console.error('нужен --in <папка|файл> (или --skip-import)'); process.exit(1); }

const spec = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const bpm = Number(spec.bpm || arg('--bpm', '84'));
const workDir = path.join('work', slug, 'customer-voice');
const musicPath = path.join('work', slug, 'customer-music.wav');
const outPath = draft ? path.join('out', slug + '-draft.mp4') : path.join('out', slug + '.mp4');
const sheetPath = outPath.replace(/\.mp4$/, '-sheet.png');

console.log(`=== ${slug}: BPM ${bpm}, ${draft ? 'черновой' : 'ФИНАЛЬНЫЙ'} прогон ===`);

function run(cmd, argv, env) {
  return new Promise(resolve => {
    let p;
    try { p = spawn(cmd, argv, { stdio: 'inherit', env: { ...process.env, ...(env || {}) } }); }
    catch (e) { console.error(cmd + ': ' + e.message); resolve(-1); return; }
    p.on('error', e => { console.error(cmd + ': ' + e.message); resolve(-1); });
    p.on('close', c => resolve(c));
  });
}
const node = process.execPath;
const tool = n => fileURLToPath(new URL('./' + n, import.meta.url));

// 1. Импорт записи + проверка распознаванием (внутри voice-import).
if (!skipImport) {
  const argv = [tool('voice-import.mjs'), '--in', inPath, '--script', scriptPath, '--out-dir', workDir];
  if (flag('--no-check')) argv.push('--no-check');
  console.log('\n[1/4] импорт записи и проверка слов');
  const code = await run(node, argv);
  if (code === 2) { console.error('\nОСТАНОВ: запись не совпадает со сценарием — рендер не запускаю.'); process.exit(2); }
  if (code !== 0) { console.error('\nОСТАНОВ: импорт не выполнился (код ' + code + ').'); process.exit(1); }
} else {
  console.log('\n[1/4] импорт пропущен (--skip-import): беру ' + workDir);
}

// 2. Длительность и музыка под неё — BPM из script.json, тот же, что читает сцена.
const timingsPath = path.join(workDir, 'timings.json');
if (!fs.existsSync(timingsPath)) { console.error('нет ' + timingsPath); process.exit(1); }
const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
const duration = Number(timings.duration || 20);
console.log(`\n[2/4] музыка: ${(duration + 0.5).toFixed(1)} с @ ${bpm} BPM`);
{
  const code = await run(node, [tool('music.mjs'), '--out', musicPath, '--duration', (duration + 0.5).toFixed(1), '--bpm', String(bpm)]);
  if (code !== 0) { console.error('ОСТАНОВ: музыка не собралась.'); process.exit(1); }
}

// 3. Тайминги в папку ролика: сцена берёт оттуда DURATION, поэтому копия обязана совпадать.
const reelTimings = path.join(reelAbs, 'timings.json');
fs.copyFileSync(timingsPath, reelTimings);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const same = sha(timingsPath) === sha(reelTimings);
console.log(`\n[3/4] тайминги скопированы в ${reelTimings}`);
console.log(`      хеши ${same ? 'совпадают' : 'НЕ СОВПАДАЮТ — проверьте копию!'} (${sha(reelTimings).slice(0, 12)}…)`);
if (timings.verify) {
  console.log(`      вердикт: ${timings.verify.ok ? 'запись совпадает со сценарием' : 'НЕ СОВПАДАЕТ'} ` +
    `(сходство ${(timings.verify.similarity * 100).toFixed(1)}%)`);
} else {
  console.log('      ВНИМАНИЕ: в таймингах нет вердикта — запись распознаванием не проверялась');
}
if (timings.wordTimings === 'measured') console.log('      границы слов: измерены по звуку');

// 4. Рендер. REEL_BPM передаём из script.json, чтобы пульс и музыка были из одного источника.
console.log(`\n[4/4] рендер → ${outPath}`);
{
  const argv = [tool('render.mjs'), '--scene', scenePath, '--out', outPath,
    '--voice', path.join(workDir, 'voice.wav'), '--music', musicPath,
    '--timings', timingsPath, '--frames', 'jpeg', '--sheet', sheetPath];
  if (draft) argv.push('--draft');
  if (flag('--force')) argv.push('--force');
  const code = await run(node, argv, { REEL_BPM: String(bpm) });
  if (code !== 0) { console.error('\nРендер не завершился (код ' + code + '). Если ffmpeg не увидел кадры — просто повторите.'); process.exit(1); }
}

console.log('\n=== готово ===');
console.log('смотреть: ' + sheetPath + (draft ? '  (это ЧЕРНОВИК: половинный размер)' : ''));
if (!draft) console.log('файл для загрузки: ' + outPath);
console.log('осталось: обложка (ffmpeg из still), описание — ' + path.join(reelDir, 'description.md') +
  ', уникальная инвайт-ссылка в ctaLink и в skill/ig-reel/tg-links.md');
