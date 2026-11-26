// ШАБЛОН ОБЪЯСНЯЛКИ: «объясняем новичкам на живом примере».
//
// Формат тот же, что у остальных сцен проекта: export meta + export draw(ctx, t, env).
// Основа — сцена «Что такое контекст» (окно контекста с пузырями чата). Что изменено против неё:
//
//   1. АКЦЕНТЫ. Разметка «*слово*» разбиралась по «токен начинается со * / заканчивается на *»,
//      из-за чего выделение не закрывалось, когда звёздочка стоит перед знаком препинания:
//      «*не видит*. И не всегда признаётся» подсвечивало ВСЮ вторую половину фразы. Теперь
//      закрывающая звёздочка ищется в любом месте после первого символа.
//   2. ОКНО — ЭКРАННЫЙ СЛОЙ. Раньше рамка, подпись «ОКНО КОНТЕКСТА» и шкала рисовались внутри
//      камеры: при зуме 1.12 низ окна уезжал на ~72 px и шкала налезала на титры. Теперь рамка,
//      подписи и шкала живут в экранных координатах, а камера двигает только содержимое окна.
//   3. КЛИП ПО ОКНУ. Было rect(0, 0, W, FY+FH-8) — то есть обрезка по кадру, и вылетающие пузыри
//      рисовались НАД окном, поверх подписи «ОКНО КОНТЕКСТА» и хедера. Теперь клип по границам окна.
//   4. ТИТРЫ ИЗ ЗАПИСИ. Тексты и фазы берутся из timings.json (наша дисциплина: запись — источник
//      истины). Без записи сцена работает автономно на встроенном тексте, чтобы её можно было
//      смотреть и править до озвучки.
//
// Длительность: meta.DURATION = длительность записи + 0.6 с (интро 2.4 с входит внутрь).
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 34.4 };

const W = meta.W, H = meta.H, DUR = meta.DURATION, TAU = Math.PI * 2;
const IN = 2.4;                                  // интро: заголовок и линза
const UI = '"Tektur", "Segoe UI", Arial, sans-serif';   // Tektur из assets/fonts: 400–900, есть кириллица
const SAFE = { top: 240, bottom: 300 };
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const sm = x => x * x * (3 - 2 * x);
const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const oc = x => 1 - Math.pow(1 - x, 3);
const eob = x => { const y = x - 1; return 1 + 2.70158 * y * y * y + 1.70158 * y * y; };
const lerp = (a, b, k) => a + (b - a) * k;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const byId = (lines, id) => lines.find(l => l.id === id) || null;

// ---------- интро: заголовок и линза ------------------------------------------------
const ILINES = [['КАК РАБОТАЕТ', 0], ['КОНТЕКСТНОЕ', 1], ['ОКНО ИИ?', 1]];
const LH = 124, ICY = H * .43 - 40;

// ---------- сюжет: чат и его темп ---------------------------------------------------
const MSG = [
  { who: 'you', text: 'Меня зовут Аня' },
  { who: 'ai',  text: 'Приятно познакомиться, Аня!' },
  { who: 'you', text: 'Посоветуй фильм' },
  { who: 'ai',  text: 'Попробуй «Интерстеллар»' },
  { who: 'you', text: 'А что-нибудь повеселее?' },
  { who: 'ai',  text: '«Мальчишник в Вегасе»' },
  { who: 'you', text: 'Как меня зовут?' },
  { who: 'ai',  text: 'Конечно! Тебя зовут Маша.', flag: 'warn' },   // уверенная выдумка вместо «не знаю»
  { who: 'you', text: 'Меня зовут Аня', flag: 'hl' },                 // совет 1: напомнить
  { who: 'ai',  text: 'Теперь знаю — привет, Аня!', flag: 'ok' },
];
const ARR0 = [.9, 1.8, 3.4, 4.3, 6.4, 7.4, 10.6, 12.2, 17.2, 18.6];   // темп сюжета в своей шкале
const TR0 = 21.0;                                                     // «смахивание» старого чата
const MSGB = [
  { who: 'sum', title: 'РЕЗЮМЕ ЧАТА', lines: ['Аня · любит комедии', 'ищет фильм на вечер'] },
  { who: 'you', text: 'Посоветуй ещё фильм' },
  { who: 'ai',  text: 'Держи комедию, Аня!', flag: 'ok' },
];
const ARRB0 = [25.6, 27.2, 28.6];
const CATCH = .5, CAPN = 4;                                           // окно на 4 сообщения

