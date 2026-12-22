"""Runs the browser engines (js/engine/*.js) in node so tests can compare them with the Python ports."""
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

RUNNER = Path(__file__).with_name("js_engine_runner.js")


def _node():
    bundled = sorted((Path.home() / "AppData/Local/ms-playwright-go").glob("*/node.exe"))  # node shipped with playwright-go
    for c in (os.environ.get("AGRONEX_NODE"), shutil.which("node"), *bundled):
        if c and Path(c).exists():
            return str(c)
    return None


def run_js(calls: list[tuple]) -> list:
    """calls: [(engine, *args), ...]; one node process answers all of them."""
    node = _node()
    if not node:
        pytest.skip("node not available for the JS parity check (install node or set AGRONEX_NODE)")
    p = subprocess.run([node, str(RUNNER)], input=json.dumps([{"engine": e, "args": a} for e, *a in calls]),
                       capture_output=True, text=True, encoding="utf8", timeout=60)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout)
