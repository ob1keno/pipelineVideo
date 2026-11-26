// Reel renderer: deterministic draw(t) -> PNG frames (Skia, in-process) -> H.264 via ffmpeg,
// plus a contact sheet for review. No browser: Chrome cannot launch in this sandbox.
//
// usage:
//   node tools/render.mjs --scene reels/001/scene.mjs --out out/001.mp4
//        [--voice work/voice/voice.wav] [--music work/music.wav] [--timings work/voice/timings.json]
//        [--scale 0.5] [--fps 30] [--crf 19] [--preset slow] [--draft] [--sheet out/001-sheet.png]
//        [--frames-dir .frames] [--keep-frames] [--from S] [--to S] [--force]
//        [--sheet-only]  — перерисовать только контактный лист (сцену не кодировать)
//
// If the timings carry a failing verdict from tools/voice-check.mjs (verify.ok = false), the render
// stops: captions taken from unchecked timings are how "титры и аудио разные" happened. --force overrides.
//
// scene module contract:
//   export const meta = { W, H, FPS, DURATION }
//   export function draw(ctx, t, env)   // pure function of t, no state from earlier frames
//   env = { W, H, FPS, DURATION, timings, scale }
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const flag = name => process.argv.includes(name);

const scenePath = arg('--scene');
const outPath = arg('--out', 'out/reel.mp4');
const voicePath = arg('--voice', null);
const musicPath = arg('--music', null);
const timingsPath = arg('--timings', null);
const draft = flag('--draft');
const scale = Number(arg('--scale', draft ? '0.5' : '1'));
const crf = arg('--crf', draft ? '23' : '19');
const preset = arg('--preset', draft ? 'veryfast' : 'slow');
const framesDirArg = arg('--frames-dir', '.frames');
const keepFrames = flag('--keep-frames');
const sheetPath = arg('--sheet', null);
const styleArg = arg('--style', 'dark-clean');
const frameFmt = arg('--frames', 'png');   // jpeg is ~3x faster to write
if (!scenePath) {
  console.error('usage: node tools/render.mjs --scene <scene.mjs> --out <out.mp4> [--voice wav] [--music wav] [--draft]');
  process.exit(1);
}

// --- fonts --------------------------------------------------------------------
const fontDirs = [arg('--fonts', 'assets/fonts'), 'C:/Windows/Fonts'];
let fontCount = 0;
for (const dir of fontDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf|ttc)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); fontCount++; } catch {}
  }
}

// --- scene --------------------------------------------------------------------
const scene = await import(pathToFileURL(path.resolve(scenePath)).href);
const meta = scene.meta;
const draw = scene.draw;
if (!meta || typeof draw !== 'function') {
  console.error('scene must export meta = {W,H,FPS,DURATION} and draw(ctx, t, env)');
  process.exit(1);
}
const FPS = Number(arg('--fps', String(meta.FPS)));
const W = meta.W, H = meta.H;
const from = Number(arg('--from', '0'));
const to = Number(arg('--to', String(meta.DURATION)));
const f0 = Math.round(from * FPS), f1 = Math.round(to * FPS), total = f1 - f0;

let timings = null;
if (timingsPath && fs.existsSync(timingsPath)) {
  timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
  // The captions are taken from the timings, so the only thing standing between the reel and
  // captions that disagree with the voice is this verdict, written by tools/voice-check.mjs.
  const v = timings.verify;
  if (v && v.ok === false) {
    console.error('');
    console.error('!!! ОЗВУЧКА НЕ СОВПАДАЕТ СО СЦЕНАРИЕМ — титры разойдутся с речью.');
    console.error(`!!! сходство ${(v.similarity * 100).toFixed(1)}%, проверено ${v.checkedAt} (${v.model})`);
    console.error('!!! подробности: ' + path.join(path.dirname(path.resolve(timingsPath)), 'voice-check.txt'));
    if (!flag('--force')) {
      console.error('!!! рендер остановлен. Перепроверить: node tools/voice-check.mjs --voice <запись> --script <script.json>');
      console.error('!!! если расхождение известно и допустимо — добавьте --force');
      process.exit(2);
    }
    console.error('!!! --force: рендерю вопреки расхождению');
  } else if (v && v.ok) {
    console.log(`озвучка проверена распознаванием: сходство ${(v.similarity * 100).toFixed(1)}% (${v.checkedAt})`);
  } else {
    console.log('! тайминги не проверены распознаванием — неизвестно, что в записи.');
    console.log('! проверка: node tools/voice-check.mjs --voice <запись> --script <script.json> --timings ' + timingsPath);
  }
}