// Раскладка окна — ЭКРАННЫЕ координаты (см. пункт 2 в шапке).
const FX = 110, FY = 440, FW = 860, FH = 800, SLOT = 195, PAD = 20, BH = 150;
const slotY = s => FY + PAD + s * SLOT;

const rnd = rng(7);
// Пыль: боковая амплитуда 55 px и скорость 2–4 оборота за ролик. Было 30 px и 1–2 оборота —
// в паузах между сообщениями кадр выглядел замершим (замер: 0,26 mean на 8-й секунде).
const DUST = Array.from({ length: 90 }, () => ({ x: rnd() * W, y: rnd() * H, d: .2 + rnd() * .8, s: 2 + rnd() * 4, n: 2 + Math.floor(rnd() * 3) }));

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// ---------- тексты: из записи, иначе встроенные -------------------------------------
const FALLBACK = [
  { t: [0, 3],   text: 'Когда ты пишешь ИИ, он видит весь разговор целиком. Это *контекст*.' },
  { t: [3, 6],   text: 'Но окно маленькое: влезает только *ограниченный* объём текста.' },
  { t: [6, 10],  text: 'Пришло новое — самое *старое* выпадает из окна.' },
  { t: [10, 14.5], text: 'Что выпало — ИИ *не видит*. И не всегда признаётся: часто просто *додумывает*.' },
  { t: [14.5, 16.5], text: 'Это не поломка. Так *устроен* контекст.' },
  { t: [16.5, 20.5], text: 'Совет 1. *Напомни* важное — просто повтори это в чате.' },
  { t: [20.5, 24.5], text: 'Совет 2. Новая тема — *новый чат*. Окно снова пустое.' },
  { t: [24.5, 29.5], text: 'Совет 3. Чат длинный? Попроси ИИ сделать *краткое резюме* и вставь его в новый чат.' },
  { t: [29.5, 32],   text: 'Так ИИ держит нить — и *не выдумывает*.' },
];
const ACC = [[255, 212, 121], [255, 159, 90], [255, 111, 145], [127, 227, 255], [196, 160, 255], [130, 235, 170], [96, 214, 222], [200, 235, 120], [255, 212, 121]];

function captions(env) {
  const lines = env && env.timings && Array.isArray(env.timings.lines) ? env.timings.lines : null;
  if (lines && lines.length) {
    // Запись — источник истины: и текст, и время каждой фразы берём из таймингов.
    const out = lines
      .filter(l => l && l.text && String(l.text).trim() && l.id !== 'intro')
      .map(l => ({ t: [l.start, l.end], text: String(l.text), words: l.words || null }));
    if (out.length) return { caps: out, fromVoice: true };
  }
  // Без записи: встроенный текст, сдвинутый на длительность интро.
  return { caps: FALLBACK.map(c => ({ t: [c.t[0] + IN, c.t[1] + IN], text: c.text, words: null })), fromVoice: false };
}

// Сюжет масштабируется ПРОПОРЦИОНАЛЬНО длительности, а не растягивается на весь ролик: в исходной
// сцене после последнего сообщения (28.6 сюжетных) остаётся ещё ~5.8 с на финальные титры. Если
// тянуть всю шкалу до конца ролика, «новый чат» и резюме уезжают за кадр (моя ошибка в первой
// версии шаблона: при 34.4 с коэффициент выходил 1.7 и TR попадал на 37-ю секунду).
const SRC_DUR = 34.4;
function schedule(vu) {
  const k = ((vu ? Math.min(vu, DUR) : DUR) - IN) / (SRC_DUR - IN);
  const map1 = a => IN + a * k;
  return {
    ARR: ARR0.map(map1),
    ARRB: ARRB0.map(map1),
    TR: map1(TR0),
    storyEnd: map1(ARRB0[ARRB0.length - 1]),
  };
}

