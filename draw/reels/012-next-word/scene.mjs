// Ролик 011 «Температура: почему ответы разные» — 3D-каркас как в 006/010: залы в глубине,
// камера летит между ними с креном и трассерами частиц.
//
// Каждый зал — не одна плоская панель, а несколько плиток на разной глубине (z0−300 / z0 / z0+300):
// при пролёте они смещаются по-разному, отсюда объём. Камера смотрит на зал и слегка облетает его.
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 26 };

const W = meta.W, H = meta.H, TAU = Math.PI * 2;
const SAFE = { top: 240, bottom: 300 };
const CY = 800;
const UI = '"Tektur", "Segoe UI", Arial, sans-serif';
const MONO = '"Science Gothic", Consolas, "DejaVu Sans Mono", monospace';
const INK = [244, 240, 232];
const ACC = { hook: [255, 209, 102], p1: [127, 227, 255], p2: [255, 159, 90], p3: [196, 160, 255], p4: [255, 111, 145], p5: [130, 235, 170], cta: [127, 227, 255] };

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const sm = x => x * x * (3 - 2 * x);
const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const oc = x => 1 - Math.pow(1 - x, 3);
const eob = x => { const y = x - 1; return 1 + 2.70158 * y * y * y + 1.70158 * y * y; };
const lerp = (a, b, k) => a + (b - a) * k;
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---------- тексты и тайминги ----------
const TXT = {
  hook: 'Знаешь, что модель делает, пока пишет ответ? Она угадывает следующее слово.',
  p1: 'На каждом шаге у неё есть список вариантов и вероятность каждого.',
  p2: 'Выбрала слово — и всё начинается заново: теперь оно часть контекста.',
  p3: 'Поэтому она не планирует предложение целиком. Она идёт по шагам.',
  p4: 'Отсюда и срывы: один неудачный выбор тянет за собой следующий.',
  p5: 'Помогает контекст: чем яснее начало, тем точнее шаги.',
  cta: 'Подпишись. В комментах напиши: слово.',
};
const ORDER = ['hook', 'p1', 'p2', 'p3', 'p4', 'p5', 'cta'];
const KC = .052;
function estimate() {
  let t = 0; const out = [];
  for (const [i, id] of ORDER.entries()) {
    const text = TXT[id], words = []; let cur = t + .1;
    for (const w of text.split(/\s+/).filter(Boolean)) {
      const n = w.replace(/[^а-яёa-z0-9]/gi, '').length;
      const dur = n ? Math.max(.12, n * KC + .05) : .1;
      words.push({ w, start: +cur.toFixed(3), end: +(cur + dur).toFixed(3) }); cur += dur;
    }
    out.push({ id, index: i, start: +t.toFixed(3), end: +(cur - .03).toFixed(3), text, words });
    t = cur + .45;
  }
  return out;
}
const FALLBACK = estimate();
meta.DURATION = +(FALLBACK[FALLBACK.length - 1].end + .7).toFixed(2);
meta.DURATION = 25.74;

const lineOf = (lines, id) => lines.find(l => l.id === id) || FALLBACK.find(l => l.id === id);
function phraseIdx(lines, t) { let idx = 0; for (let i = 0; i < lines.length; i++) { if (t >= lines[i].start) idx = i; if (t >= lines[i].start && t < lines[i].end) { idx = i; break; } } return idx; }
const aOf = (lines, t) => ACC[lines[Math.min(phraseIdx(lines, t), lines.length - 1)].id] || ACC.hook;
const wt = (L, pre) => { const w = L.words.find(x => x.w.toLowerCase().replace(/[^а-яёa-z0-9]/g, '').startsWith(pre)); return w ? [w.start, w.end] : [L.start, L.start + .3]; };

// ---------- залы в глубине ----------
const ZS = { A: 0, B: 3600, C: 7200, D: 10800, E: 14400, F: 18000, G: 21600 };
const STAGE = { hook: 'A', p1: 'B', p2: 'C', p3: 'D', p4: 'E', p5: 'F', cta: 'G' };
const SIDS = ORDER;

