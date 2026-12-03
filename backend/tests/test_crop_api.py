"""POST /api/crop/recommend with the MOCK crop model (self-contained app, in-memory DB)."""
import os

os.environ.setdefault("AGRONEX_JWT_SECRET", "test-secret-test-secret-test-secret")

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.db import Base, get_db
from app.envelope import install_handlers
from app.routers import crop
from app.security import hash_password, make_token
from app.services import crop_model, disease_model, model_registry

GOOD = {"N": 90, "P": 42, "K": 43, "temperature": 21, "humidity": 82, "ph": 6.5, "rainfall": 203}


@pytest.fixture()
def ctx():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as s:
        u = models.User(name="A", phone="1111111111", password_hash=hash_password("x"))
        s.add(u)
        s.commit()
        h = {"Authorization": "Bearer " + make_token(u)}
    app = FastAPI()
    install_handlers(app)
    app.include_router(crop.router)

    def _db():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = _db
    saved = dict(model_registry._state)
    model_registry.set_models(disease=disease_model.MockDiseaseModel(), crop=crop_model.MockCropModel())
    yield TestClient(app), h
    model_registry._state.clear()
    model_registry._state.update(saved)


def test_requires_auth(ctx):
    client, _ = ctx
    assert client.post("/api/crop/recommend", json=GOOD).status_code == 401


def test_recommend_mock_shape(ctx):
    client, h = ctx
    r = client.post("/api/crop/recommend", headers=h, json=GOOD)
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["meta"]["isSample"] is True and b["data"]["model"]["isMock"] is True
    ranked = b["data"]["ranked"]
    assert len(ranked) == 5 and ranked[0]["cropKey"] == "rice"
    scores = [x["score"] for x in ranked]
    assert scores == sorted(scores, reverse=True)
    assert ranked[0]["suitability"] in ("good", "fair", "poor")
    assert {"feature", "value", "idealRange", "fit"} <= set(ranked[0]["reasons"][0])
    codes = [c["code"] for c in b["data"]["caveats"]]
    assert "reasons_are_range_comparisons" in codes and "mock_model" in codes
    assert "sample result" in b["data"]["disclaimer"].lower()


@pytest.mark.parametrize("field", ["ph", "N", "P", "K", "rainfall", "humidity"])
def test_negative_rejected_with_field(ctx, field):
    client, h = ctx
    r = client.post("/api/crop/recommend", headers=h, json={**GOOD, field: -1})
    assert r.status_code == 422
    e = r.json()["error"]
    assert e["code"] == "VALIDATION" and e["field"] == field


def test_ph_over_14_and_missing_field(ctx):
    client, h = ctx
    assert client.post("/api/crop/recommend", headers=h, json={**GOOD, "ph": 15}).json()["error"]["field"] == "ph"
    body = {k: v for k, v in GOOD.items() if k != "rainfall"}
    assert client.post("/api/crop/recommend", headers=h, json=body).json()["error"]["field"] == "rainfall"


def test_out_of_range_inputs_warn_not_fail(ctx):
    client, h = ctx
    r = client.post("/api/crop/recommend", headers=h, json={**GOOD, "N": 300, "temperature": 52})
    assert r.status_code == 200
    w = {x["feature"] for x in r.json()["data"]["inputWarnings"]}
    assert w == {"N", "temperature"}
    assert "input_outside_training_range" in [c["code"] for c in r.json()["data"]["caveats"]]


def test_real_model_if_trained(ctx):
    """When models/crop exists the real RandomForest must load and be flagged non-mock."""
    from app.config import MODELS_DIR

    if not (MODELS_DIR / "crop" / "crop_rf.joblib").exists():
        pytest.skip("crop model not trained")
    real = crop_model.load_real(MODELS_DIR)
    model_registry.set_models(crop=real)
    client, h = ctx
    b = client.post("/api/crop/recommend", headers=h, json=GOOD).json()
    assert b["meta"]["isSample"] is False and b["data"]["model"]["isMock"] is False
    assert b["data"]["ranked"][0]["cropKey"] == "rice"
    assert "dataset_accuracy_not_field_accuracy" in [c["code"] for c in b["data"]["caveats"]]
