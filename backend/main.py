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

from seed import SIZES, catalogue
from integrations import (
    RAZORPAY_KEY,
    RAZORPAY_SECRET,
    RAZORPAY_WEBHOOK,
    SHIPROCKET_TOKEN,
    razorpay,
    send_confirmation,
    shiprocket_status,
)

ENABLE_LIVE_PAYMENTS = os.getenv("KITFORGE_ENABLE_LIVE_PAYMENTS") == "1"


def payments_enabled():
    return ENABLE_LIVE_PAYMENTS and bool(RAZORPAY_KEY)


ROOT = Path(__file__).resolve().parent
DB = os.getenv("SQLITE_PATH", str(ROOT / "kitforge.sqlite3"))
SECRET = (os.getenv("JWT_SECRET") or secrets.token_hex(32)).encode()
mongo = None
if "MONGO_URI" in os.environ or os.getenv("RENDER") == "true" or os.getenv("RENDER_GIT_COMMIT"):
    from pymongo import MongoClient
    from pymongo.errors import DocumentTooLarge, PyMongoError

    if not os.getenv("MONGO_URI", "").strip():
        raise RuntimeError("MONGO_URI is required. Refusing temporary SQLite.")
    if not os.getenv("JWT_SECRET"):
        raise RuntimeError("MongoDB requires a persistent JWT_SECRET")
    try:
        client = MongoClient(
            os.environ["MONGO_URI"], maxPoolSize=25, waitQueueTimeoutMS=10000,
            serverSelectionTimeoutMS=10000, connectTimeoutMS=10000, socketTimeoutMS=20000,
        )
        mongo = client[os.getenv("MONGO_DB", "kitforge")]
    except (PyMongoError, ValueError, TypeError):
        raise RuntimeError("Invalid MongoDB configuration. Check the URI and database name.") from None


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


