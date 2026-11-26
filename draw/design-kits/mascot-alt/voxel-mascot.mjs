// Воксельный маскот в пиксельном стиле: объём, вращение на 360°, приседание/прыжок, руки-позы.
// Автономная библиотека: только ctx.fillRect, без offscreen-буферов и внешних зависимостей.
// Принцип: робот собирается из кубиков (воксели) -> лучи (ортографическая камера, DDA) ->
//   освещение в 3 тона (блик/база/тень) -> чёрная обводка 1 пиксель -> вывод прямоугольниками.
// Единицы вывода: 1 пиксель буфера = 1 «логический пиксель» (в сцене 270x480 он равен 4 экранным).
//
// API:
//   drawVoxelMascot(ctx, X, groundY, params, unit = 4)
//     X, groundY — центр и «земля» робота в логических пикселях.
//     params: { variant:'boks'|'kot', yaw, pitch, squat(0..1), stretch(0|1), jump(px), vs(px на воксель),
//               armL:[dx,dy,dz], armR:[dx,dy,dz], eyes, mouth, crown, wag, headDy }
//   POSES — готовые руки; makeGrid/renderGrid — низкий уровень.
// Демо-сцена: draw(ctx, t) на 4 секунды (разворот, приседание, прыжок с вращением, приземление, поза).

export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 4, title: 'Воксельный маскот (демо)' };

const GX = 17, GY = 28, GZ = 11;      // размеры сетки вокселей
const CY = 17;                        // вертикаль центра вращения (в вокселях)

// ---------- материалы: [блик, база, тень]; emis — «светится», тон не меняется ----------
function materials(variant) {
  const body = variant === 'kot' ? ['#C2C3C7', '#83769C', '#5F574F'] : ['#FFF1E8', '#C2C3C7', '#83769C'];
  const dark = variant === 'kot' ? ['#83769C', '#5F574F', '#1D2B53'] : ['#C2C3C7', '#83769C', '#5F574F'];
  return {
    1: { c: body },                                         // корпус и голова
    2: { c: dark },                                         // шея, ноги, хвост
    3: { c: ['#1D2B53', '#000000', '#000000'] },            // экран лица
    4: { c: [variant === 'kot' ? '#FFF1E8' : '#00E436'], emis: true },   // глаза, рот
    5: { c: ['#FF77A8', '#FF004D', '#7E2553'] },            // антенна
    6: { c: ['#FFF1E8', '#C2C3C7', '#83769C'] },            // кисти
    7: { c: dark },                                         // руки
    8: { c: ['#FFF1E8', '#FFF1E8', '#C2C3C7'] },            // живот кота
    9: { c: ['#FFC6DC', '#FF77A8', '#B0456F'] },            // ухо внутри
    10: { c: ['#1D2B53', '#0A1230', '#000000'] },           // экран на груди
    11: { c: ['#FFEC27', '#FFA300', '#AB5236'] },           // корона
    12: { c: ['#FFF1E8'], emis: true },                     // искры
  };
}

// ---------- позы рук: смещение кисти от плеча в вокселях (x вправо, y вниз, z назад) ----------
export const POSES = {
  idle: { armL: [-1, 4, 0], armR: [1, 4, 0] },
  flex: { armL: [-3, -3, -1], armR: [3, -3, -1] },
  wave: { armL: [-1, 4, 0], armR: [4, -5, -1] },
  point: { armL: [-1, 4, 0], armR: [0, -1, -5] },
  cheer: { armL: [-2, -6, 0], armR: [2, -6, 0] },
  shrug: { armL: [-5, 0, 0], armR: [5, 0, 0] },
  sword: { armL: [-3, 1, 0], armR: [3, -4, -3] },
};

