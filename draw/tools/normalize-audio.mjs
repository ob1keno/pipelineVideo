// Привести ГОТОВЫЙ ролик к общему стандарту: громкость −14 LUFS и метаданные цвета bt709/tv,
// не перекодируя видео (-c:v copy). Нужно для файлов, собранных до того, как render.mjs научился
// писать range=tv и двухпроходный loudnorm: иначе в ленте ролики отличаются по яркости и громкости.
//
// usage: node tools/normalize-audio.mjs --in out/001-cinematic.mp4 [--out out/fixed.mp4]
//        [--target -14] [--tp -1.5] [--lra 11]
//
// Громкость считается в два прохода: сначала измеряем логом loudnorm (JSON в файл, потому что
// piped stdio в песочнице запрещён), затем применяем измеренные значения линейно и добираем
// остаток с лимитером — ровно так же, как это делает render.mjs при рендере.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const inPath = arg('--in');
if (!inPath) { console.error('нужен --in <файл>'); process.exit(1); }
const target = Number(arg('--target', '-14'));
const tp = Number(arg('--tp', '-1.5'));
const lra = Number(arg('--lra', '11'));
const outPath = arg('--out', inPath.replace(/\.mp4$/i, '') + '-norm.mp4');

const run = (args, logFile) => new Promise((resolve, reject) => {
  const fd = logFile ? fs.openSync(logFile, 'w') : 'ignore';
  let p;
  try { p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', fd] }); }
  catch (e) { if (logFile) fs.closeSync(fd); reject(e); return; }
  p.on('error', e => { if (logFile) fs.closeSync(fd); reject(e); });
  p.on('close', code => { if (logFile) fs.closeSync(fd); resolve(code); });
});

const logFile = path.join('work', '.normalize-log.txt');
fs.mkdirSync('work', { recursive: true });

// 1. измерение
await run(['-hide_banner', '-nostats', '-i', inPath,
  '-af', `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:print_format=json`, '-f', 'null', '-'], logFile);
const txt = fs.readFileSync(logFile, 'utf8');
const m = txt.match(/\{[\s\S]*"target_offset"[\s\S]*\}/);
if (!m) { console.error('не удалось измерить громкость'); process.exit(1); }
const j = JSON.parse(m[0]);
console.log(`измерено: I=${j.input_i} LUFS, TP=${j.input_tp}, LRA=${j.input_lra} → цель ${target}`);

const measured = `:linear=true:measured_I=${j.input_i}:measured_TP=${j.input_tp}` +
  `:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}`;

// 2. контрольный замер результата нормализации (без видео, только аудио)
await run(['-hide_banner', '-nostats', '-i', inPath,
  '-af', `loudnorm=I=${target}:TP=${tp}:LRA=${lra}${measured},ebur128=peak=true`, '-f', 'null', '-'], logFile);
const after = fs.readFileSync(logFile, 'utf8');
const aI = (after.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g) || []).pop();
const afterI = aI ? Number(aI.match(/-?\d+(?:\.\d+)?/)[0]) : null;
let makeup = 0;
if (afterI !== null && Math.abs(target - afterI) > 0.3) makeup = Math.min(Math.max(target - afterI, 0), 6);
console.log(`после нормализации: ${afterI} LUFS${makeup > 0.05 ? ` → добираю ${makeup.toFixed(2)} дБ с лимитером` : ''}`);

// 3. применение: видео копируется, аудио перекодируется
const lim = (10 ** ((tp - 0.5) / 20)).toFixed(4);
const chain = `loudnorm=I=${target}:TP=${tp}:LRA=${lra}${measured}` +
  (makeup > 0.05 ? `,volume=${makeup.toFixed(2)}dB,alimiter=level_in=1:level_out=1:limit=${lim}:attack=1:release=40:level=disabled` : '');
const code = await run(['-y', '-v', 'error', '-i', inPath,
  '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
  '-af', chain, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
  '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-movflags', '+faststart', outPath]);
fs.rmSync(logFile, { force: true });
if (code !== 0) { console.error('ffmpeg вернул ошибку'); process.exit(1); }
console.log(`готово: ${outPath}`);
