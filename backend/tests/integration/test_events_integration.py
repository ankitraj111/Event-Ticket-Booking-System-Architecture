from datetime import UTC, datetime, timedelta

import pytest
from app.core.config import Settings
from app.db.seed import seed_admin, seed_sample_events
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


def _auth_headers(pg_client: TestClient, *, email: str, password: str) -> dict[str, str]:
    resp = pg_client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.mark.integration
def test_events_crud_br1_search_and_add_seats_against_postgres(
    pg_client: TestClient,
    db_session: Session,
) -> None:
    admin_settings = Settings(
        admin_name="Admin",
        admin_email="admin@example.com",
        admin_password="AdminPassword123!",
    )
    seed_admin(db_session, settings=admin_settings)
    admin_headers = _auth_headers(
        pg_client, email="admin@example.com", password="AdminPassword123!"
    )

    pg_client.post(
        "/api/auth/register",
        json={"name": "User", "email": "user@example.com", "password": "UserPassword123!"},
    )
    user_headers = _auth_headers(pg_client, email="user@example.com", password="UserPassword123!")

    starts_at = (datetime.now(UTC) + timedelta(days=10)).isoformat()
    create_resp = pg_client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "PG-JAZZ-1",
            "name": "Postgres Jazz Gala",
            "venue": "Grand Symphony Hall",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "75.50",
            "total_seats": 200,
        },
    )
    assert create_resp.status_code == 201
    event_id = create_resp.json()["id"]

    # BR1 case-insensitive duplicate rejected on Postgres unique index
    dup_resp = pg_client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "pg-jazz-1",
            "name": "Another Event",
            "venue": "Other Venue",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "30.00",
            "total_seats": 50,
        },
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error"]["code"] == "EVENT_CODE_EXISTS"

    # USER blocked from admin routes
    assert (
        pg_client.post(
            f"/api/events/{event_id}/add-seats",
            headers=user_headers,
            json={"seats": 25},
        ).status_code
        == 403
    )

    # Admin add seats atomically
    add_resp = pg_client.post(
        f"/api/events/{event_id}/add-seats",
        headers=admin_headers,
        json={"seats": 25},
    )
    assert add_resp.status_code == 200
    assert add_resp.json()["total_seats"] == 225
    assert add_resp.json()["seats_available"] == 225

    # Trigram search & filter
    search_resp = pg_client.get(
        "/api/events/search",
        headers=user_headers,
        params={"q": "jazz", "venue": "symphony", "min_price": "50.00"},
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] == 1
    assert search_resp.json()["items"][0]["id"] == event_id

    # Delete event with no bookings succeeds
    del_resp = pg_client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert del_resp.status_code == 204


@pytest.mark.integration
def test_seed_sample_events_is_idempotent(db_session: Session) -> None:
    first = seed_sample_events(db_session)
    second = seed_sample_events(db_session)

    assert len(first) == 4
    assert [e.id for e in first] == [e.id for e in second]
