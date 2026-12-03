"""POST /api/crop/recommend: ranked crop suggestions from soil + weather inputs."""
import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..envelope import ok
from ..models import User
from ..security import current_user
from ..services import model_registry

router = APIRouter(prefix="/api/crop", tags=["crop"])

FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
# Fallback "typical dataset" domain (PLAN.md) used when the model carries no training min/max (mock).
DOMAIN = {"N": [0, 140], "P": [5, 145], "K": [5, 205], "ph": [3.5, 9.9], "temperature": [8, 44],
          "humidity": [14, 100], "rainfall": [20, 300]}

MOCK_DISCLAIMER = ("Sample result, not a real prediction. Rule-based stand-in using typical crop ranges; "
                   "not a trained model and not agronomic advice.")
REAL_DISCLAIMER = ("Possible crops suggested by a statistical model trained on a public dataset. Not agronomic advice: "
                   "confirm with a soil test and your local agriculture officer or KVK.")


class CropRecommendIn(BaseModel):
    # Hard limits only reject impossible values (negative nutrients, pH outside 0-14, humidity > 100%).
    # Plausible-but-unusual values are accepted and reported in inputWarnings.
    N: float = Field(ge=0, le=1000, allow_inf_nan=False, description="nitrogen, kg/ha")
    P: float = Field(ge=0, le=1000, allow_inf_nan=False, description="phosphorus, kg/ha")
    K: float = Field(ge=0, le=1000, allow_inf_nan=False, description="potassium, kg/ha")
    ph: float = Field(ge=0, le=14, allow_inf_nan=False)
    temperature: float = Field(ge=-20, le=60, allow_inf_nan=False, description="degrees C")
    humidity: float = Field(ge=0, le=100, allow_inf_nan=False, description="relative humidity, %")
    rainfall: float = Field(ge=0, le=5000, allow_inf_nan=False, description="mm")


@lru_cache(maxsize=1)
def _catalog() -> dict:
    return json.loads((Path(__file__).resolve().parent.parent / "data" / "crops.json").read_text(encoding="utf8"))


def _fit(v: float, rng) -> float:
    lo, hi = rng
    if lo <= v <= hi:
        return 1.0
    dist = lo - v if v < lo else v - hi
    return max(0.0, 1 - dist / max(hi - lo, 1e-9))


def _reasons(crop_key: str, values: dict) -> tuple[list, list]:
    """Range comparison against the catalog's typical ranges (NOT the forest's internal logic)."""
    ranges = (_catalog().get(crop_key) or {}).get("idealRanges") or {}
    reasons, warnings = [], []
    for f in FEATURES:
        r = ranges.get(f)
        if not r:
            continue
        fv = _fit(values[f], r)
        reasons.append({"feature": f, "value": values[f], "idealRange": list(r), "fit": round(fv, 3)})
        if fv < 0.5:
            warnings.append(f + ("_low" if values[f] < r[0] else "_high"))
    return reasons, warnings


def _suitability(score: float, is_mock: bool) -> str:
    good, fair = (0.75, 0.5) if is_mock else (0.5, 0.2)
    return "good" if score >= good else "fair" if score >= fair else "poor"


@router.post("/recommend")
def recommend(body: CropRecommendIn, user: User = Depends(current_user)):
    model = model_registry.get_crop()
    values = body.model_dump()
    meta = getattr(model, "meta", None) or {}
    lo_hi = ({f: [meta["feature_min"][f], meta["feature_max"][f]] for f in FEATURES}
             if not model.is_mock and meta.get("feature_min") else DOMAIN)
    input_warnings = [{"feature": f, "value": values[f], "domain": lo_hi[f], "code": "out_of_domain"}
                      for f in FEATURES if values[f] < lo_hi[f][0] or values[f] > lo_hi[f][1]]
    ranked = []
    for r in model.rank(values, 5):
        reasons, warnings = _reasons(r["cropKey"], values)
        ranked.append({"cropKey": r["cropKey"], "score": r["score"], "suitability": _suitability(r["score"], model.is_mock),
                       "reasons": reasons, "warnings": warnings})
    caveats = [{"code": "reasons_are_range_comparisons",
                "text": "The listed reasons compare each input with typical crop ranges from a catalog. They are not the "
                        "model's internal logic: a random forest does not reason feature by feature in this way."}]
    if model.is_mock:
        caveats.append({"code": "mock_model", "text": "No trained model is loaded; ranking comes from the rule-based stand-in "
                                                       "(ideal-range fit). This is a sample result."})
    else:
        caveats.append({"code": "dataset_accuracy_not_field_accuracy",
                        "text": f"The model scores about {meta.get('test_accuracy', 0.99) * 100:.0f}% on a held-out part of a clean "
                                "public dataset (22 crops, 100 rows each). That is not field accuracy: real soils, seasons, "
                                "markets and local varieties are not captured."})
        caveats.append({"code": "score_is_vote_share",
                        "text": "Score is the share of trees voting for the crop, not a probability of success or yield."})
    if input_warnings:
        caveats.append({"code": "input_outside_training_range",
                        "text": "Some inputs lie outside the range seen in training; treat the ranking with extra caution."})
    model_info = {"name": model.name, "version": model.version, "isMock": bool(model.is_mock)}
    if not model.is_mock:
        model_info.update({"heldOutAccuracy": meta.get("test_accuracy"), "cvMean": meta.get("cv_mean"),
                           "trainedOn": "Kaggle Crop Recommendation dataset (2200 rows, 22 crops)"})
    else:
        model_info["mockReason"] = getattr(model, "reason", "files_missing")
    data = {"model": model_info, "ranked": ranked, "inputWarnings": input_warnings,
            "explanation": {"method": "range_comparison", "text": caveats[0]["text"]},
            "caveats": caveats, "disclaimer": MOCK_DISCLAIMER if model.is_mock else REAL_DISCLAIMER}
    return ok(data, is_sample=bool(model.is_mock))
