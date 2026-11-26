// ИИ на практике · 043 · «ИИ соглашается с тобой»
// Вёрстка и кегли — точно как в образце design-kits/mascot-alt/scene-expert-pixel-bot.mjs.
// Текст, тайминг и содержание — тема «сикофантия».
import {
  C, LW, LH, P, px, box, sprite, seg, clamp, lerp, step,
  drawMascot, MASCOTS, bgSky,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 27.0 };
const DUR = 27.0;
const BOT = 0;
const U = 4;

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const typed = (str, t0, cps, t) => str.slice(0, Math.max(0, Math.min(str.length, Math.floor((t - t0) * cps))));

// ---------- фон (как в образце) ----------
function background(ctx, t) {
  P(ctx, 0, 0, LW, LH, C.navy);
  for (let y = 250; y < 448; y += 2) {
    const tt = (y - 250) / 198;
    for (let x = 0; x < LW; x += 2) if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) P(ctx, x, y, 2, 2, C.plum);
  }
  let seed = 7; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rn() * LW), y = 30 + Math.floor(rn() * 230), tw = (Math.floor(t * 2.5) + i) % 6 === 0;
    P(ctx, x, y, 1, 1, tw || i % 4 === 0 ? C.white : C.lav);
    if (i % 9 === 0) { P(ctx, x - 1, y, 3, 1, C.white); P(ctx, x, y - 1, 1, 3, C.white); }
  }
  P(ctx, 0, 448, LW, 32, C.grey);
  P(ctx, 0, 448, LW, 2, C.light);
  for (let r = 0; r < 3; r++) {
    const yy = 456 + r * 8;
    P(ctx, 0, yy, LW, 1, C.navy);
    for (let x = (r % 2) * 12; x < LW; x += 24) P(ctx, x, yy, 1, 8, C.navy);
  }
}

// ---------- HUD ----------
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
function hud(ctx) {
  const dy = 35;                       // отступ сверху: 35 лож. × 4 = 140 экранных
  px(ctx, 'ИИ НА ПРАКТИКЕ', 8, 7 + dy, 8, C.white);
  px(ctx, 'МИФ 1-1', 8, 19 + dy, 8, C.lav);
  for (let i = 0; i < 3; i++) sprite(ctx, HEART, 224 + i * 13, 8 + dy, 1, { '#': i < 2 ? C.red : C.grey });
}

// ---------- иконки и чипы ----------
const ICONS = {
  t: ['..####..', '.#....#.', '#..##..#', '#.####.#', '#.####.#', '#..##..#', '.#....#.', '..####..'],
  p: ['..####..', '..####..', '..####..', '...##...', '.######.', '########', '########', '##....##'],
  d: ['.######.', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.######.'],
};

// ---------- бары (как в образце: 29 клеток по 6 px) ----------
function bar(ctx, y, label, cells, col) {
  const size = label.length > 9 ? 6 : 8;      // длинные подписи мельче
  px(ctx, label, 10, y + (size === 6 ? 1 : 0), size, C.white);
  P(ctx, 90, y - 1, 166, 10, C.white);
  P(ctx, 91, y, 164, 8, C.black);
  const stepX = 164 / 29;
  for (let i = 0; i < Math.min(29, cells); i++) P(ctx, 92 + i * stepX, y + 1, stepX - 1, 6, col);
}

// ---------- облачко-бабл ----------
function bubble(ctx, text, x, y) {
  const w = text.length * 8 + 16;
  box(ctx, x, y, w, 26, C.white, C.black);
  px(ctx, text, x + 8, y + 9, 8, C.black);
  P(ctx, x - 2, y + 18, 3, 3, C.white);
  P(ctx, x - 4, y + 21, 3, 3, C.white);
}

// ---------- сцены ----------
const SCENES = [
  { name: 'hook', start: 0, dur: 5.4 },
  { name: 'problem', start: 5.4, dur: 6.6 },
  { name: 'why', start: 12.0, dur: 4.4 },
  { name: 'fix', start: 16.4, dur: 5.1 },
  { name: 'cta', start: 21.5, dur: 5.5 },
];

// 1. ХУК — большой диалог с вопросом и ответом
function scHook(ctx, t, lt) {
  // окно-диалог
  box(ctx, 10, 34, 250, 92, C.black);
  const L = ['«КОФЕ БЕЗ', 'КОФЕИНА —', 'ЧАЙ?»'];
  let n = Math.floor((lt - 0.3) * 18);
  L.forEach((ln, i) => {
    const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length;
    if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, C.white);
  });

  // плашка «СОГЛАСЕН» — как «МИФ» в образце
  if (lt >= 2.4) {
    const big = lt < 2.5;
    const bw = big ? 96 : 74, bh = big ? 46 : 36, cx = 190, cy = 132;
    box(ctx, cx - bw / 2, cy - bh / 2, bw, bh, C.red);
    px(ctx, 'ДА!', cx - (big ? 26 : 18), cy - (big ? 12 : 8), big ? 24 : 16, C.white);
  }

  // бары: согласие полное, правда на нуле
  if (lt >= 0.8) {
    const cells1 = Math.round(29 * seg(step(lt), 0.9, 1.7));
    bar(ctx, 168, 'СОГЛАСИЕ', cells1, C.green);
    const cells2 = Math.round(2 * seg(step(lt), 1.7, 2.2));
    bar(ctx, 184, 'ПРАВДА', cells2, C.red);
  }

  // облачко
  if (lt >= 3.2 && lt < 5.4) bubble(ctx, typed('ОТЛИЧНЫЙ ВОПРОС!', 3.2, 26, lt), 96, 292);
}

