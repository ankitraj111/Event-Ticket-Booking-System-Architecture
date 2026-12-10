from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from app.core.config import Settings
from app.core.security import JwtTokenProvider
from app.main import create_app
from app.modules.auth.dependencies import get_clock, get_token_provider
from app.modules.auth.domain import UserRole
from app.modules.events.dependencies import get_event_service
from app.modules.events.domain import Event, EventCategory, EventCodeExistsError, EventSortField
from app.modules.events.filters import EventSearchCriteria, matches_criteria
from app.modules.events.ports import PaginatedEvents
from app.modules.events.service import EventService
from fastapi.testclient import TestClient


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current


class InMemoryEventRepo:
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

    def list_upcoming(self, *, now: datetime, page: int, page_size: int) -> PaginatedEvents:
        items = sorted(
            (e for e in self._events.values() if e.starts_at > now),
            key=lambda e: e.starts_at,
        )
        offset = (page - 1) * page_size
        return PaginatedEvents(
            items=items[offset : offset + page_size],
            total=len(items),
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
        conflict = self.get_by_code(event.code)
        if conflict is not None and conflict.id != event.id:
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


class NoOpBookingChecker:
    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        return False


def _make_client() -> tuple[TestClient, dict[str, str], dict[str, str], FakeClock]:
    settings = Settings(
        jwt_secret="events-api-test-secret-key-at-least-32-bytes",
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
    service = EventService(
        events=InMemoryEventRepo(),
        booking_checker=NoOpBookingChecker(),
        clock=clock,
    )
    app = create_app(settings)
    app.dependency_overrides[get_clock] = lambda: clock
    app.dependency_overrides[get_token_provider] = lambda: tokens
    app.dependency_overrides[get_event_service] = lambda: service

    user_token = tokens.create_access_token(
        user_id=uuid4(), email="user@example.com", role=UserRole.USER
    )
    admin_token = tokens.create_access_token(
        user_id=uuid4(), email="admin@example.com", role=UserRole.ADMIN
    )
    return (
        TestClient(app),
        {"Authorization": f"Bearer {user_token}"},
        {"Authorization": f"Bearer {admin_token}"},
        clock,
    )


def test_events_endpoints_require_authentication_and_admin_role_for_mutations() -> None:
    client, user_headers, _, clock = _make_client()
    payload = {
        "code": "EVT-1",
        "name": "Concert",
        "venue": "Hall",
        "category": "CONCERT",
        "starts_at": (clock.now() + timedelta(days=5)).isoformat(),
        "ticket_price": "50.00",
        "total_seats": 100,
    }

    assert client.get("/api/events").status_code == 401
    assert client.post("/api/events", json=payload, headers=user_headers).status_code == 403
    assert (
        client.put(f"/api/events/{uuid4()}", json=payload, headers=user_headers).status_code == 403
    )
    assert client.delete(f"/api/events/{uuid4()}", headers=user_headers).status_code == 403
    assert (
        client.post(
            f"/api/events/{uuid4()}/add-seats", json={"seats": 10}, headers=user_headers
        ).status_code
        == 403
    )


def test_admin_crud_add_seats_and_user_browse_search() -> None:
    client, user_headers, admin_headers, clock = _make_client()
    starts_at = (clock.now() + timedelta(days=5)).isoformat()

    create_resp = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "JAZZ-100",
            "name": "Midnight Jazz",
            "venue": "Blue Note",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "49.50",
            "total_seats": 100,
        },
    )
    assert create_resp.status_code == 201
    event_data = create_resp.json()
    event_id = event_data["id"]
    assert event_data["ticket_price"] == "49.50"
    assert event_data["seats_available"] == 100
    assert event_data["status_hint"] == "AVAILABLE"

    # Duplicate code (BR1) returns 409 EVENT_CODE_EXISTS
    dup_resp = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "code": "jazz-100",
            "name": "Dup Jazz",
            "venue": "Other",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "20.00",
            "total_seats": 50,
        },
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error"]["code"] == "EVENT_CODE_EXISTS"

    # Add seats
    add_seats_resp = client.post(
        f"/api/events/{event_id}/add-seats",
        headers=admin_headers,
        json={"seats": 50},
    )
    assert add_seats_resp.status_code == 200
    assert add_seats_resp.json()["total_seats"] == 150
    assert add_seats_resp.json()["seats_available"] == 150

    # List upcoming & search (verify /search is not captured as {id})
    list_resp = client.get("/api/events", headers=user_headers)
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1

    search_resp = client.get(
        "/api/events/search",
        headers=user_headers,
        params={"q": "jazz", "category": EventCategory.CONCERT.value, "min_price": "40.00"},
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] == 1

    # Invalid search filter range returns 422
    bad_search = client.get(
        "/api/events/search",
        headers=user_headers,
        params={"min_price": "100.00", "max_price": "10.00"},
    )
    assert bad_search.status_code == 422
    assert bad_search.json()["error"]["code"] == "VALIDATION_ERROR"

    # Detail & update & delete
    detail_resp = client.get(f"/api/events/{event_id}", headers=user_headers)
    assert detail_resp.status_code == 200

    update_resp = client.put(
        f"/api/events/{event_id}",
        headers=admin_headers,
        json={
            "code": "JAZZ-100",
            "name": "Midnight Jazz Deluxe",
            "venue": "Blue Note",
            "category": "CONCERT",
            "starts_at": starts_at,
            "ticket_price": "59.00",
            "total_seats": 160,
        },
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["name"] == "Midnight Jazz Deluxe"
    assert update_resp.json()["seats_available"] == 160

    delete_resp = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert delete_resp.status_code == 204
    assert client.get(f"/api/events/{event_id}", headers=user_headers).status_code == 404
