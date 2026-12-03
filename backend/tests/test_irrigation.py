import json
import os
import shutil
import subprocess
from datetime import date, timedelta
from pathlib import Path

import pytest

from app.services import agronomy, irrigation

RUNNER = Path(__file__).with_name("js_irrigation_runner.js")
NODE_FALLBACK = r"C:\Users\127460\AppData\Local\ms-playwright-go\1.57.0\node.exe"


def _node():
    for c in (os.environ.get("AGRONEX_NODE"), shutil.which("node"), NODE_FALLBACK):
        if c and Path(c).exists():
            return c
    return None


def js_recommend(req):
    node = _node()
    if not node:
        pytest.skip("node not available for JS parity check")
    p = subprocess.run([node, str(RUNNER)], input=json.dumps(req), capture_output=True, text=True, timeout=60)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout)


def wx(rows, source="remote"):
    base = date(2026, 3, 1)
    return {"source": source, "daily": [
        {"date": (base + timedelta(days=i)).isoformat(), "rainMm": r[0], "rainProbPct": r[1], "et0Mm": r[2]}
        for i, r in enumerate(rows)]}


DRY = wx([(0, 0, 5.5)] * 7)
RAINY = wx([(0, 5, 5.0), (14, 90, 3.0), (6, 60, 3.5), (0, 10, 4.8), (0, 5, 5.0), (2, 30, 5.2), (0, 5, 5.0)])
CASES = [
    {"cropKey": "tomato", "sowingDate": "2026-01-20", "soilType": "black", "areaAcres": 2.5, "soilMoisturePct": 25,
     "weather": DRY},
    {"cropKey": "maize", "sowingDate": "2026-01-05", "soilType": "sandy", "areaAcres": 1, "weather": DRY,
     "lastIrrigationDate": "2026-02-24"},
    {"cropKey": "wheat", "sowingDate": "2025-12-10", "soilType": "loam", "areaAcres": 4, "weather": RAINY},
    {"cropKey": "soybean", "sowingDate": "2026-02-01", "soilType": "red", "areaAcres": 1.2, "weather": RAINY,
     "soilMoisturePct": 12, "fixedIntervalDays": 3, "fixedDepthMm": 25},
    {"cropKey": "rice", "sowingDate": "2026-02-20", "soilType": "clay_loam", "areaAcres": 1, "weather": RAINY,
     "horizonDays": 5},
]


@pytest.mark.parametrize("req", CASES, ids=lambda r: f"{r['cropKey']}-{r['soilType']}")
def test_parity_with_js_engine(req):
    py, js = irrigation.recommend(dict(req)), js_recommend(req)
    for a, b in zip(py["strategies"], js["strategies"]):
        assert a["id"] == b["id"]
        assert a["totalIrrigationMm"] == pytest.approx(b["totalIrrigationMm"], abs=0.05)
        assert a["litres"] == pytest.approx(b["litres"], abs=2)
        assert (a["events"], a["stressDays"]) == (b["events"], b["stressDays"])
        assert a["deepPercolationMm"] == pytest.approx(b["deepPercolationMm"], abs=0.05)
        assert [s["depletionMm"] for s in a["series"]] == pytest.approx([s["depletionMm"] for s in b["series"]], abs=0.05)
    for k in ("decision", "stage", "kc", "etcMmDay", "depletionMm", "tawMm", "rawMm", "depthMm", "nextCheckDate"):
        assert py["today"][k] == js["today"][k], k
    assert py["comparison"] == js["comparison"]
    assert py["missingInputs"] == js["missingInputs"]
    assert [a["code"] for a in py["assumptions"]] == [a["code"] for a in js["assumptions"]]


def test_label_and_shape():
    r = irrigation.recommend(dict(CASES[0]))
    assert r["comparison"]["label"] == "simulated estimate, not measured savings"
    assert [s["id"] for s in r["strategies"]] == ["fixed", "threshold", "weather_aware"]


def test_unknown_crop_and_soil():
    with pytest.raises(irrigation.EngineError) as e:
        irrigation.recommend({**CASES[0], "cropKey": "nope"})
    assert e.value.field == "cropKey"
    with pytest.raises(irrigation.EngineError) as e:
        irrigation.recommend({**CASES[0], "soilType": "nope"})
    assert e.value.field == "soilType"


BODY = {"cropKey": "tomato", "sowingDate": "2026-01-20", "soilType": "black", "areaAcres": 1, "lat": 18.1, "lon": 74.5}


def test_endpoint_requires_auth(client):
    assert client.post("/api/irrigation/recommend", json=BODY).status_code == 401


def test_endpoint_ok_uses_weather_service_fallback(client, farmer):
    r = client.post("/api/irrigation/recommend", json=BODY, headers=farmer.headers)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["ok"] and d["data"]["weatherSource"] == "fallback" and d["meta"]["source"] == "fallback"
    assert d["data"]["comparison"]["label"].startswith("simulated estimate")


def test_endpoint_accepts_supplied_weather(client, farmer):
    r = client.post("/api/irrigation/recommend", json={**BODY, "weather": DRY}, headers=farmer.headers)
    assert r.status_code == 200 and r.json()["data"]["weatherSource"] == "remote"


@pytest.mark.parametrize("patch,field", [({"cropKey": "nope"}, "cropKey"), ({"soilType": "nope"}, "soilType"),
                                         ({"sowingDate": "not-a-date"}, "sowingDate"), ({"lat": 123}, "lat"),
                                         ({"areaAcres": -1}, "areaAcres")])
def test_endpoint_validation(client, farmer, patch, field):
    r = client.post("/api/irrigation/recommend", json={**BODY, **patch}, headers=farmer.headers)
    assert r.status_code == 422
    e = r.json()["error"]
    assert e["code"] == "VALIDATION" and e["field"] == field


def test_data_loaded():
    assert "tomato" in agronomy.crops() and "black" in agronomy.soils() and len(agronomy.knowledge()) >= 6