def owned_records(bucket, email):
    # Filter before materializing other customers' large embedded textures.
    if mongo is not None:
        return list(mongo[bucket].find({"owner": email}, {"_id": 0}))
    with closing(sqlite3.connect(DB)) as db:
        rows = db.execute(
            "SELECT data FROM records WHERE bucket=? AND json_extract(data, '$.owner')=? ORDER BY rowid DESC",
            (bucket, email),
        )
        return [json.loads(row[0]) for row in rows]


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
    if ENABLE_LIVE_PAYMENTS and not all(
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
    else:
        try:
            mongo.command("ping")
            for bucket in ("orders", "designs", "polls"):
                mongo[bucket].create_index("owner")
        except PyMongoError:
            raise RuntimeError("MongoDB unavailable. Check network access and database permissions.") from None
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
    try:
        yield
    finally:
        if mongo is not None:
            client.close()


app = FastAPI(title="KITFORGE API", lifespan=lifespan)
SPORTS, PRODUCTS = catalogue()

if mongo is not None:
    from fastapi.responses import JSONResponse

    @app.exception_handler(PyMongoError)
    async def database_error(request, exc):
        if isinstance(exc, DocumentTooLarge):
            return JSONResponse({"detail": "Record too large. Reduce the number or size of images."}, status_code=413)
        return JSONResponse({"detail": "Database unavailable. Please try again."}, status_code=503)


@app.middleware("http")
async def private_cache(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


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


@app.get("/api/session")
def current_user(authorization: str | None = Header(default=None)):
    user = require(authorization)
    return {key: user[key] for key in ("email", "name", "role")}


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
    inventory = {p["id"]: p["stock"] for p in records("inventory")}
    rows = []
    seed_ids = {p["id"] for p in PRODUCTS}
    for product in [*PRODUCTS, *(p for p in overrides if p["id"] not in seed_ids and p.get("sourceProduct"))]:
        override = changes.get(product["id"], {})
        if override.get("family") == "trousers":
            override = {k: v for k, v in override.items() if k != "family"}
        row = {**product, **override}
        row["stock"] = inventory.get(row["id"], row.get("stock"))
        rows.append(row)
    return rows if include_hidden else [p for p in rows if p["available"]]


@app.get("/api/catalogue")
def public_catalogue():
    return {
        "sports": SPORTS,
        "products": products(),
        "paymentMode": "razorpay" if payments_enabled() else "demo",
        "carrierTracking": payments_enabled() and bool(SHIPROCKET_TOKEN),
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
    "left cuff", "right cuff", "inner collar", "hood", "lapel", "placket",
    "bottom collar", "bottom hem", "bottom drawcord",
]
TextKey = Literal["team", "custom", "sponsor", "name", "number"]


class TextPosition(BaseModel):
    x: float = Field(ge=.08, le=.92)
    y: float = Field(ge=.10, le=.90)
    side: PrintPanel


class TypeStyle(BaseModel):
    font: Literal["Arial", "Georgia", "Impact", "Verdana"] | None = None
    size: float | None = Field(default=None, ge=.4, le=1.5)
    color: str | None = Field(default=None, pattern=r"^#[a-fA-F0-9]{6}$")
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


ArtworkPanel = Literal["front", "back", "left sleeve", "right sleeve"]


class PhotoArtwork(BaseModel):
    src: str = Field(min_length=20, max_length=160000)
    scale: float = Field(default=1, ge=.25, le=3)
    angle: float = Field(default=0, ge=-180, le=180)
    offsetX: float = Field(default=0, ge=-.5, le=.5)
    offsetY: float = Field(default=0, ge=-.5, le=.5)
    flipX: bool = False
    flipY: bool = False

    @field_validator("src")
    @classmethod
    def safe_image(cls, value):
        return validate_art(value)


class DesignConfig(BaseModel):
    schemaVersion: int = Field(default=2, ge=1, le=5)
    zones: dict[ZoneKey, DesignZone] = Field(default_factory=dict)
    links: dict[str, bool] = Field(default_factory=dict)
    textPositions: dict[TextKey, TextPosition] = Field(default_factory=dict)
    typeStyles: dict[TextKey, TypeStyle] = Field(default_factory=dict)
    textOrder: list[TextKey] = Field(default_factory=list, max_length=5)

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
    artwork: dict[ArtworkPanel, PhotoArtwork] = Field(default_factory=dict, max_length=4)

    @field_validator("frontTile", "backTile")
    @classmethod
    def safe_tile(cls, value):
        return validate_art(value)

    @field_validator("links")
    @classmethod
    def safe_links(cls, value):
        if len(value) > 20:
            raise ValueError("Too many panel link entries")
        from typing import get_args
        if set(value) - set(get_args(ZoneKey)):
            raise ValueError("Invalid linked panel")
        return value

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
    return [x for x in owned_records("designs", email) if x["product"] != "cricket-3"]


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


class Preferences(BaseModel):
    language: Literal["en", "ta", "hi"] = "en"
    address: Shipping | None = None


@app.get("/api/preferences")
def preferences(authorization: str | None = Header(default=None)):
    user = require(authorization)
    return records("preferences", user["email"]) or {}


@app.put("/api/preferences")
def save_preferences(body: Preferences, authorization: str | None = Header(default=None)):
    user = require(authorization)
    email = user["email"]
    changes = body.model_dump(exclude_unset=True)
    # Language sync and checkout can update different fields simultaneously.
    if mongo is not None:
        if changes:
            mongo["preferences"].update_one({"_id": email}, {"$set": changes}, upsert=True)
        return records("preferences", email) or {}
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT data FROM records WHERE bucket='preferences' AND id=?", (email,)).fetchone()
        updated = {**(json.loads(row[0]) if row else {}), **changes}
        db.execute("INSERT OR REPLACE INTO records VALUES ('preferences',?,?)", (email, json.dumps(updated)))
        return updated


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
    artwork_bytes = sum(len(layer.src) for line in body.items if line.design for layer in line.design.artwork.values())
    if logo_bytes + tile_bytes + artwork_bytes + sum(len(line.preview or "") for line in body.items) > 10_000_000:
        raise HTTPException(
            422, "Split this order into smaller orders to fit the artwork storage limit"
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
    if payments_enabled():
        raise HTTPException(409, "Use the payment checkout to place your order")
    key = order_key(email, body.requestId)
    return visible_order(records("orders", key) or place_order(
        order_snapshot(body, email, key), tasks
    ))


@app.post("/api/payment/start")
def begin_payment(body: Checkout, authorization: str | None = Header(default=None)):
    email = require(authorization)["email"]
    if not payments_enabled():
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
    if not payments_enabled() or not entry or entry["snapshot"]["owner"] != email:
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
    return visible_order(finish_payment(
        entry, razorpay("payments/" + proof.razorpay_payment_id), tasks
    ))


@app.post("/api/razorpay-webhook")
async def webhook(
    request: Request,
    tasks: BackgroundTasks,
    x_razorpay_signature: str = Header(default=""),
):
    if not payments_enabled() or not RAZORPAY_WEBHOOK:
        raise HTTPException(404, "Payments are disabled")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 100_000:
            raise HTTPException(413, "Webhook payload too large")
        payload.extend(chunk)
    if not hmac.compare_digest(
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
    return [visible_order(x) for x in owned_records("orders", email)]


@app.get("/api/orders/{key}")
def tracked_order(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    item = records("orders", key)
    if not item or (item["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Order not found")
    return visible_order(item)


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
    if mongo is not None:
        mongo.command("ping")
    revision = os.getenv("RENDER_GIT_COMMIT", "")
    return {
        "ok": True,
        "mode": "razorpay" if payments_enabled() else "demo",
        "schemaVersion": 2,
        "storage": "mongodb" if mongo is not None else "sqlite",
        "revision": revision if re.fullmatch(r"[0-9a-f]{40}", revision) else None,
    }


# â”€â”€â”€ Team Poll (Phase 03F) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

    @field_validator("closesAt")
    @classmethod
    def validate_close(cls, value):
        if value:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None or parsed <= datetime.now(timezone.utc):
                raise ValueError("Choose a future closing time with timezone")
        return value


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
        except (TypeError, ValueError):
            closed = True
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
    return [poll_public(p) for p in owned_records("polls", email)]


@app.post("/api/polls", status_code=201)
def create_poll(body: PollCreate, authorization: str | None = Header(default=None)):
    user = require(authorization)
    valid_products = {p["id"] for p in products(True)}
    if any(opt.product not in valid_products for opt in body.options):
        raise HTTPException(404, "One or more poll option products were not found")
    if len({opt.id for opt in body.options}) != len(body.options):
        raise HTTPException(422, "Poll options must have unique IDs")
    key = uuid4().hex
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
def get_poll(key: str, authorization: str | None = Header(default=None)):
    poll = records("polls", key)
    if not poll:
        raise HTTPException(404, "Poll not found")
    public = poll_public(poll)
    if authorization:
        actor = require(authorization)
        public["canClose"] = actor["email"] == poll["owner"] or actor["role"] == "admin"
    return public


@app.post("/api/polls/{key}/vote")
def vote_poll(key: str, body: VotePayload):
    # Retry only an optimistic write conflict, rechecking closure and voter each time.
    for attempt in range(20):
        try:
            return record_vote(key, body)
        except HTTPException as exc:
            if exc.status_code != 409 or exc.detail != "Record changed. Refresh and retry." or attempt == 19:
                raise
            time.sleep(0.005 * (attempt + 1))


def record_vote(key, body):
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
    if mongo is not None:
        from pymongo import ReturnDocument

        # Independent voters need not compete to replace the entire poll.
        field = "votes." + voter_hash
        updated = mongo["polls"].find_one_and_update(
            {"_id": key, "closed": {"$ne": True}, field: {"$exists": False}},
            {"$set": {field: body.optionId}, "$inc": {"version": 1}},
            return_document=ReturnDocument.AFTER,
        )
        if updated is None:
            # Re-read to distinguish a duplicate vote, closure or removal.
            raise HTTPException(409, "Record changed. Refresh and retry.")
        return poll_public(updated)
    votes[voter_hash] = body.optionId
    updated = {**poll, "votes": votes, "version": poll.get("version", 0)+1}
    persist_update(key, poll, updated, "polls")
    return poll_public(updated)


@app.post("/api/polls/{key}/close")
def close_poll(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    poll = records("polls", key)
    if not poll or (poll["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Poll not found")
    updated = {**poll, "closed": True, "version": poll.get("version", 0)+1}
    persist_update(key, poll, updated, "polls")
    return poll_public(updated)


@app.delete("/api/polls/{key}")
def remove_poll(key: str, authorization: str | None = Header(default=None)):
    user = require(authorization)
    poll = records("polls", key)
    if not poll or (poll["owner"] != user["email"] and user["role"] != "admin"):
        raise HTTPException(404, "Poll not found")
    delete_record("polls", key)
    return {"ok": True}


# â”€â”€â”€ Photo-to-Jersey Audit Log (Metadata only, never stores customer photos) â”€
class PhotoRequestLog(BaseModel):
    product: str = Field(max_length=80)
    confidence: float | None = Field(default=None, ge=0, le=1)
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


# â”€â”€â”€ Admin Dashboard API (Phase 05) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
        "orders": [{**o, "next": choices(o)} for o in records("orders")],
        "quotes": records("quotes"),
        "patterns": records("pattern_art"),
        "customers": users,
        "designs": records("designs"),
        "polls": [poll_public(p) for p in records("polls")],
        "photoRequests": records("photo_requests"),
        "settings": records("settings", "store") or {
            "storeName": "KITFORGE",
            "paymentMode": "razorpay" if payments_enabled() else "demo",
            "demoFallback": False,
            "freeShippingThreshold": 1999,
            "flatShippingFee": 99,
        },
    }


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=600)
    family: Literal["jersey","polo","sleeveless","long","shorts","skirt","hoodie","kit","cricket-kit","tracksuit","football","vneck","cycling","singlet"] | None = None
    palette: Literal["charcoal","blue","red","purple"] | None = None
    price: int | None = Field(default=None, ge=1, le=1000000)
    available: bool | None = None
    sizes: list[str] | None = Field(default=None, min_length=1, max_length=len(SIZES))
    fits: list[Literal["Unisex", "Men", "Women", "Junior"]] | None = Field(default=None, min_length=1, max_length=4)

    stock: int | None = Field(default=None, ge=0, le=100000)

    @field_validator("sizes", "fits")
    @classmethod
    def distinct_product_options(cls, values, info):
        if values is None:
            return values
        if len(set(values)) != len(values) or (info.field_name == "sizes" and any(size not in SIZES for size in values)):
            raise ValueError("Choose valid, distinct options")
        return values


class ProductCreate(BaseModel):
    sourceProduct: str = Field(max_length=80)
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=600)
    price: int = Field(ge=1, le=1000000)


class InventoryUpdate(BaseModel):
    stock: int | None = Field(ge=0, le=100000)


@app.post("/api/admin/products", status_code=201)
def create_product(body: ProductCreate, authorization: str | None = Header(default=None)):
    require(authorization, True)
    source = next((p for p in products(True) if p["id"] == body.sourceProduct), None)
    if not source:
        raise HTTPException(404, "Source product not found")
    key = "custom-" + uuid4().hex[:16]
    row = {**source, **body.model_dump(), "id": key, "available": False, "stock": None}
    write("products", key, row, create=True)
    return row


@app.patch("/api/admin/products/{key}")
def admin_product(
    key: str, body: ProductUpdate, authorization: str | None = Header(default=None)
):
    require(authorization, True)
    if key not in {p["id"] for p in products(True)}:
        raise HTTPException(404, "Product not found")
    from seed import PALETTES
    current = records("products", key)
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    palette = changes.pop("palette", None)
    if palette:
        changes["colors"] = PALETTES[["charcoal", "blue", "red", "purple"].index(palette)]
    if "stock" in body.model_fields_set:
        changes.pop("stock", None)
        write("inventory", key, {"id": key, "stock": body.stock})
    if changes:
        if current is None:
            write("products", key, {"id": key, **changes, "version": 1}, create=True)
        else:
            persist_update(key, current, {**current, **changes, "version": current.get("version", 0) + 1}, "products")
    return {"ok": True}


@app.patch("/api/admin/inventory/{key}")
def admin_inventory(key: str, body: InventoryUpdate, authorization: str | None = Header(default=None)):
    require(authorization, True)
    if key not in {p["id"] for p in products(True)}:
        raise HTTPException(404, "Product not found")
    write("inventory", key, {"id": key, "stock": body.stock})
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


STEPS = ["Placed", "Design review", "Design approved", "In production", "Quality inspection",
         "Packed", "Shipped", "Out for delivery", "Delivered"]
TRANSITIONS = {s: [STEPS[i+1]] for i, s in enumerate(STEPS[:-1])}
for stage in STEPS[:6]:
    TRANSITIONS[stage] += ["On hold", "Cancelled"]
TRANSITIONS["Design review"].append("Design revision required")
TRANSITIONS["Design revision required"] = ["Design review", "Cancelled"]
TRANSITIONS["Quality inspection"].append("In production")
TRANSITIONS["Shipped"].append("Shipment delayed")
TRANSITIONS["Out for delivery"] += ["Shipment delayed", "Delivery unsuccessful"]
TRANSITIONS["Shipment delayed"] = ["Shipped", "Out for delivery"]
TRANSITIONS["Delivery unsuccessful"] = ["Out for delivery", "Shipment delayed"]


def choices(order):
    if order["status"] == "On hold":
        allowed = [order.get("resumeStage", "Design review"), "Cancelled"]
    else:
        allowed = TRANSITIONS.get(order["status"], [])
    if order.get("payment") in ("Demo order", "Refunded"):
        return allowed
    return [stage for stage in allowed if stage != "Cancelled"]


class StatusUpdate(BaseModel):
    status: str = Field(max_length=48)
    tracking: str = Field(default="", max_length=100)
    courier: str = Field(default="", max_length=80)
    trackingUrl: str = Field(default="", max_length=450)
    eta: str = Field(default="", max_length=10)
    note: str = Field(default="", max_length=500)
    version: int = Field(ge=0)

    @field_validator("trackingUrl")
    @classmethod
    def trusted_link(cls, url):
        if url and not re.fullmatch(
            r"https://(?:www\.)?(?:bluedart\.com|delhivery\.com|indiapost\.gov\.in|dtdc\.in|dhl\.com|fedex\.com)/[A-Za-z0-9_./?=&%#~-]*", url
        ):
            raise ValueError("Use an approved HTTPS courier link or leave blank")
        return url

    @field_validator("eta")
    @classmethod
    def date_only(cls, value):
        if value:
            from datetime import date
            date.fromisoformat(value)
        return value


def persist_update(key, before, after, bucket="orders"):
    # Prevent simultaneous admin actions from overwriting one another.
    if mongo is not None:
        result = mongo[bucket].replace_one(
            {"_id": key, "version": before.get("version")}, {**after, "_id": key}
        )
        changed = result.matched_count
    else:
        with closing(sqlite3.connect(DB)) as db, db:
            changed = db.execute(
                "UPDATE records SET data=? WHERE bucket=? AND id=? AND data=?",
                (json.dumps(after), bucket, key, json.dumps(before))
            ).rowcount
    if not changed:
        raise HTTPException(409, "Record changed. Refresh and retry.")


@app.patch("/api/admin/orders/{key}")
def admin_order(key: str, body: StatusUpdate, authorization: str | None = Header(default=None)):
    actor = require(authorization, True)
    old = records("orders", key)
    if not old:
        raise HTTPException(404, "Order not found")
    if body.version != old.get("version", 0) or body.status not in choices(old):
        raise HTTPException(409, "Stale or invalid transition")
    timestamp = now()
    updated = {**old, "status": body.status, "version": body.version + 1}
    if body.status == "On hold":
        updated["resumeStage"] = old["status"]
    if body.trackingUrl and old["payment"] == "Demo order":
        raise HTTPException(422, "Demo orders use simulated tracking without courier links")
    if body.status in STEPS[6:] + ["Shipment delayed", "Delivery unsuccessful"]:
        for k in ("courier", "tracking", "trackingUrl", "eta"):
            if getattr(body, k).strip():
                updated[k] = getattr(body, k).strip()
        if body.status == "Shipped" and not (updated.get("courier") and updated.get("tracking")):
            raise HTTPException(422, "Enter the courier and tracking number")
        if body.status == "Shipped":
            updated.setdefault("shippedAt", timestamp)
        updated["shipmentStatus"] = body.status
    else:
        updated["productionStatus"] = body.status
    event = dict(previous=old["status"], status=body.status, at=timestamp,
                 admin=actor["email"], note=body.note)
    updated["events"] = [*old.get("events", []), event]
    persist_update(key, old, updated)
    return updated


def visible_order(item):
    history = [{k: v for k, v in event.items() if k != "admin"} for event in item.get("events", [])]
    fields = {k: v for k, v in item.items() if k != "paymentId"}
    support = (records("settings", "store") or {}).get("supportEmail", "")
    if not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", support):
        support = ""
    return {**fields, "events": history, "stages": STEPS, "supportEmail": support}


@app.patch("/api/admin/orders/{key}/refund-status")
def reconcile_refund(key: str, authorization: str | None = Header(default=None)):
    actor = require(authorization, True)
    order = records("orders", key)
    if not order:
        raise HTTPException(404, "Order not found")
    payment_id = order.get("paymentId", "")
    attempt = records("payment_attempts", key)
    if not payments_enabled() or not re.fullmatch(r"pay_[A-Za-z0-9]+", payment_id) or not attempt:
        raise HTTPException(409, "This order has no linked Razorpay capture")

    payment = razorpay("payments/" + payment_id)
    total = order["total"] * 100
    refunded = payment.get("amount_refunded")
    if (
        payment.get("id") != payment_id
        or payment.get("order_id") != attempt["remote"]
        or payment.get("currency") != "INR"
        or payment.get("amount") != total
        or type(refunded) is not int
        or not 0 <= refunded <= total
    ):
        raise HTTPException(422, "Refund evidence does not match the order")
    prior = order.get("refundedPaise", 0)
    if refunded <= prior:
        return order
    if refunded == total and payment.get("refund_status") != "full":
        raise HTTPException(409, "Full refund confirmation is pending")
    status = "Refunded" if refunded == total else "Partially refunded"
    event = {
        "previous": order["payment"], "status": status, "at": now(),
        "admin": actor["email"], "kind": "payment",
    }
    updated = {
        **order, "payment": status, "refundedPaise": refunded,
        "version": order.get("version", 0) + 1,
        "events": [*order.get("events", []), event],
    }
    persist_update(key, order, updated)
    return updated


@app.get("/api/orders/{key}/carrier")
def order_carrier(key: str, authorization: str | None = Header(default=None)):
    order = tracked_order(key, authorization)
    awb = order.get("tracking", "")
    if not payments_enabled() or order.get("payment") == "Demo order" or not SHIPROCKET_TOKEN or not re.fullmatch(r"[0-9A-Za-z-]{4,40}", awb):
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