// ---------- 3D ----------
const C = { x: 0, y: -10, z: -1400, yaw: 0, pitch: 0, roll: 0, f: 1000 };
function P(x, y, z) {
  const dx = x - C.x, dy = y - C.y, dz = z - C.z;
  let c = Math.cos(C.yaw), s = Math.sin(C.yaw); const x1 = dx * c - dz * s, z1 = dx * s + dz * c;
  c = Math.cos(C.pitch); s = Math.sin(C.pitch); const y1 = dy * c - z1 * s, z2 = dy * s + z1 * c;
  c = Math.cos(C.roll); s = Math.sin(C.roll); const x2 = x1 * c - y1 * s, y2 = x1 * s + y1 * c;
  if (z2 < 40) return null;
  const k = C.f / z2; return [W / 2 + x2 * k, CY + y2 * k, k, z2];
}
const fog = z => (1 - sm(seg(z, 1500, 4200))) * sm(seg(z, 60, 360));
const Q = [];
// Вход элементов: ENT — текущая фраза, ENTER_N — счётчик вызовов внутри зала (даёт стаггер).
const ENT = { t: 0, L: { start: 0 } };
let ENTER_N = 0;
const enterT = (d) => oc(seg(ENT.t, ENT.L.start + d, ENT.L.start + d + .34));
function tile(o) {
  const dl = o.delay == null ? ENTER_N++ * .085 : (ENTER_N++, o.delay);
  const e = clamp(o.e == null ? enterT(dl) : o.e);
  if (e < .01) return;
  const grow = .8 + .2 * e;                       // элемент вырастает
  const yaw = (o.yaw || 0) + (1 - e) * .5, pit = (o.pit || 0) + (1 - e) * .18;
  const w = o.w * grow, h = o.h * grow;
  const zBase = o.z + (1 - e) * 700;              // вылетает из глубины
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
  const ex = [cy, 0, -sy], ey = [sy * sp, cp, cy * sp];
  const at = (u, v) => P(o.x + u * ex[0] + v * ey[0], o.y + u * ex[1] + v * ey[1], zBase + u * ex[2] + v * ey[2]);
  const tl = at(-w / 2, -h / 2), tr = at(w / 2, -h / 2), bl = at(-w / 2, h / 2);
  if (!tl || !tr || !bl) return;
  const zc = (tl[3] + tr[3] + bl[3]) / 3, a = (o.a == null ? 1 : o.a) * e * fog(zc);
  if (a < .01) return;
  Q.push({ z: zc, f: ctx => { ctx.save(); ctx.globalAlpha = a; ctx.transform((tr[0] - tl[0]) / w, (tr[1] - tl[1]) / w, (bl[0] - tl[0]) / h, (bl[1] - tl[1]) / h, tl[0], tl[1]); o.draw(ctx, w, h, zc); ctx.restore(); } });
}
function glass(ctx, w, h, c, edge, fill = .14, r = 22) {
  ctx.shadowColor = rgb(c, 1); ctx.shadowBlur = 6 + 40 * edge;
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, rgb(c, fill * 1.6)); g.addColorStop(1, rgb(c, fill * .5));
  ctx.fillStyle = g; rr(ctx, 0, 0, w, h, r); ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 2 + 2 * edge; ctx.strokeStyle = rgb(mix(c, [255, 255, 255], .25 * edge), .35 + .65 * edge); rr(ctx, 0, 0, w, h, r); ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${.12 + .08 * edge})`; ctx.fillRect(r, 3, w - 2 * r, 2);
}
function label3(x, y, z, txt, c, a, size = 26) {
  const e = enterT(ENTER_N++ * .085); if (e < .01) return;
  const p = P(x, y, z - (1 - e) * 500); if (!p) return; const al = a * e * fog(p[3]); if (al < .01) return;
  Q.push({ z: p[3] - 5, f: ctx => { ctx.save(); ctx.globalAlpha = al; ctx.translate(p[0], p[1]); ctx.scale(p[2], p[2]); ctx.font = `700 ${size}px ${UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgb(c, .95); ctx.fillText(txt, 0, 0); ctx.restore(); } });
}
function text3(x, y, z, txt, font, col, a, align = 'center') {
  const e = enterT(ENTER_N++ * .085); if (e < .01) return;
  const p = P(x, y, z - (1 - e) * 520); if (!p) return; const al = a * e * fog(p[3]); if (al < .01) return;
  Q.push({ z: p[3], f: ctx => { ctx.save(); ctx.globalAlpha = al; ctx.translate(p[0], p[1]); ctx.scale(p[2], p[2]); ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = rgb(col, 1); ctx.fillText(txt, 0, 0); ctx.restore(); } });
}