const outW = Math.round(W * scale), outH = Math.round(H * scale);
const canvas = createCanvas(outW, outH);
const ctx = canvas.getContext('2d');
const env = { W, H, FPS, DURATION: meta.DURATION, timings, scale, style: styleArg };

// --- только контактный лист ---------------------------------------------------
// Перерисовать лист, не платя за 600 кадров и энкод: нужно после правки сцены (свет/постобработка).
if (flag('--sheet-only')) {
  makeSheet();
  process.exit(0);
}

// --- render frames ------------------------------------------------------------
const framesDir = path.resolve(framesDirArg);
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

// Дизеринг кадра (--dither [N]): шум ±1 уровень квантования, разрушающий ступени на тёмных
// градиентах. Замеры на реальном ролике (2 с, crf 19, preset slow):
//   без дизеринга           461 КБ   «сосед снизу того же цвета» 89.9%   полоса 238 px
//   шум ±1, меняется         499 КБ (+8%)                          80.1%   полоса 238 px
//   шум ±1, одинаковый       698 КБ (+51%)                         56.5%   полоса  59 px
//   шум ±1 блоками 2×2       660 КБ (+43%)                         69.5%   полоса  67 px
// Вывод: полосы видны глазом и после x264 усиливаются; убирает их только ОДИНАКОВЫЙ шум, и он
// стоит около половины битрейта. Поэтому по умолчанию выключен: включать точечно, когда фон
// статичен и ступени бросаются в глаза. Аргумент — размер блока шума (1 или 2).
const ditherArg = arg('--dither', null);
const ditherSize = ditherArg === null ? 0 : (Number(ditherArg) || 1);
function ditherFrame(c, w, h, block) {
  // c — уже контекст рисования (в кадре учитывается масштаб: читаем в координатах вывода)
  const im = c.getImageData(0, 0, w, h);
  const d = im.data;
  let seed = 20260;                       // одинаковый шум на всех кадрах: так дешевле и полосы уходят
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  if (block <= 1) {
    // Пиксель целиком за одну итерацию (Uint32) вместо четырёх байт. Основное время уходит не на
    // обход, а на getImageData/putImageData (8 МБ туда-обратно на кадр), поэтому выигрыш скромный —
    // но и лишним он не будет. ВАЖНО: округление, а не |0: отбрасывание дроби даёт другие кадры.
    const u32 = new Uint32Array(d.buffer);
    for (let i = 0; i < u32.length; i++) {
      const p = u32[i];
      const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255, a = p >>> 24;
      const n = (rnd() - 0.5) * 2.0;
      const nr = r + n < 0 ? 0 : r + n > 255 ? 255 : r + n;
      const ng = g + n < 0 ? 0 : g + n > 255 ? 255 : g + n;
      const nb = b + n < 0 ? 0 : b + n > 255 ? 255 : b + n;
      u32[i] = (nr + 0.5 | 0) | ((ng + 0.5 | 0) << 8) | ((nb + 0.5 | 0) << 16) | (a << 24);
    }
  } else {
    const bw = Math.ceil(w / block), bh = Math.ceil(h / block);
    const map = new Float32Array(bw * bh);
    for (let i = 0; i < map.length; i++) map[i] = (rnd() - 0.5) * 2.0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, n = map[((y / block) | 0) * bw + ((x / block) | 0)];
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
    }
  }
  c.putImageData(im, 0, 0);
}

console.log(`scene ${scenePath}: ${total} frames, ${outW}x${outH} @ ${FPS}fps, scale ${scale}, fonts ${fontCount}${ditherSize ? `, дизеринг ${ditherSize}×${ditherSize}` : ''}`);
const tStart = Date.now();
let drawMs = 0;
for (let i = f0; i < f1; i++) {
  const t = i / FPS;
  const d0 = performance.now();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  draw(ctx, t, env);
  if (ditherSize) ditherFrame(ctx, outW, outH, ditherSize);
  drawMs += performance.now() - d0;
  const ext = frameFmt === 'jpeg' ? 'jpg' : 'png';
  const name = 'f' + String(i - f0).padStart(5, '0') + '.' + ext;
  const buf = frameFmt === 'jpeg' ? canvas.toBuffer('image/jpeg', 92) : canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(framesDir, name), buf);
  if ((i - f0) % 15 === 0) {
    const el = (Date.now() - tStart) / 1000;
    const done = i - f0 + 1;
    process.stdout.write(`\rframe ${done}/${total}  ${(done / el).toFixed(1)} fps  eta ${Math.round((total - done) / (done / el))}s   `);
  }
}
const renderSec = (Date.now() - tStart) / 1000;
console.log(`\rframes ${total} in ${renderSec.toFixed(1)}s = ${(total / renderSec).toFixed(1)} fps (draw ${(drawMs / total).toFixed(1)} ms/frame avg)`);

