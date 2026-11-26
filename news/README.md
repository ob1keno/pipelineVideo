# ai-reels: конвейер коротких вертикальных видео

Рендер роликов 1080×1920 без браузера: кадры рисует код через Skia, звук собирается локально или через ElevenLabs, финал склеивает ffmpeg. Сценарий, кадры и звук описываются одним JSON-файлом.

## Что внутри

```
tools/          рендер, озвучка, музыка, генераторы картинок, проверки
skill/ig-reel/  движок кадра: утилиты раскладки, 3D-сцена, шрифты
reels/_news/    шаблоны сцен: кадры из источников и призма
reels/001-demo/ демонстрационный ролик, собирается из коробки
pipeline/       сборщик новостей, дайджест, загрузчик картинок
sources/        список фидов и аккаунтов
assets/         шрифты, звуки, спрайты
```

## Установка

Нужны **Node.js 22+** и **ffmpeg** в `PATH`.

```bash
npm install
```

Проверить окружение:

```bash
node tools/env-check.mjs
```

## Первый ролик за минуту

```bash
node tools/render.mjs --scene reels/001-demo/scene.mjs --out out/demo.mp4 --frames jpeg
```

Готовый файл появится в `out/`, рядом можно попросить контактный лист: `--sheet out/demo-sheet.png`.

## Как устроен ролик

Одна папка — один ролик:

```
reels/001-demo/
  script.json    текст, надписи, список кадров, параметры
  scene.mjs      две строки: какая сцена рисует этот ролик
  shots/         картинки и кадры видео
  timings.json   появляется после озвучки
```

`scene.mjs` обычно только подключает готовый шаблон:

```js
export * from '../_news/scene-shots.mjs';   // кадры из источников, караоке, вставка видео
export * from '../_news/scene.mjs';          // призма: грани = фразы
```

## script.json: минимальный пример

```json
{
  "header": "Новости ИИ",
  "verdict": "проверено",
  "ctaQuestion": "А вы как думаете?",
  "ctaLink": "t.me/your_channel",
  "gap": 0.3,
  "bpm": 90,
  "leadIn": 0.4,
  "shots": [
    { "img": "shots/01.jpg", "source": "theverge.com, 23 ноября" },
    { "img": "shots/chart.png", "source": "Yahoo Finance", "fit": true, "clean": true }
  ],
  "lines": [
    { "id": "s01", "text": "Первая фраза.", "card": "КОРОТКАЯ НАДПИСЬ", "shot": 0 },
    { "id": "cta", "text": "А вы как думаете?", "shot": 0 }
  ]
}
```

Поля строки:

| Поле | Что делает |
|---|---|
| `text` | что видно в титрах и что произносит голос |
| `say` | что произносит голос, если отличается. Например, «RSA» в кадре, «эр-эс-эй» в озвучке |
| `card` | крупная надпись на кадре, 1–3 слова |
| `shot` | номер кадра из `shots` |
| `pauseAfter` | пауза после фразы в секундах |

Поля кадра:

| Поле | Что делает |
|---|---|
| `img` | путь к картинке внутри папки ролика |
| `clip` | папка с кадрами видео (jpg по порядку) |
| `mode: "bg"` | видео фоном, вписано целиком, остальное поле заполнено размытием |
| `fit: true` | вписать картинку целиком, не обрезая (логотипы, скриншоты, графики) |
| `clean: true` | не затемнять кадр (для графиков) |
| `source` | строка источника на экране |

Строка с `id: "cta"` — финальный кадр: крупный вопрос и ссылка на канал.

## Звук

**Локальный синтез, офлайн.** Модель скачивается один раз:

```bash
node tools/fetch-model.mjs <url-архива> models/vits-piper-ru_RU-dmitri-medium.tar.bz2
node tools/tts.mjs --model-dir models/vits-piper-ru_RU-dmitri-medium \
  --script reels/001-demo/script.json --out-dir work/001-demo/voice
```

**ElevenLabs.** Ключ в `.env.local` (см. `.env.example`), голос — в `ELEVENLABS_VOICE_ID`:

```bash
node tools/voice-cached.mjs --reel reels/001-demo
```

`voice-cached.mjs` кэширует **каждую фразу отдельно**: правишь одно предложение — платишь за одно. В отчёте видно, сколько фраз взято из кэша.

**Проверка озвучки распознаванием** — ловит случай, когда голос прочитал не то, что в титрах:

```bash
node tools/voice-check.mjs --voice work/001-demo/voice/voice.wav --script reels/001-demo/script.json
```

**Музыка** генерируется локально, без сэмплов и лицензий:

```bash
node tools/music.mjs --out work/001-demo/music.wav --duration 26 --bpm 90
```

## Полный цикл

```bash
# 1. голос (кеш по фразам)
node tools/voice-cached.mjs --reel reels/001-demo

# 2. музыка под фактическую длительность
node tools/music.mjs --out work/001-demo/music.wav --duration 27 --bpm 90

# 3. рендер
node tools/render.mjs --scene reels/001-demo/scene.mjs --out out/001-demo.mp4 \
  --voice work/001-demo/voice-el/voice.wav \
  --music work/001-demo/music.wav \
  --timings work/001-demo/voice-el/timings.json \
  --sheet out/001-demo-sheet.png --crf 19 --preset slow --frames jpeg
```

**Всегда указывайте `--frames jpeg` для сцен с фотографиями и видео.** С PNG-кадрами тот же ролик собирается в десять раз дольше.

## Генераторы картинок

Не нужно искать сток, если картинку можно объяснить схемой.

```bash
node tools/chart.mjs --data data.json --out shots/chart.png --label NVDA \
  --marks "2026-11-12:ушёл,2026-11-20:минимум,2026-11-23:вернулся"

node tools/codewall.mjs --out shots/code.jpg --seed 11 [--curse]

node tools/scheme.mjs --kind pnp  --out shots/scheme.png
node tools/scheme.mjs --kind lock --out shots/lock.png
```

## Проверки

| Инструмент | Зачем |
|---|---|
| `tools/voice-check.mjs` | сверить, что голос произнёс именно тот текст |
| `tools/imgdiff.mjs` | убедиться, что картинка не стоит на месте |
| `tools/accent-check.mjs` | контраст акцента на кадре |
| `tools/still.mjs` | один кадр для проверки: `--at 12.5`, обложка: `--at -1` |
| `--sheet` у рендера | контактный лист: ошибки видны только на нём |

## Производство новостей

```bash
cd pipeline
pip install -r requirements.txt
python daily_digest.py --hours 30 --top 25          # кандидаты в output/digest/
python fetch_shots.py --out ../reels/001/shots <url> <url>
```

Дайджест собирает и ранжирует, но отбор тем остаётся за человеком.

## Требования и ограничения

- **Кадры рисует код.** Сцену пишут один раз, дальше меняется только `script.json`.
- **Браузер не используется** — скриншоты страниц снять нельзя, картинки берутся из `og:image` публикаций.
- **Шрифты.** По умолчанию берутся системные: Segoe UI, Segoe UI Black, Consolas. На Linux и macOS поставьте Liberation или DejaVu, либо подключите свои через `render.mjs --fonts <папка>`.
- **Громкость** нормализуется до −14 LUFS, пик −1,5 dBFS, цвет — bt709.

## Лицензия

Код — MIT, см. `LICENSE`. Шрифты и звуки в `assets/` распространяются по своим лицензиям, проверьте их перед публичным использованием.
