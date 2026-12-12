import json
import logging
from datetime import timedelta
from uuid import UUID, uuid4

from app.core.clock import Clock
from app.modules.auth.domain import ForbiddenError
from app.modules.bookings.domain import (
    Booking,
    BookingNotFoundError,
    BookingRules,
    BookingStatus,
    BookingWithEvent,
)
from app.modules.bookings.ports import EventLookup
from app.modules.events.domain import EventNotFoundError
from app.modules.payments.domain import (
    InvalidBookingStateError,
    InvalidPaymentSignatureError,
    Payment,
    PaymentNotFoundError,
    PaymentProvider,
    PaymentStatus,
    RazorpayOrderResult,
)
from app.modules.payments.gateway import PaymentGateway, SimulatedRazorpayGateway
from app.modules.payments.ports import PaymentRepository

logger = logging.getLogger("app.payments")


class PaymentService:
    """Application service orchestrating Razorpay orders, holds, verification, and webhooks."""

    def __init__(
        self,
        *,
        events: EventLookup,
        payments: PaymentRepository,
        gateway: PaymentGateway,
        clock: Clock,
        hold_minutes: int = 10,
    ) -> None:
        self._events = events
        self._payments = payments
        self._gateway = gateway
        self._clock = clock
        self._hold_minutes = hold_minutes

    def create_razorpay_order(
        self,
        *,
        user_id: UUID,
        event_id: UUID,
        tickets: int,
        idempotency_key: str | None,
    ) -> RazorpayOrderResult:
        """Reserve seats with a timed hold and initialize a Razorpay order."""
        now = self._clock.now()
        if idempotency_key:
            existing = self._payments.get_by_idempotency_key(
                user_id=user_id,
                idempotency_key=idempotency_key,
            )
            if existing is not None:
                held = self._payments.get_booking_with_event(existing.booking_id)
                if held is not None:
                    return RazorpayOrderResult(
                        booking_id=held.booking.id,
                        payment_id=existing.id,
                        order_id=existing.provider_order_id,
                        amount_minor=int(existing.amount * 100),
                        currency=existing.currency,
                        key_id=self._gateway.key_id,
                        mode=self._gateway.mode,
                        hold_expires_at=held.booking.hold_expires_at or now,
                        event_name=held.event.name,
                    )

        event = self._events.get_by_id(event_id)
        if event is None:
            raise EventNotFoundError(event_id)

        BookingRules.validate_booking_request(event=event, tickets=tickets, now=now)
        unit_price = event.ticket_price
        total_price = BookingRules.calculate_total_price(unit_price=unit_price, tickets=tickets)
        amount_minor = int(total_price * 100)

        booking_id = uuid4()
        payment_id = uuid4()
        order_id = self._gateway.create_order(
            amount_minor=amount_minor,
            receipt=f"bkg_{booking_id.hex[:24]}",
        )
        hold_expires_at = now + timedelta(minutes=self._hold_minutes)

        booking = Booking(
            id=booking_id,
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price=unit_price,
            total_price=total_price,
            status=BookingStatus.PENDING_PAYMENT,
            booked_at=now,
            cancelled_at=None,
            hold_expires_at=hold_expires_at,
        )
        payment = Payment(
            id=payment_id,
            booking_id=booking_id,
            user_id=user_id,
            provider=PaymentProvider.RAZORPAY,
            provider_order_id=order_id,
            provider_payment_id=None,
            provider_signature=None,
            amount=total_price,
            currency=self._gateway.currency,
            status=PaymentStatus.CREATED,
            idempotency_key=idempotency_key,
            created_at=now,
            updated_at=now,
        )
        held = self._payments.create_held_booking_and_payment(
            booking=booking,
            payment=payment,
            now=now,
        )
        logger.info(
            "Razorpay order created: order_id=%s booking_id=%s user_id=%s amount=%s %s",
            order_id,
            booking_id,
            user_id,
            total_price,
            self._gateway.currency,
        )
        return RazorpayOrderResult(
            booking_id=held.booking.id,
            payment_id=payment.id,
            order_id=order_id,
            amount_minor=amount_minor,
            currency=payment.currency,
            key_id=self._gateway.key_id,
            mode=self._gateway.mode,
            hold_expires_at=hold_expires_at,
            event_name=held.event.name,
        )

    def verify_razorpay_payment(
        self,
        *,
        caller_id: UUID,
        booking_id: UUID,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
    ) -> BookingWithEvent:
        """Verify Razorpay Checkout signature and confirm the held booking."""
        held = self._payments.get_booking_with_event(booking_id)
        if held is None:
            raise BookingNotFoundError(booking_id)
        if held.booking.user_id != caller_id:
            raise ForbiddenError("You do not own this booking")

        payment = self._payments.get_by_order_id(razorpay_order_id)
        if payment is None or payment.booking_id != booking_id:
            raise PaymentNotFoundError(razorpay_order_id)

        if held.booking.status == BookingStatus.CONFIRMED and payment.status == PaymentStatus.PAID:
            return held

        if held.booking.status != BookingStatus.PENDING_PAYMENT:
            raise InvalidBookingStateError("Booking is no longer awaiting payment")

        valid = self._gateway.verify_checkout_signature(
            order_id=razorpay_order_id,
            payment_id=razorpay_payment_id,
            signature=razorpay_signature,
        )
        if not valid:
            raise InvalidPaymentSignatureError()

        confirmed = self._payments.confirm_payment_and_booking(
            booking_id=booking_id,
            provider_order_id=razorpay_order_id,
            provider_payment_id=razorpay_payment_id,
            provider_signature=razorpay_signature,
            now=self._clock.now(),
        )
        logger.info(
            "Razorpay payment verified: booking_id=%s order_id=%s payment_id=%s",
            booking_id,
            razorpay_order_id,
            razorpay_payment_id,
        )
        return confirmed

    def cancel_pending_order(
        self,
        *,
        caller_id: UUID,
        booking_id: UUID,
    ) -> BookingWithEvent:
        """Release held seats when user cancels or payment fails."""
        held = self._payments.get_booking_with_event(booking_id)
        if held is None:
            raise BookingNotFoundError(booking_id)
        if held.booking.user_id != caller_id:
            raise ForbiddenError("You do not own this booking")
        if held.booking.status != BookingStatus.PENDING_PAYMENT:
            raise InvalidBookingStateError("Only pending payment bookings can be released")

        return self._payments.fail_or_cancel_held_booking(
            booking_id=booking_id,
            new_booking_status=BookingStatus.CANCELLED,
            now=self._clock.now(),
        )

    def authorize_simulated_payment(
        self,
        *,
        caller_id: UUID,
        booking_id: UUID,
        order_id: str,
    ) -> tuple[str, str, str]:
        """Generate signed test payment credentials when running in simulated sandbox mode."""
        if not isinstance(self._gateway, SimulatedRazorpayGateway):
            raise InvalidBookingStateError("Simulation endpoint disabled in live Razorpay mode")

        held = self._payments.get_booking_with_event(booking_id)
        if held is None:
            raise BookingNotFoundError(booking_id)
        if held.booking.user_id != caller_id:
            raise ForbiddenError("You do not own this booking")

        payment_id = f"pay_sim_{uuid4().hex[:14]}"
        signature = self._gateway.sign_checkout(order_id=order_id, payment_id=payment_id)
        return order_id, payment_id, signature

    def handle_razorpay_webhook(self, *, raw_body: bytes, signature: str) -> None:
        """Process signed Razorpay webhook events idempotently."""
        if not self._gateway.verify_webhook_signature(raw_body=raw_body, signature=signature):
            raise InvalidPaymentSignatureError("Invalid Razorpay webhook signature")

        payload = json.loads(raw_body.decode("utf-8"))
        event_type = payload.get("event")
        entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        order_id = entity.get("order_id")
        payment_id = entity.get("id")
        if not isinstance(order_id, str) or not order_id:
            return

        payment = self._payments.get_by_order_id(order_id)
        if payment is None:
            return

        now = self._clock.now()
        if event_type == "payment.captured" and isinstance(payment_id, str):
            self._payments.confirm_payment_and_booking(
                booking_id=payment.booking_id,
                provider_order_id=order_id,
                provider_payment_id=payment_id,
                provider_signature=signature,
                now=now,
            )
        elif event_type == "payment.failed":
            self._payments.fail_or_cancel_held_booking(
                booking_id=payment.booking_id,
                new_booking_status=BookingStatus.EXPIRED,
                now=now,
            )
