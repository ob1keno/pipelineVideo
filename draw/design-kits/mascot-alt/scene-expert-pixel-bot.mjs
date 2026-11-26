// «ИИ на практике» — пиксельная сцена 10 с: миф «ты эксперт мирового уровня» + робот-маскот
// Контракт: export function draw(ctx, t, env) — чистая функция от времени t (сек), 1080x1920, 30 fps.
// Выбор маскота: константа MASCOT (0..4) или env.mascot. Обложка/кадр: draw(ctx, 4.6, {}).
//
// ВАЖНО: нужен шрифт «Press Start 2P» (Google Fonts, лицензия OFL) с кириллицей.
//  node + @napi-rs/canvas: GlobalFonts.registerFromPath('PressStart2P-Regular.ttf', 'Press Start 2P')
//  браузер: @font-face / Google Fonts. Без него текст упадёт на запасной шрифт.
// Всё рисуется «логическими пикселями» (1 лог. пиксель = 4 экранных), поэтому края чёткие без offscreen-буфера.

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 10, title: 'Миф «ты эксперт» — пиксель + робот' };
export const MASCOT = 0;

let U = 4;                         // экранных пикселей на логический (для листа вариантов можно менять)
export const setUnit = u => { U = u; };
const LW = 270, LH = 480;
const FONT = '"Press Start 2P","VT323",monospace';

// ---------- палитра (PICO-8) ----------
const C = { black: '#000000', navy: '#1D2B53', plum: '#7E2553', grey: '#5F574F', light: '#C2C3C7', white: '#FFF1E8', red: '#FF004D', green: '#00E436', blue: '#29ADFF', lav: '#83769C', pink: '#FF77A8', yellow: '#FFEC27' };

// ---------- утилиты ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const P = (ctx, x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x * U), Math.round(y * U), Math.round(w * U), Math.round(h * U)); };
function px(ctx, str, x, y, size, col) {
  ctx.font = `${size * U}px ${FONT}`; ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillStyle = col;
  ctx.fillText(str, Math.round(x * U), Math.round(y * U));
}
function sprite(ctx, map, x, y, s, pal) { map.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) P(ctx, x + i * s, y + j * s, s, s, pal[ch]); })); }
function box(ctx, x, y, w, h, fill, border = C.white) {
  P(ctx, x + 2, y, w - 4, h, border); P(ctx, x, y + 2, w, h - 4, border); P(ctx, x + 2, y + 2, w - 4, h - 4, fill);
  P(ctx, x + 1, y + 1, 1, 1, border); P(ctx, x + w - 2, y + 1, 1, 1, border); P(ctx, x + 1, y + h - 2, 1, 1, border); P(ctx, x + w - 2, y + h - 2, 1, 1, border);
  P(ctx, x + 2, y + 2, w - 4, h - 4, fill);
}
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const step = (t, fps = 12) => Math.floor(t * fps) / fps;
const typed = (str, t0, cps, t) => str.slice(0, Math.max(0, Math.min(str.length, Math.floor((t - t0) * cps))));