// ---------- сборка робота из кубиков ----------
export function makeGrid(o = {}) {
  const variant = o.variant || 'boks';
  const g = new Uint8Array(GX * GY * GZ);
  const set = (x, y, z, m) => { if (x >= 0 && x < GX && y >= 0 && y < GY && z >= 0 && z < GZ) g[(y * GZ + z) * GX + x] = m; };
  const box = (x0, y0, z0, x1, y1, z1, m) => { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, z, m); };
  const squat = o.squat || 0, stretch = o.stretch || 0;
  const legH = Math.max(1, 4 - Math.round(2 * squat) + stretch);
  const footY = GY - 1, legTop = footY - legH;
  const torsoBottom = legTop, torsoTop = torsoBottom - 5;
  const headBottom = torsoTop - 1 + (o.headDy || 0), headTop = headBottom - 7;
  // ноги и ступни (ступни шире при приседании)
  const spread = Math.round(squat * 1.4);
  box(6 - spread, legTop, 4, 7 - spread, footY - 1, 6, 2); box(9 + spread, legTop, 4, 10 + spread, footY - 1, 6, 2);
  box(5 - spread, footY, 3, 7 - spread, footY, 7, 7); box(9 + spread, footY, 3, 11 + spread, footY, 7, 7);
  // туловище
  box(5, torsoTop, 3, 11, torsoBottom - 1, 7, 1);
  if (variant === 'kot') box(6, torsoTop + 1, 3, 10, torsoTop + 3, 3, 8);
  else { box(6, torsoTop + 1, 3, 10, torsoTop + 3, 3, 10); set(8, torsoTop + 2, 3, 4); }
  // шея и голова
  box(7, torsoTop - 1, 4, 9, torsoTop - 1, 6, 2);
  box(4, headTop, 2, 12, headBottom - 1, 8, 1);
  box(5, headTop + 1, 2, 11, headTop + 5, 2, 3);                  // экран лица
  // глаза
  const ey = headTop + 1, eyes = o.eyes || 'open';
  const eyeBox = (x) => box(x, ey, 2, x + 1, ey + 1, 2, 4);
  const blink = (x) => box(x, ey + 1, 2, x + 1, ey + 1, 2, 4);
  if (eyes === 'open' || eyes === 'q') { eyeBox(6); eyeBox(9); }
  else if (eyes === 'blink') { blink(6); blink(9); }
  else if (eyes === 'wink') { eyeBox(6); blink(9); }
  else if (eyes === 'happy') { set(5, ey + 1, 2, 4); set(6, ey, 2, 4); set(7, ey + 1, 2, 4); set(9, ey + 1, 2, 4); set(10, ey, 2, 4); set(11, ey + 1, 2, 4); }
  else if (eyes === 'x') { set(6, ey, 2, 4); set(7, ey + 1, 2, 4); set(10, ey, 2, 4); set(9, ey + 1, 2, 4); }
  // рот
  const my = headTop + 5, mouth = o.mouth || 'flat';
  if (mouth === 'flat') box(7, my, 2, 9, my, 2, 4);
  if (mouth === 'smile') { box(7, my, 2, 9, my, 2, 4); set(6, my - 1, 2, 4); set(10, my - 1, 2, 4); }
  if (mouth === 'open') box(7, my - 1, 2, 9, my, 2, 4);
  // особенности вида
  if (variant === 'kot') {
    box(5, headTop - 2, 3, 6, headTop - 1, 5, 1); box(10, headTop - 2, 3, 11, headTop - 1, 5, 1);
    box(5, headTop - 2, 3, 6, headTop - 1, 3, 9); box(10, headTop - 2, 3, 11, headTop - 1, 3, 9);
    const w = Math.round(Math.sin((o.wag || 0) * 8));
    stamp(set, line3(13, torsoBottom - 2, 5, 15, torsoBottom - 5 + w, 5), 2, 1);
  } else {
    box(8, headTop - 2, 5, 8, headTop - 1, 5, 2); box(7, headTop - 4, 4, 9, headTop - 3, 6, 5);
  }
  if (o.crown) {
    box(5, headTop - 1, 3, 11, headTop - 1, 7, 11); for (const x of [5, 8, 11]) set(x, headTop - 2, 5, 11);
    set(8, headTop - 3, 5, 11);
  }
  // руки: линия от плеча к кисти + кисть
  const sh = [[4, torsoTop + 1, 5, o.armL || POSES.idle.armL], [12, torsoTop + 1, 5, o.armR || POSES.idle.armR]];
  for (const [sx, sy, sz, off] of sh) {
    const ex = sx + off[0], ey2 = sy + off[1], ez = sz + off[2];
    stamp(set, line3(sx, sy, sz, ex, ey2, ez), 7, 1);
    box(ex, ey2, ez - 1, ex + 1, ey2 + 1, ez, 6);
  }
  return g;
}
function line3(x0, y0, z0, x1, y1, z1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) * 2 || 1, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), Math.round(z0 + (z1 - z0) * t)]); }
  return pts;
}
function stamp(set, pts, m) { for (const [x, y, z] of pts) set(x, y, z, m); }

