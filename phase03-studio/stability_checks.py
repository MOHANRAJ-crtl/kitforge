"""Focused stability checks, run through the existing isolated browser harness."""

from pathlib import Path

# Read a model-view matrix submitted to WebGL. Garment meshes stay fixed during each gesture.
VIEW_PROBE = """(() => {
  window.kfTestViews = new WeakMap();
  const locations = new WeakSet();
  const proto = WebGL2RenderingContext.prototype;
  const getLocation = proto.getUniformLocation;
  const setMatrix = proto.uniformMatrix4fv;
  proto.getUniformLocation = function (program, name) {
    const location = getLocation.call(this, program, name);
    if (location && name === 'modelViewMatrix') locations.add(location);
    return location;
  };
  proto.uniformMatrix4fv = function (location, transpose, data, ...rest) {
    if (locations.has(location)) window.kfTestViews.set(this.canvas, Array.from(data).slice(0, 16));
    return setMatrix.call(this, location, transpose, data, ...rest);
  };
})()"""
CANVAS = ".viewport .kf-viewport-canvas canvas"
PHOTO_REFERENCE = """kind => {
  const canvas = document.createElement('canvas');
  canvas.width = 240; canvas.height = 280;
  const ctx = canvas.getContext('2d');
  const path = new Path2D('M83 35L65 38 19 64 32 116 62 101V250H178V101L208 116 221 64 175 38 157 35Q120 63 83 35Z');
  ctx.fillStyle = '#e6e9ec';
  ctx.fillRect(0, 0, 240, 280);
  ctx.save(); ctx.clip(path);
  ctx.fillStyle = '#111618';
  ctx.fillRect(0, 0, 240, 280);
  ctx.fillStyle = '#c6ff00';
  if (kind === 'Horizontal stripes') {
    for (let y=62; y<248; y+=24) ctx.fillRect(57,y,126,8);
  } else if (kind === 'Vertical stripes') {
    for (let x=65; x<178; x+=18) ctx.fillRect(x,50,6,204);
  } else if (kind === 'Diagonal stripes') {
    ctx.translate(120,140); ctx.rotate(-.53); ctx.translate(-120,-140);
    for (let x=-20; x<280; x+=30) ctx.fillRect(x,0,7,280);
  } else if (kind === 'Gradient') {
    const g = ctx.createLinearGradient(0,37,0,250);
    g.addColorStop(0,'#a554ff'); g.addColorStop(1,'#0f295e');
    ctx.fillStyle=g; ctx.fillRect(0,0,240,280);
  } else if (kind === 'Geometric') {
    for (let y=72; y<240; y+=32) for (let x=69; x<178; x+=32) {
      ctx.beginPath(); ctx.arc(x,y,9,0,2*Math.PI); ctx.fill();
    }
  } else if (kind === 'Half split') {
    ctx.fillRect(120,35,120,245);
  }
  ctx.restore(); ctx.save(); ctx.clip(path);
  ctx.fillStyle='#9abd23'; ctx.fillRect(0,40,60,90);
  ctx.fillStyle='#297fde'; ctx.fillRect(180,40,60,90);
  ctx.restore();
  return Array.from(Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), ch => ch.charCodeAt(0)));
}"""


def matrix(page):
    page.wait_for_function(
        "sel => !!window.kfTestViews?.get(document.querySelector(sel))", arg=CANVAS
    )
    return page.locator(CANVAS).evaluate("canvas => window.kfTestViews.get(canvas)")


def expect_motion(page, before, *, orientation=True):
    page.wait_for_function(
        """({ selector, before, orientation }) => {
            const next = window.kfTestViews.get(document.querySelector(selector));
            return next?.some((value, i) => (orientation ? i < 12 : i >= 12)
                && Math.abs(value - before[i]) > .08);
        }""",
        arg={"selector": CANVAS, "before": before, "orientation": orientation},
        timeout=5000,
    )


