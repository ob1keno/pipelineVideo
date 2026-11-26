// Новостной формат на призме: весь ролик — одна призма, каждая фраза на своей грани.
// N граней = числу фраз в сценарии, поэтому «лишних» фраз не остаётся и нет дна, которое
// всегда даёт текст вверх ногами (это ограничение куба, см. templates/scene-rules.md).
//
// Поворот на 360/N выводит следующую грань вперёд. Камера почти стоит — движется объект.
//
// Контракт как у остальных сцен: meta + draw(ctx,t,env), контент из script.json.
// Ролик подключает: export * from '../_news/scene-prism.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from '../../skill/ig-reel/lib/reel.mjs';
import * as S from '../../skill/ig-reel/lib/stage3d.mjs';

function reelDir() {
  const i = process.argv.indexOf('--scene');
  if (i >= 0 && process.argv[i + 1]) return path.dirname(path.resolve(process.argv[i + 1]));
  return path.dirname(fileURLToPath(import.meta.url));
}

const dir = reelDir();
const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));

// Тайминги берём из --timings (так их передаёт render.mjs), иначе из папки ролика.
// Раньше читалась только папка, а рендер кладёт файл в work/... — сцена молча работала на
// выдуманных «3 секунды на фразу»: видео 21 с, звук 28 с, все грани не в такт.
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
  return { ...tl, text: src.text || tl.text, card: src.card, board: src.board };
});

const DURATION = Number((timings && timings.duration ? timings.duration : LINES[LINES.length - 1].end) + 0.4);
export const meta = { W: R.W, H: R.H, FPS: 30, DURATION };

const HEADER = script.header || 'Новости ИИ';
const SOURCE = script.source || '';
const VERDICT = script.verdict || '';
const FIGURE = script.figure || null;
const QUOTE = script.quote || null;

const UI = '"Segoe UI", "Liberation Sans", "DejaVu Sans", Arial, sans-serif';
const HEAVY = '"Segoe UI Black", "Segoe UI", "Liberation Sans", "Arial Black", Arial, sans-serif';
const MONO = 'Consolas, "Cascadia Mono", "Liberation Mono", "DejaVu Sans Mono", monospace';

const ACCENTS = [
  [124, 243, 193], [255, 209, 102], [255, 111, 145], [127, 227, 255], [178, 164, 255], [255, 159, 90],
  [140, 220, 120],
];
const smooth = x => x * x * (3 - 2 * x);
const accentOf = i => ACCENTS[i % ACCENTS.length];

// --- геометрия призмы ----------------------------------------------------------

const N = LINES.length;
const R0 = 285 / Math.sin(Math.PI / N);   // радиус, при котором грань ≈ 570 в ширину
const CZ = -900;
const CY0 = -40;
const TILT = -0.16;                        // лёгкий взгляд сверху: видно верхнюю кромку
// Поворот идёт В ПАУЗЕ и заканчивается ровно к началу фразы: грань приезжает вместе со звуком.
// Раньше он стартовал вместе с фразой и крутился 0,6 с при паузе 0,3 с — грани опаздывали.
function turn(t) {
  const step = (2 * Math.PI) / N;
  let kSay = 0, kRot = 0, t0 = -1, spin = 0.3;

  for (let i = 0; i < LINES.length; i++) {
    const l = LINES[i];
    const prevEnd = i > 0 ? LINES[i - 1].end : -1;
    const gap = Math.max(0.06, l.start - prevEnd);
    const sp = Math.min(0.55, gap * 0.9);   // поворот занимает 90% паузы, остальное — запас
    if (t >= l.start) kSay = i;
    if (t >= l.start - sp) { kRot = i; t0 = l.start - sp; spin = sp; }
  }

  const p = t0 < 0 ? 1 : S.eob(S.clamp((t - t0) / spin));
  const prev = Math.max(0, kRot - 1);
  // знак важен: при отрицательном шаге к камере идёт предыдущая грань и весь ролик съезжает на кадр
  return { k: kSay, kRot, yaw: step * S.lerp(prev, kRot, p) + Math.sin(t * 0.5) * 0.01 };
}

// --- содержимое граней ---------------------------------------------------------

