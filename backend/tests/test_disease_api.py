"""Disease endpoints with the MOCK model (self-contained app, in-memory DB)."""
import os
from io import BytesIO

os.environ.setdefault("AGRONEX_JWT_SECRET", "test-secret-test-secret-test-secret")

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.db import Base, get_db
from app.envelope import install_handlers
from app.routers import disease
from app.security import hash_password, make_token
from app.services import crop_model, disease_model, model_registry


def _png(color=(40, 160, 60), size=(300, 200)) -> bytes:
    b = BytesIO()
    Image.new("RGB", size, color).save(b, "PNG")
    return b.getvalue()


@pytest.fixture()
def ctx():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as s:
        u1 = models.User(name="A", phone="1111111111", password_hash=hash_password("x"))
        u2 = models.User(name="B", phone="2222222222", password_hash=hash_password("x"))
        s.add_all([u1, u2])
        s.commit()
        h1 = {"Authorization": "Bearer " + make_token(u1)}
        h2 = {"Authorization": "Bearer " + make_token(u2)}
        farm = models.Farm(owner_id=u2.id, name="f", lat=1.0, lon=1.0, area_acres=1.0)
        s.add(farm)
        s.commit()
        farm_id = farm.id
    app = FastAPI()
    install_handlers(app)
    app.include_router(disease.router)

    def _db():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = _db
    saved = dict(model_registry._state)
    model_registry.set_models(disease=disease_model.MockDiseaseModel(), crop=crop_model.MockCropModel())
    yield TestClient(app), h1, h2, farm_id
    model_registry._state.clear()
    model_registry._state.update(saved)


def _post(client, headers, data=None, content=None, name="leaf.png", ctype="image/png", **kw):
    return client.post("/api/disease/predict", headers=headers,
                       files={"image": (name, content if content is not None else _png(), ctype)}, data=data or {}, **kw)


def test_requires_auth(ctx):
    client, *_ = ctx
    assert _post(client, {}).status_code == 401


def test_predict_shape_and_sample_flag(ctx):
    client, h1, *_ = ctx
    r = _post(client, h1, {"cropHint": "tomato"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ok"] and body["meta"]["isSample"] is True
    d = body["data"]
    assert d["model"]["isMock"] is True and d["model"]["mockReason"]
    assert len(d["topK"]) == 3
    p = [t["probability"] for t in d["topK"]]
    assert p == sorted(p, reverse=True) and 0.45 <= p[0] <= 0.80
    assert {"classLabel", "cropKey", "diseaseKey", "isHealthy", "probability"} <= set(d["topK"][0])
    assert d["topK"][0]["cropKey"] == "tomato"  # mock favours the hinted crop
    assert d["uncertainty"]["level"] in ("medium", "high")  # website scale: high = very uncertain
    assert all({"code", "text"} <= set(e) for e in d["explanation"]) and any(e["code"] == "mock_model" for e in d["explanation"])
    assert set(d["advice"]) == {"confirmSteps", "organic", "chemical", "prevention"}
    assert d["imageThumb"].startswith("data:image/jpeg;base64,") and "sample result" in d["disclaimer"].lower()


def test_same_bytes_same_output(ctx):
    client, h1, *_ = ctx
    a = _post(client, h1, {"cropHint": "potato"}).json()["data"]
    b = _post(client, h1, {"cropHint": "potato"}).json()["data"]
    for k in ("topK", "uncertainty", "explanation", "advice", "cropHint"):
        assert a[k] == b[k]
    c = _post(client, h1, {"cropHint": "potato"}, content=_png((200, 10, 10))).json()["data"]
    assert c["topK"] != a["topK"]


def test_topk_param(ctx):
    client, h1, *_ = ctx
    assert len(_post(client, h1, {"topK": "5"}).json()["data"]["topK"]) == 5
    assert len(_post(client, h1, params={"topK": 2}).json()["data"]["topK"]) == 2


def test_txt_upload_rejected(ctx):
    client, h1, *_ = ctx
    r = _post(client, h1, content=b"hello", name="a.txt", ctype="text/plain")
    assert r.status_code == 422
    e = r.json()["error"]
    assert e["code"] == "VALIDATION" and e["field"] == "image"


def test_corrupt_image_and_fake_content_type(ctx):
    client, h1, *_ = ctx
    r = _post(client, h1, content=b"not really a png", name="a.png", ctype="image/png")
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION"
    assert _post(client, h1, content=b"", ctype="image/png").status_code == 422


def test_too_large(ctx):
    client, h1, *_ = ctx
    r = _post(client, h1, content=_png() + b"\0" * (5 * 1024 * 1024 + 10))
    assert r.status_code == 422 and r.json()["error"]["field"] == "image"


def test_missing_image_field(ctx):
    client, h1, *_ = ctx
    r = client.post("/api/disease/predict", headers=h1, data={"cropHint": "tomato"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION"


def test_history_owner_scoped_and_thumbnail_only(ctx):
    client, h1, h2, farm_id = ctx
    _post(client, h1, {"cropHint": "tomato"})
    _post(client, h1, {"cropHint": "potato"})
    _post(client, h2, {"farmId": farm_id})
    mine = client.get("/api/disease/history", headers=h1).json()
    theirs = client.get("/api/disease/history", headers=h2).json()
    assert len(mine["data"]) == 2 and len(theirs["data"]) == 1
    assert mine["meta"]["isSample"] is True
    assert len(mine["data"][0]["imageThumb"]) < 20_000  # thumbnail, not the full image
    assert client.get("/api/disease/history", headers=h2, params={"farmId": farm_id}).json()["data"][0]["id"] == theirs["data"][0]["id"]
    assert client.get("/api/disease/history").status_code == 401


def test_farm_must_belong_to_user(ctx):
    client, h1, _, farm_id = ctx
    r = _post(client, h1, {"farmId": farm_id})
    assert r.status_code == 404 and r.json()["error"]["code"] == "NOT_FOUND"
