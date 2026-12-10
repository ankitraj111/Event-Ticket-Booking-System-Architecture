from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from app.modules.events.domain import (
    CapacityBelowSoldError,
    Event,
    EventCategory,
    EventCodeExistsError,
    EventHasConfirmedBookingsError,
    EventNotFoundError,
    EventSortField,
    InvalidSeatAdditionError,
)
from app.modules.events.filters import EventSearchCriteria, matches_criteria
from app.modules.events.ports import PaginatedEvents
from app.modules.events.service import EventService


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current


class InMemoryEventRepository:
    def __init__(self) -> None:
        self._events: dict[UUID, Event] = {}

    def get_by_id(self, event_id: UUID) -> Event | None:
        return self._events.get(event_id)

    def get_by_code(self, code: str) -> Event | None:
        target = code.strip().lower()
        for event in self._events.values():
            if event.code.lower() == target:
                return event
        return None

    def list_upcoming(
        self,
        *,
        now: datetime,
        page: int,
        page_size: int,
    ) -> PaginatedEvents:
        upcoming = sorted(
            (e for e in self._events.values() if e.starts_at > now),
            key=lambda e: e.starts_at,
        )
        offset = (page - 1) * page_size
        return PaginatedEvents(
            items=upcoming[offset : offset + page_size],
            total=len(upcoming),
            page=page,
            page_size=page_size,
        )

    def search(self, criteria: EventSearchCriteria) -> PaginatedEvents:
        matched = [e for e in self._events.values() if matches_criteria(e, criteria)]
        if criteria.sort == EventSortField.PRICE:
            matched.sort(key=lambda e: (e.ticket_price, e.starts_at))
        else:
            matched.sort(key=lambda e: e.starts_at)
        offset = (criteria.page - 1) * criteria.page_size
        return PaginatedEvents(
            items=matched[offset : offset + criteria.page_size],
            total=len(matched),
            page=criteria.page,
            page_size=criteria.page_size,
        )

    def create(self, event: Event) -> Event:
        if self.get_by_code(event.code) is not None:
            raise EventCodeExistsError(event.code)
        self._events[event.id] = event
        return event

    def update(self, event: Event) -> Event:
        existing_by_code = self.get_by_code(event.code)
        if existing_by_code is not None and existing_by_code.id != event.id:
            raise EventCodeExistsError(event.code)
        self._events[event.id] = event
        return event

    def add_seats(self, *, event_id: UUID, seats: int, updated_at: datetime) -> Event | None:
        existing = self._events.get(event_id)
        if existing is None:
            return None
        updated = replace(
            existing,
            total_seats=existing.total_seats + seats,
            seats_available=existing.seats_available + seats,
            updated_at=updated_at,
        )
        self._events[event_id] = updated
        return updated

    def delete(self, event_id: UUID) -> bool:
        return self._events.pop(event_id, None) is not None

    def seed_with_sold_seats(self, event: Event, *, sold: int) -> None:
        self._events[event.id] = replace(
            event,
            seats_available=event.total_seats - sold,
        )


class FakeBookingChecker:
    def __init__(self, booked_event_ids: set[UUID] | None = None) -> None:
        self._booked = booked_event_ids or set()

    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        return event_id in self._booked


def _build_service(
    booked_ids: set[UUID] | None = None,
) -> tuple[EventService, InMemoryEventRepository, FakeClock]:
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    repo = InMemoryEventRepository()
    checker = FakeBookingChecker(booked_ids)
    return EventService(events=repo, booking_checker=checker, clock=clock), repo, clock


def test_create_event_initializes_seats_and_enforces_br1_unique_code() -> None:
    service, _, clock = _build_service()

    created = service.create_event(
        code="JAZZ-01",
        name="Winter Jazz",
        venue="Main Hall",
        category=EventCategory.CONCERT,
        starts_at=clock.now() + timedelta(days=5),
        ticket_price=Decimal("49.99"),
        total_seats=120,
    )

    assert created.total_seats == 120
    assert created.seats_available == 120
    assert created.code == "JAZZ-01"

    with pytest.raises(EventCodeExistsError) as exc_info:
        service.create_event(
            code="jazz-01",
            name="Another Jazz",
            venue="Side Hall",
            category=EventCategory.CONCERT,
            starts_at=clock.now() + timedelta(days=6),
            ticket_price=Decimal("25.00"),
            total_seats=50,
        )
    assert exc_info.value.status_code == 409
    assert exc_info.value.code == "EVENT_CODE_EXISTS"


