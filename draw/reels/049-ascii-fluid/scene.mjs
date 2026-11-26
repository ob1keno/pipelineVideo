// Жидкость крупной сеткой: 32 экранных px = 8 логических.
import {
  C, LW, LH, P, px, seg, clamp,
  bgAscii, drawMascot,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 8.0 };
const DUR = 8.0;

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  // 32 экранных px = 8 логических
  bgAscii(ctx, t, { cell: 8, speed: 0.55, vignette: true });

  // кот на фоне
  drawMascot(ctx, 3, 62, LH - 24, 6, {
    eyes: 'open', mouth: 'smile', t, armR: [4, -3],
  });

  px(ctx, 'ЖИДКОСТЬ 32 PX', 135, 34, 8, C.white, 'center');
  px(ctx, '34 × 60 ЯЧЕЕК · 3 СИНУСОИДЫ', 135, 56, 4, C.yellow, 'center');

  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}

export default { meta, draw };
