// Shared reel library: geometry helpers, four swappable style packs, captions, cross-dissolve.
// A scene only draws content; every look decision lives in the style pack.
import { createCanvas } from '@napi-rs/canvas';

export const W = 1080, H = 1920;
// Instagram paints its own UI over the frame: keep content inside these bounds.
export const SAFE = { top: 240, bottom: 300, right: 130 };
export const CONTENT_TOP = SAFE.top;
export const CONTENT_BOTTOM = H - SAFE.bottom;

// --- math ---------------------------------------------------------------------
export const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
export const outCubic = v => 1 - Math.pow(1 - v, 3);
export const outExpo = v => v >= 1 ? 1 : 1 - Math.pow(2, -10 * v);
export const inOut = v => v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
export const lerp = (a, b, k) => a + (b - a) * k;

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function roundRect(c, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

export function wrap(c, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// Shrink until the line fits: the first reel shipped with a cropped headline.
export function fitFont(c, text, maxW, startSize, weight, family) {
  let size = startSize;
  c.font = `${weight} ${size}px ${family}`;
  while (size > 24 && c.measureText(text).width > maxW) {
    size -= 4;
    c.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

// --- style packs --------------------------------------------------------------
const UI = '"Segoe UI", Arial, sans-serif';
const MONO = 'Consolas, "Cascadia Mono", monospace';
const SERIF = 'Georgia, "Times New Roman", serif';
const BLACK = '"Segoe UI Black", "Arial Black", Arial, sans-serif';

export const STYLES = {
  'dark-clean': {
    label: 'тёмный чистый',
    bg: ['#0b0e15', '#05060a'], fg: '#f4f6fa', acc: '#7cf3c1', acc2: '#ffd166', dim: '#7b8499',
    panel: 'rgba(255,255,255,.05)', stroke: 'rgba(255,255,255,.10)', captionBg: 'rgba(6,8,13,.78)',
    radius: 32, head: UI, body: UI, mono: MONO, headWeight: '800',
    bgMotion: 'glow', enter: 'slide', titleStyle: 'upper', accentCase: 'as-is',
  },
  'terminal-mono': {
    label: 'терминал',
    bg: ['#04120a', '#000302'], fg: '#d6ffe4', acc: '#38ff9c', acc2: '#ffe066', dim: '#4f8a67',
    panel: 'rgba(56,255,156,.07)', stroke: 'rgba(56,255,156,.24)', captionBg: 'rgba(0,8,4,.82)',
    radius: 8, head: MONO, body: MONO, mono: MONO, headWeight: '700',
    bgMotion: 'scanlines', enter: 'type', titleStyle: 'upper', accentCase: 'as-is', prefix: '> ',
  },
  'neo-brutal': {
    label: 'нео-брутал',
    bg: ['#ffd23f', '#ffd23f'], fg: '#111111', acc: '#ff3b6b', acc2: '#1f6feb', dim: '#4a4a4a',
    panel: '#ffffff', stroke: '#111111', captionBg: '#ffffff',
    radius: 0, head: BLACK, body: UI, mono: MONO, headWeight: '900',
    bgMotion: 'stripes', enter: 'slam', titleStyle: 'upper', accentCase: 'upper', hardShadow: 14,
  },
  paper: {
    label: 'бумага',
    bg: ['#f6f1e6', '#eae1d1'], fg: '#1d1a15', acc: '#b24a2f', acc2: '#2f6b4f', dim: '#7a7264',
    panel: 'rgba(255,255,255,.66)', stroke: 'rgba(29,26,21,.20)', captionBg: 'rgba(255,255,255,.86)',
    radius: 6, head: SERIF, body: UI, mono: MONO, headWeight: '700',
    bgMotion: 'grain', enter: 'rise', titleStyle: 'as-is', accentCase: 'as-is',
  },
};

export function resolveStyle(name) {
  return STYLES[name] || STYLES['dark-clean'];
}

// --- pieces -------------------------------------------------------------------
export function drawBackground(ctx, s, t) {
  const g = ctx.createLinearGradient(0, 0, W * 0.35, H);
  g.addColorStop(0, s.bg[0]);
  g.addColorStop(1, s.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (s.bgMotion === 'glow') {
    const cx = W * 0.5 + Math.sin(t * 0.35) * 130;
    const cy = H * 0.42 + Math.cos(t * 0.27) * 90;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 620);
    rg.addColorStop(0, 'rgba(124,243,193,.10)');
    rg.addColorStop(1, 'rgba(124,243,193,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.035)';
    ctx.lineWidth = 1;
    for (let x = 60; x < W; x += 120) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  } else if (s.bgMotion === 'scanlines') {
    ctx.fillStyle = 'rgba(56,255,156,.045)';
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    const cx = W * 0.5, cy = 760 + Math.sin(t * 0.6) * 40;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 700);
    rg.addColorStop(0, 'rgba(56,255,156,.10)');
    rg.addColorStop(1, 'rgba(56,255,156,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  } else if (s.bgMotion === 'stripes') {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.22);
    ctx.fillStyle = 'rgba(17,17,17,.06)';
    for (let y = -H; y < H; y += 150) ctx.fillRect(-W, y, 2 * W, 60);
    ctx.restore();
  } else if (s.bgMotion === 'grain') {
    const rnd = mulberry32(99);
    ctx.fillStyle = 'rgba(29,26,21,.05)';
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * W, y = rnd() * H;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(29,26,21,.10)';
    ctx.lineWidth = 2;
    for (let y = 0; y < H; y += 96) { ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(W - 70, y); ctx.stroke(); }
  }
}

// panel with optional hard shadow (neo-brutal)
export function panel(ctx, s, x, y, w, h, fill) {
  if (s.hardShadow) {
    ctx.fillStyle = s.stroke;
    roundRect(ctx, x + s.hardShadow, y + s.hardShadow, w, h, s.radius);
    ctx.fill();
  }
  ctx.fillStyle = fill || s.panel;
  roundRect(ctx, x, y, w, h, s.radius);
  ctx.fill();
  ctx.strokeStyle = s.hardShadow ? s.stroke : s.stroke;
  ctx.lineWidth = s.hardShadow ? 5 : 2;
  roundRect(ctx, x, y, w, h, s.radius);
  ctx.stroke();
}

export function badge(ctx, s, t, text) {
  const e = outCubic(seg(t, 0.1, 0.7));
  ctx.save();
  ctx.globalAlpha = e;
  ctx.translate(0, (1 - e) * -30);
  const w = 90 + ctx.measureText(text).width;
  ctx.font = `600 28px ${s.body}`;
  const bw = 76 + ctx.measureText(text).width;
  panel(ctx, s, 70, CONTENT_TOP, bw, 62, s.panel);
  ctx.fillStyle = s.acc;
  ctx.beginPath(); ctx.arc(102, CONTENT_TOP + 31, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.dim;
  ctx.font = `600 28px ${s.body}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 126, CONTENT_TOP + 33);
  ctx.restore();
}

// word-by-word layout, so a single word can be highlighted while it is spoken
export function layoutWords(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const spaceW = ctx.measureText(' ').width;
  const rows = [];
  let row = { items: [], width: 0 };
  for (const w of words) {
    const ww = ctx.measureText(w).width;
    const extra = row.items.length ? spaceW + ww : ww;
    if (row.items.length && row.width + extra > maxW) { rows.push(row); row = { items: [], width: 0 }; }
    const x = row.width + (row.items.length ? spaceW : 0);
    row.items.push({ text: w, x, width: ww });
    row.width = x + ww;
  }
  if (row.items.length) rows.push(row);
  return rows;
}

// Which phrase owns this moment. Inside a phrase -> that phrase; inside the 0.28 s pause
// between phrases -> HOLD the previous one. Falling through to the last line made the CTA
// flash in every gap, which the contact sheet caught at 4.6 s of reel 002.
export function indexAt(lines, t) {
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (t >= lines[i].start) idx = i;
    if (t >= lines[i].start && t < lines[i].end) return i;
  }
  return idx;
}

export function lineAt(lines, t) {
  return lines[indexAt(lines, t)];
}

export function drawCaptions(ctx, s, lines, t) {
  const line = lineAt(lines, t);
  if (!line) return;
  const lt = t - line.start;
  const a = outCubic(seg(lt, 0.02, 0.26));
  const isCta = line.id === 'cta';
  const size = 64, rowH = 84;

  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${size}px ${s.body}`;
  const spaceW = ctx.measureText(' ').width;
  const rows = layoutWords(ctx, line.text, W - 300);
  const boxH = rows.length * rowH + 62;
  const top = CONTENT_BOTTOM - boxH - 24;
  panel(ctx, s, 90, top, W - 180, boxH, s.captionBg);

  // line.words comes from tools/tts.mjs: measured word boundaries inside this phrase
  const wInfo = Array.isArray(line.words) ? line.words : [];
  let wi = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const rp = outCubic(seg(lt, 0.02 + r * 0.05, 0.26 + r * 0.05));
    const y = top + 62 + r * rowH + (1 - rp) * 14;
    let x = (W - row.width) / 2;
    for (const item of row.items) {
      const info = wInfo[wi];
      const active = !!info && t >= info.start && t < info.end;
      const spoken = !!info && t >= info.end;
      ctx.globalAlpha = a * rp * (active || spoken || !wInfo.length ? 1 : 0.45);
      if (active) {
        ctx.fillStyle = s.acc;
        roundRect(ctx, x - 10, y - size * 0.74, item.width + 20, size * 1.48, 12);
        ctx.globalAlpha = a * rp * 0.16;
        ctx.fill();
        ctx.globalAlpha = a * rp;
      }
      ctx.fillStyle = active ? s.acc : (isCta ? s.acc : s.fg);
      ctx.fillText(item.text, x, y);
      x += item.width + spaceW;
      wi++;
    }
  }
  ctx.restore();
}

export function drawProgress(ctx, s, t, duration) {
  const w = W - 180, x = 90, y = CONTENT_BOTTOM - 10;
  const p = clamp01(t / duration);
  ctx.fillStyle = s.hardShadow ? 'rgba(17,17,17,.25)' : 'rgba(128,128,128,.25)';
  roundRect(ctx, x, y, w, 8, 4); ctx.fill();
  ctx.fillStyle = s.acc;
  roundRect(ctx, x, y, w * p, 8, 4); ctx.fill();
}

// Cross-dissolve helper: draws a finished scene into a scratch canvas and composites it
// with falling alpha, so no frame goes empty between two phrases.
export function makeCrossfade() {
  const scratch = createCanvas(W, H);
  return function withAlpha(ctx, fn, alpha, t, lt) {
    if (alpha >= 0.995) { fn(ctx, t, lt); return; }
    const sctx = scratch.getContext('2d');
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, W, H);
    fn(sctx, t, lt);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(scratch, 0, 0);
    ctx.restore();
  };
}
