from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from app.core.errors import AppError
from app.core.security import Argon2PasswordHasher, JwtTokenProvider
from app.modules.auth.domain import UserRole


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current

    def advance(self, delta: timedelta) -> None:
        self._current = self._current + delta


def test_argon2_hasher_hashes_and_verifies_password() -> None:
    hasher = Argon2PasswordHasher()

    hashed = hasher.hash("Str0ngPass!")

    assert hashed != "Str0ngPass!"
    assert hashed.startswith("$argon2")
    assert hasher.verify("Str0ngPass!", hashed) is True
    assert hasher.verify("WrongPass1!", hashed) is False


def test_jwt_provider_creates_and_decodes_token() -> None:
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    provider = JwtTokenProvider(
        secret="test-secret-key-at-least-32-bytes-long",
        algorithm="HS256",
        expire_minutes=30,
        clock=clock,
    )
    user_id = uuid4()

    token = provider.create_access_token(
        user_id=user_id,
        email="alice@example.com",
        role=UserRole.USER,
    )
    payload = provider.decode_access_token(token)

    assert payload.user_id == user_id
    assert payload.email == "alice@example.com"
    assert payload.role == UserRole.USER


def test_jwt_provider_rejects_expired_token() -> None:
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    provider = JwtTokenProvider(
        secret="test-secret-key-at-least-32-bytes-long",
        algorithm="HS256",
        expire_minutes=30,
        clock=clock,
    )
    token = provider.create_access_token(
        user_id=uuid4(),
        email="alice@example.com",
        role=UserRole.ADMIN,
    )

    clock.advance(timedelta(minutes=31))

    with pytest.raises(AppError) as exc_info:
        provider.decode_access_token(token)
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "UNAUTHENTICATED"


def test_jwt_provider_rejects_tampered_token() -> None:
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    provider = JwtTokenProvider(
        secret="test-secret-key-at-least-32-bytes-long",
        algorithm="HS256",
        expire_minutes=30,
        clock=clock,
    )

    with pytest.raises(AppError) as exc_info:
        provider.decode_access_token("not.a.valid.jwt")
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "UNAUTHENTICATED"