// ---------- рендер: лучи через сетку (DDA), 3 тона, обводка ----------
const LV = (() => { const v = [-0.45, -0.75, -0.5], l = Math.hypot(...v); return v.map(a => a / l); })();
export function renderGrid(g, variant, o = {}) {
  const yaw = o.yaw || 0, pitch = o.pitch ?? 0.38, vs = o.vs || 5;
  const gx = o.gx ?? GX, gy = o.gy ?? GY, gz = o.gz ?? GZ;
  const w = Math.ceil(Math.hypot(gx, gy, gz) * vs), h = w;
  const cT = Math.cos(yaw), sT = Math.sin(yaw), cP = Math.cos(pitch), sP = Math.sin(pitch);
  const R = [[cT, 0, sT], [sP * sT, cP, -sP * cT], [-cP * sT, sP, cP * cT]];
  const dm = [R[2][0], R[2][1], R[2][2]], dims = [gx, gy, gz], C = [gx / 2, o.cy ?? CY, gz / 2];
  const MAT = o.mat || materials(variant);
  const col = new Array(w * h).fill(null), dep = new Float32Array(w * h).fill(1e9);
  for (let py = 0; py < h; py++) for (let pxl = 0; pxl < w; pxl++) {
    const vx = (pxl + .5 - w / 2) / vs, vy = (py + .5 - h / 2) / vs, vz = -60;
    const om = [R[0][0] * vx + R[1][0] * vy + R[2][0] * vz + C[0], R[0][1] * vx + R[1][1] * vy + R[2][1] * vz + C[1], R[0][2] * vx + R[1][2] * vy + R[2][2] * vz + C[2]];
    let tmin = -1e9, tmax = 1e9, ax = -1, sg = 0, miss = false;
    for (let a = 0; a < 3; a++) {
      const d = dm[a], o2 = om[a];
      if (Math.abs(d) < 1e-9) { if (o2 < 0 || o2 >= dims[a]) { miss = true; break; } continue; }
      let t0 = (0 - o2) / d, t1 = (dims[a] - o2) / d; if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
      if (t0 > tmin) { tmin = t0; ax = a; sg = -Math.sign(d); }
      if (t1 < tmax) tmax = t1;
    }
    if (miss || tmin > tmax || ax < 0) continue;
    const t = tmin + 1e-6, p = [om[0] + dm[0] * t, om[1] + dm[1] * t, om[2] + dm[2] * t];
    const idx = [0, 1, 2].map(a => Math.min(dims[a] - 1, Math.max(0, Math.floor(p[a]))));
    const stp = dm.map(d => (d > 0 ? 1 : -1)), tD = dm.map(d => 1 / Math.max(1e-9, Math.abs(d)));
    const tM = [0, 1, 2].map(a => t + ((stp[a] > 0 ? idx[a] + 1 - p[a] : p[a] - idx[a]) * tD[a]));
    let tc = tmin;
    for (let it = 0; it < gx + gy + gz + 4; it++) {
      const m = g[(idx[1] * gz + idx[2]) * gx + idx[0]];
      if (m) {
        const nx = sg * R[0][ax], ny = sg * R[1][ax], nz = sg * R[2][ax], lam = nx * LV[0] + ny * LV[1] + nz * LV[2];
        const M = MAT[m], tone = lam > 0.42 ? 0 : lam > -0.08 ? 1 : 2;
        col[py * w + pxl] = M.emis ? M.c[0] : M.c[Math.min(tone, M.c.length - 1)];
        dep[py * w + pxl] = tc; break;
      }
      let a = 0; if (tM[1] < tM[a]) a = 1; if (tM[2] < tM[a]) a = 2;
      idx[a] += stp[a]; if (idx[a] < 0 || idx[a] >= dims[a]) break;
      tc = tM[a]; tM[a] += tD[a]; ax = a; sg = -stp[a];
    }
  }
  // обводка: пустой пиксель рядом с заполненным -> чёрный; внутри — на дальней стороне разрыва глубины
  const out = col.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (col[i]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (!col[j]) out[j] = '#000000';
        else if (dep[j] < dep[i] - 1.1) out[i] = '#000000';
      }
    }
  }
  return { w, h, px: out, vs, pitch };
}