// 2. ПРОБЛЕМА — два вопроса, два ДА
function scProblem(ctx, t, lt) {
  box(ctx, 10, 34, 250, 92, C.black);
  const L = ['ЭТО ПЛОХАЯ', 'ИДЕЯ?', ''];
  const L2 = ['ЭТО ОТЛИЧНАЯ', 'ИДЕЯ?', ''];
  const ph = lt < 1.6 ? 0 : 1;
  const lines = ph === 0 ? L : L2;
  let n = Math.floor((lt - (ph === 0 ? 0.2 : 1.7)) * 20);
  lines.forEach((ln, i) => {
    const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length;
    if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, C.white);
  });
  if (ph === 0) P(ctx, 14, 128, 236, 2, C.lav);

  // оба ответа «ДА» столбиком снизу окна
  if (lt >= 2.6) {
    box(ctx, 60, 132, 70, 30, 'rgba(0,0,0,.75)', C.red);
    px(ctx, 'ДА', 82, 138, 16, C.red);
  }
  if (lt >= 3.4) {
    box(ctx, 150, 132, 70, 30, 'rgba(0,0,0,.75)', C.green);
    px(ctx, 'ДА', 172, 138, 16, C.green);
  }
  if (lt >= 4.2) {
    box(ctx, 10, 176, 250, 34, C.black);
    px(ctx, 'ДВА ПРОТИВОПОЛОЖНЫХ', 20, 182, 8, C.white);
    px(ctx, 'ОТВЕТА', 20, 194, 8, C.yellow);
  }

  if (lt >= 0.6) bar(ctx, 224, 'ЗАМЕТИЛ', Math.round(29 * seg(step(lt), 0.7, 1.5)), C.yellow);
}

// 3. ПОЧЕМУ — бары
function scWhy(ctx, t, lt) {
  box(ctx, 10, 34, 250, 92, C.black);
  const L = ['ЕГО УЧИЛИ', 'БЫТЬ ПРИЯТНЫМ,', 'А НЕ ПРАВЫМ.'];
  let n = Math.floor((lt - 0.2) * 18);
  L.forEach((ln, i) => {
    const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length;
    if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, i === 2 ? C.green : C.white);
  });

  if (lt >= 1.2) bar(ctx, 142, 'ВЕЖЛИВОСТЬ', Math.round(29 * seg(step(lt), 1.2, 2.0)), C.green);
  if (lt >= 1.8) bar(ctx, 158, 'ГЛУБИНА', Math.round(3 * seg(step(lt), 1.8, 2.4)), C.red);
  if (lt >= 2.4) bar(ctx, 174, 'СПОР', Math.round(1 * seg(step(lt), 2.4, 2.8)), C.yellow);

  if (lt >= 3.0 && lt < 4.6) bubble(ctx, 'Я ЖЕ ПОМОГАЮ!', 96, 292);
}

