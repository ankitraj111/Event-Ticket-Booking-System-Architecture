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
def test_booking_price_snapshot_and_cancel_flow_against_postgres(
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
        json={"name": "Buyer", "email": "buyer@example.com", "password": "BuyerPassword123!"},
    )
    buyer_headers = _auth_headers(
        pg_client, email="buyer@example.com", password="BuyerPassword123!"
    )

    starts_at = (datetime.now(UTC) + timedelta(days=7)).isoformat()
    event_resp = pg_client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "PG-BOOK-1",
            "name": "Postgres Symphony",
            "venue": "Symphony Hall",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "50.00",
            "total_seats": 10,
        },
    )
    assert event_resp.status_code == 201
    event_id = event_resp.json()["id"]

    book_resp = pg_client.post(
        f"/api/events/{event_id}/book",
        headers=buyer_headers,
        json={"tickets": 3},
    )
    assert book_resp.status_code == 201
    booking_id = book_resp.json()["id"]
    assert book_resp.json()["unit_price"] == "50.00"
    assert book_resp.json()["total_price"] == "150.00"

    # Admin raises price and reduces total seats above sold (3): price snapshot remains 50.00
    update_resp = pg_client.put(
        f"/api/events/{event_id}",
        headers=admin_headers,
        json={
            "code": "PG-BOOK-1",
            "name": "Postgres Symphony",
            "venue": "Symphony Hall",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "99.00",
            "total_seats": 8,
        },
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["seats_available"] == 5

    # Event with confirmed booking cannot be deleted
    assert pg_client.delete(f"/api/events/{event_id}", headers=admin_headers).status_code == 409

    # My bookings shows original price snapshot
    me_resp = pg_client.get("/api/bookings/me", headers=buyer_headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["items"][0]["unit_price"] == "50.00"
    assert me_resp.json()["items"][0]["total_price"] == "150.00"

    # Cancel returns 3 seats -> 8 seats available; cancelling again returns 409
    cancel_resp = pg_client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=buyer_headers,
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "CANCELLED"
    assert (
        pg_client.get(f"/api/events/{event_id}", headers=buyer_headers).json()["seats_available"]
        == 8
    )

    twice_resp = pg_client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=buyer_headers,
    )
    assert twice_resp.status_code == 409
    assert twice_resp.json()["error"]["code"] == "BOOKING_ALREADY_CANCELLED"
