import os
import sys
from pathlib import Path

os.environ["AGRONEX_JWT_SECRET"] = "test-secret-not-for-production"
os.environ["AGRONEX_SEED_DEMO"] = "0"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import app.db as appdb  # noqa: E402
import app.main as appmain  # noqa: E402
from app.models import CropPlanting, Farm, Notification, User  # noqa: E402
from app.security import hash_password, make_token  # noqa: E402
from app.services import login_limit, mandi as mandi_svc, notifications as notif_svc, weather as weather_svc  # noqa: E402


@pytest.fixture()
def db_session_factory(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    appdb.Base.metadata.create_all(engine)
    monkeypatch.setattr(appdb, "engine", engine)
    monkeypatch.setattr(appdb, "SessionLocal", Session)

    def _get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    appmain.app.dependency_overrides[appdb.get_db] = _get_db
    yield Session
    appmain.app.dependency_overrides.clear()


@pytest.fixture()
def client(db_session_factory):
    # no `with`: the lifespan (create_all on the real engine, demo seed) must not run
    return TestClient(appmain.app)


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Tests never hit Open-Meteo: httpx.get fails unless a test installs its own fake."""
    for svc in (weather_svc, notif_svc, mandi_svc):
        svc.clear_cache()
    login_limit.clear()

    def boom(*a, **k):
        raise weather_svc.httpx.ConnectError("network disabled in tests")

    monkeypatch.setattr(weather_svc.httpx, "get", boom)
    yield
    weather_svc.clear_cache()


class Actor:
    def __init__(self, user, headers):
        self.user, self.id, self.headers = user, user.id, headers


@pytest.fixture()
def make_user(db_session_factory):
    def _make(phone="9000000001", role="farmer", lang="en"):
        with db_session_factory() as db:
            u = User(name="Test " + phone, phone=phone, password_hash=hash_password("secret1"), role=role,
                     preferred_lang=lang)
            db.add(u)
            db.commit()
            return Actor(u, {"Authorization": f"Bearer {make_token(u)}"})
    return _make


@pytest.fixture()
def farmer(make_user):
    return make_user("9000000001")


@pytest.fixture()
def other(make_user):
    return make_user("9000000002")


@pytest.fixture()
def admin(make_user):
    return make_user("9000000000", role="admin")


@pytest.fixture()
def make_farm(db_session_factory):
    def _make(owner, with_soil_test=False, crop="tomato", status="growing"):
        with db_session_factory() as db:
            f = Farm(owner_id=owner.id, name="F", lat=18.15, lon=74.58, area_acres=3.0, soil_type="black",
                     irrigation_method="drip",
                     soil_test={"N": 80, "P": 40, "K": 40, "ph": 6.5, "testedOn": "2099-01-01"} if with_soil_test else None)
            db.add(f)
            db.flush()
            from datetime import date, timedelta
            c = CropPlanting(farm_id=f.id, crop_key=crop, area_acres=1.0, status=status,
                             sowing_date=(date.today() - timedelta(days=40)).isoformat())
            db.add(c)
            db.commit()
            return f.id, c.id
    return _make


@pytest.fixture()
def make_notification(db_session_factory):
    def _make(owner, title="Hello"):
        with db_session_factory() as db:
            n = Notification(user_id=owner.id, title=title, body="b")
            db.add(n)
            db.commit()
            return n.id
    return _make