def mouse_orbit(page):
    before = matrix(page)
    box = page.locator(CANVAS).bounding_box()
    x = box["x"] + box["width"] * .23
    y = box["y"] + box["height"] * .40
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + box["width"] * .23, y + 25, steps=8)
    page.mouse.up()
    expect_motion(page, before)


def select_photos(page, samples, url, out):
    page.goto(url + "/studio/football-2?tool=photo")
    modal = page.get_by_role("dialog", name="Photo to Jersey")
    for index, (pattern, path) in enumerate(samples.items()):
        modal.locator('input[type=file]').first.set_input_files(str(path))
        modal.get_by_role("img", name="Uploaded jersey").wait_for()
        modal.get_by_role("radio", name="Similar Pattern").check()
        modal.locator(".p2j-consent input").check()
        modal.get_by_role("button", name="Analyse & reconstruct").click()
        assert not modal.get_by_role("alert").count(), modal.get_by_role("alert").all_text_contents()
        actual = modal.locator(".p2j-pattern-pick select").input_value()
        assert actual == pattern, (pattern, actual)
        assert not modal.get_by_text("Confidence").count()
        if index == 2:
            modal.get_by_role("button", name="Crop", exact=True).click()
            modal.get_by_role("button", name="Rotate 90°").click()
            modal.get_by_role("button", name="Analyse & reconstruct").click()
    # Opening the next dialog with the diagonal fixture verifies confirmation and transfer too.
    diagonal = samples["Diagonal stripes"]
    modal.locator('input[type=file]').first.set_input_files(str(diagonal))
    modal.get_by_role("img", name="Uploaded jersey").wait_for()
    modal.get_by_role("button", name="Analyse & reconstruct").click()
    assert modal.locator(".p2j-pattern-pick select").input_value() == "Diagonal stripes"
    modal.get_by_label("Sleeve length").select_option("long")
    modal.get_by_label("Neckline").select_option("polo")
    modal.get_by_label("Sleeve length").select_option("short")
    modal.get_by_label("Neckline").select_option("crew")
    modal.screenshot(path=out / "v122-photo-review.png")
    modal.get_by_role("button", name="Continue to designer").click()
    page.get_by_role("button", name="Style", exact=True).click()
    assert page.get_by_role("button", name="Short sleeves").get_attribute("aria-pressed") == "true"
    assert page.get_by_role("button", name="Crew neck").get_attribute("aria-pressed") == "true"
    page.get_by_role("button", name="Patterns", exact=True).click()
    assert page.get_by_role("button", name="Diagonal stripes", exact=True).get_attribute("aria-pressed") == "true"
    print("Photo replacement, seven classes, shape confirmation and Studio transfer PASS", flush=True)


def cancel_artwork_drag(page):
    canvas = page.locator(CANVAS)
    box = canvas.bounding_box()
    canvas.evaluate("""el => el.addEventListener('pointerdown',
        e => window.kfTestPointerId = e.pointerId, { once:true })""")
    for dy in [.26, .32, .38, .44, .50, .56, .62]:
        for dx in [.55, .58, .61, .52, .49, .46, .64, .67]:
            page.mouse.move(box["x"] + box["width"] * dx, box["y"] + box["height"] * dy)
            if canvas.evaluate("el => el.style.cursor") == "grab":
                page.mouse.down()
                assert canvas.evaluate("el => el.style.cursor") == "grabbing"
                canvas.evaluate("""el => el.dispatchEvent(new PointerEvent('pointercancel',
                    { pointerId: window.kfTestPointerId, bubbles:true, pointerType:'mouse', isPrimary:true }))""")
                assert canvas.evaluate("el => el.style.cursor") != "grabbing"
                page.mouse.up()
                mouse_orbit(page)
                return
    raise AssertionError("Expected a printed logo hit for the capture regression")


