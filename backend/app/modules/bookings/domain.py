from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from app.core.errors import AppError
from app.modules.auth.domain import ForbiddenError
from app.modules.events.domain import Event


class BookingStatus(StrEnum):
    """Lifecycle states of a ticket booking."""

    PENDING_PAYMENT = "PENDING_PAYMENT"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


@dataclass(frozen=True, slots=True)
class Booking:
    """Domain entity representing a ticket booking with price snapshot (BR4)."""

    id: UUID
    user_id: UUID
    event_id: UUID
    tickets: int
    unit_price: Decimal
    total_price: Decimal
    status: BookingStatus
    booked_at: datetime
    cancelled_at: datetime | None
    hold_expires_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class BookingEventSummary:
    """Lightweight event context attached to a booking view."""

    code: str
    name: str
    venue: str
    starts_at: datetime


@dataclass(frozen=True, slots=True)
class BookingWithEvent:
    """Booking joined with its event summary for user-facing responses."""

    booking: Booking
    event: BookingEventSummary


class InvalidTicketCountError(AppError):
    """Raised when requested ticket quantity is not a positive integer."""

    def __init__(self) -> None:
        super().__init__(
            status_code=422,
            code="VALIDATION_ERROR",
            message="Tickets must be a whole number >= 1",
        )


class InsufficientSeatsError(AppError):
    """Raised when requested tickets exceed seats available (BR2)."""

    def __init__(self, available: int) -> None:
        super().__init__(
            status_code=409,
            code="INSUFFICIENT_SEATS",
            message=f"Only {available} seats available",
            details={"seats_available": available},
        )


class EventAlreadyStartedError(AppError):
    """Raised when booking or cancelling after an event has started (BR3, BR5)."""

    def __init__(self) -> None:
        super().__init__(
            status_code=409,
            code="EVENT_ALREADY_STARTED",
            message="Event has already started",
        )


class BookingAlreadyCancelledError(AppError):
    """Raised when attempting to cancel an already-cancelled booking (BR5)."""

    def __init__(self) -> None:
        super().__init__(
            status_code=409,
            code="BOOKING_ALREADY_CANCELLED",
            message="Booking is already cancelled",
        )


class BookingNotFoundError(AppError):
    """Raised when a booking ID does not exist."""

    def __init__(self, booking_id: UUID) -> None:
        super().__init__(
            status_code=404,
            code="NOT_FOUND",
            message="Booking not found",
            details={"booking_id": str(booking_id)},
        )


class BookingRules:
    """Pure domain rules for booking and cancellation validation (no I/O)."""

    @staticmethod
    def validate_booking_request(*, event: Event, tickets: int, now: datetime) -> None:
        """Validate BR2 (ticket quantity & availability) and BR3 (upcoming event)."""
        if tickets < 1:
            raise InvalidTicketCountError()
        if event.starts_at <= now:
            raise EventAlreadyStartedError()
        if tickets > event.seats_available:
            raise InsufficientSeatsError(event.seats_available)

    @staticmethod
    def calculate_total_price(*, unit_price: Decimal, tickets: int) -> Decimal:
        """Compute exact total price from price snapshot and quantity (BR4)."""
        return (unit_price * tickets).quantize(Decimal("0.01"))

    @staticmethod
    def validate_cancellation(
        *,
        booking: Booking,
        caller_id: UUID,
        event_starts_at: datetime,
        now: datetime,
    ) -> None:
        """Validate BR5: owner only, not already cancelled, and before event start."""
        if booking.user_id != caller_id:
            raise ForbiddenError("You can only cancel your own bookings")
        if booking.status == BookingStatus.CANCELLED:
            raise BookingAlreadyCancelledError()
        if event_starts_at <= now:
            raise EventAlreadyStartedError()