// ============================================================
//   МАСКОТЫ: 5 дизайнов на общей системе поз
// ============================================================
const PAL0 = { K: '#000000', W: '#FFF1E8', L: '#C2C3C7', f: '#000000', Y: '#FFEC27', r: '#FF004D' };
export const MASCOTS = [
  {
    key: 'boks', name: 'БОКС', desc: 'классический квадратный робот: антенна, экран на груди',
    pal: { a: '#C2C3C7', b: '#83769C', c: '#FFF1E8', r: '#FF004D', e: '#00E436' }, legs: true, top: 2,
    head: ['......rr......', '......KK......', '.KKKKKKKKKKKK.', 'KccccccccccccK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KaffffffffffaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[3, 5], [9, 5]], mouth: [5, 7, 4], mouthRows: 2,
    body: ['.KKKKKKKK.', 'KaaaaaaaaK', 'KaffffffaK', 'KaffeeffaK', 'KaffffffaK', 'KbbbbbbbbK', '.KKKKKKKK.'],
  },
  {
    key: 'shar', name: 'ШАР', desc: 'летающий круглый дрон: без ног, реактивная струя',
    pal: { a: '#29ADFF', b: '#1B6AA8', c: '#BDEBFF', r: '#FF77A8', e: '#FFF1E8' }, legs: false, hover: 3, top: 0,
    head: ['....KrrK....', '..KKccccKK..', '.KccaaaaaaK.', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', 'KaaffffffaaK', '.KaaaaaaaaK.', '..KKbbbbKK..', '....KKKK....'],
    eyes: [[3, 3], [7, 3]], mouth: [5, 5, 2], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KbbbbbbK', '.KKKKKK.'],
  },
  {
    key: 'tv', name: 'ТВ', desc: 'голова-телевизор с рожками антенны, лицо на экране',
    pal: { a: '#FF77A8', b: '#B0456F', c: '#FFC6DC', r: '#FFF1E8', e: '#00E436' }, legs: true, top: 3,
    head: ['..K........K..', '...K......K...', '....K....K....', '.KKKKKKKKKKKK.', 'KaaaaaaaaaaaaK', 'KaKKKKKKKKKKaK', 'KaKffffffffKaK', 'KaKffffffffKaK', 'KaKffffffffKaK', 'KaKKKKKKKKKKaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[4, 6], [8, 6]], mouth: [5, 8, 4], mouthRows: 1,
    body: ['.KKKKKKKK.', 'KaaaaaaaaK', 'KacaaaarcK', 'KaaaaaaaaK', 'KbbbbbbbbK', '.KKKKKKKK.'],
  },
  {
    key: 'kot', name: 'КОТОБОТ', desc: 'робот с кошачьими ушами и хвостом-антенной',
    pal: { a: '#83769C', b: '#5F574F', c: '#C2C3C7', p: '#FF77A8', e: '#FFF1E8' }, legs: true, top: 2, tail: true,
    head: ['KK..........KK', 'KpK........KpK', 'KppKKKKKKKKppK', 'KaaccccccccaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KaaffffffffaaK', 'KbbbbbbbbbbbbK', '.KKKKKKKKKKKK.'],
    eyes: [[4, 5], [8, 5]], mouth: [5, 7, 4], mouthRows: 1,
    body: ['.KKKKKK.', 'KccaaaaK', 'KaaaaaaK', 'KaWWWWaK', 'KaWWWWaK', 'KbbbbbbK', '.KKKKKK.'],
  },
  {
    key: 'disk', name: 'ДИСКЕТА', desc: 'голова-дискета с этикеткой-лицом, ретро-носитель',
    pal: { a: '#00A85A', b: '#00663A', c: '#00E436', e: '#00E436' }, legs: true, top: 0,
    head: ['KKKKKKKKKK..', 'KaaLLLLLaaK.', 'KaaLLLLLaaaK', 'KaaaaaaaaaaK', 'KaKKKKKKKKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKffffffKaK', 'KaKKKKKKKKaK', 'KbbbbbbbbbbK', 'KKKKKKKKKKKK'],
    eyes: [[3, 5], [7, 5]], mouth: [5, 7, 2], mouthRows: 1,
    body: ['.KKKKKK.', 'KaaaaaaK', 'KaLLLLaK', 'KaaaaaaK', 'KbbbbbbK', '.KKKKKK.'],
  },
];
const CROWN = ['K.K.K.K', 'KYKYKYK', 'KYYrYYK', 'KKKKKKK'];
const LEG = ['KaK', 'KaK', 'KaK', 'KKK'];

function bres(x0, y0, x1, y1) {
  const pts = []; let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (let i = 0; i < 200; i++) { pts.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  return pts;
}

// Рисует маскота. (ox, oy) — центр и «земля» в логических пикселях, s — размер пикселя спрайта.
// pose: eyes (open|happy|blink|q|x|wink), mouth (flat|smile|open), armL/armR [dx,dy] в пикселях спрайта,
//       hold ('sword'), crown (bool), crownDy, legPhase (0|1|2), jump, t (для хвоста/струи).
export function drawMascot(ctx, idx, ox, oy, s, pose = {}) {
  const M = MASCOTS[idx], pal = { ...PAL0, ...M.pal };
  const jump = pose.jump || 0;
  const pix = (gx, gy, col) => P(ctx, ox + gx * s, oy + (gy - jump) * s, s, s, col);
  const map = (rows, gx, gy) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') pix(gx + i, gy + j, pal[ch] || '#FF00FF'); }));
  const hover = M.hover || 0, Lh = M.legs ? 4 : 0, bodyH = M.body.length, bodyW = M.body[0].length, headH = M.head.length, headW = M.head[0].length;
  const bodyBottom = -(hover + Lh), bodyTop = bodyBottom - bodyH, headTop = bodyTop - 1 - headH;
  const bL = -Math.floor(bodyW / 2), hL = -Math.floor(headW / 2);
  const tt = pose.t || 0;
  // тень на земле
  const sw = Math.max(5, 11 - jump * 1.5 - hover); P(ctx, ox - sw / 2 * s * .8, oy - .3 * s, sw * s * .8, .45 * s, 'rgba(0,0,0,.35)');
  // ноги / струя
  if (M.legs) {
    const ph = pose.legPhase || 0;
    map(LEG, bL + 1, bodyBottom + (ph === 1 ? -1 : 0)); map(LEG, bL + bodyW - 4, bodyBottom + (ph === 2 ? -1 : 0));
  } else {
    const fl = Math.floor(tt * 14) % 2;
    pix(-1, bodyBottom, C.red); pix(0, bodyBottom, C.red); if (fl) { pix(-1, bodyBottom + 1, C.yellow); pix(0, bodyBottom + 1, C.yellow); pix(-1, bodyBottom + 2, C.white); } else { pix(0, bodyBottom + 1, C.yellow); }
  }
  map(M.body, bL, bodyTop);
  pix(-1, bodyTop - 1, C.black); pix(0, bodyTop - 1, C.black);
  map(M.head, hL, headTop);
  // лицо
  const ec = pal.e, ey = pose.eyes || 'open';
  M.eyes.forEach(([ex, eyy], k) => {
    const X = hL + ex, Y = headTop + eyy;
    const blink = () => { pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); };
    if (ey === 'open' || ey === 'q') { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); if (ey === 'q') pix(X + (k ? 1 : 0), Y, C.white); }
    else if (ey === 'happy') { pix(X, Y + 1, ec); pix(X + 1, Y, ec); pix(X + 1, Y + 1, ec); }
    else if (ey === 'blink') blink();
    else if (ey === 'wink') { if (k === 0) { pix(X, Y, ec); pix(X + 1, Y, ec); pix(X, Y + 1, ec); pix(X + 1, Y + 1, ec); } else blink(); }
    else if (ey === 'x') { pix(X, Y, C.red); pix(X + 1, Y + 1, C.red); pix(X + 1, Y, C.red); pix(X, Y + 1, C.red); }
  });
  const [mx, my, mw] = M.mouth, mX = hL + mx, mY = headTop + my, mo = pose.mouth || 'flat';
  if (mo === 'flat') for (let i = 0; i < mw; i++) pix(mX + i, mY, ec);
  if (mo === 'smile') { for (let i = 0; i < mw; i++) pix(mX + i, mY, ec); pix(mX - 0, mY - 1, ec); pix(mX + mw - 1, mY - 1, ec); }
  if (mo === 'open') { for (let i = 1; i < mw - 1; i++) { pix(mX + i, mY, ec); if (M.mouthRows > 1) pix(mX + i, mY + 1, ec); } }
  // корона
  if (pose.crown) map(CROWN, -3, headTop + M.top - 3 + (pose.crownDy || 0));
  // хвост
  if (M.tail) { const w = Math.round(Math.sin(tt * 8)); const set = bres(bL + bodyW, bodyBottom - 2, bL + bodyW + 3, bodyBottom - 5 + w); set.forEach(([x, y]) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pix(x + dx, y + dy, C.black); }); set.forEach(([x, y]) => pix(x, y, pal.a)); }
  // руки (после головы, чтобы не прятались)
  const arm = (sx, sy, off, dir) => {
    const ex = sx + off[0], ey2 = sy + off[1];
    const set = new Map(); bres(sx, sy, ex, ey2).forEach(([x, y]) => set.set(x + ',' + y, 'b'));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) set.set((ex + i) + ',' + (ey2 + j), 'c');
    const outline = new Set();
    set.forEach((_, k) => { const [x, y] = k.split(',').map(Number); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const kk = (x + i) + ',' + (y + j); if (!set.has(kk)) outline.add(kk); } });
    outline.forEach(k => { const [x, y] = k.split(',').map(Number); pix(x, y, C.black); });
    set.forEach((v, k) => { const [x, y] = k.split(',').map(Number); pix(x, y, v === 'b' ? pal.b : pal.c); });
    if (pose.hold === 'sword' && dir > 0) {
      const dx = off[0] || 1, dy = off[1], len = Math.hypot(dx, dy) || 1, bx = ex + Math.round(dx / len * 6), by = ey2 + Math.round(dy / len * 6);
      const bl = bres(ex, ey2, bx, by); bl.forEach(([x, y]) => { for (const [a, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pix(x + a, y + b2, C.black); }); bl.forEach(([x, y]) => pix(x, y, C.white));
    }
    return [ex, ey2];
  };
  const aL = pose.armL || [-1, 4], aR = pose.armR || [1, 4];
  arm(bL - 1, bodyTop + 2, aL, -1);
  const handR = arm(bL + bodyW, bodyTop + 2, aR, 1);
  return { headTopY: oy + (headTop - jump) * s, headCx: ox, handR: [ox + handR[0] * s, oy + (handR[1] - jump) * s], topY: oy + (headTop - jump) * s };
}

// ============================================================
//   СЦЕНА
// ============================================================
function background(ctx, t) {
  P(ctx, 0, 0, LW, LH, C.navy);
  for (let y = 250; y < 448; y += 2) { const tt = (y - 250) / 198; for (let x = 0; x < LW; x += 2) if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) P(ctx, x, y, 2, 2, C.plum); }
  let seed = 7; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rn() * LW), y = 30 + Math.floor(rn() * 230), tw = (Math.floor(t * 2.5) + i) % 6 === 0;
    P(ctx, x, y, 1, 1, tw || i % 4 === 0 ? C.white : C.lav);
    if (i % 9 === 0) { P(ctx, x - 1, y, 3, 1, C.white); P(ctx, x, y - 1, 1, 3, C.white); }
  }
  P(ctx, 0, 448, LW, 32, C.grey); P(ctx, 0, 448, LW, 2, C.light);
  for (let r = 0; r < 3; r++) { const yy = 456 + r * 8; P(ctx, 0, yy, LW, 1, C.navy); for (let x = (r % 2) * 12; x < LW; x += 24) P(ctx, x, yy, 1, 8, C.navy); }
}
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
function hud(ctx) {
  px(ctx, 'ИИ НА ПРАКТИКЕ', 8, 7, 8, C.white); px(ctx, 'МИФ 1-1', 8, 19, 8, C.lav);
  for (let i = 0; i < 3; i++) sprite(ctx, HEART, 224 + i * 13, 8, 1, { '#': i < 2 ? C.red : C.grey });
}
const ICONS = {
  t: ['..####..', '.#....#.', '#..##..#', '#.####.#', '#.####.#', '#..##..#', '.#....#.', '..####..'],
  p: ['..####..', '..####..', '..####..', '...##...', '.######.', '########', '########', '##....##'],
  d: ['.######.', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '.######.'],
};
const CHIPS = [{ l: 'ЗАДАЧА', ic: 't', col: C.green, w: 70, x: 16, t0: 4.8 }, { l: 'ДЛЯ КОГО', ic: 'p', col: C.blue, w: 86, x: 92, t0: 5.4 }, { l: 'ФОРМАТ', ic: 'd', col: C.pink, w: 70, x: 184, t0: 6.0 }];

