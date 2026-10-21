"""Assemble the static site.

Pages live in _src/pages/*.html and start with a <!--meta ... --> block
(out, path, nav, title, description). Each page is wrapped in
_src/layout.html; {{> name}} pulls in _src/partials/name.html.

Images are written in the sources as /assets/img/<name>.jpg (the masters in
_src/img). The build swaps each one for the WebP sizes made by
optimize_assets.py, with srcset/sizes so browsers fetch only what they need.

Run:  python optimize_assets.py && python build.py
"""
import html
import re
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "_src"
NAV_KEYS = ("home", "hotel", "rooms", "contact")
IMG_DIR = ROOT / "assets" / "img"

# Rendered width of a photo, by the nearest layout class around it
SIZES = (
    # phone heroes are tall, so a landscape photo is shown far wider than the screen
    ("hero__media", "(max-width: 900px) 250vw, 100vw"),
    ('class="feature"', "(max-width: 560px) 72vw, (max-width: 1000px) 38vw, 240px"),
    ("intro__photos", "(max-width: 900px) 60vw, 420px"),
    ("gallery", "(max-width: 760px) 100vw, 720px"),
    ("facilities__media", "(max-width: 900px) 100vw, 42vw"),
    ("room-card", "(max-width: 760px) 100vw, 720px"),
)
DEFAULT_SIZES = "(max-width: 900px) 100vw, 720px"


def webp_width(path):
    """Pixel width of a WebP file, read from its header."""
    b = path.read_bytes()[:30]
    if b[12:16] == b"VP8 ":
        return int.from_bytes(b[26:28], "little") & 0x3FFF
    if b[12:16] == b"VP8L":
        return (int.from_bytes(b[21:23], "little") & 0x3FFF) + 1
    return int.from_bytes(b[24:27], "little") + 1  # VP8X


def variants(stem):
    files = sorted(IMG_DIR.glob(f"{stem}-*.webp"), key=webp_width)
    if not files:
        raise FileNotFoundError(f"no WebP sizes for {stem}: run optimize_assets.py")
    return [(f"/assets/img/{f.name}", webp_width(f)) for f in files]


def responsive_images(text):
    def img(m):
        tag, stem = m.group(0), m.group(1)
        vs = variants(stem)
        before = text[max(0, m.start() - 500):m.start()]
        found = [(before.rfind(key), sizes) for key, sizes in SIZES if key in before]
        sizes = max(found)[1] if found else DEFAULT_SIZES
        mid = next((u for u, w in vs if w >= 900), vs[-1][0])
        srcset = ", ".join(f"{u} {w}w" for u, w in vs)
        tag = tag.replace(f'src="/assets/img/{stem}.jpg"', f'src="{mid}" srcset="{srcset}" sizes="{sizes}"')
        return tag.replace(' loading="lazy"', ' loading="lazy" decoding="async"')
    text = re.sub(r'<img [^>]*src="/assets/img/([\w.-]+)\.jpg"[^>]*>', img, text)
    # links to a full-size photo (gallery) open the largest version
    return re.sub(r'href="/assets/img/([\w.-]+)\.jpg"', lambda m: f'href="{variants(m.group(1))[-1][0]}"', text)


def parse_meta(text):
    m = re.match(r"\s*<!--meta\n(.*?)\n-->\n", text, re.S)
    if not m:
        raise ValueError("missing <!--meta--> block")
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines() if line.strip())
    return meta, text[m.end():]


def include_partials(text):
    return re.sub(
        r"\{\{> (\w+)\}\}",
        lambda m: (SRC / "partials" / f"{m.group(1)}.html").read_text(encoding="utf-8").rstrip("\n"),
        text,
    )


def build():
    layout = (SRC / "layout.html").read_text(encoding="utf-8")
    for page in sorted((SRC / "pages").glob("*.html")):
        meta, body = parse_meta(page.read_text(encoding="utf-8"))
        out = layout
        for key in NAV_KEYS:
            current = ' aria-current="page"' if meta["nav"] == key else ""
            out = out.replace(f"{{{{current:{key}}}}}", current)
        out = (out.replace("{{title}}", html.escape(meta["title"]))
                  .replace("{{description}}", html.escape(meta["description"]))
                  .replace("{{path}}", meta["path"])
                  .replace("{{content}}", include_partials(body).rstrip("\n")))
        out = responsive_images(out)
        dest = ROOT / meta["out"]
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(out, encoding="utf-8")
        print(f"built {meta['out']}")


if __name__ == "__main__":
    build()
