from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from app.modules.auth.domain import ForbiddenError
from app.modules.bookings.domain import (
    Booking,
    BookingAlreadyCancelledError,
    BookingEventSummary,
    BookingNotFoundError,
    BookingRules,
    BookingStatus,
    BookingWithEvent,
    EventAlreadyStartedError,
    InsufficientSeatsError,
    InvalidTicketCountError,
)
from app.modules.bookings.ports import PaginatedBookings
from app.modules.bookings.service import BookingService
from app.modules.events.domain import Event, EventCategory, EventNotFoundError


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current

    def advance(self, delta: timedelta) -> None:
        self._current = self._current + delta


class InMemoryBookingEnv:
    """In-memory transactional fake sharing event + booking state."""

    def __init__(self) -> None:
        self.events: dict[UUID, Event] = {}
        self.bookings: dict[UUID, Booking] = {}

    def get_by_id(self, event_id: UUID) -> Event | None:
        return self.events.get(event_id)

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
        event = self.events.get(event_id)
        if event is None:
            raise EventNotFoundError(event_id)
        if event.starts_at <= booked_at:
            raise EventAlreadyStartedError()
        if event.seats_available < tickets:
            raise InsufficientSeatsError(event.seats_available)

        updated_event = replace(event, seats_available=event.seats_available - tickets)
        self.events[event_id] = updated_event
        booking = Booking(
            id=booking_id,
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price=unit_price,
            total_price=total_price,
            status=BookingStatus.CONFIRMED,
            booked_at=booked_at,
            cancelled_at=None,
        )
        self.bookings[booking_id] = booking
        return BookingWithEvent(
            booking=booking,
            event=BookingEventSummary(
                code=updated_event.code,
                name=updated_event.name,
                venue=updated_event.venue,
                starts_at=updated_event.starts_at,
            ),
        )

    def list_by_user(
        self,
        *,
        user_id: UUID,
        page: int,
        page_size: int,
    ) -> PaginatedBookings:
        mine = sorted(
            (b for b in self.bookings.values() if b.user_id == user_id),
            key=lambda b: b.booked_at,
            reverse=True,
        )
        offset = (page - 1) * page_size
        items: list[BookingWithEvent] = []
        for b in mine[offset : offset + page_size]:
            ev = self.events[b.event_id]
            items.append(
                BookingWithEvent(
                    booking=b,
                    event=BookingEventSummary(
                        code=ev.code,
                        name=ev.name,
                        venue=ev.venue,
                        starts_at=ev.starts_at,
                    ),
                )
            )
        return PaginatedBookings(
            items=items,
            total=len(mine),
            page=page,
            page_size=page_size,
        )

    def cancel_booking(
        self,
        *,
        booking_id: UUID,
        caller_id: UUID,
        now: datetime,
    ) -> BookingWithEvent:
        booking = self.bookings.get(booking_id)
        if booking is None:
            raise BookingNotFoundError(booking_id)
        event = self.events[booking.event_id]
        BookingRules.validate_cancellation(
            booking=booking,
            caller_id=caller_id,
            event_starts_at=event.starts_at,
            now=now,
        )
        cancelled = replace(
            booking,
            status=BookingStatus.CANCELLED,
            cancelled_at=now,
        )
        self.bookings[booking_id] = cancelled
        self.events[event.id] = replace(
            event,
            seats_available=event.seats_available + booking.tickets,
        )
        return BookingWithEvent(
            booking=cancelled,
            event=BookingEventSummary(
                code=event.code,
                name=event.name,
                venue=event.venue,
                starts_at=event.starts_at,
            ),
        )


def _setup() -> tuple[BookingService, InMemoryBookingEnv, FakeClock, Event]:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    clock = FakeClock(now)
    env = InMemoryBookingEnv()
    event = Event(
        id=uuid4(),
        code="CONF-2026",
        name="Systems Conf",
        venue="Main Hall",
        category=EventCategory.CONFERENCE,
        starts_at=now + timedelta(days=3),
        ticket_price=Decimal("75.50"),
        total_seats=10,
        seats_available=10,
        created_at=now,
        updated_at=now,
    )
    env.events[event.id] = event
    service = BookingService(events=env, bookings=env, clock=clock)
    return service, env, clock, event


def test_book_tickets_decrements_seats_and_stores_price_snapshot() -> None:
    service, env, _, event = _setup()
    user_id = uuid4()

    result = service.book_tickets(user_id=user_id, event_id=event.id, tickets=3)

    assert result.booking.tickets == 3
    assert result.booking.unit_price == Decimal("75.50")
    assert result.booking.total_price == Decimal("226.50")
    assert result.booking.status == BookingStatus.CONFIRMED
    assert env.events[event.id].seats_available == 7

    # Price change on event afterward does not change booking snapshot (BR4)
    env.events[event.id] = replace(env.events[event.id], ticket_price=Decimal("120.00"))
    mine = service.list_my_bookings(user_id=user_id, page=1, page_size=10)
    assert mine.items[0].booking.unit_price == Decimal("75.50")
    assert mine.items[0].booking.total_price == Decimal("226.50")


def test_book_tickets_rejects_invalid_qty_insufficient_seats_and_past_event() -> None:
    service, env, clock, event = _setup()
    user_id = uuid4()

    with pytest.raises(InvalidTicketCountError):
        service.book_tickets(user_id=user_id, event_id=event.id, tickets=0)

    with pytest.raises(InsufficientSeatsError):
        service.book_tickets(user_id=user_id, event_id=event.id, tickets=11)
    assert env.events[event.id].seats_available == 10

    clock.advance(timedelta(days=4))
    with pytest.raises(EventAlreadyStartedError):
        service.book_tickets(user_id=user_id, event_id=event.id, tickets=1)
    assert env.events[event.id].seats_available == 10


def test_cancel_booking_returns_seats_once_and_enforces_owner_and_start_time() -> None:
    service, env, clock, event = _setup()
    owner_id = uuid4()
    other_id = uuid4()
    created = service.book_tickets(user_id=owner_id, event_id=event.id, tickets=4)
    assert env.events[event.id].seats_available == 6

    with pytest.raises(ForbiddenError):
        service.cancel_booking(booking_id=created.booking.id, caller_id=other_id)
    assert env.events[event.id].seats_available == 6

    cancelled = service.cancel_booking(booking_id=created.booking.id, caller_id=owner_id)
    assert cancelled.booking.status == BookingStatus.CANCELLED
    assert cancelled.booking.cancelled_at == clock.now()
    assert env.events[event.id].seats_available == 10

    with pytest.raises(BookingAlreadyCancelledError):
        service.cancel_booking(booking_id=created.booking.id, caller_id=owner_id)
    assert env.events[event.id].seats_available == 10


def test_cancel_after_event_start_is_rejected() -> None:
    service, env, clock, event = _setup()
    owner_id = uuid4()
    created = service.book_tickets(user_id=owner_id, event_id=event.id, tickets=2)

    clock.advance(timedelta(days=3))
    with pytest.raises(EventAlreadyStartedError):
        service.cancel_booking(booking_id=created.booking.id, caller_id=owner_id)
    assert env.events[event.id].seats_available == 8
