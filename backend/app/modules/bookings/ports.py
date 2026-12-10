from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Protocol
from uuid import UUID

from app.modules.bookings.domain import BookingWithEvent
from app.modules.events.domain import Event


class EventLookup(Protocol):
    """Minimal read port for looking up an event during booking."""

    def get_by_id(self, event_id: UUID) -> Event | None:
        """Fetch an event by ID."""
        ...


@dataclass(frozen=True, slots=True)
class PaginatedBookings:
    """Paginated list of bookings with event summaries."""

    items: list[BookingWithEvent]
    total: int
    page: int
    page_size: int


class BookingRepository(Protocol):
    """Transactional persistence port for bookings."""

    def book_tickets(
        self,
        *,
        booking_id: UUID,
        user_id: UUID,
        event_id: UUID,
        tickets: int,
        unit_price: Decimal,
        total_price: Decimal,
        booked_at: datetime,
    ) -> BookingWithEvent:
        """Atomically decrement seats (if upcoming & sufficient) and insert booking."""
        ...

    def list_by_user(
        self,
        *,
        user_id: UUID,
        page: int,
        page_size: int,
    ) -> PaginatedBookings:
        """Return paginated bookings for a user ordered by booked_at DESC."""
        ...

    def cancel_booking(
        self,
        *,
        booking_id: UUID,
        caller_id: UUID,
        now: datetime,
    ) -> BookingWithEvent:
        """Lock booking, enforce BR5 rules, mark CANCELLED, and return seats."""
        ...
