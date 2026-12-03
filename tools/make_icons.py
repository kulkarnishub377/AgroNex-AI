"""Generate AgroNex AI brand assets: SVG logo/favicon + PNG/ICO favicons, social image, web manifest.

Run from the repo root:  python tools/make_icons.py
Needs Pillow only. Colours follow the "Midnight Emerald" theme (see docs/PLAN.md).
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"
IMG.mkdir(parents=True, exist_ok=True)

BG = "#022c22"       # midnight emerald
EMERALD = "#10b981"
EMERALD_DK = "#047857"
EMERALD_LT = "#6ee7b7"
AMBER = "#F59E0B"
WHITE = "#ecfdf5"

# ---- geometry on a 512 canvas ------------------------------------------------
LEAF = [(256, 96), (360, 150, 400, 250, 330, 350), (300, 392, 270, 410, 256, 416),
        (242, 410, 212, 392, 182, 350), (112, 250, 152, 150, 256, 96)]
# vein: stem + 3 branch pairs; each branch ends in an "AI node"
STEM = ((256, 416), (256, 170))
BRANCHES = [((256, 330), (320, 280)), ((256, 330), (192, 280)),
            ((256, 270), (310, 222)), ((256, 270), (202, 222)),
            ((256, 215), (292, 178)), ((256, 215), (220, 178))]
NODES = [(320, 280), (192, 280), (310, 222), (202, 222), (292, 178), (220, 178), (256, 170)]

LEAF_PATH = ("M256 96 C360 150 400 250 330 350 C300 392 270 410 256 416 "
             "C242 410 212 392 182 350 C112 250 152 150 256 96 Z")


def mark_svg(with_bg: bool = True, rounded: int = 112) -> str:
    bg = f'<rect width="512" height="512" rx="{rounded}" fill="{BG}"/>' if with_bg else ""
    branches = "".join(f'<path d="M{a[0]} {a[1]} L{b[0]} {b[1]}"/>' for a, b in BRANCHES)
    nodes = "".join(f'<circle cx="{x}" cy="{y}" r="{11 if (x, y) != (256, 170) else 14}"/>' for x, y in NODES)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="AgroNex AI">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{EMERALD_LT}"/><stop offset="0.55" stop-color="{EMERALD}"/><stop offset="1" stop-color="{EMERALD_DK}"/>
    </linearGradient>
  </defs>
  {bg}
  <path d="{LEAF_PATH}" fill="url(#g)"/>
  <g stroke="{BG}" stroke-width="12" stroke-linecap="round" fill="none"><path d="M256 416 L256 170"/>{branches}</g>
  <g fill="{AMBER}">{nodes}</g>
</svg>
'''


# Horizontal logo layout (canvas 1240 x 512). Text widths are measured and then pinned with
# SVG textLength, so a substituted font on another machine is squeezed to the same width and
# can never overflow the canvas or collide with the mark.
LW, LH = 1240, 512
TEXT_X = 540
WORD_SIZE, AI_SIZE, TAG_SIZE = 128, 60, 29
TAG = "Intelligent Agriculture. Smarter Decisions."


def _measure(text, size, bold):
    return ImageFont.truetype(_font_path(bold), size).getlength(text) if _font_path(bold) else len(text) * size * 0.55


def _font_path(bold=True):
    for name in (("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf") if bold else ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf")):
        try:
            ImageFont.truetype(name, 10)
            return name
        except OSError:
            continue
    return None


def logo_svg() -> str:
    word_w = _measure("AgroNex", WORD_SIZE, True)
    tag_w = _measure(TAG, TAG_SIZE, False)
    inner = mark_svg(with_bg=False).split("<defs>")[1].split("</svg>")[0]
    fam = "'Segoe UI', Inter, Arial, sans-serif"
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {LW} {LH}" role="img" aria-label="AgroNex AI - Intelligent Agriculture. Smarter Decisions.">
  <defs>{inner.split("</defs>")[0]}</defs>
  <rect width="{LW}" height="{LH}" rx="56" fill="{BG}"/>
  <g transform="translate(40 0)">{inner.split("</defs>")[1]}</g>
  <text x="{TEXT_X}" y="262" font-family="{fam}" font-size="{WORD_SIZE}" font-weight="700" textLength="{word_w:.0f}" lengthAdjust="spacingAndGlyphs" fill="{WHITE}">Agro<tspan fill="{EMERALD}">Nex</tspan></text>
  <text x="{TEXT_X + 4}" y="334" font-family="{fam}" font-size="{AI_SIZE}" font-weight="700" letter-spacing="10" fill="{AMBER}">AI</text>
  <text x="{TEXT_X + 4}" y="404" font-family="{fam}" font-size="{TAG_SIZE}" textLength="{tag_w:.0f}" lengthAdjust="spacingAndGlyphs" fill="{EMERALD_LT}">{TAG}</text>
</svg>
'''


def logo_png():
    img = Image.new("RGBA", (LW, LH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, LW - 1, LH - 1], radius=56, fill=BG)
    mark = render_mark(512, with_bg=False)
    img.alpha_composite(mark, (40, 0))
    wf = font(WORD_SIZE)
    d.text((TEXT_X, 262), "Agro", font=wf, fill=WHITE, anchor="ls")
    d.text((TEXT_X + d.textlength("Agro", font=wf), 262), "Nex", font=wf, fill=EMERALD, anchor="ls")
    d.text((TEXT_X + 4, 334), "AI", font=font(AI_SIZE), fill=AMBER, anchor="ls")
    d.text((TEXT_X + 4, 404), TAG, font=font(TAG_SIZE, bold=False), fill=EMERALD_LT, anchor="ls")
    return img


# ---- raster drawing (Pillow) ---------------------------------------------------
def bezier(p0, p1, p2, p3, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        pts.append((u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]))
    return pts


def leaf_polygon():
    pts, cur = [], LEAF[0]
    for seg in LEAF[1:]:
        pts += bezier(cur, seg[0:2], seg[2:4], seg[4:6])
        cur = seg[4:6]
    return pts


def gradient_leaf(size):
    """Leaf filled with a diagonal emerald gradient, as an RGBA layer of `size`."""
    s = size / 512
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).polygon([(x * s, y * s) for x, y in leaf_polygon()], fill=255)
    grad = Image.new("RGBA", (size, size))
    c0, c1, c2 = (110, 231, 183), (16, 185, 129), (4, 120, 87)
    px = grad.load()
    for yy in range(size):
        for xx in range(size):
            t = (xx + yy) / (2 * size)
            a, b, k = (c0, c1, t / 0.55) if t < 0.55 else (c1, c2, (t - 0.55) / 0.45)
            px[xx, yy] = tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3)) + (255,)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(grad, (0, 0), mask)
    return out


def render_mark(size, with_bg=True, pad=0.0):
    SS = 4  # supersample for smooth edges
    big = size * SS
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if with_bg:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * 112 / 512), fill=BG)
    # optional inner padding (maskable icons need a safe zone)
    inner = int(big * (1 - 2 * pad))
    off = (big - inner) // 2
    layer = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    leaf = gradient_leaf(inner)
    layer.paste(leaf, (off, off), leaf)
    ld = ImageDraw.Draw(layer)
    k = inner / 512
    w = max(2, int(12 * k))
    def P(p): return (off + p[0] * k, off + p[1] * k)
    ld.line([P(STEM[0]), P(STEM[1])], fill=BG, width=w)
    for a, b in BRANCHES:
        ld.line([P(a), P(b)], fill=BG, width=w)
    for x, y in NODES:
        r = (14 if (x, y) == (256, 170) else 11) * k
        cx, cy = P((x, y))
        ld.ellipse([cx - r, cy - r, cx + r, cy + r], fill=AMBER)
    img.alpha_composite(layer)
    return img.resize((size, size), Image.LANCZOS)


def font(size, bold=True):
    for name in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf") if bold else ("segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def social_image():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    for i in range(H):  # subtle vertical glow
        c = int(8 + 22 * (1 - i / H))
        d.line([(0, i), (W, i)], fill=(2, 44 + c // 2, 34 + c // 2))
    mark = render_mark(360)
    img.paste(mark, (90, 135), mark)
    d.text((500, 175), "Agro", font=font(120), fill=WHITE)
    d.text((500 + d.textlength("Agro", font=font(120)), 175), "Nex", font=font(120), fill=EMERALD)
    d.text((502, 305), "AI", font=font(64), fill=AMBER)
    d.text((502, 400), "Intelligent Agriculture. Smarter Decisions.", font=font(32, bold=False), fill=EMERALD_LT)
    d.text((502, 470), "Disease detection  |  Irrigation  |  Crop advice", font=font(26, bold=False), fill="#a7f3d0")
    return img


def main():
    (IMG / "logo-mark.svg").write_text(mark_svg(), encoding="utf-8")
    (IMG / "logo.svg").write_text(logo_svg(), encoding="utf-8")
    logo_png().save(IMG / "logo.png")
    (ROOT / "favicon.svg").write_text(mark_svg(), encoding="utf-8")

    sizes = {"favicon-16.png": 16, "favicon-32.png": 32, "apple-touch-icon.png": 180,
             "icon-192.png": 192, "icon-512.png": 512}
    for name, s in sizes.items():
        render_mark(s).save(IMG / name)
    # maskable: full-bleed background + safe-zone padding so OS cropping never clips the leaf
    render_mark(512, pad=0.12).save(IMG / "icon-maskable-512.png")
    render_mark(256).save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    social_image().save(IMG / "social-card.png")

    manifest = {
        "name": "AgroNex AI", "short_name": "AgroNex",
        "description": "Intelligent Agriculture. Smarter Decisions.",
        "start_url": "./", "scope": "./", "display": "standalone",
        "background_color": BG, "theme_color": BG,
        "icons": [
            {"src": "assets/img/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "assets/img/icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "assets/img/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }
    (ROOT / "site.webmanifest").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("wrote assets to", IMG, "and root favicon.svg/favicon.ico/site.webmanifest")


if __name__ == "__main__":
    main()
