"""KITFORGE local API. SQLite is the default; set MONGO_URI to use MongoDB."""

import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from datetime import datetime, timezone
from typing import Literal
from contextlib import closing, asynccontextmanager
from uuid import uuid4

from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from seed import catalogue
from integrations import (
    RAZORPAY_KEY,
    RAZORPAY_SECRET,
    RAZORPAY_WEBHOOK,
    SHIPROCKET_TOKEN,
    razorpay,
    send_confirmation,
    shiprocket_status,
)

ROOT = Path(__file__).resolve().parent
DB = os.getenv("SQLITE_PATH", str(ROOT / "kitforge.sqlite3"))
SECRET = (os.getenv("JWT_SECRET") or secrets.token_hex(32)).encode()
mongo = None
if os.getenv("MONGO_URI"):
    from pymongo import MongoClient

    mongo = MongoClient(os.environ["MONGO_URI"], serverSelectionTimeoutMS=5000)[
        os.getenv("MONGO_DB", "kitforge")
    ]


def write(bucket, key, value, create=False):
    if mongo is not None:
        if create:
            from pymongo.errors import DuplicateKeyError

            try:
                mongo[bucket].insert_one({**value, "_id": key})
            except DuplicateKeyError as exc:
                raise HTTPException(409, "This record already exists") from exc
        else:
            mongo[bucket].replace_one({"_id": key}, {**value, "_id": key}, upsert=True)
        return
    statement = "INSERT" if create else "INSERT OR REPLACE"
    try:
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute(
                f"{statement} INTO records VALUES (?, ?, ?)",
                (bucket, key, json.dumps(value)),
            )
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, "This record already exists") from exc


def records(bucket, key=None):
    if mongo is not None:
        if key is not None:
            return mongo[bucket].find_one({"_id": key}, {"_id": 0})
        return list(mongo[bucket].find({}, {"_id": 0}))
    with closing(sqlite3.connect(DB)) as db:
        if key is not None:
            row = db.execute(
                "SELECT data FROM records WHERE bucket=? AND id=?", (bucket, key)
            ).fetchone()
            return json.loads(row[0]) if row else None
        return [
            json.loads(row[0])
            for row in db.execute(
                "SELECT data FROM records WHERE bucket=? ORDER BY rowid DESC", (bucket,)
            )
        ]


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    hashed = hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1
    )
    return f"{salt}:{hashed.hex()}"


def now():
    return datetime.now(timezone.utc).isoformat()


@asynccontextmanager
async def lifespan(app):
    if any((RAZORPAY_KEY, RAZORPAY_SECRET, RAZORPAY_WEBHOOK)) and not all(
        (RAZORPAY_KEY, RAZORPAY_SECRET, RAZORPAY_WEBHOOK, os.getenv("JWT_SECRET"))
    ):
        raise RuntimeError(
            "Razorpay requires all three provider secrets and a persistent JWT_SECRET"
        )
    if mongo is not None or os.getenv("JWT_SECRET"):
        if len(SECRET) < 32:
            raise RuntimeError("JWT_SECRET must be at least 32 characters")
    if mongo is None:
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS records (bucket TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY(bucket,id))"
            )
    admin, password = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
    if admin and password:
        email = admin.strip().lower()
        if len(password) < 12:
            raise RuntimeError("ADMIN_PASSWORD must have at least 12 characters")
        existing = records("users", email)
        if existing and existing["role"] != "admin":
            raise RuntimeError("ADMIN_EMAIL is already registered as a customer")
        if not existing:
            write(
                "users",
                email,
                {
                    "email": email,
                    "name": "KITFORGE Admin",
                    "hash": password_hash(password),
                    "role": "admin",
                },
                create=True,
            )
    yield


app = FastAPI(title="KITFORGE API", lifespan=lifespan)
SPORTS, PRODUCTS = catalogue()


