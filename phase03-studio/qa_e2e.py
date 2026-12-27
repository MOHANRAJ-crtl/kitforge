"""Full-stack isolated Playwright QA suite for KITFORGE release.
Spawns an isolated temp-SQLite FastAPI backend + built Vite assets, captures
fresh screenshots in evidence/release/, asserts flows, and cleans up."""
import json
import os
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "evidence" / "release"
OUT.mkdir(parents=True, exist_ok=True)
PORT = int(os.getenv("KITFORGE_QA_PORT", "8765"))
URL = f"http://127.0.0.1:{PORT}"


def make_synthetic_jersey_png(path):
    """Create a 240x280 synthetic navy jersey with cyan diagonal sash & white crest on light grey bg."""
    w, h = 240, 280
    rows = []
    for y in range(h):
        row = bytearray([0])  # filter type 0
        for x in range(w):
            # Light grey studio background
            r, g, b = 215, 220, 226
            # Garment silhouette (sleeves + torso)
            in_torso = 55 <= x <= 185 and 35 <= y <= 248
            in_left_sleeve = 18 <= x < 55 and 40 <= y <= 118 and (y - 40) < (x - 18) * 2.2 + 25
            in_right_sleeve = 185 < x <= 222 and 40 <= y <= 118 and (y - 40) < (222 - x) * 2.2 + 25
            in_collar = 92 <= x <= 148 and 35 <= y <= 55
            if in_collar:
                r, g, b = 0, 188, 212  # cyan collar
            elif in_torso or in_left_sleeve or in_right_sleeve:
                r, g, b = 20, 38, 86  # navy base
                # Cyan diagonal sash
                if in_torso and abs((x - 55) + (y - 240) * 0.65 - 12) < 16:
                    r, g, b = 0, 188, 212
                # Small white crest on chest
                if 78 <= x <= 104 and 74 <= y <= 100 and ((x - 91) ** 2 + (y - 87) ** 2) <= 130:
                    r, g, b = 250, 250, 252
            row.extend([r, g, b])
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def wait_http(url, timeout=25):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status < 500:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Service did not become ready: {url}")


tmpdir = tempfile.TemporaryDirectory()
sample_png = Path(tmpdir.name) / "synthetic-jersey.png"
make_synthetic_jersey_png(sample_png)

be_env = os.environ.copy()
be_env["SQLITE_PATH"] = os.path.join(tmpdir.name, "qa.sqlite3")
be_env["JWT_SECRET"] = "qa-secret-key-at-least-32-characters-long-99999"
be_env["ADMIN_EMAIL"] = "admin@kitforge.test"
be_env["ADMIN_PASSWORD"] = "AdminStrongPass123!"
from qa_storage import isolate_storage
isolate_storage(be_env)
be_env.pop("RAZORPAY_KEY", None)

import shutil
for key in list(be_env):
    if key.startswith(("RAZORPAY","SMTP","SHIPROCKET","RESEND")):
        be_env.pop(key)
target=ROOT/".release-check"/"backend"
target.mkdir(parents=True, exist_ok=True)
be_env["QA_PORT"] = str(PORT)
be_env["QA_DIST"] = str(ROOT / "dist")
assert (ROOT / "dist" / "index.html").is_file(), "Build the current production assets before browser QA"
for file in (ROOT/"backend").glob("*.py"):
    shutil.copy(file,target)
