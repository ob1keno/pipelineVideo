// ASCII-дизайн: жидкость сеткой 8 px + терминальные рамки + маскот.
import {
  C, LW, LH, P, px, box, clamp,
  bgAscii, drawMascot,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 8.0 };
const DUR = 8.0;

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  // фон: жидкость мелкой сеткой
  bgAscii(ctx, t, { cell: 2, speed: 0.7, vignette: false });

  // затемнение под текст
  ctx.save();
  ctx.globalAlpha = 0.66;
  P(ctx, 0, 0, LW, LH, C.black);
  ctx.globalAlpha = 1;
  ctx.restore();

  // рамка из символов
  const fw = 14;
  px(ctx, '+' + '-'.repeat(58) + '+', fw, fw, 4, C.lav);
  P(ctx, fw, fw + 8, 1, LH - 2 * fw - 16, C.lav);
  P(ctx, LW - fw - 1, fw + 8, 1, LH - 2 * fw - 16, C.lav);
  px(ctx, '+' + '-'.repeat(58) + '+', fw, LH - fw - 10, 4, C.lav);

  // подложка под заголовок
  box(ctx, 40, 26, 190, 40, C.black, C.lav);

  // заголовок
  px(ctx, 'YOURBRAND', LW / 2, 34, 11, C.white, 'center');
  px(ctx, '/ ASCII-ДИЗАЙН /', LW / 2, 54, 5, C.yellow, 'center');

  // маскот
  drawMascot(ctx, 3, 84, LH - 86, 6, { eyes: 'open', mouth: 'smile', t, armR: [4, -3] });

  // терминальный блок
  box(ctx, 26, 372, 218, 44, C.black, C.green);
  px(ctx, '> КОДОМ', 34, 379, 8, C.green);
  px(ctx, '0 КАРТИНОК ОТ ИИ', 34, 396, 5, C.light);

  // скан-линии
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}

export default { meta, draw };
