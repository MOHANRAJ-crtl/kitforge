"""Capture WebP catalogue images from the GLB models with a local Vite server."""

import base64
import io
import os
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

from PIL import Image
from playwright.sync_api import sync_playwright

PALETTES = [
    ("#171b19", "#c6ff00", "#a2ada8"),
    ("#163e7e", "#75d1f0", "#ffffff"),
    ("#a72835", "#ffe1cf", "#ffffff"),
    ("#663ca4", "#f0aaed", "#ffffff"),
]
FAMILIES = (
    "jersey",
    "polo",
    "sleeveless",
    "long",
    "shorts",
    "skirt",
    "trousers",
    "hoodie",
    "kit",
    "cricket-kit",
    "tracksuit",
    "vneck", "football", "cycling", "singlet",
)
BROWSER_ARGS = [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--disable-gpu-sandbox",
]
ROOT = Path(__file__).resolve().parents[1] / "public" / "art" / "products"
BASE = os.getenv("KITFORGE_TEST_URL", "http://127.0.0.1:5173")


def photograph(page, family, colors, side):
    page.evaluate("(args) => window.renderGarment(...args)", [family, *colors, side])
    page.wait_for_timeout(285)
    for _ in range(60):
        png = page.locator("canvas").evaluate(
            "(element) => element.toDataURL('image/png').split(',')[1]"
        )
        art = Image.open(io.BytesIO(base64.b64decode(png))).convert("RGBA")
        box = art.getchannel("A").getbbox()
        if box and box[2] - box[0] > 40 and box[3] - box[1] > 60:
            return art
        page.wait_for_timeout(200)
    raise RuntimeError(f"Empty WebGL render for {family} {colors} {side}")


with TemporaryDirectory() as temporary, sync_playwright() as playwright:
    staging = Path(os.environ.get("KITFORGE_RENDER_STAGE", temporary))
    staging.mkdir(parents=True, exist_ok=True)
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH") or None, args=BROWSER_ARGS
    )
    families = os.getenv("KITFORGE_RENDER_FAMILIES", ",".join(FAMILIES)).split(",")
    for family in families:
        page = browser.new_page(viewport={"width": 420, "height": 420})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"{BASE}/__render?family={family}", wait_until="domcontentloaded")
        page.wait_for_function("typeof window.renderGarment === 'function'")
        page.locator("canvas").wait_for()
        page.wait_for_timeout(400)
        for original in PALETTES:
            variants = [
                original,
                (original[1], original[0], original[2]),
                (original[2], original[0], original[1]),
            ]
            for colors in variants:
                prefix = original[0].lstrip("#")
                if colors[0] != original[0]:
                    prefix += "-" + colors[0].lstrip("#")
                for side in ("Front", "Back"):
                    path = staging / f"{family}-{prefix}-{side.lower()}.webp"
                    if not path.exists():
                        art = photograph(page, family, colors, side)
                        art.save(path, quality=87)
        if errors:
            raise RuntimeError(errors)
        page.close()
        print(f"Rendered {family}", flush=True)
    browser.close()
    if not os.getenv("KITFORGE_RENDER_SKIP_COPY"):
        copytree(staging, ROOT, dirs_exist_ok=True)
