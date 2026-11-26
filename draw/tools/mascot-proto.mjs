#!/usr/bin/env node
// Макеты маскота: робот как ведущий канала your_brand.
// Шесть вариантов использования: портрет, ведущий, рой, аватар, эмоции, логотип.
//   node tools/mascot-proto.mjs

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const OUT = 'out/covers';
fs.mkdirSync(OUT, { recursive: true });
for (const dir of ['assets/fonts', 'C:/Windows/Fonts']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(ttf|otf)$/i.test(f)) continue;
    try { GlobalFonts.registerFromPath(path.join(dir, f)); } catch {}
  }
}

const C = {
  black: '#000000', navy: '#1D2B53', plum: '#7E2553',
  white: '#FFF1E8', lime: '#00E436', red: '#FF004D', yellow: '#FFEC27',
};
const PS = '"Press Start 2P",monospace';

const canvas = createCanvas(1240, 1760);
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.fillStyle = '#0b0805';
ctx.fillRect(0, 0, 1240, 1760);

function rect(x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function frame(x, y, w, h, col, th = 4) {
  rect(x, y, w, th, col); rect(x, y + h - th, w, th, col);
  rect(x, y, th, h, col); rect(x + w - th, y, th, h, col);
}
function txt(s, x, y, size, col, align = 'left') {
  ctx.font = `400 ${size}px ${PS}`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}

// ---------- крупный робот ----------
// px = размер «пикселя» маскота. Базис 16×16.
// eyes: open | blink | wide | x  |  mouth: flat | smile | sad | open
// extra: 'hello' | 'think' | null
function mascot(x, y, px, o = {}) {
  const { eyes = 'open', mouth = 'flat', body = C.yellow, tint = C.white, extra = null, ant = C.red } = o;
  const p = (gx, gy, w, h, col) => rect(x + gx * px, y + gy * px, w * px, h * px, col);

  // антенна
  p(7, 0, 2, 1, ant);
  p(7, 1, 2, 1, ant);
  p(6, 2, 4, 1, tint);

  // голова 12×8
  p(2, 3, 12, 8, tint);
  p(2, 3, 12, 1, C.white);
  p(2, 10, 12, 1, C.plum);

  // глаза
  if (eyes === 'blink') {
    p(4, 6, 3, 1, C.navy); p(9, 6, 3, 1, C.navy);
  } else if (eyes === 'wide') {
    p(4, 5, 3, 4, C.navy); p(9, 5, 3, 4, C.navy);
    p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white);
  } else if (eyes === 'x') {
    p(4, 6, 3, 1, C.red); p(5, 5, 1, 3, C.red);
    p(9, 6, 3, 1, C.red); p(10, 5, 1, 3, C.red);
  } else {
    p(4, 5, 3, 3, C.navy); p(9, 5, 3, 3, C.navy);
    p(4, 5, 1, 1, C.white); p(9, 5, 1, 1, C.white);   // блики
  }

  // щёки-индикаторы
  p(3, 8, 1, 1, C.plum); p(12, 8, 1, 1, C.plum);

  // рот
  if (mouth === 'smile') { p(6, 9, 4, 1, C.navy); p(5, 8, 1, 1, C.navy); p(10, 8, 1, 1, C.navy); }
  else if (mouth === 'sad') { p(6, 9, 4, 1, C.red); p(5, 10, 1, 1, C.red); p(10, 10, 1, 1, C.red); }
  else if (mouth === 'open') { p(6, 8, 4, 2, C.navy); }
  else { p(6, 9, 4, 1, C.navy); }

  // корпус
  p(3, 11, 10, 4, body);
  p(3, 11, 10, 1, C.white);
  // «молния» на груди
  p(7, 12, 2, 1, C.black); p(8, 13, 1, 1, C.black);

  // руки
  p(1, 11, 2, 3, body);
  p(13, 11, 2, 3, body);

  // жесты
  if (extra === 'hello') { p(13, 9, 2, 2, body); p(14, 8, 1, 1, tint); }
  if (extra === 'think') { p(13, 9, 2, 1, body); p(13, 8, 1, 1, tint); }

  // ноги
  p(3, 15, 4, 1, C.navy);
  p(9, 15, 4, 1, C.navy);
}

