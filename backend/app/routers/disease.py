"""POST /api/disease/predict (multipart image) and GET /api/disease/history."""
import base64
import json
import warnings
from datetime import datetime, timezone
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import DiseaseRecord, Farm, User, _id
from ..security import current_user
from ..services import label_map, model_registry, uncertainty

router = APIRouter(prefix="/api/disease", tags=["disease"])

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 50_000_000
THUMB_PX = 160

DISCLAIMER = ("This is an automated, possible match from a photo, not a diagnosis. Many problems look alike and one photo "
              "can mislead. Confirm with your local agriculture officer or KVK before treating. No dosages are given here.")
MOCK_DISCLAIMER = "Sample result, not a real prediction. " + DISCLAIMER

_GENERIC_ADVICE = {
    "confirmSteps": [{"en": "Compare with a trusted photo guide and show the plant to your local agriculture office or KVK before acting."}],
    "organic": [{"en": "Remove and destroy badly affected leaves and keep tools clean; ask your local office for options for this crop."}],
    "chemical": [{"en": "If confirmed and spreading, consult your local agriculture officer or KVK for approved products and safe use. No product names or dosages are given here."}],
    "prevention": [{"en": "Use healthy planting material, avoid wetting leaves late in the day, rotate crops and scout weekly."}],
}
_RETAKE = {"en": "Retake a sharp, well-lit photo of a single affected leaf against a plain background and try again."}


@lru_cache(maxsize=1)
def _knowledge() -> dict:
    return json.loads((Path(__file__).resolve().parent.parent / "data" / "diseases.json").read_text(encoding="utf8"))


def _open_image(data: bytes, content_type: str | None) -> Image.Image:
    if content_type and not content_type.lower().startswith("image/"):
        raise ApiError("VALIDATION", "File must be an image (JPEG, PNG or WebP).", 422, "image")
    if not data:
        raise ApiError("VALIDATION", "Empty file.", 422, "image")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            probe = Image.open(BytesIO(data))
            probe.verify()  # integrity check; verify() invalidates the object so reopen below
            img = Image.open(BytesIO(data))
            if img.width * img.height > MAX_PIXELS:
                raise ApiError("VALIDATION", "Image dimensions are too large.", 422, "image")
            img = ImageOps.exif_transpose(img)
            img.load()
    except ApiError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError,
            Image.DecompressionBombWarning):
        raise ApiError("VALIDATION", "The file could not be opened as an image.", 422, "image") from None
    return img.convert("RGB")


def _thumb(img: Image.Image) -> str:
    t = img.copy()
    t.thumbnail((THUMB_PX, THUMB_PX))
    buf = BytesIO()
    t.save(buf, "JPEG", quality=60)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def _name(label: str) -> str:
    k = _knowledge().get(label)
    return k["name"]["en"] if k else label.replace("___", " - ").replace("_", " ")


def _crop_name(key: str | None) -> str:
    return (key or "unknown crop").replace("_", " ")


def _advice(top_label: str, level: str) -> dict:
    k = _knowledge().get(top_label)
    adv = k["advice"] if k else _GENERIC_ADVICE
    if level == "inconclusive":
        return {"confirmSteps": [_RETAKE] + list(adv["confirmSteps"]), "organic": [], "chemical": [], "prevention": []}
    return {key: list(adv.get(key, [])) for key in ("confirmSteps", "organic", "chemical", "prevention")}


