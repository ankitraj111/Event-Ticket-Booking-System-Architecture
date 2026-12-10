from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from app.modules.auth.domain import ForbiddenError
from app.modules.bookings.domain import (
    Booking,
    BookingAlreadyCancelledError,
    BookingRules,
    BookingStatus,
    EventAlreadyStartedError,
    InsufficientSeatsError,
    InvalidTicketCountError,
)
from app.modules.events.domain import Event, EventCategory


def _event(
    *,
    starts_at: datetime,
    seats_available: int = 10,
    ticket_price: Decimal = Decimal("33.33"),
) -> Event:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    return Event(
        id=uuid4(),
        code="EVT-1",
        name="Concert",
        venue="Hall",
        category=EventCategory.CONCERT,
        starts_at=starts_at,
        ticket_price=ticket_price,
        total_seats=50,
        seats_available=seats_available,
        created_at=now,
        updated_at=now,
    )


def test_validate_booking_request_enforces_br2_and_br3() -> None:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    upcoming = _event(starts_at=now + timedelta(days=2), seats_available=5)
    past = _event(starts_at=now - timedelta(minutes=1), seats_available=5)

    BookingRules.validate_booking_request(event=upcoming, tickets=5, now=now)

    with pytest.raises(InvalidTicketCountError) as bad_qty:
        BookingRules.validate_booking_request(event=upcoming, tickets=0, now=now)
    assert bad_qty.value.status_code == 422

    with pytest.raises(InsufficientSeatsError) as no_seats:
        BookingRules.validate_booking_request(event=upcoming, tickets=6, now=now)
    assert no_seats.value.status_code == 409
    assert no_seats.value.code == "INSUFFICIENT_SEATS"

    with pytest.raises(EventAlreadyStartedError) as started:
        BookingRules.validate_booking_request(event=past, tickets=1, now=now)
    assert started.value.status_code == 409
    assert started.value.code == "EVENT_ALREADY_STARTED"


def test_calculate_total_price_uses_exact_decimal_multiplication() -> None:
    total = BookingRules.calculate_total_price(unit_price=Decimal("19.99"), tickets=3)
    assert total == Decimal("59.97")


def test_validate_cancellation_enforces_br5_owner_status_and_start_time() -> None:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    owner_id = uuid4()
    other_id = uuid4()

    confirmed = Booking(
        id=uuid4(),
        user_id=owner_id,
        event_id=uuid4(),
        tickets=2,
        unit_price=Decimal("40.00"),
        total_price=Decimal("80.00"),
        status=BookingStatus.CONFIRMED,
        booked_at=now - timedelta(hours=1),
        cancelled_at=None,
    )
    cancelled = Booking(
        id=uuid4(),
        user_id=owner_id,
        event_id=confirmed.event_id,
        tickets=2,
        unit_price=Decimal("40.00"),
        total_price=Decimal("80.00"),
        status=BookingStatus.CANCELLED,
        booked_at=now - timedelta(hours=1),
        cancelled_at=now - timedelta(minutes=10),
    )

    BookingRules.validate_cancellation(
        booking=confirmed,
        caller_id=owner_id,
        event_starts_at=now + timedelta(hours=2),
        now=now,
    )

    with pytest.raises(ForbiddenError) as not_owner:
        BookingRules.validate_cancellation(
            booking=confirmed,
            caller_id=other_id,
            event_starts_at=now + timedelta(hours=2),
            now=now,
        )
    assert not_owner.value.status_code == 403

    with pytest.raises(BookingAlreadyCancelledError) as already_cancelled:
        BookingRules.validate_cancellation(
            booking=cancelled,
            caller_id=owner_id,
            event_starts_at=now + timedelta(hours=2),
            now=now,
        )
    assert already_cancelled.value.status_code == 409
    assert already_cancelled.value.code == "BOOKING_ALREADY_CANCELLED"

    with pytest.raises(EventAlreadyStartedError) as after_start:
        BookingRules.validate_cancellation(
            booking=confirmed,
            caller_id=owner_id,
            event_starts_at=now,
            now=now,
        )
    assert after_start.value.status_code == 409
    assert after_start.value.code == "EVENT_ALREADY_STARTED"
