"""Exercise the API on isolated SQLite storage and mock the payment provider."""

import json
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
        main, ENABLE_LIVE_PAYMENTS=False, RAZORPAY_KEY=None, RAZORPAY_SECRET=None, RAZORPAY_WEBHOOK=None
    ), TestClient(main.app) as client:
        catalogue = client.get("/api/catalogue").json()
        assert len(catalogue["sports"]) == 48
        assert len(catalogue["products"]) >= 72
        assert any(p["id"] == "tennis-5" and p["family"] == "skirt" for p in catalogue["products"])
        assert all(p["family"] != "trousers" for p in catalogue["products"])
        for sport in catalogue["sports"]:
            count = sum(p["sport"] == sport["id"] for p in catalogue["products"])
            # Retired kit and tracksuit SKUs are excluded in backend/seed.py.
            minimum = {"cricket": 2, "football": 3}.get(sport["id"], 4)
            assert count >= (minimum if sport["featured"] else 1)

        snapshot = json.loads((Path(__file__).resolve().parents[1]/"src"/"seed.json").read_text(encoding="utf-8-sig"))
        def assignments(data):
            return {(p["id"],p["sport"],p["family"]) for p in data["products"]}
        assert assignments(catalogue) == assignments(snapshot)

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

        admin = client.post("/api/login", json={
            "email": "admin@example.test", "password": "test-admin-passphrase",
        })
        assert admin.status_code == 200
        admin_headers = {"Authorization": "Bearer " + admin.json()["token"]}
        refund = {"amount_refunded": 0, "refund_status": None}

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
                **refund,
            }

        with patch.multiple(main, ENABLE_LIVE_PAYMENTS=False, RAZORPAY_KEY="key_unused", RAZORPAY_WEBHOOK="unused", SHIPROCKET_TOKEN="unused"):
            catalogue = client.get("/api/catalogue").json()
            assert catalogue["paymentMode"] == "demo" and not catalogue["carrierTracking"]
            assert client.get("/api/orders/" + order["id"] + "/carrier", headers=customer).status_code == 404
            assert client.post("/api/payment/start", json=checkout, headers=customer).status_code == 503
            assert client.post("/api/razorpay-webhook", content=b"{}").status_code == 404

        with patch.multiple(
            main,
            ENABLE_LIVE_PAYMENTS=True,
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
            detail_path = "/api/orders/" + paid.json()["id"]
            assert "paymentId" not in paid.json()
            refund_path = "/api/admin/orders/" + paid.json()["id"] + "/refund-status"
            assert client.patch(refund_path, headers=customer).status_code == 403
            refund.update(amount_refunded=100, refund_status="partial")
            partial = client.patch(refund_path, headers=admin_headers)
            assert partial.status_code == 200 and partial.json()["payment"] == "Partially refunded"
            assert client.patch(refund_path, headers=admin_headers).json() == partial.json()
            refund.update(amount_refunded=order["total"] * 100, refund_status="full")
            assert client.patch(refund_path, headers=admin_headers).json()["payment"] == "Refunded"
            customer_order = client.get(detail_path, headers=customer).json()
            assert customer_order["status"] == "Placed"
            assert len(customer_order["events"]) == 2 and "admin" not in customer_order["events"][0]
            assert client.post(url, json=proof, headers=customer).json() == customer_order

print(
    "API smoke passed: catalogue, totals, order retries, authorization and mocked Razorpay capture."
)
