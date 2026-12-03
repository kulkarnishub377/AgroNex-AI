"""Plant-disease image classifiers: a real HF transformers checkpoint and a deterministic mock.

Both expose: name, version, is_mock, labels (canonical PlantVillage keys) and
predict_proba(image: PIL.Image RGB, crop_hint: str | None, raw_bytes: bytes | None) -> (labels, probs).
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from . import label_map


class DiseaseModelUnavailable(Exception):
    """Raised by load_real(); .reason is one of files_missing / ml_deps_missing / load_error."""

    def __init__(self, reason: str, detail: str = ""):
        super().__init__(f"{reason}: {detail}" if detail else reason)
        self.reason, self.detail = reason, detail


class MockDiseaseModel:
    """Deterministic stand-in: output depends only on sha256(image bytes + cropHint). NOT a prediction."""

    name = "mock-disease-classifier"
    version = "0.1-mock"
    is_mock = True

    def __init__(self, reason: str = "files_missing", detail: str = ""):
        self.reason, self.detail = reason, detail
        data = json.loads((Path(__file__).resolve().parent.parent / "data" / "diseases.json").read_text(encoding="utf8"))
        self.labels = list(data.keys())
        self._crop = {k: v["cropKey"] for k, v in data.items()}

    def predict_proba(self, image, crop_hint: str | None = None, raw_bytes: bytes | None = None):
        import numpy as np

        if raw_bytes is None:  # fall back to pixel content
            raw_bytes = image.tobytes()
        hint = (crop_hint or "").strip().lower()
        digest = hashlib.sha256(raw_bytes + b"|" + hint.encode()).digest()
        rng = np.random.RandomState(int.from_bytes(digest[:4], "big"))
        pool = [i for i, k in enumerate(self.labels) if hint and self._crop[k] == hint] or list(range(len(self.labels)))
        top = pool[int.from_bytes(digest[4:8], "big") % len(pool)]
        p1 = 0.45 + 0.35 * (int.from_bytes(digest[8:12], "big") / 0xFFFFFFFF)  # 0.45 .. 0.80
        rest = 1.0 - p1
        p2 = min(rest * rng.uniform(0.4, 0.7), p1 * 0.9)
        p3 = min((rest - p2) * rng.uniform(0.4, 0.7), p2 * 0.9)
        tail = rest - p2 - p3
        others = [i for i in range(len(self.labels)) if i != top]
        rng.shuffle(others)
        probs = [0.0] * len(self.labels)
        probs[top] = p1
        probs[others[0]], probs[others[1]] = p2, p3
        w = rng.uniform(0.5, 1.5, size=len(others) - 2)
        for i, x in zip(others[2:], w / w.sum() * tail):
            probs[i] = float(x)
        # float noise only; keep the vector normalised
        s = sum(probs)
        return self.labels, [p / s for p in probs]


class HFDiseaseModel:
    """transformers AutoModelForImageClassification on CPU."""

    is_mock = False

    def __init__(self, model_dir: Path, info: dict):
        import torch
        from transformers import AutoImageProcessor, AutoModelForImageClassification

        self._torch = torch
        try:
            self.processor = AutoImageProcessor.from_pretrained(str(model_dir))
        except ValueError:
            # Older checkpoints name the processor "MobileNetV2FeatureExtractor", which newer transformers
            # no longer resolves; the config values are identical for the image processor class.
            from transformers import MobileNetV2ImageProcessor

            self.processor = MobileNetV2ImageProcessor.from_pretrained(str(model_dir))
        self.model = AutoModelForImageClassification.from_pretrained(str(model_dir)).eval()
        id2label = self.model.config.id2label
        raw = [id2label[i] for i in range(len(id2label))]
        self.raw_labels = raw
        self.labels = [label_map.normalize_label(r) for r in raw]
        self.unmapped = [r for r, c in zip(raw, self.labels) if not label_map.is_known(c)]
        self.name = info.get("repo_id") or model_dir.name
        self.version = str(info.get("commit_sha") or "unknown")[:8]
        self.info = info

    def predict_proba(self, image, crop_hint: str | None = None, raw_bytes: bytes | None = None):
        torch = self._torch
        inputs = self.processor(images=image.convert("RGB"), return_tensors="pt")
        with torch.inference_mode():
            logits = self.model(**inputs).logits[0]
        return self.labels, torch.softmax(logits, dim=-1).tolist()

    def predict_proba_batch(self, images):
        torch = self._torch
        inputs = self.processor(images=[im.convert("RGB") for im in images], return_tensors="pt")
        with torch.inference_mode():
            logits = self.model(**inputs).logits
        return torch.softmax(logits, dim=-1).tolist()


def load_real(models_dir: Path) -> HFDiseaseModel:
    d = Path(models_dir) / "disease"
    if not (d / "config.json").exists() or not any((d / w).exists() for w in ("pytorch_model.bin", "model.safetensors")):
        raise DiseaseModelUnavailable("files_missing", f"no checkpoint in {d} (run scripts/download_models.py --disease)")
    try:
        import torch  # noqa: F401
        import transformers  # noqa: F401
    except ImportError as e:
        raise DiseaseModelUnavailable("ml_deps_missing", f"{e.name or e} (pip install -r requirements-ml.txt)") from e
    info_path = d / "MODEL_INFO.json"
    try:
        info = json.loads(info_path.read_text(encoding="utf8")) if info_path.exists() else {}
        return HFDiseaseModel(d, info)
    except Exception as e:  # noqa: BLE001  (never crash startup; surface as load_error)
        raise DiseaseModelUnavailable("load_error", f"{type(e).__name__}: {e}") from e
