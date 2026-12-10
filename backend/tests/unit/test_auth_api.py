from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.core.clock import Clock
from app.core.config import Settings
from app.core.security import Argon2PasswordHasher, JwtTokenProvider
from app.main import create_app
from app.modules.auth.dependencies import (
    get_auth_service,
    get_current_user,
    get_token_provider,
    require_admin,
)
from app.modules.auth.domain import (
    AuthenticatedUser,
    EmailAlreadyExistsError,
    User,
    UserRole,
)
from app.modules.auth.service import AuthService
from fastapi import Depends
from fastapi.testclient import TestClient


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current


class InMemoryUserRepo:
    def __init__(self) -> None:
        self._by_id: dict[UUID, User] = {}
        self._by_email: dict[str, User] = {}

    def get_by_email(self, email: str) -> User | None:
        return self._by_email.get(email.strip().lower())

    def get_by_id(self, user_id: UUID) -> User | None:
        return self._by_id.get(user_id)

    def create(self, user: User) -> User:
        key = user.email.lower()
        if key in self._by_email:
            raise EmailAlreadyExistsError(key)
        self._by_id[user.id] = user
        self._by_email[key] = user
        return user


def _make_test_client() -> tuple[TestClient, InMemoryUserRepo, JwtTokenProvider, Clock]:
    settings = Settings(
        jwt_secret="api-test-secret-key-at-least-32-bytes-long",
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
    )
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    repo = InMemoryUserRepo()
    hasher = Argon2PasswordHasher()
    tokens = JwtTokenProvider(
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.jwt_expire_minutes,
        clock=clock,
    )
    service = AuthService(users=repo, hasher=hasher, tokens=tokens, clock=clock)

    app = create_app(settings)
    app.dependency_overrides[get_auth_service] = lambda: service
    app.dependency_overrides[get_token_provider] = lambda: tokens

    @app.get("/_test/admin-only")
    def _admin_only(
        admin: AuthenticatedUser = Depends(require_admin),  # noqa: B008
    ) -> dict[str, str]:
        return {"id": str(admin.id), "role": admin.role.value}

    return TestClient(app), repo, tokens, clock


def test_register_returns_201_and_never_exposes_password_hash() -> None:
    client, _, _, _ = _make_test_client()

    response = client.post(
        "/api/auth/register",
        json={
            "name": "Alice Example",
            "email": "Alice@Example.com",
            "password": "Password123!",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Alice Example"
    assert body["email"] == "alice@example.com"
    assert body["role"] == "USER"
    assert "password_hash" not in body
    assert "password" not in body


def test_register_ignores_role_escalation_attempt() -> None:
    client, _, _, _ = _make_test_client()

    response = client.post(
        "/api/auth/register",
        json={
            "name": "Attacker",
            "email": "attacker@example.com",
            "password": "Password123!",
            "role": "ADMIN",
        },
    )

    assert response.status_code == 201
    assert response.json()["role"] == "USER"


def test_register_rejects_weak_password_with_standard_error_contract() -> None:
    client, _, _, _ = _make_test_client()

    response = client.post(
        "/api/auth/register",
        json={
            "name": "Alice",
            "email": "alice@example.com",
            "password": "weak",
        },
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_register_rejects_duplicate_email_with_409() -> None:
    client, _, _, _ = _make_test_client()
    payload = {
        "name": "Alice",
        "email": "alice@example.com",
        "password": "Password123!",
    }
    assert client.post("/api/auth/register", json=payload).status_code == 201

    duplicate = client.post("/api/auth/register", json=payload)

    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "EMAIL_EXISTS"


def test_login_and_me_flow() -> None:
    client, _, _, _ = _make_test_client()
    client.post(
        "/api/auth/register",
        json={
            "name": "Bob",
            "email": "bob@example.com",
            "password": "Password123!",
        },
    )

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "Password123!"},
    )
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data["token_type"] == "bearer"
    assert login_data["user"]["email"] == "bob@example.com"
    assert "password_hash" not in login_data["user"]

    me_resp = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {login_data['access_token']}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "bob@example.com"
    assert me_resp.json()["role"] == "USER"


def test_login_rejects_invalid_credentials_with_401() -> None:
    client, _, _, _ = _make_test_client()
    response = client.post(
        "/api/auth/login",
        json={"email": "missing@example.com", "password": "Password123!"},
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_protected_endpoint_requires_valid_bearer_token() -> None:
    client, _, _, _ = _make_test_client()

    missing = client.get("/api/auth/me")
    invalid = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})

    assert missing.status_code == 401
    assert missing.json()["error"]["code"] == "UNAUTHENTICATED"
    assert invalid.status_code == 401
    assert invalid.json()["error"]["code"] == "UNAUTHENTICATED"


def test_admin_guard_rejects_user_with_403_and_allows_admin() -> None:
    client, _, tokens, _ = _make_test_client()
    user_token = tokens.create_access_token(
        user_id=uuid4(), email="user@example.com", role=UserRole.USER
    )
    admin_token = tokens.create_access_token(
        user_id=uuid4(), email="admin@example.com", role=UserRole.ADMIN
    )

    # Verify get_current_user dependency is importable and exported cleanly.
    assert callable(get_current_user)

    user_resp = client.get(
        "/_test/admin-only",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    admin_resp = client.get(
        "/_test/admin-only",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert user_resp.status_code == 403
    assert user_resp.json()["error"]["code"] == "FORBIDDEN"
    assert admin_resp.status_code == 200
    assert admin_resp.json()["role"] == "ADMIN"
