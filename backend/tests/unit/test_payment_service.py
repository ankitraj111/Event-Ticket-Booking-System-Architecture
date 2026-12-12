import hashlib
import hmac
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from app.modules.auth.domain import ForbiddenError
from app.modules.bookings.domain import (
    Booking,
    BookingEventSummary,
    BookingStatus,
    BookingWithEvent,
    EventAlreadyStartedError,
    InsufficientSeatsError,
)
from app.modules.events.domain import Event, EventCategory, EventNotFoundError
from app.modules.payments.domain import (
    InvalidPaymentSignatureError,
    Payment,
    PaymentHoldExpiredError,
    PaymentStatus,
)
from app.modules.payments.gateway import SimulatedRazorpayGateway
from app.modules.payments.service import PaymentService


class FakeClock:
    def __init__(self, current: datetime) -> None:
        self._current = current

    def now(self) -> datetime:
        return self._current

    def advance(self, delta: timedelta) -> None:
        self._current = self._current + delta


class InMemoryPaymentEnv:
    def __init__(self) -> None:
        self.events: dict[UUID, Event] = {}
        self.bookings: dict[UUID, Booking] = {}
        self.payments: dict[UUID, Payment] = {}

    def get_by_id(self, event_id: UUID) -> Event | None:
        return self.events.get(event_id)

    def get_by_idempotency_key(self, *, user_id: UUID, idempotency_key: str) -> Payment | None:
        for p in self.payments.values():
            if p.user_id == user_id and p.idempotency_key == idempotency_key:
                return p
        return None

    def get_booking_with_event(self, booking_id: UUID) -> BookingWithEvent | None:
        b = self.bookings.get(booking_id)
        if b is None:
            return None
        ev = self.events[b.event_id]
        return BookingWithEvent(
            booking=b,
            event=BookingEventSummary(
                code=ev.code,
                name=ev.name,
                venue=ev.venue,
                starts_at=ev.starts_at,
            ),
        )

    def get_by_order_id(self, provider_order_id: str) -> Payment | None:
        for p in self.payments.values():
            if p.provider_order_id == provider_order_id:
                return p
        return None

    def create_held_booking_and_payment(
        self,
        *,
        booking: Booking,
        payment: Payment,
        now: datetime,
    ) -> BookingWithEvent:
        ev = self.events.get(booking.event_id)
        if ev is None:
            raise EventNotFoundError(booking.event_id)
        if ev.starts_at <= now:
            raise EventAlreadyStartedError()
        if ev.seats_available < booking.tickets:
            raise InsufficientSeatsError(ev.seats_available)

        updated_ev = replace(ev, seats_available=ev.seats_available - booking.tickets)
        self.events[ev.id] = updated_ev
        self.bookings[booking.id] = booking
        self.payments[payment.id] = payment
        return BookingWithEvent(
            booking=booking,
            event=BookingEventSummary(
                code=ev.code,
                name=ev.name,
                venue=ev.venue,
                starts_at=ev.starts_at,
            ),
        )

    def confirm_payment_and_booking(
        self,
        *,
        booking_id: UUID,
        provider_order_id: str,
        provider_payment_id: str,
        provider_signature: str,
        now: datetime,
    ) -> BookingWithEvent:
        booking = self.bookings[booking_id]
        payment = self.get_by_order_id(provider_order_id)
        assert payment is not None
        if booking.status == BookingStatus.CONFIRMED and payment.status == PaymentStatus.PAID:
            return self.get_booking_with_event(booking_id)  # type: ignore[return-value]
        if booking.hold_expires_at is not None and booking.hold_expires_at <= now:
            raise PaymentHoldExpiredError()
        confirmed = replace(booking, status=BookingStatus.CONFIRMED)
        paid = replace(
            payment,
            status=PaymentStatus.PAID,
            provider_payment_id=provider_payment_id,
            provider_signature=provider_signature,
            updated_at=now,
        )
        self.bookings[booking_id] = confirmed
        self.payments[payment.id] = paid
        return self.get_booking_with_event(booking_id)  # type: ignore[return-value]

    def fail_or_cancel_held_booking(
        self,
        *,
        booking_id: UUID,
        new_booking_status: BookingStatus,
        now: datetime,
    ) -> BookingWithEvent:
        booking = self.bookings[booking_id]
        payment = next(p for p in self.payments.values() if p.booking_id == booking_id)
        if booking.status == BookingStatus.PENDING_PAYMENT:
            ev = self.events[booking.event_id]
            self.events[ev.id] = replace(ev, seats_available=ev.seats_available + booking.tickets)
            self.bookings[booking_id] = replace(
                booking,
                status=new_booking_status,
                cancelled_at=now if new_booking_status == BookingStatus.CANCELLED else None,
            )
            self.payments[payment.id] = replace(
                payment, status=PaymentStatus.FAILED, updated_at=now
            )
        return self.get_booking_with_event(booking_id)  # type: ignore[return-value]


