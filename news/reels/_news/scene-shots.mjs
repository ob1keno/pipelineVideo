// Формат «кадры из источников»: фото из статьи + русская подпись + своё мнение, 20–30 секунд.
// В отличие от призмы не требует программировать сцену: кадры и текст лежат в script.json.
//
// Контракт как у остальных сцен: meta + draw(ctx,t,env). Ролик подключает одной строкой:
//   export * from '../_news/scene-shots.mjs';
//
// ВАЖНО при рендере: для этого формата указывать --frames jpeg. PNG-кодирование фото
// в разы дороже векторных кадров: 8 минут против 50 секунд на 23-секундный ролик.
//
// Поля script.json дополнительно к обычным:
//   shots: [{ img: "shots/xxx.jpg", source: "The Verge, 6 ноября" }]
//   lines[].shot  — номер кадра (по умолчанию по порядку)
//   lines[].card  — крупная надпись поверх фото
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as R from '../../skill/ig-reel/lib/reel.mjs';

function reelDir() {
  const i = process.argv.indexOf('--scene');
  if (i >= 0 && process.argv[i + 1]) return path.dirname(path.resolve(process.argv[i + 1]));
  return path.dirname(fileURLToPath(import.meta.url));
}

const dir = reelDir();
const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));

function resolveTimings() {
  const i = process.argv.indexOf('--timings');
  const p = i >= 0 && process.argv[i + 1] ? path.resolve(process.argv[i + 1]) : path.join(dir, 'timings.json');
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}
const timings = resolveTimings();

const scriptLines = script.lines || [];
const timed = (timings && timings.lines && timings.lines.length)
  ? timings.lines
  : scriptLines.map((l, i) => ({ id: l.id || 'l' + i, text: l.text, start: i * 3.0, end: i * 3.0 + 2.8 }));
const LINES = timed.map((tl, i) => {
  const src = scriptLines.find(s => (s.id || 'l' + i) === tl.id) || scriptLines[i] || {};
  return { ...tl, text: src.text || tl.text, card: src.card, shot: src.shot };
});

const DURATION = Number((timings && timings.duration ? timings.duration : LINES[LINES.length - 1].end) + 0.4);
export const meta = { W: R.W, H: R.H, FPS: 30, DURATION };

// если кадр-клип используется несколькими фразами подряд, он играет непрерывно от первой
for (const s of script.shots || []) {
  if (!s.clip) continue;
  const first = LINES.find(l => l.shot === (script.shots || []).indexOf(s));
  s._clipStart = first ? first.start : 0;
}

const HEADER = script.header || 'Новости ИИ';
const VERDICT = script.verdict || '';

// Картинки грузим один раз при импорте: draw обязан быть синхронным
// Картинки заранее приводим к размеру кадра. Без этого drawImage масштабировал фото 3000 px
// на каждом кадре: рендер 23 секунд занимал 9 минут вместо одной. С пре-скейлом — около минуты.
// fit: логотипы и скриншоты интерфейса нельзя обрезать по краям кадра — вписываем целиком
function prep(img, fit) {
  const c = createCanvas(R.W, R.H);
  const x = c.getContext('2d');
  if (fit) {
    x.fillStyle = '#0a0c12';
    x.fillRect(0, 0, R.W, R.H);
    // вписываем в верхнюю половину: нижняя остаётся под титры
    const boxW = R.W - 80, boxH = 720;
    const s = Math.min(boxW / img.width, boxH / img.height);
    const dw = img.width * s, dh = img.height * s;
    x.drawImage(img, (R.W - dw) / 2, 900 - dh / 2, dw, dh);
    return c;
  }
  const s = Math.max(R.W / img.width, R.H / img.height);
  const dw = img.width * s, dh = img.height * s;
  x.drawImage(img, (R.W - dw) / 2, (R.H - dh) / 2, dw, dh);
  return c;
}

const COVER_IMAGES = await Promise.all((script.shots || []).map(async s => (s.clip ? null : loadImage(path.join(dir, s.img)))));

