// Воксельный «Уши»: появление героя на фоне, поворот, уход.
// Шаблон — копируй в reels/NNN-тема/scene.mjs и меняй тексты.
import {
  C, LW, LH, P, px, box, seg, lerp, clamp,
  bgSky, drawMascot,
} from '../../design-kits/mascot-alt/lib.mjs';
import { drawUshi, POSES3D } from '../../design-kits/mascot-alt/voxel-ushi.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 8.0 };
const DUR = 8.0;

// ── тайминг появления ──────────────────────────────────────────
const IN_START = 0.3;      // начало падения
const IN_END = 1.1;        // приземление
const OUT_START = 6.6;     // начало ухода
const OUT_END = 7.4;

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);

  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  bgSky(ctx, t);

  // земля
  P(ctx, 0, LH - 24, LW, 24, C.navy);
  P(ctx, 0, LH - 24, LW, 1, C.light);

  // ── появление: падает сверху с отскоком ──
  const kIn = seg(t, IN_START, IN_END);
  const landEase = 1 - Math.pow(1 - kIn, 3);
  const dropY = t < IN_END ? (1 - landEase) * -180 : 0;
  const bounce = t > IN_END && t < IN_END + 0.35
    ? Math.sin((t - IN_END) / 0.35 * Math.PI) * 8
    : 0;

  // ── уход: подпрыгивает и уходит вверх ──
  const kOut = seg(t, OUT_START, OUT_END);
  const outY = -Math.pow(kOut, 2) * 220;

  // ── поза ──
  let pose = { ...POSES3D.idle };
  if (t > IN_END && t < 3.2) pose = { ...POSES3D.wave };
  else if (t >= 3.2 && t < 5.0) pose = { ...POSES3D.think };
  else if (t >= 5.0) pose = { ...POSES3D.cheer };

  // приседание при посадке
  const squat = t > IN_END - 0.1 && t < IN_END + 0.2
    ? 0.6 * (1 - seg(t, IN_END - 0.1, IN_END + 0.2))
    : 0;

  // поворот: медленно вращается всё время
  const yaw = t * 0.55;

  drawUshi(ctx, LW / 2, LH - 26, {
    ...pose,
    yaw,
    vs: 7,
    squat,
    jump: dropY + bounce + outY,
    pitch: 0.36,
  }, 4);

  // ── текст ──
  const titleA = seg(t, 0.2, 0.6);
  if (titleA > 0) {
    ctx.save();
    ctx.globalAlpha = titleA;
    px(ctx, 'НАЗВАНИЕ', LW / 2, 30, 11, C.white, 'center');
    ctx.restore();
  }

  const subA = seg(t, 1.4, 1.8);
  if (subA > 0) {
    ctx.save();
    ctx.globalAlpha = subA;
    px(ctx, 'подзаголовок', LW / 2, 50, 5, C.yellow, 'center');
    ctx.restore();
  }

  // скан-линии
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}

export default { meta, draw };
