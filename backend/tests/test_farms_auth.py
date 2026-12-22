import pytest
from sqlalchemy import create_engine, inspect, text

from app.db import prepare_database
from app.models import AuditLog
from app.services import login_limit

FARM = {"name": "North field", "lat": 19.6, "lon": 74.6, "areaAcres": 2}
CROP = {"cropKey": "tomato", "areaAcres": 1, "sowingDate": "2026-06-01"}


@pytest.fixture()
def farm(client, farmer):
    return client.post("/api/farms", json=FARM, headers=farmer.headers).json()["data"]


@pytest.mark.parametrize("patch,field", [
    ({"name": None}, "name"), ({"lat": None}, "lat"), ({"soilType": None}, "soilType"), ({"village": "x" * 121}, "village"),
    ({"soilTest": {"N": 1, "P": 1, "K": 1, "ph": 7, "testedOn": "yesterday"}}, "soilTest.testedOn")])
def test_bad_farm_patch(client, farmer, farm, patch, field):
    r = client.patch(f"/api/farms/{farm['id']}", json=patch, headers=farmer.headers)
    assert r.status_code == 422 and r.json()["error"]["field"] == field


def test_good_farm_patch(client, farmer, farm):
    url = f"/api/farms/{farm['id']}"
    soil = {"N": 80, "P": 40, "K": 40, "ph": 6.5, "testedOn": "2026-05-01"}
    d = client.patch(url, json={"village": "", "soilTest": soil}, headers=farmer.headers).json()["data"]
    assert d["village"] == "" and d["soilTest"] == soil and d["name"] == FARM["name"]
    assert client.patch(url, json={"soilTest": None}, headers=farmer.headers).json()["data"]["soilTest"] is None


def test_crop_validation(client, farmer, farm):
    url = f"/api/farms/{farm['id']}/crops"
    for bad, field in (({"cropKey": "dragonfruit"}, "cropKey"), ({"sowingDate": "01-06-2026"}, "sowingDate"), ({"areaAcres": 0}, "areaAcres")):
        r = client.post(url, json={**CROP, **bad}, headers=farmer.headers)
        assert r.status_code == 422 and r.json()["error"]["field"] == field
    c = client.post(url, json=CROP, headers=farmer.headers).json()["data"]
    one = f"{url}/{c['id']}"
    assert client.patch(one, json={"cropKey": None}, headers=farmer.headers).status_code == 422
    assert client.patch(one, json={"cropKey": "wheat", "variety": None}, headers=farmer.headers).json()["data"]["cropKey"] == "wheat"


def test_irrigation_from_farm_id_only(client, farmer, other, farm):
    client.post(f"/api/farms/{farm['id']}/crops", json=CROP, headers=farmer.headers)
    r = client.post("/api/irrigation/recommend", json={"farmId": farm["id"]}, headers=farmer.headers)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["today"]["efficiency"] == 0.6  # flood, from the farm record
    assert client.post("/api/irrigation/recommend", json={"farmId": farm["id"]}, headers=other.headers).status_code == 404
    r = client.post("/api/irrigation/recommend", json={"cropKey": "tomato"}, headers=farmer.headers)
    assert r.status_code == 422 and r.json()["error"]["field"] == "sowingDate"


def _login(client, phone, password):
    return client.post("/api/auth/login", json={"phone": phone, "password": password})


def test_register_audit_has_user(client, db_session_factory):
    r = client.post("/api/auth/register", json={"name": "New Farmer", "phone": "9876543210", "password": "secret1"})
    assert r.status_code == 201
    with db_session_factory() as db:
        assert db.query(AuditLog).one().user_id == r.json()["data"]["user"]["id"]


def test_login_limit(client, farmer, other, monkeypatch):
    for _ in range(login_limit.MAX_FAILURES):
        assert _login(client, "9000000001", "wrong").status_code == 401
    r = _login(client, "9000000001", "secret1")
    assert r.status_code == 429 and r.json()["error"]["code"] == "RATE_LIMIT"
    assert _login(client, "9000000002", "secret1").status_code == 200  # other accounts are not affected
    now = login_limit.time.monotonic()
    monkeypatch.setattr(login_limit.time, "monotonic", lambda: now + login_limit.WINDOW_S + 1)
    assert _login(client, "9000000001", "secret1").status_code == 200


def test_success_resets_the_count(client, farmer):
    for _ in range(3):
        for _ in range(login_limit.MAX_FAILURES - 1):
            _login(client, "9000000001", "wrong")
        assert _login(client, "9000000001", "secret1").status_code == 200


def test_published_demo_password_refused_when_demo_is_off(client, make_user, db_session_factory):
    from app.models import User
    from app.security import hash_password
    a = make_user("9999900000", role="admin")
    with db_session_factory() as db:
        db.get(User, a.id).password_hash = hash_password("admin123")
        db.commit()
    assert _login(client, "9999900000", "admin123").status_code == 401  # tests run with AGRONEX_SEED_DEMO=0


def test_old_database_gets_new_columns():
    eng = create_engine("sqlite://")
    with eng.begin() as con:
        con.execute(text("CREATE TABLE notifications (id VARCHAR(32) PRIMARY KEY, user_id VARCHAR(32), title VARCHAR(200), body TEXT, read BOOLEAN, created_at DATETIME)"))
        con.execute(text("INSERT INTO notifications (id, title) VALUES ('n1', 'kept')"))
    prepare_database(eng)
    prepare_database(eng)  # running it again changes nothing
    insp = inspect(eng)
    assert {"type", "dedupe_key", "payload"} <= {c["name"] for c in insp.get_columns("notifications")}
    assert "uq_notification_dedupe" in {i["name"] for i in insp.get_indexes("notifications")}
    with eng.connect() as con:
        assert con.execute(text("SELECT title FROM notifications")).scalar() == "kept"
