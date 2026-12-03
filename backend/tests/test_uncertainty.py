import math

import pytest

from app.services import uncertainty as u


def test_top_k_order_and_ties():
    assert u.top_k([0.1, 0.5, 0.3, 0.1], 3) == [(1, 0.5), (2, 0.3), (0, 0.1)]
    assert u.top_k([0.5, 0.5], 5) == [(0, 0.5), (1, 0.5)]
    assert u.top_k([], 3) == []


def test_margin():
    assert u.margin([0.7, 0.2, 0.1]) == pytest.approx(0.5)
    assert u.margin([1.0]) == 1.0
    assert u.margin([]) == 0.0


def test_entropy_bounds():
    assert u.normalized_entropy([1.0, 0.0, 0.0]) == 0.0
    assert u.normalized_entropy([0.25] * 4) == pytest.approx(1.0)
    assert u.normalized_entropy([0.5, 0.5, 0.0, 0.0]) == pytest.approx(math.log(2) / math.log(4))
    assert u.normalized_entropy([1.0]) == 0.0
    assert 0 < u.normalized_entropy([0.7, 0.2, 0.1]) < 1


@pytest.mark.parametrize("probs,expected", [
    ([0.85, 0.10, 0.05], "high"),
    ([0.80, 0.15, 0.05], "high"),        # p1 .80, margin .65
    ([0.60, 0.30, 0.10], "medium"),
    ([0.79, 0.11, 0.10], "medium"),      # p1 just under .80
    ([0.50, 0.30, 0.20], "medium"),
    ([0.49, 0.30, 0.21], "inconclusive"),
    ([0.34, 0.33, 0.33], "inconclusive"),
])
def test_levels(probs, expected):
    assert u.assess(probs)["level"] == expected


def test_level_boundaries_exact():
    assert u.level(0.80, 0.30) == "high"
    assert u.level(0.80, 0.2999) == "medium"
    assert u.level(0.7999, 0.7) == "medium"
    assert u.level(0.50, 0.0) == "medium"
    assert u.level(0.4999, 0.4) == "inconclusive"


def test_assess_fields():
    a = u.assess([0.6, 0.3, 0.1])
    assert a["level"] == "medium" and a["margin"] == pytest.approx(0.3) and 0 < a["entropy"] < 1
    assert a["p1"] == 0.6 and a["note"]
