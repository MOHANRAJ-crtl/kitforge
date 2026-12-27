"""Exercise six distinct raster references through the isolated Studio and WebGL."""

import base64
import hashlib
from pathlib import Path
from stability_checks import VIEW_PROBE, mouse_orbit

ART_FIXTURE = """({ kind, marker, busyBackground }) => {
  const c=document.createElement('canvas'); c.width=480; c.height=520;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#ee87ae'; ctx.fillRect(0,0,480,520);
  if(busyBackground) {
    ctx.fillStyle='#699a3d'; ctx.fillRect(240,0,240,520);
    ctx.fillStyle='#593761'; ctx.fillRect(0,260,240,260);
  }
  ctx.save(); ctx.transform(1,.035,-.12,1,29,-12);
  const silhouette=new Path2D('M172 64 127 76 32 131 58 229 123 210 113 475 Q240 495 368 474 L352 206 428 231 452 131 350 76 306 64 Q240 106 172 64Z');
  ctx.clip(silhouette);
  ctx.fillStyle='#152452';ctx.fillRect(0,0,480,520);
  if(kind==='Irregular diagonal') {
    ctx.fillStyle='#94fc2e';ctx.fill(new Path2D('M124 265 174 247 219 217 258 210 348 141 366 161 278 245 239 239 194 283 122 310Z'));
    ctx.fillStyle='#57d9ed';ctx.fill(new Path2D('M125 424 197 374 215 389 263 349 285 355 321 323 368 304 360 341 310 376 271 367 225 422 188 416 120 459Z'));
  } else if(kind==='Complex geometric') {
    for(let i=0;i<11;i++){
      const x=130+(i*97)%208,y=120+(i*41)%334;
      ctx.fillStyle=['#fa7e34','#24c7b9','#b2cfff'][i%3];
      ctx.fill(new Path2D(`M${x} ${y}l29 -14 22 28 -10 26 -33 -10Z`));
    }
  } else if(kind==='Curved stripes') {
    for(let i=0;i<5;i++){
      ctx.strokeStyle=['#f27647','#33ddef','#ffc536'][i%3];
      ctx.lineWidth=11+i;
      ctx.stroke(new Path2D(`M98 ${130+i*52}Q215 ${75+i*57} 268 ${162+i*56}T402 ${189+i*47}`));
    }
  } else if(kind==='Gradient') {
    const g=ctx.createLinearGradient(134,125,333,490);
    g.addColorStop(0,'#29397b');g.addColorStop(.45,'#793eb4');g.addColorStop(1,'#ec7c40');
    ctx.fillStyle=g;ctx.fillRect(0,0,480,520);
  } else if(kind==='Asymmetric') {
    ctx.fillStyle='#9be255';ctx.fill(new Path2D('M200 81 480 62 480 310Q354 251 288 291L320 500H272L207 209Z'));
    ctx.fillStyle='#f18222';ctx.fill(new Path2D('M55 193Q174 222 196 374Q110 382 67 456Z'));
  } else {
    ctx.fillStyle='#3cc6af';ctx.fill(new Path2D('M156 109 C367 95 214 252 332 285 S331 405 258 445 L228 408 Q317 367 256 321 Q142 311 223 199Z'));
    ctx.strokeStyle='#c856cf';ctx.lineWidth=24;
    ctx.stroke(new Path2D('M127 133Q206 173 151 254T180 410'));
    ctx.strokeStyle='#c95420';ctx.lineWidth=17;
    ctx.stroke(new Path2D('M297 123Q336 152 309 212T359 272'));
  }
  // An asymmetric placement marker absent from the supplied patterns.
  ctx.fillStyle=marker;ctx.fillRect(173,178,58,25);ctx.fillRect(173,178,21,69);
  ctx.fillStyle='#d2fc5b';ctx.fillRect(68,147,46,35);
  ctx.fillStyle='#29a9df';ctx.fillRect(375,152,43,36);
  const shade=ctx.createLinearGradient(0,0,480,0);
  shade.addColorStop(0,'#0003'); shade.addColorStop(.52,'#fff1'); shade.addColorStop(1,'#0003');
  ctx.fillStyle=shade;ctx.fillRect(0,0,480,520);ctx.restore();
  return Array.from(Uint8Array.from(atob(c.toDataURL('image/jpeg',.94).split(',')[1]), x=>x.charCodeAt(0)));
}"""

ARTWORK_PROBE = """(() => {
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  window.photoLayers = new Map();
  CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
    if (image instanceof HTMLImageElement && image.src.startsWith('data:image/') &&
        args.length === 4 && args[0] === -256 && args[1] === -256 &&
        args[2] === 512 && args[3] === 512) {
      window.photoLayers.set(image.src, this.canvas);
    }
    return draw.call(this,image,...args);
  };
})()"""

