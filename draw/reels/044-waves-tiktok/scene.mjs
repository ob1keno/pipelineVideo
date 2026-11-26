// YOUR_BRAND · 044 · TikTok «Эту картину нарисовал кот — шутка, код»
// Фон: консоль (PICO-8). Шрифты: минимум 8 логических px (правило DESIGN-KIT).
import { loadImage } from '@napi-rs/canvas';
import {
  C, LW, LH, P, px, box, seg, clamp, lerp,
  drawMascot, invertFrame, motionTrail,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 11.7 };
const DUR = 11.7;
const BOT = 3;          // КОТОБОТ
const U = 4;
// ordered dithering Bayer 4×4 — единственный легальный способ делать «полутона»
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
// плотность 0..1 в точку: рисуем пиксель, если порог ниже плотности
function dot(x, y, density, col) {
  if (BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] / 16 < density) P(ctxRef, x, y, 1, 1, col);
}
let ctxRef = null;

// ── волны (спрайты Хокусая) ─────────────────────────────────────
async function loadRow(n, count = 8) {
  const arr = [];
  for (let i = 1; i <= count; i++) {
    arr.push(await loadImage(new URL(`../../assets/waves/row${n}/frame${i}.png`, import.meta.url)));
  }
  return arr;
}
const R3 = await loadRow(3);
const frameAt = (t, fps = 12) => R3[Math.floor(t * fps) % R3.length];

function waveStrip(ctx, t, waterY, w, speed, alpha = 1) {
  const n = Math.ceil(LW / w) + 2;
  for (let i = 0; i < n; i++) {
    const x = -w + ((i * w + t * speed) % (LW + w * 2));
    const f = frameAt(t + i * .4);
    const h = Math.round(w * f.height / f.width);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(f, Math.round(x * U), Math.round((waterY - h) * U), Math.round((w + 2) * U), Math.round(h * U));
    ctx.restore();
  }
}

// ── волна линией (доказательство «это код») ──────────────────────
function waveLine(ctx, t, y, amp, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let x = 0; x < LW; x++) {
    const k = x / LW;
    const wy = y
      + Math.sin(k * 7.5 + t * 1.6) * amp
      + Math.sin(k * 17 - t * 2.4) * amp * 0.35
      + Math.sin(k * 31 + t * 3.1) * amp * 0.12;
    P(ctx, x, Math.round(wy), 1, 2, C.plum);
    P(ctx, x, Math.round(wy), 1, 1, C.white);
  }
  ctx.restore();
}

// ── фон-консоль ─────────────────────────────────────────────────
const TERM_LINES = [
  '$ node tools/render.mjs',
  '  scene: 044-waves',
  '  frames: 315',
  '  ok decode',
  '  ok encode',
  '$ node tools/music.mjs',
  '  bpm 120 / 6 bars',
  '$ git add .',
  '$ git commit -m "wave"',
  '  [main 4f2a1c] wave',
];

function terminalBg(ctx, t) {
  ctxRef = ctx;

  // плоский чёрный вместо #0A0812
  P(ctx, 0, 0, LW, LH, C.black);

  // сетка 8×8 дизерингом, 16% плотности
  for (let y = 0; y < LH; y++) {
    for (let x = 0; x < LW; x++) {
      if (x % 8 === 0 || y % 8 === 0) dot(x, y, 0.16, C.navy);
    }
  }

  // строки терминала: нормальный пиксельный шрифт, тусклый цвет палитры
  const scroll = (t * 6) % 18;
  for (let i = 0; i < 40; i++) {
    const line = TERM_LINES[(i + Math.floor(t * 1.6)) % TERM_LINES.length];
    const y = 4 + i * 9 - scroll;
    if (y < -12 || y > LH) continue;
    const col = line.indexOf('$') === 0 ? C.green : (line.indexOf('ok') >= 0 ? C.blue : C.lav);
    px(ctx, line, 6, y, 3, col);
  }

  // рамка окна
  P(ctx, 0, 0, LW, 1, C.lav);
  P(ctx, 0, LH - 1, LW, 1, C.lav);

  // мигающий курсор
  if (Math.floor(t * 2) % 2 === 0) P(ctx, 6, LH - 8, 5, 1, C.green);

  // затемнение только под шапкой — дизерингом, без градиента
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < LW; x++) {
      const density = 0.5 * (1 - y / 24);
      if (density > 0) dot(x, y, density, C.black);
    }
  }
}

