// Воксельные маскоты «Уши», «Кот» и «Шар» на DDA-движке из voxel-mascot.mjs.
// Палитра строго PICO-8, тень дизерингом, лицо на 4 сторонах.
import { renderGrid } from './voxel-mascot.mjs';

const GX = 19, GY = 28, GZ = 13;
const CY = 17;

// материалы: [блик, база, тень], emis — не темнеет
const MAT = {
  1: { c: ['#FFF1E8', '#C2C3C7', '#83769C'] },              // белая голова / светлое
  2: { c: ['#FFEC27', '#C2C3C7', '#AB5236'] },              // жёлтое тело
  3: { c: ['#1D2B53', '#000000', '#000000'] },              // лицо
  4: { c: ['#1D2B53', '#1D2B53', '#000000'] },              // глаза navy
  5: { c: ['#FF004D', '#B00035', '#7E2553'] },              // антенна / струя
  6: { c: ['#FFF1E8', '#C2C3C7', '#83769C'] },              // кисти
  7: { c: ['#C2C3C7', '#83769C', '#5F574F'] },              // руки
  8: { c: ['#1D2B53', '#1D2B53', '#5F574F'] },              // ноги
  9: { c: ['#FFEC27', '#C2C3C7', '#AB5236'] },              // уши-динамики / жёлтое
  10: { c: ['#00E436', '#00A85A', '#007A42'] },             // молния
  11: { c: ['#FFF1E8'], emis: true },                        // блик в глазу
  12: { c: ['#29ADFF', '#1B6AA8', '#0A3A66'] },             // синий корпус (шар)
  13: { c: ['#BDEBFF', '#29ADFF', '#1B6AA8'] },             // светлый голубой
  14: { c: ['#FF77A8', '#FF004D', '#B00035'] },             // розовые уши шара
  15: { c: ['#83769C', '#5F574F', '#2A2430'] },             // лаванда (кот)
  16: { c: ['#FFEC27'], emis: true },                        // жёлтая струя
};

const grid = () => {
  const g = new Uint8Array(GX * GY * GZ);
  const set = (x, y, z, m) => {
    if (x >= 0 && x < GX && y >= 0 && y < GY && z >= 0 && z < GZ) g[(y * GZ + z) * GX + x] = m;
  };
  const box = (x0, y0, z0, x1, y1, z1, m) => {
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, z, m);
  };
  const sphere = (cx, cy, cz, r, m) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++)
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r) set(x, y, z, m);
  };
  const line = (x0, y0, z0, x1, y1, z1, m) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) * 2 || 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), Math.round(z0 + (z1 - z0) * t), m);
    }
  };
  return { g, set, box, sphere, line };
};

