"""POST /api/disease/predict (multipart image) and GET /api/disease/history."""
import base64
import warnings
from datetime import datetime, timezone
from io import BytesIO

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..envelope import ApiError, ok
from ..models import DiseaseRecord, Farm, User, _id
from ..security import current_user
from ..services import agronomy, label_map, model_registry, uncertainty
from ..services.jsnum import rnd
from ..services.decision import disease_name
from ..services.predictions import prediction_out

router = APIRouter(prefix="/api/disease", tags=["disease"])

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 50_000_000
THUMB_PX = 160

DISCLAIMER = ("This is an automated, possible match from a photo, not a diagnosis. Many problems look alike and one photo "
              "can mislead. Confirm with your local agriculture officer or KVK before treating. No dosages are given here.")
MOCK_DISCLAIMER = "Sample result, not a real prediction. " + DISCLAIMER

_GENERIC_ADVICE = {
    "confirmSteps": [{"en": "Compare with a trusted photo guide and show the plant to your local agriculture office or KVK before acting.",
                      "hi": "भरोसेमंद फोटो गाइड से मिलान करें और कुछ भी करने से पहले पौधा स्थानीय कृषि कार्यालय या KVK को दिखाएँ।",
                      "mr": "विश्वासार्ह फोटो मार्गदर्शकाशी तुलना करा आणि काहीही करण्यापूर्वी झाड स्थानिक कृषी कार्यालय किंवा KVK ला दाखवा."}],
    "organic": [{"en": "Remove and destroy badly affected leaves and keep tools clean; ask your local office for options for this crop.",
                 "hi": "ज्यादा प्रभावित पत्तियाँ हटाकर नष्ट करें और औजार साफ रखें; इस फसल के विकल्पों के लिए स्थानीय कार्यालय से पूछें।",
                 "mr": "जास्त बाधित पाने काढून नष्ट करा आणि अवजारे स्वच्छ ठेवा; या पिकासाठीचे पर्याय स्थानिक कार्यालयाला विचारा."}],
    "chemical": [{"en": "If confirmed and spreading, consult your local agriculture officer or KVK for approved products and safe use. No product names or dosages are given here.",
                  "hi": "समस्या पक्की हो और फैल रही हो तो स्वीकृत उत्पादों और सुरक्षित उपयोग के लिए स्थानीय कृषि अधिकारी या KVK से सलाह लें। यहाँ उत्पाद का नाम या मात्रा नहीं दी जाती।",
                  "mr": "समस्येची खात्री झाली आणि ती पसरत असेल तर मान्यताप्राप्त उत्पादने व सुरक्षित वापरासाठी स्थानिक कृषी अधिकारी किंवा KVK चा सल्ला घ्या. येथे उत्पादनाचे नाव किंवा प्रमाण दिले जात नाही."}],
    "prevention": [{"en": "Use healthy planting material, avoid wetting leaves late in the day, rotate crops and scout weekly.",
                    "hi": "स्वस्थ बीज या पौध लगाएँ, शाम को पत्तियाँ गीली न करें, फसल चक्र अपनाएँ और हर हफ्ते खेत देखें।",
                    "mr": "निरोगी बियाणे किंवा रोपे वापरा, संध्याकाळी पाने ओली करू नका, पीक फेरपालट करा आणि दर आठवड्याला पाहणी करा."}],
}
_RETAKE = {"en": "Retake a sharp, well-lit photo of a single affected leaf against a plain background and try again.",
           "hi": "एक ही प्रभावित पत्ती की साफ, अच्छी रोशनी वाली फोटो सादी पृष्ठभूमि पर दोबारा लें और फिर कोशिश करें।",
           "mr": "एकाच बाधित पानाचा स्पष्ट, चांगल्या प्रकाशातील फोटो साध्या पार्श्वभूमीवर पुन्हा घ्या आणि पुन्हा प्रयत्न करा."}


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


def _crop_name(key: str | None) -> str:
    return (key or "unknown crop").replace("_", " ")


def _advice(top_label: str, level: str) -> dict:
    k = agronomy.diseases().get(top_label)
    adv = k["advice"] if k else _GENERIC_ADVICE
    if level == "inconclusive":
        return {"confirmSteps": [_RETAKE] + list(adv["confirmSteps"]), "organic": [], "chemical": [], "prevention": []}
    return {key: list(adv.get(key, [])) for key in ("confirmSteps", "organic", "chemical", "prevention")}


def _explanation(top: list[dict], unc: dict, crop_hint: str | None, model) -> list[dict]:
    """Why the result looks the way it does. `text` is English; the website translates by code with the params (dz.ex.<code>)."""
    t1, ex = top[0], []

    def add(code: str, text: str, **params):
        ex.append({"code": code, "text": text, "params": params})

    p1, gap = rnd(t1["probability"] * 100), rnd(unc["margin"] * 100)
    add("top_match", f"Closest match: {disease_name(t1['classLabel'])} on {_crop_name(t1['cropKey'])} (model score {p1}%).",
        classLabel=t1["classLabel"], cropKey=t1["cropKey"], pct=min(99, p1))
    if len(top) > 1:
        p2 = rnd(top[1]["probability"] * 100)
        add("margin", f"Runner-up: {disease_name(top[1]['classLabel'])} ({p2}%); gap between first and second is {gap} points.",
            classLabel=top[1]["classLabel"], pct=p2, gap=min(99, gap))
    add(f"uncertainty_{unc['level']}", unc["note"])
    if crop_hint and t1["cropKey"] == crop_hint:
        add("crop_hint_match", f"The top match is on the crop you selected ({crop_hint}).", cropKey=crop_hint)
    elif crop_hint:
        add("crop_hint_mismatch", f"You selected {crop_hint} but the top match is on {_crop_name(t1['cropKey'])}. "
                                  "Check the crop and the photo; the hint does not change the model's score.", cropKey=crop_hint)
    if t1["isHealthy"]:
        add("healthy_prediction", "The model sees no clear disease pattern. Early or hidden problems may not show in one photo.")
    if not label_map.is_known(t1["classLabel"]):
        add("class_unmapped", "The model's top label could not be matched to a known PlantVillage class.")
    elif t1["classLabel"] not in agronomy.diseases():
        add("advice_generic", "No detailed guidance is stored for this class yet; general advice is shown.")
    add("single_image", "The model only sees this one photo; it was trained on PlantVillage lab-style leaf photos and can be "
                        "unreliable on field photos.")
    if model.is_mock:
        add("mock_model", "No trained model is loaded; this output is a deterministic sample, not a real prediction.")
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
    return ok(prediction_out(prediction), is_sample=bool(model.is_mock))


@router.get("/history")
def history(limit: int = Query(default=50, ge=1, le=200), farmId: str | None = Query(default=None),
            user: User = Depends(current_user), db: Session = Depends(get_db)):
    q = select(DiseaseRecord).where(DiseaseRecord.user_id == user.id)
    if farmId:
        q = q.where(DiseaseRecord.farm_id == farmId)
    rows = db.scalars(q.order_by(DiseaseRecord.created_at.desc(), DiseaseRecord.id).limit(limit)).all()
    items = [prediction_out(r.payload) for r in rows]
    return ok(items, is_sample=any(p.get("model", {}).get("isMock") for p in items))
