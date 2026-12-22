"""Open-Meteo forecast with a 30-minute in-memory cache and a bundled sample fallback."""
import time
from datetime import datetime, timezone

import httpx

from . import agronomy

OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL = 30 * 60
RETRY_AFTER = 60  # after a failure, use the sample for a minute instead of making every page wait for the timeout
_failed: dict[tuple[float, float], float] = {}
_cache: dict[tuple[float, float], tuple[float, dict]] = {}


def _normalise(js: dict, lat: float, lon: float) -> dict:
    d, c = js["daily"], js["current"]
    n = len(d["time"])

    def col(k, i):
        v = d.get(k, [None] * n)[i]
        return v

    daily = [{
        "date": d["time"][i], "tmax": col("temperature_2m_max", i), "tmin": col("temperature_2m_min", i),
        "rainMm": col("precipitation_sum", i) or 0, "rainProbPct": col("precipitation_probability_max", i),
        "et0Mm": col("et0_fao_evapotranspiration", i), "windMaxKmh": col("wind_speed_10m_max", i),
        "code": col("weather_code", i),
    } for i in range(n)]
    return {
        "location": {"lat": lat, "lon": lon, "tz": js.get("timezone", "UTC")},
        "current": {"temp": c.get("temperature_2m"), "humidity": c.get("relative_humidity_2m"),
                    "windKmh": c.get("wind_speed_10m"), "code": c.get("weather_code"),
                    "isDay": bool(c.get("is_day", 1))},
        "daily": daily, "fetchedAt": datetime.now(timezone.utc).isoformat(), "source": "remote",
    }


def _sample(lat: float, lon: float) -> dict:
    w = agronomy.fallback_weather(lat, lon)
    w["location"]["lat"], w["location"]["lon"] = lat, lon
    return w


def get_weather(lat: float, lon: float) -> dict:
    """Returns a Weather dict; its 'source' is 'remote' (live/cached) or 'fallback'. Never raises."""
    key = (round(lat, 2), round(lon, 2))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]
    if time.time() - _failed.get(key, 0) < RETRY_AFTER:
        return _sample(lat, lon)
    params = {
        "latitude": lat, "longitude": lon,
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,"
                 "et0_fao_evapotranspiration,wind_speed_10m_max,weather_code",
        "timezone": "auto", "forecast_days": 7,
    }
    try:
        r = httpx.get(OPEN_METEO, params=params, timeout=5.0)
        r.raise_for_status()
        w = _normalise(r.json(), lat, lon)
        if not w["daily"]:
            raise ValueError("empty forecast")
    except Exception:
        _failed[key] = time.time()
        return _sample(lat, lon)
    _failed.pop(key, None)
    _cache[key] = (time.time(), w)
    return w


def clear_cache() -> None:
    _cache.clear()
    _failed.clear()
