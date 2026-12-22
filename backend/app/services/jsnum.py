"""Small helpers that make Python arithmetic and text match the browser engines (js/engine/*.js)."""
import math
from datetime import date, timedelta


def rnd(x: float) -> int:
    """JS Math.round: halves go up (Python's round() sends them to the even number)."""
    return math.floor(x + 0.5)


def r1(x: float) -> float:
    return rnd(x * 10) / 10


def r2(x: float) -> float:
    return rnd(x * 100) / 100


def r3(x: float) -> float:
    return rnd(x * 1000) / 1000


def num(x) -> str:
    """JS String(number): 12.0 -> '12', 12.5 -> '12.5'."""
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    return str(x)


def parse_date(s) -> date | None:
    try:
        return date.fromisoformat(str(s)[:10])
    except (ValueError, TypeError):
        return None


def add_days(s: str, n: int) -> str:
    return (parse_date(s) + timedelta(days=n)).isoformat()


def diff_days(a, b) -> int | None:
    """Whole days from b to a, or None when either is not a date."""
    x, y = parse_date(a), parse_date(b)
    return None if x is None or y is None else (x - y).days


def is_num(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)
