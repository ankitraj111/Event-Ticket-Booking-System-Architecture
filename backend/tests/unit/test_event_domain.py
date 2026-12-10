from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from app.modules.events.domain import (
    CapacityBelowSoldError,
    Event,
    EventCategory,
    EventStatusHint,
    InvalidSearchFilterError,
    compute_status_hint,
    validate_capacity_update,
)
from app.modules.events.filters import EventSearchCriteria, matches_criteria


def _sample_event(
    *,
    starts_at: datetime,
    total_seats: int = 100,
    seats_available: int = 40,
    ticket_price: Decimal = Decimal("49.50"),
    category: EventCategory = EventCategory.CONCERT,
    name: str = "Midnight Jazz Live",
    venue: str = "Blue Note Hall",
) -> Event:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    return Event(
        id=uuid4(),
        code="JAZZ-2026",
        name=name,
        venue=venue,
        category=category,
        starts_at=starts_at,
        ticket_price=ticket_price,
        total_seats=total_seats,
        seats_available=seats_available,
        created_at=now,
        updated_at=now,
    )


def test_compute_status_hint_returns_available_sold_out_and_started() -> None:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    upcoming = _sample_event(starts_at=now + timedelta(days=1), seats_available=10)
    sold_out = _sample_event(starts_at=now + timedelta(days=1), seats_available=0)
    started = _sample_event(starts_at=now, seats_available=25)
    past = _sample_event(starts_at=now - timedelta(hours=1), seats_available=25)

    assert compute_status_hint(upcoming, now=now) == EventStatusHint.AVAILABLE
    assert compute_status_hint(sold_out, now=now) == EventStatusHint.SOLD_OUT
    assert compute_status_hint(started, now=now) == EventStatusHint.STARTED
    assert compute_status_hint(past, now=now) == EventStatusHint.STARTED


def test_validate_capacity_update_rejects_total_below_sold_seats() -> None:
    # 100 total - 40 available = 60 sold
    new_available = validate_capacity_update(
        current_total_seats=100,
        current_seats_available=40,
        new_total_seats=60,
    )
    assert new_available == 0

    with pytest.raises(CapacityBelowSoldError) as exc_info:
        validate_capacity_update(
            current_total_seats=100,
            current_seats_available=40,
            new_total_seats=59,
        )
    assert exc_info.value.status_code == 409


def test_search_criteria_rejects_inverted_price_or_date_ranges() -> None:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)

    with pytest.raises(InvalidSearchFilterError) as price_exc:
        EventSearchCriteria(min_price=Decimal("50.00"), max_price=Decimal("10.00"))
    assert price_exc.value.status_code == 422
    assert price_exc.value.code == "VALIDATION_ERROR"

    with pytest.raises(InvalidSearchFilterError) as date_exc:
        EventSearchCriteria(date_from=now + timedelta(days=5), date_to=now)
    assert date_exc.value.status_code == 422


def test_composable_filters_match_name_venue_category_price_and_dates() -> None:
    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    jazz = _sample_event(
        starts_at=now + timedelta(days=3),
        name="Midnight Jazz Live",
        venue="Blue Note Hall",
        category=EventCategory.CONCERT,
        ticket_price=Decimal("45.00"),
    )
    conf = _sample_event(
        starts_at=now + timedelta(days=10),
        name="Python Summit",
        venue="Convention Center",
        category=EventCategory.CONFERENCE,
        ticket_price=Decimal("199.00"),
    )

    criteria = EventSearchCriteria(
        q="jazz",
        venue="blue",
        category=EventCategory.CONCERT,
        min_price=Decimal("20.00"),
        max_price=Decimal("100.00"),
        date_from=now,
        date_to=now + timedelta(days=5),
    )

    assert matches_criteria(jazz, criteria) is True
    assert matches_criteria(conf, criteria) is False