function hud(ctx) {
  px(ctx, 'YOUR BRAND', 10, 10, 4, C.white);
}


// ── живая поза кота: дыхание, топанье, мигание, эмоции ──────────
function catPose(t, mood = 'idle', extra = {}) {
  const beat = Math.floor(t * 4) % 4;                 // 4 удара в секунду
  const breathe = Math.round(Math.sin(t * 2.6) * 0.9);
  const bounce = [0, -1, 0, 1][beat];
  const blink = (Math.floor(t * 3.1) % 5) === 0;      // мигает раз в ~1.6 с

  const MOODS = {
    idle:   { eyes: blink ? 'blink' : 'open', mouth: 'smile', armR: [5, -3], armL: [-1, 4], jump: 0 },
    happy:  { eyes: blink ? 'blink' : 'happy', mouth: 'smile', armR: [5, -4], armL: [-4, -4], jump: Math.max(0, -bounce) },
    shock:  { eyes: 'wide', mouth: 'open', armR: [5, -4], armL: [-5, -4], jump: 2 },
    think:  { eyes: 'open', mouth: 'flat', armR: [3, 1], armL: [-1, 4], jump: 0 },
    smug:   { eyes: 'wink', mouth: 'smile', armR: [6, -4], armL: [-1, 4], jump: 0 },
  };
  const m = MOODS[mood] || MOODS.idle;
  return {
    ...m,
    bob: breathe + bounce,      // покачивание + микро-прыжок в такт
    legPhase: beat % 3,
    t,
    ...extra,
  };
}


// ── движение кота: позиция и фаза шага по времени сцены ─────────
function catMove(lt, from, to, t0, t1) {
  const k = seg(lt, t0, t1);
  const x = Math.round(lerp(from, to, k));
  const moving = lt >= t0 && lt <= t1;
  return { x, moving, speed: moving ? Math.abs(to - from) / (t1 - t0) : 0 };
}

// ── 1. ХУК: «нарисовал КОТ» → зачёркивание → «КОД» ──────────────
function scHook(ctx, t, lt) {
  terminalBg(ctx, t);
  waveStrip(ctx, t, 347, 130, 22);
  waveLine(ctx, t, 343, 6, .55);

  // удивляется в момент подмены, потом радуется
  // замах: 2 кадра приседания и поджатых рук перед подменой
  const antic = lt >= 1.35 && lt < 1.7;
  const moodHook = antic ? 'idle' : lt > 1.0 && lt < 2.1 ? 'shock' : lt >= 2.1 ? 'happy' : 'idle';
  const poseHook = catPose(t, moodHook);
  if (antic) {
    poseHook.bob = 2;                    // присел
    poseHook.legPhase = 0;
    poseHook.armR = [1, 2];              // руки поджаты
    poseHook.armL = [-1, 2];
    poseHook.eyes = 'blink';
  }
  // взгляд на окно: оно справа-сверху от маскота
  poseHook.look = lt < 2.2 ? 1 : 0;
  drawMascot(ctx, BOT, 58, LH - 30, 5, poseHook);

  const k = seg(lt, 0.05, 0.3);
  if (k > 0) {
    const sc = lerp(1.3, 1, Math.pow(k, .5));
    ctx.save();
    ctx.translate(175 * U, 80 * U);
    ctx.scale(sc, sc);
    ctx.translate(-175 * U, -80 * U);
    box(ctx, 76, 34, 190, 110, C.black, C.white);
    px(ctx, 'ЭТИ ВОЛНЫ', 88, 46, 11, C.white);
    px(ctx, 'НАРИСОВАЛ', 88, 64, 11, C.white);
    ctx.restore();
  }

  const swap = seg(lt, 1.25, 1.7);
  const strike = seg(lt, 1.0, 1.4);
  if (lt > 0.3) {
    if (swap < 1) {
      px(ctx, 'КОТ', 88, 84, 19, C.white);
      if (strike > 0) {
        const w = Math.round(58 * strike);
        P(ctx, 88, 92, w, 3, C.red);
        P(ctx, 88, 96, w, 1, C.red);
        // хвост: искры за концом линии
        for (let i = 0; i < 6; i++) {
          const k = i / 6;
          P(ctx, 88 + w - i * 2, 92 + (i % 2), 1, 1, C.yellow);
        }
      }
    } else {
      const pop = Math.min(1, (lt - 1.7) / 0.12);
      const sc = lerp(1.35, 1, pop);
      ctx.save();
      ctx.translate(120 * U, 94 * U);
      ctx.scale(sc, sc);
      ctx.translate(-120 * U, -94 * U);
      px(ctx, 'КОД', 88, 84, 19, C.green);
      ctx.restore();
    }
  }

  if (lt > 1.68 && lt < 2.1) {
    const ph = (lt - 1.68) * 4;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const r = 6 + ph * 18;
      ctx.globalAlpha = Math.max(0, 1 - ph);
      P(ctx, 120 + Math.cos(a) * r, 94 + Math.sin(a) * r, 1, 1, C.green);
      ctx.globalAlpha = 1;
    }
  }

  // инверсия палитры на 2 кадра — момент подмены КОТ → КОД
  if (lt >= 1.70 && lt < 1.78) invertFrame(ctx, 1080, 1920);
}

  // инверсия палитры на 2 кадра — момент подмены
  // инверсия палитры на 2 кадра — момент подмены