// ── УШИ ─────────────────────────────────────────────────────────
export function makeUshi(o = {}) {
  const { set, box } = grid(); const q = grid();
  const g = q.g; const B = q.box; const S = q.set;
  const squat = o.squat || 0, stretch = o.stretch || 0;
  const legH = Math.max(1, 4 - Math.round(2 * squat) + stretch);
  const footY = GY - 1, legTop = footY - legH;
  const torsoBottom = legTop, torsoTop = torsoBottom - 5;
  const headBottom = torsoTop - 1 + (o.headDy || 0), headTop = headBottom - 8;

  const spread = Math.round(squat * 1.2);
  B(6 - spread, legTop, 6, 7 - spread, footY - 1, 8, 8);
  B(11 + spread, legTop, 6, 12 + spread, footY - 1, 8, 8);
  B(5 - spread, footY, 5, 7 - spread, footY, 9, 8);
  B(11 + spread, footY, 5, 13 + spread, footY, 9, 8);

  B(6, torsoTop, 5, 12, torsoBottom - 1, 9, 2);
  B(8, torsoTop + 1, 5, 9, torsoTop + 2, 5, 10);
  B(9, torsoTop + 2, 5, 10, torsoTop + 3, 5, 10);
  B(8, torsoTop - 1, 6, 10, torsoTop - 1, 8, 1);

  for (let y = headTop; y < headBottom; y++)
    for (let z = 4; z <= 10; z++)
      for (let x = 4; x <= 14; x++) {
        if ((x === 4 || x === 14) && (z === 4 || z === 10)) continue;
        if ((x === 4 || x === 14 || z === 4 || z === 10) && (y === headTop || y === headBottom - 1)) continue;
        S(x, y, z, 1);
      }

  B(2, headTop + 3, 5, 3, headTop + 6, 9, 9);
  B(15, headTop + 3, 5, 16, headTop + 6, 9, 9);
  B(9, headTop - 2, 7, 9, headTop - 1, 7, 5);

  const ey = headTop + 2;
  const face = (z) => {
    B(6, ey, z, 7, ey + 1, z, 4); B(11, ey, z, 12, ey + 1, z, 4);
    B(6, ey, z, 6, ey, z, 11); B(11, ey, z, 11, ey, z, 11);
    B(8, ey + 3, z, 10, ey + 3, z, 4);
  };
  face(4); face(10);
  B(4, ey, 6, 4, ey + 1, 6, 4); B(4, ey, 8, 4, ey + 1, 8, 4);
  B(14, ey, 6, 14, ey + 1, 6, 4); B(14, ey, 8, 14, ey + 1, 8, 4);

  const arms = [[5, torsoTop + 1, 7, o.armL || [-1, 4, 0]], [13, torsoTop + 1, 7, o.armR || [1, 4, 0]]];
  for (const [sx, sy, sz, off] of arms) {
    const ex = sx + off[0], ey2 = sy + off[1], ez = sz + off[2];
    line3(S, sx, sy, sz, ex, ey2, ez, 7);
    B(ex, ey2, ez, ex + 1, ey2 + 1, ez, 6);
  }
  return g;
}

function line3(set, x0, y0, z0, x1, y1, z1, m) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) * 2 || 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), Math.round(z0 + (z1 - z0) * t), m);
  }
}

// ── КОТ ─────────────────────────────────────────────────────────
// Основа — та же фигура, что у «Ушей»: другие уши, лаванда, хвост.
export function makeKot(o = {}) {
  const q = grid(); const B = q.box; const S = q.set;
  const squat = o.squat || 0, stretch = o.stretch || 0;
  const legH = Math.max(1, 4 - Math.round(2 * squat) + stretch);
  const footY = GY - 1, legTop = footY - legH;
  const torsoBottom = legTop, torsoTop = torsoBottom - 5;
  const headBottom = torsoTop - 1 + (o.headDy || 0), headTop = headBottom - 8;

  // ноги и ступни
  const spread = Math.round(squat * 1.2);
  B(6 - spread, legTop, 6, 7 - spread, footY - 1, 8, 8);
  B(11 + spread, legTop, 6, 12 + spread, footY - 1, 8, 8);
  B(5 - spread, footY, 5, 7 - spread, footY, 9, 8);
  B(11 + spread, footY, 5, 13 + spread, footY, 9, 8);

  // тело лавандовое + светлый живот
  B(6, torsoTop, 5, 12, torsoBottom - 1, 9, 15);
  B(8, torsoTop + 2, 5, 10, torsoBottom - 2, 5, 1);

  // шея
  B(8, torsoTop - 1, 6, 10, torsoTop - 1, 8, 15);

  // голова: тот же скруглённый куб
  for (let y = headTop; y < headBottom; y++)
    for (let z = 4; z <= 10; z++)
      for (let x = 4; x <= 14; x++) {
        if ((x === 4 || x === 14) && (z === 4 || z === 10)) continue;
        if ((x === 4 || x === 14 || z === 4 || z === 10) && (y === headTop || y === headBottom - 1)) continue;
        S(x, y, z, 15);
      }

  // кошачьи уши СБОКУ головы: ступенчатые треугольники, торчком вверх
  // левое: основание шире, кверху сужается, стоит снаружи головы
  B(1, headTop + 2, 5, 3, headTop + 3, 9, 15);      // основание
  B(1, headTop + 0, 5, 3, headTop + 2, 9, 15);      // середина
  B(1, headTop - 1, 5, 2, headTop + 0, 9, 15);      // сужение
  B(2, headTop - 2, 5, 2, headTop - 1, 9, 15);      // кончик
  // розовая внутренняя часть
  B(2, headTop + 1, 6, 3, headTop + 2, 8, 14);
  // правое — зеркально
  B(15, headTop + 2, 5, 17, headTop + 3, 9, 15);
  B(15, headTop + 0, 5, 17, headTop + 2, 9, 15);
  B(16, headTop - 1, 5, 17, headTop + 0, 9, 15);
  B(16, headTop - 2, 5, 16, headTop - 1, 9, 15);
  B(15, headTop + 1, 6, 16, headTop + 2, 8, 14);

  // хвост-антенна
  line3(S, 14, torsoTop + 2, 9, 15, torsoTop - 2, 11, 15);

  // лицо
  const ey = headTop + 2;
  const face = (z) => {
    B(6, ey, z, 8, ey + 1, z, 4);
    B(10, ey, z, 12, ey + 1, z, 4);
    B(6, ey, z, 6, ey, z, 11);
    B(10, ey, z, 10, ey, z, 11);
    B(8, ey + 3, z, 10, ey + 3, z, 4);
  };
  face(4); face(10);
  S(4, ey, 6, 4); S(4, ey, 8, 4);
  S(14, ey, 6, 4); S(14, ey, 8, 4);

  // руки
  const arms = [[5, torsoTop + 1, 7, o.armL || [-1, 4, 0]], [13, torsoTop + 1, 7, o.armR || [1, 4, 0]]];
  for (const [sx, sy, sz, off] of arms) {
    const ex = sx + off[0], ey2 = sy + off[1], ez = sz + off[2];
    line3(S, sx, sy, sz, ex, ey2, ez, 7);
    B(ex, ey2, ez, ex + 1, ey2 + 1, ez, 6);
  }
  return q.g;
}

