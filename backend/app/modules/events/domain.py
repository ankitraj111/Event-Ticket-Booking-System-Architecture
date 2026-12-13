from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from app.core.errors import AppError


class EventCategory(StrEnum):
    """Supported event categories (extensible)."""

    CONCERT = "CONCERT"
    CONFERENCE = "CONFERENCE"
    SPORTS = "SPORTS"
    THEATRE = "THEATRE"
    WORKSHOP = "WORKSHOP"
    OTHER = "OTHER"


class EventStatusHint(StrEnum):
    """Computed UI availability hint for an event."""

    AVAILABLE = "AVAILABLE"
    SOLD_OUT = "SOLD_OUT"
    STARTED = "STARTED"


class EventSortField(StrEnum):
    """Supported sort keys for event search."""

    DATE = "date"
    PRICE = "price"
    POPULAR = "popular"


@dataclass(frozen=True, slots=True)
class Event:
    """Domain entity representing a bookable event."""

    id: UUID
    code: str
    name: str
    venue: str
    category: EventCategory
    starts_at: datetime
    ticket_price: Decimal
    total_seats: int
    seats_available: int
    created_at: datetime
    updated_at: datetime
    city: str = "Mumbai"
    country: str = "India"
    latitude: float = 19.0760
    longitude: float = 72.8777
    description: str = ""
    event_type: str = ""
    tags: str = ""
    banner_url: str = ""
    organizer_name: str = "StagePass Live"
    interested_count: int = 120
    currency: str = "INR"


def compute_status_hint(event: Event, *, now: datetime) -> EventStatusHint:
    """Compute availability hint without touching I/O."""
    if event.starts_at <= now:
        return EventStatusHint.STARTED
    if event.seats_available <= 0:
        return EventStatusHint.SOLD_OUT
    return EventStatusHint.AVAILABLE


def validate_capacity_update(
    *,
    current_total_seats: int,
    current_seats_available: int,
    new_total_seats: int,
) -> int:
    """Validate updated capacity against seats already sold and return new seats_available."""
    sold_seats = current_total_seats - current_seats_available
    if new_total_seats < sold_seats:
        raise CapacityBelowSoldError(sold_seats=sold_seats, requested_total=new_total_seats)
    return new_total_seats - sold_seats


class EventNotFoundError(AppError):
    """Raised when an event ID does not exist."""

    def __init__(self, event_id: UUID) -> None:
        super().__init__(
            status_code=404,
            code="NOT_FOUND",
            message="Event not found",
            details={"event_id": str(event_id)},
        )


class EventCodeExistsError(AppError):
    """Raised when creating or updating an event with a duplicate code (BR1)."""

    def __init__(self, code: str) -> None:
        super().__init__(
            status_code=409,
            code="EVENT_CODE_EXISTS",
            message=f"Event code '{code}' already exists",
            details={"code": code},
        )


class CapacityBelowSoldError(AppError):
    """Raised when reducing total_seats below already sold tickets."""

    def __init__(self, *, sold_seats: int, requested_total: int) -> None:
        super().__init__(
            status_code=409,
            code="INVALID_CAPACITY",
            message=(
                f"Cannot reduce total seats to {requested_total}; {sold_seats} tickets already sold"
            ),
            details={"sold_seats": sold_seats, "requested_total": requested_total},
        )


class EventHasConfirmedBookingsError(AppError):
    """Raised when deleting an event that still has confirmed bookings."""

    def __init__(self, event_id: UUID) -> None:
        super().__init__(
            status_code=409,
            code="EVENT_HAS_BOOKINGS",
            message="Cannot delete an event with confirmed bookings",
            details={"event_id": str(event_id)},
        )


class InvalidSearchFilterError(AppError):
    """Raised when search filter bounds are invalid (e.g. min_price > max_price)."""

    def __init__(self, message: str) -> None:
        super().__init__(
            status_code=422,
            code="VALIDATION_ERROR",
            message=message,
        )


class InvalidSeatAdditionError(AppError):
    """Raised when add-seats receives a non-positive seat count."""

    def __init__(self) -> None:
        super().__init__(
            status_code=422,
            code="VALIDATION_ERROR",
            message="Seats to add must be at least 1",
        )