// ---------- камера: пролёт между залами ----------
function shot(id, t, L) {
  const tl = t - L.start, k = clamp(tl / Math.max(.5, L.end - L.start)), Z = ZS[STAGE[id] || 'A'];
  switch (id) {
    case 'hook': { const a0 = .42 * Math.sin(tl * .45); return { p: [Math.sin(a0) * 1150, -10, Z - Math.cos(a0) * 1150], l: [0, 0, Z] }; }
    case 'p1': { const a0 = .34 * Math.sin(tl * .5 + 1); return { p: [Math.sin(a0) * 1180, -10 + 30 * Math.sin(tl * .7), Z - Math.cos(a0) * 1180], l: [0, 0, Z] }; }
    case 'p2': { const a0 = -.34 * Math.sin(tl * .5 + 2); return { p: [Math.sin(a0) * 1200, -10 + 30 * Math.sin(tl * .7), Z - Math.cos(a0) * 1200], l: [0, 0, Z] }; }
    case 'p3': { const a0 = .34 * Math.sin(tl * .5 + 3); return { p: [Math.sin(a0) * 1220, -10 + 30 * Math.sin(tl * .7), Z - Math.cos(a0) * 1220], l: [0, 0, Z] }; }
    case 'p4': { const a0 = -.34 * Math.sin(tl * .5 + 4); return { p: [Math.sin(a0) * 1240, -10 + 30 * Math.sin(tl * .7), Z - Math.cos(a0) * 1240], l: [0, 0, Z] }; }
    case 'p5': { const a0 = .34 * Math.sin(tl * .5 + 5); return { p: [Math.sin(a0) * 1260, -10 + 30 * Math.sin(tl * .7), Z - Math.cos(a0) * 1260], l: [0, 0, Z] }; }
    default: return { p: [0, -20, Z - 1100 + 80 * k], l: [0, 0, Z] };
  }
}
let Ccur = null;
function camAt(t, lines, beat) {
  const idx = phraseIdx(lines, t), Ln = lines[idx], prevL = lines[Math.max(0, idx - 1)];
  const cur = shot(Ln.id, t, Ln), prev = idx > 0 ? shot(prevL.id, t, prevL) : cur;
  const T = .85, k = idx > 0 ? io(seg(t, Ln.start, Ln.start + T)) : 1;
  const p = [0, 1, 2].map(i => lerp(prev.p[i], cur.p[i], k)), l = [0, 1, 2].map(i => lerp(prev.l[i], cur.l[i], k));
  const speed = idx > 0 ? Math.sin(Math.PI * seg(t, Ln.start, Ln.start + T)) : 0;
  p[0] += Math.sin(t * 2.2) * 16 + Math.sin(t * 5.1) * 5; p[1] += Math.cos(t * 2.6) * 13 + Math.cos(t * 5.7) * 4;
  const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2], h = Math.hypot(dx, dz);
  Object.assign(C, { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(dx, dz) + Math.sin(t * .31) * .008, pitch: Math.atan2(dy, h) * .9,
    roll: Math.sin(t * 1.4) * .012 + speed * .045 * (idx % 2 ? 1 : -1), f: 1000 * (1 + .04 * speed + .02 * beat) });
  return { idx, speed };
}

