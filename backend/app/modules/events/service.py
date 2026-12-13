from dataclasses import replace
from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from app.core.clock import Clock
from app.modules.events.domain import (
    Event,
    EventCategory,
    EventCodeExistsError,
    EventHasConfirmedBookingsError,
    EventNotFoundError,
    InvalidSeatAdditionError,
    validate_capacity_update,
)
from app.modules.events.filters import EventSearchCriteria
from app.modules.events.ports import EventBookingChecker, EventRepository, PaginatedEvents


class EventService:
    """Application service handling event catalogue CRUD, search, and capacity."""

    def __init__(
        self,
        *,
        events: EventRepository,
        booking_checker: EventBookingChecker,
        clock: Clock,
    ) -> None:
        self._events = events
        self._booking_checker = booking_checker
        self._clock = clock

    def create_event(
        self,
        *,
        code: str,
        name: str,
        venue: str,
        category: EventCategory,
        starts_at: datetime,
        ticket_price: Decimal,
        total_seats: int,
        city: str = "Mumbai",
        country: str = "India",
        latitude: float = 19.0760,
        longitude: float = 72.8777,
        description: str = "",
        event_type: str = "",
        tags: str = "",
        banner_url: str = "",
        organizer_name: str = "StagePass Live",
        interested_count: int = 120,
        currency: str = "INR",
    ) -> Event:
        """Create a new event with BR1 code uniqueness and initial capacity."""
        normalized_code = code.strip()
        if self._events.get_by_code(normalized_code) is not None:
            raise EventCodeExistsError(normalized_code)

        now = self._clock.now()
        event = Event(
            id=uuid4(),
            code=normalized_code,
            name=name.strip(),
            venue=venue.strip(),
            category=category,
            starts_at=starts_at,
            ticket_price=ticket_price.quantize(Decimal("0.01")),
            total_seats=total_seats,
            seats_available=total_seats,
            created_at=now,
            updated_at=now,
            city=city.strip() or "Mumbai",
            country=country.strip() or "India",
            latitude=latitude,
            longitude=longitude,
            description=description.strip(),
            event_type=event_type.strip(),
            tags=tags.strip(),
            banner_url=banner_url.strip(),
            organizer_name=organizer_name.strip() or "StagePass Live",
            interested_count=interested_count,
            currency=currency.strip().upper() or "INR",
        )
        return self._events.create(event)

    def get_event(self, event_id: UUID) -> Event:
        """Fetch an event by ID or raise EventNotFoundError."""
        event = self._events.get_by_id(event_id)
        if event is None:
            raise EventNotFoundError(event_id)
        return event

    def list_upcoming(self, *, page: int = 1, page_size: int = 12) -> PaginatedEvents:
        """List upcoming events ordered by start date."""
        return self._events.list_upcoming(
            now=self._clock.now(),
            page=page,
            page_size=page_size,
        )

    def search_events(self, criteria: EventSearchCriteria) -> PaginatedEvents:
        """Search events with validated composable filter criteria."""
        return self._events.search(criteria)

    def update_event(
        self,
        *,
        event_id: UUID,
        code: str,
        name: str,
        venue: str,
        category: EventCategory,
        starts_at: datetime,
        ticket_price: Decimal,
        total_seats: int,
        city: str | None = None,
        country: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        description: str | None = None,
        event_type: str | None = None,
        tags: str | None = None,
        banner_url: str | None = None,
        organizer_name: str | None = None,
        currency: str | None = None,
    ) -> Event:
        """Update an event while enforcing BR1 code uniqueness and sold-seat capacity."""
        existing = self.get_event(event_id)
        normalized_code = code.strip()
        conflict = self._events.get_by_code(normalized_code)
        if conflict is not None and conflict.id != event_id:
            raise EventCodeExistsError(normalized_code)

        new_available = validate_capacity_update(
            current_total_seats=existing.total_seats,
            current_seats_available=existing.seats_available,
            new_total_seats=total_seats,
        )

        updated = replace(
            existing,
            code=normalized_code,
            name=name.strip(),
            venue=venue.strip(),
            category=category,
            starts_at=starts_at,
            ticket_price=ticket_price.quantize(Decimal("0.01")),
            total_seats=total_seats,
            seats_available=new_available,
            city=city.strip() if city is not None else existing.city,
            country=country.strip() if country is not None else existing.country,
            latitude=latitude if latitude is not None else existing.latitude,
            longitude=longitude if longitude is not None else existing.longitude,
            description=description.strip() if description is not None else existing.description,
            event_type=event_type.strip() if event_type is not None else existing.event_type,
            tags=tags.strip() if tags is not None else existing.tags,
            banner_url=banner_url.strip() if banner_url is not None else existing.banner_url,
            organizer_name=(
                organizer_name.strip() if organizer_name is not None else existing.organizer_name
            ),
            currency=currency.strip().upper() if currency is not None else existing.currency,
            updated_at=self._clock.now(),
        )
        return self._events.update(updated)

    def add_seats(self, *, event_id: UUID, seats: int) -> Event:
        """Atomically increase total_seats and seats_available for an event."""
        if seats < 1:
            raise InvalidSeatAdditionError()

        updated = self._events.add_seats(
            event_id=event_id,
            seats=seats,
            updated_at=self._clock.now(),
        )
        if updated is None:
            raise EventNotFoundError(event_id)
        return updated

    def delete_event(self, event_id: UUID) -> None:
        """Delete an event unless it has confirmed bookings."""
        self.get_event(event_id)
        if self._booking_checker.has_confirmed_bookings(event_id):
            raise EventHasConfirmedBookingsError(event_id)
        if not self._events.delete(event_id):
            raise EventNotFoundError(event_id)