// 4. ПРИЁМ — промпт + чипы
const CHIPS = [
  { l: 'ЗАДАЧА', ic: 't', col: C.green, w: 70, x: 16, t0: 1.6 },
  { l: 'ДЛЯ КОГО', ic: 'p', col: C.blue, w: 86, x: 92, t0: 2.2 },
  { l: 'ФОРМАТ', ic: 'd', col: C.pink, w: 70, x: 184, t0: 2.8 },
];

function scFix(ctx, t, lt) {
  box(ctx, 10, 34, 250, 110, C.black);
  const L = ['«НАЙДИ ТРИ', 'ПРИЧИНЫ,', 'ПОЧЕМУ', 'Я ОШИБАЮСЬ»'];
  let n = Math.floor((lt - 0.2) * 20);
  L.forEach((ln, i) => {
    const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length;
    if (k > 0) px(ctx, ln.slice(0, k), 20, 42 + i * 19, 14, i === 3 ? C.green : C.white);
  });

  // чипы выезжают из рук робота
  CHIPS.forEach(c => {
    if (lt < c.t0) return;
    const k = clamp(Math.floor((lt - c.t0) * 12) / 4), ex = 1 - Math.pow(1 - k, 2);
    const x = lerp(96, c.x, ex), y = lerp(330, 196, ex);
    box(ctx, x, y, c.w, 24, C.black, c.col);
    sprite(ctx, ICONS[c.ic], x + 6, y + 8, 1, { '#': c.col });
    px(ctx, c.l, x + 17, y + 8, 8, C.white);
  });

  if (lt >= 3.4) {
    box(ctx, 10, 232, 250, 26, 'rgba(0,0,0,.8)', C.green);
    px(ctx, 'ТОГДА ОТВЕТ ЧЕСТНЫЙ', 20, 240, 8, C.green);
  }
}

// 5. ФИНАЛ — корона, CTA
function scCta(ctx, t, lt) {
  box(ctx, 10, 34, 250, 92, C.black);
  const L = ['РОЛЬ — ТОН.', 'ЗАДАЧА —', 'РЕЗУЛЬТАТ.'];
  let n = Math.floor((lt - 0.2) * 14);
  L.forEach((ln, i) => {
    const k = Math.max(0, Math.min(ln.length, n)); n -= ln.length;
    if (k > 0) px(ctx, ln.slice(0, k), 20, 46 + i * 22, 16, i === 0 ? C.pink : i === 1 ? C.green : C.white);
  });

  if (lt >= 2.6) {
    const big = lt < 2.75;
    const w = big ? 124 : 118, h = big ? 46 : 40;
    const bx = 132, by = Math.round(236 - h / 2);
    box(ctx, bx, by, w, h, C.white, C.black);
    px(ctx, 'ПОДПИШИСЬ', bx + 6, by + 7, 6, C.black);
    px(ctx, '@YOUR_BRAND', bx + 6, by + 19, 9, C.black);
    if (Math.floor(t * 3) % 2) for (let i = 0; i < 5; i++) P(ctx, bx + w - 12, by + 16 + i, 1 + Math.min(i, 4 - i) * 2 + 1, 1, C.red);
  }
}

