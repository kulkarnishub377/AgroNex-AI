from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from . import models  # noqa: F401  (register tables)
from .config import DEMO_ACCOUNTS, SEED_DEMO
from .db import SessionLocal, engine, prepare_database
from .envelope import install_handlers, ok
from .models import CropPlanting, Farm, User
from .routers import auth, farms
from .services import model_registry
from .security import hash_password


def seed_demo() -> None:
    """Two demo accounts + one sample farm, matching the front-end demo data. Dev only (AGRONEX_SEED_DEMO=0 disables)."""
    with SessionLocal() as db:
        if db.scalar(select(User).limit(1)):
            return
        farmer = User(name="Demo Farmer", phone="9999900001", password_hash=hash_password(DEMO_ACCOUNTS["9999900001"]),
                      village="Baramati", district="Pune", state="Maharashtra", preferred_lang="mr")
        admin = User(name="Admin", phone="9999900000", password_hash=hash_password(DEMO_ACCOUNTS["9999900000"]), role="admin")
        db.add_all([farmer, admin])
        db.flush()
        farm = Farm(owner_id=farmer.id, name="Demo Farm", village="Baramati", district="Pune", lat=18.15,
                    lon=74.58, area_acres=3.0, soil_type="black", irrigation_method="drip", water_source="Well")
        db.add(farm)
        db.flush()
        db.add(CropPlanting(farm_id=farm.id, crop_key="tomato", area_acres=1.0, status="growing",
                            sowing_date=(date.today() - timedelta(days=40)).isoformat()))
        db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    prepare_database(engine)
    model_registry.load_all()  # never raises; falls back to labelled mock models
    if SEED_DEMO:
        seed_demo()
    yield


app = FastAPI(title="AgroNex AI API", version="0.1.0", lifespan=lifespan)
# Bearer-token auth (no cookies), so a wildcard origin is safe and also covers file:// (origin "null").
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
                   allow_credentials=False)
install_handlers(app)


@app.get("/api/health")
def health():
    return ok({"status": "up", "version": app.version, "models": model_registry.status()})


app.include_router(auth.router)
app.include_router(farms.router)

# Optional routers: included when their module exists (each exposes `router`). Keeps parallel work conflict-free.
import importlib  # noqa: E402

for _name in ("weather", "irrigation", "crop", "disease", "decision", "calendar", "mandi", "assistant", "notifications", "admin"):
    try:
        app.include_router(importlib.import_module(f"app.routers.{_name}").router)
    except ModuleNotFoundError as _e:
        if _e.name != f"app.routers.{_name}":
            raise


# ---- Serve the static front end (same origin as the API) ---------------------------------------
# Only the website files are exposed - never backend/, .git, secrets or the database.
from pathlib import Path  # noqa: E402

from fastapi.responses import FileResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402

_ROOT = Path(__file__).resolve().parent.parent.parent
_SINGLE_FILES = ("favicon.svg", "favicon.ico", "site.webmanifest", "sw.js")

if (_ROOT / "index.html").exists():
    @app.get("/", include_in_schema=False)
    def _index():
        return FileResponse(_ROOT / "index.html")

    def _single(name: str):
        def _h():
            return FileResponse(_ROOT / name)
        return _h

    for _f in _SINGLE_FILES:
        if (_ROOT / _f).exists():
            app.add_api_route("/" + _f, _single(_f), include_in_schema=False)
    for _d in ("assets", "js", "tests"):
        if (_ROOT / _d).is_dir():
            app.mount("/" + _d, StaticFiles(directory=_ROOT / _d), name=_d)