// ---------- фон и пыль ----------
const DUST = Array.from({ length: 130 }, (_, i) => [(hash(i * 1.7) - .5) * 2400, (hash(i * 2.9) - .5) * 2000, hash(i * 4.1) * 17000 - 1500, 1 + hash(i * 6.3) * 2.2]);
function bg(ctx, t, acc) {
  ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, CY - 120, 40, W / 2, CY - 120, 1150);
  g.addColorStop(0, rgb(acc, .18)); g.addColorStop(.55, rgb(acc, .045)); g.addColorStop(1, rgb(acc, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // пол: линии уходят к горизонту, дают ощущение скорости
  ctx.lineWidth = 1.5;
  const zc0 = Math.floor((C.z - 800) / 400) * 400;
  for (let i = 0; i < 24; i++) {
    const z = zc0 + i * 400, a = (1 - i / 24) * .2, p0 = P(-1500, 640, z), p1 = P(1500, 640, z);
    if (!p0 || !p1) continue;
    ctx.strokeStyle = rgb(acc, a); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
  }
  for (let j = -6; j <= 6; j++) {
    const a0 = P(j * 250, 640, C.z + 150), a1 = P(j * 250, 640, C.z + 8500);
    if (!a0 || !a1) continue;
    ctx.strokeStyle = rgb(acc, .11); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.stroke();
  }
}
function dust(ctx, t, acc, speed) {
  ctx.globalCompositeOperation = 'lighter';
  for (const d of DUST) {
    const z = d[2] + Math.sin(t * .3 + d[0]) * 40, p = P(d[0], d[1], z); if (!p) continue;
    const al = (.1 + .3 * hash(d[0])) * fog(p[3]) * (1 + .3 * Math.sin(t * 1.5 + d[1]));
    if (al < .02) continue;
    ctx.fillStyle = rgb(mix(acc, INK, .5), al);
    const s = d[3] * p[2] * 1.6; ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- вращающиеся объекты ----------
// Сфера из меридианов, как wireSphere в образце: объект реально вращается, а не покачивается.
function wireSphere(x, y, z, r, t, col, a, spin = .5) {
  const e = enterT(ENTER_N++ * .085); if (e < .01) return;
  r *= .5 + .5 * e; z -= (1 - e) * 500;
  const fz = fog(z); if (a * e * fz < .02) return;
  Q.push({ z: z + 40, f: ctx => {
    ctx.save(); ctx.globalAlpha = a * fz * .8;
    ctx.strokeStyle = rgb(col, .9); ctx.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const ang = i * Math.PI / 9 + t * spin;
      ctx.beginPath(); let started = false;
      for (let j = 0; j <= 28; j++) {
        const th = j / 28 * Math.PI * 2;
        const px = x + r * Math.cos(th) * Math.cos(ang), py = y + r * Math.sin(th) * .9, pz = z + r * Math.cos(th) * Math.sin(ang);
        const pt = P(px, py, pz);
        if (!pt) { started = false; continue; }
        if (!started) { ctx.moveTo(pt[0], pt[1]); started = true; } else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.stroke();
    }
    // экватор
    ctx.beginPath(); let st2 = false;
    for (let j = 0; j <= 36; j++) {
      const th = j / 36 * Math.PI * 2;
      const pt = P(x + r * Math.cos(th), y, z + r * Math.sin(th));
      if (!pt) { st2 = false; continue; }
      if (!st2) { ctx.moveTo(pt[0], pt[1]); st2 = true; } else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke(); ctx.restore();
  } });
}
// ---------- залы ----------
function bar(cx, x, w, h, p, col, y) {
  cx.fillStyle = 'rgba(255,255,255,.1)'; cx.fillRect(x, y, w, h);
  cx.fillStyle = rgb(col, .92); cx.fillRect(x, y, Math.max(6, w * p), h);
}
// A: небо и два варианта
function stageA(ctx, t, lines, acc) {
  const L = lineOf(lines, 'hook'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.A;
  wireSphere(360, -60, Z + 560, 260, t, acc, a * .45, .5);
  text3(0, -300, Z - 60, 'Небо —', `800 74px ${UI}`, INK, a);
  tile({ x: 0, y: -120, z: Z - 40, w: 760, h: 170, a, draw: (cx, w, h) => {
    glass(cx, w, h, acc, .45, .1, 30); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.font = `700 40px ${UI}`; cx.fillStyle = rgb(INK, .75); cx.fillText('она угадывает следующее слово', w / 2, h / 2);
  } });
  tile({ x: -260, y: 220, z: Z - 120, w: 420, h: 140, a, draw: (cx, w, h) => { glass(cx, w, h, [255, 209, 102], .5, .14, 28); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `800 42px ${UI}`; cx.fillStyle = rgb([255, 209, 102], 1); cx.fillText('голубое', w / 2, h / 2); } });
  tile({ x: 300, y: 180, z: Z + 180, w: 420, h: 140, a, draw: (cx, w, h) => { glass(cx, w, h, [255, 111, 145], .5, .14, 28); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `800 42px ${UI}`; cx.fillStyle = rgb([255, 111, 145], 1); cx.fillText('серое', w / 2, h / 2); } });
  return 0;
}
// B: список вариантов
function stageB(ctx, t, lines, acc) {
  const L = lineOf(lines, 'p1'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.B;
  const pr = [['голубое', .61], ['серое', .16], ['бирюзовое', .12], ['индиго', .11]];
  pr.forEach(([word, p], i) => {
    const ap = a * oc(seg(t, L.start + .25 + i * .1, L.start + .6 + i * .1));
    tile({ x: -180, y: -260 + i * 180, z: Z + i * 60, w: 780, h: 140, a: ap, draw: (cx, w, h) => {
      glass(cx, w, h, acc, .4, .1, 26);
      cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.font = `700 40px ${MONO}`; cx.fillStyle = rgb(INK, .95); cx.fillText(word, 34, h / 2);
      bar(cx, 300, 300, 22, p * (1 + .02 * Math.sin(t * 9 + i)), acc, h / 2 - 11);
      cx.textAlign = 'right'; cx.font = `700 34px ${MONO}`; cx.fillStyle = rgb(acc, 1); cx.fillText(Math.round(p * 100) + '%', w - 34, h / 2);
    } });
  });
  text3(0, -440, Z, 'СПИСОК ВАРИАНТОВ', `700 30px ${UI}`, mix(acc, INK, .3), a);
  return 0;
}
// C: слово встало — начинается заново
function stageC(ctx, t, lines, acc) {
  const L = lineOf(lines, 'p2'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.C;
  tile({ x: 0, y: -160, z: Z, w: 860, h: 260, a, draw: (cx, w, h) => {
    glass(cx, w, h, acc, .5, .1, 34);
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.font = `800 54px ${UI}`; cx.fillStyle = rgb(INK, .96); cx.fillText('Небо — голубое', w / 2, 90);
    cx.font = `600 26px ${UI}`; cx.fillStyle = rgb(acc, .95); cx.fillText('теперь это часть контекста', w / 2, 160);
    cx.font = `700 28px ${UI}`; cx.fillStyle = rgb(INK, .8); cx.fillText('и следующий шаг — заново', w / 2, 205);
  } });
  return 0;
}
// D: шаг за шагом
function stageD(ctx, t, lines, acc) {
  const L = lineOf(lines, 'p3'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.D;
  ['Небо', '—', 'голубое', ','].forEach((txt, i) => {
    const ap = a * oc(seg(t, L.start + .15 + i * .2, L.start + .45 + i * .2));
    tile({ x: -120, y: -360 + i * 200, z: Z + i * 50, w: 700, h: 150, a: ap, draw: (cx, w, h) => {
      glass(cx, w, h, acc, .4, .1, 28);
      cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.font = `800 48px ${MONO}`; cx.fillStyle = rgb(INK, .95); cx.fillText(txt, 40, h / 2);
      cx.textAlign = 'right'; cx.font = `700 24px ${UI}`; cx.fillStyle = rgb(acc, .9); cx.fillText('шаг ' + (i + 1), w - 40, h / 2);
    } });
  });
  return 0;
}
// E: срыв
function stageE(ctx, t, lines, acc) {
  const L = lineOf(lines, 'p4'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.E;
  tile({ x: 0, y: -120, z: Z, w: 880, h: 280, a, draw: (cx, w, h) => {
    glass(cx, w, h, [255, 111, 145], .55, .12, 34);
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.font = `800 46px ${UI}`; cx.fillStyle = rgb(INK, .96); cx.fillText('«Небо голубое, как слон»', w / 2, 110);
    cx.font = `600 26px ${UI}`; cx.fillStyle = rgb([255, 160, 180], 1); cx.fillText('один выбор тянет следующий', w / 2, 180);
  } });
  return 0;
}
// F: ясное начало
function stageF(ctx, t, lines, acc) {
  const L = lineOf(lines, 'p5'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.F;
  [['напиши про небо', 'туманно', [255, 159, 90]], ['опиши небо в трёх словах', 'ясно', [130, 235, 170]]].forEach(([txt, mark, col], i) => {
    const ap = a * oc(seg(t, L.start + .15 + i * .25, L.start + .5 + i * .25));
    tile({ x: i ? 120 : -120, y: -120 + i * 220, z: Z + i * 140, w: 700, h: 170, a: ap, draw: (cx, w, h) => {
      glass(cx, w, h, col, .45, .1, 28);
      cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.font = `700 32px ${UI}`; cx.fillStyle = rgb(INK, .95); cx.fillText(txt, 34, h / 2);
      cx.textAlign = 'right'; cx.font = `700 26px ${UI}`; cx.fillStyle = rgb(col, 1); cx.fillText(mark, w - 34, h / 2);
    } });
  });
  return 0;
}
// G: подписка
function stageG(ctx, t, lines, acc) {
  const L = lineOf(lines, 'cta'), a = oc(seg(t, L.start - .1, L.start + .5)), Z = ZS.G;
  wireSphere(0, 40, Z + 520, 260, t, acc, a * .4, .55);
  text3(0, -300, Z, 'ПОДПИШИСЬ', `800 92px ${UI}`, acc, a);
  text3(0, -180, Z, 'разборы, приёмы, без воды', `600 32px ${UI}`, mix(acc, INK, .5), a);
  tile({ x: 0, y: 60, z: Z, w: 480, h: 150, a, draw: (cx, w, h) => { glass(cx, w, h, acc, .6, .16, 40); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `700 46px ${MONO}`; cx.fillStyle = rgb([255, 209, 102], 1); cx.fillText('слово', w / 2, h / 2); } });
  return 0;
}

// ---------- титры и хедер ----------
function captions(ctx, lines, t, acc) {
  const idx = phraseIdx(lines, t), L = lines[idx], a = L.start, b = L.end;
  const out = 1 - seg(t, b - .25, b), appear = sm(seg(t, a - .2, a + .12)), fade = 1 - seg(t, meta.DURATION - .7, meta.DURATION - .2);
  if (fade <= .01) return;
  const size = 46, sp = 14;
  ctx.save(); ctx.font = `700 ${size}px ${UI}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const rows = []; let row = { it: [], w: 0 };
  L.words.forEach(wd => {
    const ww = ctx.measureText(wd.w).width;
    if (row.it.length && row.w + sp + ww > 940) { rows.push(row); row = { it: [], w: 0 }; }
    const x = row.w + (row.it.length ? sp : 0);
    row.it.push({ wd, x, ww }); row.w = x + ww;
  });
  rows.push(row);
  const y0 = 1420 - (rows.length - 1) * 34;
  rows.forEach((r, ri) => {
    const x0 = (W - r.w) / 2, y = y0 + ri * 68;
    r.it.forEach(it => {
      const w = it.wd, spoken = t >= w.end, active = t >= w.start && t < w.end, pop = clamp(eob(seg(t, w.start, w.start + .28)));
      const al = (active || spoken ? 1 : .32) * appear * out * fade; if (al < .01) return;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(x0 + it.x, y + (1 - pop) * 14);
      ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 16;
      ctx.fillStyle = active ? rgb(acc, 1) : spoken ? rgb(INK, 1) : 'rgba(215,205,230,.9)';
      ctx.fillText(w.w, 0, 0); ctx.shadowBlur = 0; ctx.restore();
    });
  });
  ctx.restore();
}
function hud(ctx, t, acc, speed) {
  const e = oc(seg(t, .1, .7)), fade = 1 - seg(t, meta.DURATION - .7, meta.DURATION - .2);
  ctx.save(); ctx.globalAlpha = e * .9 * fade; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = rgb(acc, 1); ctx.beginPath(); ctx.arc(102, SAFE.top + 30, 7, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(215,205,235,.62)'; ctx.font = `600 27px ${UI}`; ctx.fillText('ИИ на практике', 126, SAFE.top + 32);
  const y = H - SAFE.bottom - 8, wd = W - 180;
  ctx.globalAlpha = e * .8 * fade; ctx.fillStyle = 'rgba(255,240,210,.16)'; ctx.fillRect(90, y, wd, 5);
  ctx.fillStyle = rgb(acc, 1); ctx.fillRect(90, y, wd * clamp(t / meta.DURATION), 5);
  ctx.restore();
}

export function draw(ctx, t, env) {
  const lines = (env && env.timings && env.timings.lines && env.timings.lines.length) ? env.timings.lines : FALLBACK;
  const dur = meta.DURATION; t = clamp(t, 0, dur);
  const acc = aOf(lines, t), idx0 = phraseIdx(lines, t);
  const beat = Math.pow(1 - clamp((t - lines[idx0].start) / .5), 3);
  const { speed } = camAt(t, lines, beat);
  bg(ctx, t, acc); dust(ctx, t, acc, speed);
  Q.length = 0;
  ENT.t = t; ENT.L = lines[idx0]; ENTER_N = 0;
  stageA(ctx, t, lines, acc); ENTER_N = 0; stageB(ctx, t, lines, acc); ENTER_N = 0; stageC(ctx, t, lines, acc); ENTER_N = 0;
  stageD(ctx, t, lines, acc); ENTER_N = 0; stageE(ctx, t, lines, acc); ENTER_N = 0; stageF(ctx, t, lines, acc); ENTER_N = 0; stageG(ctx, t, lines, acc);
  Q.filter(q => q.f).sort((a, b) => b.z - a.z).forEach(q => q.f(ctx));
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const v = ctx.createRadialGradient(W / 2, H / 2, 560, W / 2, H / 2, 1250); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  const gb = ctx.createLinearGradient(0, 1330, 0, 1640); gb.addColorStop(0, 'rgba(7,6,12,0)'); gb.addColorStop(.5, 'rgba(7,6,12,.55)'); gb.addColorStop(1, 'rgba(7,6,12,.65)'); ctx.fillStyle = gb; ctx.fillRect(0, 1330, W, 310);
  hud(ctx, t, acc, speed); captions(ctx, lines, t, acc);
  const f = Math.max(1 - seg(t, 0, .45), seg(t, dur - .6, dur));
  if (f > .002) { ctx.globalAlpha = f; ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}
