from dataclasses import dataclass
from uuid import uuid4

from app.core.clock import Clock
from app.core.security import PasswordHasher, TokenProvider
from app.modules.auth.domain import (
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    User,
    UserRole,
)
from app.modules.auth.ports import UserRepository

# Precomputed Argon2id dummy hash used so missing-email logins execute constant-time work.
_DUMMY_PASSWORD_HASH = (
    "$argon2id$v=19$m=65536,t=3,p=4$"
    "YWFhYWFhYWFhYWFhYWFhYQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
)


@dataclass(frozen=True, slots=True)
class LoginResult:
    """Result returned upon successful user authentication."""

    access_token: str
    user: User


class AuthService:
    """Application service handling user registration and JWT authentication."""

    def __init__(
        self,
        *,
        users: UserRepository,
        hasher: PasswordHasher,
        tokens: TokenProvider,
        clock: Clock,
    ) -> None:
        self._users = users
        self._hasher = hasher
        self._tokens = tokens
        self._clock = clock

    def register(self, *, name: str, email: str, password: str) -> User:
        """Register a new standard USER account with normalized lowercase email."""
        normalized_email = email.strip().lower()
        if self._users.get_by_email(normalized_email) is not None:
            raise EmailAlreadyExistsError(normalized_email)

        user = User(
            id=uuid4(),
            name=name.strip(),
            email=normalized_email,
            password_hash=self._hasher.hash(password),
            role=UserRole.USER,
            created_at=self._clock.now(),
        )
        return self._users.create(user)

    def login(self, *, email: str, password: str) -> LoginResult:
        """Authenticate credentials in constant time and issue a signed access JWT."""
        normalized_email = email.strip().lower()
        user = self._users.get_by_email(normalized_email)
        if user is None:
            # Perform dummy verification to prevent timing-based email enumeration.
            self._hasher.verify(password, _DUMMY_PASSWORD_HASH)
            raise InvalidCredentialsError()

        if not self._hasher.verify(password, user.password_hash):
            raise InvalidCredentialsError()

        access_token = self._tokens.create_access_token(
            user_id=user.id,
            email=user.email,
            role=user.role,
        )
        return LoginResult(access_token=access_token, user=user)
