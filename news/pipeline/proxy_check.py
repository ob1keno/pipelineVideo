#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Проверка прокси перед тем, как строить на нём пайплайн.

Отвечает на четыре вопроса:
  1. Прокси вообще работает и какой у него выходной IP?
  2. Прокси не врёт про страну? (важно: из РФ YouTube/IG/TikTok не открываются)
  3. Достаёт ли он до YouTube, Instagram, TikTok, X — по отдельности?
  4. Работает ли через него автопоиск роликов (yt-dlp)?

Запуск:
    python proxy_check.py --proxy "http://user:pass@host:port"
    python proxy_check.py --proxy "socks5h://user:pass@host:port"
    python proxy_check.py                       # возьмёт AI_MEDIA_PROXY из окружения
    python proxy_check.py --no-search           # без теста yt-dlp, только доступность

Пароль в выводе не печатается.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent
TIMEOUT = 20

TARGETS = [
    ("YouTube", "https://www.youtube.com/"),
    ("Instagram", "https://www.instagram.com/"),
    ("TikTok", "https://www.tiktok.com/"),
    ("X", "https://x.com/"),
    ("OpenAI", "https://openai.com/"),
    ("Telegram API", "https://api.telegram.org/"),
]

GEO_URLS = [
    "https://ipinfo.io/json",
    "https://ipapi.co/json/",
]

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36"


def redact(proxy: str) -> str:
    """Скрывает логин/пароль, оставляя схему, хост и порт."""
    try:
        parts = urlsplit(proxy)
        if not parts.hostname:
            return proxy
        netloc = parts.hostname if parts.port is None else f"{parts.hostname}:{parts.port}"
        if parts.username:
            netloc = f"***:***@{netloc}"
        return urlunsplit((parts.scheme, netloc, parts.path, "", ""))
    except Exception:
        return "***"


def normalize(proxy: str) -> str:
    if "://" not in proxy:
        proxy = "http://" + proxy
    # socks5:// в requests не резолвит DNS на стороне прокси, socks5h:// — резолвит.
    # Для обхода блокировок почти всегда нужен именно socks5h.
    if proxy.startswith("socks5://"):
        proxy = "socks5h://" + proxy[len("socks5://"):]
    return proxy


def check_geo(proxies: dict) -> dict:
    import requests

    for url in GEO_URLS:
        try:
            resp = requests.get(url, proxies=proxies, timeout=TIMEOUT, headers={"User-Agent": UA})
            if resp.status_code == 200:
                data = resp.json()
                return {
                    "ip": data.get("ip") or data.get("query") or "?",
                    "country": data.get("country") or data.get("country_code") or "?",
                    "city": data.get("city") or "",
                    "org": (data.get("org") or data.get("asn") or data.get("isp") or "").strip(),
                }
        except Exception:
            continue
    return {}


def check_target(proxies: dict, name: str, url: str) -> tuple[str, str]:
    import requests

    started = time.time()
    try:
        resp = requests.get(url, proxies=proxies, timeout=TIMEOUT, headers={"User-Agent": UA})
        elapsed = time.time() - started
        if resp.status_code >= 400:
            return f"HTTP {resp.status_code}", f"{elapsed:.1f}s"
        if len(resp.content) < 800:
            return f"подозрительно мало ({len(resp.content)} B)", f"{elapsed:.1f}s"
        return f"OK {resp.status_code}", f"{elapsed:.1f}s · {len(resp.content) // 1024} KB"
    except Exception as exc:
        return f"FAIL {type(exc).__name__}", str(exc)[:60]


def check_search(proxy: str) -> tuple[bool, str]:
    try:
        import yt_dlp
    except ImportError:
        return False, "yt-dlp не установлен: python -m pip install yt-dlp"

    class Silent:
        def debug(self, m): pass
        def info(self, m): pass
        def warning(self, m): pass
        def error(self, m): pass

    opts = {"quiet": True, "no_warnings": True, "extract_flat": True,
            "socket_timeout": 25, "playlistend": 5, "logger": Silent(), "proxy": proxy}
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info("ytsearch5:нейросети новости", download=False)
        entries = [e for e in (info.get("entries") or []) if e]
    except Exception as exc:
        return False, f"{type(exc).__name__}: {str(exc)[:120]}"
    if not entries:
        return False, "поиск вернул 0 результатов"
    sample = "; ".join(f"{(e.get('title') or '')[:40]}" for e in entries[:3])
    return True, f"{len(entries)} результатов · {sample}"


def main() -> int:
    ap = argparse.ArgumentParser(description="Проверка прокси для пайплайна AI-Media")
    ap.add_argument("--proxy", default=os.environ.get("AI_MEDIA_PROXY", ""))
    ap.add_argument("--no-search", action="store_true")
    ap.add_argument("--json", action="store_true", help="вывести результат в JSON")
    args = ap.parse_args()

    if not args.proxy:
        print("нет прокси. Укажи --proxy \"http://user:pass@host:port\" или задай AI_MEDIA_PROXY")
        return 2

    proxy = normalize(args.proxy)
    proxies = {"http": proxy, "https": proxy}
    result: dict = {"proxy": redact(proxy), "geo": {}, "targets": {}, "search": {}}

    print(f"\nПрокси: {redact(proxy)}")

    geo = check_geo(proxies)
    result["geo"] = geo
    if geo:
        print(f"Выходной IP: {geo['ip']} · {geo['country']} {geo['city']} · {geo['org'][:40]}")
    else:
        print("Выходной IP не определился — прокси, скорее всего, не работает")
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1

    print("\nДоступность:")
    ok_count = 0
    for name, url in TARGETS:
        status, detail = check_target(proxies, name, url)
        result["targets"][name] = {"status": status, "detail": detail}
        if status.startswith("OK"):
            ok_count += 1
        print(f"  {name:<14} {status:<28} {detail}")

    if not args.no_search:
        print("\nАвтопоиск роликов (yt-dlp):")
        ok, detail = check_search(proxy)
        result["search"] = {"ok": ok, "detail": detail}
        print(f"  {'работает' if ok else 'не работает'}: {detail}")

    print("\nВывод:")
    if ok_count >= 4:
        print("  прокси годится. Можно запускать collect.py и formats.py discover.")
    elif ok_count >= 2:
        print("  прокси частично годится: что-то открывается, что-то нет — смотри таблицу выше.")
    else:
        print("  прокси не решает задачу: почти всё недоступно.")

    country = (geo.get("country") or "").upper()
    if country in ("RU", "BY", "IR", "CN", "KP"):
        print(f"  ⚠ выходная страна {country}: платформы, скорее всего, так же закрыты. Нужен выход в EU/US/Asia.")

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if ok_count >= 2 else 1


if __name__ == "__main__":
    raise SystemExit(main())
