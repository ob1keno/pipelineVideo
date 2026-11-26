// Маленький 3D-движок для сцен: камера с yaw/pitch/roll, перспективная проекция, painter-очередь,
// коробки с затенением по граням, плоские карточки в перспективе, пол-сетка, пыль.
//
// Вынут из reels/019-prompt/scene.mjs (ролик «Как писать промпт»), где эта схема себя показала:
// объекты стоят в глубине, камера летит между ними, и кадр живёт сам по себе — без «панели с текстом».
//
// Как пользоваться в сцене:
//   import * as S from '../../skill/ig-reel/lib/stage3d.mjs';
//   S.setCam([0,-150,-2000], [0,-60,0]);        // позиция и точка взгляда
//   S.reset();                                   // очередь на кадр
//   S.floor(ctx, accent, t); S.dust(ctx, t, accent, S.prevPoint, speed);
//   S.box({x,y,z, hw,hh,hd, col, name, n, glow});
//   S.card({x,y,z, w,h, yaw, draw});             // draw(ctx,w,h) рисует в плоскости карточки
//   S.flush(ctx);                                // сортировка по глубине и отрисовка
//
// Всё состояние (камера, очередь) — на модуль: сцена обязана вызвать setCam и reset каждый кадр.

export const W = 1080, H = 1920;
export const CY = H * 0.46;          // оптический центр: чуть выше середины, как в 019
export const TAU = Math.PI * 2;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const sm = x => x * x * (3 - 2 * x);
export const io = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const oc = x => 1 - Math.pow(1 - x, 3);
export const eob = x => {
  const y = x - 1;
  return 1 + 2.70158 * y * y * y + 1.70158 * y * y;
};
export const lerp = (a, b, k) => a + (b - a) * k;
export const hash = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

export const INK = [244, 247, 255];
export const WHITE = [255, 255, 255];

