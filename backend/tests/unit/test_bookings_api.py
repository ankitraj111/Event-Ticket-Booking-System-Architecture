from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.core.config import Settings
from app.core.security import JwtTokenProvider
from app.main import create_app
from app.modules.auth.dependencies import get_clock, get_token_provider
from app.modules.auth.domain import UserRole
from app.modules.bookings.dependencies import get_booking_service
from app.modules.bookings.domain import (
    Booking,
    BookingEventSummary,
    BookingNotFoundError,
    BookingRules,
    BookingStatus,
    BookingWithEvent,
    EventAlreadyStartedError,
    InsufficientSeatsError,
)
from app.modules.bookings.ports import PaginatedBookings
from app.modules.bookings.service import BookingService
from app.modules.events.dependencies import get_event_service
from app.modules.events.domain import Event, EventCategory, EventNotFoundError
from app.modules.events.filters import EventSearchCriteria
from app.modules.events.ports import PaginatedEvents
from app.modules.events.service import EventService
from fastapi.testclient import TestClient


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current


class InMemorySharedStore:
    def __init__(self) -> None:
        self.events: dict[UUID, Event] = {}
        self.bookings: dict[UUID, Booking] = {}

    def get_by_id(self, event_id: UUID) -> Event | None:
        return self.events.get(event_id)

    def get_by_code(self, code: str) -> Event | None:
        return None

    def list_upcoming(self, *, now: datetime, page: int, page_size: int) -> PaginatedEvents:
        return PaginatedEvents(items=[], total=0, page=page, page_size=page_size)

    def search(self, criteria: EventSearchCriteria) -> PaginatedEvents:
        return PaginatedEvents(items=[], total=0, page=criteria.page, page_size=criteria.page_size)

    def create(self, event: Event) -> Event:
        self.events[event.id] = event
        return event

    def update(self, event: Event) -> Event:
        self.events[event.id] = event
        return event

    def add_seats(self, *, event_id: UUID, seats: int, updated_at: datetime) -> Event | None:
        return None

    def delete(self, event_id: UUID) -> bool:
        return False

    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        return any(
            b.event_id == event_id and b.status == BookingStatus.CONFIRMED
            for b in self.bookings.values()
        )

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
        updated = replace(event, seats_available=event.seats_available - tickets)
        self.events[event_id] = updated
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
                code=updated.code,
                name=updated.name,
                venue=updated.venue,
                starts_at=updated.starts_at,
            ),
        )

    def list_by_user(self, *, user_id: UUID, page: int, page_size: int) -> PaginatedBookings:
        mine = sorted(
            (b for b in self.bookings.values() if b.user_id == user_id),
            key=lambda b: b.booked_at,
            reverse=True,
        )
        offset = (page - 1) * page_size
        items = [
            BookingWithEvent(
                booking=b,
                event=BookingEventSummary(
                    code=self.events[b.event_id].code,
                    name=self.events[b.event_id].name,
                    venue=self.events[b.event_id].venue,
                    starts_at=self.events[b.event_id].starts_at,
                ),
            )
            for b in mine[offset : offset + page_size]
        ]
        return PaginatedBookings(items=items, total=len(mine), page=page, page_size=page_size)

    def cancel_booking(
        self, *, booking_id: UUID, caller_id: UUID, now: datetime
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
        cancelled = replace(booking, status=BookingStatus.CANCELLED, cancelled_at=now)
        self.bookings[booking_id] = cancelled
        self.events[event.id] = replace(
            event, seats_available=event.seats_available + booking.tickets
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


def _make_client() -> tuple[TestClient, dict[str, str], dict[str, str], dict[str, str], Event]:
    settings = Settings(
        jwt_secret="bookings-api-test-secret-key-at-least-32-bytes",
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
    )
    clock = FakeClock(datetime(2026, 12, 10, 12, 0, tzinfo=UTC))
    tokens = JwtTokenProvider(
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.jwt_expire_minutes,
        clock=clock,
    )
    store = InMemorySharedStore()
    event = Event(
        id=uuid4(),
        code="JAZZ-99",
        name="Jazz Night",
        venue="Blue Note",
        category=EventCategory.CONCERT,
        starts_at=clock.now() + timedelta(days=4),
        ticket_price=Decimal("45.00"),
        total_seats=10,
        seats_available=10,
        created_at=clock.now(),
        updated_at=clock.now(),
    )
    store.create(event)
    booking_service = BookingService(events=store, bookings=store, clock=clock)
    event_service = EventService(events=store, booking_checker=store, clock=clock)

    app = create_app(settings)
    app.dependency_overrides[get_clock] = lambda: clock
    app.dependency_overrides[get_token_provider] = lambda: tokens
    app.dependency_overrides[get_booking_service] = lambda: booking_service
    app.dependency_overrides[get_event_service] = lambda: event_service

    user1 = tokens.create_access_token(user_id=uuid4(), email="u1@example.com", role=UserRole.USER)
    user2 = tokens.create_access_token(user_id=uuid4(), email="u2@example.com", role=UserRole.USER)
    admin = tokens.create_access_token(
        user_id=uuid4(), email="admin@example.com", role=UserRole.ADMIN
    )
    return (
        TestClient(app),
        {"Authorization": f"Bearer {user1}"},
        {"Authorization": f"Bearer {user2}"},
        {"Authorization": f"Bearer {admin}"},
        event,
    )


def test_booking_endpoints_require_authentication_and_validate_ticket_count() -> None:
    client, user1_headers, _, _, event = _make_client()

    assert client.post(f"/api/events/{event.id}/book", json={"tickets": 1}).status_code == 401
    assert client.get("/api/bookings/me").status_code == 401
    assert client.post(f"/api/bookings/{uuid4()}/cancel").status_code == 401

    for bad_payload in [{"tickets": 0}, {"tickets": 1.5}, {"tickets": True}]:
        resp = client.post(
            f"/api/events/{event.id}/book",
            headers=user1_headers,
            json=bad_payload,
        )
        assert resp.status_code == 422
        assert resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_book_list_cancel_and_event_delete_protection_flow() -> None:
    client, user1_headers, user2_headers, admin_headers, event = _make_client()

    book_resp = client.post(
        f"/api/events/{event.id}/book",
        headers=user1_headers,
        json={"tickets": 2},
    )
    assert book_resp.status_code == 201
    booking = book_resp.json()
    assert booking["tickets"] == 2
    assert booking["unit_price"] == "45.00"
    assert booking["total_price"] == "90.00"
    assert booking["status"] == "CONFIRMED"
    assert booking["event_code"] == "JAZZ-99"

    # Event seats decreased
    ev_detail = client.get(f"/api/events/{event.id}", headers=user1_headers).json()
    assert ev_detail["seats_available"] == 8

    # Deleting event with confirmed booking rejected (409)
    del_blocked = client.delete(f"/api/events/{event.id}", headers=admin_headers)
    assert del_blocked.status_code == 409

    # My bookings scoped by caller
    assert client.get("/api/bookings/me", headers=user1_headers).json()["total"] == 1
    assert client.get("/api/bookings/me", headers=user2_headers).json()["total"] == 0

    # Non-owner cancel rejected (403)
    forbidden = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user2_headers)
    assert forbidden.status_code == 403

    # Owner cancel succeeds and returns seats
    cancel_resp = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user1_headers)
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "CANCELLED"
    assert (
        client.get(f"/api/events/{event.id}", headers=user1_headers).json()["seats_available"] == 10
    )

    # Second cancel rejected (409 BOOKING_ALREADY_CANCELLED)
    twice = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user1_headers)
    assert twice.status_code == 409
    assert twice.json()["error"]["code"] == "BOOKING_ALREADY_CANCELLED"
