import { createCanvas } from '@napi-rs/canvas';

// Пиксельная библиотека для серии «ИИ на практике».
// Логический кадр 270×480, апскейл целым числом, 7 цветов, ступенчатая анимация.
//
//   import { setup, C, LW, LH, SC, bg, hud, windowBox, txt, wrap, robot, heart,
//            bubble, badge, barHp, segBar, dither, vgrad, glitch, step, scanlines,
//            icon, label, plate, stamp } from '../../tools/pixel-lib.mjs';
//
// Сцена обязана: export const meta = { W, H, FPS, DURATION }; export function draw(ctx, t, env).

// ---------- геометрия ----------
export const LW = 270, LH = 480, SC = 4;
export const W = LW * SC, H = LH * SC;

// ---------- палитра: семь цветов ----------
export const C = {
  black: '#000000', navy: '#1D2B53', plum: '#7E2553',
  white: '#FFF1E8', lime: '#00E436', red: '#FF004D', yellow: '#FFEC27',
};

// ---------- шрифты ----------
export const PS = '"Press Start 2P",monospace';
export const PF = '"Pixelify Sans",sans-serif';
export const DG = '"DotGothic16",monospace';
export const FS = 1.65;        // множитель кегля на всю серию

// ---------- время и математика ----------
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const step = (t, fps = 12) => Math.floor(t * fps) / fps;
export const lerp = (a, b, k) => a + (b - a) * k;
export const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- примитивы ----------
export function rect(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function frame(ctx, x, y, w, h, col = C.white, th = 2) {
  rect(ctx, x, y, w, th, col);
  rect(ctx, x, y + h - th, w, th, col);
  rect(ctx, x, y, th, h, col);
  rect(ctx, x + w - th, y, th, h, col);
  if (th >= 2) {
    ctx.globalAlpha = .35;
    rect(ctx, x + th, y + th, w - th * 2, 1, C.white);
    rect(ctx, x + th, y + th, 1, h - th * 2, C.white);
    ctx.globalAlpha = 1;
  }
}

// окно как в эталоне: тень, рамка, чёрная подложка
export function windowBox(ctx, x, y, w, h, col = C.white) {
  rect(ctx, x - 2, y - 2, w + 4, h + 4, C.black);
  frame(ctx, x, y, w, h, col, 2);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, C.black);
}

