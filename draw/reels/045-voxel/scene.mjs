// Воксельный (2.5D) маскот: робот из кубов, вращается, честное освещение в 3 тона.
// Прототип к вопросу «можно ли объёмного маскота в пиксельном стиле».
import {
  C, LW, LH, P, px, box, seg, clamp, lerp,
} from '../../design-kits/mascot-alt/lib.mjs';

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 8.0 };
const DUR = 8.0;
const U = 4;

// ── воксельный рендерер ─────────────────────────────────────────
// Куб: центр (x, y, z), размер (w, h, d), цвета трёх граней.
// Камера: изометрия с поворотом вокруг Y.

function project(x, y, z, angle, opts = {}) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const rx = x * cos - z * sin;
  const rz = x * sin + z * cos;
  const tilt = opts.tilt ?? 0.55;        // наклон камеры
  return {
    sx: rx,
    sy: y - rz * tilt,
    depth: rz,                            // для сортировки
  };
}

function drawCube(ctx, cube, angle, cam, opts = {}) {
  const { ox, oy, scale, tilt } = cam;
  const S = scale;
  const [cx, cy, cz] = cube.p;
  const [w, h, d] = cube.size;
  const cols = cube.col;

  // 8 углов куба
  const corners = [
    [-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, h / 2, -d / 2], [-w / 2, h / 2, -d / 2],
    [-w / 2, -h / 2, d / 2], [w / 2, -h / 2, d / 2], [w / 2, h / 2, d / 2], [-w / 2, h / 2, d / 2],
  ].map(([x, y, z]) => project(cx + x, cy + y, cz + z, angle, { tilt }));

  const toScreen = (p) => [ox + p.sx * S, oy + p.sy * S];

  // какие грани видны — по знаку нормали после поворота
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const faces = [
    { idx: [4, 5, 6, 7], n: [0, 0, 1], col: cols.light },   // фронт
    { idx: [1, 2, 6, 5], n: [1, 0, 0], col: cols.side },    // право
    { idx: [0, 3, 7, 4], n: [-1, 0, 0], col: cols.side },   // лево
    { idx: [0, 1, 5, 4], n: [0, -1, 0], col: cols.top },    // верх
  ];

  for (const f of faces) {
    const [nx, ny, nz] = f.n;
    const rx = nx * cos - nz * sin;
    const rz = nx * sin + nz * cos;
    // видна, если нормаль смотрит на камеру (rz < 0) или верх
    if (rz > 0.05 && ny === 0) continue;

    const pts = f.idx.map(i => toScreen(corners[i]));
    ctx.fillStyle = f.col;
    ctx.beginPath();
    ctx.moveTo(Math.round(pts[0][0]), Math.round(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(Math.round(pts[i][0]), Math.round(pts[i][1]));
    ctx.closePath();
    ctx.fill();

    // чёрная обводка 1 логический px
    ctx.strokeStyle = C.black;
    ctx.lineWidth = S * 0.8;
    ctx.stroke();
  }

  return corners.reduce((s, p) => s + p.depth, 0) / 8;
}

// ── модель робота из кубов ──────────────────────────────────────
// Основа — дизайн «Бокс», пересобранный в объёме.
const PAL = {
  head: { light: '#C2C3C7', side: '#83769C', top: '#FFF1E8' },
  body: { light: '#C2C3C7', side: '#83769C', top: '#FFF1E8' },
  screen: { light: '#000000', side: '#000000', top: '#000000' },
  eye: { light: '#00E436', side: '#00A85A', top: '#00E436' },
  ant: { light: '#FF004D', side: '#B00035', top: '#FF77A8' },
  leg: { light: '#83769C', side: '#5F574F', top: '#C2C3C7' },
};

function robotModel(t) {
  const walk = Math.sin(t * 4);
  const cubes = [];

  // голова
  cubes.push({ p: [0, -14, 0], size: [14, 10, 10], col: PAL.head, z: 0 });
  // экран лица (чуть впереди головы)
  cubes.push({ p: [0, -14, 5.4], size: [10, 6, 1], col: PAL.screen, z: 1 });
  // глаза
  cubes.push({ p: [-3, -15, 6.2], size: [2, 2, 1], col: PAL.eye, z: 2 });
  cubes.push({ p: [3, -15, 6.2], size: [2, 2, 1], col: PAL.eye, z: 2 });
  // рот
  cubes.push({ p: [0, -11.5, 6.2], size: [4, 1, 1], col: PAL.eye, z: 2 });
  // антенна
  cubes.push({ p: [0, -20.5, 0], size: [2, 3, 2], col: PAL.ant, z: 0 });
  // тело
  cubes.push({ p: [0, -3, 0], size: [10, 8, 8], col: PAL.body, z: 0 });
  // экран на груди
  cubes.push({ p: [0, -3, 4.4], size: [4, 3, 1], col: PAL.screen, z: 1 });
  cubes.push({ p: [0, -3, 5.1], size: [2, 1, 1], col: PAL.eye, z: 2 });

  // руки — качаются в противофазе с ногами
  cubes.push({ p: [-6.5, -1 + walk * 1.5, 0], size: [3, 9, 3], col: PAL.body, z: 0 });
  cubes.push({ p: [6.5, -1 - walk * 1.5, 0], size: [3, 9, 3], col: PAL.body, z: 0 });

  // ноги — шаг
  cubes.push({ p: [-2.5, 4 + Math.max(0, walk) * 1.2, 0], size: [3, 6, 3], col: PAL.leg, z: 0 });
  cubes.push({ p: [2.5, 4 + Math.max(0, -walk) * 1.2, 0], size: [3, 6, 3], col: PAL.leg, z: 0 });

  return cubes;
}

// ── сцена ───────────────────────────────────────────────────────
function bg(ctx, t) {
  P(ctx, 0, 0, LW, LH, C.navy);
  for (let y = 0; y < LH; y += 2) {
    const k = y / LH;
    for (let x = 0; x < LW; x += 2) {
      if ((x / 2 + y / 2) % 4 < k * 2) P(ctx, x, y, 2, 2, C.plum);
    }
  }
  // земля
  P(ctx, 0, LH - 18, LW, 18, C.grey);
  P(ctx, 0, LH - 18, LW, 2, C.light);
}

export function draw(ctx, t, env = {}) {
  t = clamp(t, 0, DUR);
  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  bg(ctx, t);

  // камера
  const angle = t * 0.9;
  const cam = { ox: LW * U / 2, oy: LH * U * 0.66, scale: 13, tilt: 0.55 };

  // тень: точки дизерингом, без полупрозрачности
  const sh = project(0, 16, 0, angle, { tilt: 0.55 });
  const cx0 = sh.sx * cam.scale + cam.ox;
  const cy0 = sh.sy * cam.scale + cam.oy + 1.2 * cam.scale;
  const rx = 15 * cam.scale, ry = 4.5 * cam.scale;
  const BAY = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  for (let dy = -ry; dy <= ry; dy += 4) {
    for (let dx = -rx; dx <= rx; dx += 4) {
      const k = 1 - Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2);
      if (k <= 0) continue;
      const th = BAY[((cy0 + dy) / 4 % 4 + 4) % 4 | 0][((cx0 + dx) / 4 % 4 + 4) % 4 | 0] / 16;
      if (th < k * 1.1) {
        ctx.fillStyle = C.black;
        ctx.fillRect(Math.round(cx0 + dx), Math.round(cy0 + dy), 4, 4);
      }
    }
  }

  // сортировка кубов по глубине
  const cubes = robotModel(t)
    .map(c => ({ ...c, d: project(c.p[0], c.p[1], c.p[2], angle, { tilt: cam.tilt }).depth }))
    .sort((a, b) => a.d - b.d);

  for (const c of cubes) drawCube(ctx, c, angle, cam);

  ctx.restore();

  // HUD
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  px(ctx, 'ВОКСЕЛЬНЫЙ МАСКОТ', 10, 12, 6, C.white);
  px(ctx, 'ПОВОРОТ ' + Math.round((angle * 180 / Math.PI) % 360) + '°', 10, 30, 4, C.yellow);
  ctx.restore();
}

export default { meta, draw };