// ---------- кадр --------------------------------------------------------------------
export function draw(ctx, tAbs, env) {
  tAbs = ((tAbs % DUR) + DUR) % DUR;
  const intro = tAbs < IN;
  const th = TAU * tAbs / DUR;

  const { caps, fromVoice } = captions(env);
  const sc = schedule(env && env.timings ? env.timings.duration : null);

  // текущая фраза и акцент
  let ci = caps.findIndex(c => tAbs >= c.t[0] && tAbs < c.t[1]);
  if (ci < 0) ci = tAbs < caps[0].t[0] ? 0 : caps.length - 1;
  const pi = Math.max(0, ci - 1), a0 = caps[ci].t[0];
  const kc = io(seg(tAbs, a0, a0 + .9));
  const acc = mix(ACC[pi % ACC.length], ACC[ci % ACC.length], sm(seg(tAbs, a0, a0 + .6)));

  // ---- фон
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, FY + FH / 2, 60, W / 2, FY + FH / 2, 1000);
  g.addColorStop(0, rgb(acc, .24)); g.addColorStop(.6, rgb(acc, .06)); g.addColorStop(1, rgb(acc, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const p of DUST) {
    const y = (((p.y - tAbs * H * p.n / DUR) % H) + H) % H, x = p.x + 55 * Math.sin(th * 3) * p.d;
    ctx.fillStyle = `rgba(255,240,215,${.08 + .18 * p.d})`; ctx.fillRect(x, y, p.s * p.d, p.s * p.d);
  }

  // ---- содержимое окна (внутри клипа по окну; камера двигает только его)
  const arr = t => {
    const A = sc.ARR;
    if (t <= A[0]) return 0;
    let c = 0; while (c < A.length && A[c] <= t) c++;
    return (c - 1) + oc(clamp((t - A[c - 1]) / CATCH));
  };
  const arrB = t => {
    const A = sc.ARRB;
    if (t <= A[0]) return 0;
    let c = 0; while (c < A.length && A[c] <= t) c++;
    return (c - 1) + oc(clamp((t - A[c - 1]) / CATCH));
  };
  const m = arr(tAbs), mB = arrB(tAbs);

  ctx.save();
  rr(ctx, FX, FY, FW, FH, 34); ctx.clip();                 // ИСПРАВЛЕНО: клип по окну, не по кадру
  const z = lerp(1, 1.045, io(seg(tAbs, 0, DUR))) * (1 + .012 * Math.sin(th * 4));
  const cx = FX + FW / 2, cy = FY + FH / 2;
  ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-cx, -cy);
  // Дыхание содержимого: раньше было только 6 px по вертикали, и в паузах между сообщениями
  // окно выглядело замершим. Теперь заметнее и по двум осям.
  // Дыхание содержимого. Скорость важнее амплитуды: при 16 px и частоте th*2.4 смещение за 0,1 с
  // было меньше пикселя и в кадре не читалось — замеры показывали 0,35 mean на 26-й секунде.
  ctx.translate(16 * Math.sin(th * 22), 20 * Math.sin(th * 25));

  const clr = tAbs >= sc.TR ? oc(seg(tAbs, sc.TR, sc.TR + .8)) : 0;
  const clA = tAbs >= sc.TR ? 1 - sm(seg(tAbs, sc.TR, sc.TR + .6)) : 1;
  const clY = tAbs >= sc.TR ? oc(seg(tAbs, sc.TR, sc.TR + .7)) * 90 : 0;
  if (tAbs < sc.TR + .8) MSG.forEach((msg, j) => {
    if (tAbs < sc.ARR[j]) return;
    const slot = j - m + CAPN, age = Math.max(0, -slot), born = seg(tAbs - sc.ARR[j], 0, .3);
    const alpha = clamp(1 - age * 1.1) * born * clA;
    if (alpha < .01) return;
    bubble(ctx, msg, slotY(slot) + (SLOT - BH) / 2 - 15 - clY, alpha, age, j, acc);
  });
  MSGB.forEach((msg, j) => {
    if (tAbs < sc.ARRB[j]) return;
    const sum = msg.who === 'sum', k = oc(seg(tAbs - sc.ARRB[j], 0, .8));
    const slot = j - (sum ? Math.max(mB, j + 1) : mB) + CAPN;
    bubble(ctx, msg, slotY(slot) + (SLOT - BH) / 2 - 15 - (sum ? (1 - k) * 420 : 0), seg(tAbs - sc.ARRB[j], 0, .3), 0, j, acc);
  });
  if (tAbs >= sc.TR && tAbs < sc.TR + .8) {                // линия «очистки» старого чата
    const sy = FY + FH * oc(seg(tAbs, sc.TR, sc.TR + .8));
    ctx.strokeStyle = rgb(ACC[6], 1 - seg(tAbs, sc.TR + .4, sc.TR + .8)); ctx.lineWidth = 4;
    ctx.shadowColor = rgb(ACC[6], 1); ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.moveTo(FX + 14, sy); ctx.lineTo(FX + FW - 14, sy); ctx.stroke(); ctx.shadowBlur = 0;
  }
  // Луч чтения: ходит ВНУТРИ окна туда-обратно (треугольная волна). Первая версия шла циклом и
  // уезжала за границы, из-за чего в паузах опять появлялась статика (замер: 0,23 mean на 11-й с).
  const scanH = 190, scanSpan = FH - scanH, scanPh = (tAbs * 430) % (2 * scanSpan);
  const scanY = FY + (scanPh < scanSpan ? scanPh : 2 * scanSpan - scanPh);
  const scanG = ctx.createLinearGradient(0, scanY, 0, scanY + scanH);
  scanG.addColorStop(0, rgb(acc, 0)); scanG.addColorStop(.5, rgb(acc, .28)); scanG.addColorStop(1, rgb(acc, 0));
  ctx.globalAlpha = intro ? 0 : 1;        // во время интро окно не проявилось — луч не показываем
  ctx.fillStyle = scanG; ctx.fillRect(FX, scanY, FW, scanH);
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- экранный слой окна: пунктир «за окном», рамка, подписи, шкала
  const full = tAbs < sc.TR ? clamp(m / CAPN) : (1 - clr) + .25 * sm(seg(tAbs, sc.ARRB[0], sc.ARRB[0] + .5))
    + .2 * sm(seg(tAbs, sc.ARRB[1], sc.ARRB[1] + .5)) + .2 * sm(seg(tAbs, sc.ARRB[2], sc.ARRB[2] + .5));
  const flash = sc.ARR.slice(4).reduce((s, a) => s + (tAbs >= a ? 1 - seg(tAbs - a, 0, .6) : 0), 0)
    + (tAbs >= sc.TR ? 1 - seg(tAbs, sc.TR, sc.TR + .8) : 0);
  const fa = intro ? sm(seg(tAbs, 2.0, IN)) : 1;           // окно проявляется в конце интро
  const gA = intro ? 0 : sm(seg(tAbs, sc.ARR[4] + .6, sc.ARR[4] + 1.2)) * (1 - sm(seg(tAbs, sc.TR - 4.2, sc.TR - 3.7)));

  ctx.globalAlpha = fa;
  // пунктирное сообщение «за окном» — над рамкой, с зазором от хедера
  if (gA > .01) {
    ctx.globalAlpha = gA * fa;
    ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,240,215,.45)';
    rr(ctx, FX + 160, FY - 104, 540, 84, 22); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,240,215,.45)'; ctx.font = `600 34px ${UI}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Меня зовут Аня', FX + 190, FY - 62);
    ctx.font = `700 22px ${UI}`; ctx.fillStyle = rgb(mix(ACC[2], [255, 255, 255], .2), 1);
    ctx.fillText('ЗА ОКНОМ — ИИ ЭТОГО НЕ ВИДИТ', FX + 160, FY - 124);
    ctx.globalAlpha = fa;
  }
  // рамка
  ctx.fillStyle = 'rgba(255,255,255,.035)'; rr(ctx, FX, FY, FW, FH, 34); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = rgb(acc, .6 + .4 * flash); ctx.shadowColor = rgb(acc, 1);
  ctx.shadowBlur = 18 + 30 * flash + 4 * Math.sin(th * 6);        // рамка дышит и в паузах
  rr(ctx, FX, FY, FW, FH, 34); ctx.stroke(); ctx.shadowBlur = 0;
  // подпись на рамке
  ctx.font = `700 24px ${UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lw = ctx.measureText('ОКНО КОНТЕКСТА').width + 48;
  ctx.fillStyle = '#07060c'; rr(ctx, W / 2 - lw / 2, FY - 20, lw, 40, 20); ctx.fill();
  ctx.fillStyle = rgb(acc, 1); ctx.fillText('ОКНО КОНТЕКСТА', W / 2, FY + 1);
  // подпись «новый чат»
  if (tAbs >= sc.TR) {
    ctx.globalAlpha = sm(seg(tAbs, sc.TR + .3, sc.TR + .8)) * fa;
    ctx.font = `700 26px ${UI}`; ctx.fillStyle = rgb(ACC[6], 1);
    ctx.fillText('НОВЫЙ ЧАТ — ОКНО СНОВА ПУСТОЕ', W / 2, FY - 62);
    ctx.globalAlpha = fa;
  }
  // шкала заполнения — тоже экранный слой, поэтому с титрами не сталкивается
  const by = FY + FH + 28;
  ctx.fillStyle = 'rgba(255,240,215,.14)'; rr(ctx, FX, by, FW, 16, 8); ctx.fill();
  ctx.fillStyle = rgb(full >= 1 ? mix(acc, [255, 111, 145], .5) : acc, 1);
  if (full > .01) { rr(ctx, FX, by, Math.max(16, FW * clamp(full)), 16, 8); ctx.fill(); }
  if (flash > .02) { ctx.fillStyle = `rgba(255,255,255,${Math.min(.7, flash * .6)})`; rr(ctx, FX, by, FW, 16, 8); ctx.fill(); }
  ctx.font = `600 26px ${UI}`; ctx.fillStyle = 'rgba(255,238,210,.6)'; ctx.textBaseline = 'middle';
  ctx.textAlign = 'left'; ctx.fillText('окно заполнено', FX, by + 44);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff3d6'; ctx.fillText(Math.round(clamp(full) * 100) + '%', FX + FW, by + 44);
  ctx.globalAlpha = 1;

  // ---- титры, интро, хром
  drawIntro(ctx, tAbs, acc);
  caption(ctx, tAbs, caps, ci, acc);
  chrome(ctx, tAbs, acc, fromVoice);

  const fade = Math.max(1 - seg(tAbs, 0, .5), seg(tAbs, DUR - .5, DUR));
  if (fade > .002) { ctx.globalAlpha = fade; ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

// ---------- пузыри ------------------------------------------------------------------
const MEAS = new Map();
function bubble(ctx, msg, y, alpha, age, j, acc) {
  if (msg.who === 'sum') return summary(ctx, msg, y, alpha);
  ctx.font = `700 40px ${UI}`;
  let tw = MEAS.get(msg.text); if (tw === undefined) { tw = ctx.measureText(msg.text).width; MEAS.set(msg.text, tw); }
  const bw = clamp(tw + 70, 280, 800), you = msg.who === 'you';
  const bx = you ? FX + FW - 30 - bw : FX + 30;
  const cx = bx + bw / 2, cy = y + BH / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx + (j % 2 ? 1 : -1) * age * 70, cy - age * 40); ctx.rotate((j % 2 ? 1 : -1) * age * .25);
  const s = 1 - age * .1; ctx.scale(s, s);
  if (msg.flag === 'hl') { ctx.shadowColor = rgb(ACC[0], 1); ctx.shadowBlur = 36; }
  if (you) ctx.fillStyle = rgb(msg.flag === 'hl' ? ACC[0] : acc, .94);
  else ctx.fillStyle = msg.flag === 'warn' ? 'rgba(255,111,145,.18)' : msg.flag === 'ok' ? 'rgba(130,235,170,.16)' : 'rgba(255,243,214,.10)';
  rr(ctx, -bw / 2, -BH / 2, bw, BH, 28); ctx.fill(); ctx.shadowBlur = 0;
  if (!you) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = msg.flag === 'warn' ? 'rgba(255,111,145,.9)' : msg.flag === 'ok' ? 'rgba(130,235,170,.9)' : 'rgba(255,243,214,.25)';
    rr(ctx, -bw / 2, -BH / 2, bw, BH, 28); ctx.stroke();
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `700 22px ${UI}`; ctx.fillStyle = you ? 'rgba(26,18,6,.6)' : 'rgba(255,238,210,.55)';
  ctx.fillText(you ? 'ТЫ' : 'ИИ', -bw / 2 + 28, -BH / 2 + 32);
  ctx.font = `700 40px ${UI}`; ctx.fillStyle = you ? '#1a1206' : '#fff3d6';
  ctx.fillText(msg.text, -bw / 2 + 28, 14);
  ctx.restore();
}

function summary(ctx, msg, y, alpha) {
  const bw = FW - 60, bx = FX + 30, c = ACC[7];
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.shadowColor = rgb(c, 1); ctx.shadowBlur = 24; ctx.fillStyle = rgb(c, .14);
  rr(ctx, bx, y, bw, BH, 28); ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = 3; ctx.strokeStyle = rgb(c, .9); rr(ctx, bx, y, bw, BH, 28); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `700 22px ${UI}`; ctx.fillStyle = rgb(c, 1); ctx.fillText(msg.title, bx + 28, y + 32);
  ctx.font = `600 34px ${UI}`; ctx.fillStyle = '#fff3d6';
  msg.lines.forEach((l, i) => ctx.fillText(l, bx + 28, y + 76 + i * 44));
  ctx.restore();
}

// ---------- титры -------------------------------------------------------------------
const LAY = new Map();
function layout(ctx, i, caps) {
  if (LAY.has(i)) return LAY.get(i);
  ctx.font = `700 44px ${UI}`;
  const sp = ctx.measureText(' ').width, words = []; let on = false;
  for (const tok of caps[i].text.split(' ')) {
    // ИСПРАВЛЕНО: закрывающая звёздочка ищется в любом месте после первого символа, иначе
    // «*не видит*.» не закрывало выделение и акцент утекал на всю оставшуюся фразу.
    const opens = tok.startsWith('*'), closes = tok.slice(1).includes('*');
    const s = tok.replace(/\*/g, '');
    if (opens) on = true;
    words.push({ s, e: on, w: ctx.measureText(s).width });
    if (closes) on = false;
  }
  const lines = []; let cur = [], cw = 0;
  for (const wd of words) {
    if (cur.length && cw + sp + wd.w > 950) { lines.push({ ws: cur, w: cw }); cur = []; cw = 0; }
    wd.x = cw + (cur.length ? sp : 0); cw = wd.x + wd.w; cur.push(wd);
  }
  lines.push({ ws: cur, w: cw });
  LAY.set(i, lines);
  return lines;
}

function caption(ctx, t, caps, i, acc) {
  const L = layout(ctx, i, caps), [a, b] = caps[i].t;
  const out = 1 - seg(t, b - .3, b);
  // Титры — вне камеры и вне окна: их не трогают ни зум, ни клип.
  ctx.globalCompositeOperation = 'source-over'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  // Кегль 44 и посадка 1380/шаг 60 — под Tektur (он шире прежнего шрифта; при 52 px самая длинная
  // фраза занимала четыре строки и упиралась в шкалу «окно заполнено»).
  ctx.font = `700 44px ${UI}`;
  // Механика как в 006: фраза появляется целиком, непроизнесённые слова стоят тенью (тускло и на
  // 14 px ниже), а по мере речи каждое поднимается и подсвечивается. Пословные границы берём из
  // таймингов; если их нет (автономный режим), раскладываем слова по длительности фразы.
  const words = Array.isArray(caps[i].words) && caps[i].words.length
    ? caps[i].words
    : (() => {
        const n = L.reduce((s, ln) => s + ln.ws.length, 0) || 1;
        const out = [];
        for (let k = 0; k < n; k++) out.push({ start: a + ((b - a) * k) / n, end: a + ((b - a) * (k + 1)) / n });
        return out;
      })();
  const appear = sm(seg(t, a - .25, a + .12));
  let wi = 0;
  L.forEach((ln, li) => {
    const x0 = (W - ln.w) / 2, y = 1380 + li * 60;
    for (const wd of ln.ws) {
      const info = words[wi]; wi++;
      const spoken = info ? t >= info.end : true;
      const active = info ? (t >= info.start && t < info.end) : true;
      const pop = info ? clamp(eob(seg(t, info.start, info.start + .3))) : 1;
      const al = (active || spoken ? 1 : .34) * appear * out;
      if (al < .01) continue;
      ctx.save(); ctx.globalAlpha = al;
      ctx.translate(x0 + wd.x + wd.w / 2, y + (1 - pop) * 14 - (1 - out) * 18);
      ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 14;
      ctx.fillStyle = active ? rgb(acc, 1) : (wd.e ? rgb(acc, 1) : (spoken ? '#fff3d6' : 'rgba(255,243,214,.55)'));
      ctx.fillText(wd.s, 0, 0);
      ctx.restore();
    }
  });
  ctx.globalAlpha = 1;
}

function chrome(ctx, t, acc, fromVoice) {
  const e = sm(seg(t, .3, 1));
  ctx.globalAlpha = e * .9; ctx.fillStyle = rgb(acc, 1);
  ctx.beginPath(); ctx.arc(102, SAFE.top + 30, 7, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,238,210,.55)'; ctx.font = `600 27px ${UI}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('ИИ на практике', 126, SAFE.top + 32);
  const y = H - SAFE.bottom - 8, wd = W - 180;
  ctx.globalAlpha = e * .8; ctx.fillStyle = 'rgba(255,240,210,.16)'; ctx.fillRect(90, y, wd, 5);
  ctx.fillStyle = rgb(acc, 1); ctx.fillRect(90, y, wd * clamp(t / DUR), 5);
  ctx.globalAlpha = 1;
  if (!fromVoice) {   // честная пометка: титры пока встроенные, а не из записи
    ctx.globalAlpha = .5; ctx.font = `600 20px ${UI}`; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,238,210,.5)';
    ctx.fillText('черновик: титры из сцены, запись не подключена', 90, y + 26);
    ctx.globalAlpha = 1;
  }
}

