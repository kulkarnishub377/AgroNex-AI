"""Opens the website in a real browser, once against a running server and once in demo mode, and walks every page.

Needs `pip install playwright` and Chrome or `playwright install chromium`; skipped when they are missing.
The server gets a temporary database, no trained models and no internet access.
"""
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

sync_api = pytest.importorskip("playwright.sync_api")
ROOT = Path(__file__).resolve().parents[2]
DEAD_PROXY = "http://127.0.0.1:9"  # nothing listens there: every outside request of the server fails at once
FARMER, ADMIN = ("9999900001", "demo123"), ("9999900000", "admin123")
# every signed-in page of js/app.js, so a new page is covered without editing this file
ROUTES = [p for p, rest in re.findall(r"r\.register\('(/[^':]*)', \{([^}]*)\}", (ROOT / "js/app.js").read_text(encoding="utf8"))
          if "auth: true" in rest and "roles" not in rest]
RAW_KEY = re.compile(r"\b(?:dec|dz|nt|fm|common|nav|disease|irrigation|calendar|mandi|report)\.[a-z][\w.]+\b")


@pytest.fixture(scope="module")
def browser():
    with sync_api.sync_playwright() as pw:
        for kw in ({"channel": "chrome"}, {}):
            try:
                b = pw.chromium.launch(**kw)
                break
            except sync_api.Error:
                continue
        else:
            pytest.skip("no Chrome or Chromium for playwright")
        yield b
        b.close()


@pytest.fixture(scope="module")
def server(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("site")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {**os.environ, "AGRONEX_DATABASE_URL": f"sqlite:///{(tmp / 'test.db').as_posix()}", "AGRONEX_JWT_SECRET": "test" * 10,
           "AGRONEX_SEED_DEMO": "1", "AGRONEX_MODELS_DIR": str(tmp), "HTTPS_PROXY": DEAD_PROXY, "HTTP_PROXY": DEAD_PROXY}
    log = open(tmp / "server.log", "w")
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)], cwd=ROOT / "backend",
                            env=env, stdout=log, stderr=subprocess.STDOUT)
    url = f"http://127.0.0.1:{port}/"
    try:
        for _ in range(120):
            try:
                urllib.request.urlopen(url + "api/health", timeout=1)
                break
            except OSError:
                assert proc.poll() is None, (tmp / "server.log").read_text()
                time.sleep(0.25)
        yield url
    finally:
        proc.terminate()
        proc.wait(10)
        log.close()


_cdn: dict[str, dict] = {}


def _outside(route):
    """Style and chart libraries are downloaded once per run; live weather and prices are refused, so pages show saved data."""
    url = route.request.url
    if re.search(r"^https://[^/]*(tailwindcss|jsdelivr|googleapis\.com/css|gstatic)", url):
        if url not in _cdn:
            r = route.fetch()
            _cdn[url] = {"status": r.status, "headers": r.headers, "body": r.body()}
        route.fulfill(**_cdn[url])
    else:
        route.abort("connectionrefused")


class Site:
    """A signed-in browser tab that remembers everything that went wrong in it."""

    def __init__(self, browser, url, lang, width, account=FARMER):
        self.ctx = browser.new_context(viewport={"width": width, "height": 850})
        self.ctx.route(re.compile(r"^https://"), _outside)
        self.ctx.add_init_script(f"localStorage.agronex_lang = localStorage.agronex_lang || '\"{lang}\"'")
        self.page, self.problems = self.ctx.new_page(), []
        self.page.on("pageerror", lambda e: self.problems.append(f"script error: {e}"))
        self.page.on("console", lambda m: self.problems.append(f"console: {m.text}")
                     if m.type == "error" and "ERR_CONNECTION_REFUSED" not in m.text else None)
        self.page.on("response", lambda r: self.problems.append(f"{r.status} {r.url}") if r.status >= 400 and "/api/" in r.url else None)
        self.page.goto(url + "#/login")
        self.page.wait_for_selector("form")
        env = self.page.evaluate("([p, w]) => AgroNex.api.auth.login({phone: p, password: w})", list(account))
        assert env["ok"], env
        self.mode = self.page.evaluate("AgroNex.http.dataMode()")

    def open(self, route):
        self.page.evaluate("r => { window.shown = false; const off = () => { window.shown = true; }; AgroNex.events.on('route', off);"
                           " AgroNex.router.navigate(r); }", route)
        self.page.wait_for_function("window.shown && !document.querySelector('#app-view .an-spinner')", timeout=15000)
        return self.page.inner_text("#app-view")

    def check(self, route):
        self.problems.clear()
        text = self.open(route)
        found = [f"{route}: {p}" for p in self.problems]
        if RAW_KEY.search(text):
            found.append(f"{route}: untranslated {RAW_KEY.findall(text)[:5]}")
        over = self.page.evaluate("document.documentElement.scrollWidth - innerWidth")
        if over > 0:
            found.append(f"{route}: {over}px wider than the screen")
        if len(text) < 60:
            found.append(f"{route}: nearly empty page: {text!r}")
        return found


@pytest.fixture()
def site(browser, request):
    opened = []

    def _open(*a, **k):
        opened.append(Site(browser, *a, **k))
        return opened[-1]
    yield _open
    for s in opened:
        s.ctx.close()