def touch_orbit(context, url, width=390, height=844):
    page = context.new_page()
    page.add_init_script(VIEW_PROBE)
    cdp = context.new_cdp_session(page)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 3})
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {
        "offline": False, "latency": 100, "downloadThroughput": 625000, "uploadThroughput": 125000,
    })
    page.goto(url + "/studio/football-2")
    before = matrix(page)
    box = page.locator(CANVAS).bounding_box()
    x, y = round(box["x"] + box["width"] * .25), round(box["y"] + box["height"] * .46)

    def send(phase, *points):
        cdp.send("Input.dispatchTouchEvent", {
            "type": phase,
            "touchPoints": [{"x": px, "y": py, "id": i} for i, (px, py) in enumerate(points)]
        })

    send("touchStart", (x, y))
    for step in range(1, 9):
        send("touchMove", (x + step * 9, y + step * 2))
    send("touchEnd")
    expect_motion(page, before)
    before = matrix(page)
    send("touchStart", (x, y), (x + 45, y))
    for step in range(1, 8):
        send("touchMove", (x - step * 2, y), (x + 45 + step * 6, y))
    send("touchEnd")
    expect_motion(page, before, orientation=False)
    assert page.locator(CANVAS).evaluate("""el => {
      const stage = el.closest('.kf-viewport-canvas');
      for (let target = el; target && target !== stage.parentElement; target = target.parentElement) {
        if (getComputedStyle(target).touchAction === 'none') return true;
      }
      return false;
    }"""), "Touch scrolling should be suppressed locally at the renderer's event target"
    print(f"Chromium touch and pinch, reduced motion, slow network, 3× CPU, {width}×{height} PASS", flush=True)