MARKERS = {
    "Irregular diagonal": "#fa4a63", "Complex geometric": "#f3eb27",
    "Curved stripes": "#eef4ee", "Gradient": "#3aefb6",
    "Asymmetric": "#64a5fc", "Multiple colour": "#ff489c",
}


def ready(page, selector):
    page.wait_for_function("selector => !!window.kfTestViews.get(document.querySelector(selector))", arg=selector)


def analyse(dialog, path):
    dialog.locator("input[type=file]").first.set_input_files(str(path))
    dialog.get_by_role("img", name="Uploaded jersey").wait_for()
    dialog.locator(".p2j-prepare .p2j-consent input").check()
    dialog.get_by_role("button", name="Analyse & reconstruct").click()


def raw_layers(page):
    return page.evaluate("Array.from(window.photoLayers.keys())")


def verify_marker(page, source, marker):
    result = page.evaluate("""async ({ source, marker }) => {
      const img = new Image(); img.src=source; await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const { data }=ctx.getImageData(0,0,c.width,c.height);
      const pixel=marker.match(/[a-f0-9]{2}/gi).map(hex=>parseInt(hex,16));
      let hits=0, backdrop=0, nearTop=0;
      for(let i=0;i<data.length;i+=4) {
        if(data[i+3]<190)continue;
        if(Math.hypot(data[i]-pixel[0],data[i+1]-pixel[1],data[i+2]-pixel[2])<44){
          hits++;
          if(i/4/c.width < c.height/2 && (i/4)%c.width < c.width*.64)nearTop++;
        }
        if(Math.hypot(data[i]-238,data[i+1]-135,data[i+2]-174)<19)backdrop++;
      }
      return {hits,nearTop,backdrop};
    }""", {"source": source, "marker": marker})
    assert result["hits"] > 250 and result["nearTop"] / result["hits"] > .5, result
    assert result["backdrop"] < 80, result