function blit(ctx, buf, x0, y0, U) {
  for (let y = 0; y < buf.h; y++) {
    let x = 0;
    while (x < buf.w) {
      const c = buf.px[y * buf.w + x]; if (!c) { x++; continue; }
      let e = x + 1; while (e < buf.w && buf.px[y * buf.w + e] === c) e++;
      ctx.fillStyle = c; ctx.fillRect(Math.round((x0 + x) * U), Math.round((y0 + y) * U), Math.round((e - x) * U), Math.round(U)); x = e;
    }
  }
}

export function drawVoxelMascot(ctx, X, groundY, p = {}, unit = 4) {
  const variant = p.variant || 'boks', vs = p.vs || 5;
  const g = makeGrid({ variant, squat: p.squat, stretch: p.stretch, armL: p.armL, armR: p.armR, eyes: p.eyes, mouth: p.mouth, crown: p.crown, wag: p.wag, headDy: p.headDy });
  const buf = renderGrid(g, variant, { yaw: p.yaw || 0, pitch: p.pitch, vs });
  // тень на земле (две ступени, как в играх)
  const jump = p.jump || 0, sw = Math.max(18, 56 - jump * .5);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(Math.round((X - sw / 2) * unit), Math.round((groundY - 2) * unit), Math.round(sw * unit), Math.round(4 * unit));
  ctx.fillRect(Math.round((X - sw / 2 + 4) * unit), Math.round((groundY - 4) * unit), Math.round((sw - 8) * unit), Math.round(8 * unit));
  const gy = groundY - Math.cos(buf.pitch) * (GY - CY) * vs - buf.h / 2 - jump;
  blit(ctx, buf, Math.round(X - buf.w / 2), Math.round(gy), unit);
}

// ============================================================
//   ДЕМО-СЦЕНА (4 секунды): разворот, приседание, прыжок с вращением, приземление, поза
// ============================================================
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
export function draw(ctx, t, env = {}) {
  const U = 4, LW = 270, LH = 480, q = Math.floor(clamp(t, 0, 4) * 12) / 12, variant = env.variant || 'boks';
  ctx.save(); ctx.clearRect(0, 0, 1080, 1920);
  ctx.fillStyle = '#1D2B53'; ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = '#7E2553';
  for (let y = 250; y < 448; y += 2) { const tt = (y - 250) / 198; for (let x = 0; x < LW; x += 2) if (BAYER[(y / 2) % 4][(x / 2) % 4] / 16 < tt) ctx.fillRect(x * U, y * U, 2 * U, 2 * U); }
  ctx.fillStyle = '#5F574F'; ctx.fillRect(0, 448 * U, 1080, 32 * U); ctx.fillStyle = '#C2C3C7'; ctx.fillRect(0, 448 * U, 1080, 2 * U);
  const P = { variant, yaw: 0, squat: 0, stretch: 0, jump: 0, eyes: 'open', mouth: 'flat', crown: false, wag: q, ...POSES.idle, vs: 5 };
  if (q < 1.2) { P.yaw = (q / 1.2) * Math.PI * 2; P.eyes = 'happy'; P.mouth = 'smile'; }
  else if (q < 1.5) { P.squat = seg(q, 1.2, 1.45); P.eyes = 'blink'; }
  else if (q < 2.4) {
    const u = seg(q, 1.5, 2.4); P.jump = Math.round(Math.sin(u * Math.PI) * 70); P.yaw = u * Math.PI * 2; P.stretch = u < .5 ? 1 : 0;
    P.eyes = 'happy'; P.mouth = 'open'; Object.assign(P, POSES.cheer);
  } else if (q < 2.6) { P.squat = 0.8 - seg(q, 2.4, 2.6) * 0.8; P.eyes = 'blink'; }
  else { Object.assign(P, POSES.flex); P.crown = true; P.eyes = 'wink'; P.mouth = 'smile'; P.yaw = Math.sin((q - 2.6) * 3) * .45; if (Math.floor(q * 4) % 2) Object.assign(P, POSES.wave, { crown: true }); }
  drawVoxelMascot(ctx, 135, 446, P, U);
  ctx.fillStyle = 'rgba(0,0,0,.14)'; for (let y = 3; y < 1920; y += 4) ctx.fillRect(0, y, 1080, 1);
  ctx.restore();
}
export default draw;