def encode(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


def token(email):
    header = encode(b'{"alg":"HS256","typ":"JWT"}')
    payload = encode(
        json.dumps({"sub": email, "exp": int(time.time()) + 43200}).encode()
    )
    message = f"{header}.{payload}"
    return message + "." + encode(hmac.digest(SECRET, message.encode(), "sha256"))


def require(auth, admin=False):
    try:
        scheme, value = auth.split(" ")
        header, payload, signature = value.split(".")
        if scheme.lower() != "bearer":
            raise ValueError()
        if not hmac.compare_digest(
            signature,
            encode(hmac.digest(SECRET, f"{header}.{payload}".encode(), "sha256")),
        ):
            raise ValueError()
        claims = json.loads(
            base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        )
        user = records("users", claims["sub"]) if claims["exp"] > time.time() else None
        if user is None:
            raise ValueError()
    except (AttributeError, AssertionError, KeyError, ValueError, TypeError):
        raise HTTPException(401, "Sign in to continue")
    if admin and user["role"] != "admin":
        raise HTTPException(403, "Administrator access required")
    return user


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=100)
    name: str = Field(default="", max_length=90)

    def address(self):
        email = self.email.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise HTTPException(422, "Enter a valid email address")
        return email


def session(user):
    return {
        "token": token(user["email"]),
        "user": {k: user[k] for k in ("email", "name", "role")},
    }


@app.post("/api/register", status_code=201)
def register(body: Credentials):
    email = body.address()
    if not body.name.strip():
        raise HTTPException(422, "Enter your name")
    user = {
        "email": email,
        "name": body.name.strip(),
        "hash": password_hash(body.password),
        "role": "customer",
    }
    write("users", email, user, create=True)
    return session(user)


@app.post("/api/login")
def login(body: Credentials):
    user = records("users", body.address())
    if not user or not hmac.compare_digest(
        user["hash"], password_hash(body.password, user["hash"].split(":")[0])
    ):
        raise HTTPException(401, "Email or password is incorrect")
    return session(user)


def products(include_hidden=False):
    overrides = records("products")
    changes = {p["id"]: p for p in overrides}
    rows = []
    for product in PRODUCTS:
        override = changes.get(product["id"], {})
        if override.get("family") == "trousers":
            override = {k: v for k, v in override.items() if k != "family"}
        rows.append({**product, **override})
    return rows if include_hidden else [p for p in rows if p["available"]]


@app.get("/api/catalogue")
def public_catalogue():
    return {
        "sports": SPORTS,
        "products": products(),
        "paymentMode": "razorpay" if RAZORPAY_KEY else "demo",
        "carrierTracking": bool(SHIPROCKET_TOKEN),
    }


PrintPanel = Literal["front", "back", "left sleeve", "right sleeve", "bottom front", "bottom back"]


class Logo(BaseModel):
    src: str = Field(
        max_length=710000,
        pattern=r"^data:image/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$",
    )
    side: PrintPanel
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    size: float = Field(gt=0, le=0.8)
    rotation: float = Field(ge=-180, le=180)

    @field_validator("src")
    @classmethod
    def validate_image(cls, value):
        header, encoded = value.split(",", 1)
        payload = base64.b64decode(encoded, validate=True)
        kind = header.removeprefix("data:image/").removesuffix(";base64")
        signatures = {
            "png": payload.startswith(b"\x89PNG\r\n\x1a\n"),
            "jpeg": payload.startswith(b"\xff\xd8\xff"),
            "webp": payload[:4] == b"RIFF" and payload[8:12] == b"WEBP",
        }
        if not signatures[kind] or len(payload) > 512000:
            raise ValueError("Choose a PNG, JPEG or WebP file up to 500 KB")
        return value


def validate_art(value):
    if value:
        if not re.fullmatch(r"data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+",value):
            raise ValueError("Invalid image data")
        Logo.validate_image(value)
    return value


PrintPanel = Literal["front", "back", "left sleeve", "right sleeve", "bottom front", "bottom back"]
ZoneKey = Literal[
    "front", "back", "left sleeve", "right sleeve",
    "bottom front", "bottom back",
    "collar", "cuff", "hem", "drawcord",
    "left shoulder", "right shoulder", "left side", "right side",
]
TextKey = Literal["team", "custom", "sponsor", "name", "number"]


class TextPosition(BaseModel):
    x: float = Field(ge=.08, le=.92)
    y: float = Field(ge=.10, le=.90)
    side: PrintPanel