// ── ШАР ─────────────────────────────────────────────────────────
export function makeShar(o = {}) {
  const q = grid(); const B = q.box; const S = q.set;
  const hover = 6 + Math.round((o.hover || 0));      // поднят над землёй
  const bodyY = GY - 2 - hover;

  // корпус-сфера
  q.sphere(9, bodyY, 7, 5.4, 12);
  // светлый блик сверху
  q.sphere(8, bodyY - 2, 6, 3.2, 13);
  // голова — сфера над корпусом
  const headY = bodyY - 7;
  q.sphere(9, headY, 7, 4.6, 12);
  q.sphere(8, headY - 1, 6, 2.6, 13);
  // розовые уши-антенны
  B(9, headY - 6, 7, 9, headY - 5, 7, 14);
  B(6, headY - 5, 7, 6, headY - 4, 7, 14);
  B(12, headY - 5, 7, 12, headY - 4, 7, 14);

  // лицо на 4 сторонах
  const ey = headY - 1;
  const face = (z) => {
    B(7, ey, z, 8, ey, z, 4);
    B(10, ey, z, 11, ey, z, 4);
    B(7, ey, z, 7, ey, z, 11);
    B(8, ey + 2, z, 10, ey + 2, z, 4);
  };
  face(3); face(11);
  S(5, ey, 6, 4); S(5, ey, 8, 4); S(13, ey, 6, 4); S(13, ey, 8, 4);

  // руки: от края сферы наружу, чтобы были видны
  const aL = o.armL || [-4, 1, 0], aR = o.armR || [4, 1, 0];
  const arm = (sx, off) => {
    const ex = sx + off[0], ey2 = bodyY - 1 + off[1], ez = 7 + off[2];
    line3(S, sx, bodyY - 1, 7, ex, ey2, ez, 7);
    B(ex, ey2, ez, ex + 1, ey2 + 1, ez, 6);
  };
  arm(3, aL);
  arm(15, aR);

  // реактивная струя: длина зависит от jet (0..1), три тона
  const jet = o.jet ?? 0.5;
  const fl = 4 + Math.round(jet * 14);
  for (let i = 0; i < fl; i++) {
    const k = i / fl;
    const w = k < 0.25 ? 2 : k < 0.6 ? 1 : 0;
    const y = bodyY + 6 + i;
    // ядро жёлтое, хвост красный, кончик мерцает
    const col = k < 0.3 ? 16 : k < 0.7 ? 5 : 16;
    B(9 - w, y, 7, 9 + w, y, 7, col);
  }

  return q.g;
}

