"""Exercise the API on isolated SQLite storage and mock the payment provider."""

import hashlib
import hmac
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
os.environ.pop("MONGO_URI", None)
os.environ.pop("SMTP_HOST", None)
os.environ.update(
    ADMIN_EMAIL="admin@example.test",
    ADMIN_PASSWORD="test-admin-passphrase",
    JWT_SECRET="isolated-test-secret-of-at-least-32-characters",
)
import main

shipping = {
    "name": "Test Customer",
    "address": "12 Test Street",
    "city": "Delhi",
    "state": "Delhi",
    "pin": "110001",
    "phone": "9000000001",
}

with TemporaryDirectory() as temporary:
    main.DB = str(Path(temporary) / "test.sqlite3")
    with patch.multiple(
        main, RAZORPAY_KEY=None, RAZORPAY_SECRET=None, RAZORPAY_WEBHOOK=None
    ), TestClient(main.app) as client:
        catalogue = client.get("/api/catalogue").json()
        assert len(catalogue["sports"]) == 48
        assert len(catalogue["products"]) >= 72
        ids = {product["id"] for product in catalogue["products"]}
        assert "cricket-3" in ids
        assert ids.isdisjoint({"cricket-4", "football-4", "corporate-and-event-teamwear-2"})
        for sport in catalogue["sports"]:
            count = sum(p["sport"] == sport["id"] for p in catalogue["products"])
            minimum = 3 if sport["id"] in {"cricket", "football"} else 4
            assert count >= (minimum if sport["featured"] else 1)

        def register(email):
            response = client.post(
                "/api/register",
                json={
                    "name": "Test Customer",
                    "email": email,
                    "password": "test-customer-password",
                },
            )
            assert response.status_code == 201, response.text
            return {"Authorization": "Bearer " + response.json()["token"]}

        customer = register("customer@example.test")
        another = register("other@example.test")
        assert client.get("/api/admin", headers=customer).status_code == 403
        product = catalogue["products"][0]
        item = {
            "product": product["id"],
            "size": "M",
            "fit": "Unisex",
            "color": product["colors"][0],
            "quantity": 2,
        }
        checkout = {"items": [item], "shipping": shipping, "requestId": str(uuid4())}
        response = client.post("/api/orders", json=checkout, headers=customer)
        assert response.status_code == 201, response.text
        order = response.json()
        assert order["total"] == 2 * product["price"] + 99
        assert (
            client.post("/api/orders", json=checkout, headers=customer).json() == order
        )
        assert (
            client.get("/api/orders/" + order["id"], headers=another).status_code == 404
        )
        assert client.get("/api/orders/" + order["id"]).status_code == 401

        def razorpay(path, body=None):
            if path == "orders":
                assert body["amount"] == order["total"] * 100
                assert body["currency"] == "INR"
                return {"id": "order_Mock"}
            assert path == "payments/pay_Mock"
            return {
                "id": "pay_Mock",
                "order_id": "order_Mock",
                "status": "captured",
                "currency": "INR",
                "amount": order["total"] * 100,
            }

        with patch.multiple(
            main,
            RAZORPAY_KEY="rzp_test_mock",
            RAZORPAY_SECRET="mock-secret",
            razorpay=razorpay,
        ):
            checkout["requestId"] = str(uuid4())
            assert (
                client.post("/api/orders", json=checkout, headers=customer).status_code
                == 409
            )
            start = client.post("/api/payment/start", json=checkout, headers=customer)
            assert start.status_code == 200, start.text
            proof = {
                "razorpay_order_id": "order_Mock",
                "razorpay_payment_id": "pay_Mock",
                "razorpay_signature": "0" * 64,
            }
            url = f"/api/payment/{start.json()['id']}/verify"
            assert client.post(url, json=proof, headers=another).status_code == 404
            assert client.post(url, json=proof, headers=customer).status_code == 422
            proof["razorpay_signature"] = hmac.new(
                b"mock-secret", b"order_Mock|pay_Mock", hashlib.sha256
            ).hexdigest()
            paid = client.post(url, json=proof, headers=customer)
            assert paid.status_code == 200, paid.text
            assert paid.json()["payment"] == "Paid via Razorpay"
            assert client.post(url, json=proof, headers=customer).json() == paid.json()
            assert len(client.get("/api/orders", headers=customer).json()) == 2

print(
    "API smoke passed: catalogue, totals, order retries, authorization and mocked Razorpay capture."
)