def run_artwork(page, url, temp, out):
    inputs = {}
    for index, (kind, marker) in enumerate(MARKERS.items(), start=1):
        name = kind.lower().replace(" ", "-")
        data = bytes(page.evaluate(ART_FIXTURE, {"kind": kind, "marker": marker}))
        file = Path(temp) / f"{index}-{name}.jpg"
        file.write_bytes(data)
        (out / f"v123-reference-{index}-{name}.jpg").write_bytes(data)
        inputs[kind] = file
    page.add_init_script(VIEW_PROBE)
    page.add_init_script(ARTWORK_PROBE)
    page.goto(url + "/studio/football-2?tool=photo")
    dialog = page.get_by_role("dialog", name="Photo to Jersey")
    marker_hashes = set()
    sources = []
    for index, (kind, marker) in enumerate(MARKERS.items(), start=1):
        page.evaluate("window.photoLayers.clear()")
        analyse(dialog, inputs[kind])
        assert dialog.get_by_role("radio", name="Photo Artwork Transfer", exact=True).is_checked()
        assert dialog.locator(".p2j-pattern-pick").count() == 0
        ready(page, ".p2j-stage canvas")
        page.wait_for_function("window.photoLayers.size > 0")
        source = raw_layers(page)[-1]
        verify_marker(page, source, marker)
        marker_hashes.add(hashlib.sha256(source.encode()).hexdigest())
        sources.append(source)
        dialog.screenshot(path=out / f"v123-review-{index}.png")
        print(f"Rendered source marker, background exclusion and placement PASS: {kind}", flush=True)
    assert len(marker_hashes) == 6

    # Update a projective corner using the accessible alignment control.
    corner = dialog.get_by_role("button", name="Align top left corner")
    original = corner.get_attribute("cx")
    corner.press("ArrowRight")
    assert corner.get_attribute("cx") != original
    dialog.get_by_label("Photo panel", exact=True).select_option("left sleeve")
    dialog.get_by_role("checkbox", name="Transfer this sleeve").check()
    dialog.get_by_label("Photo panel", exact=True).select_option("right sleeve")
    dialog.get_by_role("checkbox", name="Transfer this sleeve").check()
    dialog.locator("input[type=file]").nth(1).set_input_files(str(inputs["Complex geometric"]))
    dialog.get_by_text("Back photo analysed", exact=False).wait_for()
    dialog.get_by_role("button", name="Continue to designer").click()

    mouse_orbit(page)
    photo = page.locator(".kf-photo-layer")
    photo.get_by_role("slider", name="Artwork scale", exact=True).fill("1.2")
    photo.get_by_role("slider", name="Artwork horizontal position").fill("0.1")
    photo.get_by_role("slider", name="Artwork vertical position").fill("-0.08")
    photo.get_by_role("slider", name="Artwork rotation").fill("19")
    photo.get_by_role("button", name="Flip artwork horizontally").click()
    photo.get_by_role("button", name="Flip artwork vertically").click()
    page.get_by_role("button", name="Text", exact=True).click()
    page.get_by_label("Player name", exact=True).fill("SIMBA")
    page.get_by_label("Player number", exact=True).fill("07")
    page.get_by_role("button", name="Logos", exact=True).click()
    page.locator("aside input[type=file]").first.set_input_files(str(inputs["Gradient"]))
    page.locator(".placement-box").first.wait_for()
    page.get_by_role("button", name="Saved", exact=True).click()
    page.get_by_label("Design name").fill("Artwork round trip")
    page.get_by_role("button", name="Save design", exact=True).click()
    page.get_by_role("button", name="Artwork round trip", exact=True).wait_for()
    saved = page.evaluate("JSON.parse(localStorage['kitforge:designs'])[0].config")
    front = saved["artwork"]["front"]
    assert set(saved["artwork"]) == {"front", "back", "left sleeve", "right sleeve"}
    assert [front[k] for k in ("scale","offsetX","offsetY","angle","flipX","flipY")] == [1.2,.1,-.08,19,True,True]
    assert saved["number"] == "07" and saved["logos"]
    page.get_by_role("button", name="Colours", exact=True).click()
    photo.get_by_role("button", name="Remove photo artwork").click()
    assert photo.count() == 0
    page.get_by_role("button", name="Saved", exact=True).click()
    page.get_by_role("button", name="Artwork round trip", exact=True).click()
    page.get_by_role("button", name="Patterns", exact=True).click()
    assert photo.get_by_role("slider", name="Artwork rotation").input_value() == "19"
    mouse_orbit(page)
    page.screenshot(path=out / "v123-studio-restored.png")
    print("Perspective alignment, independent sleeves and back, Studio transforms, lettering, logo, save/restore and actual rotation PASS", flush=True)

    source = sources[0]
    extension = "webp" if source.startswith("data:image/webp") else "png"
    replacement = Path(temp) / f"prepared-panel.{extension}"
    replacement.write_bytes(base64.b64decode(source.split(",", 1)[1]))
    photo.locator("input[type=file]").set_input_files(replacement)
    page.locator(".kf-photo-layer:not([disabled])").wait_for()
    page.get_by_role("button", name="Saved", exact=True).click()
    page.get_by_label("Design name").fill("Replaced front layer")
    page.get_by_role("button", name="Save design", exact=True).click()
    page.get_by_role("button", name="Replaced front layer", exact=True).wait_for()
    replaced = page.evaluate("JSON.parse(localStorage['kitforge:designs'])[0].config.artwork")
    assert replaced["front"]["src"] != front["src"]
    assert replaced["back"] == saved["artwork"]["back"] and replaced["front"]["angle"] == 19

    manual_file = Path(temp) / "busy-background.jpg"
    manual_file.write_bytes(bytes(page.evaluate(ART_FIXTURE, {
        "kind":"Asymmetric", "marker":MARKERS["Asymmetric"], "busyBackground":True,
    })))
    page.goto(url + "/studio/football-2?tool=photo")
    analyse(dialog, manual_file)
    transfer = dialog.get_by_role("button", name="Continue to designer")
    assert transfer.is_disabled()
    assert dialog.get_by_text("Confirm an outline inside the fabric", exact=False).is_visible()
    alignment = dialog.locator(".p2j-alignment")
    for key, x, y in [('top left',.32,.25),('top right',.67,.25),('bottom right',.67,.85),('bottom left',.32,.85)]:
        handle = dialog.get_by_role("button", name=f"Align {key} corner")
        handle.scroll_into_view_if_needed()
        box = handle.bounding_box()
        stage = alignment.bounding_box()
        page.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
        page.mouse.down()
        page.mouse.move(stage["x"]+stage["width"]*x,stage["y"]+stage["height"]*y,steps=4)
        page.mouse.up()
    dialog.get_by_role("checkbox", name="My outline is entirely inside the fabric").check()
    assert transfer.is_enabled()
    page.wait_for_function("window.photoLayers.size > 0")
    dialog.screenshot(path=out / "v123-manual-outline.png")
    print("Prepared layer replacement and manual fabric outline for an inconsistent background PASS", flush=True)
