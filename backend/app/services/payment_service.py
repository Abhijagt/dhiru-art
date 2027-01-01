import hashlib
import hmac
import uuid
import httpx
from ..config import settings


def is_razorpay_configured() -> bool:
    return bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)


async def create_gateway_order(amount_inr: float, receipt: str) -> dict:
    amount_paise = max(100, int(round(amount_inr * 100)))
    if is_razorpay_configured():
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                json={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": receipt,
                    "payment_capture": 1,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return {
                "sandbox_mode": False,
                "gateway": "razorpay_live",
                "razorpay_key_id": settings.RAZORPAY_KEY_ID,
                "razorpay_order_id": data["id"],
                "amount": amount_inr,
                "amount_paise": amount_paise,
                "currency": "INR",
            }

    return {
        "sandbox_mode": True,
        "gateway": "razorpay_sandbox",
        "razorpay_key_id": None,
        "razorpay_order_id": f"order_sandbox_{uuid.uuid4().hex[:14]}",
        "amount": amount_inr,
        "amount_paise": amount_paise,
        "currency": "INR",
    }


def verify_gateway_signature(razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str) -> bool:
    if not is_razorpay_configured():
        return razorpay_order_id.startswith("order_sandbox_") and bool(razorpay_payment_id)

    body = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
        body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, razorpay_signature or "")
