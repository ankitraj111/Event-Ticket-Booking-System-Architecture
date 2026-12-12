from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.db.models import BookingModel, EventModel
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
from app.modules.events.domain import EventNotFoundError


def _to_domain(row: BookingModel, event_row: EventModel) -> BookingWithEvent:
    booking = Booking(
        id=row.id,
        user_id=row.user_id,
        event_id=row.event_id,
        tickets=row.tickets,
        unit_price=row.unit_price,
        total_price=row.total_price,
        status=row.status,
        booked_at=row.booked_at,
        cancelled_at=row.cancelled_at,
        hold_expires_at=row.hold_expires_at,
    )
    summary = BookingEventSummary(
        code=event_row.code,
        name=event_row.name,
        venue=event_row.venue,
        starts_at=event_row.starts_at,
    )
    return BookingWithEvent(booking=booking, event=summary)


class SqlAlchemyEventBookingChecker:
    """Checks PostgreSQL bookings table before allowing event deletion."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        stmt = (
            select(BookingModel.id)
            .where(
                BookingModel.event_id == event_id,
                BookingModel.status.in_([BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT]),
            )
            .limit(1)
        )
        return self._session.scalar(stmt) is not None


class SqlAlchemyBookingRepository:
    """PostgreSQL/SQLAlchemy implementation of BookingRepository with atomic locking."""

    def __init__(self, session: Session) -> None:
        self._session = session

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
        stmt = (
            update(EventModel)
            .where(
                EventModel.id == event_id,
                EventModel.seats_available >= tickets,
                EventModel.starts_at > booked_at,
            )
            .values(
                seats_available=EventModel.seats_available - tickets,
                updated_at=booked_at,
            )
            .returning(EventModel)
        )
        event_row = self._session.scalar(stmt)
        if event_row is None:
            self._session.rollback()
            existing = self._session.get(EventModel, event_id)
            if existing is None:
                raise EventNotFoundError(event_id)
            if existing.starts_at <= booked_at:
                raise EventAlreadyStartedError()
            raise InsufficientSeatsError(existing.seats_available)

        booking_row = BookingModel(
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
        self._session.add(booking_row)
        self._session.commit()
        self._session.refresh(booking_row)
        return _to_domain(booking_row, event_row)

    def list_by_user(
        self,
        *,
        user_id: UUID,
        page: int,
        page_size: int,
    ) -> PaginatedBookings:
        total = (
            self._session.scalar(
                select(func.count(BookingModel.id)).where(BookingModel.user_id == user_id)
            )
            or 0
        )
        offset = (page - 1) * page_size
        stmt = (
            select(BookingModel)
            .options(joinedload(BookingModel.event))
            .where(BookingModel.user_id == user_id)
            .order_by(BookingModel.booked_at.desc(), BookingModel.id.desc())
            .offset(offset)
            .limit(page_size)
        )
        rows = self._session.scalars(stmt).all()
        return PaginatedBookings(
            items=[_to_domain(row, row.event) for row in rows],
            total=total,
            page=page,
            page_size=page_size,
        )

    def cancel_booking(
        self,
        *,
        booking_id: UUID,
        caller_id: UUID,
        now: datetime,
    ) -> BookingWithEvent:
        booking_stmt = select(BookingModel).where(BookingModel.id == booking_id).with_for_update()
        booking_row = self._session.scalar(booking_stmt)
        if booking_row is None:
            self._session.rollback()
            raise BookingNotFoundError(booking_id)

        event_stmt = (
            select(EventModel).where(EventModel.id == booking_row.event_id).with_for_update()
        )
        event_row = self._session.scalar(event_stmt)
        if event_row is None:
            self._session.rollback()
            raise EventNotFoundError(booking_row.event_id)

        booking_domain = Booking(
            id=booking_row.id,
            user_id=booking_row.user_id,
            event_id=booking_row.event_id,
            tickets=booking_row.tickets,
            unit_price=booking_row.unit_price,
            total_price=booking_row.total_price,
            status=booking_row.status,
            booked_at=booking_row.booked_at,
            cancelled_at=booking_row.cancelled_at,
        )
        try:
            BookingRules.validate_cancellation(
                booking=booking_domain,
                caller_id=caller_id,
                event_starts_at=event_row.starts_at,
                now=now,
            )
        except Exception:
            self._session.rollback()
            raise

        booking_row.status = BookingStatus.CANCELLED
        booking_row.cancelled_at = now
        event_row.seats_available = event_row.seats_available + booking_row.tickets
        event_row.updated_at = now
        self._session.commit()
        self._session.refresh(booking_row)
        self._session.refresh(event_row)
        return _to_domain(booking_row, event_row)