// ---------- 1. ПОРТРЕТ ----------
function box1(x, y, w, h, title, sub) {
  rect(x, y, w, h, C.navy);
  for (let j = 0; j < h; j++) {
    const d = Math.pow(j / h, 1.3);
    ctx.fillStyle = C.plum;
    for (let i = 0; i < w; i++) if ((i + j) % 8 < d * 8) ctx.fillRect(x + i, y + j, 1, 1);
  }
  frame(x, y, w, h, C.white, 4);
  txt(title, x + 16, y + 14, 14, C.yellow);
  txt(sub, x + 16, y + 34, 12, 'rgba(255,244,232,.55)');
}

// 1. крупный портрет
box1(30, 30, 560, 400, '1 · ПОРТРЕТ', 'крупный план для хука');
mascot(160, 110, 20, { eyes: 'open', mouth: 'smile', extra: 'hello' });

// 2. ведущий в кадре с репликой
box1(650, 30, 560, 400, '2 · ВЕДУЩИЙ', 'робот + окно с репликой');
mascot(690, 150, 12, { eyes: 'open', mouth: 'open' });
ctx.fillStyle = C.black; ctx.fillRect(900, 120, 290, 90);
frame(900, 120, 290, 90, C.lime, 4);
txt('Я ПРОВЕРИЛ', 920, 140, 14, C.lime);
txt('И ВОТ ЧТО', 920, 164, 14, C.white);
txt('ПОЛУЧИЛОСЬ', 920, 188, 14, C.white);

// 3. рой
box1(30, 460, 560, 400, '3 · РОЙ (SWARM)', 'главный + мелкие: обыграть your_brand');
mascot(200, 560, 16, { eyes: 'open', mouth: 'smile' });
[[120, 540], [330, 530], [110, 700], [350, 710], [230, 760]].forEach(([mx, my], i) => {
  mascot(mx, my, 7, { eyes: i % 2 ? 'blink' : 'open', mouth: 'flat', ant: i % 2 ? C.lime : C.red });
});
// связи роя
ctx.strokeStyle = 'rgba(255,236,39,.35)';
ctx.lineWidth = 2;
[[120, 540], [330, 530], [110, 700], [350, 710], [230, 760]].forEach(([mx, my]) => {
  ctx.beginPath(); ctx.moveTo(292, 620); ctx.lineTo(mx + 50, my + 50); ctx.stroke();
});

// 4. аватар канала
box1(650, 460, 560, 400, '4 · АВАТАР КАНАЛА', 'круглый, для профиля');
const cx = 930, cy = 620, r = 130;
for (let j = -r; j <= r; j++) {
  const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
  if (w) rect(cx - w, cy + j, w * 2, 1, C.navy);
}
// обводка круга
ctx.strokeStyle = C.yellow; ctx.lineWidth = 6;
ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
mascot(cx - 96, cy - 100, 12, { eyes: 'open', mouth: 'smile', ant: C.yellow });

// 5. эмоции
box1(30, 890, 1180, 300, '5 · ЭМОЦИИ', 'пять состояний для разных тем');
const EMO = [
  ['РАДОСТЬ', { eyes: 'open', mouth: 'smile', extra: 'hello' }, 'сработало'],
  ['ШОК', { eyes: 'wide', mouth: 'open' }, 'ИИ сморозил'],
  ['ЗАДУМАЛСЯ', { eyes: 'blink', mouth: 'flat', extra: 'think' }, 'почему так'],
  ['ОШИБКА', { eyes: 'x', mouth: 'sad', ant: C.red }, 'не сработало'],
  ['ГОВОРИТ', { eyes: 'open', mouth: 'open' }, 'объясняет'],
];
EMO.forEach(([name, o, note], i) => {
  const bx = 70 + i * 225;
  mascot(bx, 990, 9, o);
  txt(name, bx, 1170, 12, C.yellow);
  txt(note, bx, 1188, 10, 'rgba(255,244,232,.5)');
});

// 6. логотип
box1(30, 1220, 1180, 300, '6 · ЛОГОТИП', 'маскот + название канала');
mascot(90, 1290, 10, { eyes: 'open', mouth: 'smile' });
ctx.font = `400 62px ${PS}`;
ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
ctx.fillText('YOURBRAND', 260, 1300);
ctx.font = `400 18px ${PS}`;
ctx.fillStyle = C.yellow;
ctx.fillText('ИИ НА ПРАКТИКЕ', 262, 1382);
// подчёркивание
rect(260, 1412, 420, 4, C.lime);

txt('МАСКОТ КАНАЛА · 6 ВАРИАНТОВ', 620, 1730, 16, 'rgba(255,244,232,.6)');

fs.writeFileSync(path.join(OUT, 'mascot-proto.png'), canvas.toBuffer('image/png'));
console.log('макеты: out/covers/mascot-proto.png');