// --- contact sheet ------------------------------------------------------------
// КАДРЫ ЛИСТА РИСУЮТСЯ В ПОЛНОРАЗМЕРНЫЙ БУФЕР, а не в масштабированный контекст листа.
// Постобработка (glow/виньетка/сканлайны) работает по пикселям КАНВАСА и не знает про
// масштаб: если рисовать ячейку прямо в лист 1140×1590, эффекты лягут на весь лист и каждый
// из 12 кадров будет подсвечивать и гасить уже нарисованных соседей (у 057 лист уходил в
// белые кляксы). Полноразмерный буфер — ровно тот кадр, под который эффекты написаны; в
// ячейку он попадает уменьшенным через drawImage.
function makeSheet() {
  const sheetFile = sheetPath ?? path.join(path.dirname(path.resolve(outPath)), path.basename(outPath, '.mp4') + '-sheet.png');
  const cols = 4, rows = 3, cellW = 270, cellH = 480, pad = 12, labelH = 34;
  const count = cols * rows;
  const sheet = createCanvas(cols * cellW + pad * (cols + 1), rows * (cellH + labelH) + pad * (rows + 1));
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#101216';
  sctx.fillRect(0, 0, sheet.width, sheet.height);
  const frame = createCanvas(W, H);
  const fctx = frame.getContext('2d');
  for (let n = 0; n < count; n++) {
    const t = from + ((to - from) * (n + 0.5)) / count;
    const cx = pad + (n % cols) * (cellW + pad);
    const cy = pad + Math.floor(n / cols) * (cellH + labelH + pad);
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.fillStyle = '#000';
    fctx.fillRect(0, 0, W, H);
    try { draw(fctx, t, { ...env, scale: 1 }); } catch (e) { /* keep the sheet even if one frame throws */ }
    sctx.drawImage(frame, 0, 0, W, H, cx, cy, cellW, cellH);
    sctx.fillStyle = '#9aa3b2';
    sctx.font = '600 20px "Segoe UI", Arial';
    sctx.fillText(`${t.toFixed(1)}s`, cx, cy + cellH + 24);
  }
  fs.mkdirSync(path.dirname(sheetFile), { recursive: true });
  fs.writeFileSync(sheetFile, sheet.toBuffer('image/png'));
  console.log(`contact sheet: ${sheetFile}`);
}
makeSheet();

// --- full-size stills for close inspection -------------------------------------
const stillsArg = arg('--stills', null);
if (stillsArg) {
  const stillCanvas = createCanvas(W, H);
  const sctx = stillCanvas.getContext('2d');
  const base = path.join(path.dirname(path.resolve(outPath)), path.basename(outPath, '.mp4'));
  for (const ts of String(stillsArg).split(',')) {
    const tt = Number(ts);
    if (!Number.isFinite(tt)) continue;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, W, H);
    draw(sctx, tt, { ...env, scale: 1 });
    const f = `${base}-still-${tt}.png`;
    fs.writeFileSync(f, stillCanvas.toBuffer('image/png'));
    console.log(`still: ${f}`);
  }
}

// --- encode -------------------------------------------------------------------
// Цветовые метаданные задаются ФИЛЬТРОМ на видео, а не только ключами кодировщика: libx264
// перенимает transfer у входных кадров (PNG приходят как sRGB, iec61966-2-1) и записывает его в
// файл, из-за чего два финала одного канала выглядели в ленте по-разному (у одного ещё и
// full-range pc/bt470bg от ручной сборки). bt709 + limited — стандарт H.264.
// Метаданные цвета задаются фильтром: ключей CLI и -x264-params НЕ ХВАТАЕТ, libx264 наследует
// характеристики входных PNG. `range=tv` тут обязателен: без него поток уходит как full-range (pc),
// и в ленте ролик отличается по яркости от остальных (на финале 005 это и вылезло).
const COLOR_FIX = 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv';
const inputs = ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(framesDir, frameFmt === 'jpeg' ? 'f%05d.jpg' : 'f%05d.png')];
const audio = [];
if (voicePath && fs.existsSync(voicePath)) audio.push(path.resolve(voicePath));
if (musicPath && fs.existsSync(musicPath)) audio.push(path.resolve(musicPath));
for (const a of audio) inputs.push('-i', a);