// Видео в кадре: кадры вытащены ffmpeg-ом в папку, грузим их по ходу и держим окно в памяти
const CLIP_CACHE = new Map();
const CLIP_DIRS = new Map();

function clipFrames(shot) {
  if (!CLIP_DIRS.has(shot.clip)) {
    const files = fs.readdirSync(path.join(dir, shot.clip)).filter(f => /\.(jpg|jpeg|png)$/i.test(f)).sort();
    CLIP_DIRS.set(shot.clip, files.map(f => path.join(dir, shot.clip, f)));
  }
  return CLIP_DIRS.get(shot.clip);
}

function clipFrame(shot, index) {
  const frames = clipFrames(shot);
  if (!frames.length) return null;
  const i = Math.max(0, Math.min(frames.length - 1, index));
  const hit = CLIP_CACHE.get(i);
  if (!hit) {
    loadImage(frames[i]).then(img => CLIP_CACHE.set(i, img)).catch(() => {});
    return CLIP_CACHE.get(i - 1) || CLIP_CACHE.get(i + 1) || null;
  }
  // прогреваем следующие кадры, чтобы не было рывков
  for (let k = 1; k <= 6; k++) {
    const j = i + k;
    if (j < frames.length && !CLIP_CACHE.has(j)) {
      CLIP_CACHE.set(j, null);
      loadImage(frames[j]).then(img => CLIP_CACHE.set(j, img)).catch(() => {});
    }
  }
  if (i % 60 === 0) for (const key of CLIP_CACHE.keys()) if (key < i - 90) CLIP_CACHE.delete(key);
  return hit;
}

// Клип целиком в память: рендер идёт плотным циклом, догрузка на ходу не успевает
for (const s of script.shots || []) {
  if (s.clip) {
    const frames = [];
    const files = fs.readdirSync(path.join(dir, s.clip)).filter(f => /\.(jpg|jpeg|png)$/i.test(f)).sort();
    for (const f of files) frames.push(await loadImage(path.join(dir, s.clip, f)));
    s._frames = frames;
  }
}

const SHOTS = await Promise.all((script.shots || []).map(async s => ({
  img: s.clip ? null : prep(await loadImage(path.join(dir, s.img)), s.fit),
  clip: s.clip || null,
  mode: s.mode || 'fit',
  _frames: s._frames || null,
  fps: s.fps || 30,
  source: s.source || '',
  clean: !!(s.clean || s.fit || s.clip),
})));

const UI = '"Segoe UI", "Liberation Sans", "DejaVu Sans", Arial, sans-serif';
const HEAVY = '"Segoe UI Black", "Segoe UI", "Liberation Sans", "Arial Black", Arial, sans-serif';
const MONO = 'Consolas, "Cascadia Mono", "Liberation Mono", "DejaVu Sans Mono", monospace';
const ACCENTS = [[255, 209, 102], [124, 243, 193], [255, 159, 90], [127, 227, 255]];
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function shotIndex(line, i) {
  if (typeof line.shot === 'number' && SHOTS[line.shot]) return line.shot;
  return SHOTS.length ? Math.min(i, SHOTS.length - 1) : 0;
}

