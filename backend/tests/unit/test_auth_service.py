from datetime import UTC, datetime
from uuid import UUID

import pytest
from app.core.security import Argon2PasswordHasher, JwtTokenProvider
from app.modules.auth.domain import (
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    User,
    UserRole,
)
from app.modules.auth.service import AuthService


class FakeClock:
    def __init__(self, now_dt: datetime) -> None:
        self._now = now_dt

    def now(self) -> datetime:
        return self._now


class InMemoryUserRepository:
    def __init__(self) -> None:
        self._users_by_id: dict[UUID, User] = {}
        self._users_by_email: dict[str, User] = {}

    def get_by_email(self, email: str) -> User | None:
        return self._users_by_email.get(email.lower())

    def get_by_id(self, user_id: UUID) -> User | None:
        return self._users_by_id.get(user_id)

    def create(self, user: User) -> User:
        normalized = user.email.lower()
        if normalized in self._users_by_email:
            raise EmailAlreadyExistsError(normalized)
        self._users_by_id[user.id] = user
        self._users_by_email[normalized] = user
        return user


def _build_service() -> tuple[AuthService, InMemoryUserRepository, JwtTokenProvider]:
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    repo = InMemoryUserRepository()
    hasher = Argon2PasswordHasher()
    token_provider = JwtTokenProvider(
        secret="unit-test-secret-key-at-least-32-bytes",
        algorithm="HS256",
        expire_minutes=60,
        clock=clock,
    )
    service = AuthService(
        users=repo,
        hasher=hasher,
        tokens=token_provider,
        clock=clock,
    )
    return service, repo, token_provider


def test_register_normalizes_email_hashes_password_and_sets_user_role() -> None:
    service, repo, _ = _build_service()

    created = service.register(
        name="  Alice Example  ",
        email="  Alice@Example.COM ",
        password="Password123!",
    )

    assert created.name == "Alice Example"
    assert created.email == "alice@example.com"
    assert created.role == UserRole.USER
    assert created.password_hash != "Password123!"
    stored = repo.get_by_id(created.id)
    assert stored is not None
    assert stored.email == "alice@example.com"


def test_register_rejects_duplicate_email_case_insensitively() -> None:
    service, _, _ = _build_service()
    service.register(name="Alice", email="alice@example.com", password="Password123!")

    with pytest.raises(EmailAlreadyExistsError) as exc_info:
        service.register(name="Alice Two", email="ALICE@example.com", password="Password123!")

    assert exc_info.value.status_code == 409
    assert exc_info.value.code == "EMAIL_EXISTS"


def test_login_returns_jwt_and_user_for_valid_credentials() -> None:
    service, _, token_provider = _build_service()
    registered = service.register(
        name="Bob",
        email="bob@example.com",
        password="Password123!",
    )

    result = service.login(email="BOB@example.com", password="Password123!")

    assert result.user.id == registered.id
    payload = token_provider.decode_access_token(result.access_token)
    assert payload.user_id == registered.id
    assert payload.role == UserRole.USER


def test_login_rejects_unknown_email_and_wrong_password_with_same_error() -> None:
    service, _, _ = _build_service()
    service.register(name="Bob", email="bob@example.com", password="Password123!")

    with pytest.raises(InvalidCredentialsError) as missing_exc:
        service.login(email="nobody@example.com", password="Password123!")

    with pytest.raises(InvalidCredentialsError) as wrong_pw_exc:
        service.login(email="bob@example.com", password="WrongPassword1!")

    assert missing_exc.value.status_code == 401
    assert wrong_pw_exc.value.status_code == 401
    assert missing_exc.value.message == wrong_pw_exc.value.message