@pytest.mark.parametrize("lang,width", [("en", 1366), ("mr", 390)])
def test_walk_with_server(site, server, lang, width):
    s = site(server, lang, width)
    assert s.mode == "remote"
    assert [p for r in ROUTES for p in s.check(r)] == []
    assert "Demo Farm" in s.open("/dashboard")


@pytest.mark.parametrize("lang,width", [("hi", 390), ("en", 1366)])
def test_walk_demo(site, lang, width):
    s = site((ROOT / "index.html").as_uri(), lang, width)
    assert s.mode == "demo"
    assert [p for r in ROUTES for p in s.check(r)] == []


def test_admin_with_server(site, server):
    s = site(server, "en", 1366, ADMIN)
    assert s.check("/admin") + s.check("/dashboard") == []


def test_farmer_story_with_server(site, server):
    """Add a farm and a crop, tick off a task, and find it all again after reloading the page."""
    s = site(server, "en", 1366)
    s.open("/farms")
    out = s.page.evaluate("""async () => {
        const f = await AgroNex.api.farms.create({name: 'River plot', lat: 19.6, lon: 74.6, areaAcres: 2, soilType: 'loam', irrigationMethod: 'drip'});
        const c = await AgroNex.api.farms.addCrop(f.data.id, {cropKey: 'wheat', areaAcres: 2, sowingDate: AgroNex.util.addDays(AgroNex.util.isoDate(), -20)});
        AgroNex.store.setActiveFarmId(f.data.id);
        return [f.ok, c.ok, f.data.id];
    }""")
    assert out[:2] == [True, True]
    assert "River plot" in s.page.inner_text("#an-rail")
    s.open("/calendar")
    row = s.page.locator("li:has([data-action=toggle])").filter(has_text="Upcoming").first
    title = row.locator("strong").inner_text()
    row.locator("[data-action=toggle]").click()
    s.page.wait_for_function("document.querySelector('#an-toasts, .an-toast')")
    s.page.reload()
    s.page.wait_for_selector("#cal-body li")
    s.page.click("[data-action=filterStatus][data-st=done]")
    assert title in s.page.inner_text("#cal-body")
    s.open("/advisor")
    assert "Wheat" in s.page.inner_text("#adv-sel")
    s.open("/disease")
    s.page.set_input_files("#dz-file", {"name": "leaf.png", "mimeType": "image/png", "buffer": _leaf()})
    s.page.click("#dz-analyze")
    s.page.wait_for_selector("#dz-history [data-action=compare]")
    assert "Closest match" in s.page.inner_text("#dz-result")
    assert s.problems == []


def _leaf() -> bytes:
    from io import BytesIO
    from PIL import Image
    b = BytesIO()
    Image.new("RGB", (300, 300), (60, 140, 50)).save(b, "PNG")
    return b.getvalue()


def test_wrong_password_message(site, server, browser):
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(server + "#/login")
    for _ in range(6):
        page.wait_for_selector("form")
        page.fill("input[name=phone]", "9812345678")
        page.fill("input[name=password]", "wrong-pass")
        with page.expect_response("**/api/auth/login") as r:
            page.click("form button[type=submit]")
    assert r.value.status == 429
    page.wait_for_selector("text=15 minutes")
    ctx.close()


@pytest.mark.parametrize("name", sorted(p.name for p in (ROOT / "tests").glob("*.html")))
def test_check_pages(browser, name):
    """tests/*.html: the engine checks and the dictionary audit."""
    page = browser.new_page()
    page.goto((ROOT / "tests" / name).as_uri())
    page.wait_for_function("/PASS|FAIL/.test(document.title)", timeout=20000)
    assert "PASS" in page.title(), page.inner_text("body")[:2000]
    page.close()


def test_opens_without_internet_after_one_visit(site, server):
    """The service worker keeps the site itself; server answers are not kept."""
    s = site(server, "en", 1366)
    s.page.evaluate("() => navigator.serviceWorker.ready")
    s.page.wait_for_function("caches.keys().then(k => k.length > 0)")
    stored = s.page.evaluate("caches.open('agronex-v1').then(c => c.keys()).then(k => k.map(r => r.url))")
    assert any(u.endswith("/js/views/mandi.js") for u in stored) and any(u.endswith("/js/api/api.js") for u in stored) and any(u.endswith("/assets/css/theme.css") for u in stored)
    s.ctx.set_offline(True)
    s.page.reload()
    s.page.wait_for_selector("#app-view .an-view")  # a server account is told it is offline; its records are not stored
    assert not s.page.evaluate("caches.open('agronex-v1').then(c => c.keys()).then(k => k.some(r => new URL(r.url).pathname.startsWith('/api/')))")
    assert s.page.evaluate("typeof AgroNex.views.mandi.render") == "function"


def test_report_shows_the_farm(site, server):
    s = site(server, "en", 1366)
    s.open("/report")
    s.page.wait_for_selector(".an-report-part")
    text = s.page.inner_text("#app-view")
    assert "Demo Farm" in text and "Tomato" in text
    s.page.emulate_media(media="print")
    assert not s.page.is_visible("#an-rail") and s.page.is_visible("#rp-body")

