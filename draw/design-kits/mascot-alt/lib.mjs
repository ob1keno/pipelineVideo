// Библиотека альтернативного кита: маскоты, пиксельные утилиты, окна.
// Выделено из scene-expert-pixel-bot.mjs, чтобы использовать в других сценах.

// ---------- палитра PICO-8 ----------
export const C = {
  black: '#000000', navy: '#1D2B53', plum: '#7E2553', grey: '#5F574F',
  light: '#C2C3C7', white: '#FFF1E8', red: '#FF004D', green: '#00E436',
  blue: '#29ADFF', lav: '#83769C', pink: '#FF77A8', yellow: '#FFEC27',
};
export const FONT = '"Press Start 2P","VT323",monospace';
export const LW = 270, LH = 480;

let U = 4;                                  // экранных пикселей на логический
export const setUnit = u => { U = u; };
export const getUnit = () => U;

// ---------- утилиты ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const step = (t, fps = 12) => Math.floor(t * fps) / fps;

export const P = (ctx, x, y, w, h, col) => {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.round(w * U), Math.round(h * U));
};

export function px(ctx, str, x, y, size, col, align = 'left') {
  ctx.font = `${size * U}px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = col;
  ctx.fillText(str, Math.round(x * U), Math.round(y * U));
}

export function sprite(ctx, map, x, y, s, pal) {
  map.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) P(ctx, x + i * s, y + j * s, s, s, pal[ch]); }));
}

// окно с рамкой
export function box(ctx, x, y, w, h, fill, border = C.white) {
  P(ctx, x + 2, y, w - 4, h, border);
  P(ctx, x, y + 2, w, h - 4, border);
  P(ctx, x + 2, y + 2, w - 4, h - 4, fill);
  P(ctx, x + 1, y + 1, 1, 1, border);
  P(ctx, x + w - 2, y + 1, 1, 1, border);
  P(ctx, x + 1, y + h - 2, 1, 1, border);
  P(ctx, x + w - 2, y + h - 2, 1, 1, border);
  P(ctx, x + 2, y + 2, w - 4, h - 4, fill);
}

// пунктирная рамка-«декор»
export function dashBox(ctx, x, y, w, h, col) {
  for (let i = 0; i < w; i += 2) { P(ctx, x + i, y, 1, 1, col); P(ctx, x + i, y + h - 1, 1, 1, col); }
  for (let j = 0; j < h; j += 2) { P(ctx, x, y + j, 1, 1, col); P(ctx, x + w - 1, y + j, 1, 1, col); }
}

// ---------- маскоты ----------
const PAL0 = { K: '#000000', W: '#FFF1E8', L: '#C2C3C7', f: '#000000', Y: '#FFEC27', r: '#FF004D' };

export const MASCOTS = [
  {
    key: 'boks', name: 'БОКС', desc: 'классический квадратный робот',
    pal: { a: '#C2C3C7', b: '#83769C', c: '#FFF1E8', r: '#FF004D', e: '#00E436' }, legs: true, top: 2,
    head: ['......rr......', '......KK......', '.KKKKKKKKKKKK.', 'KccccccccccccK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[3, 5], [9, 5]], mouth: [5, 7, 4], mouthRows: 2,
    body: ['.KKKKKKKK.', 'KaaaaaaaaK', 'KaffffffaK', 'KaffeeffaK', 'KaffffffaK', 'KbbbbbbbbK', '.KKKKKKKK.'],
  },
  {
    key: 'shar', name: 'ШАР', desc: 'летающий круглый дрон',
    pal: { a: '#29ADFF', b: '#1B6AA8', c: '#BDEBFF', r: '#FF77A8', e: '#FFF1E8' }, legs: false, hover: 3, top: 0,
    head: ['....KrrK....', '..KKccccKK..', '.KccaaaaaaK.', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', '.KaaaaaaaaK.', '..KKbbbbKK..', '....KKKK....'],
    eyes: [[3, 3], [7, 3]], mouth: [5, 5, 2], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KbbbbbbK', '.KKKKKK.'],
  },
  {
    key: 'tv', name: 'ТВ', desc: 'голова-телевизор с рожками',
    pal: { a: '#FF77A8', b: '#B0456F', c: '#FFC6DC', r: '#FFF1E8', e: '#00E436' }, legs: true, top: 3,
    head: ['..K........K..', '...K......K...', '....K....K....', '.KKKKKKKKKKKK.', 'KaaaaaaaaaaaaK', 'KaKKKKKKKKKKaK', 'KaKffffffffKaK', 'KaKffffffffKaK', 'KaKffffffffKaK', 'KaKKKKKKKKKKaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[4, 6], [8, 6]], mouth: [5, 8, 4], mouthRows: 1,
    body: ['.KKKKKKKK.', 'KaaaaaaaaK', 'KacaaaarcK', 'KaaaaaaaaK', 'KbbbbbbbbK', '.KKKKKKKK.'],
  },
  {
    key: 'kot', name: 'КОТОБОТ', desc: 'кошачьи уши и хвост-антенна',
    pal: { a: '#83769C', b: '#5F574F', c: '#C2C3C7', p: '#FF77A8', e: '#FFF1E8' }, legs: true, top: 2, tail: true,
    head: ['KK..........KK', 'KpK........KpK', 'KppKKKKKKKKppK', 'KaaccccccccaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[4, 5], [8, 5]], mouth: [5, 7, 4], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KaWWWWaK', 'KaWWWWaK', 'KbbbbbbK', '.KKKKKK.'],
  },
  {
    key: 'disk', name: 'ДИСКЕТА', desc: 'голова-дискета с этикеткой',
    pal: { a: '#00A85A', b: '#00663A', c: '#00E436', e: '#00E436' }, legs: true, top: 0,
    head: ['KKKKKKKKKK..', 'KaaLLLLLaaK.', 'KaaLLLLLaaaK', 'KaaaaaaaaaaK', 'KaKKKKKKKKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKKKKKKKKaK', 'KbbbbbbbbbbK', 'KKKKKKKKKKKK'],
    eyes: [[3, 5], [7, 5]], mouth: [5, 7, 2], mouthRows: 1,
    body: ['.KKKKKK.', 'KaaaaaaK', 'KffffaaK', 'KaaaaaaK', 'KbbbbbbK', '.KKKKKK.'],
  },
];

const CROWN = ['K.K.K.K', 'KYKYKYK', 'KYYrYYK', 'KKKKKKK'];
const LEG = ['KaK', 'KaK', 'KaK', 'KKK'];

function bres(x0, y0, x1, y1) {
  const pts = [];
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let i = 0; i < 200; i++) {
    pts.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return pts;
}

// Рисует маскота. (ox, oy) — центр и «земля» в логических пикселях, s — размер пикселя спрайта.
export function drawMascot(ctx, idx, ox, oy, s, pose = {}) {
  const M = MASCOTS[idx], pal = { ...PAL0, ...M.pal };
  const jump = pose.jump || 0;
  const pix = (gx, gy, col) => P(ctx, ox + gx * s, oy + (gy - jump) * s, s, s, col);
  const map = (rows, gx, gy) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') pix(gx + i, gy + j, pal[ch] || '#FF00FF'); }));
  const hover = M.hover || 0, Lh = M.legs ? 4 : 0;
  const bodyH = M.body.length, bodyW = M.body[0].length, headH = M.head.length, headW = M.head[0].length;
  const bodyBottom = -(hover + Lh), bodyTop = bodyBottom - bodyH, headTop = bodyTop - 1 - headH;
  const bL = -Math.floor(bodyW / 2), hL = -Math.floor(headW / 2);
  const tt = pose.t || 0;

  const sw = Math.max(5, 11 - jump * 1.5 - hover);
  P(ctx, ox - sw / 2 * s * .8, oy - .3 * s, sw * s * .8, .45 * s, 'rgba(0,0,0,.35)');

  if (M.legs) {
    const ph = pose.legPhase || 0;
    map(LEG, bL + 1, bodyBottom + (ph === 1 ? -1 : 0));
    map(LEG, bL + bodyW - 4, bodyBottom + (ph === 2 ? -1 : 0));
  } else {
    const fl = Math.floor(tt * 14) % 2;
    pix(-1, bodyBottom, C.red); pix(0, bodyBottom, C.red);
    if (fl) { pix(-1, bodyBottom + 1, C.yellow); pix(0, bodyBottom + 1, C.yellow); pix(-1, bodyBottom + 2, C.white); }
    else { pix(0, bodyBottom + 1, C.yellow); }
  }

  map(M.body, bL, bodyTop);
  pix(-1, bodyTop - 1, C.black); pix(0, bodyTop - 1, C.black);
  map(M.head, hL, headTop);

  const ec = pal.e, ey = pose.eyes || 'open';
  // взгляд: сдвигаем зрачки на 1 px в сторону направления
  const look = Math.round((pose.look || 0) * 1);
  M.eyes.forEach(([ex, eyy], k) => {
    const X = hL + ex + look, Y = headTop + eyy;
    const blink = () => { pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); };
    if (ey === 'wide') { for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) pix(X + i, Y + j, ec); pix(X, Y, C.white); }
    else if (ey === 'open' || ey === 'q') { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); if (ey === 'q') pix(X + (k ? 1 : 0), Y, C.white); }
    else if (ey === 'happy') { pix(X, Y + 1, ec); pix(X + 1, Y, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'blink') blink();
    else if (ey === 'wink') { if (k === 0) { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); } else blink(); }
    else if (ey === 'x') { pix(X, Y, C.red); pix(X + 1, Y + 1, C.red); pix(X + 1, Y, C.red); pix(X, Y + 1, C.red); }
  });

  const [mx, my, mw] = M.mouth, mX = hL + mx, mY = headTop + my, mo = pose.mouth || 'flat';
  if (mo === 'flat') for (let i = 0; i < mw; i++) pix(mX + i, mY, ec);
  if (mo === 'smile') { for (let i = 0; i < mw; i++) pix(mX + i, mY, ec); pix(mX, mY - 1, ec); pix(mX + mw - 1, mY - 1, ec); }
  if (mo === 'open') { for (let i = 1; i < mw - 1; i++) { pix(mX + i, mY, ec); if (M.mouthRows > 1) pix(mX + i, mY + 1, ec); } }

  if (pose.crown) map(CROWN, -3, headTop + M.top - 3 + (pose.crownDy || 0));

  if (M.tail) {
    const w = Math.round(Math.sin(tt * 8));
    const set = bres(bL + bodyW, bodyBottom - 2, bL + bodyW + 3, bodyBottom - 5 + w);
    set.forEach(([x, y]) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pix(x + dx, y + dy, C.black); });
    set.forEach(([x, y]) => pix(x, y, pal.a));
  }

  const arm = (sx, sy, off, dir) => {
    // длина руки ограничена: поднятая рука не должна быть длиннее корпуса
    const MAXLEN = 7;
    let dxr = off[0], dyr = off[1];
    const len = Math.hypot(dxr, dyr) || 1;
    if (len > MAXLEN) { dxr = Math.round(dxr / len * MAXLEN); dyr = Math.round(dyr / len * MAXLEN); }
    const ex = sx + dxr, ey2 = sy + dyr;
    const set = new Map();
    bres(sx, sy, ex, ey2).forEach(([x, y]) => set.set(x + ',' + y, 'b'));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) set.set((ex + i) + ',' + (ey2 + j), 'c');
    const outline = new Set();
    set.forEach((_, k) => { const [x, y] = k.split(',').map(Number); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const kk = (x + i) + ',' + (y + j); if (!set.has(kk)) outline.add(kk); } });
    outline.forEach(k => { const [x, y] = k.split(',').map(Number); pix(x, y, C.black); });
    set.forEach((v, k) => { const [x, y] = k.split(',').map(Number); pix(x, y, v === 'b' ? pal.b : pal.c); });
    return [ex, ey2];
  };
  const handL = arm(bL - 1, bodyTop + 2, pose.armL || [-1, 4], -1);
  const handR = arm(bL + bodyW, bodyTop + 2, pose.armR || [1, 4], 1);

  // ── объект в руках: табличка на двух штоках над кистями ──
  if (pose.held) {
    const H = pose.held;
    const cxL = ox + handL[0] * s, cyL = oy + (handL[1] - jump) * s;
    const cxR = ox + handR[0] * s, cyR = oy + (handR[1] - jump) * s;
    const tw = Math.max(18, H.text.length * 5 + 8);
    const th = 12;
    const rodH = 6;
    const midX = Math.round((cxL + cxR) / 2);
    const baseY = Math.round(Math.min(cyL, cyR));
    const topY = baseY - rodH - th;

    // штоки: по одному от каждой кисти вверх
    P(ctx, Math.round(cxL) - 1, baseY - rodH, 2, rodH, C.black);
    P(ctx, Math.round(cxL) - 1, baseY - rodH, 1, rodH, C.light);
    P(ctx, Math.round(cxR) - 1, baseY - rodH, 2, rodH, C.black);
    P(ctx, Math.round(cxR) - 1, baseY - rodH, 1, rodH, C.light);

    // табличка
    const mx = midX - Math.round(tw / 2);
    P(ctx, mx - 1, topY - 1, tw + 2, th + 2, C.black);
    P(ctx, mx, topY, tw, th, H.col || C.plum);
    P(ctx, mx, topY, tw, 1, C.light);              // блик сверху

    ctx.font = `${4 * U}px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillStyle = C.white;
    ctx.fillText(H.text, (mx + tw / 2) * U, (topY + 2) * U);
    ctx.textAlign = 'left';

    // кисти поверх штоков — видно, что держит
    P(ctx, Math.round(cxL) - 1, baseY - 1, 2, 2, C.light);
    P(ctx, Math.round(cxR) - 1, baseY - 1, 2, 2, C.light);
  }

  return {
    headTopY: oy + (headTop - jump) * s,
    headCx: ox,
    handL: [ox + handL[0] * s, oy + (handL[1] - jump) * s],
    handR: [ox + handR[0] * s, oy + (handR[1] - jump) * s],
    topY: oy + (headTop - jump) * s,
  };
}