const MAKERS = { ushi: makeUshi, kot: makeKot, shar: makeShar };

// ── рендер ──────────────────────────────────────────────────────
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

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

export function drawVoxel(ctx, variant, X, groundY, p = {}, unit = 4) {
  const vs = p.vs || 7;
  const g = MAKERS[variant]({ squat: p.squat, stretch: p.stretch, armL: p.armL, armR: p.armR, headDy: p.headDy, hover: p.hover, jet: p.jet });
  const buf = renderGrid(g, variant, {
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
      if (th < k * 1.2) { ctx.fillStyle = '#000000'; ctx.fillRect(cx0 + dx, cy0 + dy, unit, unit); }
    }
  }

  const gy = groundY - Math.cos(buf.pitch) * (GY - CY) * vs - buf.h / 2 - jump;
  blit(ctx, buf, Math.round(X - buf.w / 2), Math.round(gy), unit);
  return buf;
}

// ── сцена: три маскота ──────────────────────────────────────────
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 12, title: 'Воксельные маскоты' };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function draw(ctx, t, env = {}) {
  const U = 4, LW = 270, LH = 480;
  const q = Math.floor(clamp(t, 0, 12) * 12) / 12;
  const phase = Math.floor(clamp(t, 0, 11.99) / 4);   // 3 фазы по 4 с

  ctx.save();
  ctx.clearRect(0, 0, 1080, 1920);
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#1D2B53';
  ctx.fillRect(0, 0, 1080, 1920);
  for (let y = 250; y < 448; y += 2) {
    const tt = (y - 250) / 198;
    for (let x = 0; x < LW; x += 2) {
      if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) {
        ctx.fillStyle = '#7E2553'; ctx.fillRect(x * U, y * U, 2 * U, 2 * U);
      }
    }
  }
  ctx.fillStyle = '#5F574F'; ctx.fillRect(0, 448 * U, 1080, 32 * U);
  ctx.fillStyle = '#C2C3C7'; ctx.fillRect(0, 448 * U, 1080, 2 * U);

  const local = q - phase * 4;
  const VAR = ['ushi', 'kot', 'shar'][phase];
  const NAME = ['УШИ', 'КОТ', 'ШАР'][phase];

  const P = { yaw: local * 0.9, vs: 8, squat: 0, jump: 0, armL: [-1, 4, 0], armR: [1, 4, 0] };
  if (VAR === 'shar') {
    P.hover = Math.round(Math.sin(local * 3) * 1.5);
    // струя пульсирует: то короче, то длиннее
    P.jet = 0.5 + 0.5 * Math.sin(local * 7);
    P.armL = [-4, 1 + Math.round(Math.sin(local * 4)), 0];
    P.armR = [4, 1 - Math.round(Math.sin(local * 4)), 0];
  } else if (local > 2.0) {
    P.armL = [-3, -4, -1]; P.armR = [3, -4, -1];
    P.jump = Math.round(Math.max(0, Math.sin((local - 2) * Math.PI)) * 20);
  }

  drawVoxel(ctx, VAR, 135, 446, P, U);

  ctx.font = '28px "Press Start 2P", monospace';
  ctx.fillStyle = '#FFF1E8';
  ctx.textBaseline = 'top';
  ctx.fillText(NAME, 30, 28);
  ctx.font = '18px "Press Start 2P", monospace';
  ctx.fillStyle = '#FFEC27';
  ctx.fillText('ВОКСЕЛЬ · ПОВОРОТ ' + Math.round(P.yaw * 180 / Math.PI) + '°', 30, 72);

  ctx.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}

export default { meta, draw };