// фото заполняет кадр, с медленным наездом и лёгким сносом: кадр живой, но не дёргается
function drawPhoto(ctx, shot, t, lt, accent) {
  if (shot.clip) {
    const frames = shot._frames || [];
    const fps = shot.fps || 15;
    if (shot.mode === 'bg') {
      // видео целиком, без растяжения и обрезки: вписываем по ширине,
      // остальное поле заполняем тем же кадром, размытым
      if (!frames.length) return;
      const frame = frames[Math.floor(t * fps) % frames.length];

      const coverS = Math.max(R.W / frame.width, R.H / frame.height);
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(34px) brightness(.42) saturate(1.15)';
      ctx.drawImage(frame, (R.W - frame.width * coverS) / 2, (R.H - frame.height * coverS) / 2,
                    frame.width * coverS, frame.height * coverS);
      if ('filter' in ctx) ctx.filter = 'none';
      ctx.restore();

      const fitS = (R.W - 80) / frame.width;
      const dw = frame.width * fitS;
      const dh = frame.height * fitS;
      const top = 590 - dh / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.65)';
      ctx.shadowBlur = 50;
      ctx.drawImage(frame, (R.W - dw) / 2, top, dw, dh);
      ctx.restore();

      return;
    } else {
      const from = shot._clipStart ?? 0;
      const idx = Math.max(0, Math.min(frames.length - 1, Math.round((t - from) * fps)));
      const frame = frames[idx];
      ctx.fillStyle = '#05060a';
      ctx.fillRect(0, 0, R.W, R.H);
      if (!frame) return;
      const cover = Math.max(R.W / frame.width, R.H / frame.height);
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(28px) brightness(.45) saturate(1.2)';
      ctx.drawImage(frame, (R.W - frame.width * cover) / 2, (R.H - frame.height * cover) / 2,
                    frame.width * cover, frame.height * cover);
      if ('filter' in ctx) ctx.filter = 'none';
      ctx.restore();
      ctx.fillStyle = 'rgba(5,6,10,.55)';
      ctx.fillRect(0, 0, R.W, R.H);
      const s = Math.min((R.W - 120) / frame.width, (R.H - 900) / frame.height);
      const dw = frame.width * s, dh = frame.height * s;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.7)';
      ctx.shadowBlur = 40;
      ctx.drawImage(frame, (R.W - dw) / 2, 560, dw, dh);
      ctx.restore();
      return;
    }
  }

  const img = shot.img;
  const clean = !!shot.clean;
  // наезд только для фотографий. График с наездом обрезает подписи осей
  const zoom = clean ? 1 : 1.06 + 0.09 * R.outCubic(R.seg(lt, 0, 3.2));
  const panX = clean ? 0 : Math.sin(lt * 0.35) * 14;
  const panY = clean ? 0 : Math.cos(lt * 0.28) * 10;
  const dw = R.W * zoom, dh = R.H * zoom;
  ctx.drawImage(img, (R.W - dw) / 2 + panX, (R.H - dh) / 2 + panY, dw, dh);

  if (clean) return;   // графики и схемы не затемняем: на них нет фотошума под текстом
  // затемнение: сверху под подпись, снизу под титры, плюс общая приглушка
  ctx.fillStyle = 'rgba(6,7,12,.34)';
  ctx.fillRect(0, 0, R.W, R.H);
  const top = ctx.createLinearGradient(0, 0, 0, 900);
  top.addColorStop(0, 'rgba(6,7,12,.92)');
  top.addColorStop(1, 'rgba(6,7,12,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, R.W, 900);
  const bot = ctx.createLinearGradient(0, R.H - 1150, 0, R.H);
  bot.addColorStop(0, 'rgba(6,7,12,0)');
  bot.addColorStop(.55, 'rgba(6,7,12,.72)');
  bot.addColorStop(1, 'rgba(6,7,12,.97)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, R.H - 1150, R.W, 1150);
}

function bigLabel(ctx, text, accent, lt, baseY = 470) {
  if (!text) return;
  const p = R.outCubic(R.seg(lt, 0.04, 0.42));
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.65 * p;
  ctx.translate(0, (1 - p) * 26);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // кегль подбирается: длинное слово вроде «многоходовочка» раньше вылезало за края кадра
  let size = 96;
  let rows = [];
  for (;;) {
    ctx.font = `800 ${size}px ${HEAVY}`;
    rows = R.wrap(ctx, text.toUpperCase(), R.W - 200).slice(0, 3);
    const widest = Math.max(...rows.map(r => ctx.measureText(r).width));
    if (widest <= R.W - 160 || size <= 48) break;
    size -= 4;
  }
  const rowH = size * 1.1;
  const top = baseY - ((rows.length - 1) * rowH) / 2;
  rows.forEach((row, i) => {
    ctx.font = `800 ${size}px ${HEAVY}`;
    ctx.fillStyle = i === rows.length - 1 && rows.length > 1 ? rgb(accent) : '#f7f4ec';
    ctx.fillText(row, R.W / 2, top + i * rowH);
  });
  ctx.restore();
}

function captionWords(line, lt, phraseDur) {
  const words = String(line.text || '').split(/\s+/).filter(Boolean);
  const measured = Array.isArray(line.words) && line.words.length ? line.words : null;
  const span = phraseDur / Math.max(1, words.length);

  // В кадре может стоять «1979», а голос произносит четыре слова. Тогда пословные тайминги
  // не совпадают по количеству — делим время пропорционально длине слов.
  if (measured && measured.length !== words.length) {
    const total = words.reduce((s, w) => s + w.length, 0);
    let acc = 0;
    return words.map(w => {
      const share = (w.length / total) * phraseDur;
      const start = acc;
      acc += share;
      return { start, end: acc };
    });
  }

  return words.map((w, i) => ({
    start: measured ? measured[i].start - line.start : i * span,
    end: measured ? measured[i].end - line.start : (i + 1) * span,
  }));
}

function captions(ctx, line, t, accent) {
  const lt = t - line.start;
  const phraseDur = Math.max(0.9, (line.end || line.start + 2.8) - line.start);
  let size = 60;
  ctx.save();
  ctx.font = `700 ${size}px ${UI}`;
  let rows = R.layoutWords(ctx, line.text, R.W - 320);
  // длинная фраза даёт 5-6 строк и вылезает за кадр: уменьшаем кегль, пока блок не влезет
  while (rows.length * size * 1.3 > 430 && size > 40) {
    size -= 4;
    ctx.font = `700 ${size}px ${UI}`;
    rows = R.layoutWords(ctx, line.text, R.W - 320);
  }
  const rowH = size * 1.3;
  const words = captionWords(line, lt, phraseDur);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const spaceW = ctx.measureText(' ').width;
  const top = R.CONTENT_BOTTOM - rows.length * rowH - 40;
  let wi = 0;
  for (let r = 0; r < rows.length; r++) {
    let x = (R.W - rows[r].width) / 2;
    const y = top + r * rowH;
    for (const item of rows[r].items) {
      const w = words[wi] || { start: 0, end: 0.1 };
      const active = lt >= w.start && lt < w.end;
      const spoken = lt >= w.end;
      if (active) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = rgb(accent);
        ctx.fillText(item.text, x, y);
      } else {
        // несказанное почти не видно: иначе на экране сразу весь текст и он спорит с голосом
        ctx.globalAlpha = spoken ? 0.34 : 0.10;
        ctx.fillStyle = '#f7f4ec';
        ctx.fillText(item.text, x, y);
      }
      x += item.width + spaceW;
      wi++;
    }
  }
  ctx.restore();
}

