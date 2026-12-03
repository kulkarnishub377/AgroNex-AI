"""Crop-recommendation models: trained RandomForest (real) and a rule-based mock.

Both expose: name, version, is_mock, meta and rank(values: dict, top_n) -> [{"cropKey", "score"}] sorted desc.
Real score = RandomForest class probability (fraction of tree votes); mock score = ideal-range fit (croprec).
"""
from __future__ import annotations

import json
from pathlib import Path

FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
MODEL_FILE, META_FILE = "crop_rf.joblib", "crop_rf_meta.json"

try:  # the other agent's pure rule scorer; tiny local fallback below if it is absent
    from . import croprec as _croprec
except ImportError:  # pragma: no cover
    _croprec = None


class CropModelUnavailable(Exception):
    def __init__(self, reason: str, detail: str = ""):
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason, self.detail = reason, detail


def _catalog() -> dict:
    return json.loads((Path(__file__).resolve().parent.parent / "data" / "crops.json").read_text(encoding="utf8"))


def _fit(v: float, rng) -> float:
    lo, hi = rng
    if lo <= v <= hi:
        return 1.0
    dist = lo - v if v < lo else v - hi
    return max(0.0, 1 - dist / max(hi - lo, 1e-9))


_W = {"rainfall": .2, "temperature": .2, "humidity": .15, "ph": .15, "N": .1, "P": .1, "K": .1}


class MockCropModel:
    name = "ideal-range-fit"
    version = "0.1-standin"
    is_mock = True
    meta: dict = {}

    def __init__(self, reason: str = "files_missing", detail: str = ""):
        self.reason, self.detail = reason, detail

    def rank(self, values: dict, top_n: int = 5) -> list[dict]:
        if _croprec is not None:
            res = _croprec.recommend(values, _catalog(), top_n)["ranked"]
            return [{"cropKey": r["cropKey"], "score": r["score"]} for r in res]
        scored = []
        for key, c in _catalog().items():
            s = sum(_W[f] * _fit(values[f], c["idealRanges"][f]) for f in FEATURES)
            scored.append({"cropKey": key, "score": round(s, 3)})
        scored.sort(key=lambda r: (-r["score"], r["cropKey"]))
        return scored[:top_n]


class RFCropModel:
    is_mock = False

    def __init__(self, model, meta: dict):
        self.model, self.meta = model, meta
        self.features = meta.get("features", FEATURES)
        self.name = f"{meta.get('name', 'RandomForest')}"
        self.version = str(meta.get("version", "unknown"))

    def rank(self, values: dict, top_n: int = 5) -> list[dict]:
        import pandas as pd

        X = pd.DataFrame([[values[f] for f in self.features]], columns=self.features)
        probs = self.model.predict_proba(X)[0]
        order = sorted(range(len(probs)), key=lambda i: (-probs[i], str(self.model.classes_[i])))
        return [{"cropKey": str(self.model.classes_[i]), "score": round(float(probs[i]), 4)} for i in order[:top_n]]


def load_real(models_dir: Path) -> RFCropModel:
    d = Path(models_dir) / "crop"
    if not (d / MODEL_FILE).exists() or not (d / META_FILE).exists():
        raise CropModelUnavailable("files_missing", f"no {MODEL_FILE}/{META_FILE} in {d} (run scripts/train_crop_model.py)")
    try:
        import joblib
        import pandas  # noqa: F401
        import sklearn  # noqa: F401
    except ImportError as e:
        raise CropModelUnavailable("ml_deps_missing", f"{e.name or e}") from e
    try:
        meta = json.loads((d / META_FILE).read_text(encoding="utf8"))
        model = joblib.load(d / MODEL_FILE)
        return RFCropModel(model, meta)
    except Exception as e:  # noqa: BLE001
        raise CropModelUnavailable("load_error", f"{type(e).__name__}: {e}") from e