def _setup() -> tuple[
    PaymentService, InMemoryPaymentEnv, SimulatedRazorpayGateway, FakeClock, Event
]:
    now = datetime(2026, 12, 12, 12, 0, tzinfo=UTC)
    clock = FakeClock(now)
    env = InMemoryPaymentEnv()
    gateway = SimulatedRazorpayGateway(
        key_id="rzp_test_sim",
        key_secret="sim_secret_key_for_hmac_verification",
        webhook_secret="sim_webhook_secret",
        currency="INR",
    )
    event = Event(
        id=uuid4(),
        code="CONCERT-99",
        name="Arijit Live",
        venue="DY Patil Stadium",
        category=EventCategory.CONCERT,
        starts_at=now + timedelta(days=5),
        ticket_price=Decimal("499.50"),
        total_seats=10,
        seats_available=10,
        created_at=now,
        updated_at=now,
    )
    env.events[event.id] = event
    service = PaymentService(
        events=env,
        payments=env,
        gateway=gateway,
        clock=clock,
        hold_minutes=10,
    )
    return service, env, gateway, clock, event


def test_create_order_holds_seats_and_respects_idempotency_key() -> None:
    service, env, _, _, event = _setup()
    user_id = uuid4()

    order1 = service.create_razorpay_order(
        user_id=user_id,
        event_id=event.id,
        tickets=2,
        idempotency_key="idem-key-1",
    )
    order2 = service.create_razorpay_order(
        user_id=user_id,
        event_id=event.id,
        tickets=2,
        idempotency_key="idem-key-1",
    )

    assert order1.order_id == order2.order_id
    assert order1.booking_id == order2.booking_id
    assert order1.amount_minor == 99900
    assert order1.currency == "INR"
    assert env.events[event.id].seats_available == 8
    assert env.bookings[order1.booking_id].status == BookingStatus.PENDING_PAYMENT


def test_verify_payment_validates_signature_owner_and_hold_expiry() -> None:
    service, env, gateway, clock, event = _setup()
    owner_id = uuid4()
    other_id = uuid4()

    order = service.create_razorpay_order(
        user_id=owner_id,
        event_id=event.id,
        tickets=2,
        idempotency_key=None,
    )
    payment_id = "pay_test_123456"
    valid_sig = gateway.sign_checkout(order_id=order.order_id, payment_id=payment_id)

    with pytest.raises(ForbiddenError):
        service.verify_razorpay_payment(
            caller_id=other_id,
            booking_id=order.booking_id,
            razorpay_order_id=order.order_id,
            razorpay_payment_id=payment_id,
            razorpay_signature=valid_sig,
        )

    with pytest.raises(InvalidPaymentSignatureError):
        service.verify_razorpay_payment(
            caller_id=owner_id,
            booking_id=order.booking_id,
            razorpay_order_id=order.order_id,
            razorpay_payment_id=payment_id,
            razorpay_signature="tampered_sig",
        )
    assert env.bookings[order.booking_id].status == BookingStatus.PENDING_PAYMENT

    confirmed = service.verify_razorpay_payment(
        caller_id=owner_id,
        booking_id=order.booking_id,
        razorpay_order_id=order.order_id,
        razorpay_payment_id=payment_id,
        razorpay_signature=valid_sig,
    )
    assert confirmed.booking.status == BookingStatus.CONFIRMED

    # Idempotent verify on already-confirmed booking
    confirmed_again = service.verify_razorpay_payment(
        caller_id=owner_id,
        booking_id=order.booking_id,
        razorpay_order_id=order.order_id,
        razorpay_payment_id=payment_id,
        razorpay_signature=valid_sig,
    )
    assert confirmed_again.booking.status == BookingStatus.CONFIRMED

    # Expired hold rejected
    order2 = service.create_razorpay_order(
        user_id=owner_id,
        event_id=event.id,
        tickets=1,
        idempotency_key=None,
    )
    clock.advance(timedelta(minutes=11))
    sig2 = gateway.sign_checkout(order_id=order2.order_id, payment_id="pay_late")
    with pytest.raises(PaymentHoldExpiredError):
        service.verify_razorpay_payment(
            caller_id=owner_id,
            booking_id=order2.booking_id,
            razorpay_order_id=order2.order_id,
            razorpay_payment_id="pay_late",
            razorpay_signature=sig2,
        )


def test_cancel_order_and_webhook_release_or_confirm_seats() -> None:
    service, env, _, _, event = _setup()
    user_id = uuid4()

    order1 = service.create_razorpay_order(
        user_id=user_id, event_id=event.id, tickets=3, idempotency_key=None
    )
    assert env.events[event.id].seats_available == 7

    cancelled = service.cancel_pending_order(caller_id=user_id, booking_id=order1.booking_id)
    assert cancelled.booking.status == BookingStatus.CANCELLED
    assert env.events[event.id].seats_available == 10

    # Signed webhook confirmation
    order2 = service.create_razorpay_order(
        user_id=user_id, event_id=event.id, tickets=2, idempotency_key=None
    )
    raw_body = (
        f'{{"event":"payment.captured","payload":{{"payment":{{"entity":'
        f'{{"id":"pay_wh_1","order_id":"{order2.order_id}"}}}}}}}}'
    ).encode()
    webhook_sig = hmac.new(b"sim_webhook_secret", raw_body, hashlib.sha256).hexdigest()

    service.handle_razorpay_webhook(raw_body=raw_body, signature=webhook_sig)
    assert env.bookings[order2.booking_id].status == BookingStatus.CONFIRMED