function hud(ctx, t, accent, shot) {
  const a = R.outCubic(R.seg(t, 0.1, 0.7));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 28px ${UI}`;
  const bw = 76 + ctx.measureText(HEADER).width;
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  R.roundRect(ctx, 70, R.CONTENT_TOP, bw, 62, 18);
  ctx.fill();
  ctx.fillStyle = rgb(accent);
  ctx.beginPath();
  ctx.arc(102, R.CONTENT_TOP + 31, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9c6bd';
  ctx.fillText(HEADER, 126, R.CONTENT_TOP + 33);

  if (shot.source) {
    const full = 'источник: ' + shot.source;
    const n = Math.round(full.length * R.outCubic(R.seg(t, 0.2, 0.8)));
    ctx.font = `500 27px ${MONO}`;
    ctx.fillStyle = '#a9a49a';
    ctx.fillText(full.slice(0, n), 70, R.CONTENT_TOP + 92);
  }

  if (VERDICT) {
    const p = R.seg(t, 0.5, 0.85);
    ctx.globalAlpha = R.outCubic(p);
    ctx.font = `700 30px ${UI}`;
    const tw = ctx.measureText(VERDICT).width;
    const w = tw + 64, x = R.W - 70 - w;
    ctx.fillStyle = rgb(accent);
    R.roundRect(ctx, x, R.CONTENT_TOP - 4, w, 60, 16);
    ctx.fill();
    ctx.fillStyle = '#0a0b10';
    ctx.textAlign = 'center';
    ctx.fillText(VERDICT, x + w / 2, R.CONTENT_TOP + 26);
  }
  ctx.restore();
}

// Обложка «кликбейт»: одна картинка, крупная цифра, вопрос. Настраивается блоком cover в script.json:
//   "cover": { "shot": 3, "kicker": "один звонок", "big": "+31%", "sub": "акции nvidia за день", "ask": "совпадение?" }
export function cover(ctx) {
  const cfg = script.cover || {};

  // вариант с карточкой-скриншотом по центру: полезно там, где нет эффектного фото
  if (typeof cfg.img === 'number' && SHOTS[cfg.img]) {
    ctx.fillStyle = '#0a0c12';
    ctx.fillRect(0, 0, R.W, R.H);
    const g = ctx.createRadialGradient(R.W / 2, 900, 100, R.W / 2, 900, 1100);
    g.addColorStop(0, 'rgba(60,90,140,.35)');
    g.addColorStop(1, 'rgba(10,12,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.W, R.H);

    const src = script.shots[cfg.img];
    // рисуем исходник, а не подготовленный кадр: нужен весь скриншот целиком
    const img = COVER_IMAGES[cfg.img];
    const boxW = String(cfg.imgW || 900);
    const scale = Math.min(Number(boxW) / img.width, Number(cfg.imgH || 700) / img.height);
    const dw = img.width * scale, dh = img.height * scale;
    const cy = Number(cfg.imgY || 960);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 50;
    ctx.fillStyle = '#fff';
    ctx.fillRect(R.W / 2 - dw / 2, cy - dh / 2, dw, dh);
    ctx.shadowBlur = 0;
    ctx.drawImage(img, R.W / 2 - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 36px ${UI}`;
    ctx.fillStyle = 'rgba(245,242,234,.72)';
    ctx.fillText(String(cfg.kicker || '').toUpperCase(), R.W / 2, 350);

    // крупный заголовок в три строки: в сетке профиля он читается, а мелкий нет
    const lines = Array.isArray(cfg.lines) ? cfg.lines : [];
    const sizes = [176, 150, 150];
    let y = 520;
    lines.forEach((row, i) => {
      let size = sizes[Math.min(i, sizes.length - 1)];
      for (;;) {
        ctx.font = `800 ${size}px ${HEAVY}`;
        if (ctx.measureText(row.toUpperCase()).width <= R.W - 120 || size <= 60) break;
        size -= 6;
      }
      ctx.font = `800 ${size}px ${HEAVY}`;
      const gold = i === lines.length - 1;
      ctx.fillStyle = gold ? '#ffc45a' : '#f7f4ec';
      if (gold) { ctx.shadowColor = 'rgba(255,170,50,.55)'; ctx.shadowBlur = 50; }
      ctx.fillText(row.toUpperCase(), R.W / 2, y);
      ctx.shadowBlur = 0;
      y += size + 26;
    });

    ctx.font = `600 44px ${MONO}`;
    ctx.fillStyle = 'rgba(245,242,234,.8)';
    ctx.fillText(script.ctaLink || 't.me/your_channel', R.W / 2, 1760);
    return;
  }


  const shot = SHOTS[cfg.shot ?? 0];
  if (shot) {
    ctx.drawImage(shot.img, 0, 0, R.W, R.H);
    const g = ctx.createLinearGradient(0, 0, 0, R.H);
    g.addColorStop(0, 'rgba(5,6,10,.86)');
    g.addColorStop(.45, 'rgba(5,6,10,.5)');
    g.addColorStop(1, 'rgba(5,6,10,.94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, R.W, R.H);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `600 34px ${UI}`;
  ctx.fillStyle = 'rgba(245,242,234,.75)';
  ctx.fillText(String(cfg.kicker || '').toUpperCase(), R.W / 2, 470);

  ctx.font = `800 300px ${HEAVY}`;
  ctx.fillStyle = '#ffc45a';
  ctx.shadowColor = 'rgba(255,170,50,.6)';
  ctx.shadowBlur = 60;
  ctx.fillText(String(cfg.big || ''), R.W / 2, 790);
  ctx.shadowBlur = 0;

  ctx.font = `700 46px ${UI}`;
  ctx.fillStyle = '#f7f4ec';
  ctx.fillText(String(cfg.sub || '').toUpperCase(), R.W / 2, 1010);

  const ask = String(cfg.ask || '').toUpperCase();
  if (ask) {
    // кегль подбирается под ширину: длинное слово упиралось в края кадра
    let size = 104;
    for (;;) {
      ctx.font = `800 ${size}px ${HEAVY}`;
      if (ctx.measureText(ask).width <= R.W - 220 || size <= 48) break;
      size -= 4;
    }
    const w = ctx.measureText(ask).width;
    ctx.fillStyle = 'rgba(255,196,90,.95)';
    R.roundRect(ctx, R.W / 2 - w / 2 - 34, 1252, w + 68, size * 1.44, 30);
    ctx.fill();
    ctx.fillStyle = '#0a0b10';
    ctx.fillText(ask, R.W / 2, 1252 + size * 0.72);
  }

  ctx.font = `600 42px ${MONO}`;
  ctx.fillStyle = 'rgba(245,242,234,.8)';
  ctx.fillText(script.ctaLink || 't.me/your_channel', R.W / 2, 1590);
}

export function draw(ctx, t, env) {
  if (t < 0 || (env && env.cover)) { cover(ctx); return; }
  const lines = LINES;
  const idx = R.indexAt(lines, t);
  const line = lines[idx];
  const lt = t - line.start;
  const accent = ACCENTS[idx % ACCENTS.length];
  const shot = SHOTS[shotIndex(line, idx)] || null;

  if (shot) drawPhoto(ctx, shot, t, lt, accent);
  else { ctx.fillStyle = '#0a0b10'; ctx.fillRect(0, 0, R.W, R.H); }

  const isCta = line.id === 'cta';
  if (isCta) {
    // финал: вопрос целиком и адрес канала. Раньше здесь рисовался только ярлык карточки,
    // и самого вопроса зритель не видел.
    const q = script.ctaQuestion || line.text;
    const p = R.outCubic(R.seg(lt, 0.05, 0.45));
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(6,7,12,${Number(script.ctaDim ?? 0.62)})`;
    ctx.fillRect(0, 0, R.W, R.H);
    ctx.globalAlpha = 0.4 + 0.6 * p;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = Number(script.ctaSize ?? 86);
    const minSize = Math.min(size, 46);
    let rows = [];
    for (;;) {
      ctx.font = `800 ${size}px ${HEAVY}`;
      rows = R.wrap(ctx, String(q), R.W - 200);
      if (rows.length <= 4 || size <= minSize) break;
      size -= 4;
    }
    const rowH = size * 1.14;
    const top = Number(script.ctaTextY ?? 780) - ((rows.length - 1) * rowH) / 2;
    rows.forEach((row, i) => {
      ctx.font = `800 ${size}px ${HEAVY}`;
      ctx.fillStyle = i === rows.length - 1 ? rgb(accent) : '#f7f4ec';
      ctx.fillText(row, R.W / 2, top + i * rowH);
    });
    // если голос в финале говорит не то же, что крупный вопрос, показываем и его
    let extra = 0;
    if (line.text && line.text.trim() !== String(q).trim()) {
      ctx.font = `700 52px ${UI}`;
      ctx.fillStyle = rgb(accent);
      ctx.fillText(line.text, R.W / 2, top + rows.length * rowH + 26);
      extra = 56;
    }

    ctx.font = `600 40px ${MONO}`;
    ctx.fillStyle = '#c9c6bd';
    ctx.fillText(script.ctaLink || 't.me/your_channel', R.W / 2, top + rows.length * rowH + 70 + extra);
    ctx.restore();
  } else {
    bigLabel(ctx, line.card, accent, lt, shot && shot.mode === 'bg' ? 1030 : 470);
    captions(ctx, line, t, accent);
  }
  hud(ctx, t, accent, shot || { source: '' });

  R.drawProgress(ctx, R.resolveStyle(env && env.style), t, DURATION);
}
