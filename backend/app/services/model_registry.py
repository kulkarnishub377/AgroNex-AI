"""Loads the disease + crop models once; never raises. Falls back to clearly-labelled mocks.

Wire into app/main.py (not done here):
    from .services import model_registry
    # in lifespan(): model_registry.load_all()
    # in health():   ok({"status": "up", "version": app.version, "models": model_registry.status()})
If load_all() is never called the first get_*() call loads lazily.
"""
from __future__ import annotations

import logging
import threading

from ..config import MODELS_DIR
from . import crop_model, disease_model

log = logging.getLogger("agronex.models")
_lock = threading.Lock()
_state: dict = {"disease": None, "crop": None, "reason": {"disease": None, "crop": None}, "loaded": False}


def load_all(force: bool = False) -> dict:
    with _lock:
        if _state["loaded"] and not force:
            return status()
        for key, mod, mock_cls in (("disease", disease_model, disease_model.MockDiseaseModel),
                                   ("crop", crop_model, crop_model.MockCropModel)):
            try:
                _state[key] = mod.load_real(MODELS_DIR)
                _state["reason"][key] = None
                log.info("%s model loaded: %s %s", key, _state[key].name, _state[key].version)
            except (disease_model.DiseaseModelUnavailable, crop_model.CropModelUnavailable) as e:
                _state[key], _state["reason"][key] = mock_cls(e.reason, e.detail), {"reason": e.reason, "detail": e.detail}
                log.warning("%s model: using MOCK (%s)", key, e)
            except Exception as e:  # noqa: BLE001  (last resort: startup must not crash)
                _state[key], _state["reason"][key] = mock_cls("load_error", str(e)), {"reason": "load_error", "detail": str(e)}
                log.exception("%s model: unexpected load failure; using MOCK", key)
        _state["loaded"] = True
    return status()


def _ensure() -> None:
    if not _state["loaded"]:
        load_all()


def get_disease():
    _ensure()
    return _state["disease"]


def get_crop():
    _ensure()
    return _state["crop"]


def set_models(disease=None, crop=None) -> None:
    """Override loaded models (tests, hot swap)."""
    with _lock:
        _ensure_unlocked_defaults()
        if disease is not None:
            _state["disease"] = disease
        if crop is not None:
            _state["crop"] = crop
        _state["loaded"] = True


def _ensure_unlocked_defaults() -> None:
    if _state["disease"] is None:
        _state["disease"] = disease_model.MockDiseaseModel()
    if _state["crop"] is None:
        _state["crop"] = crop_model.MockCropModel()


def _one(m) -> dict:
    d = {"name": m.name, "version": m.version, "isMock": bool(m.is_mock), "status": "mock" if m.is_mock else "ready"}
    if m.is_mock:
        d["reason"] = getattr(m, "reason", "files_missing")
        if getattr(m, "detail", ""):
            d["detail"] = m.detail
    return d


def status() -> dict:
    """JSON-safe status for GET /api/health: {"disease": {...}, "crop": {...}}."""
    _ensure()
    out = {"disease": _one(_state["disease"]), "crop": _one(_state["crop"])}
    meta = getattr(_state["crop"], "meta", None) or {}
    if not _state["crop"].is_mock and meta:
        out["crop"]["heldOutAccuracy"] = meta.get("test_accuracy")
    return out
