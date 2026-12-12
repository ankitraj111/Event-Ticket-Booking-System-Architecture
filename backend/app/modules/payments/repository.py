from datetime import datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.db.models import BookingModel, EventModel, PaymentModel
from app.modules.bookings.domain import (
    Booking,
    BookingEventSummary,
    BookingNotFoundError,
    BookingStatus,
    BookingWithEvent,
    EventAlreadyStartedError,
    InsufficientSeatsError,
)
from app.modules.events.domain import EventNotFoundError
from app.modules.payments.domain import (
    InvalidBookingStateError,
    Payment,
    PaymentHoldExpiredError,
    PaymentNotFoundError,
    PaymentStatus,
)


def _payment_to_domain(row: PaymentModel) -> Payment:
    return Payment(
        id=row.id,
        booking_id=row.booking_id,
        user_id=row.user_id,
        provider=row.provider,
        provider_order_id=row.provider_order_id,
        provider_payment_id=row.provider_payment_id,
        provider_signature=row.provider_signature,
        amount=row.amount,
        currency=row.currency,
        status=row.status,
        idempotency_key=row.idempotency_key,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _booking_to_domain(booking_row: BookingModel, event_row: EventModel) -> BookingWithEvent:
    booking = Booking(
        id=booking_row.id,
        user_id=booking_row.user_id,
        event_id=booking_row.event_id,
        tickets=booking_row.tickets,
        unit_price=booking_row.unit_price,
        total_price=booking_row.total_price,
        status=booking_row.status,
        booked_at=booking_row.booked_at,
        cancelled_at=booking_row.cancelled_at,
        hold_expires_at=booking_row.hold_expires_at,
    )
    summary = BookingEventSummary(
        code=event_row.code,
        name=event_row.name,
        venue=event_row.venue,
        starts_at=event_row.starts_at,
    )
    return BookingWithEvent(booking=booking, event=summary)


class SqlAlchemyPaymentRepository:
    """PostgreSQL/SQLAlchemy implementation of PaymentRepository with row locks & holds."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def _release_expired_holds(self, *, now: datetime) -> None:
        expired_stmt = (
            select(BookingModel)
            .where(
                BookingModel.status == BookingStatus.PENDING_PAYMENT,
                BookingModel.hold_expires_at.is_not(None),
                BookingModel.hold_expires_at <= now,
            )
            .with_for_update(skip_locked=True)
        )
        expired_rows = self._session.scalars(expired_stmt).all()
        if not expired_rows:
            return
        for booking_row in expired_rows:
            booking_row.status = BookingStatus.EXPIRED
            self._session.execute(
                update(EventModel)
                .where(EventModel.id == booking_row.event_id)
                .values(
                    seats_available=EventModel.seats_available + booking_row.tickets,
                    updated_at=now,
                )
            )
            self._session.execute(
                update(PaymentModel)
                .where(
                    PaymentModel.booking_id == booking_row.id,
                    PaymentModel.status == PaymentStatus.CREATED,
                )
                .values(status=PaymentStatus.FAILED, updated_at=now)
            )
        self._session.commit()

    def get_by_idempotency_key(self, *, user_id: UUID, idempotency_key: str) -> Payment | None:
        stmt = select(PaymentModel).where(
            PaymentModel.user_id == user_id,
            PaymentModel.idempotency_key == idempotency_key,
        )
        row = self._session.scalar(stmt)
        return _payment_to_domain(row) if row is not None else None

    def get_by_order_id(self, provider_order_id: str) -> Payment | None:
        stmt = select(PaymentModel).where(PaymentModel.provider_order_id == provider_order_id)
        row = self._session.scalar(stmt)
        return _payment_to_domain(row) if row is not None else None

    def get_booking_with_event(self, booking_id: UUID) -> BookingWithEvent | None:
        stmt = (
            select(BookingModel)
            .options(joinedload(BookingModel.event))
            .where(BookingModel.id == booking_id)
        )
        row = self._session.scalar(stmt)
        if row is None:
            return None
        return _booking_to_domain(row, row.event)

    def create_held_booking_and_payment(
        self,
        *,
        booking: Booking,
        payment: Payment,
        now: datetime,
    ) -> BookingWithEvent:
        self._release_expired_holds(now=now)

        stmt = (
            update(EventModel)
            .where(
                EventModel.id == booking.event_id,
                EventModel.seats_available >= booking.tickets,
                EventModel.starts_at > now,
            )
            .values(
                seats_available=EventModel.seats_available - booking.tickets,
                updated_at=now,
            )
            .returning(EventModel)
        )
        event_row = self._session.scalar(stmt)
        if event_row is None:
            self._session.rollback()
            existing = self._session.get(EventModel, booking.event_id)
            if existing is None:
                raise EventNotFoundError(booking.event_id)
            if existing.starts_at <= now:
                raise EventAlreadyStartedError()
            raise InsufficientSeatsError(existing.seats_available)

        booking_row = BookingModel(
            id=booking.id,
            user_id=booking.user_id,
            event_id=booking.event_id,
            tickets=booking.tickets,
            unit_price=booking.unit_price,
            total_price=booking.total_price,
            status=booking.status,
            booked_at=booking.booked_at,
            cancelled_at=booking.cancelled_at,
            hold_expires_at=booking.hold_expires_at,
        )
        payment_row = PaymentModel(
            id=payment.id,
            booking_id=payment.booking_id,
            user_id=payment.user_id,
            provider=payment.provider,
            provider_order_id=payment.provider_order_id,
            provider_payment_id=payment.provider_payment_id,
            provider_signature=payment.provider_signature,
            amount=payment.amount,
            currency=payment.currency,
            status=payment.status,
            idempotency_key=payment.idempotency_key,
            created_at=payment.created_at,
            updated_at=payment.updated_at,
        )
        self._session.add(booking_row)
        self._session.add(payment_row)
        self._session.commit()
        self._session.refresh(booking_row)
        return _booking_to_domain(booking_row, event_row)

    def confirm_payment_and_booking(
        self,
        *,
        booking_id: UUID,
        provider_order_id: str,
        provider_payment_id: str,
        provider_signature: str,
        now: datetime,
    ) -> BookingWithEvent:
        booking_row = self._session.scalar(
            select(BookingModel).where(BookingModel.id == booking_id).with_for_update()
        )
        if booking_row is None:
            self._session.rollback()
            raise BookingNotFoundError(booking_id)

        payment_row = self._session.scalar(
            select(PaymentModel)
            .where(PaymentModel.provider_order_id == provider_order_id)
            .with_for_update()
        )
        if payment_row is None:
            self._session.rollback()
            raise PaymentNotFoundError(provider_order_id)

        event_row = self._session.scalar(
            select(EventModel).where(EventModel.id == booking_row.event_id)
        )
        assert event_row is not None

        if (
            booking_row.status == BookingStatus.CONFIRMED
            and payment_row.status == PaymentStatus.PAID
        ):
            self._session.commit()
            return _booking_to_domain(booking_row, event_row)

        if booking_row.status != BookingStatus.PENDING_PAYMENT:
            self._session.rollback()
            raise InvalidBookingStateError("Booking is not awaiting payment")

        if booking_row.hold_expires_at is not None and booking_row.hold_expires_at <= now:
            booking_row.status = BookingStatus.EXPIRED
            payment_row.status = PaymentStatus.FAILED
            payment_row.updated_at = now
            self._session.execute(
                update(EventModel)
                .where(EventModel.id == booking_row.event_id)
                .values(
                    seats_available=EventModel.seats_available + booking_row.tickets,
                    updated_at=now,
                )
            )
            self._session.commit()
            raise PaymentHoldExpiredError()

        booking_row.status = BookingStatus.CONFIRMED
        payment_row.status = PaymentStatus.PAID
        payment_row.provider_payment_id = provider_payment_id
        payment_row.provider_signature = provider_signature
        payment_row.updated_at = now
        self._session.commit()
        self._session.refresh(booking_row)
        return _booking_to_domain(booking_row, event_row)

    def fail_or_cancel_held_booking(
        self,
        *,
        booking_id: UUID,
        new_booking_status: BookingStatus,
        now: datetime,
    ) -> BookingWithEvent:
        booking_row = self._session.scalar(
            select(BookingModel).where(BookingModel.id == booking_id).with_for_update()
        )
        if booking_row is None:
            self._session.rollback()
            raise BookingNotFoundError(booking_id)

        event_row = self._session.scalar(
            select(EventModel).where(EventModel.id == booking_row.event_id).with_for_update()
        )
        assert event_row is not None

        payment_row = self._session.scalar(
            select(PaymentModel).where(PaymentModel.booking_id == booking_id).with_for_update()
        )
        if booking_row.status != BookingStatus.PENDING_PAYMENT:
            self._session.rollback()
            raise InvalidBookingStateError("Booking is no longer awaiting payment")

        booking_row.status = new_booking_status
        if new_booking_status == BookingStatus.CANCELLED:
            booking_row.cancelled_at = now
        event_row.seats_available = event_row.seats_available + booking_row.tickets
        event_row.updated_at = now
        if payment_row is not None:
            payment_row.status = PaymentStatus.FAILED
            payment_row.updated_at = now

        self._session.commit()
        self._session.refresh(booking_row)
        self._session.refresh(event_row)
        return _booking_to_domain(booking_row, event_row)