function faceDraw(i) {
  const line = LINES[i];
  const acc = accentOf(i);
  const isCta = line.id === 'cta';
  const isHook = line.id === 'hook';
  const isFigure = line.board === 'figure' && FIGURE;
  const isQuote = line.board === 'quote' && QUOTE;

  return (ctx, w, h, vis) => {
    // на гранях, ушедших в профиль, текст не читается вообще — лучше показать чистую плоскость
    if (vis < 0.3) return;
    const dim = 0.55 + 0.45 * vis;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isFigure) {
      const val = String(FIGURE.value ?? '');
      const vs = Math.min(w * 0.46, 210);
      ctx.font = `800 ${vs}px ${HEAVY}`;
      ctx.fillStyle = S.rgb(S.mix(acc, [255, 255, 255], 0.7), dim);
      ctx.fillText(val, w / 2, h * 0.38);
      if (FIGURE.unit) {
        ctx.font = `700 ${Math.min(w * 0.09, 40)}px ${UI}`;
        ctx.fillStyle = S.rgb([244, 246, 250], dim);
        ctx.fillText(String(FIGURE.unit), w / 2, h * 0.66);
      }
      return;
    }

    if (isCta) {
      // По профилю голоса финал — вопрос, а не призыв подписаться. Если вопрос задан,
      // он и занимает грань; «подпишись» остаётся запасным вариантом для старых сценариев.
      const question = script.ctaQuestion;
      if (question) {
        const qs = Math.min(w * 0.115, 54);
        ctx.font = `800 ${qs}px ${HEAVY}`;
        const rows = R.wrap(ctx, String(question), w * 0.86).slice(0, 4);
        const rowH = qs * 1.16;
        const top = h * 0.42 - ((rows.length - 1) * rowH) / 2;
        rows.forEach((row, r) => {
          ctx.font = `800 ${qs}px ${HEAVY}`;
          ctx.fillStyle = r === rows.length - 1 ? S.rgb(acc, dim) : S.rgb([244, 246, 250], dim);
          ctx.fillText(row, w / 2, top + r * rowH);
        });
        ctx.font = `600 ${Math.min(w * 0.065, 30)}px ${UI}`;
        ctx.fillStyle = S.rgb(acc, dim * 0.9);
        ctx.fillText(script.ctaLink || 't.me/your_channel', w / 2, h * 0.84);
        return;
      }
      ctx.font = `800 ${Math.min(w * 0.13, 62)}px ${HEAVY}`;
      ctx.fillStyle = S.rgb(acc, dim);
      ctx.fillText('ПОДПИШИСЬ', w / 2, h * 0.3);
      ctx.font = `700 ${Math.min(w * 0.1, 46)}px ${MONO}`;
      ctx.fillStyle = S.rgb([244, 246, 250], dim);
      ctx.fillText(script.ctaLink || 't.me/your_channel', w / 2, h * 0.47);
      if (script.ctaBait) {
        ctx.font = `600 ${Math.min(w * 0.07, 32)}px ${UI}`;
        ctx.fillStyle = S.rgb(acc, dim * 0.9);
        ctx.fillText(script.ctaBait, w / 2, h * 0.68);
      }
      return;
    }

    // На грани — короткий ярлык. Если в сценарии задан card, берётся он: длинная фраза на грани
    // превращается в стену текста (это видно на хуке первой сборки).
    const src = isQuote
      ? String(QUOTE.who ? QUOTE.who + ': ' + (QUOTE.text || '') : QUOTE.text || '')
      : (line.card || line.text);
    const words = String(src).split(/\s+/);
    const short = line.card ? String(src) : words.slice(0, isQuote ? 7 : 6).join(' ');
    const isUpper = isHook;

    let size = Math.min(w * 0.115, 62);
    let rows = [];
    for (;;) {
      ctx.font = `800 ${size}px ${isHook ? HEAVY : UI}`;
      rows = R.wrap(ctx, isUpper ? short.toUpperCase() : short, w * 0.86);
      if (rows.length <= 5 || size <= 22) break;
      size -= 3;
    }
    const rowH = size * 1.16;
    const top = h / 2 - ((rows.length - 1) * rowH) / 2;
    rows.slice(0, 6).forEach((row, r) => {
      ctx.font = `800 ${size}px ${isHook ? HEAVY : UI}`;
      ctx.fillStyle = r === 1 ? S.rgb(acc, dim) : S.rgb([244, 246, 250], dim);
      ctx.fillText(row, w / 2, top + r * rowH);
    });

    if (isQuote) {
      ctx.font = `500 ${Math.min(w * 0.055, 26)}px ${UI}`;
      ctx.fillStyle = S.rgb(acc, dim * 0.85);
      ctx.fillText(QUOTE.role || 'источник', w / 2, h * 0.86);
    }
  };
}

// --- титры и HUD (дублируются из scene.mjs; при следующей правке вынести в общий chrome.mjs)

function captionWords(line, lt, phraseDur) {
  const words = String(line.text || '').split(/\s+/).filter(Boolean);
  const measured = Array.isArray(line.words) ? line.words : null;
  const span = phraseDur / Math.max(1, words.length);
  return words.map((w, i) => ({
    text: w,
    start: measured && measured[i] ? measured[i].start - line.start : i * span,
    end: measured && measured[i] ? measured[i].end - line.start : (i + 1) * span,
  }));
}

