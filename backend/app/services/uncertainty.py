"""Confidence / uncertainty helpers for classifier outputs (pure python, no ML deps)."""
from __future__ import annotations

import math
from typing import Sequence

HIGH_P1, HIGH_MARGIN, MEDIUM_P1 = 0.80, 0.30, 0.50

NOTES = {
    "high": "The model is fairly sure and the top choice is well ahead of the second. This is still a possible match, not a diagnosis.",
    "medium": "The model leans towards the top choice but it is not clear-cut. Check the alternatives and confirm before acting.",
    "inconclusive": "The model is not confident. Do not rely on this result; retake a clear photo of a single leaf and ask a local expert.",
}


def top_k(probs: Sequence[float], k: int = 3) -> list[tuple[int, float]]:
    """Indices and probabilities of the k largest entries, descending (ties broken by lower index)."""
    k = max(0, min(int(k), len(probs)))
    order = sorted(range(len(probs)), key=lambda i: (-probs[i], i))
    return [(i, float(probs[i])) for i in order[:k]]


def margin(probs: Sequence[float]) -> float:
    """p1 - p2 (p2 = 0 when there is a single class)."""
    t = top_k(probs, 2)
    if not t:
        return 0.0
    return t[0][1] - (t[1][1] if len(t) > 1 else 0.0)


def normalized_entropy(probs: Sequence[float]) -> float:
    """Shannon entropy divided by log(n): 0 = fully certain, 1 = uniform. Zero/one-class input gives 0."""
    n = len(probs)
    if n < 2:
        return 0.0
    s = sum(probs)
    if s <= 0:
        return 1.0
    h = -sum((p / s) * math.log(p / s) for p in probs if p > 0)
    return max(0.0, min(1.0, h / math.log(n)))


def level(p1: float, mrg: float) -> str:
    if p1 >= HIGH_P1 and mrg >= HIGH_MARGIN:
        return "high"
    if p1 >= MEDIUM_P1:
        return "medium"
    return "inconclusive"


def assess(probs: Sequence[float]) -> dict:
    """{level, margin, entropy, p1, note} for a probability vector."""
    t = top_k(probs, 1)
    p1 = t[0][1] if t else 0.0
    m = margin(probs)
    lv = level(p1, m)
    return {"level": lv, "margin": round(m, 4), "entropy": round(normalized_entropy(probs), 4),
            "p1": round(p1, 4), "note": NOTES[lv]}
