# Конвейер вертикальных роликов YOUR_BRAND

Код, который рисует ролики 1080×1920: кадры считаются кодом, музыка синтезируется,
сборка через ffmpeg. Никаких облачных генераторов картинок, никакого Remotion.

**Что умеет:**

- пиксель-арт на сетке 270×480 с увеличением ×4 без сглаживания
- палитра PICO-8, чёрная обводка, дизеринг вместо градиентов
- маскоты: 5 плоских (ASCII-карты) + воксельный движок (DDA-рейкастинг, поворот 360°)
- ASCII-жидкость: симуляция в реальном времени, 60 fps
- 15 фонов, волны из гравюры Хокусая, переходы дизерингом
- офлайн-озвучка (sherpa-onnx) или ElevenLabs через прокси с кэшем по фразе
- музыка: пси-транс, техно-дарк, тёмный эмбиент — синтез в чистом Node
- 13 звуковых эффектов + миксер по cue-листу

---

## Быстрый старт

```bash
npm install
node tools/render.mjs --scene reels/045-voxel/scene.mjs \
  --fonts assets/fonts --out test.mp4 --stills 5
```

Смотри `test-still-5.png` — если появился кадр, всё работает.

**Требования:** Node 22+, ffmpeg в `PATH`.

---

## Структура

| Папка | Что |
|---|---|
| `tools/` | 53 скрипта: рендер, музыка, голос, маскоты, графика |
| `design-kits/mascot-alt/` | кит маскотов: 5 плоских PICO-8 + воксельный движок |
| `reels/` | 12 примеров + 4 шаблона для новых сцен |
| `assets/fonts/` | шрифты |
| `docs/` | рецепты |

### Документы

| Файл | Что |
|---|---|
| [DESIGN-KIT.md](DESIGN-KIT.md) | правила, токены, компоненты, фоны, воксельный API |
| [RULES.md](RULES.md) | жёсткие правила канала: шрифт, размеры, палитра |
| [MUSIC.md](MUSIC.md) | генераторы музыки, BPM, LUFS |
| [TOOLS.md](TOOLS.md) | все скрипты с флагами |
| [MASCOTS.md](MASCOTS.md) | каталог маскотов |
| [VOICE-RULES.md](VOICE-RULES.md) | кэш ElevenLabs, слои озвучки |
| [HANDOFF.md](HANDOFF.md) | подробная инструкция запуска |
| [INVENTORY.md](INVENTORY.md) | что где лежит |
| [TOPICS.md](TOPICS.md) | банк тем |
| [TEXTS.md](TEXTS.md) | тексты роликов |

---

## Команды

```bash
# новый ролик из шаблона
node tools/new-reel.mjs 066-tema "Название"

# озвучка (офлайн, нужна модель)
node tools/tts.mjs --model-dir models/vits-piper-ru_RU-dmitri-medium \
  --script reels/066-tema/script.json --out-dir work/066/voice

# озвучка (ElevenLabs, нужен .env.local)
node tools/eleven.mjs --script reels/066-tema/script.json --out-dir work/066/el

# музыка
node tools/music-techno.mjs --out work/066/music.wav --duration 12 --bpm 142
node tools/music-ambient-dark.mjs --out work/066/amb.wav --duration 14 --bpm 44

# рендер полного ролика
node tools/render.mjs --scene reels/066-tema/scene.mjs --fonts assets/fonts \
  --out out/066.mp4 --voice work/066/voice.wav --music work/066/music.wav

# контрольные кадры (быстро)
node tools/render.mjs --scene reels/066-tema/scene.mjs --fonts assets/fonts \
  --out work/chk.mp4 --from 0 --to 0.05 --stills 2,8,15,22

# каталог маскотов
node tools/mascot-catalog.mjs --out out/catalog.png
```

---

## Как устроена сцена

Сцена — модуль с одной функцией `draw(ctx, t)`. Кадр — **чистая функция от времени**:
любой кадр можно отрендерить отдельно, порядок не важен.

```js
export const meta = { W: 1080, H: 1920, FPS: 60, DURATION: 12 };

export function draw(ctx, t, env) {
  // t — секунды, env — окружение рендера
}

export const events = (d) => [
  { t: 2.0, type: 'hit' },
  { t: 5.0, type: 'pulse' },
];
```

`events` — звуковые метки, по ним собирается музыка и эффекты.

---

## Чего в репозитории нет

- `.env.local` — **секреты**: ключ ElevenLabs, прокси, voice id. Создаётся вручную.
- `models/` — 639 МБ, качается `node tools/fetch-model.mjs`
- `out/` — готовые ролики
- `work/` — временные файлы

---

## Лицензия

MIT — см. [LICENSE](LICENSE).
Шрифт Press Start 2P — OFL. Гравюра Хокусая — public domain.
