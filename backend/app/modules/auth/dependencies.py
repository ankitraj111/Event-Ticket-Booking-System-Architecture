from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.clock import Clock, SystemClock
from app.core.config import Settings, get_settings
from app.core.security import (
    Argon2PasswordHasher,
    JwtTokenProvider,
    PasswordHasher,
    TokenProvider,
)
from app.db.session import get_db
from app.modules.auth.domain import (
    AuthenticatedUser,
    ForbiddenError,
    UnauthenticatedError,
    UserRole,
)
from app.modules.auth.repository import SqlAlchemyUserRepository
from app.modules.auth.service import AuthService

_bearer_scheme = HTTPBearer(auto_error=False)


def get_clock() -> Clock:
    """Provide the system UTC clock."""
    return SystemClock()


def get_password_hasher() -> PasswordHasher:
    """Provide the Argon2 password hasher."""
    return Argon2PasswordHasher()


def get_token_provider(
    settings: Settings = Depends(get_settings),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> TokenProvider:
    """Provide the JWT access token provider."""
    return JwtTokenProvider(
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.jwt_expire_minutes,
        clock=clock,
    )


def get_auth_service(
    db: Session = Depends(get_db),  # noqa: B008
    hasher: PasswordHasher = Depends(get_password_hasher),  # noqa: B008
    tokens: TokenProvider = Depends(get_token_provider),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> AuthService:
    """Construct AuthService wired to SQLAlchemy and security providers."""
    return AuthService(
        users=SqlAlchemyUserRepository(db),
        hasher=hasher,
        tokens=tokens,
        clock=clock,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),  # noqa: B008
    tokens: TokenProvider = Depends(get_token_provider),  # noqa: B008
) -> AuthenticatedUser:
    """Validate Bearer JWT and return the authenticated caller principal."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthenticatedError("Missing or invalid authorization header")

    payload = tokens.decode_access_token(credentials.credentials)
    return AuthenticatedUser(
        id=payload.user_id,
        email=payload.email,
        role=payload.role,
    )


def require_admin(
    current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
) -> AuthenticatedUser:
    """Enforce ADMIN role on protected administrative endpoints."""
    if current_user.role != UserRole.ADMIN:
        raise ForbiddenError("Admin access required")
    return current_user
