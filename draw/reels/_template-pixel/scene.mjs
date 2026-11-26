// ИИ на практике · NNN · «НАЗВАНИЕ»
// Шаблон пиксельной сцены. Скопировать и заменить: тексты, тайминги, содержимое сцен.
//
// Как пользоваться:
//   1. node tools/new-reel.mjs 035-tema "Название"
//   2. заполнить reels/035-tema/script.json (тексты озвучки)
//   3. node tools/tts.mjs --script reels/035-tema/script.json --out-dir work/035/voice
//   4. в этом файле поправить SCRIPTS и SCENES под фактические длины
//   5. node tools/render.mjs --scene reels/035-tema/scene.mjs ...
//
import {
  W, H, LW, LH, SC, C, FS, PS,
  bgAnim, bgLab, hud, windowBox, frame, rect, txt, wrap, robot, stamp, badge, bubble,
  icon, barHp, table, chartBars, chartRing, chartLine,
  seg, clamp, lerp, rnd, pop, popBox, popText,
  timeWithStops, punchAt, burst, stagger, idleBob,
} from '../../tools/pixel-lib.mjs';

// ---------- 1. ПАРАМЕТРЫ ----------
export const meta = { W, H, FPS: 30, DURATION: 22.0 };
const DUR = 22.0;

// Удары: время, где кадр замирает на 2 кадра (66 мс) и дёргается
const STOPS = [{ t: 2.45, frames: 2 }];

// Сетка сцен: start — начало, dur — длина. Сумма = DURATION
const SCENES = [
  { name: 'hook',    start: 0.0,  dur: 4.4 },   // провокация + петля «досмотри»
  { name: 'problem', start: 4.4,  dur: 5.0 },   // почему так
  { name: 'fix',     start: 9.4,  dur: 4.6 },   // что делать, 3 пункта каскадом
  { name: 'result',  start: 14.0, dur: 4.6 },   // результат: таблица/диаграмма
  { name: 'cta',     start: 18.6, dur: 3.4 },   // подписка + обещание
];

// ---------- 2. СЦЕНЫ ----------
// Каждая получает (ctx, lt, t): lt — время внутри сцены (с учётом замираний), t — глобальное.
// Правило: внутри сцены что-то меняется чаще, чем раз в 1.5 с.

// ХУК: показать проблему и обещать решение
function scHook(ctx, lt, t) {
  bgAnim(ctx, t, { drift: 1 });
  robot(ctx, 12, 44 + idleBob(lt), 3, 0);

  popBox(ctx, 35, 90, 200, 48, lt, 0.05);
  txt(ctx, 'ЗАГОЛОВОК', 42, 104, 6, C.white);

  const sp = seg(lt, 2.0, 2.3);
  if (sp > 0) {
    const sc = lerp(2.2, 1, Math.pow(sp, .4));
    ctx.save(); ctx.translate(150, 232); ctx.scale(sc, sc);
    stamp(ctx, 0, 0, 1, 'ГЛАВНОЕ', C.lime, -.1, 8);
    ctx.restore();
    if (sp > .9) burst(ctx, 150, 232, 8, lt, 2.3, { color: C.lime, speed: 46 });
  }

  txt(ctx, 'ДОСМОТРИ ДО КОНЦА', 35, 404, 4, C.white, 'left', 200);
}

// ПРОБЛЕМА: показать, почему так происходит
function scProblem(ctx, lt, t) {
  bgAnim(ctx, t, { drift: 1.1, hue: 1 });
  popText(ctx, 'ПОЧЕМУ ТАК', 135, 40, 6, C.yellow, lt, 0.02);

  const p = popBox(ctx, 35, 90, 200, 70, lt, 0.3);
  if (p.a > 0) {
    wrap(ctx, 'Объяснение в двух строках, крупно.', 42, 100, 6, C.white, 188, 14);
  }

  // бары как доказательство
  ['ПЕРВОЕ', 'ВТОРОЕ', 'ТРЕТЬЕ'].forEach((name, i) => {
    const y = 190 + i * 40;
    const k = seg(lt, 1.4 + i * 0.18, 1.7 + i * 0.18);
    txt(ctx, name, 35, y, 5, C.white);
    barHp(ctx, 35, y + 12, 200, 14, 0, C.lime);
    if (k > 0) {
      ctx.save();
      ctx.beginPath(); ctx.rect(37, y + 14, Math.round(196 * [.9, .45, .15][i] * (1 - Math.pow(1 - k, 3))), 10); ctx.clip();
      barHp(ctx, 35, y + 12, 200, 14, [.9, .45, .15][i], [C.lime, C.yellow, C.red][i]);
      ctx.restore();
    }
  });

  txt(ctx, 'ВЫВОД В ОДНУ СТРОКУ', 35, 404, 4, C.white, 'left', 200);
}

