// Sprite stacking: объём у 2D-спрайта за счёт наложения слоёв со сдвигом.
// Как в 8/16-бит играх: объект = стопка копий спрайта, каждая сдвинута.
// Вращение = сдвиг меняется по cos/sin угла.
import {
  C, LW, LH, P, px, box, seg, clamp, lerp,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 10.0 };
const DUR = 10.0;
const U = 4;

// ── карта маскота «Бокс» (14×11 голова + тело) ─────────────────
const HEAD = [
  '......rr......',
  '......KK......',
  '.KKKKKKKKKKKK.',
  'KccccccccccccK',
  'KaffffffffffaK',
  'KaffffffffffaK',
  'KaffffffffffaK',
  'KaffffffffffaK',
  'KaffffffffffaK',
  'KbbbbbbbbbbbbK',
  '.KKKKKKKKKKKK.',
];
const BODY = [
  '.KKKKKKKK.',
  'KaaaaaaaaK',
  'KaffffffaK',
  'KaffeeffaK',
  'KaffffffaK',
  'KbbbbbbbbK',
  '.KKKKKKKK.',
];
const LEGS = ['KaK', 'KaK', 'KaK', 'KKK'];

const PAL = {
  K: '#000000', r: '#FF004D',
  a: '#C2C3C7', b: '#83769C', c: '#FFF1E8', f: '#000000', e: '#00E436',
};

// ── sprite stacking ────────────────────────────────────────────
// Один «слой» — это весь силуэт маскота, сдвинутый в (dx, dy).
// Слоёв N; каждый следующий сдвинут на 1 px вверх и на dx по X.
// Цвет грани зависит от глубины: ближние светлее, дальние темнее.

function dirColor(base, k) {
  // k = 0 (дальний) .. 1 (ближний)
  // 3 тона палитры: тень / основа / блик
  if (k > 0.75) return base.light;
  if (k > 0.4) return base.mid;
  return base.dark;
}

const TONES = {
  a: { light: '#FFF1E8', mid: '#C2C3C7', dark: '#83769C' },   // корпус
  b: { light: '#C2C3C7', mid: '#83769C', dark: '#5F574F' },   // тень корпуса
  c: { light: '#FFF1E8', mid: '#FFF1E8', dark: '#C2C3C7' },   // блик
  e: { light: '#00E436', mid: '#00E436', dark: '#00A85A' },   // глаза
  r: { light: '#FF77A8', mid: '#FF004D', dark: '#B00035' },   // антенна
};

function drawStacked(ctx, rows, ox, oy, s, angle, depth, opts = {}) {
  const { layerStep = 1, spreadX = 0.55, spreadY = 0.0 } = opts;
  const cos = Math.cos(angle), sin = Math.sin(angle);

  // дальние слои рисуются первыми
  for (let layer = depth - 1; layer >= 0; layer--) {
    const k = 1 - layer / (depth - 1 || 1);              // 1 = ближний
    const dx = Math.round(cos * layer * spreadX);
    const dy = Math.round(sin * layer * spreadY);
    const offY = -layer * layerStep;                     // стопка растёт вверх

    rows.forEach((row, j) => {
      [...row].forEach((ch, i) => {
        if (ch === '.' || !TONES[ch]) return;
        const col = dirColor(TONES[ch], k);
        // чёрная обводка — для контура K
        const c = ch === 'K' ? C.black : col;
        P(ctx, ox + (i + dx) * s, oy + (j + offY + dy) * s, s, s, c);
      });
    });
  }
}

// ── сборка фигуры ──────────────────────────────────────────────
function robotRows() {
  // тело снизу, голова сверху, ноги
  const rows = [];
  LEGS.forEach(() => rows.push('...'));   // заполним отдельно
  return rows;
}

// ── сцена ──────────────────────────────────────────────────────
function bg(ctx, t) {
  P(ctx, 0, 0, LW, LH, C.navy);
  for (let y = 0; y < LH; y += 2) {
    const k = y / LH;
    for (let x = 0; x < LW; x += 2) {
      if ((x / 2 + y / 2) % 4 < k * 2) P(ctx, x, y, 2, 2, C.plum);
    }
  }
  P(ctx, 0, LH - 18, LW, 18, C.grey);
  P(ctx, 0, LH - 18, LW, 2, C.light);
}

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  bg(ctx, t);

  const angle = t * 0.9;
  const S = 7;
  const DEPTH = 6;
  const cx = Math.round(LW / 2) - 7;          // центр по X (логич.)
  const groundY = LH - 40;

  // ── единая фигура: голова + тело + ноги в одной карте
  const FIGURE = [...HEAD, ...BODY.map(r => '  ' + r + '  '), ...LEGS.map(() => '         ...')];
  const figW = Math.max(...FIGURE.map(r => r.length));
  const figY = groundY - FIGURE.length * S;
  drawStacked(ctx, FIGURE, cx - Math.floor(figW / 2), figY, S, angle, DEPTH, { spreadX: 0.35 });

  ctx.restore();

  // HUD
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  px(ctx, 'SPRITE STACKING', 10, 12, 6, C.white);
  px(ctx, DEPTH + ' СЛОЁВ · ПОВОРОТ ' + Math.round((angle * 180 / Math.PI) % 360) + '°', 10, 32, 4, C.yellow);
  px(ctx, '2D-СПРАЙТ + СДВИГ = ОБЪЁМ', 10, 48, 4, C.lav);
  ctx.restore();
}

export default { meta, draw };
