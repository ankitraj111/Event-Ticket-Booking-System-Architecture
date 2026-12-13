import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def _make_sqlite_client(tmp_path: Path) -> tuple[TestClient, dict[str, str], str, Decimal]:
    db_file = tmp_path / "pay_api.db"
    settings = Settings(
        database_url=f"sqlite+pysqlite:///{db_file}",
        jwt_secret="payments-api-test-secret-key-at-least-32-bytes",
        razorpay_key_id="",
        razorpay_key_secret="",
        razorpay_webhook_secret="local_sandbox_webhook_secret",
    )
    app = create_app(settings)
    client = TestClient(app)

    client.post(
        "/api/auth/register",
        json={"name": "Payer", "email": "payer@example.com", "password": "Password123!"},
    )
    login = client.post(
        "/api/auth/login",
        json={"email": "payer@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    events = client.get("/api/events", headers=headers).json()["items"]
    event_id = events[0]["id"]
    unit_price = Decimal(events[0]["ticket_price"])
    return client, headers, event_id, unit_price


def test_razorpay_checkout_verify_and_cancel_api_flow(tmp_path: Path) -> None:
    client, headers, event_id, unit_price = _make_sqlite_client(tmp_path)

    assert (
        client.post(
            "/api/payments/razorpay/create-order",
            json={"event_id": event_id, "tickets": 2},
        ).status_code
        == 401
    )

    # Create order with Idempotency-Key
    order1 = client.post(
        "/api/payments/razorpay/create-order",
        headers={**headers, "Idempotency-Key": "checkout-req-1"},
        json={"event_id": event_id, "tickets": 2},
    )
    assert order1.status_code == 201
    order_data = order1.json()
    assert order_data["mode"] == "simulated"
    assert order_data["currency"] == "INR"
    assert order_data["amount_minor"] == int(unit_price * 200)

    # Same Idempotency-Key returns same order without holding extra seats
    order2 = client.post(
        "/api/payments/razorpay/create-order",
        headers={**headers, "Idempotency-Key": "checkout-req-1"},
        json={"event_id": event_id, "tickets": 2},
    )
    assert order2.status_code == 201
    assert order2.json()["order_id"] == order_data["order_id"]
    assert client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"] == 118

    # Tampered signature rejected
    bad_verify = client.post(
        "/api/payments/razorpay/verify",
        headers=headers,
        json={
            "booking_id": order_data["booking_id"],
            "razorpay_order_id": order_data["order_id"],
            "razorpay_payment_id": "pay_fake",
            "razorpay_signature": "invalid_sig",
        },
    )
    assert bad_verify.status_code == 400
    assert bad_verify.json()["error"]["code"] == "PAYMENT_SIGNATURE_INVALID"

    # Simulated authorize + verify confirms booking
    auth_resp = client.post(
        "/api/payments/razorpay/demo-authorize",
        headers=headers,
        json={"booking_id": order_data["booking_id"], "order_id": order_data["order_id"]},
    )
    assert auth_resp.status_code == 200
    verify_resp = client.post(
        "/api/payments/razorpay/verify",
        headers=headers,
        json={
            "booking_id": order_data["booking_id"],
            **auth_resp.json(),
        },
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["status"] == "CONFIRMED"

    # Cancelling a pending order releases held seats
    order3 = client.post(
        "/api/payments/razorpay/create-order",
        headers=headers,
        json={"event_id": event_id, "tickets": 3},
    )
    assert client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"] == 115

    cancel_resp = client.post(
        "/api/payments/razorpay/cancel-order",
        headers=headers,
        json={"booking_id": order3.json()["booking_id"]},
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "CANCELLED"
    assert client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"] == 118


def test_razorpay_webhook_verifies_signature_and_confirms_booking(tmp_path: Path) -> None:
    client, headers, event_id, unit_price = _make_sqlite_client(tmp_path)
    order = client.post(
        "/api/payments/razorpay/create-order",
        headers=headers,
        json={"event_id": event_id, "tickets": 1},
    ).json()

    body = (
        f'{{"event":"payment.captured","payload":{{"payment":{{"entity":'
        f'{{"id":"pay_wh_99","order_id":"{order["order_id"]}"}}}}}}}}'
    ).encode()
    bad = client.post(
        "/api/payments/razorpay/webhook",
        content=body,
        headers={"X-Razorpay-Signature": "bad"},
    )
    assert bad.status_code == 400

    sig = hmac.new(b"local_sandbox_webhook_secret", body, hashlib.sha256).hexdigest()
    good = client.post(
        "/api/payments/razorpay/webhook",
        content=body,
        headers={"X-Razorpay-Signature": sig},
    )
    assert good.status_code == 200

    my_bookings = client.get("/api/bookings/me", headers=headers).json()["items"]
    assert my_bookings[0]["status"] == "CONFIRMED"
    assert Decimal(my_bookings[0]["total_price"]) == unit_price
    assert datetime.now(UTC) - timedelta(minutes=1) < datetime.fromisoformat(
        my_bookings[0]["booked_at"]
    )
    assert uuid4() != order["booking_id"]