be = subprocess.Popen(
    [str(ROOT / ".venv" / "Scripts" / "python.exe"), "-c",
     'import os, pathlib, serve, uvicorn; serve.dist = pathlib.Path(os.environ["QA_DIST"]); '
     'uvicorn.run(serve.app, host="127.0.0.1", port=int(os.environ["QA_PORT"]), log_level="warning")'],
    cwd=str(target),
    env=be_env,
)
errors = []
try:
    wait_http(URL + "/api/health")
    wait_http(URL + "/")
    print("Servers up", flush=True)

    with sync_playwright() as pw:
        if os.getenv("CHECK_MULTIUSER"):
            from multiuser_checks import run
            run(pw, URL, be_env["ADMIN_PASSWORD"])
            sys.exit(0)
        if os.getenv("CHECK_BROWSER_MATRIX"):
            from stability_checks import run_browser_matrix
            run_browser_matrix(pw, URL)
            sys.exit(0)
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        if os.getenv("CHECK_PHONE_RELEASE"):
            from stability_checks import run_phone_and_fallback
            run_phone_and_fallback(browser, URL)
            browser.close()
            sys.exit(0)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.set_default_timeout(24000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)

        page.on("response",lambda r:errors.append(str(r.status)+" "+r.url.split("?")[0]) if r.status>=400 else None)
        page.goto(URL+"/")
        page.locator(".header").wait_for()
        locale = page.locator(".kf-language select")
        assert locale.locator("option").all_text_contents() == ["English", "தமிழ் — Tamil", "हिन्दी — Hindi"]
        assert locale.evaluate("el => getComputedStyle(el).opacity") == "1"
        if not os.getenv("CHECK_VISUAL_RELEASE") and not os.getenv("CHECK_TEXT_RELEASE"):
            page.locator(".kf-sport-picker button").get_by_text("Football", exact=True).click()
            assert page.locator(".kf-sport-caption a").get_attribute("href") == "/sports/football"
            page.locator(".kf-kit-flip").first.click()
            assert page.locator(".kf-kit-art img").first.get_attribute("src").endswith("-back.webp")
            page.locator(".kf-sample-list").get_by_role("button", name="Relay", exact=True).click()
            assert page.get_by_role("link", name="Open this design in Studio").get_attribute("href").endswith("?look=relay")
        if os.getenv("CHECK_STABILITY_RELEASE"):
            from stability_checks import run_stability
            run_stability(pw, browser, page, URL, tmpdir.name, OUT)
            assert not errors, errors[:8]
            sys.exit(0)
        if os.getenv("CHECK_ARTWORK_RELEASE"):
            from artwork_checks import run_artwork
            run_artwork(page, URL, tmpdir.name, OUT)
            assert not errors, errors[:8]
            sys.exit(0)

        if os.getenv("CHECK_POLISH_RELEASE"):
            page.locator(".kf-discovery").wait_for()
            page.wait_for_function('document.querySelector(".brand-hero video").currentTime > 0')
            sports = ["cricket", "football", "kabaddi", "basketball", "volleyball", "badminton", "tennis", "field-hockey"]
            for i, sport in enumerate(sports):
                page.locator(".kf-sport-picker button").nth(i).click()
                feature = page.locator(f'.kf-sport-feature[data-sport="{sport}"] img')
                feature.scroll_into_view_if_needed()
                page.wait_for_function("selector => document.querySelector(selector)?.naturalWidth > 0",
                                       arg=f'.kf-sport-feature[data-sport="{sport}"] img')
                assert page.locator(".kf-sport-caption a").get_attribute("href") == "/sports/" + sport
            page.locator(".kf-sport-picker").get_by_role("button", name="Football").click()
            for width in [390, 768, 1440]:
                page.set_viewport_size({"width": width, "height": 900})
                for section in [".kf-discovery", ".kf-featured", ".kf-design-lab", ".kf-detail-story", ".kf-closing"]:
                    page.locator(section).scroll_into_view_if_needed()
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), (width, section)
                    if os.getenv("CAPTURE_RELEASE") and width in (390, 1440):
                        page.screenshot(path=OUT / f"v121-{width}-{section.removeprefix('.kf-')}.png")
            page.locator(".kf-design-preview").get_by_role("button", name="Back view").click()
            assert page.locator(".kf-design-art img").get_attribute("src") == "/art/forge/relay-back.webp"
            page.wait_for_function('document.querySelector(".kf-design-art img").naturalWidth > 0')
            assert page.locator(".kf-detail-story img").count() == 3
            page.wait_for_function('document.querySelector(".kf-closing img").naturalWidth > 0')
            page.emulate_media(reduced_motion="reduce")
            assert page.locator(".kf-design-art").evaluate("el => getComputedStyle(el).animationName") == "none"
            pending = []
            page.route("**/models/*.glb*", lambda route: pending.append(route))
            with page.expect_request(lambda request: "/models/" in request.url and ".glb" in request.url):
                page.get_by_role("link", name="Open this design in Studio").click()
            page.wait_for_url("**/studio/football-2?look=relay")
            loader = page.locator(".viewport .kf-jersey-loading")
            loader.get_by_text("FORGE ASSEMBLY", exact=True).wait_for()
            assert loader.locator(".forge-left").evaluate("el => getComputedStyle(el).animationName") == "none"
            for _ in range(20):
                if pending:
                    break
                page.wait_for_timeout(50)
            assert pending, "Expected intercepted garment request"
            pending.pop().continue_()
            loader.wait_for(state="detached")
            assert page.locator('.kfhex input[aria-label="HEX"]').input_value() == "#D95B32"
            assert not errors, errors[:10]
            print("All eight sports loaded and linked correctly, three responsive widths passed, Relay transferred, and reduced-motion Forge Assembly cleared after GLB load.", flush=True)
            sys.exit(0)
        page.goto(URL+"/shop")
        page.locator(".header").wait_for()
        # 1. Sign in as admin (isolated temp DB)
        page.goto(URL + "/signin")
        page.get_by_label("Email").fill("admin@kitforge.test")
        page.get_by_label("Password").fill("AdminStrongPass123!")
        page.get_by_role("button", name="Sign in").click()
        page.wait_for_url("**/account")
        print("1. Admin signed in", flush=True)

        if os.getenv("CHECK_VISUAL_RELEASE"):
            for product in ["football-2", "cricket-1"]:
                page.goto(URL + "/studio/" + product)
                area = page.get_by_label("Garment area")
                area.locator("option[value='left shoulder']").wait_for(state="attached")
                page.wait_for_timeout(650)
                for view in ["Front", "Back", "Left", "Right"]:
                    page.locator(".camera").get_by_role("button", name=view, exact=True).click()
                    page.wait_for_timeout(480)
                    page.locator(".viewport").screenshot(path=OUT / f"v11-{product}-{view}.png")
                area.select_option(label="Right shoulder")
                page.get_by_role("button", name="Grass", exact=True).click()
                assert page.locator('.kfhex input[aria-label="HEX"]').input_value() == "#29A11D"
                page.wait_for_timeout(500)
                page.locator(".viewport").screenshot(path=OUT / f"v11-{product}-shoulder.png")
                for label in ["Left shoulder", "Collar"]:
                    area.select_option(label=label)
                    assert page.locator('.kfhex input[aria-label="HEX"]').input_value() != "#29A11D"
            page.goto(URL + "/admin")
            for tab in ["Patterns", "Settings", "Products", "Inventory"]:
                page.locator(".kfa-nav").get_by_role("button", name=tab, exact=True).click()
                control = page.locator(".kfa-main input").first
                control.wait_for()
                background = control.evaluate("el => getComputedStyle(el).backgroundColor")
                assert background == "rgb(13, 17, 16)", (tab, background)
                assert control.evaluate("el => getComputedStyle(el).color") == "rgb(241, 244, 242)"
            page.get_by_role("searchbox", name="Search products").fill("football-2")
            page.get_by_label("Quantity", exact=True).fill("5")
            page.get_by_role("button", name="Save stock").click()
            page.locator(".kfa-row .kfa-pill").get_by_text("Low stock", exact=True).wait_for()
            page.reload()
            page.locator(".kfa-nav").get_by_role("button", name="Inventory", exact=True).click()
            page.get_by_role("searchbox", name="Search products").fill("football-2")
            assert page.get_by_label("Quantity", exact=True).input_value() == "5"
            assert not errors, errors[:6]
            print("Two garments in five views, shoulder isolation, admin contrast and inventory reload passed.", flush=True)
            sys.exit(0)

        if os.getenv("CHECK_EXPERIENCE_RELEASE"):
            starter = ctx.new_page()
            pending_script = []
            pending_catalogue = []
            entry_pattern = "**/assets/index-*.js"
            api_pattern = "**/api/catalogue"
            starter.route(entry_pattern, lambda route: pending_script.append(route))
            starter.route(api_pattern, lambda route: pending_catalogue.append(route))
            starter.goto(URL + "/", wait_until="commit")
            starter.locator("#forge-boot").wait_for(state="visible")
            assert pending_script
            pending_script.pop().continue_()
            starter.unroute(entry_pattern)
            starter.locator("#forge-boot").wait_for(state="detached")
            starter.locator(".kf-catalogue-loading").wait_for()
            starter.wait_for_function('document.querySelector(".brand-hero video").currentTime > 0')
            assert pending_catalogue
            pending_catalogue.pop().abort()
            starter.locator(".site-alert").wait_for()
            starter.unroute(api_pattern)
            starter.locator(".site-alert").get_by_role("button", name="Retry").click()
            starter.locator(".kf-discovery").wait_for()
            starter.locator(".kf-sport-caption a").click()
            starter.wait_for_url("**/sports/*")
            starter.locator("#content.kf-route-enter").wait_for()
            starter.locator(".sport-editorial").wait_for()
            assert starter.locator("#forge-boot").count() == 0
            starter.go_back()
            starter.locator(".kf-discovery").wait_for()
            pending_model = []
            model_pattern = "**/models/*.glb*"
            starter.route(model_pattern, lambda route: pending_model.append(route))
            with starter.expect_request(lambda request: "/models/" in request.url and ".glb" in request.url):
                starter.goto(URL + "/studio/football-2", wait_until="domcontentloaded")
            starter.locator(".viewport .kf-jersey-loading").wait_for()
            for _ in range(20):
                if pending_model:
                    break
                starter.wait_for_timeout(50)
            assert pending_model
            pending_model.pop().continue_()
            starter.locator(".viewport .kf-jersey-loading").wait_for(state="detached")
            starter.unroute(model_pattern)
            starter.close()

            page.goto(URL + "/admin")
            page.locator(".kfa-kpi").first.wait_for()
            assert page.get_by_text("Demo order value", exact=True).count() == 1
            page.locator(".kfa-nav").get_by_role("button", name="Products", exact=True).click()
            page.get_by_role("searchbox", name="Search products").fill("football-2")
            page.locator(".kfa-catalogue-editor").last.locator("summary").click()
            page.locator(".kfa-catalogue-editor[open]").get_by_role("checkbox", name="Junior", exact=True).uncheck()
            page.get_by_role("button", name="Save product").click()
            page.get_by_text("Saved.", exact=True).wait_for()
            page.reload()
            page.locator(".kfa-nav").get_by_role("button", name="Products", exact=True).click()
            page.get_by_role("searchbox", name="Search products").fill("football-2")
            page.locator(".kfa-catalogue-editor").last.locator("summary").click()
            assert not page.get_by_role("checkbox", name="Junior", exact=True).is_checked()
            page.get_by_role("checkbox", name="Junior", exact=True).check()
            page.get_by_role("button", name="Save product").click()
            page.get_by_text("Saved.", exact=True).wait_for()
            page.locator(".kfa-nav").get_by_role("button", name="Patterns", exact=True).click()
            page.get_by_label("Repeating artwork").set_input_files(str(sample_png))
            page.get_by_alt_text("Repeating artwork preview").wait_for()

            for width in [360, 390, 768, 1024, 1280, 1440, 1920]:
                page.set_viewport_size({"width": width, "height": 900})
                for path, marker in [("/", ".kf-discovery"), ("/admin", ".kfa-kpi")]:
                    page.goto(URL + path)
                    page.locator(marker).first.wait_for()
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), (width, path)
                    if os.getenv("CAPTURE_RELEASE") and path == "/" and width in (390,1440):
                        page.locator(".kf-discovery").scroll_into_view_if_needed()
                        page.screenshot(path=OUT / f"v12-home-{width}.png")
                    if path == "/admin" and width <= 820:
                        page.get_by_role("button", name="Toggle admin navigation").click()
                        page.locator(".kfa-nav").get_by_role("button", name="Inventory", exact=True).click()
                        page.get_by_role("searchbox", name="Search products").wait_for()
                        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
                if os.getenv("CAPTURE_RELEASE"):
                    page.screenshot(path=OUT / f"v12-admin-{width}.png")
            assert not errors, errors[:10]
            print("Branded startup, catalogue failure/retry, route transitions, product options, artwork previews and seven responsive widths passed.", flush=True)
            sys.exit(0)

        # 2. Product page -> Studio (Women M 6)
        page.goto(URL + "/product/football-2")
        page.locator(".choice select").nth(0).select_option("Women")
        page.locator(".choice select").nth(1).select_option("M")
        page.locator(".choice input").fill("6")
        page.locator("form").get_by_role("link", name="Customize Now").click()
        page.locator(".kfarea option").nth(9).wait_for(state="attached")
        page.wait_for_timeout(1500)
        if os.getenv("CAPTURE_RELEASE"):
            page.screenshot(path=OUT / "studio-desktop.png")
        print("2. Studio opened", flush=True)

        if os.getenv("CHECK_TEXT_RELEASE"):
            page.get_by_role("button",name="Text",exact=True).click()
            for field,value in [("Team name","TEAM"),("Custom text","CUSTOM"),("Sponsor text","SPONSOR"),("Player name","SIMBA"),("Player number","07")]:
                page.get_by_label(field,exact=True).fill(value)
            page.get_by_role("slider",name="Text size").fill("1.4")
            page.get_by_role("button",name="Impact",exact=False).first.click()
            page.locator("aside input[type=color]").first.fill("#ff0000")
            page.get_by_label("Player name",exact=True).focus()
            assert page.get_by_role("slider",name="Text size").input_value()=="1"
            page.get_by_role("slider",name="Text size").fill("0.7")
            page.get_by_role("button",name="Georgia",exact=False).first.click()
            page.locator("aside input[type=color]").first.fill("#00ffff")
            for field in ["Team name","Custom text","Sponsor text"]:
                page.get_by_label(field,exact=True).focus()
                assert page.get_by_role("slider",name="Text size").input_value()=="1"
            page.get_by_role("button",name="Save design",exact=True).click()
            page.wait_for_timeout(900)
            saved=page.evaluate("""async()=>fetch('/api/designs',{headers:{Authorization:'Bearer '+JSON.parse(localStorage['kitforge:session']).token}}).then(r=>r.json())""")[0]
            assert saved["config"]["typeStyles"]["number"]["size"]==1.4
            assert saved["config"]["typeStyles"]["name"]["size"]==.7
            assert saved["config"]["number"]=="07"
            page.goto(URL+"/studio/football-2?design="+saved["id"])
            page.get_by_role("button",name="Text",exact=True).click()
            page.get_by_label("Player number",exact=True).focus()
            page.wait_for_timeout(700)
            assert page.get_by_role("slider",name="Text size").input_value()=="1.4"
            assert not errors,errors[:6]
            print("Independent five-element styles, fonts, colours, save and reopen passed.",flush=True)
            sys.exit(0)
        if os.getenv("CHECK_DEMO_RELEASE"):
            page.get_by_role("button", name="Review kit").click()
            page.get_by_role("button", name="Add to Cart").click()
            page.get_by_role("link", name="Checkout").click()
            page.get_by_text("Demo checkout. No payment or shipment will occur.").wait_for()
            page.get_by_label("Street address").fill("42 Stadium Road, Block A")
            page.get_by_label("City").fill("Bengaluru")
            page.get_by_label("State").fill("Karnataka")
            page.get_by_label("PIN code").fill("560001")
            page.get_by_label("Mobile number").fill("9876543210")
            page.get_by_text("Save this address to my account at checkout").click()
            page.get_by_role("button", name="Place demo order").click()
            page.wait_for_url("**/orders/*")
            page.get_by_role("heading", name="Simulated fulfillment").wait_for()
            page.get_by_role("button", name="Reorder at current prices").click()
            page.get_by_role("link", name="Checkout").click()
            page.get_by_role("button", name="Use saved address").click()
            assert page.get_by_label("Street address").input_value() == "42 Stadium Road, Block A"
            assert not errors,errors[:6]
            print("Demo checkout, simulated tracking, reorder and saved address passed.",flush=True)
            sys.exit(0)
        lang=page.locator(".kfdesk select").first
        palette_labels = {"en": "Colours"}
        for locale in ("ta", "hi"):
            resource = json.loads((ROOT / "src" / f"{locale}.json").read_text(encoding="utf8"))
            palette_labels[locale] = resource["Colours"]
            assert not palette_labels[locale].isascii()
        for language in ["ta","hi","en"]:
            lang.select_option(language)
            page.wait_for_function("l=>document.documentElement.lang===l",arg=language)
            assert page.locator(".kfarea select").input_value()=="front"
            page.get_by_role("button", name=palette_labels[language], exact=True).wait_for()
        if os.getenv("CHECK_RELEASE_DELTA"):
            for locale in ("ta", "hi"):
                resource = json.loads((ROOT / "src" / f"{locale}.json").read_text(encoding="utf8"))
                lang.select_option(locale)
                page.get_by_role("button", name=resource["Photo to Jersey"], exact=True).first.click()
                page.get_by_text(resource["Upload a jersey photograph"], exact=True).wait_for()
                page.keyboard.press("Escape")
            lang.select_option("en")
            page.goto(URL + "/studio/cricket-2")
            page.locator(".kfarea option").nth(9).wait_for(state="attached")
            page.get_by_role("button", name="Saved", exact=True).click()
            page.locator("aside input[type=file]").set_input_files(
                str(ROOT / "phase03-studio" / "SIMBA-07.json"))
            page.get_by_role("button", name="Text", exact=True).click()
            assert page.get_by_label("Player number", exact=True).input_value() == "07"
            page.get_by_role("button", name="Above other text").click()
            page.get_by_role("button", name="Save design").click()
            page.get_by_role("button", name="Saved", exact=True).click()
            page.once("dialog", lambda dialog: dialog.accept("Imported kit renamed"))
            page.get_by_role("button", name="Rename", exact=True).first.click()
            page.get_by_role("button", name="Imported kit renamed", exact=True).wait_for()
            page.get_by_role("button", name="Imported kit renamed", exact=True).click()
            page.get_by_role("button", name="Text", exact=True).click()
            assert page.get_by_label("Player number", exact=True).input_value() == "07"
            assert page.get_by_role("button", name="Above other text").is_disabled()
            assert not errors,errors[:6]
            print("Locale dialogs, legacy import, text order, rename and reopen passed.",flush=True)
            sys.exit(0)
        page.mouse.click(1155,327)
        page.wait_for_timeout(300)
        assert page.locator('.kfarea select').input_value()=='right sleeve'
        page.get_by_role("button",name="Volt",exact=True).first.click()
        page.get_by_role("button",name="Undo",exact=True).click()
        page.get_by_role("button",name="Redo",exact=True).click()
        page.wait_for_function("()=>document.querySelector('.kfhex input[aria-label=HEX]').value==='#C6FF00'")
        page.get_by_role("switch").click()
        page.get_by_role("switch").click()
        page.get_by_role("button",name="Copy to right sleeve").click()
        page.locator(".kfarea select").select_option("front")
        # 3. Patterns tab (69 patterns + search)
        page.get_by_role("button", name="Patterns", exact=True).click()
        page.wait_for_timeout(700)
        pat_count = page.locator(".kfpat-card").count()
        assert pat_count >= 60, f"Expected >=60 pattern cards, got {pat_count}"
        page.get_by_label("Search patterns").fill("Topo")
        page.wait_for_timeout(400)
        assert page.locator(".kfpat-card").count() == 1
        page.get_by_label("Search patterns").fill("")
        page.get_by_role("button", name="Topographic lines").first.click()
        page.wait_for_timeout(400)
        print(f"3. Patterns verified ({pat_count} patterns)", flush=True)

        # 4. Designs tab (14 templates with live previews)
        page.get_by_role("button", name="Designs", exact=True).click()
        page.wait_for_timeout(900)
        assert page.locator(".template-grid button").count() >= 14
        print("4. Templates verified", flush=True)

        # 5. Design ideas (rule-based suggestions)
        ideas = page.get_by_role("button", name="Design ideas").first
        ideas.click()
        page.keyboard.press("Escape")
        assert page.locator(".kf-sug-overlay").count() == 0
        assert ideas.evaluate("(node) => node === document.activeElement")
        ideas.click()
        page.get_by_placeholder("e.g. Blue cricket jersey with gold lightning").fill("Blue cricket jersey with gold lightning")
        page.wait_for_timeout(900)
        assert page.locator(".kf-sug-card").count() == 3
        page.get_by_role("button", name="Apply & customize").first.click()
        page.wait_for_timeout(700)
        print("5. Design suggestions verified", flush=True)

        # 6. Photo to Jersey real CV E2E
        page.get_by_role("button", name="Photo to Jersey").click()
        page.locator(".p2j-overlay input[type=file]").first.set_input_files(str(sample_png))
        page.wait_for_timeout(700)
        page.locator(".p2j-consent input[type=checkbox]").first.check()
        page.get_by_role("button", name="Analyse & reconstruct").click()
        page.locator(".p2j-compare").wait_for(state="visible")
        page.wait_for_timeout(1800)
        if os.getenv("CAPTURE_RELEASE"):
            page.screenshot(path=OUT / "photo-to-jersey.png")
        page.get_by_role("button", name="Continue to designer").click()
        page.wait_for_timeout(700)
        print("6. Photo to Jersey CV pipeline verified", flush=True)

        page.get_by_role("button",name="Colours",exact=True).click()
        page.locator(".kfarea select").select_option("right sleeve")
        page.get_by_role("button",name="Gradient",exact=True).click()
        page.get_by_role("button",name="Gradient #121836").click()
        page.get_by_role("button",name="Patterns",exact=True).click()
        page.get_by_role("button",name="Vertical stripes",exact=True).first.click()
        page.get_by_role("button",name="Logos",exact=True).click()
        page.locator("aside input[type=file]").first.set_input_files(str(sample_png))
        page.locator(".placement-box").first.wait_for()
        # 7. SIMBA 07 + Save 2 designs to backend v2 + Review -> Cart -> Checkout -> Order
        page.get_by_role("button", name="Text", exact=True).click()
        page.get_by_label("Player name", exact=True).fill("SIMBA")
        page.get_by_label("Player number", exact=True).fill("07")
        page.wait_for_timeout(600)
        page.get_by_role("button", name="Save design").click()
        page.wait_for_timeout(900)
        page.get_by_role("button", name="Colours", exact=True).click()
        page.get_by_role("button", name="Volt", exact=True).first.click()
        page.wait_for_timeout(400)
        page.get_by_role("button", name="Saved", exact=True).click()
        page.get_by_label("Design name").fill("SIMBA Volt Kit")
        page.get_by_role("button", name="Save as new design").click()
        page.wait_for_timeout(900)
        page.get_by_role("button", name="Review kit").click()
        page.wait_for_timeout(500)
        page.get_by_role("button", name="Add to Cart").click()
        page.wait_for_url("**/cart")
        page.wait_for_timeout(500)
        page.get_by_role("link", name="Checkout").click()
        page.wait_for_url("**/checkout")
        page.get_by_label("Street address").fill("42 Stadium Road, Block A")
        page.get_by_label("City").fill("Bengaluru")
        page.get_by_label("State").fill("Karnataka")
        page.get_by_label("PIN code").fill("560001")
        page.get_by_label("Mobile number").fill("9876543210")
        page.get_by_role("button", name="Place demo order").click()
        page.wait_for_url("**/orders/*")
        print("7. Full Women M 6 SIMBA 07 v2 order placed", flush=True)

        page.get_by_text("Demo order confirmed", exact=True).wait_for()
        page.locator(".progress-log").wait_for()
        order_url=page.url
        order=page.evaluate("""async()=>fetch('/api'+location.pathname,{headers:{Authorization:'Bearer '+JSON.parse(localStorage['kitforge:session']).token}}).then(r=>r.json())""")
        item=order['items'][0]
        cfg=item['design']
        assert (item['fit'],item['size'],item['quantity'],cfg['name'],cfg['number'])==('Women','M',6,'SIMBA','07')
        assert cfg['logos'] and cfg['zones']['right sleeve']['gradient']==1 and cfg['zones']['right sleeve']['pattern']=='Vertical stripes'
        page.goto(URL + "/tracking")
        page.get_by_label("Order ID").fill(order["id"])
        page.get_by_role("button", name="Track order", exact=True).click()
        page.wait_for_url("**/tracking/" + order["id"])
        page.get_by_text("Simulated fulfillment", exact=True).wait_for()
        assert page.locator(".tracking-progress li").count() == 9
        assert page.locator(".tracking-progress time").count() == 1
        page.get_by_role("button", name="Refresh tracking").click()
        page.get_by_role("link", name="View order details").click()
        page.wait_for_url(URL + "/orders/" + order["id"])
        print("Tracking lookup, stage history, refresh and persisted order configuration verified",flush=True)
        # 8. Team Poll E2E
        page.goto(URL + "/polls")
        page.locator(".poll-pick").first.wait_for(state="visible")
        page.get_by_label("Poll title").fill("2027 Home Kit Vote")
        page.locator(".poll-pick").nth(0).click()
        page.locator(".poll-pick").nth(1).click()
        page.get_by_role("button", name="Create poll & get link").click()
        page.wait_for_url("**/poll/*")
        page.get_by_role("button", name="Vote").first.click()
        page.wait_for_timeout(700)
        assert "100%" in page.content()
        print("8. Team Poll E2E verified", flush=True)

        # 9. Admin Dashboard E2E
        page.goto(URL + "/admin")
        page.locator(".kfa-kpi").first.wait_for(state="visible")
        page.wait_for_timeout(500)
        page.locator(".kfa-nav").get_by_role("button", name="Orders", exact=True).click()
        page.wait_for_timeout(500)
        page.locator(".kfa-link").first.click()
        page.wait_for_timeout(500)
        page.once("dialog",lambda d:d.accept())
        page.get_by_role('button', name='Record update', exact=True).click()
        page.locator('.kfa-status').first.wait_for()
        page.goto(order_url)
        page.locator('.progress-log li').nth(1).wait_for()
        page.goto(URL+'/account')
        page.get_by_text('Notifications',exact=True).wait_for()
        print("9. Admin event, timeline and notifications verified",flush=True)

        # 10. Responsive overflow sweep across all required viewports
        overflows = []
        for w, h in [(768,1024),(390,844)]:
            page.set_viewport_size({"width": w, "height": h})
            page.goto(URL + "/studio/football-2")
            page.locator(".kfarea option").nth(8).wait_for(state="attached")
            assert page.locator(".kf-language select option").all_text_contents() == ["English", "தமிழ் — Tamil", "हिन्दी — Hindi"]
            page.locator(".kf-language select").select_option("ta" if w==768 else "hi")
            page.reload()
            page.locator(".kfarea option").nth(8).wait_for(state="attached")
            assert page.locator("html").get_attribute("lang")==("ta" if w==768 else "hi")
            page.wait_for_timeout(1200)
            sw = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            if sw > 2:
                overflows.append((w, h, sw))
            if os.getenv("CAPTURE_RELEASE"):
                page.screenshot(path=OUT / f"studio-{w}x{h}.png")
        print(f"10. Responsive sweep complete. Overflows: {overflows}", flush=True)
        print(f"Console/Page errors: {errors[:8]}", flush=True)
        assert not errors,errors[:6]
        assert not overflows, f"Horizontal overflow detected: {overflows}"
        ctx.close()
        browser.close()
    print("ALL FULL-STACK PLAYWRIGHT QA CHECKS PASSED!", flush=True)
finally:

    be.terminate()
    for p in (be,):
        try:
            p.wait(timeout=5)
        except Exception:
            p.kill()
    tmpdir.cleanup()