// ---------- ИНВЕРСИЯ ПАЛИТРЫ ----------
// Настоящая инверсия: попиксельно по карте 7/12 цветов. Только на 1-2 кадра.
const INVERT_MAP = {
  '#000000': '#FFF1E8', '#1D2B53': '#FFEC27', '#7E2553': '#00E436',
  '#FFF1E8': '#000000', '#00E436': '#7E2553', '#FF004D': '#29ADFF',
  '#FFEC27': '#1D2B53', '#29ADFF': '#FF004D', '#83769C': '#5F574F',
  '#5F574F': '#83769C', '#C2C3C7': '#000000', '#FF77A8': '#00A85A',
};
function hexOf(r, g, b) {
  const h = (n) => n.toString(16).padStart(2, '0').toUpperCase();
  return '#' + h(r) + h(g) + h(b);
}
export function invertFrame(ctx, W, H) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const key = hexOf(d[i], d[i + 1], d[i + 2]);
    const inv = INVERT_MAP[key];
    if (!inv) continue;                       // цвета вне карты не трогаем
    const n = parseInt(inv.slice(1), 16);
    d[i] = (n >> 16) & 255;
    d[i + 1] = (n >> 8) & 255;
    d[i + 2] = n & 255;
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- СЛЕД ДВИЖЕНИЯ ----------
// Хвост из затухающих точек за движущимся объектом.
export function motionTrail(ctx, x0, y0, x1, y1, t, opts = {}) {
  const len = opts.len ?? 12;
  const col = opts.color ?? C.white;
  const life = opts.life ?? 0.25;
  const speed = opts.speed ?? 1;
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist, ny = dy / dist;
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const fade = Math.max(0, 1 - k) * Math.max(0, 1 - (t * speed % life) / life);
    if (fade <= 0.15) break;
    const x = Math.round(x1 - nx * i * 1.2);
    const y = Math.round(y1 - ny * i * 1.2);
    if ((Math.floor(t * 60) + i) % 3 === 0) continue;   // дизеринг, не альфа
    P(ctx, x, y, 1, 1, col);
  }
}


