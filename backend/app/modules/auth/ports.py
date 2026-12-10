from typing import Protocol
from uuid import UUID

from app.modules.auth.domain import User


class UserReader(Protocol):
    """Read-only port for user persistence."""

    def get_by_email(self, email: str) -> User | None:
        """Return a user by normalized email, or None if absent."""
        ...

    def get_by_id(self, user_id: UUID) -> User | None:
        """Return a user by ID, or None if absent."""
        ...


class UserWriter(Protocol):
    """Write-only port for user persistence."""

    def create(self, user: User) -> User:
        """Persist a new user and return the saved entity."""
        ...


class UserRepository(UserReader, UserWriter, Protocol):
    """Combined user repository interface."""
