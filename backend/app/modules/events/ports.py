from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from app.modules.events.domain import Event
from app.modules.events.filters import EventSearchCriteria


@dataclass(frozen=True, slots=True)
class PaginatedEvents:
    """Paginated slice of events with total count."""

    items: list[Event]
    total: int
    page: int
    page_size: int


class EventReader(Protocol):
    """Read-only port for event persistence."""

    def get_by_id(self, event_id: UUID) -> Event | None:
        """Fetch an event by ID."""
        ...

    def get_by_code(self, code: str) -> Event | None:
        """Fetch an event by case-insensitive code."""
        ...

    def list_upcoming(
        self,
        *,
        now: datetime,
        page: int,
        page_size: int,
    ) -> PaginatedEvents:
        """List upcoming events (starts_at > now) ordered by starts_at ascending."""
        ...

    def search(self, criteria: EventSearchCriteria) -> PaginatedEvents:
        """Search events using composable filter criteria and pagination."""
        ...


class EventWriter(Protocol):
    """Write-only port for event persistence."""

    def create(self, event: Event) -> Event:
        """Persist a new event."""
        ...

    def update(self, event: Event) -> Event:
        """Persist updated fields of an existing event."""
        ...

    def add_seats(self, *, event_id: UUID, seats: int, updated_at: datetime) -> Event | None:
        """Atomically increment total_seats and seats_available."""
        ...

    def delete(self, event_id: UUID) -> bool:
        """Delete an event by ID, returning True if deleted."""
        ...


class EventBookingChecker(Protocol):
    """Port checking whether an event has confirmed bookings before deletion."""

    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        """Return True if at least one confirmed booking exists for this event."""
        ...


class EventRepository(EventReader, EventWriter, Protocol):
    """Combined event repository port."""
