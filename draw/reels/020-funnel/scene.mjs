// ИИ на практике · ролик 020 · «Воронка в настоящем масштабе»
// Движок и стиль взяты из scene.mjs ролика 015: собственный 3D на Canvas 2D (перспектива),
// точки-частицы, кинетический текст, портал-переходы, виньетка.
// Сцены: 0–5 ХУК (5 тыс) · 5–11 20 МЛН · 11–17 6 МЛРД · 17–20 CTA.
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 20 };

const W = 1080, H = 1920, CX = W / 2, CY = H / 2, TAU = Math.PI * 2, DUR = 20;
const FONT = "'Tektur','Montserrat','Arial Black',Arial,sans-serif";
const WHITE = '246,244,238', GOLD = '255,209,102', CYAN = '127,227,255', SOFT = '170,200,235', RED = '255,92,92';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eOut = k => 1 - Math.pow(1 - clamp(k), 3);
const eIn = k => { k = clamp(k); return k * k * k; };
const eIO = k => { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const eExp = k => { k = clamp(k); return k >= 1 ? 1 : 1 - Math.pow(2, -10 * k); };
const rgba = (c, a) => `rgba(${c},${clamp(a).toFixed(3)})`;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ====== 3D ======
function P(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const y1 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp;
  if (z2 < 40) return null;
  const k = cam.f / z2;
  let sx = x1 * k, sy2 = y1 * k;
  if (cam.roll) { const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll); const rx = sx * cr - sy2 * sr; sy2 = sx * sr + sy2 * cr; sx = rx; }
  return { x: CX + sx, y: CY + sy2, k, z: z2 };
}
const orbit = (a, R, h, f = 1200, pitch) => ({ x: R * Math.sin(a), y: -h, z: -R * Math.cos(a), yaw: -a, pitch: pitch !== undefined ? pitch : Math.atan2(h, R), roll: 0, f });

function glowDot(ctx, p, r, col, a) {
  if (!p) return; const R = Math.max(1, r * p.k);
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
}
function dot(ctx, p, r, col, a) { if (!p) return; ctx.fillStyle = rgba(col, a); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.7, r * p.k), 0, TAU); ctx.fill(); }
function line3(ctx, cam, a, b, col, al, w) {
  const p = P(cam, a[0], a[1], a[2]), q = P(cam, b[0], b[1], b[2]); if (!p || !q) return;
  ctx.strokeStyle = rgba(col, al); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
}