// --- громкость: измеряем микс и применяем ИЗМЕРЕННЫЕ значения ---------------------
// Однопроходный loudnorm недобирал: на финалах 003 интегральная громкость выходила −15,9 LUFS
// вместо заявленных −14 (проверено ebur128). Поэтому сначала микс измеряется, потом нормализуется
// по измеренным I/TP/LRA/offset. Вывод анализа пишется в ФАЙЛ, а не в канал: piped stdio в этой
// песочнице запрещён (spawn с pipe падает с EPERM).
const TARGET_I = -14, TARGET_TP = -1.5, TARGET_LRA = 11;

// Цепочка микса голоса и музыки. off — с какого индекса начинаются аудиовходы: при кодировании
// нулевой вход занят кадрами (off = 1), а в команде измерения видео нет (off = 0).
//
// Музыка приглушается голосом (sidechain): без этого она ровным фоном 0.14 уходила в паузы громче
// речи и «съедала» тихие окончания слов — замер на 009 дал RMS −11,0 дБ в паузе против −12,0 дБ на
// речи. Порог и ratio подобраны так, чтобы в паузах музыка оставалась слышной, а под речью уходила.
//
// Форматы приводим к одному (48 кГц, стерео, fltp) ДО sidechaincompress и голос раздваиваем через
// asplit: фильтр потребляет вход, и без этого ffmpeg падает с «Error binding filtergraph inputs».
function mixChain(off = 1) {
  if (audio.length === 1) return `[${off}:a]anull[amix]`;
  const fmt = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
  return `[${off}:a]${fmt},volume=1.0,asplit=2[vo][sc];` +
    `[${off + 1}:a]${fmt},volume=0.30[mu0];` +
    `[mu0][sc]sidechaincompress=threshold=0.04:ratio=8:attack=8:release=350[mu];` +
    `[vo][mu]amix=inputs=2:normalize=0[amix]`;
}
// Нормализация: с измеренными значениями (двухпроходный режим) или без них (запасной вариант).
function normChain(measured, suffix = '[a]') {
  const base = `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}`;
  const extra = measured
    ? `:linear=true:measured_I=${measured.inI}:measured_TP=${measured.inTP}:measured_LRA=${measured.inLRA}:measured_thresh=${measured.inThresh}:offset=${measured.offset}`
    : '';
  return `[amix]${base}${extra}${suffix}`;
}