// ── 2. КАК: синусы ──────────────────────────────────────────────
function scHow(ctx, t, lt) {
  terminalBg(ctx, t);
  waveLine(ctx, t, 243, 18, 1);
  waveStrip(ctx, t, 347, 120, 18, .9);

  // идёт вправо под окно с кодом, потом стоит и смотрит вверх
  const mv = catMove(lt, 58, 132, 0.15, 1.2);
  const poseHow = catPose(t, lt > 1.4 ? 'happy' : 'think');
  poseHow.legPhase = mv.moving ? Math.floor(t * 14) % 3 : 0;
  poseHow.look = -1;
  drawMascot(ctx, BOT, mv.x, LH - 30, 5, poseHow);

  const wk = seg(lt, 0.15, 0.4);
  if (wk > 0) {
    ctx.save(); ctx.globalAlpha = wk;
    box(ctx, 6, 59, 218, 86, C.black, C.lav);
    px(ctx, 'СИНУСЫ + ШУМ', 16, 67, 8, C.yellow);
    const lines = [
      ['sin(x*7.5 + t)', 0.25],
      ['sin(x*17 - t*2)', 0.55],
      ['sin(x*31 + t*3)', 0.85],
    ];
    lines.forEach(([code, t0], i) => {
      const kk = seg(lt, t0, t0 + 0.2);
      if (kk <= 0) return;
      ctx.globalAlpha = wk * kk;
      px(ctx, code, 16, 87 + i * 18, 8, C.green);
    });
    ctx.restore();
  }

  const ck = seg(lt, 1.5, 1.8);
  if (ck > 0) {
    ctx.save(); ctx.globalAlpha = ck;
    box(ctx, 6, 153, 218, 46, C.black, C.white);
    px(ctx, '7 ЦВЕТОВ', 14, 159, 8, C.white);
    const PAL = [C.black, C.navy, C.plum, C.white, C.lime, C.red, C.yellow];
    PAL.forEach((col, i) => {
      P(ctx, 14 + i * 28, 175, 22, 18, col);
      P(ctx, 14 + i * 28, 175, 22, 1, C.light);
    });
    ctx.restore();
  }
}

