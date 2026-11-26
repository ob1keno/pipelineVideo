// Generic reel template: hook -> up to four points -> CTA, driven entirely by script.json
// and the phrase timings. Content is edited in JSON; the look comes from --style.
//
// sibling files: script.json (required), timings.json (optional, from tools/tts.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from '../../skill/ig-reel/lib/reel.mjs';

// The reel folder is the one that holds the scene the renderer was pointed at. That way a reel can be
// a one-line re-export of this template and still read its own script.json / timings.json — copying
// the template into each reel made fixes silently miss the copies (reel 002 kept the CTA-flash bug).
function reelDir() {
  const i = process.argv.indexOf('--scene');
  if (i >= 0 && process.argv[i + 1]) return path.dirname(path.resolve(process.argv[i + 1]));
  return path.dirname(fileURLToPath(import.meta.url));
}
const dir = reelDir();
const script = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8'));
let timings = null;
try { timings = JSON.parse(fs.readFileSync(path.join(dir, 'timings.json'), 'utf8')); } catch {}

// script.json is the source of truth for content; timings.json only supplies the time windows.
const scriptLines = script.lines || [];
const timed = (timings && timings.lines && timings.lines.length)
  ? timings.lines
  : scriptLines.map((l, i) => ({ id: l.id || 'l' + i, text: l.text, start: i * 2.6, end: i * 2.6 + 2.4 }));
const LINES = timed.map((tl, i) => {
  const src = scriptLines.find(s => (s.id || 'l' + i) === tl.id) || scriptLines[i] || {};
  return { ...tl, text: src.text || tl.text, card: src.card };
});

const DURATION = Number((timings && timings.duration ? timings.duration : LINES[LINES.length - 1].end) + 0.4);
export const meta = { W: R.W, H: R.H, FPS: 30, DURATION };

const crossfade = R.makeCrossfade();

const ENTER = {
  slide: (p) => ({ dx: (1 - p) * 90, dy: 0, k: 1, a: p }),
  rise: (p) => ({ dx: 0, dy: (1 - p) * 30, k: 1, a: p }),
  slam: (p) => ({ dx: 0, dy: 0, k: 1 + (1 - p) * 0.22, a: Math.min(1, p * 2.2) }),
  type: (p) => ({ dx: 0, dy: 0, k: 1, a: 1, reveal: p }),
};

function enter(s, p) {
  return (ENTER[s.enter] || ENTER.slide)(R.outCubic(p));
}

function hookScene(ctx, s, line, lt) {
  const p = R.outExpo(R.seg(lt, 0.05, 0.8));
  const e = enter(s, p);
  const text = s.titleStyle === 'upper' ? line.text.toUpperCase() : line.text;
  const prefix = s.prefix || '';
  const maxW = R.W - 240;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = Math.min(1, e.a);
  ctx.translate(R.W / 2 + e.dx, 660 + e.dy);
  ctx.scale(e.k, e.k);

  // the font must be set BEFORE measuring, and the whole sentence must fit: an earlier version
  // drew only the first four wrapped rows and silently cut the hook in half.
  const maxRows = 4;
  let size = 118, rows;
  for (;;) {
    ctx.font = `${s.headWeight} ${size}px ${s.head}`;
    rows = R.wrap(ctx, text, maxW);
    if (rows.length <= maxRows || size <= 54) break;
    size -= 6;
  }
  const rowH = Math.min(124, size * 1.06);
  const top = -((rows.length - 1) * rowH) / 2;
  for (let i = 0; i < rows.length; i++) {
    const raw = (i === 0 ? prefix : '') + rows[i];
    ctx.font = `${s.headWeight} ${size}px ${s.head}`;
    ctx.fillStyle = i === 1 ? s.acc : s.fg;
    ctx.fillText(raw, 0, top + i * rowH);
  }
  ctx.restore();

  if (s.enter === 'type' || s.prefix) {
    const caret = (Math.floor(lt * 2) % 2) === 0;
    if (caret) {
      ctx.fillStyle = s.acc;
      ctx.fillRect(R.W / 2 + 250, 700, 26, 58);
    }
  }
}

