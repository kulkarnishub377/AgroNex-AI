import pytest

from app.services import label_map as lm

CHECKPOINT_LABELS = [
    "Apple Scab", "Apple with Black Rot", "Cedar Apple Rust", "Healthy Apple", "Healthy Blueberry Plant",
    "Cherry with Powdery Mildew", "Healthy Cherry Plant", "Corn (Maize) with Cercospora and Gray Leaf Spot",
    "Corn (Maize) with Common Rust", "Corn (Maize) with Northern Leaf Blight", "Healthy Corn (Maize) Plant",
    "Grape with Black Rot", "Grape with Esca (Black Measles)", "Grape with Isariopsis Leaf Spot", "Healthy Grape Plant",
    "Orange with Citrus Greening", "Peach with Bacterial Spot", "Healthy Peach Plant", "Bell Pepper with Bacterial Spot",
    "Healthy Bell Pepper Plant", "Potato with Early Blight", "Potato with Late Blight", "Healthy Potato Plant",
    "Healthy Raspberry Plant", "Healthy Soybean Plant", "Squash with Powdery Mildew", "Strawberry with Leaf Scorch",
    "Healthy Strawberry Plant", "Tomato with Bacterial Spot", "Tomato with Early Blight", "Tomato with Late Blight",
    "Tomato with Leaf Mold", "Tomato with Septoria Leaf Spot", "Tomato with Spider Mites or Two-spotted Spider Mite",
    "Tomato with Target Spot", "Tomato Yellow Leaf Curl Virus", "Tomato Mosaic Virus", "Healthy Tomato Plant",
]


def test_checkpoint_labels_map_one_to_one_onto_plantvillage_38():
    out = [lm.normalize_label(x) for x in CHECKPOINT_LABELS]
    assert out == lm.PLANTVILLAGE_38 and len(set(out)) == 38


@pytest.mark.parametrize("raw", ["Tomato___Late_blight", "tomato___late_blight", "TOMATO - LATE  BLIGHT",
                                 "tomato late blight", "Late_blight tomato", "Tomato___Late_blightt"])
def test_variants_normalise(raw):
    assert lm.normalize_label(raw) == "Tomato___Late_blight"


def test_crop_must_agree_no_cross_crop_fuzzy():
    assert lm.normalize_label("Potato late blight") == "Potato___Late_blight"
    assert lm.normalize_label("Tomato early blight") != "Potato___Early_blight"


@pytest.mark.parametrize("raw", ["Banana", "", None, "???", "Tomato with Unknown Fungus Xyz"])
def test_unknown(raw):
    out = lm.normalize_label(raw)
    assert out.startswith("unknown:") and not lm.is_known(out)


def test_exact_data_keys_unchanged():
    for k in lm.canonical_keys():
        assert lm.normalize_label(k) == k


def test_describe():
    d = lm.describe("Tomato___Late_blight")
    assert d == {"classLabel": "Tomato___Late_blight", "cropKey": "tomato", "diseaseKey": "late_blight", "isHealthy": False}
    assert lm.describe("Corn_(maize)___healthy")["cropKey"] == "maize"
    e = lm.describe("Cherry_(including_sour)___Powdery_mildew")  # not in the JSON data
    assert e["cropKey"] == "cherry" and e["diseaseKey"] == "powdery_mildew" and e["isHealthy"] is False
    assert lm.describe("Blueberry___healthy")["isHealthy"] is True
    assert lm.describe("unknown:xyz")["cropKey"] is None
