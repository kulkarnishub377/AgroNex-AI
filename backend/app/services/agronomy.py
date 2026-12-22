"""Loads the generated agronomy data (backend/app/data/*.json, exported from js/data by scripts/export_agronomy.js)."""
import json
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _load(name: str):
    with open(DATA_DIR / name, encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def crops() -> dict:
    return _load("crops.json")


@lru_cache(maxsize=1)
def soils() -> dict:
    return _load("soils.json")


@lru_cache(maxsize=1)
def knowledge() -> list:
    return _load("knowledge.json")


@lru_cache(maxsize=1)
def calendars() -> dict:
    return _load("calendars.json")


@lru_cache(maxsize=1)
def diseases() -> dict:
    return _load("diseases.json")


@lru_cache(maxsize=1)
def _weather_raw() -> dict:
    return _load("weather_fallback.json")


def fallback_weather(lat: float | None = None, lon: float | None = None) -> dict:
    """Weather-shaped sample data, dates re-based to today. Always source='fallback'."""
    raw = _weather_raw()
    today = date.today()
    daily = []
    for d in raw["daily"]:
        row = {k: v for k, v in d.items() if k != "dayOffset"}
        row["date"] = (today + timedelta(days=d["dayOffset"])).isoformat()
        daily.append(row)
    loc = dict(raw["location"])
    return {"location": loc, "current": dict(raw["current"]), "daily": daily, "fetchedAt": None, "source": "fallback"}
