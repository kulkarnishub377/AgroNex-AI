"""Slows down password guessing: after 5 wrong passwords for a phone number from one address, wait 15 minutes.

Kept in memory, so it resets when the server restarts and counts per process; enough for a single-server install.
"""
import time

MAX_FAILURES, WINDOW_S, MAX_ENTRIES = 5, 15 * 60, 10_000
_failures: dict[tuple, list[float]] = {}


def _recent(who: tuple) -> list[float]:
    cutoff = time.monotonic() - WINDOW_S
    return [t for t in _failures.get(who, []) if t > cutoff]


def seconds_left(who: tuple) -> int:
    """0 when a login may be tried, else the seconds to wait."""
    times = _recent(who)
    return max(1, int(times[0] + WINDOW_S - time.monotonic())) if len(times) >= MAX_FAILURES else 0


def fail(who: tuple) -> None:
    if len(_failures) >= MAX_ENTRIES:  # drop the oldest entries so guessing many numbers cannot fill the memory
        for k in sorted(_failures, key=lambda k: _failures[k][-1])[: MAX_ENTRIES // 10]:
            del _failures[k]
    _failures[who] = _recent(who) + [time.monotonic()]


def clear(who: tuple | None = None) -> None:
    _failures.clear() if who is None else _failures.pop(who, None)
