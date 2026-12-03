import httpx

from app.services import weather as svc


class FakeResp:
    def raise_for_status(self):
        pass

    def json(self):
        return {"timezone": "Asia/Kolkata",
                "current": {"temperature_2m": 30, "relative_humidity_2m": 50, "wind_speed_10m": 8, "weather_code": 1,
                            "is_day": 1},
                "daily": {"time": ["2026-03-01", "2026-03-02"], "temperature_2m_max": [33, 34],
                          "temperature_2m_min": [20, 21], "precipitation_sum": [0, 4],
                          "precipitation_probability_max": [5, 40], "et0_fao_evapotranspiration": [5.1, 5.3],
                          "wind_speed_10m_max": [10, 12], "weather_code": [1, 2]}}


def test_forecast_needs_no_auth_and_falls_back(client):
    r = client.get("/api/weather/forecast", params={"lat": 18.5, "lon": 74.0})
    assert r.status_code == 200
    j = r.json()
    assert j["meta"]["source"] == "fallback" and j["meta"]["isSample"] is True
    assert j["data"]["source"] == "fallback" and len(j["data"]["daily"]) == 7
    assert j["data"]["location"]["lat"] == 18.5
    assert {"date", "tmax", "tmin", "rainMm", "rainProbPct", "et0Mm", "windMaxKmh", "code"} <= set(j["data"]["daily"][0])


def test_remote_success_and_cache(client, monkeypatch):
    calls = []

    def fake_get(*a, **k):
        calls.append(k.get("timeout"))
        return FakeResp()

    monkeypatch.setattr(svc.httpx, "get", fake_get)
    for lat in (18.501, 18.502):  # same rounded cache key
        r = client.get("/api/weather/forecast", params={"lat": lat, "lon": 74.0})
        assert r.json()["meta"]["source"] == "remote"
    assert r.json()["data"]["daily"][1]["rainMm"] == 4
    assert len(calls) == 1 and calls[0] == 5.0


def test_http_error_status_falls_back(client, monkeypatch):
    def bad(*a, **k):
        raise httpx.HTTPError("500")

    monkeypatch.setattr(svc.httpx, "get", bad)
    assert client.get("/api/weather/forecast", params={"lat": 1, "lon": 1}).json()["meta"]["source"] == "fallback"


def test_lat_lon_validated(client):
    for params in ({"lat": 91, "lon": 0}, {"lat": 0, "lon": 181}, {"lat": "x", "lon": 0}, {"lon": 0}):
        r = client.get("/api/weather/forecast", params=params)
        assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION"
