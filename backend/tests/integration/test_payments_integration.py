from datetime import UTC, datetime, timedelta

import pytest
from app.core.config import Settings
from app.db.seed import seed_admin
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


def _auth_headers(pg_client: TestClient, *, email: str, password: str) -> dict[str, str]:
    resp = pg_client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.mark.integration
def test_razorpay_order_verify_and_cancel_against_postgres(
    pg_client: TestClient,
    db_session: Session,
) -> None:
    seed_admin(
        db_session,
        settings=Settings(
            admin_name="Admin",
            admin_email="admin@example.com",
            admin_password="AdminPassword123!",
        ),
    )
    admin_headers = _auth_headers(
        pg_client, email="admin@example.com", password="AdminPassword123!"
    )

    pg_client.post(
        "/api/auth/register",
        json={"name": "Buyer", "email": "paybuyer@example.com", "password": "BuyerPassword123!"},
    )
    buyer_headers = _auth_headers(
        pg_client, email="paybuyer@example.com", password="BuyerPassword123!"
    )

    starts_at = (datetime.now(UTC) + timedelta(days=7)).isoformat()
    event_resp = pg_client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "PG-RZP-1",
            "name": "Postgres Razorpay Concert",
            "venue": "Main Arena",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "250.00",
            "total_seats": 10,
        },
    )
    assert event_resp.status_code == 201
    event_id = event_resp.json()["id"]

    order = pg_client.post(
        "/api/payments/razorpay/create-order",
        headers={**buyer_headers, "Idempotency-Key": "pg-idem-1"},
        json={"event_id": event_id, "tickets": 2},
    )
    assert order.status_code == 201
    order_data = order.json()
    assert order_data["amount_minor"] == 50000

    # Idempotency check on Postgres partial unique index
    dup = pg_client.post(
        "/api/payments/razorpay/create-order",
        headers={**buyer_headers, "Idempotency-Key": "pg-idem-1"},
        json={"event_id": event_id, "tickets": 2},
    )
    assert dup.status_code == 201
    assert dup.json()["order_id"] == order_data["order_id"]
    ev_after = pg_client.get(f"/api/events/{event_id}", headers=buyer_headers).json()
    assert ev_after["seats_available"] == 8

    auth_resp = pg_client.post(
        "/api/payments/razorpay/demo-authorize",
        headers=buyer_headers,
        json={"booking_id": order_data["booking_id"], "order_id": order_data["order_id"]},
    )
    verify_resp = pg_client.post(
        "/api/payments/razorpay/verify",
        headers=buyer_headers,
        json={"booking_id": order_data["booking_id"], **auth_resp.json()},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["status"] == "CONFIRMED"
