"""Run with both local servers active and a test admin configured."""

import os
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("KITFORGE_TEST_URL", "http://127.0.0.1:5173")
args = [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--disable-gpu-sandbox",
]
email = f"kitforge-{uuid4().hex[:8]}@example.test"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH") or None, args=args
    )
    page = browser.new_page(viewport={"width": 1536, "height": 920})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE)
    expect(
        page.get_by_role("heading", name="Made for your team. Built for the game.")
    ).to_be_visible()
    expect(page.get_by_role("link", name="Field Hockey")).to_be_visible()
    if os.getenv("KITFORGE_SHOTS"):
        page.screenshot(path=str(Path(os.environ["KITFORGE_SHOTS"]) / "home.png"))
    page.get_by_role("button", name="Sports", exact=True).click()
    expect(page.get_by_role("link", name="Pickleball", exact=True)).to_be_visible()
    page.get_by_role("link", name="Pickleball", exact=True).click()
    expect(page.get_by_role("heading", name="Pickleball", exact=True)).to_be_visible()
    expect(page.get_by_text("1 product", exact=True)).to_be_visible()
    page.goto(BASE + "/signin")
    page.get_by_role("button", name="New to KITFORGE? Create an account").click()
    page.get_by_label("Name", exact=True).fill("Test Athlete")
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Password", exact=True).fill("local-test-password")
    page.get_by_role("button", name="Create account", exact=True).click()
    expect(page.get_by_role("heading", name="Your account.")).to_be_visible()
    page.goto(BASE + "/studio/cricket-1")
    page.locator("canvas").wait_for()
    page.wait_for_function(
        """() => {
      const canvas=document.querySelector('canvas')
      const sample=document.createElement('canvas')
      sample.width=sample.height=1
      const ctx=sample.getContext('2d')
      ctx.drawImage(canvas,canvas.width*.31,canvas.height*.24,canvas.width*.38,canvas.height*.34,0,0,1,1)
      return ctx.getImageData(0,0,1,1).data[3] > 8
    }"""
    )
    if os.getenv("KITFORGE_SHOTS"):
        page.screenshot(path=str(Path(os.environ["KITFORGE_SHOTS"]) / "studio.png"))
    first = page.locator("canvas").evaluate("(c)=>c.toDataURL()")
    page.get_by_role("button", name="Back", exact=True).click()
    page.get_by_role("button", name="Text", exact=True).click()
    page.get_by_label("Player name").fill("PARKER")
    page.get_by_label("Player number").fill("18")
    page.wait_for_function(
        "(first) => document.querySelector('canvas').toDataURL() !== first",
        arg=first,
        polling=500,
    )
    page.get_by_role("button", name="Logos", exact=True).click()
    logo_file = (
        Path(__file__).resolve().parents[1] / "public" / "art" / "field-hockey.webp"
    )
    page.locator('input[type="file"]').set_input_files(logo_file)
    expect(page.get_by_role("status")).to_contain_text("Logo added")
    page.get_by_role("button", name="Save Design").click()
    expect(page.get_by_role("status")).to_contain_text("Saved")
    page.get_by_role("button", name="Continue").click()
    page.get_by_role("button", name="Add player").click()
    page.get_by_label("Player name").fill("PARKER")
    page.get_by_label("Quantity", exact=True).fill("2")
    page.get_by_role("button", name="Add to Cart").click()
    expect(page.get_by_text("2 items", exact=True)).to_be_visible()
    page.get_by_role("link", name="Checkout", exact=True).click()
    page.get_by_label("Street address").fill("12 Demo Street")
    page.get_by_label("City", exact=True).fill("Bengaluru")
    page.get_by_label("State", exact=True).fill("Karnataka")
    page.get_by_label("PIN code").fill("560001")
    page.get_by_label("Mobile number").fill("9000000001")
    page.get_by_role("button", name="Place demo order").click()
    expect(page.get_by_role("heading", name="Order placed.")).to_be_visible()
    expect(
        page.get_by_text("2 × Velocity Polo jersey · customized", exact=True)
    ).to_be_visible()
    order = page.url.split("/orders/")[1].split("?")[0]
    page.goto(BASE + "/bulk")
    page.get_by_label("Team or organization").fill("Demo Cricket Club")
    page.get_by_label("Sport", exact=True).select_option("Cricket")
    page.get_by_label("Estimated quantity").fill("25")
    page.get_by_role("button", name="Request a Quote").click()
    expect(page.get_by_role("status")).to_contain_text("Quote request received")
    page.goto(BASE + "/account")
    expect(
        page.get_by_role("link", name="Velocity Polo jersey", exact=True)
    ).to_be_visible()
    page.get_by_role("link", name="Velocity Polo jersey", exact=True).click()
    page.get_by_role("button", name="Text", exact=True).click()
    expect(page.get_by_label("Player name", exact=True)).to_have_value("PARKER")
    page.goto(BASE + "/account")
    page.get_by_role("button", name="Sign out").click()
    page.goto(BASE + "/signin?next=/admin")
    page.get_by_label("Email").fill(os.environ["ADMIN_EMAIL"])
    page.get_by_label("Password").fill(os.environ["ADMIN_PASSWORD"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.get_by_role("heading", name="Admin dashboard.")).to_be_visible()
    page.get_by_role("button", name="Orders", exact=True).click()
    row = page.locator("form").filter(has_text=order)
    row.get_by_label("Status").select_option("Shipped")
    row.get_by_label("Tracking").fill("123456789")
    row.get_by_role("button", name="Save").click()
    expect(page.get_by_role("status")).to_contain_text("Changes saved")
    page.goto(BASE + "/orders/" + order)
    expect(page.get_by_text("Tracking reference 123456789")).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(BASE)
    expect(page.get_by_role("button", name="Menu", exact=True)).to_be_visible()
    assert page.evaluate(
        "document.documentElement.scrollWidth === innerWidth"
    ), "Mobile home overflows"
    if os.getenv("KITFORGE_SHOTS"):
        page.screenshot(path=str(Path(os.environ["KITFORGE_SHOTS"]) / "mobile.png"))
    assert not errors, errors
    print(
        "Browser smoke passed: mobile layout, browse, 3D rendering, design, cart, checkout, quotes and admin."
    )
