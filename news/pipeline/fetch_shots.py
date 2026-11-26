#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Собирает картинки для формата «кадры из источников».

Берёт страницы статей и вытаскивает иллюстрацию публикации: og:image, twitter:image,
а если их нет — первое достаточно крупное <img> в разметке. Складывает файлы в папку
ролика и печатает готовый блок `shots` для script.json.

Зачем: браузерных скриншотов из песочницы не получить (Chrome не может открыть
именованные каналы), а иллюстрация статьи доступна обычным HTTP-запросом.

Пример:
    python fetch_shots.py --out ..\\..\\ai-reels\\reels\\024-alexa\\shots ^
        https://www.theverge.com/tech/1028587/amazon-alexa-shopping-ai-text-orders ^
        https://techcrunch.com/2026/11/06/after-blocking-muse-amazon-now-lets-users-text-alexa-to-help-them-shop/

Печатает:
    { "img": "shots/01-verge.jpg", "source": "theverge.com, 6 ноября" }
"""

from __future__ import annotations

import argparse
import io
import json
import re
import sys
from datetime import date

MONTHS_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
              "августа", "сентября", "октября", "ноября", "декабря"]
from pathlib import Path
from urllib.parse import urlparse

try:
    import requests
except ImportError:
    print("нужен requests: python -m pip install requests")
    raise SystemExit(2)

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/122.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9,ru;q=0.8",
}

META_PATTERNS = [
    r'<meta[^>]+(?:property|name)=["\']og:image(?::secure_url)?["\'][^>]+content=["\']([^"\']+)',
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']og:image(?::secure_url)?["\']',
    r'<meta[^>]+(?:property|name)=["\']twitter:image["\'][^>]+content=["\']([^"\']+)',
]
IMG_PATTERN = r'<img[^>]+src=["\']([^"\']+\.(?:jpe?g|png|webp)[^"\']*)["\']'


def find_image_url(html: str, base: str) -> str | None:
    for pattern in META_PATTERNS:
        m = re.search(pattern, html, re.I)
        if m:
            return m.group(1)
    # запасной путь: первая картинка в разметке, кроме иконок и трекеров
    for m in re.finditer(IMG_PATTERN, html, re.I):
        url = m.group(1)
        if any(bad in url.lower() for bad in ("icon", "logo", "sprite", "pixel", "avatar", "1x1")):
            continue
        return url
    return None


def absolute(url: str, base: str) -> str:
    if url.startswith("//"):
        return "https:" + url
    if url.startswith("/"):
        p = urlparse(base)
        return f"{p.scheme}://{p.netloc}{url}"
    return url


def image_size(data: bytes) -> tuple[int, int] | None:
    """Размер без сторонних библиотек: читаем заголовок PNG/JPEG."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3):
                h = int.from_bytes(data[i + 5:i + 7], "big")
                w = int.from_bytes(data[i + 7:i + 9], "big")
                return w, h
            seg = int.from_bytes(data[i + 2:i + 4], "big")
            i += 2 + seg
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description="Скачать иллюстрации статей для ролика")
    ap.add_argument("urls", nargs="+", help="ссылки на статьи")
    ap.add_argument("--out", required=True, help="папка ролика, например ..\\reels\\024-alexa\\shots")
    ap.add_argument("--min-width", type=int, default=600, help="не брать картинки уже этого")
    ap.add_argument("--prefix", default="", help="префикс имён файлов")
    args = ap.parse_args()

    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    shots = []
    d = date.today()

    for i, url in enumerate(args.urls, 1):
        host = urlparse(url).netloc.replace("www.", "")
        slug = re.sub(r"[^a-z0-9]+", "-", host.split(".")[0])[:14]
        name = f"{args.prefix}{i:02d}-{slug}.jpg"
        try:
            page = requests.get(url, headers=UA, timeout=25)
            if page.status_code >= 400:
                print(f"  ✗ {host}: HTTP {page.status_code}")
                continue
            img_url = find_image_url(page.text, url)
            if not img_url:
                print(f"  ✗ {host}: картинки в разметке нет")
                continue
            img_url = absolute(img_url, url)
            data = requests.get(img_url, headers=UA, timeout=30).content
            size = image_size(data)
            if size and size[0] < args.min_width:
                print(f"  ✗ {host}: картинка мелкая {size[0]}×{size[1]}")
                continue
            (out / name).write_bytes(data)
            print(f"  ✓ {host:<22} {size[0] if size else '?'}×{size[1] if size else '?'}  {len(data)//1024} КБ  → {name}")
            shots.append({"img": f"shots/{name}", "source": f"{host}, {d.day} {MONTHS_RU[d.month - 1]}"})
        except Exception as exc:
            print(f"  ✗ {host}: {type(exc).__name__}: {str(exc)[:60]}")

    if shots:
        print("\nвставь в script.json:\n")
        print(json.dumps({"shots": shots}, ensure_ascii=False, indent=2))
    return 0 if shots else 1


if __name__ == "__main__":
    raise SystemExit(main())
