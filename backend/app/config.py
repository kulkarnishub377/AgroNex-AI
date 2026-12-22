import os
import secrets
import warnings
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATABASE_URL = os.getenv("AGRONEX_DATABASE_URL", "sqlite:///" + (BASE_DIR / "agronex.db").as_posix())
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("AGRONEX_JWT_EXPIRE_MINUTES", "720"))
MODELS_DIR = Path(os.getenv("AGRONEX_MODELS_DIR", str(BASE_DIR / "models")))
SEED_DEMO = os.getenv("AGRONEX_SEED_DEMO", "1") == "1"
DATAGOV_KEY = os.getenv("AGRONEX_DATAGOV_KEY", "")  # own data.gov.in key; empty means the public sample key
DEMO_ACCOUNTS = {"9999900001": "demo123", "9999900000": "admin123"}  # published in the README: only usable when SEED_DEMO is on

_secret = os.getenv("AGRONEX_JWT_SECRET")
if not _secret:
    # Dev fallback: random per process, so tokens expire on restart. Set AGRONEX_JWT_SECRET for stable tokens.
    warnings.warn("AGRONEX_JWT_SECRET not set; using a random per-process secret (dev only).")
    _secret = secrets.token_urlsafe(32)
JWT_SECRET = _secret