function bar(ctx, y, label, cells, col) {
  px(ctx, label, 10, y, 8, C.white); P(ctx, 78, y - 1, 178, 10, C.white); P(ctx, 79, y, 176, 8, C.black);
  for (let i = 0; i < cells; i++) P(ctx, 80 + i * 6, y + 1, 5, 6, col);
}
function bubble(ctx, text, x, y) {
  const w = text.length * 8 + 16; box(ctx, x, y, w, 26, C.white, C.black);
  px(ctx, text, x + 8, y + 9, 8, C.black); P(ctx, x - 2, y + 18, 3, 3, C.white); P(ctx, x - 4, y + 21, 3, 3, C.white);
}
const BUBBLES = [[1.4, 3.2, 'Я ЭКСПЕРТ!'], [3.3, 3.95, '...?'], [5.0, 6.1, 'А ТАК?'], [6.4, 7.4, 'ТОЧНО!']];

// поза робота по времени
function robotState(t, T) {
  const qt = step(t);
  const pose = { eyes: 'open', mouth: 'flat', armL: [-1, 4], armR: [1, 4], crown: false, legPhase: 0, jump: 0, t: qt };
  let x = 60;
  const crownOn = qt >= 1.0 && qt < 4.3;
  if (qt < 1.0) {
    x = Math.round(lerp(-34, 60, qt / 1.0) / 2) * 2; const f = Math.floor(qt * 9) % 2;
    pose.legPhase = 1 + f; pose.armL = [-1, 3 + f]; pose.armR = [1, 4 - f];
  } else if (qt < 1.35) {
    const seq = [-14, -9, -5, -2, 0, -1, 0]; pose.crownDy = seq[Math.min(seq.length - 1, Math.floor((qt - 1.0) * 12))]; pose.eyes = 'blink';
  } else if (qt < 3.3) {
    const f = Math.floor(qt * 4) % 2; pose.eyes = 'happy'; pose.mouth = 'smile'; pose.armL = f ? [-5, -6] : [-4, -4]; pose.armR = f ? [5, -6] : [4, -4];
  } else if (qt < 3.9) {
    pose.eyes = 'q'; pose.mouth = 'open'; pose.armL = [-6, 0]; pose.armR = [6, 0];
  } else if (qt < 4.3) {
    pose.hold = 'sword'; pose.mouth = 'open';
    if (qt < 4.0) pose.armR = [5, -9]; else if (qt < 4.1) pose.armR = [9, -3]; else pose.armR = [8, 5];
    pose.armL = [-4, 2];
  } else if (qt < 4.8) {
    pose.eyes = qt < 4.5 ? 'x' : 'blink'; pose.mouth = 'flat';
  } else if (qt < 6.2) {
    const pulse = CHIPS.some(c => qt >= c.t0 && qt < c.t0 + .3);
    pose.eyes = 'open'; pose.mouth = 'smile'; pose.armR = pulse ? [9, -10] : [7, -3]; pose.armL = [-1, 4];
  } else if (qt < 7.4) {
    const f = Math.floor((qt - 6.2) * 6) % 4; pose.jump = [0, 1, 2, 1][f]; pose.eyes = 'happy'; pose.mouth = 'open'; pose.armL = [-5, -9]; pose.armR = [5, -9];
  } else {
    pose.eyes = 'wink'; pose.mouth = 'smile'; pose.armL = [-1, 4]; pose.armR = [6, -5];
  }
  pose.crown = crownOn;
  return { x, pose };
}

