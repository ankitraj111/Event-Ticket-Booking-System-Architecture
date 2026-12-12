from datetime import datetime
from typing import Protocol
from uuid import UUID

from app.modules.bookings.domain import Booking, BookingStatus, BookingWithEvent
from app.modules.payments.domain import Payment


class PaymentRepository(Protocol):
    """Transactional persistence port for payments and held bookings."""

    def get_by_idempotency_key(self, *, user_id: UUID, idempotency_key: str) -> Payment | None:
        """Look up an existing payment created with this idempotency key."""
        ...

    def get_by_order_id(self, provider_order_id: str) -> Payment | None:
        """Look up a payment by Razorpay order ID."""
        ...

    def get_booking_with_event(self, booking_id: UUID) -> BookingWithEvent | None:
        """Fetch a booking and its event summary."""
        ...

    def create_held_booking_and_payment(
        self,
        *,
        booking: Booking,
        payment: Payment,
        now: datetime,
    ) -> BookingWithEvent:
        """Atomically hold seats, create a PENDING_PAYMENT booking, and store the payment."""
        ...

    def confirm_payment_and_booking(
        self,
        *,
        booking_id: UUID,
        provider_order_id: str,
        provider_payment_id: str,
        provider_signature: str,
        now: datetime,
    ) -> BookingWithEvent:
        """Mark payment PAID and booking CONFIRMED inside a row-locked transaction."""
        ...

    def fail_or_cancel_held_booking(
        self,
        *,
        booking_id: UUID,
        new_booking_status: BookingStatus,
        now: datetime,
    ) -> BookingWithEvent:
        """Cancel or fail a PENDING_PAYMENT booking and return its held seats."""
        ...