function pointsScene(ctx, s, points, t, idx) {
  const cardH = 150, gap = 22, x = 90, w = R.W - 180;
  const top = 470;
  for (let i = 0; i < points.length && i < 4; i++) {
    const line = points[i];
    if (t < line.start - 0.05) continue;
    const p = R.seg(t, line.start, line.start + 0.42);
    const e = enter(s, p);
    const y = top + i * (cardH + gap);
    const active = i === idx;

    ctx.save();
    ctx.globalAlpha = e.a;
    ctx.translate(e.dx, e.dy);
    ctx.translate(x, y);
    ctx.scale(e.k, e.k);
    R.panel(ctx, s, 0, 0, w, cardH, s.panel);

    // number chip
    ctx.fillStyle = active ? s.acc : s.bg[0];
    ctx.globalAlpha = e.a;
    R.roundRect(ctx, 24, 34, 82, 82, s.radius ? Math.min(s.radius, 20) : 0);
    ctx.fill();
    if (s.hardShadow) { ctx.strokeStyle = s.stroke; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.fillStyle = active ? s.bg[0] : s.dim;
    ctx.font = `800 44px ${s.mono}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1).padStart(2, '0'), 65, 76);

    // text: the card carries a short label, not the narration (that is already in the captions)
    const cardText = line.card || line.text;
    ctx.textAlign = 'left';
    ctx.font = `600 54px ${s.body}`;
    const rows = R.wrap(ctx, cardText, w - 165);
    ctx.fillStyle = active ? s.fg : s.dim;
    const startY = rows.length > 1 ? 52 : 76;
    for (let r = 0; r < Math.min(rows.length, 3); r++) {
      const txt = r === 0 && s.prefix ? s.prefix + rows[r] : rows[r];
      if (e.reveal !== undefined) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(130, startY + r * 56 - 30, (w - 160) * e.reveal, 60);
        ctx.clip();
        ctx.fillText(txt, 130, startY + r * 56);
        ctx.restore();
      } else {
        ctx.fillText(txt, 130, startY + r * 56);
      }
    }
    ctx.restore();
  }
}

function ctaScene(ctx, s, line, lt) {
  const p = R.seg(lt, 0.02, 0.4);
  const e = enter(s, p);
  const title = s.titleStyle === 'upper' ? (script.ctaTitle || 'ПОДПИШИСЬ').toUpperCase() : (script.ctaTitle || 'Подпишись');
  const link = script.ctaLink || 't.me/your_channel';
  const sub = script.ctaSub || '';

  ctx.save();
  ctx.globalAlpha = e.a;
  ctx.translate(e.dx, e.dy);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const size = R.fitFont(ctx, title, R.W - 260, 100, s.headWeight, s.head);
  ctx.font = `${s.headWeight} ${size}px ${s.head}`;
  ctx.fillStyle = s.fg;
  ctx.fillText(title, R.W / 2, 640);

  R.panel(ctx, s, 120, 770, R.W - 240, 300, s.panel);
  ctx.fillStyle = s.acc;
  ctx.font = `700 56px ${s.mono}`;
  ctx.fillText(link, R.W / 2, 836);
  if (sub) {
    ctx.fillStyle = s.dim;
    ctx.font = `500 36px ${s.body}`;
    ctx.fillText(sub, R.W / 2, 900);
  }
  // the comment bait: the thing that turns a viewer into a comment
  if (script.ctaBait) {
    ctx.fillStyle = s.acc2;
    ctx.font = `700 34px ${s.body}`;
    ctx.fillText(script.ctaBait, R.W / 2, 986);
  }

  const ar = R.seg(lt, 0.5, 0.85);
  if (ar > 0) {
    ctx.globalAlpha = e.a * R.outCubic(ar);
    ctx.fillStyle = s.acc2;
    ctx.font = `800 78px ${s.body}`;
    ctx.fillText('↓', R.W / 2, 1140 + Math.sin(lt * 4) * 10);
  }
  ctx.restore();
}

const SCENE = { hook: hookScene, points: pointsScene, cta: ctaScene };

export function draw(ctx, t, env) {
  const s = R.resolveStyle(env && env.style);
  const lines = LINES;
  R.drawBackground(ctx, s, t);
  R.badge(ctx, s, t, script.header || 'ИИ на практике');

  const idx = R.indexAt(lines, t);   // holds the previous phrase during the pause between phrases

  const hookLine = lines[0];
  const ctaFrom = Math.max(1, lines.length - 2);      // the last two phrases are the call to action
  const ctaLine = lines.length > 1 ? lines[ctaFrom] : null;
  const points = lines.slice(1, ctaFrom);

  if (idx === 0) hookScene(ctx, s, hookLine, t - hookLine.start);
  if (ctaLine && idx >= ctaFrom) ctaScene(ctx, s, ctaLine, t - ctaLine.start);
  if (idx > 0 && idx < ctaFrom) pointsScene(ctx, s, points, t, idx - 1);

  // keep the finished state of the previous scene visible while the next one enters
  const prev = idx > 0 ? lines[idx - 1] : null;
  if (prev) {
    const fade = 1 - R.seg(t, prev.end, prev.end + 0.3);
    if (fade > 0) {
      const body = (pid) => {
        if (pid === 'hook') hookScene(ctx, s, lines[0], t - lines[0].start);
        else if (ctaLine && pid === ctaLine.id) ctaScene(ctx, s, ctaLine, t - ctaLine.start);
        else pointsScene(ctx, s, points, t, 99);
      };
      if (prev.id !== 'hook' && (!ctaLine || prev.id !== ctaLine.id)) {
        // points accumulate, nothing to fade: they are redrawn every frame anyway
      } else {
        crossfade(ctx, body, fade, prev.id, 0);
      }
    }
  }

  R.drawCaptions(ctx, s, lines, t);
  R.drawProgress(ctx, s, t, DURATION);
}
