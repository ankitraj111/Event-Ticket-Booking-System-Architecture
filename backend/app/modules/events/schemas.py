from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, PlainSerializer, field_validator

from app.modules.events.domain import (
    Event,
    EventCategory,
    EventStatusHint,
    compute_status_hint,
)

MoneyDecimal = Annotated[
    Decimal,
    Field(ge=Decimal("0.00"), max_digits=10, decimal_places=2),
    PlainSerializer(lambda v: f"{v:.2f}", return_type=str, when_used="json"),
]


class _EventPayloadBase(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=150)
    venue: str = Field(min_length=1, max_length=150)
    category: EventCategory
    starts_at: datetime
    ticket_price: MoneyDecimal
    total_seats: int = Field(ge=0)

    @field_validator("code", "name", "venue")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank")
        return stripped

    @field_validator("starts_at")
    @classmethod
    def validate_utc_datetime(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("starts_at must include a timezone offset")
        return value.astimezone(UTC)


class EventCreateRequest(_EventPayloadBase):
    """Payload for creating a new event."""


class EventUpdateRequest(_EventPayloadBase):
    """Payload for updating an existing event."""


class AddSeatsRequest(BaseModel):
    """Payload for adding seats to an event."""

    seats: int = Field(ge=1)


class EventResponse(BaseModel):
    """Serialized event representation including computed status hint."""

    id: UUID
    code: str
    name: str
    venue: str
    category: EventCategory
    starts_at: datetime
    ticket_price: MoneyDecimal
    total_seats: int
    seats_available: int
    status_hint: EventStatusHint
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_domain(cls, event: Event, *, now: datetime) -> "EventResponse":
        return cls(
            id=event.id,
            code=event.code,
            name=event.name,
            venue=event.venue,
            category=event.category,
            starts_at=event.starts_at,
            ticket_price=event.ticket_price,
            total_seats=event.total_seats,
            seats_available=event.seats_available,
            status_hint=compute_status_hint(event, now=now),
            created_at=event.created_at,
            updated_at=event.updated_at,
        )


class PaginatedEventsResponse(BaseModel):
    """Paginated list of events."""

    items: list[EventResponse]
    total: int
    page: int
    page_size: int