// ПРИЁМ: три действия каскадом
const RULES = ['ПЕРВОЕ ДЕЙСТВИЕ', 'ВТОРОЕ ДЕЙСТВИЕ', 'ТРЕТЬЕ ДЕЙСТВИЕ'];
function scFix(ctx, lt, t) {
  bgLab(ctx, t, { drift: 0.9 });
  popText(ctx, 'ЧТО ДЕЛАТЬ', 135, 40, 6, C.yellow, lt, 0.02);

  RULES.forEach((r, i) => {
    const t0 = 0.3 + i * 0.45;
    const p = popBox(ctx, 35, 84 + i * 50, 200, 42, lt, t0, C.lime);
    if (p.a > 0) {
      icon(ctx, 'check', 42, 94 + i * 50, 2, C.lime);
      wrap(ctx, r, 70, 94 + i * 50, 5, C.white, 156, 10);
    }
  });

  popBox(ctx, 35, 250, 200, 56, lt, 1.9);
  txt(ctx, 'ПОДСКАЗКА', 42, 258, 4, C.yellow);
  wrap(ctx, 'одна строка с примером', 42, 274, 5, C.white, 188, 11);

  txt(ctx, 'ИТОГ ПРИЁМА', 35, 404, 4, C.white, 'left', 200);
}

// РЕЗУЛЬТАТ: таблица или диаграмма
function scResult(ctx, lt, t) {
  bgAnim(ctx, t, { drift: 1.2, hue: 1 });
  popText(ctx, 'РЕЗУЛЬТАТ', 135, 38, 6, C.white, lt, 0.02);

  if (lt > 0.2) {
    table(ctx, 35, 62, ['', 'К1', 'К2', 'К3'], [
      ['ВАРИАНТ А', '8', '4', '6'],
      ['ВАРИАНТ Б', '3', '9', '8'],
    ], 50, 26);
  }

  if (lt > 1.4) {
    chartBars(ctx, 35, 190, 200, 86, [.72, .80, .60], [C.lime, C.yellow, C.white], lt, 1.4);
  }
  if (lt > 2.4) {
    chartLine(ctx, 35, 300, 200, 44, [.3, .55, .45, .7, .8], C.lime, lt, 2.4);
  }

  txt(ctx, 'ВИДНО, ГДЕ ПРОИГРЫШ', 35, 404, 4, C.white, 'left', 200);
}

// ПРИЗЫВ: подписка + обещание
function scCta(ctx, lt, t) {
  bgLab(ctx, t, { drift: 0.9 });
  popText(ctx, 'ПРОВЕРЬ САМ', 135, 40, 7, C.yellow, lt, 0.02);

  chartRing(ctx, 135, 140, 44, 22, [4, 3, 3], [C.lime, C.yellow, C.white], lt, 0.4);

  popText(ctx, 'ОДИН', 135, 205, 6, C.white, lt, 0.9);
  popText(ctx, 'ДВА', 135, 221, 6, C.lime, lt, 1.0);
  popText(ctx, 'ТРИ', 135, 237, 6, C.yellow, lt, 1.1);

  [['ПОДПИШИСЬ', C.red, 1.6], ['@YOUR_BRAND', C.yellow, 1.9]].forEach(([label, col, t0], i) => {
    const p = pop(lt, t0, { squash: .14 });
    if (p.a <= 0) return;
    const y = 290 + i * 40;
    ctx.save();
    ctx.globalAlpha = p.a; ctx.translate(135, y + 14); ctx.scale(p.sx, p.sy);
    frame(ctx, -100, -14, 200, 28, col);
    txt(ctx, label, 0, -6, 6, col, 'center');
    ctx.restore();
    if (p.a >= 1) burst(ctx, 135, y + 14, 5, lt, t0 + 0.2, { color: col, speed: 28 });
  });

  txt(ctx, 'БОЛЬШЕ РАЗБОРОВ', 35, 404, 4, C.white, 'left', 200);
}

// ---------- 3. СБОРКА ----------
const FN = [scHook, scProblem, scFix, scResult, scCta];
const BOUNDS = SCENES.slice(1).map(s => s.start);

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  let k = 0;
  for (let i = 0; i < SCENES.length; i++) if (t >= SCENES[i].start) k = i;
  const ts = timeWithStops(t, STOPS);
  const lt = Math.max(0, ts - SCENES[k].start);
  const pn = punchAt(t, STOPS.map(e => ({ ...e, amt: 2 })));

  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.translate(pn.x, pn.y);
  rect(ctx, -8, -8, LW + 16, LH + 16, C.black);
  FN[k](ctx, lt, t);
  ctx.restore();

  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  hud(ctx, 'РУБРИКА');
  ctx.restore();
}

export function drawCover(ctx) {
  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  rect(ctx, 0, 0, LW, LH, C.black);
  bgAnim(ctx, 1, {});
  txt(ctx, 'ЗАГОЛОВОК', 135, 70, 11, C.yellow, 'center');
  txt(ctx, 'В ДВЕ СТРОКИ', 135, 96, 9, C.white, 'center');
  windowBox(ctx, 35, 160, 200, 60, C.lime);
  txt(ctx, 'ГЛАВНАЯ МЫСЛЬ', 135, 180, 6, C.lime, 'center');
  txt(ctx, 'ИИ НА ПРАКТИКЕ', 135, 300, 5, C.white, 'center');
  ctx.restore();
}

export default { meta, draw, drawCover };
