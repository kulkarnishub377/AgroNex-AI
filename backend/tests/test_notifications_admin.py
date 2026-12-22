from app.services import notifications as svc, weather


def test_notifications_auth_required(client):
    assert client.get("/api/notifications").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401


def test_list_patch_read_all_scoped(client, farmer, other, make_notification):
    a1, a2 = make_notification(farmer, "A1"), make_notification(farmer, "A2")
    b1 = make_notification(other, "B1")
    r = client.get("/api/notifications", headers=farmer.headers).json()["data"]
    assert sorted(n["title"] for n in r) == ["A1", "A2"] and not any(n["read"] for n in r)
    assert client.patch(f"/api/notifications/{b1}", json={"read": True}, headers=farmer.headers).status_code == 404
    assert client.patch("/api/notifications/zzz", json={"read": True}, headers=farmer.headers).status_code == 404
    p = client.patch(f"/api/notifications/{a1}", json={"read": True}, headers=farmer.headers)
    assert p.status_code == 200 and p.json()["data"]["read"] is True
    ra = client.post("/api/notifications/read-all", headers=farmer.headers)
    assert ra.json()["data"]["updated"] == 1
    assert all(n["read"] for n in client.get("/api/notifications", headers=farmer.headers).json()["data"])
    # other user's notification untouched
    assert client.get("/api/notifications", headers=other.headers).json()["data"][0]["read"] is False


def test_admin_requires_admin(client, farmer, admin):
    assert client.get("/api/admin/stats").status_code == 401
    assert client.get("/api/admin/stats", headers=farmer.headers).status_code == 403
    assert client.get("/api/admin/users", headers=farmer.headers).status_code == 403


def test_admin_stats_and_users(client, farmer, admin, make_farm):
    make_farm(farmer, crop="tomato")
    s = client.get("/api/admin/stats", headers=admin.headers).json()["data"]
    assert s["users"] == 2 and s["farms"] == 1 and s["crops"] == 1
    assert s["languages"] == {"en": 2} and s["sampleOnly"] is False
    assert s["cropsByArea"][0]["cropKey"] == "tomato" and s["predictionsByDay"] == [] and s["topDiseases"] == []
    u = client.get("/api/admin/users", headers=admin.headers).json()["data"]
    assert len(u) == 2 and "password_hash" not in u[0] and "passwordHash" not in u[0]


def _live_weather(monkeypatch, **day):
    from datetime import date, timedelta
    base = {"rainMm": 0, "rainProbPct": 0, "tmax": 34, "tmin": 22, "et0Mm": 6.5, "windMaxKmh": 8, "code": 0, **day}
    wx = {"location": {}, "current": {"humidity": 40, "windKmh": 5}, "source": "remote", "fetchedAt": None,
          "daily": [{**base, "date": (date.today() + timedelta(days=i)).isoformat()} for i in range(7)]}
    monkeypatch.setattr(weather, "get_weather", lambda lat, lon: wx)


def _list(client, who):
    svc.clear_cache()
    return client.get("/api/notifications", headers=who.headers).json()["data"]


def test_notifications_from_tasks_once(client, farmer, other, make_farm):
    fid, cid = make_farm(farmer)
    first = _list(client, farmer)
    assert first and {n["type"] for n in first} == {"task"}  # offline sample weather is never announced
    assert all(n["payload"]["taskTitle"]["mr"] and n["link"].startswith("#/calendar") for n in first)
    assert len(_list(client, farmer)) == len(first)  # looking again adds nothing
    assert _list(client, other) == []


def test_notifications_from_live_weather(client, farmer, make_farm, monkeypatch):
    fid, cid = make_farm(farmer)
    client.patch(f"/api/farms/{fid}/crops/{cid}", json={"soilMoisturePct": 23}, headers=farmer.headers)
    _live_weather(monkeypatch, tmax=41)
    by_type = {}
    for n in _list(client, farmer):
        by_type.setdefault(n["type"], []).append(n)
    n = by_type["irrigation"][0]
    assert n["payload"]["titleKey"] == "dec.title.irrigate" and n["payload"]["item"]["code"] == "deficit_at_limit"
    assert client.patch(f"/api/notifications/{n['id']}", json={"read": True}, headers=farmer.headers).json()["data"]["read"]


def test_admin_scan_charts(client, farmer, admin, db_session_factory):
    from datetime import datetime, timedelta, timezone
    from app.models import DiseaseRecord
    now = datetime.now(timezone.utc)
    with db_session_factory() as db:
        for days, label, healthy in ((0, "Tomato___Late_blight", False), (0, "Tomato___healthy", True), (3, "Tomato___Late_blight", False), (40, "Potato___Early_blight", False)):
            db.add(DiseaseRecord(user_id=farmer.id, created_at=now - timedelta(days=days),
                                 payload={"topK": [{"classLabel": label, "isHealthy": healthy, "probability": 0.8}]}))
        db.commit()
    s = client.get("/api/admin/stats", headers=admin.headers).json()["data"]
    counts = [d["count"] for d in s["predictionsByDay"]]
    assert len(counts) == 14 and counts[-1] == 2 and counts[-4] == 1 and sum(counts) == 3
    assert s["topDiseases"] == [{"classLabel": "Tomato___Late_blight", "count": 2}, {"classLabel": "Potato___Early_blight", "count": 1}]