function captions(ctx, line, t, accent) {
  const lt = t - line.start;
  const phraseDur = Math.max(0.9, (line.end || line.start + 2.8) - line.start);
  const size = 62, rowH = 80;
  ctx.save();
  ctx.font = `700 ${size}px ${UI}`;
  const rows = R.layoutWords(ctx, line.text, R.W - 300);
  const words = captionWords(line, lt, phraseDur);

  const scrim = ctx.createLinearGradient(0, R.CONTENT_BOTTOM - 420, 0, R.CONTENT_BOTTOM);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(3,4,10,.82)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, R.CONTENT_BOTTOM - 420, R.W, 420);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const spaceW = ctx.measureText(' ').width;
  const top = R.CONTENT_BOTTOM - rows.length * rowH - 34;
  let wi = 0;
  for (let r = 0; r < rows.length; r++) {
    let x = (R.W - rows[r].width) / 2;
    const y = top + r * rowH;
    for (const item of rows[r].items) {
      const w = words[wi] || { start: 0, end: 0.1 };
      const active = lt >= w.start && lt < w.end;
      const spoken = lt >= w.end;
      if (active) {
        const sc = 1 + 0.06 * S.oc(S.seg(lt, w.start, w.start + 0.12));
        ctx.save();
        ctx.translate(x + item.width / 2, y);
        ctx.scale(sc, sc);
        ctx.fillStyle = S.rgb(accent);
        ctx.fillText(item.text, -item.width / 2, 0);
        ctx.restore();
      } else {
        ctx.globalAlpha = spoken ? 0.6 : 0.32;
        ctx.fillStyle = '#f4f6fa';
        ctx.fillText(item.text, x, y);
      }
      x += item.width + spaceW;
      wi++;
    }
  }
  ctx.restore();
}

function hud(ctx, t, accent) {
  const a = S.oc(S.seg(t, 0.1, 0.7));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 28px ${UI}`;
  const bw = 76 + ctx.measureText(HEADER).width;
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  S.rr(ctx, 70, R.CONTENT_TOP, bw, 62, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = S.rgb(accent);
  ctx.beginPath();
  ctx.arc(102, R.CONTENT_TOP + 31, 9, 0, S.TAU);
  ctx.fill();
  ctx.fillStyle = '#8b93a7';
  ctx.fillText(HEADER, 126, R.CONTENT_TOP + 33);

  if (SOURCE) {
    const full = 'источник: ' + SOURCE;
    const n = Math.round(full.length * S.oc(S.seg(t, 0.25, 0.9)));
    ctx.font = `500 28px ${MONO}`;
    ctx.fillStyle = '#8b93a7';
    ctx.fillText(full.slice(0, n), 70, R.CONTENT_TOP + 92);
  }

  if (VERDICT) {
    const p = S.seg(t, 0.5, 0.85);
    const sc = 1 + (1 - S.oc(p)) * 0.4;
    ctx.save();
    ctx.globalAlpha = S.oc(p);
    ctx.font = `700 30px ${UI}`;
    const tw = ctx.measureText(VERDICT).width;
    const w = tw + 64, x = R.W - 70 - w;
    ctx.translate(x + w / 2, R.CONTENT_TOP + 27);
    ctx.scale(sc, sc);
    ctx.fillStyle = S.rgb(accent);
    S.rr(ctx, -w / 2, -31, w, 62, 16);
    ctx.fill();
    ctx.fillStyle = '#05060f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(VERDICT, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// --- кадр ----------------------------------------------------------------------

export function draw(ctx, t, env) {
  const { k, yaw } = turn(t);
  const line = LINES[k];
  const accent = accentOf(k);

  S.setCam(
    [Math.sin(t * 0.35) * 40, CY0 + 140, CZ - 1950],
    [0, CY0 - 20, CZ],
    { f: 1000 * (1 + 0.015 * Math.sin(t * 1.1)), roll: Math.sin(t * 0.4) * 0.006 },
  );

  S.reset();
  S.backdrop(ctx, accent);
  S.floor(ctx, accent, t);
  S.dustField(ctx, t, accent, 0);
  S.ring3(0, CY0 + 330, CZ, R0 * 0.45, accent, 0.28, 3);

  S.prism({
    x: 0, y: CY0, z: CZ,
    r: R0, h: 560,
    yaw, pit: TILT,
    glow: 0.65,
    col: accent,
    faces: LINES.map((_, i) => ({ col: accentOf(i), draw: faceDraw(i) })),
  });

  S.flush(ctx);

  // Титры на хуке НУЖНЫ: грань несёт только ярлык («Uber посчитал»), а полная фраза иначе
  // не появляется на экране вообще. У CTA титры не нужны — вопрос целиком стоит на грани.
  if (line.id !== 'cta') captions(ctx, line, t, accent);
  hud(ctx, t, accent);
  R.drawProgress(ctx, R.resolveStyle(env && env.style), t, DURATION);
}
