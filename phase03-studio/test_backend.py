"""Isolated temporary-SQLite HTTP QA suite for KITFORGE Phase 04A, 03F, 04 & 05.
Zero extra dependencies required — spawns uvicorn against a temp SQLite DB."""
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = 8011
BASE = f"http://127.0.0.1:{PORT}"

TINY_PNG = "data:image/png;base64," + base64.b64encode(
    bytes.fromhex(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
        "0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082"
    )
).decode()


def req(method, path, body=None, token=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=8) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw


tmpdir = tempfile.TemporaryDirectory()
env = os.environ.copy()
env["SQLITE_PATH"] = os.path.join(tmpdir.name, "test.sqlite3")
env["JWT_SECRET"] = "test-secret-key-at-least-32-characters-long-12345"
env["ADMIN_EMAIL"] = "admin@kitforge.test"
env["ADMIN_PASSWORD"] = "AdminStrongPass123!"
from qa_storage import isolate_storage
isolate_storage(env)
for name in list(env):
    if name.startswith(("RAZORPAY", "SHIPROCKET", "SMTP", "RESEND")):
        env.pop(name)

proc = subprocess.Popen(
    [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(PORT), "--log-level", "warning"],
    cwd=str(ROOT / "backend"),
    env=env,
)

try:
    for _ in range(40):
        try:
            st, data = req("GET", "/api/health")
            if st == 200:
                break
        except Exception:
            time.sleep(0.15)
    else:
        raise RuntimeError("Isolated backend failed to start")

    assert data["schemaVersion"] == 2
    assert data["storage"] == ("mongodb" if "MONGO_URI" in env else "sqlite")
    st, cat = req("GET", "/api/catalogue")
    assert st == 200
    product = next(p for p in cat["products"] if p["id"] == "football-2")

    # Auth
    st, u1 = req("POST", "/api/register", {"name": "Alice", "email": "alice@test.io", "password": "Password123!"})
    assert st == 201 and u1["user"]["role"] == "customer"
    st, u2 = req("POST", "/api/register", {"name": "Bob", "email": "bob@test.io", "password": "Password123!"})
    assert st == 201
    st, adm = req("POST", "/api/login", {"email": "admin@kitforge.test", "password": "AdminStrongPass123!"})
    assert st == 200 and adm["user"]["role"] == "admin"

    prefs={"language":"ta","address":{"name":"Alice Test","address":"42 Stadium Road","city":"Delhi","state":"Delhi","pin":"110001","phone":"9000000001"}}
    assert req("PUT","/api/preferences",prefs,u1["token"])[1]==prefs
    assert req("GET","/api/preferences",token=u2["token"])[1]=={}
    assert req("PUT","/api/preferences",{"language":"hi"},u1["token"])[1]["address"]==prefs["address"]
    # Catalogue publishing and manual stock are independent and admin-only.
    catalogue_token = adm["token"]
    draft = {"sourceProduct": "football-2", "name": "Synthetic draft", "price": 799}
    assert req("POST", "/api/admin/products", draft, u1["token"])[0] == 403
    status, created_product = req("POST", "/api/admin/products", draft, catalogue_token)
    assert status == 201 and created_product["stock"] is None and not created_product["available"]
    product_id = created_product["id"]
    assert product_id not in {p["id"] for p in req("GET", "/api/catalogue")[1]["products"]}
    assert req("PATCH", f"/api/admin/inventory/{product_id}", {"stock": 0}, u1["token"])[0] == 403
    assert req("PATCH", f"/api/admin/inventory/{product_id}", {"stock": 0}, catalogue_token)[0] == 200
    assert req("PATCH", f"/api/admin/products/{product_id}", {"available": True, "name": "Synthetic catalogue kit"}, catalogue_token)[0] == 200
    assert req("PATCH", f"/api/admin/products/{product_id}", {"sizes": ["INVALID"]}, catalogue_token)[0] == 422
    assert req("PATCH", f"/api/admin/products/{product_id}", {"fits": ["Men", "Men"]}, catalogue_token)[0] == 422
    assert req("PATCH", f"/api/admin/products/{product_id}", {"sizes": ["S", "M"], "fits": ["Unisex"]}, catalogue_token)[0] == 200
    published = next(p for p in req("GET", "/api/catalogue")[1]["products"] if p["id"] == product_id)
    assert published["sizes"] == ["S", "M"] and published["fits"] == ["Unisex"]
    assert published["stock"] == 0 and published["name"] == "Synthetic catalogue kit"
    assert req("PATCH", f"/api/admin/inventory/{product_id}", {"stock": None}, catalogue_token)[0] == 200
    admin_product_row = next(p for p in req("GET", "/api/admin", token=catalogue_token)[1]["products"] if p["id"] == product_id)
    assert admin_product_row["stock"] is None and admin_product_row["available"]
    # Extended v2 Design CRUD round-trip
    v2_config = {
        "schemaVersion": 2, "textOrder":["number","name"],
        "family": "jersey",
        "neck": "crew",
        "cut": "short",
        "primary": "#141918",
        "secondary": "#2660d0",
        "accent": "#c6ff00",
        "collar": "#c6ff00",
        "sleeve": "#141918",
        "panel": "#2660d0",
        "cuff": "#c6ff00",
        "ink": "#ffffff",
        "front": "Topographic lines",
        "back": "Carbon weave",
        "name": "SIMBA",
        "number": "07",
        "team": "KITFORGE FC",
        "sponsor": "APEX",
        "font": "Impact",
        "textSize": 1.1,
        "textX": 0.5,
        "textY": 0.38,
        "collarStyle": "Classic",
        "sleeveStyle": "Contrast cuff",
        "gradientStrength": 0.45,
        "gradientColor": "#080b0e",
        "links": {"left sleeve": False, "right sleeve": False},
        "textPositions": {"sponsor": {"x": 0.5, "y": 0.72, "side": "front"}},
        "typeStyles": {
            "name": {"outline": "#000000", "weight": 2.5, "spacing": 3, "rotation": -4, "align": "center"}
        },
        "zones": {
            "left cuff": {"base":"#ac3456", "ink":"#ffffff","pattern":"Solid"},
            "right sleeve": {"base":"#224488","ink":"#222222","pattern":"Solid"},
            "left shoulder": {
                "base": "#c6ff00", "ink": "#141918", "accent": "#ffffff", "panel": "#2660d0",
                "pattern": "Aero slash", "enabled": True, "scale": 1.25, "angle": 15,
                "offsetX": 0.12, "offsetY": -0.05, "flipX": True, "flipY": False, "opacity": 0.85,
                "gradient": 0.3, "direction": 120,
            },
            "left sleeve": {
                "base": "#c6ff00", "ink": "#111111", "pattern": "Vertical stripes", "enabled": True,
            },
        },
        "logos": [{"src": TINY_PNG, "side": "front", "x": 0.68, "y": 0.3, "size": 0.18, "rotation": 0}],
        "artwork": {
            "front": {"src": TINY_PNG, "scale": 1.2, "angle": 19, "offsetX": .10, "offsetY": -.08, "flipX": True, "flipY": False},
            "back": {"src": TINY_PNG},
            "left sleeve": {"src": TINY_PNG},
        },
        "meta": {"source": "test-suite"},
    }
    st, created = req("POST", "/api/designs", {
        "title": "SIMBA v2 Kit",
        "product": "football-2",
        "config": v2_config,
        "order": {"fit": "Women", "size": "M", "quantity": 6, "color": product["colors"][0], "players": []},
    }, u1["token"])
    assert st == 201, created
    did = created["id"]

    v2_config.setdefault("typeStyles",{}).update({
        "number":{**v2_config.get("typeStyles",{}).get("number",{}),"font":"Impact","size":1.4,"color":"#ff0000"},
        "name":{**v2_config.get("typeStyles",{}).get("name",{}),"font":"Georgia","size":.7,"color":"#00ffff"}
    })
    assert req("PUT", f"/api/designs/{did}", {"title":"Independent","product":"football-2","config":v2_config,"order":{"fit":"Women","size":"M","quantity":6,"color":product["colors"][0],"players":[]}},u1["token"])[0]==200
    st, fetched = req("GET", f"/api/designs/{did}", token=u1["token"])
    assert st == 200
    assert fetched["config"]["sponsor"] == "APEX"
    assert fetched["config"]["number"] == "07"
    assert fetched["config"]["artwork"]["front"] == v2_config["artwork"]["front"]
    assert fetched["config"]["artwork"]["left sleeve"]["src"] == TINY_PNG
    for invalid in [
        {"collar": {"src": TINY_PNG}},
        {"front": {"src": "https://example.invalid/art.png"}},
        {"front": {"src": TINY_PNG, "angle": 181}},
    ]:
        invalid_config = {**v2_config, "artwork": invalid}
        assert req("POST", "/api/designs", {"title": "Invalid artwork", "product": "football-2", "config": invalid_config}, u1["token"])[0] == 422
    assert fetched["config"]["typeStyles"]["number"]["size"] == 1.4
    assert fetched["config"]["typeStyles"]["name"]["size"] == .7
    assert fetched["config"]["typeStyles"]["number"]["font"] == "Impact"
    assert fetched["config"]["typeStyles"]["name"]["color"] == "#00ffff"
    assert fetched["config"]["textOrder"] == ["number","name"]
    assert fetched["config"]["zones"]["left shoulder"]["flipX"] is True
    assert fetched["config"]["zones"]["left shoulder"]["opacity"] == 0.85
    assert fetched["config"]["zones"]["left shoulder"]["accent"] == "#ffffff"
    assert fetched["config"]["typeStyles"]["name"]["rotation"] == -4
    assert fetched["order"]["fit"] == "Women" and fetched["order"]["quantity"] == 6

    # Ownership isolation
    assert req("GET", f"/api/designs/{did}", token=u2["token"])[0] == 404
    assert req("PUT", f"/api/designs/{did}", {"title": "Hacked", "product": "football-2", "config": v2_config}, u2["token"])[0] == 404

    # Update
    v2_config["team"] = "UPDATED FC"
    st, upd = req("PUT", f"/api/designs/{did}", {"title": "SIMBA v2 Updated", "product": "football-2", "config": v2_config}, u1["token"])
    assert st == 200 and upd["config"]["team"] == "UPDATED FC"

    # Legacy v1 SIMBA-07.json backward compatibility
    legacy_path = ROOT / "phase03-garments" / "SIMBA-07.json"
    if legacy_path.exists():
        legacy = json.loads(legacy_path.read_text(encoding="utf-8"))
        st, lr = req("POST", "/api/designs", {"title": legacy["title"], "product": legacy["product"], "config": legacy["config"]}, u1["token"])
        assert st == 201, lr
        assert lr["config"]["number"] == "07"

    # Authoritative server-side order pricing (malicious client price/total ignored)
    st, order = req("POST", "/api/orders", {
        "requestId": str(uuid.uuid4()),
        "shipping": {"name": "Alice Test", "address": "42 Stadium Road, Block A", "city": "Bengaluru", "state": "Karnataka", "pin": "560001", "phone": "9876543210"},
        "items": [{
            "product": "football-2",
            "size": "M",
            "fit": "Women",
            "color": product["colors"][0],
            "quantity": 6,
            "unitPrice": 1,
            "design": v2_config,
            "players": [{"name": "SIMBA", "number": "07", "size": "M", "quantity": 6}],
        }],
    }, u1["token"])
    assert st == 201, order
    assert order["subtotal"] == product["price"] * 6
    assert order["items"][0]["design"]["zones"]["left shoulder"]["offsetX"] == 0.12
    assert order["items"][0]["design"]["artwork"]["front"] == v2_config["artwork"]["front"]
    assert order["items"][0]["players"][0]["number"] == "07"
    assert order["items"][0]["design"]["typeStyles"]["number"]["size"] == 1.4
    assert order["items"][0]["design"]["typeStyles"]["name"]["size"] == .7

    assert order["items"][0]["design"]["zones"]["left cuff"]["base"] == "#ac3456"
    path="/api/orders/"+order["id"]
    assert req("GET",path,token=u2["token"])[0]==404
    def move(status,version,user=adm,**kw):
        return req("PATCH","/api/admin/orders/"+order["id"],dict(status=status,version=version,**kw),user["token"])
    assert move("Design review",0,u1)[0]==403
    assert move("Delivered",0)[0]==409
    assert move("Design review",0,trackingUrl="javascript:alert(1)")[0]==422
    for i,stage in enumerate(["Design review","Design approved","In production","Quality inspection","Packed","Shipped","Out for delivery","Delivered"]):
        code,reply=move(stage,i,courier="Demo Carrier",tracking="TEST-ONLY")
        assert code==200,(code,reply)
        assert reply["events"][-1]["admin"]==adm["user"]["email"]
    stored=req("GET",path,token=u1["token"])[1]
    assert len(stored["events"])==8 and stored["status"]=="Delivered" and "admin" not in stored["events"][0]
    print("Order transitions and ownership passed")
    # Team Poll lifecycle + duplicate guard + ownership
    st, poll = req("POST", "/api/polls", {
        "title": "2027 Match Kit",
        "description": "Vote for our kit",
        "options": [
            {"id": "opt1", "title": "Home Volt", "product": "football-2", "config": v2_config},
            {"id": "opt2", "title": "Away Royal", "product": "football-2", "config": {**v2_config, "primary": "#0f3d9e"}},
        ],
    }, u1["token"])
    assert st == 201, poll
    pid = poll["id"]
    st, v1 = req("POST", f"/api/polls/{pid}/vote", {"optionId": "opt1", "voterToken": "browser-token-111111"})
    assert st == 200 and v1["totalVotes"] == 1
    assert req("POST", f"/api/polls/{pid}/vote", {"optionId": "opt2", "voterToken": "browser-token-111111"})[0] == 409
    assert req("POST", f"/api/polls/{pid}/close", token=u2["token"])[0] == 404
    st, closed = req("POST", f"/api/polls/{pid}/close", token=u1["token"])
    assert st == 200 and closed["closed"] is True
    assert req("POST", f"/api/polls/{pid}/vote", {"optionId": "opt2", "voterToken": "browser-token-222222"})[0] == 409

    # Photo-to-Jersey metadata log
    st, pr = req("POST", "/api/photo-requests", {"product": "football-2", "confidence": 0.78, "detectedPattern": "Diagonal stripes", "hasBackPhoto": False, "palette": ["#101d39", "#00bcd4"]}, u1["token"])
    assert st == 201

    # Admin RBAC & expanded payload
    assert req("GET", "/api/admin", token=u1["token"])[0] == 403
    st, body = req("GET", "/api/admin", token=adm["token"])
    assert st == 200
    assert len(body["orders"]) == 1
    assert len(body["customers"]) >= 3
    assert len(body["designs"]) >= 1
    assert len(body["polls"]) == 1
    assert len(body["photoRequests"]) == 1
    assert req("PATCH", "/api/admin/settings", {"storeName": "KITFORGE", "announcement": "Local QA"}, adm["token"])[0] == 200

    # Restart the real API against the same isolated file and signing configuration.
    command = proc.args
    proc.terminate()
    proc.wait(timeout=5)
    proc = subprocess.Popen(command, cwd=str(ROOT / "backend"), env=env)
    for _ in range(40):
        try:
            if req("GET", "/api/health")[0] == 200:
                break
        except OSError:
            time.sleep(.15)
    assert req("GET", "/api/session", token=u1["token"]) == (200, u1["user"])
    assert req("GET", "/api/session", token="invalid")[0] == 401
    assert req("GET", "/api/preferences", token=u1["token"])[1]["address"] == prefs["address"]
    assert req("GET", "/api/orders", token=u1["token"])[1][0]["id"] == order["id"]
    assert req("GET", f"/api/designs/{did}", token=u1["token"])[0] == 200
    print("Restart with persistent storage and signing secret passed")

    # Delete poll & design as owner
    assert req("DELETE", f"/api/polls/{pid}", token=u1["token"])[0] == 200
    assert req("DELETE", f"/api/designs/{did}", token=u1["token"])[0] == 200

    print("ALL BACKEND QA TESTS PASSED (v2 CRUD, legacy v1, ownership, pricing, orders, polls, photo-log, admin RBAC)")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()
    tmpdir.cleanup()
