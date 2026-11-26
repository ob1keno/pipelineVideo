// Демо новых возможностей кита: анимация робота, персонажи, курсор,
// дизеринг-переходы фонов, диаграммы со знаком.
import {
  W, H, LW, LH, SC, C, FS, PS,
  bgCity, bgLab, bgNeural, bgTerminal, bgFade, bgFadeFrom, ditherWipe,
  rect, txt, frame, windowBox, hud,
  robotPose, robotWalk, robotReact, robotIdle,
  personPose, personWalk, cursorMouse, speechTick,
  chartBars, chartLine, chartDelta, chartRing,
  seg, clamp, lerp, rnd, burst, idleBob,
} from '../../tools/pixel-lib.mjs';

export const meta = { W, H, FPS: 30, DURATION: 12.0 };
const DUR = 12.0;

const BOUNDS = [2.4, 4.8, 7.2, 9.6];

// 1. робот идёт, потом машет
function scRobot(ctx, lt, t) {
  bgCity(ctx, t, { view: 'night' });
  // дорожка
  const walkT = Math.min(lt, 1.6);
  const x = 20 + Math.round((walkT / 1.6) * 150);
  robotWalk(ctx, x, 300, 3, t, 1, 8);
  if (lt > 1.6) robotReact(ctx, 170, 300, 3, t, 'happy', 10);

  txt(ctx, 'РОБОТ: ХОДЬБА И РЕАКЦИИ', 35, 40, 5, C.yellow, 'left', 200);
  txt(ctx, '4 КАДРА · ШАГ В 1 ПИКСЕЛЬ', 35, 404, 4, C.white, 'left', 200);
}

// 2. смена фона дизерингом + реакции
function scFade(ctx, lt, t) {
  const k = clamp(lt / 1.2);
  bgFade(ctx, k,
    (c) => bgLab(c, t, { drift: .8 }),
    (c) => bgNeural(c, t, { drift: .8 }),
    4
  );

  const kinds = ['shock', 'happy', 'sad'];
  const idx = Math.min(2, Math.floor(lt / 0.8));
  robotReact(ctx, 40, 150, 4, t, kinds[idx], 10);

  txt(ctx, 'ПЕРЕХОД ФОНОВ ДИЗЕРИНГОМ', 35, 40, 4, C.yellow, 'left', 200);
  txt(ctx, 'БЛОКИ 4×4 В ПОРЯДКЕ БАЙЕРА', 35, 404, 4, C.white, 'left', 200);
}

// 3. люди и курсор
function scPeople(ctx, lt, t) {
  bgLab(ctx, t, { drift: .9 });
  const poses = ['stand', 'point', 'think', 'surprise'];
  poses.forEach((pose, i) => {
    personPose(ctx, 26 + i * 56, 120, 3, pose, { hair: i % 2 ? C.plum : C.yellow, body: i % 2 ? C.white : C.plum });
  });

  // курсор ползёт и «кликает»
  const cx = 20 + Math.round(Math.sin(lt * 1.2) * 40 + 90);
  const cy = 250 + Math.round(Math.cos(lt * 1.1) * 20);
  const press = (t * 2) % 1 > 0.85;
  cursorMouse(ctx, cx, cy, 2, press);
  if (press) {
    for (let i = 0; i < 2; i++) {
      ctx.save(); ctx.globalAlpha = .5;
      rect(ctx, cx - 6 - i * 4, cy - 6 - i * 4, 26 + i * 8, 1, C.white);
      rect(ctx, cx - 6 - i * 4, cy + 20 + i * 4, 26 + i * 8, 1, C.white);
      ctx.restore();
    }
  }

  txt(ctx, 'ЛЮДИ: ЧЕТЫРЕ ПОЗЫ + КУРСОР', 35, 40, 4, C.yellow, 'left', 200);
  txt(ctx, 'КУРСОР ЩЁЛКАЕТ ПО ЦИКЛУ', 35, 404, 4, C.white, 'left', 200);
}

// 4. диаграммы со знаком
function scSigned(ctx, lt, t) {
  bgTerminal(ctx, t, {});
  txt(ctx, 'ДИАГРАММЫ СО ЗНАКОМ', 35, 40, 4, C.yellow, 'left', 200);

  // столбцы от нуля вверх и вниз
  chartBars(ctx, 30, 70, 210, 110, [.8, -.55, .3, -.85], [C.lime, C.red, C.lime, C.red], lt, 0.1, { signed: true });

  // расхождение
  chartBars(ctx, 30, 200, 210, 80, [.6, -.4, .25, -.7, .5], [C.lime, C.red], lt, 0.9, { signed: true, gap: 3 });

  chartLine(ctx, 30, 300, 210, 70, [.4, -.3, .6, -.2, .8, -.5], C.lime, lt, 1.6, { signed: true });

  txt(ctx, 'ОСЬ НУЛЯ ПОСЕРЕДИНЕ', 35, 404, 4, C.white, 'left', 200);
}

// 5. финал: переход от точки
function scFinal(ctx, lt, t) {
  const k = clamp(lt / 1.0);
  bgFadeFrom(ctx, k, 135, 240,
    (c) => bgNeural(c, t, { drift: .8 }),
    (c) => bgCity(c, t, { view: 'night' }),
    6
  );
  // робот и человек рядом
  robotReact(ctx, 40, 200, 4, t, 'happy', 10);
  personPose(ctx, 150, 200, 4, 'point', { hair: C.yellow, body: C.white });

  txt(ctx, 'ПЕРЕХОД ОТ ТОЧКИ', 35, 40, 5, C.yellow, 'left', 200);
  txt(ctx, 'ДИЗЕРИНГ-РАСШИРЕНИЕ', 35, 404, 4, C.white, 'left', 200);
}

const FN = [scRobot, scFade, scPeople, scSigned, scFinal];

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  let k = 0;
  for (let i = 0; i < BOUNDS.length; i++) if (t >= BOUNDS[i]) k = i + 1;
  const lt = t - (k === 0 ? 0 : BOUNDS[k - 1]);

  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.imageSmoothingEnabled = false;
  rect(ctx, 0, 0, LW, LH, C.black);
  FN[k](ctx, lt, t);
  ctx.restore();

  // переходы между сценами дизеринг-шторкой
  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  for (const b of BOUNDS) {
    const p = (t - (b - .22)) / .44;
    if (p > 0 && p < .5) ditherWipe(ctx, p * 2, C.black, 4);
    else if (p >= .5 && p < 1) {
      // обратная волна: открываем новый кадр
      ditherWipe(ctx, (1 - p) * 2, C.black, 4);
    }
  }
  hud(ctx, 'ДЕМО');
  ctx.restore();
}

export default { meta, draw };