def test_update_event_checks_br1_and_capacity_against_sold_seats() -> None:
    service, repo, clock = _build_service()
    first = service.create_event(
        code="CONF-1",
        name="Tech Conf",
        venue="Hall A",
        category=EventCategory.CONFERENCE,
        starts_at=clock.now() + timedelta(days=10),
        ticket_price=Decimal("100.00"),
        total_seats=100,
    )
    service.create_event(
        code="CONF-2",
        name="Other Conf",
        venue="Hall B",
        category=EventCategory.CONFERENCE,
        starts_at=clock.now() + timedelta(days=12),
        ticket_price=Decimal("80.00"),
        total_seats=50,
    )
    repo.seed_with_sold_seats(first, sold=30)

    # Keep same code (case-insensitively) and reduce capacity to 60 -> 30 available
    updated = service.update_event(
        event_id=first.id,
        code="conf-1",
        name="Tech Conf 2026",
        venue="Hall A",
        category=EventCategory.CONFERENCE,
        starts_at=first.starts_at,
        ticket_price=Decimal("120.00"),
        total_seats=60,
    )
    assert updated.seats_available == 30

    # Reducing total_seats below 30 sold seats fails with 409
    with pytest.raises(CapacityBelowSoldError):
        service.update_event(
            event_id=first.id,
            code="conf-1",
            name="Tech Conf 2026",
            venue="Hall A",
            category=EventCategory.CONFERENCE,
            starts_at=first.starts_at,
            ticket_price=Decimal("120.00"),
            total_seats=29,
        )

    # Updating code to CONF-2 fails BR1
    with pytest.raises(EventCodeExistsError):
        service.update_event(
            event_id=first.id,
            code="conf-2",
            name="Tech Conf 2026",
            venue="Hall A",
            category=EventCategory.CONFERENCE,
            starts_at=first.starts_at,
            ticket_price=Decimal("120.00"),
            total_seats=60,
        )


def test_add_seats_increments_total_and_available_and_rejects_non_positive() -> None:
    service, _, clock = _build_service()
    created = service.create_event(
        code="SPT-1",
        name="Derby",
        venue="Stadium",
        category=EventCategory.SPORTS,
        starts_at=clock.now() + timedelta(days=3),
        ticket_price=Decimal("30.00"),
        total_seats=100,
    )

    updated = service.add_seats(event_id=created.id, seats=50)
    assert updated.total_seats == 150
    assert updated.seats_available == 150

    with pytest.raises(InvalidSeatAdditionError):
        service.add_seats(event_id=created.id, seats=0)

    with pytest.raises(EventNotFoundError):
        service.add_seats(event_id=uuid4(), seats=10)


def test_delete_event_rejects_when_confirmed_bookings_exist() -> None:
    booked_id = uuid4()
    service, repo, clock = _build_service({booked_id})
    now = clock.now()
    booked_event = Event(
        id=booked_id,
        code="BKD-1",
        name="Booked Show",
        venue="Arena",
        category=EventCategory.THEATRE,
        starts_at=now + timedelta(days=2),
        ticket_price=Decimal("40.00"),
        total_seats=100,
        seats_available=90,
        created_at=now,
        updated_at=now,
    )
    repo.create(booked_event)
    empty_event = service.create_event(
        code="EMP-1",
        name="Empty Show",
        venue="Arena",
        category=EventCategory.THEATRE,
        starts_at=now + timedelta(days=4),
        ticket_price=Decimal("40.00"),
        total_seats=100,
    )

    with pytest.raises(EventHasConfirmedBookingsError) as exc_info:
        service.delete_event(booked_event.id)
    assert exc_info.value.status_code == 409

    service.delete_event(empty_event.id)
    with pytest.raises(EventNotFoundError):
        service.get_event(empty_event.id)


def test_list_upcoming_excludes_past_events_and_search_sorts_by_price() -> None:
    service, _, clock = _build_service()
    now = clock.now()
    service.create_event(
        code="PAST-1",
        name="Old Show",
        venue="Club",
        category=EventCategory.CONCERT,
        starts_at=now - timedelta(hours=2),
        ticket_price=Decimal("10.00"),
        total_seats=50,
    )
    service.create_event(
        code="EXP-1",
        name="Expensive Gala",
        venue="Grand Hall",
        category=EventCategory.CONCERT,
        starts_at=now + timedelta(days=5),
        ticket_price=Decimal("200.00"),
        total_seats=50,
    )
    service.create_event(
        code="CHP-1",
        name="Indie Night",
        venue="Club",
        category=EventCategory.CONCERT,
        starts_at=now + timedelta(days=7),
        ticket_price=Decimal("25.00"),
        total_seats=50,
    )

    upcoming = service.list_upcoming(page=1, page_size=10)
    assert upcoming.total == 2
    assert [e.code for e in upcoming.items] == ["EXP-1", "CHP-1"]

    by_price = service.search_events(
        EventSearchCriteria(category=EventCategory.CONCERT, sort=EventSortField.PRICE)
    )
    assert [e.code for e in by_price.items] == ["PAST-1", "CHP-1", "EXP-1"]
