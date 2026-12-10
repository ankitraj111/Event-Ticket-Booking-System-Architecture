from dataclasses import dataclass
from datetime import timedelta
from typing import Protocol
from uuid import UUID

import jwt
from jwt import InvalidTokenError
from pwdlib import PasswordHash

from app.core.clock import Clock
from app.modules.auth.domain import UnauthenticatedError, UserRole


class PasswordHasher(Protocol):
    """Abstraction over password hashing and verification."""

    def hash(self, password: str) -> str:
        """Hash a plaintext password."""
        ...

    def verify(self, password: str, password_hash: str) -> bool:
        """Verify a plaintext password against a stored hash."""
        ...


class Argon2PasswordHasher:
    """Argon2 password hasher backed by pwdlib."""

    def __init__(self) -> None:
        self._hasher = PasswordHash.recommended()

    def hash(self, password: str) -> str:
        return self._hasher.hash(password)

    def verify(self, password: str, password_hash: str) -> bool:
        return self._hasher.verify(password, password_hash)


@dataclass(frozen=True, slots=True)
class TokenPayload:
    """Validated claims decoded from an access JWT."""

    user_id: UUID
    email: str
    role: UserRole


class TokenProvider(Protocol):
    """Abstraction over issuing and verifying access tokens."""

    def create_access_token(self, *, user_id: UUID, email: str, role: UserRole) -> str:
        """Issue a signed access token."""
        ...

    def decode_access_token(self, token: str) -> TokenPayload:
        """Verify and decode an access token, raising UnauthenticatedError on failure."""
        ...


class JwtTokenProvider:
    """JWT access token provider using an injectable Clock for deterministic expiry."""

    def __init__(
        self,
        *,
        secret: str,
        algorithm: str,
        expire_minutes: int,
        clock: Clock,
    ) -> None:
        self._secret = secret
        self._algorithm = algorithm
        self._expire_minutes = expire_minutes
        self._clock = clock

    def create_access_token(self, *, user_id: UUID, email: str, role: UserRole) -> str:
        issued_at = self._clock.now()
        expires_at = issued_at + timedelta(minutes=self._expire_minutes)
        claims = {
            "sub": str(user_id),
            "email": email,
            "role": role.value,
            "iat": int(issued_at.timestamp()),
            "exp": int(expires_at.timestamp()),
        }
        return jwt.encode(claims, self._secret, algorithm=self._algorithm)

    def decode_access_token(self, token: str) -> TokenPayload:
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=[self._algorithm],
                options={"verify_exp": False},
            )
            exp = claims.get("exp")
            if not isinstance(exp, int | float):
                raise UnauthenticatedError("Invalid token expiry")
            if int(self._clock.now().timestamp()) >= int(exp):
                raise UnauthenticatedError("Token has expired")

            sub = claims.get("sub")
            email = claims.get("email")
            role_raw = claims.get("role")
            if (
                not isinstance(sub, str)
                or not isinstance(email, str)
                or not isinstance(role_raw, str)
            ):
                raise UnauthenticatedError("Invalid token claims")

            return TokenPayload(
                user_id=UUID(sub),
                email=email,
                role=UserRole(role_raw),
            )
        except (InvalidTokenError, ValueError) as exc:
            raise UnauthenticatedError("Invalid or expired token") from exc
