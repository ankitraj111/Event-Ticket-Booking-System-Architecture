import logging
from decimal import Decimal
from uuid import UUID, uuid4

from app.core.clock import Clock
from app.modules.bookings.domain import (
    BookingRules,
    BookingWithEvent,
)
from app.modules.bookings.ports import BookingRepository, EventLookup, PaginatedBookings
from app.modules.events.domain import EventNotFoundError

logger = logging.getLogger("app.bookings")


class BookingService:
    """Application service orchestrating ticket booking, listing, and cancellation."""

    def __init__(
        self,
        *,
        events: EventLookup,
        bookings: BookingRepository,
        clock: Clock,
    ) -> None:
        self._events = events
        self._bookings = bookings
        self._clock = clock

    def book_tickets(self, *, user_id: UUID, event_id: UUID, tickets: int) -> BookingWithEvent:
        """Book tickets atomically with price snapshot and seat availability guard."""
        now = self._clock.now()
        event = self._events.get_by_id(event_id)
        if event is None:
            raise EventNotFoundError(event_id)

        BookingRules.validate_booking_request(event=event, tickets=tickets, now=now)
        unit_price = event.ticket_price.quantize(Decimal("0.01"))
        total_price = BookingRules.calculate_total_price(unit_price=unit_price, tickets=tickets)

        created = self._bookings.book_tickets(
            booking_id=uuid4(),
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price=unit_price,
            total_price=total_price,
            booked_at=now,
        )
        logger.info(
            "Booking confirmed: booking_id=%s user_id=%s event_id=%s tickets=%s total=%s",
            created.booking.id,
            user_id,
            event_id,
            tickets,
            total_price,
        )
        return created

    def list_my_bookings(
        self,
        *,
        user_id: UUID,
        page: int = 1,
        page_size: int = 12,
    ) -> PaginatedBookings:
        """Return paginated bookings belonging to the authenticated caller."""
        return self._bookings.list_by_user(user_id=user_id, page=page, page_size=page_size)

    def cancel_booking(self, *, booking_id: UUID, caller_id: UUID) -> BookingWithEvent:
        """Cancel a booking if owned by caller, not already cancelled, and before start."""
        cancelled = self._bookings.cancel_booking(
            booking_id=booking_id,
            caller_id=caller_id,
            now=self._clock.now(),
        )
        logger.info(
            "Booking cancelled: booking_id=%s user_id=%s event_id=%s tickets_returned=%s",
            booking_id,
            caller_id,
            cancelled.booking.event_id,
            cancelled.booking.tickets,
        )
        return cancelled