class TypeStyle(BaseModel):
    outline: str = Field(default="#000000", pattern=r"^#[a-fA-F0-9]{6}$")
    weight: float = Field(default=0, ge=0, le=6)
    spacing: float = Field(default=0, ge=0, le=10)
    rotation: float = Field(default=0, ge=-180, le=180)
    align: Literal["left", "center", "right"] = "center"


class DesignZone(BaseModel):
    base: str = Field(pattern=r"^#[a-fA-F0-9]{6}$")
    ink: str = Field(pattern=r"^#[a-fA-F0-9]{6}$")
    accent: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    panel: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    fade: str = Field(default="#151b22", pattern=r"^#[a-fA-F0-9]{6}$")
    pattern: str = Field(max_length=80)
    enabled: bool = True
    scale: float = Field(default=1, ge=.25, le=3)
    angle: float = Field(default=0, ge=-180, le=180)
    offsetX: float = Field(default=0, ge=-0.5, le=0.5)
    offsetY: float = Field(default=0, ge=-0.5, le=0.5)
    flipX: bool = False
    flipY: bool = False
    opacity: float = Field(default=1, ge=0, le=1)
    gradient: float = Field(default=0, ge=0, le=1)
    direction: float = Field(default=90, ge=0, le=360)


class DesignConfig(BaseModel):
    schemaVersion: int = Field(default=2, ge=1, le=5)
    zones: dict[ZoneKey, DesignZone] = Field(default_factory=dict)
    links: dict[str, bool] = Field(default_factory=dict)
    textPositions: dict[TextKey, TextPosition] = Field(default_factory=dict)
    typeStyles: dict[TextKey, TypeStyle] = Field(default_factory=dict)

    gradientStrength: float = Field(default=0, ge=0, le=1)
    gradientReverse: bool = False
    gradientColor: str = Field(default="#151b22", pattern=r"^#[a-fA-F0-9]{6}$")
    family: Literal["jersey","polo","sleeveless","long","shorts","skirt","trousers","hoodie","kit","cricket-kit","tracksuit","football","vneck","cycling","singlet"] | None = None
    neck: Literal["crew","v","polo","mandarin"] | None = None
    cut: Literal["short","long","tank"] | None = None
    cuff: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    drawcord: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    frontInk: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    backInk: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
    primary: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    secondary: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    accent: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    collar: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    sleeve: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    panel: str = Field(pattern=r"^#[\da-fA-F]{6}$")
    ink: str = Field(default="#ffffff", pattern=r"^#[\da-fA-F]{6}$")
    front: str = Field(max_length=80)
    back: str = Field(max_length=80)
    name: str = Field(default="", max_length=32)
    number: str = Field(default="", max_length=6)
    team: str = Field(default="", max_length=36)
    custom: str = Field(default="", max_length=36)
    sponsor: str = Field(default="", max_length=36)
    noMark: bool = False
    meta: dict[str, str] = Field(default_factory=dict)
    font: Literal["Arial", "Georgia", "Impact", "Verdana"] = "Arial"
    textSize: float = Field(default=1.0, ge=0.4, le=1.5)
    frontTile: str = Field(default="", max_length=250000)
    backTile: str = Field(default="", max_length=250000)

    @field_validator("frontTile", "backTile")
    @classmethod
    def safe_tile(cls, value):
        return validate_art(value)

    @field_validator("links")
    @classmethod
    def safe_links(cls, value):
        if len(value) > 20:
            raise ValueError("Too many panel link entries")
        allowed = {
            "front", "back", "left sleeve", "right sleeve",
            "bottom front", "bottom back", "collar", "cuff", "hem", "drawcord",
            "left shoulder", "right shoulder", "left side", "right side",
            "left cuff", "right cuff",
        }
        return {k: bool(v) for k, v in value.items() if k in allowed}

    @field_validator("meta")
    @classmethod
    def safe_meta(cls, value):
        if len(value) > 12:
            raise ValueError("Too many metadata fields")
        return {str(k)[:32]: str(v)[:160] for k, v in value.items()}

    textX: float = Field(default=0.5, ge=0.15, le=0.85)
    textY: float = Field(default=0.38, ge=0.2, le=0.75)
    collarStyle: Literal["Classic", "Contrast", "Minimal"] = "Classic"
    sleeveStyle: Literal["Standard", "Contrast cuff"] = "Standard"
    logos: list[Logo] = Field(default_factory=list, max_length=5)