def _explanation(top: list[dict], unc: dict, crop_hint: str | None, model) -> list[dict]:
    t1 = top[0]
    ex = [{"code": "top_match", "text": f"Closest match: {_name(t1['classLabel'])} on {_crop_name(t1['cropKey'])} "
                                         f"(model score {t1['probability'] * 100:.0f}%)."}]
    if len(top) > 1:
        ex.append({"code": "margin", "text": f"Runner-up: {_name(top[1]['classLabel'])} ({top[1]['probability'] * 100:.0f}%); "
                                              f"gap between first and second is {unc['margin'] * 100:.0f} points."})
    ex.append({"code": f"uncertainty_{unc['level']}", "text": unc["note"]})
    if crop_hint:
        if t1["cropKey"] == crop_hint:
            ex.append({"code": "crop_hint_match", "text": f"The top match is on the crop you selected ({crop_hint})."})
        else:
            ex.append({"code": "crop_hint_mismatch",
                       "text": f"You selected {crop_hint} but the top match is on {_crop_name(t1['cropKey'])}. "
                               "Check the crop and the photo; the hint does not change the model's score."})
    if t1["isHealthy"]:
        ex.append({"code": "healthy_prediction",
                   "text": "The model sees no clear disease pattern. Early or hidden problems may not show in one photo."})
    if not label_map.is_known(t1["classLabel"]):
        ex.append({"code": "class_unmapped", "text": "The model's top label could not be matched to a known PlantVillage class."})
    elif t1["classLabel"] not in _knowledge():
        ex.append({"code": "advice_generic", "text": "No detailed guidance is stored for this class yet; general advice is shown."})
    ex.append({"code": "single_image", "text": "The model only sees this one photo; it was trained on PlantVillage lab-style leaf "
                                                 "photos and can be unreliable on field photos."})
    if model.is_mock:
        ex.append({"code": "mock_model", "text": "No trained model is loaded; this output is a deterministic sample, not a real prediction."})
    return ex


def _public_model(model) -> dict:
    d = {"name": model.name, "version": model.version, "isMock": bool(model.is_mock)}
    if model.is_mock:
        d["mockReason"] = getattr(model, "reason", "files_missing")
    return d


@router.post("/predict")
def predict(
    image: UploadFile = File(...),
    cropHint: str | None = Form(default=None, max_length=40),
    farmId: str | None = Form(default=None, max_length=32),
    topk_form: int | None = Form(default=None, alias="topK", ge=1, le=5),
    topK: int = Query(default=3, ge=1, le=5),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    k = topk_form or topK
    data = image.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ApiError("VALIDATION", "Image is larger than 5 MB.", 422, "image")
    img = _open_image(data, image.content_type)
    hint = (cropHint or "").strip().lower() or None
    if farmId:
        farm = db.get(Farm, farmId)
        if not farm or farm.owner_id != user.id:
            raise ApiError("NOT_FOUND", "Farm not found", 404, "farmId")

    model = model_registry.get_disease()
    labels, probs = model.predict_proba(img, hint, data)
    items = []
    for i, p in uncertainty.top_k(probs, k):
        d = label_map.describe(labels[i])
        items.append({**d, "probability": round(p, 4)})
    unc = uncertainty.assess(probs)
    rec_id = _id()
    prediction = {
        "id": rec_id, "createdAt": datetime.now(timezone.utc).isoformat(), "cropHint": hint,
        "imageThumb": _thumb(img), "model": _public_model(model), "topK": items,
        "uncertainty": {"level": unc["level"], "margin": unc["margin"], "entropy": unc["entropy"], "note": unc["note"]},
        "explanation": _explanation(items, unc, hint, model),
        "advice": _advice(items[0]["classLabel"], unc["level"]),
        "disclaimer": MOCK_DISCLAIMER if model.is_mock else DISCLAIMER,
    }
    db.add(DiseaseRecord(id=rec_id, user_id=user.id, farm_id=farmId or None, payload=prediction))
    db.commit()
    return ok(prediction, is_sample=bool(model.is_mock))


@router.get("/history")
def history(limit: int = Query(default=50, ge=1, le=200), farmId: str | None = Query(default=None),
            user: User = Depends(current_user), db: Session = Depends(get_db)):
    q = select(DiseaseRecord).where(DiseaseRecord.user_id == user.id)
    if farmId:
        q = q.where(DiseaseRecord.farm_id == farmId)
    rows = db.scalars(q.order_by(DiseaseRecord.created_at.desc(), DiseaseRecord.id).limit(limit)).all()
    items = [r.payload for r in rows]
    return ok(items, is_sample=any(p.get("model", {}).get("isMock") for p in items))
