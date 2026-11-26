// Воксельный маскот «УШИ» — наш основной маскот на DDA-движке из voxel-mascot.mjs.
// Отличия от исходного:
//   • палитра строго PICO-8
//   • лицо на 4 сторонах — не пропадает при повороте
//   • тень дизерингом, без rgba
//   • круглая голова со срезанными углами + уши-динамики
import { renderGrid } from './voxel-mascot.mjs';

const GX = 19, GY = 28, GZ = 13;
const CY = 17;

// материалы: [блик, база, тень], emis — не темнеет
const MAT = {
  1: { c: ['#FFF1E8', '#C2C3C7', '#83769C'] },              // белая голова
  2: { c: ['#FFEC27', '#C2C3C7', '#AB5236'] },              // жёлтое тело
  3: { c: ['#1D2B53', '#000000', '#000000'] },              // лицо-вырез
  4: { c: ['#1D2B53', '#1D2B53', '#000000'] },            // глаза navy
  11: { c: ['#FFF1E8'], emis: true },                       // блик в глазу
  5: { c: ['#FF004D', '#B00035', '#7E2553'] },              // антенна
  6: { c: ['#FFF1E8', '#C2C3C7', '#83769C'] },              // кисти
  7: { c: ['#C2C3C7', '#83769C', '#5F574F'] },              // руки
  8: { c: ['#1D2B53', '#1D2B53', '#5F574F'] },              // ноги
  9: { c: ['#FFEC27', '#C2C3C7', '#AB5236'] },              // уши-динамики
  10: { c: ['#00E436', '#00A85A', '#007A42'] },             // молния
};

export const POSES3D = {
  idle: { armL: [-1, 4, 0], armR: [1, 4, 0] },
  flex: { armL: [-3, -3, -1], armR: [3, -3, -1] },
  wave: { armL: [-1, 4, 0], armR: [4, -5, -1] },
  point: { armL: [-1, 4, 0], armR: [3, -1, -4] },
  cheer: { armL: [-3, -6, 0], armR: [3, -6, 0] },
  shrug: { armL: [-5, 0, 0], armR: [5, 0, 0] },
  think: { armL: [-1, 4, 0], armR: [-2, -5, -1] },
};

// ── сборка модели ───────────────────────────────────────────────
export function makeUshi(o = {}) {
  const g = new Uint8Array(GX * GY * GZ);
  const set = (x, y, z, m) => {
    if (x >= 0 && x < GX && y >= 0 && y < GY && z >= 0 && z < GZ) g[(y * GZ + z) * GX + x] = m;
  };
  const box = (x0, y0, z0, x1, y1, z1, m) => {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, z, m);
  };

  const squat = o.squat || 0, stretch = o.stretch || 0;
  const legH = Math.max(1, 4 - Math.round(2 * squat) + stretch);
  const footY = GY - 1, legTop = footY - legH;
  const torsoBottom = legTop, torsoTop = torsoBottom - 5;
  const headBottom = torsoTop - 1 + (o.headDy || 0), headTop = headBottom - 8;

  // ноги
  const spread = Math.round(squat * 1.2);
  box(6 - spread, legTop, 6, 7 - spread, footY - 1, 8, 8);
  box(11 + spread, legTop, 6, 12 + spread, footY - 1, 8, 8);
  box(5 - spread, footY, 5, 7 - spread, footY, 9, 8);
  box(11 + spread, footY, 5, 13 + spread, footY, 9, 8);

  // тело
  box(6, torsoTop, 5, 12, torsoBottom - 1, 9, 2);
  box(8, torsoTop + 1, 5, 9, torsoTop + 2, 5, 10);
  box(9, torsoTop + 2, 5, 10, torsoTop + 3, 5, 10);

  // шея
  box(8, torsoTop - 1, 6, 10, torsoTop - 1, 8, 1);

  // голова: скруглённый куб
  for (let y = headTop; y < headBottom; y++) {
    for (let z = 4; z <= 10; z++) {
      for (let x = 4; x <= 14; x++) {
        const edgeX = x === 4 || x === 14;
        const edgeZ = z === 4 || z === 10;
        const edgeY = y === headTop || y === headBottom - 1;
        if (edgeX && edgeZ) continue;
        if ((edgeX || edgeZ) && edgeY) continue;
        set(x, y, z, 1);
      }
    }
  }

  // уши-динамики
  box(2, headTop + 3, 5, 3, headTop + 6, 9, 9);
  box(15, headTop + 3, 5, 16, headTop + 6, 9, 9);

  // антенна
  box(9, headTop - 2, 7, 9, headTop - 1, 7, 5);

  // лицо на 4 сторонах
  const ey = headTop + 2;
  const face = (z) => {
    box(6, ey, z, 7, ey + 1, z, 4);
    box(11, ey, z, 12, ey + 1, z, 4);
    box(6, ey, z, 6, ey, z, 11);      // блик левого глаза
    box(11, ey, z, 11, ey, z, 11);    // блик правого
    box(8, ey + 3, z, 10, ey + 3, z, 4);
  };
  face(4); face(10);
  box(4, ey, 6, 4, ey + 1, 6, 4); box(4, ey, 8, 4, ey + 1, 8, 4);
  box(14, ey, 6, 14, ey + 1, 6, 4); box(14, ey, 8, 14, ey + 1, 8, 4);

  // руки
  const arms = [[5, torsoTop + 1, 7, o.armL || POSES3D.idle.armL], [13, torsoTop + 1, 7, o.armR || POSES3D.idle.armR]];
  for (const [sx, sy, sz, off] of arms) {
    const ex = sx + off[0], ey2 = sy + off[1], ez = sz + off[2];
    const n = Math.max(Math.abs(ex - sx), Math.abs(ey2 - sy), Math.abs(ez - sz)) * 2 || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      set(Math.round(sx + (ex - sx) * t), Math.round(sy + (ey2 - sy) * t), Math.round(sz + (ez - sz) * t), 7);
    }
    box(ex, ey2, ez, ex + 1, ey2 + 1, ez, 6);
  }

  return g;
}