// ---------- ASCII-ЖИДКОСТЬ ----------
// Яркость в точке — сумма трёх синусоид (движок из docs/engines/ascii-fluid.html).
export function fluidValue(x, y, t) {
  let v = Math.sin(x * 0.15 + t) * Math.cos(y * 0.15 - t * 0.7);
  v += Math.sin((x + y) * 0.1 + t * 1.3) * 0.5;
  v += Math.sin((x - y) * 0.2 - t * 0.9) * 0.3;
  return (v + 1.8) / 3.6;
}

// Палитра по яркости: тёмный низ, светлый верх.
function fluidTone(v) {
  if (v < 0.38) return null;              // тёмная дыра
  if (v < 0.50) return C.navy;            // едва проступает
  if (v < 0.62) return C.plum;
  if (v < 0.74) return C.lav;
  if (v < 0.88) return C.light;
  return C.white;                         // только самые яркие ядра
}

// Фон «кипящая жидкость». cell — размер ячейки в логических пикселях.
//   cell 2 → 135×240 блоков (мелко, как шум)
//   cell 4 → 67×120 блоков (крупнее, видны символы)
export function bgAscii(ctx, t, opts = {}) {
  const cell = opts.cell ?? 2;
  const speed = opts.speed ?? 0.6;
  const cols = Math.ceil(LW / cell);
  const rows = Math.ceil(LH / cell);
  const bg = opts.bg ?? C.black;

  P(ctx, 0, 0, LW, LH, bg);

  const T = t * speed;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const v = fluidValue(x, y, T);
      const col = fluidTone(v);
      if (!col) continue;
      P(ctx, x * cell, y * cell, cell, cell, col);
    }
  }

  // тёмная виньетка под текст
  if (opts.vignette !== false) {
    ctx.save();
    for (let y = 0; y < LH; y++) {
      const d = Math.max(0, Math.abs(y / LH - .5) - .3) * 1.1;
      if (d <= 0) continue;
      ctx.globalAlpha = Math.min(.55, d);
      P(ctx, 0, y, LW, 1, C.black);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// ---------- ИНТРО: ЛОГОТИП ИЗ ШУМА ----------
// k: 0 — чистый шум, 1 — логотип целиком.
// mask — функция, которая рисует логотип в переданном контексте (в логических px).
export function introNoise(ctx, t, k, drawLogo, opts = {}) {
  const cell = opts.cell ?? 2;
  const cols = Math.ceil(LW / cell);
  const rows = Math.ceil(LH / cell);
  const col = opts.color ?? C.white;
  const bg = opts.bg ?? C.black;
  const T = t * (opts.speed ?? 0.6);

  P(ctx, 0, 0, LW, LH, bg);

  // маска логотипа: рисуем в буфер и читаем, какие ячейки заняты
  const mask = new Uint8Array(cols * rows);
  if (drawLogo) {
    const g = new Uint8Array(cols * rows);
    const fakeP = (x, y, w, h) => {
      for (let yy = Math.max(0, Math.floor(y / cell)); yy < Math.min(rows, Math.ceil((y + h) / cell)); yy++) {
        for (let xx = Math.max(0, Math.floor(x / cell)); xx < Math.min(cols, Math.ceil((x + w) / cell)); xx++) {
          g[yy * cols + xx] = 1;
        }
      }
    };
    drawLogo(fakeP);
    for (let yy = 0; yy < rows; yy++) for (let xx = 0; xx < cols; xx++) {
      // соседи тоже закрашивают — сглаживаем край
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = (yy + dy) * cols + (xx + dx);
        if (yy + dy >= 0 && yy + dy < rows && xx + dx >= 0 && xx + dx < cols && g[j]) n++;
      }
      mask[yy * cols + xx] = n > 0 ? 1 : 0;
    }
  }

  // сборка: шум вытесняется логотипом по прогрессу k
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const noise = fluidValue(x, y, T);
      const isLogo = mask[i] === 1;
      // шум виден, пока логотип не собрался; внутри логотипа — почти сразу
      const threshold = isLogo ? 0.02 : 0.55 + k * 0.38;
      if (noise < threshold) continue;
      // логотип ярче шума
      P(ctx, x * cell, y * cell, cell, cell, isLogo ? col : (noise > 0.8 ? C.light : C.lav));
    }
  }
}

// ---------- фон ----------
export function bgSky(ctx, t, opts = {}) {
  const tint = opts.tint ?? 0;
  P(ctx, 0, 0, LW, LH, tint ? C.plum : C.navy);
  for (let j = 0; j < LH; j++) {
    const d = Math.pow(j / LH, 1.3) * 6;
    ctx.fillStyle = tint ? C.navy : C.plum;
    for (let i = 0; i < LW; i++) if ((i + j) % 6 < d) ctx.fillRect(i * U, j * U, U, U);
  }
  for (let i = 0; i < 26; i++) {
    const x = (i * 37 + 11) % LW, y = (i * 53 + 7) % (LH * .6);
    ctx.globalAlpha = .35 + .5 * Math.abs(Math.sin(t * 1.4 + i));
    P(ctx, x, y, 1, 1, C.white);
    ctx.globalAlpha = 1;
  }
  // земля
  P(ctx, 0, LH - 18, LW, 18, C.grey);
  for (let i = 0; i < 9; i++) { P(ctx, i * 30, LH - 16, 26, 1, C.light); P(ctx, i * 30 + 14, LH - 8, 26, 1, C.light); }
}