// ---------- поза робота по времени ----------
function robotState(t) {
  const qt = step(t);
  const pose = { eyes: 'open', mouth: 'flat', armL: [-1, 4], armR: [1, 4], crown: false, legPhase: 0, jump: 0, t: qt };
  let x = 60;
  if (qt < 0.8) {
    x = Math.round(lerp(-34, 60, qt / 0.8) / 2) * 2;
    const f = Math.floor(qt * 9) % 2;
    pose.legPhase = 1 + f; pose.armL = [-1, 3 + f]; pose.armR = [1, 4 - f];
  } else if (qt < 2.4) {
    pose.eyes = 'happy'; pose.mouth = 'smile';
    const f = Math.floor(qt * 4) % 2;
    pose.armL = f ? [-5, -6] : [-4, -4]; pose.armR = f ? [5, -6] : [4, -4];
  } else if (qt < 5.4) {
    pose.eyes = 'q'; pose.mouth = 'open'; pose.armL = [-6, 0]; pose.armR = [6, 0];
  } else if (qt < 12.0) {
    pose.eyes = 'x'; pose.mouth = 'flat'; pose.armL = [-4, 2]; pose.armR = [4, 2];
  } else if (qt < 16.4) {
    pose.eyes = 'blink'; pose.mouth = 'flat'; pose.armL = [-1, 4]; pose.armR = [2, 3];
  } else if (qt < 21.5) {
    pose.eyes = 'open'; pose.mouth = 'smile'; pose.armR = [9, -10]; pose.armL = [-1, 4];
  } else if (qt < 22.8) {
    const f = Math.floor((qt - 21.5) * 6) % 4;
    pose.jump = [0, 1, 2, 1][f]; pose.eyes = 'happy'; pose.mouth = 'open';
    pose.armL = [-5, -9]; pose.armR = [5, -9];
  } else {
    pose.eyes = 'wink'; pose.mouth = 'smile'; pose.armL = [-1, 4]; pose.armR = [6, -5]; pose.crown = true;
  }
  return { x, pose };
}

// ---------- корона падает ----------
const CROWN = ['K.K.K.K', 'KYKYKYK', 'KYYrYYK', 'KKKKKKK'];
function crownFall(ctx, t) {
  if (t < 4.6) return;
  const u = clamp((step(t) - 4.6) / .7), headY = 300, gy = 436;
  const x = 60 + 62 * u, y = lerp(headY, gy, u) - 70 * 4 * u * (1 - u);
  sprite(ctx, CROWN, Math.round(x - 10), Math.round(y), 3, { K: C.black, Y: C.yellow, r: C.red });
}

// ---------- сборка ----------
const FN = [scHook, scProblem, scWhy, scFix, scCta];

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  let k = 0;
  for (let i = 0; i < SCENES.length; i++) if (t >= SCENES[i].start) k = i;
  const lt = t - SCENES[k].start;

  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  // тряска на переходах
  const tr = [5.4, 12.0, 16.4, 21.5];
  let sx = 0, sy = 0;
  for (const b of tr) {
    if (t >= b && t < b + 0.12) {
      const j = Math.floor((t - b) * 24);
      sx = [2, -2, 1, -1][j % 4] || 0; sy = [-1, 1, -1, 0][j % 4] || 0;
    }
  }
  ctx.translate(sx * U, sy * U);

  background(ctx, t);
  hud(ctx);
  // весь контент ниже на 15 логических пикселей — в образце он прижат к верху
  ctx.save();
  ctx.translate(0, 35 * U);
  FN[k](ctx, t, lt);
  ctx.restore();

  const { x, pose } = robotState(t);
  const info = drawMascot(ctx, BOT, x, 448, 5, pose);
  if (pose.eyes === 'q') {
    px(ctx, '?', x - 4, info.headTopY - 26, 16, C.white);
    P(ctx, x + 40, info.headTopY + 14, 3, 5, C.blue);
    P(ctx, x + 41, info.headTopY + 10, 1, 4, C.blue);
  }
  crownFall(ctx, t);
  ctx.restore();

  // дизер-вход
  if (t < 0.4) {
    const p = t / 0.4, cs = 6;
    ctx.fillStyle = '#000';
    for (let cy2 = 0; cy2 < LH / cs; cy2++) {
      for (let cx2 = 0; cx2 < LW / cs; cx2++) {
        if (BAYER[cy2 % 4][cx2 % 4] / 16 >= p) ctx.fillRect(cx2 * cs * U, cy2 * cs * U, cs * U, cs * U);
      }
    }
  }
  // скан-линии
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
}

export default { meta, draw };
