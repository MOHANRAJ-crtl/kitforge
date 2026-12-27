"""Only invoked by qa_e2e on disposable SQLite with a loopback backend."""
import json
import math
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from urllib.request import Request, urlopen

SHIPPING = dict(name="Test User", address="42 Stadium Road", city="Bengaluru",
                state="Karnataka", pin="560001", phone="9876543210")


def run(pw, base, password):
    assert base.startswith("http://127.0.0.1:")
    durations = []

    def api(path, token="", body=None, method=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        request = Request(base + "/api/" + path, json.dumps(body).encode() if body else None,
                          headers=headers, method=method)
        start = time.perf_counter()
        with urlopen(request, timeout=30) as response:
            assert "no-store" in response.headers["Cache-Control"]
            result = json.load(response)
        durations.append((time.perf_counter()-start)*1000)
        return result

    product = next(p for p in api("catalogue")["products"] if p["id"] == "football-2")
    item = dict(product=product["id"], fit=product["fits"][0], size="M",
                color=product["colors"][0], quantity=1)
    config = dict.fromkeys("primary secondary accent collar sleeve panel".split(), "#115544")
    config.update(front="Solid", back="Solid", number="07")
    options = [dict(id=i, title=i, product=item["product"], config=config) for i in ("one","two")]

    def register(name):
        return api("register", body=dict(name="Test " + name, email=name+"@qa.test", password=password))

    users = [register(i) for i in "abcd"]
    owner = users[0]["token"]
    poll = api("polls", owner, dict(title="Shared vote", options=options))["id"]
    for count in (5, 10, 20):
        barrier = Barrier(count)
        durations.clear()

        def exercise(i):
            name = f"batch{count}user{i}"
            barrier.wait(timeout=15)
            user = register(name)
            token = user["token"]
            assert api("session", token) == user["user"]
            api("preferences", token, {"address": dict(SHIPPING, name=name)}, "PUT")
            assert api("preferences",token)["address"]["name"] == name
            design = api("designs", token, dict(title=name, product=item["product"], config=config))
            assert [d["id"] for d in api("designs", token)] == [design["id"]]
            barrier.wait(timeout=20)
            api(f"polls/{poll}/vote", token, dict(optionId="one", voterToken=name))
            payload = dict(requestId=str(uuid.uuid4()), shipping=SHIPPING,
                           items=[dict(item, design=config)])
            order = api("orders", token, payload)
            assert api("orders", token, payload)["id"] == order["id"]
            history = api("orders", token)
            assert len(history) == 1 and history[0]["id"] == order["id"]
            return order["id"]

        with ThreadPoolExecutor(count) as pool:
            assert len(set(pool.map(exercise,range(count)))) == count
        print(count, "users", len(durations), "requests PASS p95/max ms",
              round(sorted(durations)[math.ceil(.95*len(durations))-1]), round(max(durations)), flush=True)
    assert api("polls/"+poll)["totalVotes"] == 35

    def login(page, email):
        page.get_by_label("Email").fill(email)
        page.get_by_label("Password").fill(password)
        page.locator("form button").first.click()

    from stability_checks import VIEW_PROBE, mouse_orbit
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    errors = []
    pages = [browser.new_context().new_page() for _ in range(5)]
    a,b,c,d,admin = pages
    for page,email in zip(pages, [u["user"]["email"] for u in users]+["admin@kitforge.test"]):
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base+"/signin")
        login(page,email)
        page.get_by_text("No orders yet.").wait_for()
        page.get_by_text("No saved designs yet.").wait_for()
    print("Five independent sessions PASS", flush=True)
    for page,product_id in [(a,"cricket-1"),(b,"football-2")]:
        page.add_init_script(VIEW_PROBE)
        page.goto(base+"/studio/"+product_id, wait_until="domcontentloaded")
    for page,name in [(a,"ALPHA"),(b,"BRAVO")]:
        page.get_by_role("button", name="Text", exact=True).click()
        page.get_by_label("Player name",exact=True).fill(name)
        page.get_by_label("Player number",exact=True).fill("07")
        with page.expect_response(lambda r:r.url.endswith("/api/designs") and r.request.method=="POST") as saved:
            page.get_by_role("button", name="Save design").click()
        assert saved.value.ok
        mouse_orbit(page)
    for user,name in zip(users[:2], ["ALPHA","BRAVO"]):
        assert [s["config"]["name"] for s in api("designs",user["token"])] == [name]
    c.goto(base+"/shop")
    c.locator("main").wait_for()
    c.goto(base+"/poll/"+poll)
    c.get_by_role("button",name="Vote",exact=True).first.click()
    c.get_by_role("button",name="Voted",exact=True).wait_for()
    assert api("polls/"+poll)["totalVotes"] == 36
    a.get_by_role("button",name="Review kit").click()
    for i,(name,number,size) in enumerate([("ALPHA","07","M"),("BETA","12","L")]):
        a.get_by_role("button",name="Add player",exact=True).click()
        row = a.locator(".roster").nth(i)
        row.get_by_label("Player name").fill(name)
        row.get_by_label("Number",exact=True).fill(number)
        row.get_by_role("combobox",name="Size").select_option(size)
    d.goto(base+"/product/football-2")
    d.get_by_role("button",name="Add to wishlist").first.click()
    d.locator("form select[required]").select_option("M")
    for page in (a,d):
        page.get_by_role("button",name="Add to Cart").first.click()
        page.get_by_role("link",name="Checkout").click()
        for label,key in zip(["Street address","City","State","PIN code","Mobile number"],["address","city","state","pin","phone"]):
            page.get_by_label(label).fill(SHIPPING[key])
        page.get_by_role("button",name="Place demo order").click()
        page.wait_for_url("**/orders/*")
    assert [len(api("orders",u["token"])) for u in users] == [1,0,0,1]
    order = api("orders",owner)[0]
    assert order["items"][0]["design"]["number"] == "07"
    line = order["items"][0]
    assert [(p["number"],p["size"]) for p in line["players"]] == [("07","M"),("12","L")]
    assert order["subtotal"] == 2 * line["unitPrice"]
    admin.goto(base+"/admin")
    admin.locator(".kfa-kpi").first.wait_for()
    token = admin.evaluate("JSON.parse(localStorage['kitforge:session']).token")
    api("admin/orders/"+order["id"],token,dict(status="Design review",version=0),"PATCH")
    a.reload()
    a.get_by_text("Design review").first.wait_for()
    print("Studio A/B, shared poll C, checkout A/D and fulfillment PASS",flush=True)
    d.goto(base+"/product/football-2")
    d.get_by_role("button",name="Remove from wishlist").first.wait_for()
    d.locator("form select[required]").select_option("M")
    d.get_by_role("button",name="Add to Cart").first.click()
    d.wait_for_url("**/cart")
    second = d.context.new_page()
    second.goto(base+"/account")
    second.get_by_text("d@qa.test",exact=False).first.wait_for()
    d.goto(base+"/account")
    d.get_by_role("button",name="Sign out").click()
    second.get_by_text("Sign in to continue.",exact=True).wait_for()
    d.goto(base+"/signin")
    login(d,"b@qa.test")
    d.get_by_text("No orders yet.").wait_for()
    second.get_by_text("b@qa.test",exact=False).first.wait_for()
    d.goto(base+"/cart")
    d.get_by_text("Your bag is empty.",exact=True).wait_for()
    d.goto(base+"/product/football-2")
    d.get_by_role("button",name="Add to wishlist").first.wait_for()
    a.goto(base+"/account")
    a.get_by_text("a@qa.test",exact=False).first.wait_for()
    print("Same-browser account switch, wishlist, bag, tabs and unrelated session PASS",flush=True)
    mobile = browser.new_page(viewport=dict(width=390,height=844),has_touch=True)
    mobile.goto(base+"/signin")
    login(mobile,"c@qa.test")
    mobile.get_by_text("No orders yet.").wait_for()
    for w,h in [(1920,1080),(1440,900),(1366,768),(1024,768),(768,1024),(390,844),(360,800)]:
        mobile.set_viewport_size(dict(width=w,height=h))
        mobile.reload()
        mobile.get_by_text("No saved designs yet.").wait_for()
        assert mobile.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    for code,detail in [(403,"Administrator access required"),(503,"Service unavailable")]:
        mobile.route("**/api/orders",lambda r:r.fulfill(status=code,json={"detail":detail}))
        mobile.reload()
        mobile.get_by_text(detail,exact=True).wait_for()
        mobile.get_by_text("No saved designs yet.").wait_for()
        mobile.unroute("**/api/orders")
    mobile.route("**/api/session",lambda route:route.abort())
    mobile.reload()
    mobile.get_by_text("Connection failed",exact=False).wait_for()
    mobile.unroute("**/api/session")
    mobile.get_by_role("button",name="Retry").tap()
    mobile.get_by_text("No orders yet.").wait_for()
    mobile.evaluate("""()=>{const s=JSON.parse(localStorage['kitforge:session']);s.token='invalid';
        localStorage.setItem('kitforge:session',JSON.stringify(s))}""")
    mobile.reload()
    mobile.get_by_text("Session expired.",exact=False).wait_for()
    assert "c@qa.test" not in mobile.locator("main").inner_text()
    login(mobile,"c@qa.test")
    mobile.wait_for_url("**/account")
    mobile.get_by_text("No orders yet.").wait_for()
    mobile.route("**/api/orders",lambda r:r.fulfill(status=401,json={"detail":"Sign in to continue"}))
    mobile.reload()
    mobile.get_by_text("Session expired.",exact=False).wait_for()
    # A failed save must take the editor back to its private draft after login.
    b.route("**/api/designs",lambda r:r.fulfill(status=401,json={"detail":"Sign in to continue"}))
    b.get_by_label("Player name",exact=True).fill("RECOVER")
    b.get_by_role("button", name="Save design").click()
    b.get_by_text("Session expired.",exact=False).wait_for()
    b.unroute("**/api/designs")
    b.once("dialog",lambda dialog: dialog.accept())
    login(b,"b@qa.test")
    b.wait_for_url("**/studio/football-2")
    b.get_by_role("button",name="Text",exact=True).click()
    assert b.get_by_label("Player name",exact=True).input_value()=="RECOVER"
    print("Interrupted Studio save recovery PASS",flush=True)

    # Start as guest, sign in during checkout and submit from two tabs.
    guest = browser.new_context().new_page()
    guest.goto(base+"/product/football-2")
    guest.locator("form select[required]").select_option("M")
    guest.get_by_role("button",name="Add to Cart").first.click()
    guest.get_by_role("link",name="Checkout").click()
    guest.locator("main a[href^='/signin']").click()
    login(guest,"c@qa.test")
    guest.wait_for_url("**/checkout")
    other = guest.context.new_page()
    other.goto(base+"/checkout")
    pending = []
    for tab in (guest,other):
        for label,key in zip(["Street address","City","State","PIN code","Mobile number"],["address","city","state","pin","phone"]):
            tab.get_by_label(label).fill(SHIPPING[key])
        tab.route("**/api/orders", lambda r:pending.append(r))
        with tab.expect_request("**/api/orders"):
            tab.get_by_role("button", name="Place demo order").click()
    assert len(pending)==2
    assert pending[0].request.post_data_json["requestId"] == pending[1].request.post_data_json["requestId"]
    for route in pending:
        route.continue_()
    for tab in (guest,other):
        tab.wait_for_url("**/orders/*")
    assert guest.url == other.url and len(api("orders",users[2]["token"])) == 1
    print("Guest sign-in and duplicate checkout from two tabs PASS",flush=True)
    assert not errors, errors
    browser.close()
    print("Seven account sizes, refresh, network retry, rejected session and mid-request 401 PASS")
