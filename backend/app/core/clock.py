from datetime import UTC, datetime
from typing import Protocol


class Clock(Protocol):
    """Abstraction over current UTC time for deterministic testing."""

    def now(self) -> datetime:
        """Return the current timezone-aware UTC datetime."""
        ...


class SystemClock:
    """Production clock returning the current system UTC time."""

    def now(self) -> datetime:
        return datetime.now(UTC)