def run_stability(pw, browser, page, url, temp, out):
    patterns = ["Solid", "Horizontal stripes", "Vertical stripes", "Diagonal stripes",
                "Gradient", "Geometric", "Half split"]
    samples = {}
    for index, name in enumerate(patterns):
        path = Path(temp) / f"ref-{index}.png"
        path.write_bytes(bytes(page.evaluate(PHOTO_REFERENCE, name)))
        samples[name] = path
        (out / f"v122-reference-{index}-{name.lower().replace(' ', '-')}.png").write_bytes(path.read_bytes())

    page.add_init_script(VIEW_PROBE)
    select_photos(page, samples, url, out)
    mouse_orbit(page)
    page.get_by_role("button", name="Colours", exact=True).click()
    page.get_by_role("button", name="Volt", exact=True).first.click()
    mouse_orbit(page)
    page.locator(".kfarea select").select_option("right sleeve")
    mouse_orbit(page)
    page.locator(".kfarea select").select_option("front")
    page.get_by_role("button", name="Text", exact=True).click()
    page.get_by_label("Player name", exact=True).fill("SIMBA")
    page.get_by_label("Player number", exact=True).fill("07")
    mouse_orbit(page)
    page.get_by_role("button", name="Logos", exact=True).click()
    page.locator("aside input[type=file]").first.set_input_files(str(samples["Solid"]))
    page.locator(".placement-box").first.wait_for()
    page.get_by_role("button", name="Front", exact=True).click()
    page.wait_for_timeout(370)
    cancel_artwork_drag(page)
    for view in ["Back", "Left", "Right", "Reset", "Front"]:
        before = matrix(page)
        page.get_by_role("button", name=view, exact=True).focus()
        page.keyboard.press("Enter")
        expect_motion(page, before)
        mouse_orbit(page)
    page.get_by_role("button", name="Saved", exact=True).click()
    page.get_by_label("Design name").fill("V1.2.2 SIMBA 07")
    page.get_by_role("button", name="Save design", exact=True).click()
    page.get_by_role("button", name="V1.2.2 SIMBA 07", exact=True).click()
    mouse_orbit(page)
    page.screenshot(path=out / "v122-studio-after.png")
    page.goto(url + "/studio/cricket-1")
    mouse_orbit(page)
    print("Chromium mouse and keyboard camera matrix, after photo, customization, save and garment changes PASS", flush=True)

    for width, height in [(1920,1080), (1440,900), (1366,768), (1024,768), (768,1024), (390,844), (360,800)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"), (width, height)
    print("Studio overflow sweep at seven sizes PASS", flush=True)

    run_phone_and_fallback(browser, url)


def run_phone_and_fallback(browser, url):
    phone = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True,
                                has_touch=True, device_scale_factor=3, reduced_motion="reduce")
    touch_orbit(phone, url)
    phone.close()

    unsupported = browser.new_context()
    broken = unsupported.new_page()
    broken.add_init_script("""(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : get.call(this, type, ...args);
      };
    })()""")
    broken.goto(url + "/studio/football-2")
    broken.get_by_text("Showing the catalogue image.", exact=False).wait_for()
    broken.wait_for_function("() => document.querySelector('.kf-preview-fallback img')?.naturalWidth > 0")
    broken.get_by_role("button", name="Retry 3D preview").click(trial=True)
    unsupported.close()
    print("Unsupported WebGL fallback PASS", flush=True)

    recovery = browser.new_context(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
    page = recovery.new_page()
    page.add_init_script(VIEW_PROBE)
    model_request = "**/models/jersey.glb?*"
    page.route(model_request, lambda route: route.fulfill(status=503, body="Synthetic load failure"))
    page.goto(url + "/studio/football-2")
    page.get_by_text("Showing the catalogue image.", exact=False).wait_for()
    page.unroute(model_request)
    page.get_by_role("button", name="Retry 3D preview").click()
    matrix(page)
    page.locator(CANVAS).evaluate("el => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
    page.get_by_text("The graphics context was interrupted.", exact=False).wait_for()
    page.get_by_role("button", name="Retry 3D preview").click()
    mouse_orbit(page)
    recovery.close()
    print("GLB failure and WebGL context loss, visible retry and restored camera PASS", flush=True)


def run_browser_matrix(pw, url):
    from playwright.sync_api import Error

    failures = []
    browsers = [
        ("Chrome", pw.chromium, {"channel": "chrome", "args": ["--enable-unsafe-swiftshader"]}),
        ("Edge", pw.chromium, {"channel": "msedge", "args": ["--enable-unsafe-swiftshader"]}),
        ("Firefox", pw.firefox, {}),
        ("WebKit automation", pw.webkit, {}),
    ]
    for name, engine, options in browsers:
        try:
            browser = engine.launch(**options)
        except Error as error:
            print(f"{name} NOT TESTED (launch): {str(error).splitlines()[0]}", flush=True)
            continue
        try:
            page = browser.new_page(viewport={"width":1366,"height":768}, reduced_motion="reduce")
            page.set_default_timeout(7000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.add_init_script(VIEW_PROBE)
            page.goto(url + "/")
            page.locator(".header").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
            page.goto(url + "/studio/football-2")
            page.wait_for_function("""selector => document.querySelector('.kf-preview-fallback')
                || window.kfTestViews?.get(document.querySelector(selector))""", arg=CANVAS)
            if page.locator(".kf-preview-fallback").is_visible():
                assert page.get_by_text("Showing the catalogue image.", exact=False).is_visible()
                print(f"{name} {browser.version}: homepage and WebGL fallback PASS; rotation NOT TESTED (no WebGL)", flush=True)
                continue
            mouse_orbit(page)
            before = matrix(page)
            page.get_by_role("button", name="Back", exact=True).focus()
            page.keyboard.press("Enter")
            expect_motion(page, before)
            assert not errors, errors
            print(f"{name} {browser.version}: homepage, keyboard and mouse 3D PASS", flush=True)
        except (Error, AssertionError) as error:
            print(f"{name} FAIL: {str(error).splitlines()[0]}", flush=True)
            failures.append(name)
        finally:
            browser.close()
    assert not failures, failures
