from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from app.core.errors import AppError


class UserRole(StrEnum):
    """Supported authorization roles."""

    USER = "USER"
    ADMIN = "ADMIN"


@dataclass(frozen=True, slots=True)
class User:
    """Domain entity representing an authenticated user account."""

    id: UUID
    name: str
    email: str
    password_hash: str
    role: UserRole
    created_at: datetime


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    """Authenticated caller principal extracted from a validated JWT."""

    id: UUID
    email: str
    role: UserRole


class EmailAlreadyExistsError(AppError):
    """Raised when registering with an email already in use."""

    def __init__(self, email: str) -> None:
        super().__init__(
            status_code=409,
            code="EMAIL_EXISTS",
            message="Email is already registered",
            details={"email": email},
        )


class InvalidCredentialsError(AppError):
    """Raised on invalid login credentials without revealing account existence."""

    def __init__(self) -> None:
        super().__init__(
            status_code=401,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password",
        )


class UnauthenticatedError(AppError):
    """Raised when authentication token is missing, invalid, or expired."""

    def __init__(self, message: str = "Authentication required") -> None:
        super().__init__(
            status_code=401,
            code="UNAUTHENTICATED",
            message=message,
        )


class ForbiddenError(AppError):
    """Raised when the caller lacks required role or ownership permissions."""

    def __init__(self, message: str = "Insufficient permissions") -> None:
        super().__init__(
            status_code=403,
            code="FORBIDDEN",
            message=message,
        )
