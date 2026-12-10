import pytest
from app.core.config import Settings
from app.db.seed import seed_admin
from app.modules.auth.domain import UserRole
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


@pytest.mark.integration
def test_register_login_and_duplicate_email_against_postgres(pg_client: TestClient) -> None:
    register_resp = pg_client.post(
        "/api/auth/register",
        json={
            "name": "Integration User",
            "email": "User@Example.COM",
            "password": "Password123!",
        },
    )
    assert register_resp.status_code == 201
    assert register_resp.json()["email"] == "user@example.com"
    assert register_resp.json()["role"] == "USER"

    duplicate_resp = pg_client.post(
        "/api/auth/register",
        json={
            "name": "Duplicate User",
            "email": "user@example.com",
            "password": "Password123!",
        },
    )
    assert duplicate_resp.status_code == 409
    assert duplicate_resp.json()["error"]["code"] == "EMAIL_EXISTS"

    login_resp = pg_client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "Password123!"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    me_resp = pg_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "user@example.com"


@pytest.mark.integration
def test_seed_admin_is_idempotent_and_can_authenticate(
    pg_client: TestClient,
    db_session: Session,
) -> None:
    settings = Settings(
        admin_name="Platform Admin",
        admin_email="admin@example.com",
        admin_password="AdminPassword123!",
    )

    first = seed_admin(db_session, settings=settings)
    second = seed_admin(db_session, settings=settings)

    assert first.id == second.id
    assert first.role == UserRole.ADMIN

    login_resp = pg_client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "AdminPassword123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["role"] == "ADMIN"
