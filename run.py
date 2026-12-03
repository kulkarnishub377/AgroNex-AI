#!/usr/bin/env python3
"""AgroNex AI - run everything (front end + backend) with one command:  python run.py

Opens http://127.0.0.1:8000/ . The backend serves the website and the API from the same address.
Options:  python run.py --port 8000 --no-browser
"""
import argparse
import os
import secrets
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"


def secret() -> str:
    """Stable JWT secret kept out of git (backend/.jwt_secret)."""
    f = BACKEND / ".jwt_secret"
    if not f.exists():
        f.write_text(secrets.token_urlsafe(48))
    return f.read_text().strip()


def open_when_ready(url: str, health: str) -> None:
    for _ in range(120):
        try:
            urllib.request.urlopen(health, timeout=1)
            webbrowser.open(url)
            return
        except Exception:
            time.sleep(1)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()

    try:
        import fastapi, uvicorn  # noqa: F401
    except ImportError:
        print("Missing packages. Run:  pip install -r backend/requirements.txt")
        return 1

    env = dict(os.environ, AGRONEX_JWT_SECRET=os.environ.get("AGRONEX_JWT_SECRET") or secret())
    url = f"http://{a.host}:{a.port}/"
    if not a.no_browser:
        threading.Thread(target=open_when_ready, args=(url, url + "api/health"), daemon=True).start()
    print(f"AgroNex AI -> {url}   (API docs: {url}docs)   Ctrl+C to stop")
    return subprocess.call(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", a.host, "--port", str(a.port)],
        cwd=BACKEND, env=env)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        pass