// ---------- текст ----------
export function txt(ctx, s, x, y, size, col, align = 'left', maxW = 0, font = PS, weight = 400) {
  ctx.save();
  const px = Math.round(size * FS);
  ctx.font = `${weight} ${px}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  if (maxW) {
    const w = ctx.measureText(s).width;
    if (w > maxW) ctx.font = `${weight} ${Math.max(4, Math.floor(px * maxW / w))}px ${font}`;
  }
  ctx.fillStyle = col;
  ctx.fillText(s, Math.round(x), Math.round(y));
  ctx.restore();
}

export function wrap(ctx, s, x, y, size, col, maxW, lh) {
  const px = Math.round(size * FS);
  const stepY = Math.round(lh * FS);
  const words = s.split(' ');
  let line = '', yy = y;
  words.forEach(w => {
    const test = line ? line + ' ' + w : w;
    ctx.font = `400 ${px}px ${PS}`;
    if (ctx.measureText(test).width > maxW && line) {
      txt(ctx, line, x, yy, size, col, 'left', maxW);
      line = w; yy += stepY;
    } else line = test;
  });
  if (line) txt(ctx, line, x, yy, size, col, 'left', maxW);
  return yy + stepY;
}

// ---------- дизеринг ----------
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const DIAMOND = [[8, 6, 4, 2], [6, 0, 0, 4], [4, 0, 0, 6], [2, 4, 6, 8]];

export function dither(ctx, x, y, w, h, col, density = .5, oy = 0, pat = BAYER) {
  ctx.fillStyle = col;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (pat[(j + oy) % 4][i % 4] / 16 < density) ctx.fillRect(x + i, y + j, 1, 1);
  }
}
export function vgrad(ctx, x, y, w, h, col) {
  for (let j = 0; j < h; j++) dither(ctx, x, y + j, w, 1, col, 1 - j / h, j);
}

// ---------- фон ----------
export function bg(ctx, seed = 0, opts = {}) {
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3);
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd(i) * LW), y = Math.floor(rnd(i + 40) * (LH - 60));
    rect(ctx, x, y, 1, 1, C.white);
  }
  if (opts.wall !== false) wall(ctx);
}

export function wall(ctx) {
  const wy = LH - 30;
  rect(ctx, 0, wy, LW, 30, C.plum);
  for (let r = 0; r < 3; r++) {
    const yy = wy + r * 10;
    rect(ctx, 0, yy, LW, 1, C.navy);
    for (let i = -1; i < 10; i++) rect(ctx, i * 28 + (r % 2 ? 14 : 0), yy, 1, 10, C.navy);
  }
  rect(ctx, 0, wy, LW, 1, C.white);
}

export function hud(ctx, right = 'МИФ 1-1') {
  txt(ctx, 'ИИ НА ПРАКТИКЕ', 8, 6, 6, C.white);
  txt(ctx, right, 8, 17, 5, C.white);
  heart(ctx, LW - 44, 6, 3, C.red);
  heart(ctx, LW - 30, 6, 3, C.red);
  heart(ctx, LW - 16, 6, 3, '#5a3a4a');
  rect(ctx, 6, 28, LW - 12, 1, '#8a6a8a');
}


// ---------- живой фон ----------
// Четыре слоя с разной скоростью движения:
//   0.00 — кладка внизу (стоит)
//   0.15 — звёзды (медленно дрейфуют и мерцают)
//   0.30 — дизеринг-градиент (паттерн ползёт вбок)
//   1.00 — скан-полосы и пылинки (быстро)
export function bgAnim(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;        // общая скорость
  const stars = opts.stars ?? 34;
  const scan = opts.scan !== false;
  const ripple = opts.ripple !== false;
  const hue = opts.hue ?? 0;            // 0 — navy→plum, 1 — plum→navy
  const top = hue ? C.plum : C.navy;
  const bot = hue ? C.navy : C.plum;

  // слой 1: градиент с ползущим паттерном
  rect(ctx, 0, 0, LW, LH, top);
  const ox = Math.floor((t * 3 * drift) % 4);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3);
    dither(ctx, 0, j, LW, 1, bot, d, j + 0, DIAMOND);
  }
  // второй проход со сдвигом — паттерн «дышит»
  ctx.save();
  ctx.globalAlpha = .35;
  for (let j = 0; j < LH; j += 2) {
    const d = Math.pow(j / LH, 1.3);
    dither(ctx, ox, j, LW, 1, bot, d * .8, j + 2, DIAMOND);
  }
  ctx.restore();

  // слой 2: звёзды — дрейф вниз + мерцание
  for (let i = 0; i < stars; i++) {
    const sp = 3 + rnd(i + 2) * 7;
    const x = Math.floor(rnd(i) * LW + Math.sin(t * .35 * drift + i) * 6) % LW;
    const y = Math.floor((rnd(i + 40) * LH + t * sp * drift) % (LH - 34));
    const tw = .45 + .55 * Math.abs(Math.sin(t * (1.2 + rnd(i + 7) * 2.4) + i));
    ctx.globalAlpha = tw;
    const sz = rnd(i + 13) > .82 ? 2 : 1;
    rect(ctx, x < 0 ? x + LW : x, y, sz, sz, C.white);
    ctx.globalAlpha = 1;
  }

  // слой 3: пылинки чуть быстрее
  ctx.save();
  for (let i = 0; i < 10; i++) {
    const x = Math.floor((rnd(i + 90) * LW + t * (10 + rnd(i) * 16) * drift) % LW);
    const y = Math.floor((rnd(i + 120) * (LH - 40) + t * (16 + rnd(i + 3) * 20) * drift) % (LH - 40));
    ctx.globalAlpha = .32;
    rect(ctx, x, y, 1, 2, i % 3 ? C.plum : C.yellow);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // слой 4: скан-полосы ползут вниз
  if (scan) {
    ctx.save();
    ctx.globalAlpha = .05;
    ctx.fillStyle = C.black;
    const off = Math.floor((t * 10 * drift) % 8);
    for (let j = off - 8; j < LH; j += 8) ctx.fillRect(0, j, LW, 1);
    ctx.restore();
  }

  // кладка с бегущей подсветкой
  if (opts.wall !== false) {
    const wy = LH - 30;
    // кладка контрастна нижнему слою фона: сверху navy — кладка navy не видна, поэтому берём противоположный
    const wallCol = hue ? C.plum : C.navy;
    rect(ctx, 0, wy, LW, 30, wallCol);
    for (let r = 0; r < 3; r++) {
      const yy = wy + r * 10;
      rect(ctx, 0, yy, LW, 1, C.black);
      for (let i = -1; i < 10; i++) rect(ctx, i * 28 + (r % 2 ? 14 : 0), yy, 1, 10, C.black);
    }
    rect(ctx, 0, wy, LW, 1, C.white);
    if (ripple) {
      // волна света пробегает по кладке
      const cx = ((t * 46 * drift) % (LW + 80)) - 40;
      for (let i = 0; i < 18; i++) {
        const xx = Math.round(cx - i * 4);
        if (xx < 0 || xx > LW) continue;
        ctx.globalAlpha = .28 * (1 - i / 18);
        rect(ctx, xx, wy + 1, 3, 29, C.white);
        ctx.globalAlpha = 1;
      }
    }
  }
}

// Параллакс для контента: сдвигает слой окна на k от общего времени.
export function layerShift(t, k, speed = 2) {
  return { x: Math.round(Math.sin(t * .5 * speed) * k), y: Math.round(Math.cos(t * .37 * speed) * k * .6) };
}


// ---------- варианты фона ----------
// Все принимают (ctx, t, opts) и рисуют в логических координатах 270×480.

const GLITCH_CHARS = '#@%&$*+=~^<>/\\|';

// ГОРОД: небо с луной, два слоя зданий с окнами, дорога с разметкой
export function bgCity(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  const view = opts.view ?? 'day';   // 'day' | 'night'

  // небо
  const top = view === 'night' ? C.black : C.navy;
  const bot = view === 'night' ? C.navy : C.plum;
  rect(ctx, 0, 0, LW, LH, top);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.4);
    dither(ctx, 0, j, LW, 1, bot, d, j, DIAMOND);
  }

  // звёзды (только ночью)
  if (view === 'night') {
    for (let i = 0; i < 30; i++) {
      const x = Math.floor(rnd(i) * LW);
      const y = Math.floor(rnd(i + 12) * LH * .55);
      ctx.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 1.6 + i));
      rect(ctx, x, y, 1, 1, C.white);
      ctx.globalAlpha = 1;
    }
  }

  // луна
  const mx = 210, my = 64;
  rect(ctx, mx - 12, my - 12, 24, 24, C.white);
  rect(ctx, mx - 16, my - 6, 4, 12, C.white);
  rect(ctx, mx + 12, my - 6, 4, 12, C.white);
  rect(ctx, mx - 6, my - 16, 12, 4, C.white);
  rect(ctx, mx - 6, my + 12, 12, 4, C.white);
  rect(ctx, mx - 6, my - 4, 3, 3, C.plum);
  rect(ctx, mx + 3, my + 2, 2, 2, C.plum);

  // дальние здания — медленный параллакс
  const farOff = Math.floor((t * 2 * drift) % 40);
  for (let k = -1; k < 8; k++) {
    const bx = k * 40 - farOff;
    const h = 90 + Math.floor(rnd(k + 3) * 80);
    const w = 26 + Math.floor(rnd(k + 9) * 10);
    rect(ctx, bx, LH - 70 - h, w, h, C.plum);
    // крыша
    rect(ctx, bx + 3, LH - 70 - h - 4, w - 6, 4, C.plum);
  }

  // ближние здания — быстрее, с окнами
  const nearOff = Math.floor((t * 6 * drift) % 54);
  for (let k = -1; k < 6; k++) {
    const bx = k * 54 - nearOff;
    const h = 120 + Math.floor(rnd(k + 21) * 90);
    const w = 40;
    rect(ctx, bx, LH - 46 - h, w, h, C.black);
    ctx.strokeStyle = C.plum; ctx.lineWidth = 1;
    ctx.strokeRect(bx + .5, LH - 46 - h + .5, w - 1, h - 1);
    // окна: часть горит, часть мигает
    for (let wy = 0; wy < Math.floor(h / 14); wy++) {
      for (let wx = 0; wx < 3; wx++) {
        const idx = k * 97 + wy * 7 + wx;
        const on = rnd(idx) > .45;
        const flick = rnd(idx + 5) > .93 ? (Math.sin(t * 6 + idx) > 0 ? 1 : 0) : 1;
        if (on && flick) rect(ctx, bx + 7 + wx * 11, LH - 46 - h + 10 + wy * 14, 6, 7, rnd(idx + 9) > .7 ? C.yellow : C.plum);
      }
    }
  }

  // дорога
  const roadY = LH - 46;
  rect(ctx, 0, roadY, LW, 46, C.black);
  rect(ctx, 0, roadY, LW, 2, C.plum);
  const dash = Math.floor((t * 40 * drift) % 24);
  for (let x = -24; x < LW + 24; x += 24) {
    rect(ctx, x + dash, roadY + 22, 12, 3, C.yellow);
  }
}

// ТЕРМИНАЛ: чёрный экран, бегущие строки, курсор
const TERM_LINES = [
  '> init model',
  'load weights .... ok',
  'context 8192',
  'temperature 0.7',
  '> analyze question',
  'warning: no source',
  'answer: confident',
  'confidence: 0.93',
  '> user: really?',
  'hmm ...',
];
export function bgTerminal(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);

  // лёгкий дизеринг-градиент, чтобы не было абсолютно плоского чёрного
  ctx.save();
  ctx.globalAlpha = .35;
  for (let j = 0; j < LH; j += 2) {
    const d = Math.pow(j / LH, 1.5) * .5;
    dither(ctx, 0, j, LW, 1, C.navy, d, j, DIAMOND);
  }
  ctx.restore();

  // строки ползут вверх
  const scroll = (t * 10 * drift) % 16;
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const line = TERM_LINES[(i + Math.floor(t * .8)) % TERM_LINES.length];
    const y = Math.round(LH - 40 - i * 16 + scroll);
    if (y < 32 || y > LH - 30) continue;
    const fresh = i === 0;
    ctx.globalAlpha = fresh ? 1 : Math.max(.12, .5 - i * .02);
    txt(ctx, line, 10, y, 4, fresh ? C.lime : C.lime, 'left', LW - 20);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // курсор
  if (Math.floor(t * 3) % 2 === 0) {
    rect(ctx, 10, LH - 40 - Math.round(scroll) + 14, 5, 8, C.lime);
  }

  // скан-линии
  ctx.save();
  ctx.globalAlpha = .12;
  ctx.fillStyle = C.black;
  for (let j = 0; j < LH; j += 3) ctx.fillRect(0, j, LW, 1);
  ctx.restore();

  // рамка экрана
  rect(ctx, 0, 28, LW, 1, C.lime);
  rect(ctx, 0, LH - 30, LW, 1, C.lime);
}

// ЛАБОРАТОРИЯ: пол в перспективе, приборы с индикаторами, пульсация
export function bgLab(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  // стена
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH * .62; j++) {
    const d = Math.pow(j / (LH * .62), 1.6) * .55;
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }

  // плитка на стене
  ctx.save();
  ctx.globalAlpha = .18;
  for (let x = 0; x < LW; x += 30) rect(ctx, x, 0, 1, LH * .62, C.white);
  for (let y = 40; y < LH * .62; y += 30) rect(ctx, 0, y, LW, 1, C.white);
  ctx.restore();

  // приборы на стене
  const panels = [
    { x: 18, y: 120, w: 70, h: 54 },
    { x: 100, y: 96, w: 56, h: 78 },
    { x: 172, y: 130, w: 80, h: 44 },
  ];
  panels.forEach((p, i) => {
    rect(ctx, p.x, p.y, p.w, p.h, C.black);
    frame(ctx, p.x, p.y, p.w, p.h, C.plum, 2);
    // индикаторы
    for (let k = 0; k < 4; k++) {
      const on = Math.sin(t * (2 + k * .7) * drift + i + k) > 0;
      rect(ctx, p.x + 6 + k * 8, p.y + 6, 5, 5, on ? (k % 2 ? C.lime : C.red) : C.navy);
    }
    // полоски-шкалы
    for (let k = 0; k < 3; k++) {
      const w = Math.round((p.w - 14) * (0.3 + 0.3 * Math.abs(Math.sin(t * (.6 + k * .3) * drift + i))));
      rect(ctx, p.x + 6, p.y + 20 + k * 10, w, 4, [C.lime, C.yellow, C.red][k]);
    }
  });

  // пол в перспективе
  const hy = LH * .62;
  rect(ctx, 0, hy, LW, LH - hy, C.plum);
  rect(ctx, 0, hy, LW, 2, C.white);
  ctx.save();
  ctx.globalAlpha = .35;
  for (let i = -10; i <= 10; i++) {
    ctx.strokeStyle = C.navy; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(LW / 2 + i * 16, hy); ctx.lineTo(LW / 2 + i * 90, LH); ctx.stroke();
  }
  const off = (t * .5 * drift) % 1;
  for (let j = 0; j < 12; j++) {
    const z = (j + off) / 12;
    const y = hy + (LH - hy) * Math.pow(z, 1.8);
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, Math.round(y), LW, 1);
  }
  ctx.restore();
}

// Подземелье/трубы — пятый вариант на будущее
export function bgTunnel(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3) * .8;
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }
  const off = (t * 30 * drift) % 40;
  ctx.save();
  for (let j = 0; j < 10; j++) {
    const z = ((j * 40 + off) % 400) / 400;
    const w = Math.round(LW * (.2 + z * 1.1));
    const h = Math.round(LH * (.2 + z * 1.1));
    const x = (LW - w) / 2, y = (LH - h) / 2;
    frame(ctx, x, y, w, h, j % 2 ? C.plum : C.navy, 2);
  }
  ctx.restore();
}


// КОСМОС: туманность, звёзды в три слоя, планета с кольцом
export function bgCosmos(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);

  // туманность: два пятна дизерингом
  for (let j = 0; j < LH; j++) {
    const d1 = Math.max(0, 1 - Math.abs(j - 150) / 190) * .55;
    dither(ctx, 0, j, LW, 1, C.navy, d1, j, DIAMOND);
  }
  for (let j = 0; j < LH; j++) {
    const d2 = Math.max(0, 1 - Math.abs(j - 330) / 140) * .45;
    dither(ctx, 0, j, LW, 1, C.plum, d2, j + 2, DIAMOND);
  }

  // звёзды: три слоя с разной скоростью
  for (let layer = 0; layer < 3; layer++) {
    const n = 40 - layer * 8;
    const sp = (2 + layer * 6) * drift;
    for (let i = 0; i < n; i++) {
      const x = Math.floor((rnd(i + layer * 31) * LW + t * sp * .4) % LW);
      const y = Math.floor((rnd(i + layer * 17 + 5) * LH + t * sp) % LH);
      const a = [.45, .7, 1][layer];
      ctx.globalAlpha = a * (.55 + .45 * Math.abs(Math.sin(t * 1.8 + i)));
      const sz = layer === 2 ? 2 : 1;
      rect(ctx, x, y, sz, sz, C.white);
      ctx.globalAlpha = 1;
    }
  }

  // планета: круг построчно
  const px = 200, py = 128, pr = 36;
  for (let j = -pr; j <= pr; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, pr * pr - j * j)));
    if (!w) continue;
    rect(ctx, px - w, py + j, w * 2, 1, C.plum);
  }
  // тень справа
  for (let j = -pr; j <= pr; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, pr * pr - j * j)));
    if (!w) continue;
    rect(ctx, px + Math.round(w * .45), py + j, w - Math.round(w * .45), 1, C.navy);
  }
  // блик сверху слева
  for (let j = -pr + 8; j <= -pr + 26; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, pr * pr - j * j)));
    const w2 = Math.round(Math.sqrt(Math.max(0, (pr - 16) * (pr - 16) - j * j)));
    if (w > w2) rect(ctx, px - w + 6, py + j, Math.max(2, Math.round((w - w2) * .9)), 1, C.white);
  }
  // кольцо: эллипс поперёк планеты
  ctx.save();
  ctx.globalAlpha = .8;
  for (let i = -pr - 26; i <= pr + 26; i++) {
    const k = i / (pr + 26);
    const ry = Math.round(Math.sqrt(Math.max(0, 1 - k * k)) * 10);
    const yy = py + 6;
    rect(ctx, px + i, yy - ry, 1, 1, C.yellow);
    rect(ctx, px + i, yy + ry, 1, 1, C.yellow);
  }
  ctx.restore();

  // летящие пиксели
  for (let i = 0; i < 8; i++) {
    const x = Math.floor((rnd(i + 70) * LW + t * (22 + i * 4) * drift) % LW);
    const y = Math.floor((rnd(i + 80) * LH + t * (14 + i * 3) * drift) % LH);
    ctx.globalAlpha = .6;
    rect(ctx, x, y, 2, 2, i % 2 ? C.lime : C.white);
    ctx.globalAlpha = 1;
  }
}

// ОФИС: стол, монитор с кодом, лампа, окно с ночным городом
export function bgOffice(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  // стена
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH * .7; j++) {
    const d = Math.pow(j / (LH * .7), 1.5) * .5;
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }

  // окно с городом
  const wx = 22, wy = 60, ww = 110, wh = 120;
  rect(ctx, wx, wy, ww, wh, C.black);
  frame(ctx, wx, wy, ww, wh, C.plum, 2);
  for (let i = 0; i < 6; i++) {
    const bx = wx + 6 + i * 18;
    const bh = 30 + Math.floor(rnd(i) * 50);
    rect(ctx, bx, wy + wh - 6 - bh, 14, bh, C.navy);
    for (let k = 0; k < Math.floor(bh / 8); k++) {
      if (rnd(i * 9 + k) > .5) rect(ctx, bx + 3, wy + wh - 4 - k * 8 - 6, 3, 3, C.yellow);
    }
  }
  rect(ctx, wx + ww / 2, wy, 2, wh, C.plum);

  // монитор
  const mx = 150, my = 110, mw = 100, mh = 66;
  rect(ctx, mx, my, mw, mh, C.black);
  frame(ctx, mx, my, mw, mh, C.white, 2);
  // код в мониторе
  const lines = ['> fix bug', '  if (x) {', '  return ok', '  }', '> run tests'];
  for (let i = 0; i < 5; i++) {
    const live = i === Math.floor((t * 2 * drift) % 5);
    txt(ctx, lines[i], mx + 6, my + 6 + i * 10, 3, live ? C.lime : C.plum, 'left', mw - 12);
  }
  // подставка
  rect(ctx, mx + mw / 2 - 8, my + mh, 16, 8, C.plum);
  rect(ctx, mx + mw / 2 - 22, my + mh + 8, 44, 4, C.plum);

  // стол
  const ty = 250;
  rect(ctx, 0, ty, LW, LH - ty, C.navy);
  rect(ctx, 0, ty, LW, 3, C.plum);
  // лампы/блики на столе
  ctx.save();
  ctx.globalAlpha = .25;
  for (let i = 0; i < 3; i++) {
    const lx = 40 + i * 90;
    rect(ctx, lx, ty + 6, 60, 2, C.yellow);
  }
  ctx.restore();

  // кружка и бумаги
  rect(ctx, 40, ty - 14, 18, 14, C.plum);
  rect(ctx, 42, ty - 18, 14, 4, C.plum);
  rect(ctx, 200, ty - 4, 40, 4, C.white);
  rect(ctx, 206, ty - 9, 40, 4, C.white);

  // лампа-блик сверху
  ctx.save();
  ctx.globalAlpha = .18;
  for (let i = 0; i < 8; i++) dither(ctx, 150 + i, 0, 90 - i * 10, 40, C.yellow, .5 - i * .05, i);
  ctx.restore();
}

// ЛЕНТА СОЦСЕТЕЙ: карточки едут вверх, сердечки всплывают, скроллбар
export function bgFeed(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);
  for (let j = 0; j < LH; j++) {
    dither(ctx, 0, j, LW, 1, C.navy, .3, j, DIAMOND);
  }

  // карточки ленты
  const cardH = 92, gap = 10, speed = 16 * drift;
  const off = (t * speed) % (cardH + gap);
  for (let k = -1; k < 6; k++) {
    const y = 40 + k * (cardH + gap) - off;
    if (y > LH - 20) continue;
    rect(ctx, 22, y, LW - 60, cardH, C.white);
    rect(ctx, 24, y + 2, LW - 64, cardH - 4, C.navy);
    // аватар
    rect(ctx, 32, y + 10, 16, 16, C.plum);
    rect(ctx, 36, y + 14, 8, 8, C.yellow);
    // строки текста
    const idx = k + Math.floor(t * speed / (cardH + gap));
    for (let l = 0; l < 3; l++) {
      const w = Math.round((LW - 110) * (0.5 + 0.5 * rnd(idx * 7 + l)));
      rect(ctx, 56, y + 12 + l * 9, w, 4, l === 0 ? C.plum : C.white);
    }
    // лайки
    heart(ctx, 32, y + 62, 2, rnd(idx) > .5 ? C.red : C.plum);
    rect(ctx, 50, y + 64, 14, 3, C.white);
  }

  // всплывающие сердечки
  for (let i = 0; i < 6; i++) {
    const ph = (t * .8 * drift + i * .37) % 1;
    const x = 200 + Math.round(Math.sin(ph * 6 + i) * 12);
    const y = Math.round(LH - 80 - ph * 220);
    ctx.globalAlpha = (1 - ph) * .9;
    heart(ctx, x, y, 2, C.red);
    ctx.globalAlpha = 1;
  }

  // скроллбар
  rect(ctx, LW - 20, 40, 5, LH - 80, C.plum);
  const barH = 70;
  const barY = 40 + ((t * 40 * drift) % (LH - 80 - barH));
  rect(ctx, LW - 20, barY, 5, barH, C.white);
}

// SYNTHWAVE: сетка в перспективе, солнце с полосами
export function bgGrid(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  const hy = Math.round(LH * .55);
  rect(ctx, 0, 0, LW, hy, C.black);
  for (let j = 0; j < hy; j++) {
    const d = Math.pow(j / hy, 1.8);
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }

  // звёзды
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd(i) * LW);
    const y = Math.floor(rnd(i + 9) * hy * .7);
    ctx.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 1.4 + i));
    rect(ctx, x, y, 1, 1, C.white);
    ctx.globalAlpha = 1;
  }

  // солнце
  const sx = LW / 2, sy = hy - 40, sr = 54;
  for (let i = -sr; i <= sr; i++) {
    const h = Math.round(Math.sqrt(Math.max(0, sr * sr - i * i)));
    rect(ctx, sx + i, sy - h, 1, h * 2, C.yellow);
  }
  // полосы на солнце
  for (let k = 0; k < 5; k++) {
    const yy = sy + 8 + k * 9;
    rect(ctx, sx - sr, yy, sr * 2, 2 + k, C.black);
  }

  // земля
  rect(ctx, 0, hy, LW, LH - hy, C.black);
  rect(ctx, 0, hy, LW, 2, C.plum);

  // перспективная сетка
  ctx.save();
  ctx.strokeStyle = C.plum;
  ctx.lineWidth = 1;
  for (let i = -14; i <= 14; i++) {
    ctx.beginPath(); ctx.moveTo(sx + i * 6, hy); ctx.lineTo(sx + i * 62, LH); ctx.stroke();
  }
  const off = (t * .9 * drift) % 1;
  for (let j = 0; j < 14; j++) {
    const z = (j + off) / 14;
    const y = hy + (LH - hy) * Math.pow(z, 2.2);
    ctx.fillStyle = C.plum;
    ctx.fillRect(0, Math.round(y), LW, 1);
  }
  ctx.restore();

  // бегущие точки по линиям
  for (let i = 0; i < 5; i++) {
    const ph = (t * .7 * drift + i * .2) % 1;
    const y = hy + (LH - hy) * Math.pow(ph, 2.2);
    const x = sx + (i - 2) * (6 + ph * 56);
    rect(ctx, Math.round(x), Math.round(y), 2, 2, C.yellow);
  }
}


// МАТРИЦА: колонки символов падают вниз, голова яркая, хвост затухает
export function bgMatrix(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);
  for (let j = 0; j < LH; j += 2) {
    dither(ctx, 0, j, LW, 1, C.navy, .25, j, DIAMOND);
  }

  const COLS = 18, CW = Math.ceil(LW / COLS);
  for (let c = 0; c < COLS; c++) {
    const speed = (28 + rnd(c) * 46) * drift;            // px/с
    const len = 6 + Math.floor(rnd(c + 40) * 10);         // символов в хвосте
    const head = ((t * speed + rnd(c + 7) * 400) % (LH + len * 8)) - len * 8;
    for (let k = 0; k < len; k++) {
      const y = Math.round(head - k * 8);
      if (y < -8 || y > LH) continue;
      const fade = 1 - k / len;
      ctx.globalAlpha = k === 0 ? 1 : Math.max(.08, fade * .85);
      const col = k === 0 ? C.white : (k < 3 ? C.lime : C.lime);
      // «глиф»: прямоугольник + точка
      const x = c * CW + 1;
      rect(ctx, x, y, 4, 1, col);
      if (rnd(c * 13 + k + Math.floor(t * 6)) > .5) rect(ctx, x + 1, y + 2, 2, 1, col);
      else rect(ctx, x, y + 2, 1, 3, col);
      ctx.globalAlpha = 1;
    }
  }

  // скан-линии
  ctx.save();
  ctx.globalAlpha = .1;
  ctx.fillStyle = C.black;
  for (let j = 0; j < LH; j += 3) ctx.fillRect(0, j, LW, 1);
  ctx.restore();
}

// ПУСТЫНЯ: солнце, дюны, кактусы, летящая пыль
export function bgDesert(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;

  // небо: жёлтый сверху к plum внизу
  rect(ctx, 0, 0, LW, LH, C.yellow);
  for (let j = 0; j < LH * .56; j++) {
    const d = Math.pow(j / (LH * .56), .8);
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }

  // солнце
  const sx = 90, sy = 96, sr = 40;
  for (let j = -sr; j <= sr; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, sr * sr - j * j)));
    if (w) rect(ctx, sx - w, sy + j, w * 2, 1, C.white);
  }
  for (let j = -sr + 6; j <= sr - 6; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, (sr - 10) * (sr - 10) - j * j)));
    if (w) rect(ctx, sx - w, sy + j, w * 2, 1, C.yellow);
  }

  // дюны: три гребня, небо заканчивается выше
  const duneBase = [LH * .56, LH * .68, LH * .82];
  const duneCol = [C.plum, C.navy, C.black];
  duneBase.forEach((base, d) => {
    const off = (t * (6 + d * 4) * drift) % 80;
    for (let x = 0; x < LW; x++) {
      const wave = Math.sin((x + off) * (.03 + d * .01)) * (10 + d * 6)
                 + Math.sin((x + off) * .011) * (14 + d * 8);
      const y = Math.round(base + wave);
      rect(ctx, x, y, 1, LH - y, duneCol[d]);
    }
  });

  // кактусы
  [46, 208].forEach((cx, i) => {
    const off0 = (t * 6 * drift) % 80;
    const by = Math.round(LH * .56
      + Math.sin((cx + off0) * .03) * 10
      + Math.sin((cx + off0) * .011) * 14);
    rect(ctx, cx, by - 34, 5, 34, C.black);
    rect(ctx, cx - 7, by - 24, 5, 3, C.black);
    rect(ctx, cx - 7, by - 24, 3, 12, C.black);
    rect(ctx, cx + 6, by - 30, 5, 3, C.black);
    rect(ctx, cx + 8, by - 30, 3, 10, C.black);
  });

  // пыль летит вбок
  for (let i = 0; i < 16; i++) {
    const x = Math.floor((rnd(i) * LW + t * (30 + rnd(i + 3) * 40) * drift) % LW);
    const y = Math.floor(LH * .55 + rnd(i + 9) * LH * .35);
    ctx.globalAlpha = .35;
    rect(ctx, x, y, 2, 1, C.white);
    ctx.globalAlpha = 1;
  }
}

// ПОДВОДНЫЙ: морская палитра — navy, lime, white. Свет сверху, глубина снизу.
export function bgUnderwater(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;

  // вода: у поверхности светло-синяя, в глубине почти чёрная
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(Math.max(0, j / LH - .25) / .75, .8) * .95;
    dither(ctx, 0, j, LW, 1, C.black, d, j, DIAMOND);
  }
  // лёгкий зелёный оттенок у поверхности — не больше 12%, иначе получается кислота
  for (let j = 0; j < LH * .40; j++) {
    const d = (1 - j / (LH * .40)) * .055;
    dither(ctx, 0, j, LW, 1, C.lime, d, j, BAYER);
  }

  // лучи света сверху — белые, широкие, медленно качаются
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const sway = Math.sin(t * .35 * drift + i * 1.7) * 12;
    const x0 = 20 + i * 56 + sway;
    for (let k = 0; k < 12; k++) {
      ctx.globalAlpha = .07 + .09 * (1 - k / 12);
      rect(ctx, Math.round(x0 + k * 3), k * 26, 16 - k, 26, C.white);
    }
  }
  ctx.restore();

  // пузыри — белые кольца
  for (let i = 0; i < 16; i++) {
    const ph = (t * (.22 + rnd(i) * .32) * drift + rnd(i + 5)) % 1;
    const x = Math.floor(rnd(i + 20) * LW + Math.sin(ph * 9 + i) * 7);
    const y = Math.round(LH - 24 - ph * (LH - 40));
    const r = 1 + Math.floor(rnd(i + 30) * 3);
    for (let j = -r; j <= r; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
      if (w) rect(ctx, x - w, y + j, w * 2, 1, C.white);
    }
    // полость пузыря — цвет воды, чтобы читался как кольцо
    if (r >= 2) rect(ctx, x - r + 2, y, Math.max(1, r * 2 - 4), 1, C.navy);
  }

  // водоросли — зелёные, растут со дна
  for (let i = 0; i < 8; i++) {
    const x0 = 12 + i * 34;
    const h = 46 + Math.floor(rnd(i) * 56);
    for (let k = 0; k < h; k++) {
      const sway = Math.sin(t * 1.0 * drift + k * .16 + i) * (k / h) * 8;
      rect(ctx, Math.round(x0 + sway), LH - 28 - k, k % 7 === 0 ? 3 : 2, 1, C.lime);
    }
  }

  // дно
  rect(ctx, 0, LH - 28, LW, 28, C.black);
  rect(ctx, 0, LH - 28, LW, 1, C.navy);

  // рыба — светлая с зелёным плавником
  const fx = Math.round((t * 20 * drift) % (LW + 60)) - 30;
  const fy = 132 + Math.round(Math.sin(t * .85) * 9);
  rect(ctx, fx, fy, 12, 6, C.white);
  rect(ctx, fx - 4, fy - 2, 4, 4, C.lime);
  rect(ctx, fx - 4, fy + 4, 4, 4, C.lime);
  rect(ctx, fx + 9, fy + 1, 2, 2, C.navy);
}

// ВНУТРИ ПРОЦЕССОРА: шины, бегущие импульсы, чип в центре
export function bgChip(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);

  // подложка: мелкая сетка
  ctx.save();
  ctx.globalAlpha = .22;
  for (let x = 0; x < LW; x += 10) rect(ctx, x, 0, 1, LH, C.navy);
  for (let y = 0; y < LH; y += 10) rect(ctx, 0, y, LW, 1, C.navy);
  ctx.restore();

  // крупные шины
  const buses = [
    { y: 90, dir: 1, speed: 90, w: 3 },
    { y: 210, dir: -1, speed: 120, w: 4 },
    { y: 340, dir: 1, speed: 70, w: 3 },
    { y: 430, dir: -1, speed: 100, w: 2 },
  ];
  buses.forEach((b, i) => {
    rect(ctx, 0, b.y, LW, b.w, C.plum);
    // импульсы
    const n = 4;
    for (let k = 0; k < n; k++) {
      const x = Math.round(((t * b.speed * drift + k * (LW / n)) % LW));
      const xx = b.dir > 0 ? x : LW - x;
      rect(ctx, xx, b.y - 1, 8, b.w + 2, C.yellow);
      ctx.globalAlpha = .4;
      rect(ctx, xx - b.dir * 10, b.y, 10, b.w, C.yellow);
      ctx.globalAlpha = 1;
    }
  });

  // вертикальные дорожки
  for (let i = 0; i < 5; i++) {
    const x = 26 + i * 54;
    rect(ctx, x, 60, 2, 150, C.navy);
    rect(ctx, x, 250, 2, 190, C.navy);
    const ph = ((t * 60 * drift + i * 60) % 150);
    rect(ctx, x, 60 + Math.round(ph), 2, 12, C.lime);
    const ph2 = ((t * 70 * drift + i * 40) % 190);
    rect(ctx, x, 250 + Math.round(ph2), 2, 10, C.lime);
  }

  // чип в центре
  const cx = LW / 2, cy = 190, cw = 78, ch = 60;
  rect(ctx, cx - cw / 2 - 4, cy - ch / 2 - 4, cw + 8, ch + 8, C.plum);
  rect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, C.black);
  frame(ctx, cx - cw / 2, cy - ch / 2, cw, ch, C.white, 2);
  // контакты
  for (let i = 0; i < 8; i++) {
    rect(ctx, cx - cw / 2 + 6 + i * 9, cy - ch / 2 - 4, 4, 4, C.yellow);
    rect(ctx, cx - cw / 2 + 6 + i * 9, cy + ch / 2, 4, 4, C.yellow);
  }
  txt(ctx, 'AI', cx, cy - 8, 8, C.yellow, 'center');
  txt(ctx, 'CORE', cx, cy + 10, 4, C.white, 'center');

  // подсветка чипа по такту
  const pulse = Math.abs(Math.sin(t * 3 * drift));
  ctx.globalAlpha = pulse * .25;
  rect(ctx, cx - cw / 2 - 8, cy - ch / 2 - 8, cw + 16, ch + 16, C.yellow);
  ctx.globalAlpha = 1;
}


// ВНУТРИ НЕЙРОСЕТИ: слои узлов, связи между ними, импульсы бегут по связям
export function bgNeural(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  rect(ctx, 0, 0, LW, LH, C.black);
  for (let j = 0; j < LH; j += 2) {
    dither(ctx, 0, j, LW, 1, C.navy, .35, j, DIAMOND);
  }

  // слои узлов: колонки
  const LAYERS = 4;
  const nodes = [];
  for (let l = 0; l < LAYERS; l++) {
    const x = 34 + l * ((LW - 68) / (LAYERS - 1));
    const count = [5, 7, 7, 4][l];
    const arr = [];
    for (let i = 0; i < count; i++) {
      const y = LH * .18 + (i + .5) * ((LH * .52) / count);
      arr.push({ x: Math.round(x), y: Math.round(y) });
    }
    nodes.push(arr);
  }

  // связи
  ctx.save();
  ctx.globalAlpha = .30;
  for (let l = 0; l < LAYERS - 1; l++) {
    for (const a of nodes[l]) {
      for (const b of nodes[l + 1]) {
        ctx.strokeStyle = C.plum;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }
  ctx.restore();

  // импульсы: по случайным связям бегут точки
  for (let k = 0; k < 14; k++) {
    const l = Math.floor(rnd(k) * (LAYERS - 1));
    const ai = Math.floor(rnd(k + 11) * nodes[l].length);
    const bi = Math.floor(rnd(k + 23) * nodes[l + 1].length);
    const a = nodes[l][ai], b = nodes[l + 1][bi];
    const ph = ((t * (0.55 + rnd(k + 31) * .5) * drift + rnd(k + 41)) % 1);
    const px = Math.round(a.x + (b.x - a.x) * ph);
    const py = Math.round(a.y + (b.y - a.y) * ph);
    rect(ctx, px - 1, py - 1, 3, 3, C.yellow);
    ctx.globalAlpha = .35;
    rect(ctx, px - 3, py - 1, 2, 3, C.yellow);
    ctx.globalAlpha = 1;
  }

  // узлы: круги, часть подсвечена волной
  nodes.forEach((layer, l) => {
    layer.forEach((n, i) => {
      const wave = Math.sin(t * 1.6 * drift - l * .8 - i * .35);
      const active = wave > .55;
      const r = active ? 5 : 4;
      for (let j = -r; j <= r; j++) {
        const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
        if (w) rect(ctx, n.x - w, n.y + j, w * 2, 1, active ? C.white : C.plum);
      }
      if (active) {
        ctx.globalAlpha = .25;
        rect(ctx, n.x - r - 3, n.y - r - 3, (r + 3) * 2, (r + 3) * 2, C.yellow);
        ctx.globalAlpha = 1;
      } else {
        rect(ctx, n.x - 1, n.y - 1, 2, 2, C.navy);
      }
    });
  });

  // подписи слоёв
  const labels = ['ВХОД', 'СКРЫТЫЙ', 'СКРЫТЫЙ', 'ВЫХОД'];
  nodes.forEach((layer, l) => {
    txt(ctx, labels[l], layer[0].x, LH * .76, 3, C.navy === C.black ? C.white : C.plum, 'center');
  });

  // сетка сканирования снизу
  const scanY = Math.round((t * 26 * drift) % (LH + 60)) - 30;
  ctx.globalAlpha = .5;
  rect(ctx, 0, scanY, LW, 1, C.lime);
  ctx.globalAlpha = 1;
}


// ---------- переходы между фонами ----------

// Буфер для второго слоя: создаётся один раз на размер кадра.
let _buf = null;
function bufCanvas() {
  if (!_buf) _buf = createCanvas(LW, LH);
  return _buf;
}

// Дизеринг-переход: сначала слой A, затем B проявляется блоками по порядку Байера.
//   k = 0 — только A, k = 1 — только B.
//   block — размер блока в логических пикселях (4 — мелкая сетка, 8 — крупнее).
export function bgFade(ctx, k, drawA, drawB, block = 4) {
  drawA(ctx);
  if (k <= 0) return;
  if (k >= 1) { drawB(ctx); return; }

  const b = bufCanvas();
  const bctx = b.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, LW, LH);
  drawB(bctx);

  const threshold = k * 16;
  for (let y = 0; y < LH; y += block) {
    for (let x = 0; x < LW; x += block) {
      // порядок по матрице 4×4 — блоки проявляются «в разброс», а не полосой
      const bx = Math.floor(x / block) % 4;
      const by = Math.floor(y / block) % 4;
      const v = BAYER[by][bx];
      if (v < threshold) {
        const w = Math.min(block, LW - x);
        const h = Math.min(block, LH - y);
        ctx.drawImage(b, x, y, w, h, x, y, w, h);
      }
    }
  }
}

// Переход «расширяющиеся блоки» от точки: удобно для клика или удара.
export function bgFadeFrom(ctx, k, cx, cy, drawA, drawB, block = 6) {
  drawA(ctx);
  if (k <= 0) return;
  const b = bufCanvas();
  const bctx = b.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, LW, LH);
  drawB(bctx);

  const maxD = Math.hypot(LW, LH);
  const r = k * (maxD + block);
  for (let y = 0; y < LH; y += block) {
    for (let x = 0; x < LW; x += block) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < r) {
        const w = Math.min(block, LW - x);
        const h = Math.min(block, LH - y);
        ctx.drawImage(b, x, y, w, h, x, y, w, h);
      }
    }
  }
}

// Плавное проявление второго фона поверх первого (без дизеринга).
// Для пикселя годится как «дальний» вариант, когда блоки слишком заметны.
export function bgBlend(ctx, k, drawA, drawB) {
  drawA(ctx);
  if (k <= 0) return;
  const b = bufCanvas();
  const bctx = b.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.clearRect(0, 0, LW, LH);
  drawB(bctx);
  ctx.save();
  ctx.globalAlpha = clamp(k);
  ctx.drawImage(b, 0, 0);
  ctx.restore();
}

// Разбивка шторкой-дизерингом для смены СЦЕНЫ (поверх контента, а не вместо фона).
export function ditherWipe(ctx, p, col = C.black, block = 4) {
  if (p <= 0) return;
  if (p >= 1) { rect(ctx, 0, 0, LW, LH, col); return; }
  const threshold = p * 16;
  for (let y = 0; y < LH; y += block) {
    for (let x = 0; x < LW; x += block) {
      const bx = Math.floor(x / block) % 4;
      const by = Math.floor(y / block) % 4;
      if (BAYER[by][bx] < threshold) {
        rect(ctx, x, y, Math.min(block, LW - x), Math.min(block, LH - y), col);
      }
    }
  }
}


// ---------- ВОЛНА ----------
// Сквозной образ канала: японская волна, «быть на волне».
// Сливовая вода на синем небе, белая пена, жёлтое солнце.

// Профиль волны: сумма трёх синусов + заострение гребня.
// sharp > 1 — гребни уже и круче, впадины положе (как у настоящей волны).
function waveProfile(xx, phase, sharp = 1.6) {
  const s1 = Math.sin(xx * 0.019 + phase);
  const s2 = Math.sin(xx * 0.052 + phase * 1.7) * 0.34;
  const s3 = Math.sin(xx * 0.115 + phase * 2.4) * 0.14;
  const v = (s1 + s2 + s3) / 1.48;           // -1..1
  const signed = v >= 0 ? Math.pow(v, 1 / sharp) : -Math.pow(-v, 0.72);
  return signed;
}

// Гребень в точке x для слоя с параметрами (для расстановки объектов).
export function waveTopAt(x, t, o = {}) {
  const speed = o.speed ?? 1, amp = o.amp ?? 26, base = o.base ?? 380, phase = o.phase ?? 0;
  const off = t * 22 * speed;
  const v = waveProfile(x + off, phase, o.sharp ?? 1.6);
  return Math.round(base - v * amp);
}

// Один слой воды: тело + пена по склону + блики.
function waterLayer(ctx, t, o) {
  const { speed = 1, amp = 26, base = 380, phase = 0, col = C.plum, foam = C.white, sharp = 1.6, shine = true, brim = 0 } = o;
  const off = t * 22 * speed;
  const tops = new Array(LW);
  for (let x = 0; x < LW; x++) {
    const v = waveProfile(x + off, phase, sharp);
    const top = Math.round(base - v * amp);
    tops[x] = top;
    rect(ctx, x, top, 1, LH + 40 - top, col);
  }

  // пена: на гребнях, стекает вниз по склону
  for (let x = 1; x < LW - 1; x++) {
    const v = waveProfile(x + off, phase, sharp);
    if (v < 0.45) continue;
    const slope = tops[x + 1] - tops[x - 1];       // наклон: > 0 — спуск вправо
    const depth = Math.max(1, Math.round((v - 0.45) * amp * 0.55));
    for (let k = 0; k < depth; k++) {
      const sx = x + (slope > 0 ? -Math.round(k * 0.4) : Math.round(k * 0.4));
      if (sx < 0 || sx >= LW) continue;
      // рваная кромка пены
      if ((sx + k * 3 + Math.floor(t * 6)) % 5 < 3) rect(ctx, sx, tops[sx] + k, 1, 1, foam);
    }
    // «когти» на самом гребне
    if (v > 0.8) {
      const claw = 1 + Math.round((v - 0.8) * 14);
      for (let k = 1; k <= claw; k++) {
        if ((x + k + Math.floor(t * 8)) % 4 < 2) rect(ctx, x, tops[x] - k, 1, 1, foam);
      }
    }
  }

  // блики: короткие штрихи, бегут быстрее воды
  if (shine) {
    for (let i = 0; i < 14; i++) {
      const bx = Math.floor((rnd(i + 3) * LW + t * 34 * speed) % LW);
      const v = waveProfile(bx + off, phase, sharp);
      if (v < 0.2) continue;
      const y = tops[bx] + 3 + Math.floor(rnd(i + 9) * 6);
      const wdt = 2 + Math.floor(rnd(i + 5) * 4);
      ctx.globalAlpha = .35 + .35 * Math.abs(Math.sin(t * 3 + i));
      rect(ctx, bx, y, wdt, 1, C.white);
      ctx.globalAlpha = 1;
    }
  }
}

// Фон-волна с четырьмя слоями параллакса.
export function bgWave(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  const base = opts.base ?? 360;

  // небо
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.2) * .7;
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }
  // звёзды
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd(i) * LW);
    const y = Math.floor(rnd(i + 7) * (base - 80));
    ctx.globalAlpha = .3 + .6 * Math.abs(Math.sin(t * 1.5 + i));
    rect(ctx, x, y, 1, 1, C.white);
    ctx.globalAlpha = 1;
  }

  // солнце
  const sx = opts.sunX ?? 196, sy = opts.sunY ?? 86, sr = opts.sunR ?? 30;
  if (opts.sun !== false) {
    for (let j = -sr; j <= sr; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, sr * sr - j * j)));
      if (w) rect(ctx, sx - w, sy + j, w * 2, 1, C.yellow);
    }
    for (let j = -sr + 9; j <= sr - 9; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, (sr - 11) * (sr - 11) - j * j)));
      if (w) rect(ctx, sx - w, sy + j, w * 2, 1, C.white);
    }
  }

  // четыре слоя: от дальнего к ближнему
  const LAYERS = [
    { speed: .28, amp: 10, base: base - 46, col: C.navy, phase: 1.2, sharp: 2.2, shine: false },
    { speed: .45, amp: 16, base: base - 24, col: C.plum, phase: 2.4, sharp: 1.9, shine: false },
    { speed: .70, amp: 24, base: base,      col: C.navy, phase: 3.6, sharp: 1.7, shine: true },
    { speed: 1.00, amp: 34, base: base + 34, col: C.plum, phase: 5.0, sharp: 1.5, shine: true },
  ];
  if (opts.layers) LAYERS.length = Math.min(opts.layers, 4);
  LAYERS.forEach(L => waterLayer(ctx, t * drift, L));

  // дорожка отражения солнца — мерцает
  if (opts.sun !== false) {
    for (let k = 0; k < 7; k++) {
      const w = 30 - k * 3;
      const jitter = Math.round(Math.sin(t * 4 + k * 1.7) * 3);
      ctx.globalAlpha = (.28 - k * .03) * (.6 + .4 * Math.abs(Math.sin(t * 3 + k)));
      rect(ctx, sx - w / 2 + jitter, base + 18 + k * 8, w, 2, C.yellow);
      ctx.globalAlpha = 1;
    }
  }

  // герой на переднем гребне
  if (opts.hero) {
    const hx = opts.heroX ?? 96;
    const top = waveTopAt(hx, t * drift, LAYERS[LAYERS.length - 1]);
    rect(ctx, hx - 18, top - 3, 40, 3, C.yellow);
    rect(ctx, hx - 18, top, 40, 2, C.plum);
    robotPose(ctx, hx - 16, top - 32, 3, {
      eyes: 'open', mouth: 'smile', tilt: .7, bob: Math.round(Math.sin(t * 3.4) * 1),
    });
    // брызги у доски
    for (let i = 0; i < 6; i++) {
      const ph = (t * 2.2 + i * .37) % 1;
      ctx.globalAlpha = 1 - ph;
      rect(ctx, hx - 18 + i * 7, top - Math.round(ph * 10), 1, 1, C.white);
      ctx.globalAlpha = 1;
    }
  }
}

// Высота гребня в точке x — чтобы поставить робота на воду.
export function waveHeightAt(x, t, phase = 0, amp = 26, base = 360, speed = 1) {
  const off = Math.floor((t * 26 * speed) % 400);
  const xx = x + off;
  const h = Math.sin(xx * 0.022 + phase) * amp
          + Math.sin(xx * 0.061 + phase * 1.7) * amp * 0.42
          + Math.sin(xx * 0.13 + phase * 2.3) * amp * 0.18;
  return { top: Math.round(base - h), h };
}

// Фон с волнами: небо, солнце, два-три слоя воды.
export function logoWave(ctx, x, y, scale = 1, t = 0) {
  const w = 200 * scale, h = 70 * scale;
  // волна под надписью
  const baseY = y + h - 14 * scale;
  for (let i = 0; i < w; i++) {
    const k = i / w;
    const wave = Math.sin(k * 6.2 + t * 1.4) * 6 + Math.sin(k * 13 + t) * 3;
    rect(ctx, x + i, baseY + wave, 1, h - (baseY + wave - y), C.plum);
  }
  // гребень с пеной
  for (let i = 0; i < w; i += 3) {
    const k = i / w;
    const wave = Math.sin(k * 6.2 + t * 1.4) * 6 + Math.sin(k * 13 + t) * 3;
    if (k > .25 && k < .75) rect(ctx, x + i, baseY + wave - 3, 2, 3, C.white);
  }
  // маскот
  robotPose(ctx, x + 4 * scale, y + 6 * scale, 2 * scale, { mouth: 'smile', ant: C.yellow });
  // название
  txt(ctx, 'YOURBRAND', x + 46 * scale, y + 4 * scale, 8 * scale, C.white);
  txt(ctx, 'ИИ НА ПРАКТИКЕ', x + 47 * scale, y + 26 * scale, 4 * scale, C.yellow);
}


// ---------- ЯПОНСКАЯ ВОЛНА (укиё-э) ----------
// Большой гребень с когтями пены, полосы течения, Фудзи на горизонте, лодки.
// Силуэт строится так, как на гравюре: волна нарастает справа налево и
// закручивается на конце спиралью.

// Высота воды для основного гребня. spike — насколько острый пик.
function hvHeight(x, t, o) {
  const { amp, base, phase, lean } = o;
  const k = clamp(x / LW, 0, 1);
  // подъём к левому краю (волна идёт слева направо, гребень слева)
  const rise = Math.pow(1 - k, lean ?? 2.6);
  const ripple = Math.sin(x * 0.06 + phase) * 0.18 + Math.sin(x * 0.13 + phase * 1.9) * 0.08;
  const v = rise + ripple * (0.3 + rise);
  return Math.round(base - v * amp);
}

// Когти пены: загнутые вниз крючки на гребне.
function hvClaws(ctx, t, o) {
  const { amp, base, phase, lean } = o;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const k = 0.03 + i * 0.055;
    const x0 = Math.round(k * LW);
    const top = hvHeight(x0, t, o);
    const size = Math.round((1 - i / n) * (10 + amp * 0.28));
    const sway = Math.round(Math.sin(t * 2.2 + i * 0.8) * 2);
    // сам крючок: дуга вниз и вправо
    for (let j = 0; j < size; j++) {
      const dx = Math.round(Math.sin(j / size * Math.PI * 0.9) * (3 + i * 0.3)) + sway;
      const dy = j;
      ctx.globalAlpha = 1 - j / size * 0.15;
      rect(ctx, x0 + dx, top - 2 + dy, Math.max(1, 3 - Math.floor(j / 4)), 1, C.white);
      ctx.globalAlpha = 1;
    }
    // капли под крючком
    for (let d = 0; d < 2; d++) {
      const ph = (t * 1.6 + i * 0.4 + d * 0.5) % 1;
      ctx.globalAlpha = 1 - ph;
      rect(ctx, x0 + sway + 2 + d * 2, top + size * 0.6 + Math.round(ph * 8), 1, 2, C.white);
      ctx.globalAlpha = 1;
    }
  }
}

// Волна целиком: тело, полосы течения, пена.
function hvBody(ctx, t, o) {
  const { col, phase } = o;
  const tops = new Array(LW);
  for (let x = 0; x < LW; x++) {
    const top = hvHeight(x, t, o);
    tops[x] = top;
    rect(ctx, x, top, 1, LH + 40 - top, col);
  }
  // полосы течения: короткие светлые штрихи вдоль склона
  for (let i = 0; i < 26; i++) {
    const bx = Math.floor(rnd(i + 4) * LW);
    const top = tops[bx];
    const depth = 6 + Math.floor(rnd(i + 9) * 26);
    const len = 3 + Math.floor(rnd(i + 12) * 6);
    const col2 = i % 3 ? C.white : C.navy;
    ctx.globalAlpha = .35;
    for (let j = 0; j < len; j++) rect(ctx, bx + j, top + depth + Math.round(Math.sin(t * 1.5 + i) * 1), 1, 1, col2);
    ctx.globalAlpha = 1;
  }
  // контурная линия по гребню — как обводка в гравюре
  for (let x = 0; x < LW; x++) rect(ctx, x, tops[x], 1, 1, C.white);
  return tops;
}

// Фон-гравюра: небо, Фудзи, дальняя волна, большая волна, лодки.
export function bgHokusai(ctx, t, opts = {}) {
  const drift = opts.drift ?? 1;
  const base = opts.base ?? 250;

  // небо
  rect(ctx, 0, 0, LW, LH, C.navy);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3) * .55;
    dither(ctx, 0, j, LW, 1, C.plum, d, j, DIAMOND);
  }

  // Фудзи
  const fx = 196, fbase = base - 6, fh = 58, fw = 46;
  for (let j = 0; j < fh; j++) {
    const w = Math.round((j / fh) * fw);          // 0 у вершины, fw у основания
    const y = fbase - fh + j;
    rect(ctx, fx - w, y, Math.max(1, w * 2), 1, C.plum);
  }
  // снежная шапка — первые 16 строк от вершины
  for (let j = 0; j < 16; j++) {
    const w = Math.round((j / fh) * fw);
    const y = fbase - fh + j;
    // неровная кромка снега
    if (j > 10 && (j * 7) % 5 < 2) continue;
    rect(ctx, fx - w, y, Math.max(1, w * 2), 1, C.white);
  }

  // дальняя волна
  hvBody(ctx, t * drift, {
    speed: .35, amp: 26, base: base - 8, col: C.navy, phase: 2.2, lean: 1.1,
  });

  // большая волна
  const big = {
    speed: 1, amp: 86, base: base + 96, col: C.navy, phase: 0, lean: 1.9,
  };
  const tops = hvBody(ctx, t * drift * big.speed, big);
  hvClaws(ctx, t * drift * big.speed, big);

  // закрученный завиток — главный признак гравюры
  const spiralX = 34, spiralY = tops[spiralX] ?? base;
  for (let turn = 0; turn < 2; turn++) {
    const R0 = 20 - turn * 7;
    const phase = t * 1.6 + turn * 1.2;
    for (let a = 0; a < Math.PI * 2.1; a += 0.02) {
      const r = R0 * (1 - a / (Math.PI * 2.4));
      const x = Math.round(spiralX + Math.cos(a + phase) * r);
      const y = Math.round(spiralY + Math.sin(a + phase) * r * 0.9);
      if (x < 0 || x >= LW || y < 0 || y >= LH) continue;
      rect(ctx, x, y, 2, 1, C.white);
      if (a % 0.3 < 0.02) rect(ctx, x, y + 1, 1, 2, C.white);
    }
  }
  // веер брызг над завитком
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI * 0.15 - i * 0.09;
    const len = 6 + i;
    for (let k = 0; k < len; k++) {
      const ph = (t * 2 + i * 0.2 + k * 0.08) % 1;
      if (ph > 0.75) continue;
      const r = 16 + k * 1.4;
      rect(ctx, Math.round(spiralX + Math.cos(a) * r), Math.round(spiralY + Math.sin(a) * r), 1, 1, C.white);
    }
  }

  // пена по краю воды
  for (let x = 0; x < LW; x++) {
    if (x % 2) continue;
    const top = tops[x];
    const n = 2 + Math.floor(Math.abs(Math.sin(x * 0.2 + t * 2)) * 3);
    for (let k = 0; k < n; k++) {
      if ((x + k) % 3 === 0) rect(ctx, x, top + k, 1, 1, C.white);
    }
  }

  // лодки на гребне
  const boats = [[70, 0.35], [120, 0.55], [160, 0.7]];
  boats.forEach(([bx, k], i) => {
    const top = tops[Math.round(bx)] ?? base;
    const y = Math.min(LH - 30, top + Math.round(k * 40) + Math.round(Math.sin(t * 2 + i) * 2));
    // корпус-полумесяц: выпуклость вниз
    for (let j = 0; j < 12; j++) {
      const hh = Math.round(Math.sin(j / 12 * Math.PI) * 3);
      rect(ctx, bx + j, y - hh, 1, hh + 1, C.black);
    }
    // мачта и парус
    rect(ctx, bx + 6, y - 9, 1, 6, C.black);
    rect(ctx, bx + 7, y - 9, 3, 5, C.white);
    // фигурки
    rect(ctx, bx + 3, y - 4, 1, 3, C.yellow);
    rect(ctx, bx + 7, y - 4, 1, 3, C.yellow);
  });

  // брызги на самом гребне
  for (let i = 0; i < 18; i++) {
    const ph = (t * 1.4 + i * .31) % 1;
    const bx = 6 + Math.floor(rnd(i + 3) * 150);
    const top = tops[bx] ?? base;
    ctx.globalAlpha = 1 - ph;
    rect(ctx, bx + Math.round(Math.sin(ph * 6 + i) * 4), top - Math.round(ph * 16), 1, 1, C.white);
    ctx.globalAlpha = 1;
  }
}


// ---------- ГРАВЮРА КАК ФОН ----------
// Принимает заранее загруженный Image (см. loadImage из @napi-rs/canvas).
// Даёт «жизнь» статичной гравюре: медленный дрейф, мерцание пены, пробегающие блики.
export function bgPrint(ctx, img, t, opts = {}) {
  const drift = opts.drift ?? 1;
  const zoom = opts.zoom ?? 1.04;
  const speed = opts.speed ?? 1.2;

  // медленный дрейф: 2-3 пикселя туда-обратно, чтобы картинка не была мёртвой
  const dx = Math.round(Math.sin(t * .35 * speed * drift) * 3);
  const dy = Math.round(Math.cos(t * .28 * speed * drift) * 2);
  const z = zoom + Math.sin(t * .2 * drift) * 0.01;

  const dw = LW * z, dh = LH * z;
  const ox = (LW - dw) / 2 + dx;
  const oy = (LH - dh) / 2 + dy;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, ox, oy, dw, dh);

  // мерцание пены: редкие белые точки в верхней половине
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(rnd(i + 3) * LW);
    const y = Math.floor(rnd(i + 17) * LH * .6);
    const a = Math.abs(Math.sin(t * (1.2 + rnd(i) * 2) + i));
    if (a < .82) continue;
    ctx.globalAlpha = (a - .82) / .18 * .7;
    rect(ctx, x, y, 1, 1, C.white);
    ctx.globalAlpha = 1;
  }

  // пробегающий блик — раз в ~4 секунды
  const blink = (t * .25 * drift) % 1;
  if (blink < .12) {
    const bx = Math.round(blink / .12 * (LW + 60)) - 30;
    ctx.save();
    ctx.globalAlpha = .10;
    for (let k = 0; k < 26; k++) {
      rect(ctx, bx - k * .6, 0 + k * 14, 2, 14, C.white);
    }
    ctx.restore();
  }

  // затемнение по краям, чтобы текст читался
  if (opts.vignette !== false) {
    ctx.save();
    for (let y = 0; y < LH; y++) {
      const d = Math.max(0, Math.abs(y / LH - .5) - .32) * 1.4;
      if (d <= 0) continue;
      ctx.globalAlpha = Math.min(.55, d);
      rect(ctx, 0, y, LW, 1, C.black);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  // полоса под шапку и под нижнюю подпись: без неё белый HUD пропадает на бумаге
  if (opts.shade !== false) {
    ctx.save();
    for (let y = 0; y < 44; y++) {
      ctx.globalAlpha = (1 - y / 44) * .55;
      rect(ctx, 0, y, LW, 1, C.black);
    }
    for (let y = 0; y < 26; y++) {
      ctx.globalAlpha = (y / 26) * .5;
      rect(ctx, 0, LH - 26 + y, LW, 1, C.black);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}


// ---------- ОБЁРТКА ВОЛНОЙ ----------
// Вход и выход канала. Волны принимаются готовыми кадрами (assets/waves/rowN/frameM.png),
// чтобы не грузить их внутри библиотеки.

// Ряд волн встык, с перекрытием от шва.
function waveStrip(ctx, frames, t, waterY, w, fps, alpha, speed, offset = 0) {
  const n = Math.ceil(LW / w) + 2;
  for (let i = 0; i < n; i++) {
    const x = -w + ((i * w + t * speed + offset) % (LW + w * 2));
    const f = frames[frameIndex(t + i * .4, frames.length, fps)];
    const h = Math.round(w * f.height / f.width);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(f, Math.round(x), Math.round(waterY - h), Math.round(w + 3), h);
    ctx.restore();
  }
}

// Небо и луна — общий задник для входа и выхода.
function waveSky(ctx, t) {
  rect(ctx, 0, 0, LW, LH, C.navy);
  ctx.fillStyle = C.plum;
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3) * .45;
    for (let i = 0; i < LW; i++) if (((i + j) % 4) < d * 4) ctx.fillRect(i, j, 1, 1);
  }
  const mx = 216, my = 62, mr = 20;
  for (let j = -mr; j <= mr; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, mr * mr - j * j)));
    if (w) rect(ctx, mx - w, my + j, w * 2, 1, C.yellow);
  }
  for (let j = -mr + 6; j <= mr - 6; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, (mr - 7) * (mr - 7) - j * j)));
    if (w) rect(ctx, mx - w, my + j, w * 2, 1, C.white);
  }
}

// ВХОД: волна с роботом на гребне, логотип проявляется сверху.
// k — прогресс входа 0..1 (обычно 1.8-2.2 с).
export function introWave(ctx, t, waves, k = 1) {
  const { r1, r2, r3 } = waves;
  const waterY = 300;

  waveSky(ctx, t);

  // вода
  rect(ctx, 0, waterY + 20, LW, LH - waterY - 20, C.navy);
  ctx.fillStyle = C.plum;
  for (let j = waterY + 20; j < LH; j += 2) {
    const d = 1 - (j - waterY) / (LH - waterY + 10);
    for (let i = 0; i < LW; i++) if (((i * 3 + j) % 8) < d * 3) ctx.fillRect(i, j, 1, 1);
  }
  waveStrip(ctx, r1, t, waterY + 10, 78, 8, .55, 5);
  waveStrip(ctx, r2, t, waterY + 18, 116, 10, .85, 14);
  waveStrip(ctx, r3, t, waterY + 24, 132, 12, 1, 21);

  // робот выезжает на гребне слева направо
  const hx = Math.round(lerp(-36, 118, clamp(k / 0.75)));
  const bob = Math.round(Math.sin(t * 3.2) * 2);
  rect(ctx, hx - 22, waterY + 4 + bob, 48, 4, C.yellow);
  rect(ctx, hx - 22, waterY + 8 + bob, 48, 2, C.plum);
  robotPose(ctx, hx - 20, waterY - 32 + bob, 3, { eyes: 'open', mouth: 'open', tilt: .5 });
  // брызги у доски
  for (let i = 0; i < 6; i++) {
    const ph = (t * 2.4 + i * .37) % 1;
    ctx.globalAlpha = 1 - ph;
    rect(ctx, hx - 22 + i * 8, waterY + 2 - Math.round(ph * 8), 1, 1, C.white);
    ctx.globalAlpha = 1;
  }

  // логотип проявляется
  const lk = seg(k, 0.35, 0.95);
  if (lk > 0) {
    ctx.save();
    ctx.globalAlpha = lk;
    logoWave(ctx, 30, 44, 1, t);
    ctx.restore();
  }
}

// ВЫХОД: вода уходит вниз, остаётся логотип и подписка.
// k — прогресс выхода 0..1 (обычно 2-2.4 с).
export function outroWave(ctx, t, waves, k = 1) {
  const { r1, r2, r3 } = waves;
  const waterY = Math.round(320 + seg(k, 0, 0.75) * 210);

  waveSky(ctx, t);
  if (waterY < LH + 50) {
    rect(ctx, 0, waterY + 20, LW, LH - waterY - 20, C.navy);
    waveStrip(ctx, r2, t, waterY + 18, 116, 10, .8, 14);
    waveStrip(ctx, r3, t, waterY + 24, 132, 12, 1, 21);
  }

  // логотип и подписка — после того, как вода ушла и речь закончилась
  const lk = seg(k, 0.22, 0.52);
  if (lk > 0) {
    ctx.save();
    ctx.globalAlpha = lk;
    logoWave(ctx, 30, 120, 1, t);
    ctx.restore();
  }
  const ck = seg(k, 0.64, 0.88);
  if (ck > 0) {
    ctx.save(); ctx.globalAlpha = ck;
    txt(ctx, 'ПОДПИШИСЬ', 158, 288, 6, C.red, 'center');
    txt(ctx, '@YOUR_BRAND', 158, 308, 5, C.yellow, 'center');
    ctx.restore();
  }
}

// ---------- спрайты ----------
export function robot(ctx, x, y, s = 3, mood = 0) {
  const p = (gx, gy, w, h, col) => rect(ctx, x + gx * s, y + gy * s, w * s, h * s, col);
  p(4, 0, 4, 1, C.red); p(5, 1, 2, 1, C.red);
  p(2, 2, 8, 6, C.white); p(2, 2, 8, 1, C.white);
  p(3, 4, 2, 2, C.navy); p(7, 4, 2, 2, C.navy);
  if (mood === 1) p(3, 7, 6, 1, C.red); else p(4, 7, 4, 1, C.navy);
  p(3, 8, 6, 2, C.yellow); p(3, 8, 6, 1, C.white);
  p(1, 9, 2, 2, C.yellow); p(9, 9, 2, 2, C.yellow);
}

export function heart(ctx, x, y, s, col) {
  rect(ctx, x, y + s, s, s, col); rect(ctx, x + 2 * s, y + s, s, s, col);
  rect(ctx, x, y + 2 * s, 3 * s, s, col);
  rect(ctx, x + s, y + 3 * s, s, s, col);
}

export function bubble(ctx, x, y, w, h, text, size = 6) {
  rect(ctx, x - 1, y - 1, w + 2, h + 2, C.black);
  frame(ctx, x, y, w, h, C.white, 2);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, C.black);
  txt(ctx, text, x + w / 2, y + (h - size * FS) / 2, size, C.white, 'center', w - 10);
}

export function badge(ctx, x, y, w, h, text, col) {
  rect(ctx, x, y, w, h, col);
  frame(ctx, x, y, w, h, C.white, 2);
  txt(ctx, text, x + w / 2, y + (h - 10 * FS) / 2, 10, C.white, 'center', w - 8);
}

export function stamp(ctx, x, y, s, text, col, rot = -.12, size = 8, flash = false) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.font = `400 ${Math.round(size * FS)}px ${PS}`;
  const w = Math.max(70, ctx.measureText(text).width + 18);
  rect(ctx, -w / 2, -14, w, 28, col);
  frame(ctx, -w / 2, -14, w, 28, C.black, 2);
  txt(ctx, text, 0, -6, size, flash ? C.black : C.black, 'center');
  ctx.restore();
}



// Кадр из последовательности: fps = кадров в секунду.
export function frameIndex(t, count, fps = 8, loop = true) {
  const raw = Math.floor(t * fps);
  return loop ? ((raw % count) + count) % count : Math.min(count - 1, Math.max(0, raw));
}

// ---------- МАСКОТ «УШИ» ----------
// 16×16 логических. Круглая голова, уши-динамики, глаза 3×3, брови для злости.
// eyes: 'open' | 'blink' | 'wide' | 'x' | 'angry' | 'sad'
// mouth: 'flat' | 'smile' | 'open' | 'sad'
// arms: 'down' | 'point-left' | 'point-right' | 'up' | 'hold' | 'present' | 'peek' | 'push'

function mouthShape(p, mouth) {
  if (mouth === 'smile') { p(6, 9, 4, 1, C.navy); p(5, 8, 1, 1, C.navy); p(10, 8, 1, 1, C.navy); }
  else if (mouth === 'sad') { p(6, 10, 4, 1, C.navy); p(5, 9, 1, 1, C.navy); p(10, 9, 1, 1, C.navy); }
  else if (mouth === 'open') { p(7, 9, 2, 2, C.navy); }
  else { p(6, 9, 4, 1, C.navy); }
}

function eyeShape(p, eyes, side) {
  const lx = side === 'l' ? 4 : 9;
  if (eyes === 'happy') {
    // дуга вверх: глаза «улыбаются»
    p(lx, 6, 3, 1, C.navy);
    p(lx, 5, 1, 1, C.navy);
    p(lx + 2, 5, 1, 1, C.navy);
  } else if (eyes === 'open') {
    p(lx, 5, 3, 3, C.navy);
    p(lx, 5, 1, 1, C.white);              // блик
  } else if (eyes === 'blink') {
    p(lx, 6, 3, 1, C.navy);
  } else if (eyes === 'wide') {
    p(lx, 4, 3, 4, C.navy);
    p(lx, 4, 1, 1, C.white);
  } else if (eyes === 'x') {
    p(lx, 6, 3, 1, C.red);
    p(lx + 1, 5, 1, 3, C.red);
  } else if (eyes === 'angry') {
    p(lx, 6, 3, 2, C.red);
    // бровь под наклоном
    if (side === 'l') { p(lx, 4, 3, 1, C.red); p(lx + 1, 4, 1, 1, C.red); }
    else { p(lx, 4, 3, 1, C.red); p(lx + 1, 4, 1, 1, C.red); }
  } else if (eyes === 'sad') {
    p(lx, 6, 3, 2, C.navy);
    p(lx, 6, 1, 1, C.white);
    // брови вниз к центру
    if (side === 'l') { p(lx, 5, 2, 1, C.navy); }
    else { p(lx + 1, 5, 2, 1, C.navy); }
  }
}

function robotBase(ctx, x, y, s, o) {
  const { eyes = 'open', mouth = 'flat', bob = 0, tilt = 0 } = o;
  const px = (gx, gy, w, h, col) => rect(ctx, x + gx * s, y + (gy + bob) * s, w * s, h * s, col);
  const dx = Math.round(tilt * 1.5);
  const p = (gx, gy, w, h, col) => px(gx + dx, gy, w, h, col);

  // уши-динамики
  px(-1, 5, 2, 4, C.yellow);
  px(15, 5, 2, 4, C.yellow);
  px(-1, 6, 1, 2, C.white);
  px(16, 6, 1, 2, C.white);

  // антенна на макушке
  p(7, 0, 2, 1, C.red);
  p(7, 1, 2, 1, C.red);

  // круглая голова
  for (let j = -5; j <= 5; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, 25 - j * j)));
    p(8 - w, 7 + j, w * 2, 1, C.white);
  }
  // нижняя тень головы (одна строка, не закрывает тело)
  {
    const w = Math.round(Math.sqrt(21));
    if (w > 3) p(8 - w + 1, 12, w * 2 - 2, 1, C.plum);
  }

  // лицо
  eyeShape(p, eyes, 'l');
  eyeShape(p, eyes, 'r');
  mouthShape(p, mouth);

  // румянец только на радости
  if (eyes === 'happy') {
    p(2, 9, 2, 1, C.red);
    p(12, 9, 2, 1, C.red);
  }
}

export function robotPose(ctx, x, y, s = 3, o = {}) {
  const { legs = 0, eyes = 'open', mouth = 'flat', bob = 0, tilt = 0, arms = 'down', held = null } = o;
  const px = (gx, gy, w, h, col) => rect(ctx, x + gx * s, y + (gy + bob) * s, w * s, h * s, col);
  const dx = Math.round(tilt * 1.5);
  const p = (gx, gy, w, h, col) => px(gx + dx, gy, w, h, col);

  robotBase(ctx, x, y, s, o);

  // тело
  p(4, 12, 8, 2, C.yellow);
  p(4, 12, 8, 1, C.white);
  p(7, 13, 2, 1, C.black);         // «молния» на груди

  // руки по жесту
  if (arms === 'point-right') {
    p(12, 12, 4, 1, C.yellow); p(16, 11, 1, 1, C.white);
    p(2, 13, 2, 2, C.yellow);
  } else if (arms === 'point-left') {
    p(0, 12, 4, 1, C.yellow); p(-1, 11, 1, 1, C.white);
    p(12, 13, 2, 2, C.yellow);
  } else if (arms === 'up') {
    p(2, 11, 2, 3, C.yellow); p(12, 11, 2, 3, C.yellow);
    p(2, 10, 1, 1, C.white); p(13, 10, 1, 1, C.white);
  } else if (arms === 'hold') {
    p(1, 12, 3, 1, C.yellow); p(12, 12, 3, 1, C.yellow);
    p(1, 13, 1, 1, C.white); p(14, 13, 1, 1, C.white);
  } else if (arms === 'present') {
    p(-1, 13, 5, 1, C.yellow); p(12, 13, 5, 1, C.yellow);
    p(-1, 12, 1, 1, C.white); p(16, 12, 1, 1, C.white);
  } else if (arms === 'peek') {
    p(1, 10, 1, 4, C.yellow); p(14, 10, 1, 4, C.yellow);
    p(1, 9, 1, 1, C.white); p(14, 9, 1, 1, C.white);
  } else if (arms === 'push') {
    p(12, 11, 4, 1, C.yellow); p(12, 13, 4, 1, C.yellow);
    p(16, 10, 1, 2, C.white); p(16, 13, 1, 2, C.white);
    p(2, 13, 2, 2, C.yellow);
  } else {
    p(2, 13, 2, 2, C.yellow);
    p(12, 13, 2, 2, C.yellow);
  }

  // ноги — две строки, чтобы читались
  p(5, 14 + legs, 2, 2, C.plum);
  p(9, 14 - legs, 2, 2, C.plum);

  // предмет в руках
  if (held) {
    const tw = Math.max(12, held.text.length * 3 + 6);
    const hx = x + (dx + 8) * s - (tw * s) / 2;
    const hy = y + (12 + bob) * s;
    rect(ctx, hx - 1, hy - 1, tw * s + 2, 6 * s + 2, C.black);
    rect(ctx, hx, hy, tw * s, 6 * s, held.col ?? C.plum);
    txt(ctx, held.text, hx + (tw * s) / 2, hy + 1 * s, 3, C.white, 'center');
  }
}

// Сидит на объекте.
export function robotSit(ctx, x, y, s = 3, onY, o = {}) {
  // ноги на уровне onY: высота спрайта 16 логических пикселей, ноги внизу
  const top = (onY ?? (y + 16 * s)) - 16 * s;
  robotPose(ctx, x, top, s, { ...o, bob: 0 });
}

// Реакции: 'happy' | 'shock' | 'angry' | 'sad' | 'nod' | 'no'
export function robotReact(ctx, x, y, s, t, kind = 'happy', fps = 10) {
  const f = frameIndex(t, 4, fps);
  if (kind === 'happy') {
    robotPose(ctx, x, y, s, { bob: [0, -1, -2, -1][f], arms: ['up', 'present', 'up', 'present'][f], eyes: 'happy', mouth: 'smile' });
  } else if (kind === 'shock') {
    robotPose(ctx, x, y, s, { bob: [0, -1, 0, -1][f], arms: 'up', eyes: 'wide', mouth: 'open', tilt: [0, .5, -.5, 0][f] });
  } else if (kind === 'angry') {
    robotPose(ctx, x, y, s, { bob: 0, arms: 'push', eyes: 'angry', mouth: 'flat', tilt: [0, .3, -.3, 0][f] });
  } else if (kind === 'sad') {
    robotPose(ctx, x, y, s, { bob: [0, 1, 1, 0][f], arms: 'down', eyes: f === 3 ? 'blink' : 'sad', mouth: 'sad', tilt: -.4 });
  } else if (kind === 'nod') {
    robotPose(ctx, x, y, s, { bob: [0, 1, 2, 1][f], mouth: 'smile' });
  } else if (kind === 'no') {
    robotPose(ctx, x, y, s, { tilt: [0, .8, 0, -.8][f], mouth: 'flat' });
  }
}

// Ходьба: 4 кадра.
export function robotWalk(ctx, x, y, s, t, dir = 1, fps = 8) {
  const f = frameIndex(t, 4, fps);
  const phase = [0, 1, 0, -1][f];
  const bob = [0, -1, 0, -1][f];
  robotPose(ctx, x, y, s, {
    legs: phase, arms: dir > 0 ? 'point-right' : 'point-left', bob, tilt: dir * .4,
    eyes: f === 2 ? 'blink' : 'open', mouth: 'smile',
  });
}

// Идл: дыхание + мигание.
export function robotIdle(ctx, x, y, s, t, mood = 0) {
  robotPose(ctx, x, y, s, {
    bob: idleBob(t, 1, 0.9),
    eyes: blink(t, 3.4, 0.10) ? 'blink' : 'open',
    mouth: mood === 1 ? 'sad' : 'flat',
  });
}

// Курсор-указатель мыши: стрелка с нажатием.
export function cursorMouse(ctx, x, y, s = 1, pressed = false) {
  const m = [
    'X...........',
    'XX..........',
    'X.X.........',
    'X..X........',
    'X...X.......',
    'X....X......',
    'X.....X.....',
    'X......X....',
    'X.......X...',
    'X....XXXXX..',
    'X..X.X......',
    'X.X..X......',
    'XX...X......',
    'X.....X.....',
  ];
  const off = pressed ? 1 : 0;
  ctx.fillStyle = C.white;
  m.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === 'X') ctx.fillRect(x + i * s + off, y + j * s + off, s, s);
  });
  // чёрная окантовка
  ctx.fillStyle = C.black;
  m.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== 'X') continue;
      const right = row[i + 1] !== 'X';
      const down = !m[j + 1] || m[j + 1][i] !== 'X';
      if (right) ctx.fillRect(x + (i + 1) * s + off, y + j * s + off, 1, s);
      if (down) ctx.fillRect(x + i * s + off, y + (j + 1) * s + off, s, 1);
    }
  });
}

// Человек-персонаж 8×14. Позы:
//   stand | point | surprise | think | facepalm | talk | walk
// opts: hair — цвет волос, body — цвет одежды, flip — отражение.
export function personPose(ctx, x, y, s = 2, pose = 'stand', opts = {}) {
  const hair = opts.hair ?? C.plum;
  const body = opts.body ?? C.white;
  const skin = C.white;
  const dir = opts.flip ? -1 : 1;

  // вспомогательная функция с учётом отражения
  const px = (gx, gy, w, h, col) => {
    const gx2 = dir === 1 ? gx : 8 - gx - w;
    rect(ctx, x + gx2 * s, y + gy * s, w * s, h * s, col);
  };

  // голова
  px(2, 0, 4, 4, skin);
  px(2, 0, 4, 1, hair);
  px(2, 1, 1, 2, hair);            // висок
  // глаза
  px(3, 2, 1, 1, C.black);
  px(5, 2, 1, 1, C.black);
  // рот
  if (pose === 'surprise') px(4, 3, 1, 1, C.red);
  else if (pose === 'talk') px(4, 3, 2, 1, C.navy);
  else px(4, 3, 1, 1, C.black);

  // корпус
  px(2, 4, 4, 5, body);
  px(2, 4, 4, 1, C.plum);

  // руки и позы
  if (pose === 'point') {
    px(1, 5, 1, 3, body);
    px(6, 3, 2, 1, body);
    px(7, 2, 1, 1, skin);
  } else if (pose === 'surprise') {
    px(1, 3, 1, 3, body);
    px(6, 3, 1, 3, body);
    px(1, 2, 1, 1, skin);
    px(6, 2, 1, 1, skin);
  } else if (pose === 'think') {
    px(1, 6, 1, 2, body);
    px(6, 4, 1, 2, body);      // рука вверх к голове
    px(6, 3, 1, 1, skin);
  } else if (pose === 'facepalm') {
    px(1, 6, 1, 2, body);
    px(5, 2, 2, 2, skin);      // ладонь на лице
  } else if (pose === 'talk') {
    px(1, 5, 1, 3, body);
    px(6, 5, 1, 2, body);
    px(6, 4, 1, 1, skin);
  } else if (pose === 'walk') {
    const ph = Math.floor(time_phase(ctx) * 2) % 2;
    px(1, 5 + ph, 1, 2, body);
    px(6, 6 - ph, 1, 2, body);
  } else {
    px(1, 5, 1, 3, body);
    px(6, 5, 1, 3, body);
  }

  // ноги
  px(2, 9, 1, 4, C.navy);
  px(5, 9, 1, 4, C.navy);
  px(2, 13, 1, 1, C.black);
  px(5, 13, 1, 1, C.black);
}
// время для ходьбы — задаётся снаружи через глобальную переменную кадра
let _framePhase = 0;
function time_phase() { return _framePhase; }
export function setPersonPhase(v) { _framePhase = v; }

// Ходьба: ноги переставляются, корпус покачивается
export function personWalk(ctx, x, y, s, t, fps = 8, opts = {}) {
  const f = frameIndex(t, 4, fps);
  const bob = [0, -1, 0, -1][f];
  personPose(ctx, x, y + bob, s, 'stand', opts);
  // ноги в шаге
  const dirF = opts.flip ? -1 : 1;
  const px = (gx, gy, w, h, col) => {
    const gx2 = dirF === 1 ? gx : 8 - gx - w;
    rect(ctx, x + gx2 * s, y + (gy + bob) * s, w * s, h * s, col);
  };
  // затираем прямые ноги и рисуем шаг
  px(2, 9, 1, 4, C.black);
  px(5, 9, 1, 4, C.black);
  const ph = [0, 1, 0, -1][f];
  px(2 + ph, 9, 1, 4, C.navy);
  px(5 - ph, 9, 1, 4, C.navy);
  px(2 + ph, 13, 1, 1, C.black);
  px(5 - ph, 13, 1, 1, C.black);
}

// Реплика человека: волна изо рта (для «говорит»)
export function speechTick(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const k = (t * 3 + i * .3) % 1;
    ctx.globalAlpha = (1 - k) * .8;
    rect(ctx, x + i * 3, y - Math.round(k * 4), 2, 2, C.white);
    ctx.globalAlpha = 1;
  }
}

// ---------- бары ----------
export function barHp(ctx, x, y, w, h, fill, colOn, colOff = C.navy, label = '') {
  frame(ctx, x, y, w, h, C.white, 2);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, colOff);
  const cells = Math.floor((w - 6) / 3);
  const on = Math.round(cells * clamp(fill));
  for (let i = 0; i < cells; i++) rect(ctx, x + 3 + i * 3, y + 3, 2, h - 6, i < on ? colOn : C.black);
  if (label) txt(ctx, label, x, y - 9, 5, C.white);
}

export function segBar(ctx, x, y, w, h, fill, col) {
  frame(ctx, x, y, w, h, C.white, 2);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, C.navy);
  rect(ctx, x + 3, y + 3, Math.round((w - 6) * clamp(fill)), h - 6, col);
}


// ---------- диаграммы ----------

// Столбцы. values — доли: 0..1 либо −1..1 при opts.signed.
// При signed ось нуля посередине, столбцы растут вверх (плюс) и вниз (минус).
export function chartBars(ctx, x, y, w, h, values, cols, t, t0, opts = {}) {
  const gap = opts.gap ?? 6;
  const signed = !!opts.signed;
  const n = values.length;
  const bw = Math.floor((w - gap * (n - 1)) / n);
  const step = opts.step ?? 0.09;

  rect(ctx, x, y, w, h, C.black);

  // шкала: при signed нулевая линия по центру, при обычной — внизу
  const zeroY = signed ? y + Math.round(h / 2) : y + h - 2;
  ctx.save(); ctx.globalAlpha = .25;
  for (let i = 1; i < 4; i++) rect(ctx, x, y + Math.round(h * i / 4), w, 1, C.navy);
  ctx.restore();
  frame(ctx, x, y, w, h, C.white, 2);
  // нулевая линия ярче остальных
  rect(ctx, x + 2, zeroY, w - 4, 1, C.white);

  values.forEach((v, i) => {
    const k = seg(t, t0 + i * step, t0 + i * step + 0.3);
    if (k <= 0) return;
    const eased = 1 - Math.pow(1 - k, 3);
    const bx = x + 2 + i * (bw + gap);
    const col = cols[i % cols.length];
    const maxLen = signed ? Math.round((h - 6) / 2) : h - 4;
    const len = Math.round(Math.abs(v) * maxLen * eased);
    if (v >= 0) rect(ctx, bx, zeroY - len, bw, len, col);
    else rect(ctx, bx, zeroY + 1, bw, len, col);

    // полоски-текстура
    ctx.save(); ctx.globalAlpha = .18;
    for (let yy = zeroY - (v >= 0 ? len : 0); yy < zeroY + (v >= 0 ? 0 : len); yy += 5) rect(ctx, bx, yy, bw, 1, C.black);
    ctx.restore();

    if (k >= 1) {
      const label = Math.round(v * 100) + '%';
      const ly = v >= 0 ? zeroY - len - 9 : zeroY + len + 2;
      txt(ctx, label, bx + bw / 2, ly, 4, col, 'center');
    }
  });
}

// Кольцо из сегментов: parts — доли, cols — цвета. Раскрывается по кругу.
export function chartRing(ctx, cx, cy, rOuter, rInner, parts, cols, t, t0) {
  const total = parts.reduce((a, b) => a + b, 0) || 1;
  const k = seg(t, t0, t0 + 0.5);
  if (k <= 0) return;
  let a0 = -Math.PI / 2;
  parts.forEach((p, i) => {
    const sweep = (p / total) * Math.PI * 2 * k;
    // пиксельное кольцо: рисуем построчно
    const col = cols[i % cols.length];
    for (let j = -rOuter; j <= rOuter; j++) {
      const outerW = Math.round(Math.sqrt(Math.max(0, rOuter * rOuter - j * j)));
      const innerW = Math.abs(j) < rInner ? Math.round(Math.sqrt(Math.max(0, rInner * rInner - j * j))) : 0;
      for (let x = -outerW; x <= outerW; x++) {
        if (Math.abs(x) < innerW) continue;
        let ang = Math.atan2(j, x);
        if (ang < -Math.PI / 2) ang += Math.PI * 2;
        let da = ang - a0;
        if (da < 0) da += Math.PI * 2;
        if (da <= sweep) rect(ctx, cx + x, cy + j, 1, 1, col);
      }
    }
    a0 += sweep;
  });
  // центр
  for (let j = -rInner + 2; j <= rInner - 2; j++) {
    const w = Math.round(Math.sqrt(Math.max(0, (rInner - 2) * (rInner - 2) - j * j)));
    if (w) rect(ctx, cx - w, cy + j, w * 2, 1, C.black);
  }
}

// Линия по точкам. values в 0..1 либо −1..1 при opts.signed (нулевая линия по центру).
export function chartLine(ctx, x, y, w, h, values, col, t, t0, opts = {}) {
  const signed = !!opts.signed;
  frame(ctx, x, y, w, h, C.navy, 1);
  const zeroY = signed ? y + Math.round(h / 2) : y + h - 2;
  if (signed) {
    ctx.save(); ctx.globalAlpha = .35;
    rect(ctx, x + 1, zeroY, w - 2, 1, C.white);
    ctx.restore();
  }
  const k = seg(t, t0, t0 + 0.45);
  const n = values.length;
  const px = i => x + Math.round((w - 4) * (i / (n - 1))) + 2;
  const span = signed ? (h - 6) / 2 : h - 6;
  const base = signed ? zeroY : y + h - 2;
  const py = v => base - Math.round(span * v);

  ctx.save();
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.beginPath();
  const upto = Math.max(1, Math.ceil((n - 1) * k));
  for (let i = 0; i <= upto; i++) {
    i ? ctx.lineTo(px(i), py(values[i])) : ctx.moveTo(px(i), py(values[i]));
  }
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i <= upto; i++) {
    rect(ctx, px(i) - 1, py(values[i]) - 1, 3, 3, C.white);
  }
}

// Расхождение двух рядов: плюс и минус от нуля, столбики в обе стороны.
export function chartDelta(ctx, x, y, w, h, values, t, t0, opts = {}) {
  chartBars(ctx, x, y, w, h, values, [C.lime, C.red], t, t0, { ...opts, signed: true, gap: opts.gap ?? 4 });
}

// ---------- эффекты ----------
export function glitch(ctx, amt, t) {
  if (amt <= 0) return;
  const n = Math.round(amt * 14);
  for (let i = 0; i < n; i++) {
    const yy = Math.floor(rnd(i + Math.floor(t * 12)) * LH);
    const hh = 1 + Math.floor(rnd(i + 7) * 4);
    const dx = Math.round((rnd(i + 3) - .5) * 18 * amt);
    ctx.save();
    ctx.drawImage(ctx.canvas, 0, yy * SC, W, hh * SC, dx * SC, yy * SC, W, hh * SC);
    ctx.restore();
  }
  for (let i = 0; i < Math.round(amt * 40); i++) {
    const x = Math.floor(rnd(i + 11) * LW), y = Math.floor(rnd(i + 23) * LH);
    rect(ctx, x, y, 1 + Math.floor(rnd(i) * 3), 1, [C.white, C.red, C.lime][i % 3]);
  }
}

export function scanlines(ctx, alpha = .18) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = C.black;
  for (let j = 0; j < LH; j += 3) ctx.fillRect(0, j, LW, 1);
  ctx.restore();
}

// шторка-переход между сценами
export function wipe(ctx, p) {
  const cols = 9, cw = Math.ceil(LW / cols);
  for (let i = 0; i < cols; i++) {
    const pp = clamp(p * 1.4 - (i / cols) * .4);
    rect(ctx, i * cw, 0, cw, Math.round(LH * pp), i % 2 ? C.black : C.navy);
  }
}

// ---------- иконки 12×12 ----------
const ICONS = {
  check: ['..........X.', '.........XX.', '........XX..', 'X......XX...', 'XX....XX....', '.XX..XX.....', '..XXXX......', '...XX.......'],
  cross: ['.XX......XX.', '..XX....XX..', '...XX..XX...', '....XXXX....', '.....XX.....', '....XXXX....', '...XX..XX...', '..XX....XX..', '.XX......XX.'],
  question: ['...XXXXXX...', '..XX....XX..', '..XX....XX..', '........XX..', '.......XX...', '......XX....', '.....XX.....', '............', '.....XX.....', '.....XX.....'],
  arrow: ['.....XX.....', '.....XX.....', '.....XX.....', '.....XX.....', '.....XX.....', '..XXXXXXXX..', '...XXXXXX...', '....XXXX....', '.....XX.....'],
  fire: ['.....X......', '....XXX.....', '....XXX.....', '...XXXXX....', '...XXXXX....', '..XXXXXXX...', '..XXXXXXX...', '.XXXXXXXXX..', '..XXXXXXX...', '...XXXXX....', '....XXX.....'],
  clock: ['....XXXX....', '..XX....XX..', '.X........X.', 'X...XXXX...X', 'X...X..X...X', 'X...X..X...X', 'X...XXXX...X', 'X..........X', '.X........X.', '..XX....XX..', '....XXXX....'],
  money: ['...XXXXXX...', '..X......X..', '.X.XXXXXX.X.', '.X.X....X.X.', '.X.X.XX.X.X.', '.X.X....X.X.', '.X.XXXXXX.X.', '.X......X...', '..X..X.X....', '.X..X..X....', '.XXXXXXX....'],
  mic: ['....XXXX....', '....XXXX....', '....XXXX....', '....XXXX....', '....XXXX....', '..X.XXXX.X..', '..X.XXXX.X..', '...XXXXXX...', '.....XX.....', '.....XX.....', '...XXXXXX...'],
  chip: ['..XXXXXX..', '.X......X.', '.X.XX.XX.X.', '.X.XX.XX.X.', '.X......X.', '.XXXXXXXX.', '.X.XXXX.X.', '.X.XX.XX.X.', '.X......X.', '..XXXXXX..'],
  folder: ['.XXXX.......', '.X..XXXXXX..', '.X.......X..', '.XXXXXXXXXX.', '.X........X.', '.X........X.', '.XXXXXXXXXX.'],
  chart: ['.........XX.', '.........XX.', '......XX.XX.', '......XX.XX.', '...XX.XX.XX.', '...XX.XX.XX.', 'XX.XX.XX.XX.', 'XX.XX.XX.XX.', 'XXXXXXXXXXXX'],
  shield: ['..XXXXXXXX..', '..X......X..', '..X.XXXX.X..', '..X.X..X.X..', '..X.XXXX.X..', '..X......X..', '...X....X...', '....X..X....', '.....XX.....'],
  bulb: ['....XXXX....', '...X....X...', '..X......X..', '..X......X..', '..X......X..', '...X....X...', '....XXXX....', '....XXXX....', '.....XX.....', '.....XX.....'],
  lock: ['....XXXX....', '...X....X...', '...X....X...', '..XXXXXXXX..', '..X......X..', '..X..XX..X..', '..X..XX..X..', '..X......X..', '..XXXXXXXX..'],
  key: ['..XXXXX.....', '..X...X.....', '..XXXXX.....', '....XX......', '....XX......', '....XXX.....', '....XX......', '....XX......'],
};

export function icon(ctx, name, x, y, s = 2, col = C.white) {
  const mask = ICONS[name];
  if (!mask) return;
  ctx.fillStyle = col;
  mask.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === 'X') ctx.fillRect(x + i * s, y + j * s, s, s);
  });
}

export const ICON_NAMES = Object.keys(ICONS);

// ---------- таблица ----------
export function table(ctx, x, y, cols, rows, cw, ch, opts = {}) {
  for (let r = 0; r <= rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const cx = x + c * cw, cy = y + r * ch;
      if (r === 0) rect(ctx, cx, cy, cw, ch, C.plum);
      frame(ctx, cx, cy, cw, ch, C.white, 2);
      const val = r === 0 ? cols[c] : rows[r - 1][c];
      const isBad = opts.bad && val && String(val).startsWith('!');
      txt(ctx, String(val).replace(/^!/, ''), cx + 8, cy + ch / 2 - 4,
        r === 0 ? 5 : 6, r === 0 ? C.yellow : (isBad ? C.red : C.white), 'left', cw - 14);
    }
  }
}


// ---------- камера ----------
// Допустимые зумы: 0.5, 0.75, 1, 1.25, 1.5, 2 (при SC=4 это целые 2,3,4,5,6,8).
export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

export function quantizeZoom(z) {
  // округляем к ближайшему допустимому, чтобы SC·z остался целым
  let best = ZOOM_STEPS[0];
  let d = Math.abs(z - best);
  for (const s of ZOOM_STEPS) { const dd = Math.abs(z - s); if (dd < d) { d = dd; best = s; } }
  return best;
}

// Ключи камеры: [{ t, z, x, y }] — время, зум, центр в логических пикселях.
// Между ключами линейная интерполяция, зум квантуется (он «щёлкает» ступенями — это нормально для пикселя).
export function camAt(t, keys) {
  if (!keys.length) return { z: 1, x: LW / 2, y: LH / 2 };
  if (t <= keys[0].t) return { z: keys[0].z ?? 1, x: keys[0].x ?? LW / 2, y: keys[0].y ?? LH / 2 };
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const a = keys[i - 1], b = keys[i];
      const k = (t - a.t) / (b.t - a.t);
      return {
        z: quantizeZoom(lerp(a.z ?? 1, b.z ?? 1, k)),
        x: lerp(a.x ?? LW / 2, b.x ?? LW / 2, k),
        y: lerp(a.y ?? LH / 2, b.y ?? LH / 2, k),
      };
    }
  }
  const l = keys[keys.length - 1];
  return { z: l.z ?? 1, x: l.x ?? LW / 2, y: l.y ?? LH / 2 };
}

// Устанавливает трансформ так, что логическая точка (cx, cy) оказывается в центре кадра.
export function camera(ctx, { z = 1, x = LW / 2, y = LH / 2, shakeX = 0, shakeY = 0 } = {}) {
  const q = quantizeZoom(z);
  const s = SC * q;
  const ox = Math.round(W / 2 - x * s + shakeX * q);
  const oy = Math.round(H / 2 - y * s + shakeY * q);
  ctx.setTransform(s, 0, 0, s, ox, oy);
  ctx.imageSmoothingEnabled = false;
  return q;
}

// Тряска: сила затухает, шаг в целый пиксель — иначе появляется «скольжение».
export function shakeAt(t, events) {
  let x = 0, y = 0;
  for (const e of events) {
    if (t < e.t) continue;
    const d = t - e.t;
    const a = (e.a ?? 4) * Math.exp(-d * (e.decay ?? 9));
    if (a < .2) continue;
    x += a * Math.sin(d * 70);
    y += a * Math.cos(d * 83);
  }
  return { x: Math.round(x), y: Math.round(y) };
}

// Параллакс: слой движется медленнее камеры. k=0 — стоит, k=1 — как мир.
export function parallaxOffset(zoom, cx, cy, k) {
  return {
    x: (cx - LW / 2) * (1 - k) * (zoom - 1),
    y: (cy - LH / 2) * (1 - k) * (zoom - 1),
  };
}


// ---------- juice / анимационные приёмы ----------

// Появление с анципацией и отскоком. Возвращает масштабы и альфу.
// 0…0.25 — замах (сжатие по Y), 0.25…0.6 — выброс с перелётом, дальше — успокоение.
export function pop(t, t0, opts = {}) {
  const dur = opts.dur ?? 0.22;
  const squash = opts.squash ?? 0.10;
  const k = seg(t, t0, t0 + dur);
  if (k <= 0) return { a: 0, sx: 0, sy: 0 };
  const a = clamp(k * 4);
  let sy, sx;
  if (k < .25) {
    const q = k / .25;
    sy = 1 - squash * q;
    sx = 1 + squash * .5 * q;
  } else if (k < .6) {
    const q = (k - .25) / .35;
    sy = lerp(1 - squash, 1 + squash * 0.6, q);
    sx = lerp(1 + squash * .5, 1 - squash * 0.3, q);
  } else {
    const q = (k - .6) / .4;
    sy = lerp(1 + squash * 0.6, 1, q);
    sx = lerp(1 - squash * 0.3, 1, q);
  }
  return { a, sx, sy };
}

// Рисует окно с поп-анимацией (обёртка над windowBox).
export function popBox(ctx, x, y, w, h, t, t0, col = C.white, opts = {}) {
  const p = pop(t, t0, opts);
  if (p.a <= 0) return p;
  ctx.save();
  ctx.globalAlpha = p.a;
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(p.sx, p.sy);
  windowBox(ctx, -w / 2, -h / 2, w, h, col);
  ctx.restore();
  return p;
}

// Hit stop: время «замирает» на несколько кадров после удара.
// Использовать как tLocal = timeWithStops(t, STOPS) внутри сцены.
export function timeWithStops(t, events, fps = 30) {
  let out = t;
  for (const e of events) {
    const dur = (e.frames ?? 2) / fps;
    if (t > e.t) out -= Math.min(dur, t - e.t);
  }
  return out;
}

// Белая вспышка на 1-2 кадра после удара.
export function flashAt(t, events, fps = 30) {
  for (const e of events) {
    const dur = (e.frames ?? 1) / fps;
    if (t >= e.t && t < e.t + dur) return 1;
  }
  return 0;
}

// Резкий сдвиг кадра на удар: возвращает смещение в пикселях, гаснет за 100 мс.
export function punchAt(t, events) {
  let x = 0, y = 0;
  for (const e of events) {
    if (t < e.t) continue;
    const d = t - e.t;
    const k = Math.exp(-d * 26);
    const a = (e.amt ?? 4) * k;
    x += a * Math.sin(d * 90);
    y += a * Math.cos(d * 110);
  }
  return { x: Math.round(x), y: Math.round(y) };
}

// Дыхание: 1-2 пикселя, период ~0.9 с.
export function idleBob(t, amp = 1, period = 0.9) {
  return Math.round(Math.sin((t / period) * Math.PI * 2) * amp);
}

// Мигание: короткий закрытый кадр раз в period секунд.
export function blink(t, period = 3.2, len = 0.12) {
  return (t % period) < len;
}

// Частицы: 4-10 пиксельных точек разлетаются и гаснут.
export function burst(ctx, x, y, n, t, t0, opts = {}) {
  const dur = opts.dur ?? 0.30;
  const spd = opts.speed ?? 42;
  const col = opts.color ?? C.yellow;
  const k = seg(t, t0, t0 + dur);
  if (k <= 0 || k >= 1) return;
  const a = 1 - k;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + rnd(i) * .6;
    const dist = spd * k * (0.6 + 0.6 * rnd(i + 5));
    const px = x + Math.cos(ang) * dist;
    const py = y + Math.sin(ang) * dist;
    ctx.globalAlpha = a;
    rect(ctx, px, py, 2, 2, i % 3 === 0 ? C.white : col);
    ctx.globalAlpha = 1;
  }
}

// Каскад: i-й элемент появляется через step секунд после первого.
export function stagger(t, t0, i, step = 0.07) {
  return seg(t, t0 + i * step, t0 + i * step + 0.12);
}

// Текст с поп-анимацией (масштаб + альфа).
export function popText(ctx, str, x, y, size, col, t, t0, align = 'center', opts = {}) {
  const p = pop(t, t0, opts);
  if (p.a <= 0) return p;
  ctx.save();
  ctx.globalAlpha = p.a;
  ctx.translate(x, y + size * FS / 2);
  ctx.scale(p.sx, p.sy);
  txt(ctx, str, 0, -size * FS / 2, size, col, align);
  ctx.restore();
  return p;
}

// ---------- обёртка сцены ----------
// Возвращает функцию отрисовки в логических координатах с правильным трансформом.
export function sceneRoot(ctx, fn, t, lt) {
  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, LW, LH, C.black);
  fn(ctx, lt, t);
  ctx.restore();
}
