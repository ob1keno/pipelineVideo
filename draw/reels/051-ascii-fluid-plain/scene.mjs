// ASCII-жидкость: прямой порт движка из docs/engines/ascii-fluid.html.
// 60 fps — как в браузере. Иначе при 30 fps жидкость «шагает».
export const meta = { W: 1080, H: 1920, FPS: 60, DURATION: 8.0 };

const CELL = 16;                          // как в референсе
const COLS = Math.floor(1080 / CELL);     // 67
const ROWS = Math.floor(1920 / CELL);     // 120
const CHARS = [' ', '.', ':', '+', '*', '#', '%', '@'];

// Формула ровно как в оригинале, БЕЗ подгонки частот:
// x и y — индексы ячеек, как в браузере.
function getValue(x, y, t) {
  let v = Math.sin(x * 0.15 + t) * Math.cos(y * 0.15 - t * 0.7);
  v += Math.sin((x + y) * 0.1 + t * 1.3) * 0.5;
  v += Math.sin((x - y) * 0.2 - t * 0.9) * 0.3;
  return (v + 1.8) / 3.6;
}

export function draw(ctx, t) {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.font = `${CELL - 2}px monospace`;
  ctx.textBaseline = 'top';

  // в оригинале time += 0.02 за кадр при 60 fps → 1.2 в секунду.
  // у нас тоже 60 fps, значит шаг совпадает покадрово.
  const time = t * 1.2;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const val = getValue(x, y, time);
      if (val < 0.2) continue;

      const idx = Math.floor(val * (CHARS.length - 1));
      const ch = CHARS[idx];

      const b = Math.floor(val * 255);
      ctx.fillStyle = `rgb(${b * 0.3}, ${b * 0.6}, ${b})`;
      ctx.fillText(ch, x * CELL, y * CELL);
    }
  }

  ctx.restore();
}

export default { meta, draw };