// ---------- интро -------------------------------------------------------------------
function drawIntro(ctx, ta, acc) {
  if (ta >= IN) return;
  ctx.globalCompositeOperation = 'source-over'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = `800 100px ${UI}`;
  const tw = ILINES.map(l => ctx.measureText(l[0]).width), mw = Math.max(...tw);
  const rect = l => ({ x: (W - tw[l]) / 2 - 44, y: ICY + (l - 1) * LH - LH / 2 + 6, w: tw[l] + 88, h: LH - 12 });
  const all = { x: (W - mw) / 2 - 60, y: ICY - LH * 1.5 + 6, w: mw + 120, h: LH * 3 - 12 };
  const fr = { x: FX, y: FY, w: FW, h: FH };
  const mixR = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) });

  let r;
  if (ta < .55) { const gg = oc(seg(ta, .1, .4)), a = rect(0); r = { x: W / 2 - a.w * gg / 2, y: a.y, w: a.w * gg, h: a.h }; }
  else if (ta < 1.0) r = mixR(rect(0), rect(1), eob(seg(ta, .55, .85)));
  else if (ta < 1.45) r = mixR(rect(1), rect(2), eob(seg(ta, 1.0, 1.3)));
  else if (ta < 1.95) r = mixR(rect(2), all, io(seg(ta, 1.45, 1.9)));
  else r = mixR(all, fr, io(seg(ta, 1.95, IN)));

  const A = 1 - sm(seg(ta, 1.95, 2.3));
  const mem = [.45 * sm(seg(ta, .6, .8)) * (1 - sm(seg(ta, 1.05, 1.3))), .45 * sm(seg(ta, 1.05, 1.25)), 0];
  const lensA = sm(seg(ta, .1, .25)) * (1 - sm(seg(ta, 2.1, IN)));
  const col = em => em ? rgb(acc, 1) : '#fff3d6', ly = l => ICY + (l - 1) * LH;

  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,240,215,1)'; ctx.globalAlpha = .2 * A * sm(seg(ta, 0, .2));
  ILINES.forEach(([str], l) => ctx.strokeText(str, W / 2, ly(l)));
  ILINES.forEach(([str, em], l) => {
    if (mem[l] > .01) { ctx.globalAlpha = mem[l] * A; ctx.fillStyle = col(em); ctx.fillText(str, W / 2, ly(l)); }
  });
  if (r.w > 2) {
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.globalAlpha = A; ctx.shadowBlur = 26;
    ILINES.forEach(([str, em], l) => { ctx.shadowColor = em ? rgb(acc, 1) : 'rgba(0,0,0,.6)'; ctx.fillStyle = col(em); ctx.fillText(str, W / 2, ly(l)); });
    ctx.restore();
  }
  ctx.shadowBlur = 0;

  if (lensA > .01 && r.w > 2) {
    ctx.globalAlpha = lensA;
    ctx.fillStyle = rgb(acc, .07); rr(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
    const L = Math.min(44, r.w / 3, r.h / 3);
    ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = rgb(acc, 1); ctx.shadowColor = rgb(acc, 1); ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + L); ctx.lineTo(r.x, r.y); ctx.lineTo(r.x + L, r.y);
    ctx.moveTo(r.x + r.w - L, r.y); ctx.lineTo(r.x + r.w, r.y); ctx.lineTo(r.x + r.w, r.y + L);
    ctx.moveTo(r.x + r.w, r.y + r.h - L); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.lineTo(r.x + r.w - L, r.y + r.h);
    ctx.moveTo(r.x + L, r.y + r.h); ctx.lineTo(r.x, r.y + r.h); ctx.lineTo(r.x, r.y + r.h - L);
    ctx.stroke(); ctx.shadowBlur = 0; ctx.lineCap = 'butt';
    if (ta < 1.95) {
      ctx.lineWidth = 2; ctx.strokeStyle = rgb(acc, .4); const sy = r.y + r.h * ((ta * 2.2) % 1);
      ctx.beginPath(); ctx.moveTo(r.x + 12, sy); ctx.lineTo(r.x + r.w - 12, sy); ctx.stroke();
    }
    // Подпись держим ВЫШЕ линзы с запасом: раньше она прижималась к строке заголовка и на
    // кадре 1,25 с упиралась в «КОНТЕКСТНОЕ».
    const tagA = sm(seg(ta, .25, .45)) * (1 - sm(seg(ta, 1.9, 2.15)));
    if (tagA > .01) {
      ctx.globalAlpha = tagA; ctx.textAlign = 'center'; ctx.font = `700 24px ${UI}`; ctx.fillStyle = rgb(acc, 1);
      ctx.fillText('ИИ ВИДИТ ТОЛЬКО ЭТО', W / 2, ICY - LH * 1.5 - 34);
      ctx.textAlign = 'left';
    }
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'center';
}
