"""The decision endpoint works from stored data only. The rules themselves are covered by test_parity.py and tests/decision-tests.html."""
from datetime import datetime, timedelta, timezone

import pytest

from app.models import DiseaseRecord


@pytest.fixture()
def ask(client, farmer, make_farm):
    fid, cid = make_farm(farmer)

    def _ask(**extra):
        r = client.post("/api/decision/evaluate", json={"farmId": fid, "cropPlantingId": cid, **extra}, headers=farmer.headers)
        assert r.status_code == 200, r.text
        return r.json()
    _ask.farm_id, _ask.crop_id = fid, cid
    return _ask


def _add_scan(factory, user, farm_id, p, days_ago=0):
    when = datetime.now(timezone.utc) - timedelta(days=days_ago)
    with factory() as db:
        db.add(DiseaseRecord(user_id=user.id, farm_id=farm_id, created_at=when, payload={
            "id": "s1", "createdAt": when.isoformat(), "model": {"name": "m", "isMock": False}, "uncertainty": {"level": "high"},
            "topK": [{"classLabel": "Tomato___Late_blight", "cropKey": "tomato", "isHealthy": False, "probability": p}]}))
        db.commit()


def test_auth_and_ownership(client, farmer, other, make_farm):
    fid, cid = make_farm(farmer)
    body = {"farmId": fid, "cropPlantingId": cid}
    assert client.post("/api/decision", json=body).status_code == 401
    assert client.post("/api/decision", json=body, headers=other.headers).status_code == 404
    assert client.post("/api/decision", json={"farmId": fid, "cropPlantingId": "nope"}, headers=farmer.headers).status_code == 404
    assert client.post("/api/decision", json={"cropPlantingId": cid}, headers=farmer.headers).status_code == 422
    assert client.post("/api/decision", json={"farmId": fid}, headers=farmer.headers).status_code == 200  # first growing crop


def test_report_shape(ask):
    body = ask()
    d = body["data"]
    assert body["meta"]["source"] == "fallback" and d["flags"]["fallbackWeather"] is True
    assert "soilTest" in {m["code"] for m in d["missingInfo"]}
    assert d["recommendations"]
    for rec in d["recommendations"]:
        assert rec["titleKey"].startswith("dec.title.") and rec["evidence"] and rec["confidence"] <= 0.99
        assert all({"code", "text", "params"} <= set(x) for part in ("reasoning", "actions", "caveats") for x in rec[part])


def _disease_rec(body):
    return next((r for r in body["data"]["recommendations"] if r["ruleId"] == "R_DISEASE_CONF"), None)


def test_uses_the_stored_scan_and_ignores_client_claims(ask, farmer, db_session_factory):
    fake = {"topK": [{"classLabel": "Tomato___Late_blight", "probability": 0.99}]}
    assert _disease_rec(ask(latestDisease=fake)) is None
    _add_scan(db_session_factory, farmer, ask.farm_id, 0.9)
    rec = _disease_rec(ask())
    assert rec["priority"] == "high" and rec["state"] == "inspect"
    assert next(e["value"] for e in rec["evidence"] if e["label"] == "Model certainty") == "low"  # low uncertainty


def test_old_scan_is_ignored(ask, farmer, db_session_factory):
    _add_scan(db_session_factory, farmer, ask.farm_id, 0.9, days_ago=20)
    assert _disease_rec(ask()) is None


def test_done_task_leaves_the_advice(ask, client, farmer):
    def due():
        rec = next((r for r in ask()["data"]["recommendations"] if r["ruleId"] == "R_TASKS_DUE"), None)
        return rec["params"]["count"] if rec else 0
    tasks = client.get("/api/calendar", params={"farmId": ask.farm_id}, headers=farmer.headers).json()["data"]["tasks"]
    todo = [t for t in tasks if t["status"] in ("due", "overdue")]
    assert due() == len(todo) > 0
    client.post("/api/calendar/status", headers=farmer.headers,
                json={"farmId": ask.farm_id, "cropPlantingId": ask.crop_id, "taskId": todo[0]["id"], "status": "done"})
    assert due() == len(todo) - 1