function drawDialog(ctx, t) {
  box(ctx, 10, 34, 250, 92, C.black);
  const L = ['«ТЫ - ЭКСПЕРТ', 'МИРОВОГО', 'УРОВНЯ»'];
  if (t < 7.4) {
    let n = Math.floor((t - 0.3) * 18);
    L.forEach((ln, i) => { const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length; if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, C.white); });
    const sp = clamp((step(t) - 4.3) / .2);
    if (sp > 0) P(ctx, 14, 52, 236 * Math.ceil(sp * 4) / 4, 3, C.red);
    if (t >= 4.4) {
      const big = t < 4.5;
      const bw = big ? 108 : 78, bh = big ? 58 : 40, cx = 215, cy = 102;
      box(ctx, cx - bw / 2, cy - bh / 2, bw, bh, C.red);
      px(ctx, 'МИФ', cx - (big ? 36 : 24), cy - (big ? 12 : 8), big ? 24 : 16, C.white);
    }
    if (t < 1.9) P(ctx, 236, 108, 6, 1, (Math.floor(t * 4) % 2) ? C.white : C.black);
  } else {
    const K = ['РОЛЬ - ТОН.', 'ЗАДАЧА -', 'РЕЗУЛЬТАТ.']; let n = Math.floor((t - 7.5) * 16);
    K.forEach((ln, i) => { const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length; if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, i === 0 ? C.pink : i === 1 ? C.green : C.white); });
  }
}

