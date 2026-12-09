"""Credential-gated external services. Local checkout needs none of these."""

import base64
from email.message import EmailMessage
import json
import logging
import os
import smtplib
from urllib.error import URLError
from urllib.request import Request, urlopen

from fastapi import HTTPException

RAZORPAY_KEY = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_SECRET = os.getenv("RAZORPAY_KEY_SECRET")
RAZORPAY_WEBHOOK = os.getenv("RAZORPAY_WEBHOOK_SECRET")
SHIPROCKET_TOKEN = os.getenv("SHIPROCKET_TOKEN")


def json_request(url, headers, body=None):
    request = Request(
        url,
        headers={"Content-Type": "application/json", **headers},
        data=json.dumps(body).encode() if body is not None else None,
    )
    try:
        with urlopen(request, timeout=12) as response:
            return json.load(response)
    except (URLError, TimeoutError, ValueError) as exc:
        raise HTTPException(
            502, "The provider request failed. Try again shortly."
        ) from exc


def razorpay(path, body=None):
    auth = base64.b64encode(f"{RAZORPAY_KEY}:{RAZORPAY_SECRET}".encode()).decode()
    return json_request(
        "https://api.razorpay.com/v1/" + path, {"Authorization": "Basic " + auth}, body
    )


def shiprocket_status(awb):
    payload = json_request(
        "https://apiv2.shiprocket.in/v1/external/courier/track/awb/" + awb,
        {"Authorization": "Bearer " + SHIPROCKET_TOKEN},
    )
    info = payload.get("tracking_data", {})
    if not info.get("track_status"):
        raise HTTPException(404, "No Shiprocket tracking information for this AWB")
    shipment = (info.get("shipment_track") or [{}])[0]
    return {"carrierStatus": shipment.get("current_status") or "Tracking available"}


def send_confirmation(order):
    host, sender = os.getenv("SMTP_HOST"), os.getenv("SMTP_FROM")
    if not (host and sender):
        return
    message = EmailMessage()
    message["Subject"] = f"KITFORGE order {order['id']}"
    message["From"] = sender
    message["To"] = order["owner"]
    message.set_content(
        f"Your KITFORGE order {order['id']} has been placed.\nTotal: INR {order['total']:,}\nSign in to KITFORGE to see your order details."
    )
    try:
        with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=10) as smtp:
            smtp.starttls()
            if os.getenv("SMTP_USER"):
                smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException, ValueError, KeyError):
        logging.getLogger(__name__).warning(
            "Could not send confirmation for order %s", order["id"]
        )