// ── 3. ДОКАЗАТЕЛЬСТВО: 300 строк ────────────────────────────────
function scProof(ctx, t, lt) {
  terminalBg(ctx, t);
  waveStrip(ctx, t, 347, 130, 20);

  // кот держит плашку и показывает на счётчик
  // подпрыгивает к счётчику, затем держит табличку
  // замах 2 кадра -> прыжок -> приземление
  const anticP = lt >= 0.45 && lt < 0.6;
  const jumpP = lt >= 0.6 && lt < 1.4
    ? Math.round(Math.sin((lt - 0.6) / 0.8 * Math.PI) * 26)
    : anticP ? -3 : 0;
  drawMascot(ctx, BOT, 58, LH - 30 - jumpP, 5, {
    ...catPose(t, 'happy'),
    armL: [3, 1], armR: [-3, 1],
    look: 1,
    held: lt > 1.8 ? { text: 'МУЗЫКА', col: C.yellow } : null,
  });

  box(ctx, 76, 71, 186, 70, C.black, C.green);
  px(ctx, 'ВСЁ В ЭТОМ', 169, 84, 9, C.white, 'center');
  px(ctx, 'РОЛИКЕ', 169, 102, 9, C.green, 'center');
  px(ctx, 'НАРИСОВАНО', 169, 122, 7, C.lav, 'center');

  const z = seg(lt, 1.3, 1.6);
  if (z > 0) {
    box(ctx, 76, 149, 186, 62, C.black, C.green);
    px(ctx, 'КОДОМ', 169, 157, 12, C.green, 'center');
    px(ctx, 'ДАЖЕ МУЗЫКА', 169, 180, 7, C.yellow, 'center');
  }
}

// ── 4. CTA ─────────────────────────────────────────────────────
function scCta(ctx, t, lt) {
  terminalBg(ctx, t);
  waveStrip(ctx, t, 347, 130, 18, .8);
  // идёт к кнопке и указывает на неё
  const mvC = catMove(lt, 58, 92, 0.1, 0.9);
  const poseC = catPose(t, 'smug', { crown: true });
  poseC.legPhase = mvC.moving ? Math.floor(t * 14) % 3 : 0;
  poseC.look = 1;
  poseC.armR = mvC.moving ? [3, 2] : [5, -4];
  drawMascot(ctx, BOT, mvC.x, LH - 30, 5, poseC);

  // сначала жёлтый призыв, под ним — блок с адресом
  const a = seg(lt, 0.05, 0.3);
  if (a > 0) {
    ctx.save();
    ctx.globalAlpha = a;
    px(ctx, 'ПОДРОБНЕЕ ▼', 135, 46, 9, C.yellow, 'center');
    ctx.restore();
  }
  const k = seg(lt, 0.3, 0.55);
  if (k > 0) {
    ctx.save();
    ctx.globalAlpha = k;
    box(ctx, 40, 72, 190, 74, C.white, C.black);
    px(ctx, 'В ТЕЛЕГЕ', 135, 82, 8, C.black, 'center');
    px(ctx, '@YOUR_BRAND', 135, 100, 12, C.black, 'center');
    // стрелка-указатель на кнопку
    if (Math.floor(lt * 4) % 2 === 0) px(ctx, '▼', 135, 122, 6, C.red, 'center');
    ctx.restore();
  }
}

// ── сборка ─────────────────────────────────────────────────────
const SCENES = [
  { name: 'hook', start: 0.0, dur: 3.4 },
  { name: 'how', start: 3.4, dur: 2.7 },
  { name: 'proof', start: 6.1, dur: 3.4 },
  { name: 'cta', start: 9.5, dur: 2.2 },
];
const FN = [scHook, scHow, scProof, scCta];

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  let k = 0;
  for (let i = 0; i < SCENES.length; i++) if (t >= SCENES[i].start) k = i;
  const lt = t - SCENES[k].start;

  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  let sx = 0, sy = 0;
  for (const b of [3.4, 6.1, 9.5]) {
    if (t >= b && t < b + 0.1) {
      const j = Math.floor((t - b) * 30);
      sx = [3, -3, 1, 0][j % 4]; sy = [-1, 1, -1, 0][j % 4];
    }
  }
  ctx.translate(sx * U, sy * U);

  FN[k](ctx, t, lt);
  hud(ctx);
  ctx.restore();

  ctx.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
}

export default { meta, draw };