function sword(ctx, t) {
  // волна-«серп» летит от робота к фразе
  const q = step(t);
  if (q >= 4.1 && q < 4.3) {
    const k = Math.floor((q - 4.1) * 12), ys = [300, 210, 130], y = ys[Math.min(2, k)];
    for (let i = 0; i < 9; i++) { const dx = Math.round(Math.sin(i / 8 * Math.PI) * 6); P(ctx, 60 + 30 - dx, y + i * 3, 4 + dx, 3, C.white); }
    P(ctx, 70, y + 30, 36, 3, C.lav);
  }
}
function crownFall(ctx, t) {
  if (t < 4.3) return;
  const u = clamp((step(t) - 4.3) / .7), headY = 332, gy = 436;
  const x = 60 + 62 * u, y = lerp(headY, gy, u) - 70 * 4 * u * (1 - u);
  sprite(ctx, CROWN, Math.round(x - 10), Math.round(y), 3, { K: C.black, Y: C.yellow, r: C.red });
}

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, 10);
  U = 4;
  const mi = env.mascot ?? MASCOT;
  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  // тряска и вспышка после удара
  let sx = 0, sy = 0; const q = step(t);
  if (q >= 4.3 && q < 4.8) { const k = Math.floor((q - 4.3) * 12); sx = [2, -2, 1, -1, 0, 0][k] || 0; sy = [-1, 1, -1, 0, 0, 0][k] || 0; }
  ctx.translate(sx * U, sy * U);
  background(ctx, t);
  hud(ctx);
  drawDialog(ctx, t);

  // полосы показателей
  if (t >= 2.2) {
    const cellsTitle = Math.round(29 * seg(step(t), 2.3, 3.1));
    bar(ctx, 142, 'ТИТУЛ', cellsTitle, C.blue);
    let cells2 = Math.round(2 * seg(step(t), 3.1, 3.4)), col2 = C.red;
    if (t >= 6.3) { cells2 = Math.round(2 + 25 * seg(step(t), 6.3, 7.1)); col2 = cells2 > 3 ? C.green : C.red; }
    bar(ctx, 158, 'ТОЧНОСТЬ', Math.max(0, cells2), col2);
    if (t >= 3.4 && t < 6.3) px(ctx, '?', 262 - 8, 172, 8, C.red);
  }
  // роли — «выезжают» из рук робота
  CHIPS.forEach((c, i) => {
    if (q < c.t0) return;
    const k = clamp(Math.floor((q - c.t0) * 12) / 4), ex = 1 - Math.pow(1 - k, 2);
    const x = lerp(96, c.x, ex), y = lerp(330, 200, ex);
    box(ctx, x, y, c.w, 24, C.black, c.col);
    sprite(ctx, ICONS[c.ic], x + 6, y + 8, 1, { '#': c.col }); px(ctx, c.l, x + 17, y + 8, 8, C.white);
  });

  // робот
  const { x, pose } = robotState(t, 10);
  const info = drawMascot(ctx, mi, x, 448, 5, pose);
  if (pose.eyes === 'q') { px(ctx, '?', x - 4, info.headTopY - 26, 16, C.white); P(ctx, x + 40, info.headTopY + 14, 3, 5, C.blue); P(ctx, x + 41, info.headTopY + 10, 1, 4, C.blue); }
  BUBBLES.forEach(([a, b, s]) => { if (t >= a && t < b) bubble(ctx, typed(s, a, 22, t), 96, 292); });
  sword(ctx, t); crownFall(ctx, t);

  // CTA: шаблон — в Telegram
  if (t >= 8.6) {
    const big = t < 8.75; const w = big ? 166 : 156, h = big ? 50 : 44;
    box(ctx, 104 - (w - 156) / 2, 392 - (h - 44) / 2, w, h, C.white, C.black);
    px(ctx, 'ШАБЛОН ПРОМПТА', 112, 399, 8, C.black); px(ctx, 'TELEGRAM', 112, 413, 16, C.black);
    if (Math.floor(t * 3) % 2) for (let i = 0; i < 5; i++) P(ctx, 247, 410 + i, 1 + Math.min(i, 4 - i) * 2 + 1, 1, C.red);
  }
  ctx.restore();

  // вспышка в момент удара + строки развёртки
  if (q >= 4.25 && q < 4.34) { ctx.fillStyle = 'rgba(255,241,232,.75)'; ctx.fillRect(0, 0, 1080, 1920); }
  // дизер-вход из чёрного
  if (t < 0.4) { const p = t / 0.4, cs = 6; ctx.fillStyle = '#000'; for (let cy2 = 0; cy2 < LH / cs; cy2++) for (let cx2 = 0; cx2 < LW / cs; cx2++) if (BAYER[cy2 % 4][cx2 % 4] / 16 >= p) ctx.fillRect(cx2 * cs * U, cy2 * cs * U, cs * U, cs * U); }
  ctx.fillStyle = 'rgba(0,0,0,.14)'; for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
}

export default draw;
