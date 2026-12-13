from pathlib import Path

import pytest
from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def test_sqlite_dev_bootstrap_seeds_and_supports_full_booking_flow(tmp_path: Path) -> None:
    db_file = tmp_path / "local_dev.db"
    settings = Settings(
        database_url=f"sqlite+pysqlite:///{db_file}",
        jwt_secret="sqlite-dev-test-secret-key-at-least-32-bytes",
    )
    app = create_app(settings)
    client = TestClient(app)

    assert client.get("/ready").json() == {"status": "ready"}

    admin_login = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    assert admin_login.status_code == 200
    assert admin_login.json()["user"]["role"] == "ADMIN"

    reg = client.post(
        "/api/auth/register",
        json={"name": "Dev User", "email": "dev@example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    user_login = client.post(
        "/api/auth/login",
        json={"email": "dev@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {user_login.json()['access_token']}"}

    events_resp = client.get("/api/events", headers=headers)
    assert events_resp.status_code == 200
    assert events_resp.json()["total"] == 60
    first_event_id = events_resp.json()["items"][0]["id"]

    # Public discovery APIs work without authentication
    cities_resp = client.get("/api/public/events/cities")
    assert cities_resp.status_code == 200
    assert len(cities_resp.json()) == 12

    london_resp = client.get("/api/public/events?city=London")
    assert london_resp.status_code == 200
    assert london_resp.json()["total"] == 5

    detail_resp = client.get(f"/api/public/events/{first_event_id}")
    assert detail_resp.status_code == 200
    initial_interested = detail_resp.json()["event"]["interested_count"]

    interest_resp = client.post(
        f"/api/public/events/{first_event_id}/interest",
        json={"delta": 1},
    )
    assert interest_resp.status_code == 200
    assert interest_resp.json()["interested_count"] == initial_interested + 1

    book_resp = client.post(
        f"/api/events/{first_event_id}/book",
        headers=headers,
        json={"tickets": 2},
    )
    assert book_resp.status_code == 201
    booking_id = book_resp.json()["id"]

    cancel_resp = client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "CANCELLED"


def test_settings_parses_comma_separated_cors_and_normalizes_postgres_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgres://user:pass@db.neon.tech/neondb?sslmode=require")
    monkeypatch.setenv("CORS_ORIGINS", "https://stagepass-booking.vercel.app,http://localhost:5173")
    cfg = Settings()
    assert cfg.database_url == "postgresql+psycopg://user:pass@db.neon.tech/neondb?sslmode=require"
    assert cfg.cors_origins == ["https://stagepass-booking.vercel.app", "http://localhost:5173"]