// ====== кинетический текст ======
function fillFor(ctx, c, y, size) {
  if (c === 'gold') { const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2); g.addColorStop(0, '#FFE9A0'); g.addColorStop(0.5, '#FFB830'); g.addColorStop(1, '#FF7A2C'); return g; }
  return rgba(c, 1);
}
function kLine(ctx, parts, x, y, size, t, tin, tout, o = {}) {
  if (typeof parts === 'string') parts = [{ s: parts, c: WHITE }];
  const inK = eExp(seg(t, tin, tin + 0.5)), outK = eIO(seg(t, tout, tout + 0.35)), open = inK * (1 - outK);
  if (open <= 0.001) return;
  ctx.save(); ctx.globalCompositeOperation = 'source-over';
  const wt = o.weight || 900;
  ctx.font = `${wt} ${size}px ${FONT}`;
  let ws = parts.map(p => ctx.measureText(p.s).width), w = ws.reduce((a, b) => a + b, 0);
  const k = Math.min(1, (o.maxW || 940) / Math.max(1, w)); size *= k; ws = ws.map(v => v * k); w *= k;
  ctx.font = `${wt} ${size}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const dir = o.dir || 1, drift = (o.drift === undefined ? 12 : o.drift) * Math.max(0, t - tin) * dir;
  ctx.translate(drift, 0);
  const hh = size * 0.8 * open; ctx.beginPath(); ctx.rect(x - w / 2 - 60, y - hh, w + 120, hh * 2); ctx.clip();
  const slide = (1 - inK) * dir * w * 0.55 - outK * dir * w * 0.35;
  const draws = [[3, 0.10], [2, 0.16], [1, 0.26], [0, 1]];
  for (const [g, ga] of draws) {
    if (g > 0 && inK > 0.97 && outK <= 0) continue;
    const ox = slide + dir * g * 38 * ((1 - inK) + outK);
    let cx = x - w / 2 + ox;
    parts.forEach((p, i) => {
      if (g === 0) {
        if (!o.noStroke) { ctx.lineWidth = size * 0.09; ctx.strokeStyle = 'rgba(6,4,10,.8)'; ctx.strokeText(p.s, cx, y); }
        if (o.glow) { ctx.shadowColor = rgba(GOLD, 0.7); ctx.shadowBlur = 36; }
        ctx.fillStyle = fillFor(ctx, p.c, y, size); ctx.fillText(p.s, cx, y); ctx.shadowBlur = 0;
      } else { ctx.fillStyle = rgba(p.c === 'gold' ? GOLD : p.c, ga); ctx.fillText(p.s, cx, y); }
      cx += ws[i];
    });
  }
  ctx.restore();
  if (o.bar) {
    const bw = w * eOut(seg(t, tin + 0.25, tin + 0.8)) * (1 - outK);
    ctx.save(); ctx.translate(drift, 0); ctx.fillStyle = fillFor(ctx, 'gold', y, size); ctx.fillRect(x - w / 2, y + size * 0.62, bw, 8); ctx.restore();
  }
}

// ====== фон ======
const TRANS = [5, 11, 17];
const BGOFF = t => 500 * t + TRANS.reduce((s, T) => s + 3500 * eIO(seg(t, T - 0.5, T + 0.5)), 0);
const PARTS = (() => { const r = rng(7); return Array.from({ length: 240 }, () => ({ x: (r() - .5) * 2600, y: (r() - .5) * 3600, z: r() * 4000, s: .5 + r() * 1.5, h: r() })); })();

function drawBG(ctx, t) {
  const g = ctx.createRadialGradient(CX, CY, 50, CX, CY, 1300);
  g.addColorStop(0, '#141b2c'); g.addColorStop(0.55, '#0a0d16'); g.addColorStop(1, '#03040a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cam = { x: Math.sin(t * 0.5) * 80, y: 0, z: -900, yaw: Math.sin(t * 0.4) * 0.12, pitch: Math.sin(t * 0.3) * 0.04, roll: 0, f: 1000 };
  const off = BGOFF(t), sp = (BGOFF(t + 0.03) - off) / 0.03;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const bx = CX + Math.sin(t * 0.7) * 300, by = CY + Math.cos(t * 0.5) * 500;
  const gg = ctx.createRadialGradient(bx, by, 0, bx, by, 900); gg.addColorStop(0, rgba(CYAN, .12)); gg.addColorStop(1, rgba(CYAN, 0));
  ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);
  const gap = 300, n = 18, base = ((off % gap) + gap) % gap;
  for (const yy of [-780, 780]) {
    for (let i = 0; i < n; i++) { const z = -800 + i * gap - base + gap; line3(ctx, cam, [-2600, yy, z], [2600, yy, z], CYAN, Math.pow(1 - i / n, 1.6) * 0.22, 2); }
    for (let j = -8; j <= 8; j++) line3(ctx, cam, [j * gap, yy, -700], [j * gap, yy, -700 + n * gap], CYAN, 0.1, 2);
  }
  for (const p of PARTS) {
    const zz = (((p.z - off * p.s) % 4000) + 4000) % 4000 - 850, L = sp * 0.05 * p.s;
    const a = P(cam, p.x, p.y, zz), b = P(cam, p.x, p.y, zz + L); if (!a || !b) continue;
    ctx.strokeStyle = rgba(p.h > .5 ? WHITE : CYAN, clamp(1 - (zz + 850) / 4000) * 0.75);
    ctx.lineWidth = clamp(a.k * 3, 0.6, 4); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

// ====== данные: 1 точка = 1 млн ======
const POP = 6e9;
const R0 = rng(21);
const S_20M = Math.sqrt(2e7 / POP);
const PLANE_W = 2200, PLANE_H = 1400;
const DOTS = [];
for (let i = 0; i < 6000; i++) DOTS.push({ x: (R0() - 0.5) * PLANE_W, y: lerp(-PLANE_H * 0.25, PLANE_H * 0.5, R0()), c: SOFT, s: 1 });
for (let i = 0; i < 1500; i++) DOTS.push({ x: (R0() - 0.5) * PLANE_W, y: lerp(-PLANE_H * 0.5, -PLANE_H * 0.25, R0()), c: CYAN, s: 1 });
const QX = PLANE_W * 0.34, QY = -PLANE_H * 0.4, QS = PLANE_W * S_20M;
for (let i = 0; i < 20; i++) DOTS.push({ x: QX + (R0() - 0.5) * QS, y: QY + (R0() - 0.5) * QS, c: '255,255,255', s: 1.4 });

// ====== сцены ======
function sceneHook(ctx, ts) {
  const cam = orbit(0.7 - ts * 0.3, 700, 90, 1500);
  const pulse = 1 + 0.12 * Math.sin(ts * 6);
  const p0 = P(cam, 0, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (p0) { glowDot(ctx, p0, 210 * pulse, RED, 0.5); dot(ctx, p0, 24 * pulse, RED, 1); }
  for (let i = 0; i < 60; i++) {
    const a = i * 2.399963 + ts * 0.4, rad = 160 + (i % 9) * 80;
    const q = P(cam, Math.cos(a) * rad, Math.sin(a) * rad * 0.6, Math.sin(a) * 110);
    if (q) dot(ctx, q, 3.2, SOFT, 0.55);
  }
  ctx.restore();
  kLine(ctx, [{ s: 'ИИ НА ПРАКТИКЕ · 020', c: GOLD }], CX, 250, 32, ts, 0.0, 99, { weight: 800, noStroke: true });
  kLine(ctx, [{ s: '5 ТЫСЯЧ', c: 'gold' }], CX, 1450, 150, ts, 0.3, 3.2, { dir: 1, glow: 1 });
  kLine(ctx, [{ s: 'ЧЕЛОВЕК', c: WHITE }], CX, 1580, 96, ts, 0.55, 3.2, { dir: -1 });
  kLine(ctx, [{ s: 'это 0,00006% людей', c: SOFT }], CX, 380, 44, ts, 1.1, 3.2, { weight: 800, noStroke: true });
}

function scene20M(ctx, ts) {
  const z = eIO(seg(ts, 0.2, 4.2));
  const cam = orbit(0.5 - ts * 0.12, lerp(1200, 5200, z), lerp(150, 800, z), 1500);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24 + ts * 0.2, rad = 420;
    const q = P(cam, Math.cos(a) * rad * 0.5, Math.sin(a) * rad * 0.4, Math.sin(a) * rad * 0.5);
    if (q) dot(ctx, q, 3.4, i % 4 ? SOFT : CYAN, 0.6);
  }
  const h = QS / 2;
  const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
  ctx.strokeStyle = rgba(CYAN, 0.95); ctx.lineWidth = 3; ctx.beginPath();
  corners.forEach((c, i) => { const p = P(cam, c[0], c[1], 0); if (!p) return; i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
  ctx.closePath(); ctx.stroke();
  const pin = P(cam, 0, 0, 0);
  if (pin) { glowDot(ctx, pin, 90, RED, 0.9); dot(ctx, pin, 12, RED, 1); }
  ctx.restore();
  kLine(ctx, [{ s: '20 МЛН', c: 'gold' }], CX, 1480, 130, ts, 0.4, 4.8, { dir: 1, glow: 1 });
  kLine(ctx, [{ s: 'агенты и код', c: WHITE }], CX, 1590, 62, ts, 0.7, 4.8, { dir: -1 });
  kLine(ctx, [{ s: 'это 0,2% — квадрат 1 к 17', c: SOFT }], CX, 380, 44, ts, 1.4, 4.8, { weight: 800, noStroke: true });
}

function sceneAll(ctx, ts) {
  const z = eIO(seg(ts, 0.2, 4.6));
  const cam = orbit(-0.6 + ts * 0.18, lerp(4600, 7200, z), lerp(1200, 2200, z), 1500);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  line3(ctx, cam, [-PLANE_W / 2, -PLANE_H * 0.25, 0], [PLANE_W / 2, -PLANE_H * 0.25, 0], CYAN, 0.55, 3);
  line3(ctx, cam, [-PLANE_W / 2, -PLANE_H * 0.5, 0], [PLANE_W / 2, -PLANE_H * 0.5, 0], WHITE, 0.35, 2);
  line3(ctx, cam, [-PLANE_W / 2, PLANE_H * 0.5, 0], [PLANE_W / 2, PLANE_H * 0.5, 0], SOFT, 0.4, 2);
  line3(ctx, cam, [-PLANE_W / 2, -PLANE_H * 0.5, 0], [-PLANE_W / 2, PLANE_H * 0.5, 0], WHITE, 0.35, 2);
  line3(ctx, cam, [PLANE_W / 2, -PLANE_H * 0.5, 0], [PLANE_W / 2, PLANE_H * 0.5, 0], WHITE, 0.35, 2);
  for (const d of DOTS) {
    const p = P(cam, d.x, d.y, 0); if (!p) continue;
    dot(ctx, p, d.s * clamp(p.k * 2.2, 0.8, 3.4), d.c, 0.75);
  }
  const h = QS / 2;
  const corners = [[QX - h, QY - h], [QX + h, QY - h], [QX + h, QY + h], [QX - h, QY + h]];
  ctx.strokeStyle = rgba(WHITE, 0.95); ctx.lineWidth = 3; ctx.beginPath();
  corners.forEach((c, i) => { const p = P(cam, c[0], c[1], 0); if (!p) return; i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
  ctx.closePath(); ctx.stroke();
  const pin = P(cam, QX, QY, 0);
  if (pin) glowDot(ctx, pin, 80, RED, 0.9);
  ctx.restore();
  kLine(ctx, [{ s: '6 МЛРД', c: 'gold' }], CX, 1470, 140, ts, 0.5, 99, { dir: 1, glow: 1 });
  kLine(ctx, [{ s: 'почти все люди', c: WHITE }], CX, 1590, 64, ts, 0.8, 99, { dir: -1 });
  kLine(ctx, [{ s: '1 точка = 1 миллион человек', c: SOFT }], CX, 380, 44, ts, 1.6, 99, { weight: 800, noStroke: true });
}

function sceneCTA(ctx, ts) {
  const cam = orbit(ts * 0.3, 2400, 280, 1400);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 120; i++) {
    const a = i * 2.399963 + ts * 0.5, rad = 380 + (i % 11) * 220;
    const q = P(cam, Math.cos(a) * rad, Math.sin(a) * rad * 0.5, Math.sin(a) * 260);
    if (q) dot(ctx, q, 3.4, i % 5 ? SOFT : CYAN, 0.6);
  }
  const c0 = P(cam, 0, 0, 0);
  if (c0) glowDot(ctx, c0, 500, CYAN, 0.25);
  ctx.restore();
  kLine(ctx, [{ s: 'ВОТ МАСШТАБ', c: 'gold' }], CX, 1400, 96, ts, 0.2, 99, { glow: 1, bar: 1 });
  kLine(ctx, [{ s: 'НАЙДИ СЕБЯ', c: WHITE }], CX, 1510, 84, ts, 0.5, 99, { dir: -1 });
  kLine(ctx, [{ s: 'ПОДПИШИСЬ', c: 'gold' }], CX, 250, 64, ts, 0.9, 99, { weight: 800, noStroke: true });
}

const HW = 0.35;
const SCENES = [[0, 5, sceneHook], [5, 11, scene20M], [11, 17, sceneAll], [17, 20, sceneCTA]];
function runScene(ctx, t, a, b, fn) {
  if (t < a - HW || t > b + HW) return;
  const inK = a === 0 ? 1 : seg(t, a - HW, a + HW), outK = b >= DUR ? 0 : seg(t, b - HW, b + HW);
  const sIn = eOut(inK), sOut = outK * outK, sc = lerp(0.6, 1, sIn) * lerp(1, 2.1, sOut);
  ctx.save(); ctx.translate(CX, CY); ctx.rotate((1 - sIn) * -0.12 + sOut * 0.1); ctx.scale(sc, sc); ctx.translate(-CX, -CY);
  ctx.globalAlpha = eIO(inK) * (1 - eIO(outK));
  fn(ctx, t - a, t);
  ctx.restore();
}
const RAYS = (() => { const r = rng(11); return Array.from({ length: 46 }, () => ({ a: r() * TAU, r0: 120 + r() * 300, l: 500 + r() * 900 })); })();
function drawTransitions(ctx, t) {
  for (const T of TRANS) {
    const d = t - T; if (Math.abs(d) > 0.65) continue;
    const k = seg(t, T - 0.4, T + 0.5);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const kk = clamp(k * 1.3 - i * 0.12); if (kk <= 0 || kk >= 1) continue; ctx.strokeStyle = rgba(i % 2 ? WHITE : CYAN, Math.sin(Math.PI * kk) * 0.7); ctx.lineWidth = 12 * (1 - kk) + 2; ctx.beginPath(); ctx.arc(CX, CY, lerp(60, 1500, eExp(kk)), 0, TAU); ctx.stroke(); }
    const bell = Math.sin(Math.PI * k); ctx.lineWidth = 3;
    for (const r of RAYS) { const r0 = r.r0 + 900 * eIn(k), r1 = r0 + r.l * bell; ctx.strokeStyle = rgba(WHITE, bell * 0.45); ctx.beginPath(); ctx.moveTo(CX + Math.cos(r.a) * r0, CY + Math.sin(r.a) * r0); ctx.lineTo(CX + Math.cos(r.a) * r1, CY + Math.sin(r.a) * r1); ctx.stroke(); }
    const fl = Math.exp(-(d * d) / 0.012), g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 900); g.addColorStop(0, rgba('255,244,214', 0.7 * fl)); g.addColorStop(1, rgba(CYAN, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}
function vignette(ctx) {
  const g = ctx.createRadialGradient(CX, CY, 500, CX, CY, 1250); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

export function draw(ctx, t, env) {
  t = clamp(t, 0, DUR);
  ctx.save();
  drawBG(ctx, t);
  for (const [a, b, fn] of SCENES) runScene(ctx, t, a, b, fn);
  drawTransitions(ctx, t);
  vignette(ctx);
  ctx.restore();
}

export function drawCover(ctx) {
  ctx.save();
  drawBG(ctx, 12);
  const cam = orbit(0.45, 6200, 2100, 1500);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const d of DOTS) { const p = P(cam, d.x, d.y, 0); if (p) dot(ctx, p, clamp(p.k * 2.2, 0.8, 3), d.c, 0.8); }
  const pin = P(cam, QX, QY, 0);
  if (pin) glowDot(ctx, pin, 70, RED, 0.9);
  ctx.restore();
  kLine(ctx, [{ s: 'ВОРОНКА', c: WHITE }], CX, 330, 150, 10, 0, 99, { drift: 0 });
  kLine(ctx, [{ s: 'В МАСШТАБЕ', c: 'gold' }], CX, 480, 120, 10, 0, 99, { drift: 0, glow: 1 });
  kLine(ctx, [{ s: '1 точка = 1 млн человек', c: SOFT }], CX, 1500, 52, 10, 0, 99, { weight: 800, drift: 0, noStroke: true });
  vignette(ctx);
  ctx.restore();
}

export default { meta, draw, drawCover };
