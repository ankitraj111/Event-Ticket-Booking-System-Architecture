from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt

from app.modules.bookings.domain import BookingStatus, BookingWithEvent
from app.modules.events.schemas import MoneyDecimal


class BookTicketsRequest(BaseModel):
    """Payload for booking a whole number >= 1 of tickets."""

    tickets: StrictInt = Field(ge=1)


class BookingResponse(BaseModel):
    """Serialized booking record including price snapshot and event summary."""

    id: UUID
    user_id: UUID
    event_id: UUID
    event_code: str
    event_name: str
    event_venue: str
    event_starts_at: datetime
    tickets: int
    unit_price: MoneyDecimal
    total_price: MoneyDecimal
    status: BookingStatus
    booked_at: datetime
    cancelled_at: datetime | None
    hold_expires_at: datetime | None = None

    @classmethod
    def from_domain(cls, item: BookingWithEvent) -> "BookingResponse":
        return cls(
            id=item.booking.id,
            user_id=item.booking.user_id,
            event_id=item.booking.event_id,
            event_code=item.event.code,
            event_name=item.event.name,
            event_venue=item.event.venue,
            event_starts_at=item.event.starts_at,
            tickets=item.booking.tickets,
            unit_price=item.booking.unit_price,
            total_price=item.booking.total_price,
            status=item.booking.status,
            booked_at=item.booking.booked_at,
            cancelled_at=item.booking.cancelled_at,
            hold_expires_at=item.booking.hold_expires_at,
        )


class PaginatedBookingsResponse(BaseModel):
    """Paginated list of user bookings."""

    items: list[BookingResponse]
    total: int
    page: int
    page_size: int
