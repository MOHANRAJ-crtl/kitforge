"""Exercise studio panel choices with the local web and API servers running."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1360,"height":850},reduced_motion="reduce")
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto("http://127.0.0.1:5173/studio/cricket-1")
    canvas=page.locator(".viewport canvas")
    canvas.wait_for()
    page.get_by_role("button",name="Patterns",exact=True).click()
    expect(page.locator(".v2-grid button")).to_have_count(30)
    page.get_by_label("Apply to both sides").check()
    page.get_by_role("button",name="Chevron",exact=True).click()
    page.get_by_role("button",name="back",exact=True).last.click()
    expect(page.get_by_role("button",name="Chevron",exact=True)).to_have_attribute("aria-pressed","true")
    page.get_by_role("button",name="Construction",exact=True).click()
    with page.expect_response(lambda response:"short-v.glb" in response.url and response.ok):
        page.get_by_role("button",name="V-neck",exact=True).click()
    with page.expect_response(lambda response:"long-v.glb" in response.url and response.ok):
        page.get_by_role("button",name="Long sleeves",exact=True).click()
    for name in ["Undo","Redo","Left","Right","Zoom in","Zoom out","Reset"]:
        page.get_by_role("button",name=name,exact=True).click()
    page.get_by_role("button",name="Colours",exact=True).click()
    page.get_by_label("HEX",exact=True).fill("#008e79")
    expect(page.get_by_label("Custom colour")).to_have_value("#008e79")
    page.get_by_role("button",name="Logos",exact=True).click()
    image=Path(__file__).resolve().parents[1]/"public"/"art"/"field-hockey.webp"
    page.locator('input[type=file]').set_input_files(image)
    page.get_by_role("button",name="Upper back",exact=True).click()
    page.get_by_role("button",name="Continue").click()
    page.get_by_role("button",name="Add to Cart").click()
    expect(page.locator(".cart-line img")).to_have_attribute("src",__import__("re").compile("^data:image/webp"))
    assert not errors,errors
    print("Studio visual controls, model swaps, undo/redo, colour input, logo placement and cart snapshot passed.")