let measured = null;
let makeup = 0;      // добавка после нормализации, если loudnorm не добрал до цели
// Готовую цепочку измеряем фильтром ebur128: он печатает итоговую громкость в лог, а лог пишется
// в файл (piped stdio в песочнице запрещён). Нужен, потому что loudnorm отдаёт только своё
// «намерение», а не фактический результат после лимитера.
async function measureEbur(chain) {
  const logFile = path.join(path.dirname(path.resolve(outPath)), `.ebur-${path.basename(outPath)}.txt`);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const fd = fs.openSync(logFile, 'w');
  const args = ['-hide_banner', '-nostats'];
  for (const a of audio) args.push('-i', a);
  args.push('-filter_complex', chain + ',ebur128=peak=true', '-f', 'null', '-');
  await new Promise(resolve => {
    let p;
    try { p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', fd] }); }
    catch { resolve(false); return; }
    p.on('error', () => resolve(false));
    p.on('close', () => resolve(true));
  });
  fs.closeSync(fd);
  let value = null;
  try {
    const txt = fs.readFileSync(logFile, 'utf8');
    const m = txt.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g);
    if (m && m.length) value = Number(m[m.length - 1].match(/-?\d+(?:\.\d+)?/)[0]);
  } catch { /* останется null */ }
  fs.rmSync(logFile, { force: true });
  return value;
}
if (audio.length) {
  // measure(): прогоняет цепочку и читает JSON loudnorm из файла-лога (piped stdio запрещён).
  const measure = async (chain, tag) => {
    const logFile = path.join(path.dirname(path.resolve(outPath)), `.loudness-${tag}-${path.basename(outPath)}.txt`);
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    const fd = fs.openSync(logFile, 'w');
    const args = ['-hide_banner', '-nostats'];
    for (const a of audio) args.push('-i', a);
    args.push('-filter_complex', chain, '-f', 'null', '-');
    await new Promise(resolve => {
      let p;
      try { p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', fd] }); }
      catch { resolve(false); return; }
      p.on('error', () => resolve(false));
      p.on('close', () => resolve(true));
    });
    fs.closeSync(fd);
    let res = null;
    try {
      const txt = fs.readFileSync(logFile, 'utf8');
      const m = txt.match(/\{[\s\S]*"target_offset"[\s\S]*\}/);
      if (m) {
        const j = JSON.parse(m[0]);
        res = {
          inI: Number(j.input_i), inTP: Number(j.input_tp), inLRA: Number(j.input_lra),
          inThresh: Number(j.input_thresh), offset: Number(j.target_offset),
          outI: Number(j.output_i), outTP: Number(j.output_tp),
        };
      }
    } catch { /* ниже — запасной путь */ }
    fs.rmSync(logFile, { force: true });
    return res;
  };

  measured = await measure(mixChain(0) + ';' + normChain(null, ':print_format=json'), 'mix');
  if (measured) {
    console.log(`громкость микса измерена: I=${measured.inI} LUFS, TP=${measured.inTP}, LRA=${measured.inLRA} → цель ${TARGET_I}`);
    // Контрольный замер ПОСЛЕ нормализации: у тихих записей loudnorm упирается в ограничение
    // пиков и недобирает (у 003 выходило −15,9 вместо −14). Считаем добавку и защищаем пики
    // лимитером, чтобы подъём не дал клиппинг.
    const after = await measure(mixChain(0) + ';' + normChain(measured, ':print_format=json'), 'after');
    if (after) {
      const delta = Math.min(TARGET_I - after.outI, 6);
      console.log(`после нормализации ${after.outI} LUFS (пик ${after.outTP})`);
      if (delta > 0.3) {
        makeup = delta;
        // Третий замер — уже на готовой цепочке с лимитером: лимитер «съедает» часть подъёма
        // (у 003 добавка 1,35 дБ давала −14,7 вместо −14). Измеряем факт и корректируем.
        const lim = (10 ** ((TARGET_TP - 0.5) / 20)).toFixed(4);
        const chain = mixChain(0) + ';' + normChain(measured, '[n]') +
          `;[n]volume=${makeup.toFixed(2)}dB,alimiter=level_in=1:level_out=1:limit=${lim}:attack=1:release=40:level=disabled`;
        const real = await measureEbur(chain);
        if (real !== null && Math.abs(TARGET_I - real) > 0.3) {
          makeup = Math.max(0, Math.min(makeup + (TARGET_I - real), 8));
          console.log(`с лимитером вышло ${real} LUFS → подъём скорректирован до ${makeup.toFixed(2)} дБ`);
        } else {
          console.log(`добираю ${makeup.toFixed(2)} дБ с лимитером`);
        }
      }
    }
  } else {
    console.log('! измерить громкость не удалось, применю однопроходный loudnorm');
  }
}

let filter = `[0:v]${COLOR_FIX}[v]`;
if (audio.length) {
  const made = Math.abs(makeup) > 0.05;
  filter += ';' + mixChain(1) + ';' + normChain(measured, made ? '[norm]' : '[a]');
  if (made) {
    // Атака 1 мс и запас 0,5 дБ ниже целевого пика: с медленной атакой (5 мс) пики проскакивали
    // выше нуля, и файл уходил в клиппинг (проверено: «Peak: 0.2 dBFS»).
    const lim = (10 ** ((TARGET_TP - 0.5) / 20)).toFixed(4);
    filter += `;[norm]volume=${makeup.toFixed(2)}dB,alimiter=level_in=1:level_out=1:limit=${lim}:attack=1:release=40:level=disabled[a]`;
  }
}
const ffArgs = [...inputs, '-filter_complex', filter, '-map', '[v]'];
if (audio.length) ffArgs.push('-map', '[a]', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000');
ffArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', crf, '-preset', preset,
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
  '-movflags', '+faststart', path.resolve(outPath));
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

const cmdline = 'ffmpeg ' + ffArgs.map(a => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
const code = await new Promise(resolve => {
  let p;
  try {
    // stdio 'ignore'/'inherit' only: piped stdio is blocked by the sandbox
    p = spawn('ffmpeg', ffArgs, { stdio: ['ignore', 'ignore', 'inherit'] });
  } catch (e) {
    console.log('could not spawn ffmpeg:', e.message);
    resolve(-1);
    return;
  }
  p.on('error', e => { console.log('ffmpeg spawn error:', e.message); resolve(-1); });
  p.on('close', c => resolve(c));
});
if (code !== 0) {
  console.log('\nffmpeg did not run here. Run this command instead:\n' + cmdline);
} else {
  console.log(`encoded: ${outPath}`);
}

if (!keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
else console.log(`frames kept in ${framesDir}`);
console.log(`total ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