export function rr(c, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

// --- камера и проекция ---------------------------------------------------------

export const cam = { x: 0, y: 0, z: -2000, yaw: 0, pitch: 0, roll: 0, f: 1000 };
let prevCam = { ...cam };

export function setCam(p, look, opts = {}) {
  prevCam = { ...cam };
  const dx = look[0] - p[0], dy = look[1] - p[1], dz = look[2] - p[2];
  const h = Math.hypot(dx, dz);
  cam.x = p[0];
  cam.y = p[1];
  cam.z = p[2];
  cam.yaw = Math.atan2(dx, dz) + (opts.yaw || 0);
  cam.pitch = Math.atan2(dy, h) * (opts.pitchK == null ? 0.9 : opts.pitchK);
  cam.roll = opts.roll || 0;
  cam.f = opts.f == null ? 1000 : opts.f;
}

export function toCam(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  let c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
  const x1 = dx * c - dz * s, z1 = dx * s + dz * c;
  c = Math.cos(cam.pitch);
  s = Math.sin(cam.pitch);
  const y1 = dy * c - z1 * s, z2 = dy * s + z1 * c;
  c = Math.cos(cam.roll);
  s = Math.sin(cam.roll);
  return [x1 * c - y1 * s, x1 * s + y1 * c, z2];
}

const scr = q => [W / 2 + cam.f * q[0] / q[2], CY + cam.f * q[1] / q[2], cam.f / q[2], q[2]];

// null, если точка за камерой: рисовать такое нельзя, а не «как получится»
export function P(x, y, z) {
  const q = toCam(x, y, z);
  return q[2] < 40 ? null : scr(q);
}

export const fog = z => clamp(1.15 - (z - 3200) / 3600) * sm(seg(z, 50, 300));

// точка в прошлом кадре — для штрихов скорости у пыли
export function prevPoint(x, y, z) {
  const save = { ...cam };
  Object.assign(cam, prevCam);
  const p = P(x, y, z);
  Object.assign(cam, save);
  return p;
}

// --- очередь отрисовки ---------------------------------------------------------

let queue = [];
export function reset() {
  queue = [];
}
export function push(z, draw) {
  queue.push({ z, draw });
}
export function flush(ctx) {
  queue.sort((a, b) => b.z - a.z);
  for (const item of queue) item.draw(ctx);
  queue = [];
}

// --- примитивы -----------------------------------------------------------------

export function seg3(ctx, a, b, c, al) {
  let qa = toCam(a[0], a[1], a[2]);
  let qb = toCam(b[0], b[1], b[2]);
  const n = 40;
  if (qa[2] < n && qb[2] < n) return;
  if (qa[2] < n) {
    const k = (n - qa[2]) / (qb[2] - qa[2]);
    qa = qa.map((v, i) => v + (qb[i] - v) * k);
  } else if (qb[2] < n) {
    const k = (n - qb[2]) / (qa[2] - qb[2]);
    qb = qb.map((v, i) => v + (qa[i] - v) * k);
  }
  const pa = scr(qa), pb = scr(qb);
  const f = 1 - clamp((pa[3] + pb[3]) / 2 / 7000);
  if (f < 0.02) return;
  ctx.strokeStyle = rgb(c, al * f);
  ctx.beginPath();
  ctx.moveTo(pa[0], pa[1]);
  ctx.lineTo(pb[0], pb[1]);
  ctx.stroke();
}

// плоская карточка, поставленная в 3D: параллакс и перспектива без ручной математики
export function card(o) {
  const yaw = o.yaw || 0, pit = o.pit || 0;
  const w = o.w, h = o.h;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
  const ex = [cy, 0, -sy], ey = [sy * sp, cp, cy * sp];
  const at = (u, v) => P(o.x + u * ex[0] + v * ey[0], o.y + u * ex[1] + v * ey[1], o.z + u * ex[2] + v * ey[2]);
  const tl = at(-w / 2, -h / 2), tr = at(w / 2, -h / 2), bl = at(-w / 2, h / 2);
  if (!tl || !tr || !bl) return;
  const zc = (tl[3] + tr[3] + bl[3]) / 3;
  const a = (o.a == null ? 1 : o.a) * fog(zc);
  if (a < 0.01) return;
  push(zc, ctx => {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.transform((tr[0] - tl[0]) / w, (tr[1] - tl[1]) / w, (bl[0] - tl[0]) / h, (bl[1] - tl[1]) / h, tl[0], tl[1]);
    o.draw(ctx, w, h);
    ctx.restore();
  });
}

const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
];
const rotMat = (yw, pt, rl) => {
  const cy = Math.cos(yw), sy = Math.sin(yw), cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
  return mul([cy, 0, sy, 0, 1, 0, -sy, 0, cy], mul([1, 0, 0, 0, cp, -sp, 0, sp, cp], [cr, -sr, 0, sr, cr, 0, 0, 0, 1]));
};

const FACES = [
  { v: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], n: [0, 0, -1], k: 'front' },
  { v: [[1, -1, 1], [-1, -1, 1], [-1, 1, 1], [1, 1, 1]], n: [0, 0, 1], k: 'back' },
  { v: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]], n: [0, -1, 0], k: 'top' },
  { v: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], n: [0, 1, 0], k: 'bottom' },
  { v: [[-1, -1, 1], [-1, -1, -1], [-1, 1, -1], [-1, 1, 1]], n: [-1, 0, 0], k: 'left' },
  { v: [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], n: [1, 0, 0], k: 'right' },
];
const LIGHT = [-0.35, -0.8, -0.5];

