"""Create the web-ready assets from the masters in _src/.

  _src/img/*.jpg       -> assets/img/<name>-480.webp, -960.webp (+ -1600.webp for hero photos)
  _src/img/deco/*.jpg  -> assets/img/deco/<name>.webp
  _src/fonts/*.ttf     -> assets/fonts/<name>.woff2 (Latin subset)

Only files that are missing or older than their master are regenerated.
Needs Pillow; fonts also need fonttools + brotli.

Run:  python optimize_assets.py   (then python build.py)
"""
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent
SRC = ROOT / "_src"
OUT_IMG = ROOT / "assets" / "img"
OUT_FONTS = ROOT / "assets" / "fonts"
WIDTHS = (480, 960, 1600)
QUALITY = 72

# Characters the site uses: Basic Latin, Latin-1, dashes, quotes, bullet, ellipsis, arrow
FONT_UNICODES = "U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026,U+2192"


def stale(target, source):
    return not target.exists() or target.stat().st_mtime < source.stat().st_mtime


def hero_images():
    """Photos used in a full-width hero: the only ones that need the 1600px size."""
    names = set()
    for page in (SRC / "pages").glob("*.html"):
        for block in re.findall(r'class="hero__media">(.*?)</div>', page.read_text(encoding="utf-8"), re.S):
            names.update(re.findall(r'/assets/img/([\w.-]+)\.jpg', block))
    return names


def photos():
    heroes = hero_images()
    for src in sorted((SRC / "img").glob("*.jpg")):
        with Image.open(src) as im:
            im = im.convert("RGB")
            for w in WIDTHS:
                if w == 1600 and src.stem not in heroes:
                    (OUT_IMG / f"{src.stem}-1600.webp").unlink(missing_ok=True)
                    continue
                smaller = [x for x in WIDTHS if x < w]
                if smaller and im.width <= smaller[-1]:
                    continue  # the previous size already holds the full photo
                dest = OUT_IMG / f"{src.stem}-{w}.webp"
                if not stale(dest, src):
                    continue
                size = (w, round(im.height * w / im.width)) if w < im.width else im.size
                im.resize(size, Image.LANCZOS).save(dest, "WEBP", quality=QUALITY, method=6)
                print("img ", dest.name)


def deco():
    (OUT_IMG / "deco").mkdir(parents=True, exist_ok=True)
    for src in sorted((SRC / "img" / "deco").glob("*.jpg")):
        dest = OUT_IMG / "deco" / f"{src.stem}.webp"
        if stale(dest, src):
            with Image.open(src) as im:
                im.save(dest, "WEBP", quality=70, method=6)
            print("deco", dest.name)


def share_image():
    """1200x630 JPG for link previews (WhatsApp, Facebook, etc. expect JPG)."""
    src, dest = SRC / "img" / "IMG_4163-1.jpg", OUT_IMG / "og-image.jpg"
    if stale(dest, src):
        with Image.open(src) as im:
            im = im.convert("RGB")
            scale = max(1200 / im.width, 630 / im.height)
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
            left, top = (im.width - 1200) // 2, (im.height - 630) // 2
            im.crop((left, top, left + 1200, top + 630)).save(dest, "JPEG", quality=78, optimize=True, progressive=True)
        print("og  ", dest.name)


def fonts():
    try:
        from fontTools import subset
    except ImportError:
        print("fonttools not installed: skipping fonts")
        return
    for src in sorted((SRC / "fonts").glob("*.ttf")):
        dest = OUT_FONTS / f"{src.stem}.woff2"
        if stale(dest, src):
            subset.main([str(src), f"--unicodes={FONT_UNICODES}", "--flavor=woff2",
                         "--layout-features=*", f"--output-file={dest}"])
            print("font", dest.name)


if __name__ == "__main__":
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    OUT_FONTS.mkdir(parents=True, exist_ok=True)
    photos()
    deco()
    share_image()
    fonts()