class SavedPlayer(BaseModel):
    key: str = Field(default="", max_length=64)
    fit: str = Field(default="", max_length=20)
    name: str = Field(default="", max_length=32)
    number: str = Field(default="", max_length=6)
    size: str = Field(default="M", max_length=8)
    quantity: int = Field(default=1, ge=1, le=200)


class OrderOptions(BaseModel):
    fit: str = Field(default="", max_length=20)
    size: str = Field(default="M", max_length=8)
    quantity: int = Field(default=1, ge=1, le=200)
    color: str = Field(default="", max_length=12)
    players: list[SavedPlayer] = Field(default_factory=list, max_length=100)


class Design(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    product: str = Field(max_length=80)
    config: DesignConfig
    order: OrderOptions | None = None
    preview: str | None = Field(default=None, max_length=420000, pattern=r"^data:image/webp;base64,[A-Za-z0-9+/=]+$")


@app.get("/api/designs")
def get_designs(authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    return [x for x in records("designs") if x["owner"] == email and x["product"] != "cricket-3"]


@app.post("/api/designs", status_code=201)
def save_design(body: Design, authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    if body.product not in {p["id"] for p in products(True)}:
        raise HTTPException(404, "Product not found")
    key = uuid4().hex
    design = {**body.model_dump(), "id": key, "owner": email, "created": now(), "updated": now()}
    write("designs", key, design, create=True)
    return design


@app.get("/api/designs/{key}")
def get_design(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    design = records("designs", key)
    if not design or (design["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Design not found")
    return design


@app.put("/api/designs/{key}")
def update_design(key: str, body: Design, authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    existing = records("designs", key)
    if not existing or existing["owner"] != email:
        raise HTTPException(404, "Design not found")
    if body.product not in {p["id"] for p in products(True)}:
        raise HTTPException(404, "Product not found")
    design = {**existing, **body.model_dump(), "id": key, "owner": email, "updated": now()}
    write("designs", key, design)
    return design


@app.delete("/api/designs/{key}")
def delete_design(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    existing = records("designs", key)
    if not existing or (existing["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Design not found")
    if mongo is not None:
        mongo["designs"].delete_one({"_id": key})
    else:
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute("DELETE FROM records WHERE bucket=? AND id=?", ("designs", key))
    return {"ok": True}


class Player(BaseModel):
    name: str = Field(default="", max_length=32)
    number: str = Field(default="", max_length=6)
    size: str = Field(max_length=8)
    quantity: int = Field(ge=1, le=200)


class Line(BaseModel):
    preview: str | None = Field(default=None,max_length=420000,pattern=r"^data:image/webp;base64,[A-Za-z0-9+/=]+$")
    product: str = Field(max_length=80)
    size: str = Field(max_length=8)
    fit: str = Field(max_length=20)
    color: str = Field(max_length=10)
    quantity: int = Field(ge=1, le=200)
    design: DesignConfig | None = None
    players: list[Player] = Field(default_factory=list, max_length=100)


class Shipping(BaseModel):
    name: str = Field(min_length=2, max_length=90)
    address: str = Field(min_length=8, max_length=250)
    city: str = Field(min_length=2, max_length=70)
    state: str = Field(min_length=2, max_length=70)
    pin: str = Field(pattern=r"^[1-9]\d{5}$")
    phone: str = Field(pattern=r"^[6-9]\d{9}$")


class Checkout(BaseModel):
    items: list[Line] = Field(min_length=1, max_length=40)
    shipping: Shipping
    requestId: str = Field(pattern=r"^[0-9a-f-]{36}$")


def order_snapshot(body, email, key):
    catalogue_by_id = {p["id"]: p for p in products()}
    lines = []
    logo_bytes = sum(
        len(logo.src)
        for line in body.items
        if line.design
        for logo in line.design.logos
    )
    tile_bytes = sum(len(line.design.frontTile)+len(line.design.backTile) for line in body.items if line.design)
    if logo_bytes + tile_bytes + sum(len(line.preview or "") for line in body.items) > 10_000_000:
        raise HTTPException(
            422, "Split this order into smaller orders to fit the logo storage limit"
        )
    for line in body.items:
        product = catalogue_by_id.get(line.product)
        if not product:
            raise HTTPException(409, "A product is no longer available")
        if (
            line.fit not in product["fits"]
            or line.color not in product["colors"]
            or line.size not in product["sizes"]
        ):
            raise HTTPException(422, "Invalid product options")
        if line.players and (
            sum(p.quantity for p in line.players) != line.quantity
            or any(p.size not in product["sizes"] for p in line.players)
        ):
            raise HTTPException(422, "Invalid roster quantities or sizes")
        lines.append(
            {
                **line.model_dump(),
                "name": product["name"],
                "unitPrice": product["price"],
            }
        )
    subtotal = sum(line["quantity"] * line["unitPrice"] for line in lines)
    shipping_fee = 0 if subtotal >= 1999 else 99
    return dict(
        id=key,
        owner=email,
        created=now(),
        status="Placed",
        payment="Demo order",
        items=lines,
        shipping=body.shipping.model_dump(),
        subtotal=subtotal,
        shippingFee=shipping_fee,
        total=subtotal + shipping_fee,
    )


def order_key(email, request_id):
    return hashlib.sha256(f"{email}:{request_id}".encode()).hexdigest()[:24]


def place_order(snapshot, tasks):
    try:
        write("orders", snapshot["id"], snapshot, create=True)
    except HTTPException as exc:
        if exc.status_code == 409:
            return records("orders", snapshot["id"])
        raise
    if snapshot["payment"] != "Demo order":
        tasks.add_task(send_confirmation, snapshot)
    return snapshot


@app.post("/api/orders", status_code=201)
def order(
    body: Checkout,
    tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    email = require(authorization)["email"]
    if RAZORPAY_KEY:
        raise HTTPException(409, "Use the payment checkout to place your order")
    key = order_key(email, body.requestId)
    return records("orders", key) or place_order(
        order_snapshot(body, email, key), tasks
    )


@app.post("/api/payment/start")
def begin_payment(body: Checkout, authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    if not RAZORPAY_KEY:
        raise HTTPException(503, "Online payments are disabled")
    key = order_key(email, body.requestId)
    paid = records("orders", key)
    if paid:
        return {"completed": paid["id"]}
    entry = records("payment_attempts", key)
    if entry is None:
        snapshot = order_snapshot(body, email, key)
        remote = razorpay(
            "orders",
            {"amount": snapshot["total"] * 100, "currency": "INR", "receipt": key},
        )
        entry = {"snapshot": snapshot, "remote": remote["id"]}
        try:
            write("payment_attempts", key, entry, create=True)
        except HTTPException as exc:
            if exc.status_code != 409:
                raise
            entry = records("payment_attempts", key)
    return {
        "id": key,
        "order_id": entry["remote"],
        "amount": entry["snapshot"]["total"] * 100,
        "key": RAZORPAY_KEY,
    }


class PaymentProof(BaseModel):
    razorpay_payment_id: str = Field(pattern=r"^pay_[a-zA-Z0-9]+$", max_length=80)
    razorpay_order_id: str = Field(max_length=80)
    razorpay_signature: str = Field(pattern=r"^[a-f0-9]{64}$")


def finish_payment(entry, payment, tasks):
    snapshot = entry["snapshot"]
    if (
        payment.get("order_id") != entry["remote"]
        or payment.get("amount") != snapshot["total"] * 100
        or payment.get("currency") != "INR"
    ):
        raise HTTPException(422, "Payment does not match the order")
    if payment.get("status") != "captured":
        raise HTTPException(
            409, "Payment capture is pending. Check your account shortly."
        )
    return place_order(
        {**snapshot, "payment": "Paid via Razorpay", "paymentId": payment["id"]}, tasks
    )


@app.post("/api/payment/{key}/verify")
def confirm_payment(
    key: str,
    proof: PaymentProof,
    tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
):
    email = require(authorization)["email"]
    entry = records("payment_attempts", key)
    if not RAZORPAY_KEY or not entry or entry["snapshot"]["owner"] != email:
        raise HTTPException(404, "Payment attempt not found")
    expected = hmac.new(
        RAZORPAY_SECRET.encode(),
        f"{entry['remote']}|{proof.razorpay_payment_id}".encode(),
        "sha256",
    ).hexdigest()
    if proof.razorpay_order_id != entry["remote"] or not hmac.compare_digest(
        expected, proof.razorpay_signature
    ):
        raise HTTPException(422, "Payment could not be verified")
    return finish_payment(
        entry, razorpay("payments/" + proof.razorpay_payment_id), tasks
    )


@app.post("/api/razorpay-webhook")
async def webhook(
    request: Request,
    tasks: BackgroundTasks,
    x_razorpay_signature: str = Header(default=""),
):
    if not RAZORPAY_WEBHOOK:
        raise HTTPException(404, "Payments are disabled")
    payload = await request.body()
    if len(payload) > 100_000 or not hmac.compare_digest(
        hmac.new(RAZORPAY_WEBHOOK.encode(), payload, "sha256").hexdigest(),
        x_razorpay_signature,
    ):
        raise HTTPException(401, "Invalid webhook signature")
    data = json.loads(payload)
    if data.get("event") == "payment.captured":
        from starlette.concurrency import run_in_threadpool

        payment = data["payload"]["payment"]["entity"]

        def process():
            remote_id = payment.get("order_id")
            if not remote_id:
                return
            remote = razorpay("orders/" + remote_id)
            receipt = remote.get("receipt")
            if not receipt:
                return
            entry = records("payment_attempts", receipt)
            if entry and entry["remote"] == remote_id:
                finish_payment(entry, payment, tasks)

        await run_in_threadpool(process)
    return {"ok": True}


@app.get("/api/orders")
def orders(authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    return [x for x in records("orders") if x["owner"] == email]


@app.get("/api/orders/{key}")
def tracked_order(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    item = records("orders", key)
    if not item or (item["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Order not found")
    return item


class Quote(BaseModel):
    team: str = Field(min_length=2, max_length=100)
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)
    sport: str = Field(min_length=2, max_length=100)
    quantity: int = Field(ge=1, le=10000)
    details: str = Field(max_length=2000)


@app.post("/api/quotes", status_code=201)
def quote(body: Quote):
    key = uuid4().hex
    write(
        "quotes", key, {**body.model_dump(), "id": key, "created": now()}, create=True
    )
    return {"id": key}


def delete_record(bucket, key):
    if mongo is not None:
        mongo[bucket].delete_one({"_id": key})
    else:
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute("DELETE FROM records WHERE bucket=? AND id=?", (bucket, key))


@app.get("/api/health")
def health():
    return {"ok": True, "mode": "razorpay" if RAZORPAY_KEY else "demo", "schemaVersion": 2}


# ─── Team Poll (Phase 03F) ─────────────────────────────────────────
class PollOption(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=80)
    product: str = Field(max_length=80)
    config: DesignConfig
    preview: str | None = Field(default=None, max_length=420000, pattern=r"^data:image/webp;base64,[A-Za-z0-9+/=]+$")


class PollCreate(BaseModel):
    title: str = Field(min_length=2, max_length=90)
    description: str = Field(default="", max_length=320)
    closesAt: str | None = Field(default=None, max_length=40)
    options: list[PollOption] = Field(min_length=2, max_length=8)


class VotePayload(BaseModel):
    optionId: str = Field(min_length=1, max_length=64)
    voterToken: str = Field(min_length=8, max_length=96)


def poll_public(poll):
    votes = poll.get("votes", {})
    counts = {opt["id"]: 0 for opt in poll["options"]}
    for chosen in votes.values():
        if chosen in counts:
            counts[chosen] += 1
    total = sum(counts.values())
    closed = bool(poll.get("closed"))
    if not closed and poll.get("closesAt"):
        try:
            closed = datetime.fromisoformat(poll["closesAt"].replace("Z", "+00:00")) <= datetime.now(timezone.utc)
        except ValueError:
            pass
    top = max(counts.values()) if total else 0
    winners = [oid for oid, c in counts.items() if c == top and top > 0]
    return {
        "id": poll["id"],
        "title": poll["title"],
        "description": poll.get("description", ""),
        "ownerName": poll.get("ownerName", "Team organizer"),
        "created": poll["created"],
        "closesAt": poll.get("closesAt"),
        "closed": closed,
        "options": [
            {**opt, "votes": counts[opt["id"]], "percent": round((counts[opt["id"]] / total) * 100) if total else 0}
            for opt in poll["options"]
        ],
        "totalVotes": total,
        "winners": winners,
        "votingType": "anonymous-token",
    }


@app.get("/api/polls")
def list_my_polls(authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    return [poll_public(p) for p in records("polls") if p["owner"] == email]


@app.post("/api/polls", status_code=201)
def create_poll(body: PollCreate, authorization: str | None = Header(default=None)):
    user = require(authorization)
    valid_products = {p["id"] for p in products(True)}
    if any(opt.product not in valid_products for opt in body.options):
        raise HTTPException(404, "One or more poll option products were not found")
    if len({opt.id for opt in body.options}) != len(body.options):
        raise HTTPException(422, "Poll options must have unique IDs")
    key = uuid4().hex[:16]
    poll = {
        "id": key,
        "owner": user["email"],
        "ownerName": user["name"],
        "title": body.title.strip(),
        "description": body.description.strip(),
        "closesAt": body.closesAt or None,
        "closed": False,
        "created": now(),
        "options": [opt.model_dump() for opt in body.options],
        "votes": {},
    }
    write("polls", key, poll, create=True)
    return poll_public(poll)


@app.get("/api/polls/{key}")
def get_poll(key: str):
    poll = records("polls", key)
    if not poll:
        raise HTTPException(404, "Poll not found")
    return poll_public(poll)


@app.post("/api/polls/{key}/vote")
def vote_poll(key: str, body: VotePayload):
    poll = records("polls", key)
    if not poll:
        raise HTTPException(404, "Poll not found")
    pub = poll_public(poll)
    if pub["closed"]:
        raise HTTPException(409, "This poll is closed")
    if body.optionId not in {opt["id"] for opt in poll["options"]}:
        raise HTTPException(422, "Invalid poll option")
    voter_hash = hashlib.sha256(f"{key}:{body.voterToken}".encode()).hexdigest()
    votes = dict(poll.get("votes", {}))
    if voter_hash in votes:
        raise HTTPException(409, "You have already voted in this poll")
    votes[voter_hash] = body.optionId
    poll["votes"] = votes
    write("polls", key, poll)
    return poll_public(poll)


@app.post("/api/polls/{key}/close")
def close_poll(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    poll = records("polls", key)
    if not poll or (poll["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Poll not found")
    poll["closed"] = True
    write("polls", key, poll)
    return poll_public(poll)


@app.delete("/api/polls/{key}")
def remove_poll(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    poll = records("polls", key)
    if not poll or (poll["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Poll not found")
    delete_record("polls", key)
    return {"ok": True}


# ─── Photo-to-Jersey Audit Log (Metadata only, never stores customer photos) ─
class PhotoRequestLog(BaseModel):
    product: str = Field(max_length=80)
    confidence: float = Field(ge=0, le=1)
    detectedPattern: str = Field(max_length=80)
    hasBackPhoto: bool = False
    palette: list[str] = Field(default_factory=list, max_length=6)


@app.post("/api/photo-requests", status_code=201)
def log_photo_request(body: PhotoRequestLog, authorization: str | None = Header(default=None)):
    email = require(authorization)["email"] if authorization else "guest"
    key = uuid4().hex[:16]
    entry = {**body.model_dump(), "id": key, "owner": email, "created": now()}
    write("photo_requests", key, entry, create=True)
    return {"id": key}


# ─── Admin Dashboard API (Phase 05) ────────────────────────────────
@app.get("/api/admin")
def admin_get(authorization: str | None = Header(default=None)):
    require(authorization, True)
    users = [
        {k: u[k] for k in ("email", "name", "role")}
        for u in records("users")
    ]
    return {
        "products": products(True),
        "sports": SPORTS,
        "orders": records("orders"),
        "quotes": records("quotes"),
        "patterns": records("pattern_art"),
        "customers": users,
        "designs": records("designs"),
        "polls": [poll_public(p) for p in records("polls")],
        "photoRequests": records("photo_requests"),
        "settings": records("settings", "store") or {
            "storeName": "KITFORGE",
            "paymentMode": "razorpay" if RAZORPAY_KEY else "demo",
            "demoFallback": False,
            "freeShippingThreshold": 1999,
            "flatShippingFee": 99,
        },
    }


class ProductUpdate(BaseModel):
    family: Literal["jersey","polo","sleeveless","long","shorts","skirt","hoodie","kit","cricket-kit","tracksuit","football","vneck","cycling","singlet"] | None = None
    palette: Literal["charcoal","blue","red","purple"] | None = None
    price: int = Field(ge=1, le=1000000)
    available: bool
    stock: int | None = Field(default=None, ge=0, le=100000)


@app.patch("/api/admin/products/{key}")
def admin_product(
    key: str, body: ProductUpdate, authorization: str | None = Header(default=None)
):
    require(authorization, True)
    if key not in {p["id"] for p in PRODUCTS}:
        raise HTTPException(404, "Product not found")
    from seed import PALETTES
    current = records("products", key) or {"id": key}
    changes = body.model_dump(exclude_none=True)
    palette = changes.pop("palette", None)
    if palette:
        changes["colors"] = PALETTES[["charcoal", "blue", "red", "purple"].index(palette)]
    write("products", key, {**current, **changes})
    return {"ok": True}


class StoreSettingsUpdate(BaseModel):
    storeName: str = Field(default="KITFORGE", min_length=2, max_length=60)
    announcement: str = Field(default="", max_length=160)
    supportEmail: str = Field(default="", max_length=120)


@app.patch("/api/admin/settings")
def admin_settings(body: StoreSettingsUpdate, authorization: str | None = Header(default=None)):
    require(authorization, True)
    current = records("settings", "store") or {}
    updated = {**current, **body.model_dump(), "updated": now()}
    write("settings", "store", updated)
    return updated


class StatusUpdate(BaseModel):
    status: Literal["Placed", "In production", "Shipped", "Delivered", "Cancelled"]
    tracking: str = Field(default="", max_length=100)


@app.patch("/api/admin/orders/{key}")
def admin_order(
    key: str, body: StatusUpdate, authorization: str | None = Header(default=None)
):
    require(authorization, True)
    item = records("orders", key)
    if not item:
        raise HTTPException(404, "Order not found")
    item.update(body.model_dump())
    write("orders", key, item)
    return item


@app.get("/api/orders/{key}/carrier")
def order_carrier(key: str, authorization: str | None = Header(default=None)):
    order = tracked_order(key, authorization)
    awb = order.get("tracking", "")
    if not SHIPROCKET_TOKEN or not re.fullmatch(r"[0-9A-Za-z-]{4,40}", awb):
        raise HTTPException(404, "Shiprocket tracking is not available")
    return shiprocket_status(awb)


class PatternArt(BaseModel):
    name: str = Field(min_length=2, max_length=35)
    category: Literal["Minimal", "Classic", "Modern", "Geometric", "Dynamic", "Gradient", "Performance", "Sport Pro"]
    family: str = Field(default="", max_length=30)
    tile: str = Field(min_length=1, max_length=250000)
    thumbnail: str = Field(default="", max_length=250000)

    @field_validator("tile", "thumbnail")
    @classmethod
    def image(cls, value):
        return validate_art(value)


@app.get("/api/patterns")
def pattern_art():
    return records("pattern_art")


@app.post("/api/admin/patterns")
def publish_pattern(body: PatternArt, authorization: str | None = Header(default=None)):
    require(authorization, True)
    write("pattern_art", body.name, body.model_dump())
    return {"ok": True}


@app.delete("/api/admin/patterns/{name}")
def remove_pattern(name: str, authorization: str | None = Header(default=None)):
    require(authorization, True)
    delete_record("pattern_art", name)
    return {"ok": True}