// ── рендер на экран ─────────────────────────────────────────────
function blit(ctx, buf, x0, y0, U) {
  for (let y = 0; y < buf.h; y++) {
    let x = 0;
    while (x < buf.w) {
      const c = buf.px[y * buf.w + x];
      if (!c) { x++; continue; }
      let e = x + 1;
      while (e < buf.w && buf.px[y * buf.w + e] === c) e++;
      ctx.fillStyle = c;
      ctx.fillRect(Math.round((x0 + x) * U), Math.round((y0 + y) * U), Math.round((e - x) * U), Math.round(U));
      x = e;
    }
  }
}

export function drawUshi(ctx, X, groundY, p = {}, unit = 4) {
  const vs = p.vs || 7;
  const g = makeUshi({ squat: p.squat, stretch: p.stretch, armL: p.armL, armR: p.armR, headDy: p.headDy });
  const buf = renderGrid(g, 'ushi', {
    yaw: p.yaw || 0, pitch: p.pitch ?? 0.38, vs,
    gx: GX, gy: GY, gz: GZ, cy: CY, mat: MAT,
  });

  // тень дизерингом
  const jump = p.jump || 0;
  const sw = Math.max(16, 46 - jump * 0.5);
  const cx0 = Math.round((X - sw / 2) * unit);
  const cy0 = Math.round((groundY - 3) * unit);
  for (let dy = 0; dy < 5 * unit; dy += unit) {
    for (let dx = 0; dx < sw * unit; dx += unit) {
      const nx = (dx / unit) / sw - 0.5, ny = (dy / unit) / 5;
      const k = 1 - Math.sqrt(nx * nx * 4 + ny * ny);
      if (k <= 0) continue;
      const th = BAYER[((cy0 + dy) / unit % 4 + 4) % 4 | 0][((cx0 + dx) / unit % 4 + 4) % 4 | 0] / 16;
      if (th < k * 1.2) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx0 + dx, cy0 + dy, unit, unit);
      }
    }
  }

  const gy = groundY - Math.cos(buf.pitch) * (GY - CY) * vs - buf.h / 2 - jump;
  blit(ctx, buf, Math.round(X - buf.w / 2), Math.round(gy), unit);
  return buf;
}

// ── сцена: турнтейбл восьми поз ─────────────────────────────────
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 8, title: 'Воксельные «Уши»' };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function draw(ctx, t, env = {}) {
  const U = 4, LW = 270, LH = 480;
  const q = Math.floor(clamp(t, 0, 8) * 12) / 12;

  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  // фон: небо дизерингом + земля
  ctx.fillStyle = '#1D2B53';
  ctx.fillRect(0, 0, 1080, 1920);
  for (let y = 250; y < 448; y += 2) {
    const tt = (y - 250) / 198;
    for (let x = 0; x < LW; x += 2) {
      if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) {
        ctx.fillStyle = '#7E2553';
        ctx.fillRect(x * U, y * U, 2 * U, 2 * U);
      }
    }
  }
  ctx.fillStyle = '#5F574F'; ctx.fillRect(0, 448 * U, 1080, 32 * U);
  ctx.fillStyle = '#C2C3C7'; ctx.fillRect(0, 448 * U, 1080, 2 * U);

  // поза по времени
  const P = { yaw: 0, pitch: 0.38, vs: 8, squat: 0, jump: 0, ...POSES3D.idle };
  if (q < 2.0) {
    P.yaw = (q / 2.0) * Math.PI * 2;                 // полный оборот
  } else if (q < 3.0) {
    P.yaw = 0.35; Object.assign(P, POSES3D.flex);    // руки в бока
  } else if (q < 4.0) {
    P.yaw = -0.35; Object.assign(P, POSES3D.wave);   // машет
  } else if (q < 5.0) {
    P.yaw = 0.2; Object.assign(P, POSES3D.point);    // показывает
  } else if (q < 6.0) {
    // прыжок
    const u = (q - 5.0);
    P.jump = Math.round(Math.sin(u * Math.PI / 1.0) * 40);
    P.squat = u < 0.15 ? 0.8 : u > 0.85 ? 0.5 : 0;
    Object.assign(P, POSES3D.cheer);
  } else if (q < 7.0) {
    P.yaw = 0.15; Object.assign(P, POSES3D.think);   // задумался
  } else {
    P.yaw = Math.sin((q - 7) * 4) * 0.3;
    Object.assign(P, Math.floor(q * 4) % 2 ? POSES3D.wave : POSES3D.flex);
  }

  drawUshi(ctx, 135, 446, P, U);

  // HUD
  ctx.font = '28px "Press Start 2P", monospace';
  ctx.fillStyle = '#FFF1E8';
  ctx.textBaseline = 'top';
  ctx.fillText('ВОКСЕЛЬНЫЕ УШИ', 30, 28);
  ctx.font = '18px "Press Start 2P", monospace';
  ctx.fillStyle = '#FFEC27';
  ctx.fillText('DDA · 8 ПОЗ · ПОВОРОТ ' + Math.round(P.yaw * 180 / Math.PI) + '°', 30, 72);

  // скан-линии
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}

export default { meta, draw };