// коробка: грани с затенением по нормали, надпись на передней грани, необязательное свечение
export function box(o) {
  const R = rotMat(o.yaw || 0, o.pit || 0, o.rol || 0);
  const s = o.sc || 1, hw = o.hw * s, hh = o.hh * s, hd = o.hd * s;
  const tr = v => {
    const x = v[0] * hw, y = v[1] * hh, z = v[2] * hd;
    return [o.x + R[0] * x + R[1] * y + R[2] * z, o.y + R[3] * x + R[4] * y + R[5] * z, o.z + R[6] * x + R[7] * y + R[8] * z];
  };
  const rot = n => [R[0] * n[0] + R[1] * n[1] + R[2] * n[2], R[3] * n[0] + R[4] * n[1] + R[5] * n[2], R[6] * n[0] + R[7] * n[1] + R[8] * n[2]];
  const cen = P(o.x, o.y, o.z);
  if (!cen) return;
  const faces = [];
  FACES.forEach(F => {
    const n = rot(F.n), pts = F.v.map(tr);
    const c = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2, (pts[0][2] + pts[2][2]) / 2];
    if (n[0] * (cam.x - c[0]) + n[1] * (cam.y - c[1]) + n[2] * (cam.z - c[2]) <= 0) return;
    const sp = pts.map(p => P(p[0], p[1], p[2]));
    if (sp.some(q => !q)) return;
    faces.push({ F, n, sp, d: toCam(c[0], c[1], c[2])[2] });
  });
  faces.sort((a, b) => b.d - a.d);
  const al = (o.a == null ? 1 : o.a) * fog(cen[3]);
  if (al < 0.01) return;

  push(cen[3], ctx => {
    ctx.save();
    ctx.globalAlpha = al;
    const dim = o.dim == null ? 1 : o.dim;
    faces.forEach(({ F, n, sp }) => {
      const sh = 0.35 + 0.65 * clamp(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const base = mix([8, 10, 24], o.col, clamp(sh * dim * 1.05));
      const g = ctx.createLinearGradient(sp[0][0], sp[0][1], sp[2][0], sp[2][1]);
      g.addColorStop(0, rgb(mix(base, WHITE, 0.16)));
      g.addColorStop(1, rgb(mix(base, [0, 0, 0], 0.22)));
      if (o.glow) {
        ctx.shadowColor = rgb(o.col, 1);
        ctx.shadowBlur = 30 * o.glow;
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      sp.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgb(mix(o.col, WHITE, 0.5), 0.5 + 0.4 * (o.glow || 0));
      ctx.stroke();
      const w = 2 * hw, h = F.k === 'top' ? 2 * hd : 2 * hh;
      // Текст на грани. По умолчанию — передняя (n + name). Если задан o.faceText, у каждой грани
      // своя надпись: так куб можно крутить и показывать разный текст на разных сторонах.
      const ft = (o.faceText && o.faceText[F.k]) || (F.k === 'front' && (o.n != null || o.name) ? { n: o.n, name: o.name, nSize: o.nSize, nameSize: o.nameSize } : null);
      if (ft) {
        const O = sp[0], U = sp[1], V = sp[3];
        ctx.save();
        ctx.transform((U[0] - O[0]) / w, (U[1] - O[1]) / w, (V[0] - O[0]) / h, (V[1] - O[1]) / h, O[0], O[1]);
        // у верхней грани локальные оси повёрнуты: без доворота текст читается боком
        if (ft.rot) {
          ctx.translate(w / 2, h / 2);
          ctx.rotate(ft.rot);
          ctx.translate(-w / 2, -h / 2);
        }
        const nSize = ft.nSize || o.nSize || 150;
        const nameSize = ft.nameSize || o.nameSize || 44;
        if (ft.n != null) {
          ctx.font = `800 ${nSize}px ${o.font || 'Arial'}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = rgb(mix(o.col, WHITE, 0.75), clamp(0.6 + 0.4 * dim));
          ctx.shadowColor = 'rgba(0,0,0,.65)';
          ctx.shadowBlur = 10;
          ctx.fillText(String(ft.n), w / 2, ft.name ? h * 0.34 : h * 0.5);
          ctx.shadowBlur = 0;
        }
        if (ft.name) {
          ctx.font = `700 ${nameSize}px ${o.font || 'Arial'}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = rgb(WHITE, clamp(0.6 + 0.4 * dim));
          const rows = String(ft.name).split('\n');
          const top = ft.n != null ? h * 0.68 : h / 2;
          rows.forEach((row, i) => ctx.fillText(row, w / 2, top + (i - (rows.length - 1) / 2) * nameSize * 1.2));
        }
        ctx.restore();
      }
    });
    ctx.restore();
  });
}

export function label3(x, y, z, txt, col, a, size = 26, font = 'Arial') {
  const p = P(x, y, z);
  if (!p) return;
  const al = a * fog(p[3]);
  if (al < 0.01) return;
  push(p[3] - 5, ctx => {
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(p[0], p[1]);
    ctx.scale(p[2], p[2]);
    ctx.font = `700 ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(txt).width + 34;
    ctx.fillStyle = rgb(col, 0.24);
    rr(ctx, -tw / 2, -size * 0.85, tw, size * 1.7, size * 0.85);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgb(col, 0.95);
    ctx.stroke();
    ctx.fillStyle = rgb(mix(col, WHITE, 0.55));
    ctx.fillText(txt, 0, 1);
    ctx.restore();
  });
}

// Призма с N гранями: каждая грань — кадр ролика. Поворот на 360/N выводит следующую грань вперёд.
// В отличие от куба здесь нет «дна»: все грани боковые, поэтому все читаются, и число кадров
// подгоняется под сценарий, а не наоборот.
//
//   prism({ x, y, z, r, h, yaw, faces: [{ draw(ctx,w,h,vis) }], a })
//
// draw получает локальные размеры грани (w,h) и «видимость» (1 в лоб, ~0 в профиль) — по ней
// сцена решает, насколько приглушать текст на соседних гранях.
export function prism(o) {
  const faces = o.faces || [];
  const N = faces.length;
  if (!N) return;
  const dA = Math.PI / N;
  const r = o.r == null ? 620 : o.r;
  const hgt = o.h == null ? 520 : o.h;
  const psi = o.yaw || 0;
  const tilt = o.pit || 0;
  const cyw = Math.cos(psi), syw = Math.sin(psi);
  const cpt = Math.cos(tilt), spt = Math.sin(tilt);
  const world = p => {
    // сначала наклон вокруг X, потом поворот вокруг Y — так же, как в box()
    const [x, y, z] = p;
    const y1 = y * cpt - z * spt, z1 = y * spt + z * cpt;
    return [x * cyw + z1 * syw, y1, -x * syw + z1 * cyw];
  };
  const wFace = 2 * r * Math.sin(dA);
  const items = [];

  for (let i = 0; i < N; i++) {
    const th = i * 2 * Math.PI / N;
    const a0 = th - dA, a1 = th + dA;
    const corners = [
      [r * Math.sin(a0), -hgt / 2, -r * Math.cos(a0)],
      [r * Math.sin(a1), -hgt / 2, -r * Math.cos(a1)],
      [r * Math.sin(a1), hgt / 2, -r * Math.cos(a1)],
      [r * Math.sin(a0), hgt / 2, -r * Math.cos(a0)],
    ].map(world);

    const center = world([r * Math.sin(th), 0, -r * Math.cos(th)]);
    const nx = Math.sin(th), nz = -Math.cos(th);
    const n1 = [nx * cyw + nz * syw, 0, -nx * syw + nz * cyw];
    const toCamV = [cam.x - center[0], cam.y - center[1], cam.z - center[2]];
    if (n1[0] * toCamV[0] + n1[1] * toCamV[1] + n1[2] * toCamV[2] <= 0) continue;

    const pts = corners.map(p => P(o.x + p[0], o.y + p[1], o.z + p[2]));
    if (pts.some(p => !p)) continue;

    const zc = (pts[0][3] + pts[2][3]) / 2;
    const facing = (n1[0] * toCamV[0] + n1[2] * toCamV[2]) / Math.max(1, Math.hypot(toCamV[0], toCamV[2]));
    const vis = clamp(facing * 1.15);
    items.push({ z: zc, pts, i, vis });
  }

  items.sort((a, b) => b.z - a.z);
  for (const it of items) {
    const al = (o.a == null ? 1 : o.a) * fog(it.z);
    if (al < 0.01) continue;
    const pts = it.pts;
    const accent = (faces[it.i].col || o.col);
    push(it.z, ctx => {
      ctx.save();
      ctx.globalAlpha = al;
      const g = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
      g.addColorStop(0, rgb(mix([8, 10, 24], accent, 0.55)));
      g.addColorStop(1, rgb(mix([8, 10, 24], accent, 0.22)));
      if (o.glow) {
        ctx.shadowColor = rgb(accent, 1);
        ctx.shadowBlur = 26 * o.glow * it.vis;
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgb(mix(accent, WHITE, 0.5), 0.35 + 0.6 * it.vis);
      ctx.stroke();

      const O = pts[0], U = pts[1], V = pts[3];
      ctx.save();
      ctx.transform((U[0] - O[0]) / wFace, (U[1] - O[1]) / wFace, (V[0] - O[0]) / hgt, (V[1] - O[1]) / hgt, O[0], O[1]);
      if (faces[it.i].draw) faces[it.i].draw(ctx, wFace, hgt, it.vis);
      ctx.restore();
      ctx.restore();
    });
  }
}

export function ring3(x, y, z, r, col, a, lw = 6) {  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const an = i * TAU / 48, p = P(x + Math.cos(an) * r, y + Math.sin(an) * r, z);
    if (!p) return;
    pts.push(p);
  }
  push(pts[0][3], ctx => {
    ctx.save();
    ctx.globalAlpha = a * fog(pts[0][3]);
    ctx.strokeStyle = rgb(col, 1);
    ctx.lineWidth = lw * pts[0][2];
    ctx.shadowColor = rgb(col, 1);
    ctx.shadowBlur = 16;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.restore();
  });
}

// --- среда ---------------------------------------------------------------------

export function backdrop(ctx, acc, base = '#05060f') {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, CY - 100, 40, W / 2, CY - 100, 1150);
  g.addColorStop(0, rgb(acc, 0.2));
  g.addColorStop(0.6, rgb(acc, 0.05));
  g.addColorStop(1, rgb(acc, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function floor(ctx, acc, t, y = 250) {
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let i = -14; i <= 14; i++) {
    const x = i * 260 + ((t * 40) % 260);
    seg3(ctx, [x, y, -3200], [x, y, 3600], acc, 0.18);
  }
  for (let j = 0; j < 24; j++) {
    const z = -2800 + j * 300 + ((t * 70) % 300);
    seg3(ctx, [-3800, y, z], [3800, y, z], acc, 0.18);
  }
  ctx.restore();
}

const DUST = Array.from({ length: 120 }, (_, i) => [
  (hash(i * 1.7) - 0.5) * 4200,
  (hash(i * 2.9) - 0.5) * 2400,
  hash(i * 4.1) * 6400 - 2600,
  1 + hash(i * 6.3) * 2.4,
]);

export function dustField(ctx, t, acc, speed = 0) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const d of DUST) {
    const z = d[2] + Math.sin(t * 0.3 + d[0]) * 40;
    const p = P(d[0], d[1], z);
    if (!p) continue;
    const al = (0.1 + 0.35 * hash(d[0])) * fog(p[3]) * (1 + 0.3 * Math.sin(t * 1.5 + d[1]));
    if (al < 0.02) continue;
    const q = prevPoint(d[0], d[1], z);
    if (q && speed > 0.05) {
      ctx.strokeStyle = rgb(mix(acc, WHITE, 0.5), al * Math.min(1, speed * 1.6));
      ctx.lineWidth = d[3] * p[2] * 1.2;
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    ctx.fillStyle = rgb(mix(acc, INK, 0.5), al);
    const s = d[3] * p[2] * 1.6;
    ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
  }
  ctx.restore();
}
