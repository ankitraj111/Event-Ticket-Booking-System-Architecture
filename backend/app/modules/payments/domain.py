from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from app.core.errors import AppError


class PaymentStatus(StrEnum):
    """Lifecycle states of a payment transaction."""

    CREATED = "CREATED"
    PAID = "PAID"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class PaymentProvider(StrEnum):
    """Supported payment gateway providers."""

    RAZORPAY = "RAZORPAY"


@dataclass(frozen=True, slots=True)
class Payment:
    """Domain entity representing a Razorpay payment linked to a booking."""

    id: UUID
    booking_id: UUID
    user_id: UUID
    provider: PaymentProvider
    provider_order_id: str
    provider_payment_id: str | None
    provider_signature: str | None
    amount: Decimal
    currency: str
    status: PaymentStatus
    idempotency_key: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class RazorpayOrderResult:
    """Checkout initialization payload returned to the client."""

    booking_id: UUID
    payment_id: UUID
    order_id: str
    amount_minor: int
    currency: str
    key_id: str
    mode: str
    hold_expires_at: datetime
    event_name: str


class InvalidPaymentSignatureError(AppError):
    """Raised when Razorpay payment or webhook signature fails HMAC verification."""

    def __init__(self, message: str = "Invalid Razorpay payment signature") -> None:
        super().__init__(
            status_code=400,
            code="PAYMENT_SIGNATURE_INVALID",
            message=message,
        )


class PaymentHoldExpiredError(AppError):
    """Raised when attempting to complete payment after the 10-minute seat hold expired."""

    def __init__(self) -> None:
        super().__init__(
            status_code=409,
            code="PAYMENT_HOLD_EXPIRED",
            message="Seat hold expired before payment completion",
        )


class InvalidBookingStateError(AppError):
    """Raised when a booking cannot transition to the requested payment state."""

    def __init__(self, message: str = "Booking is not awaiting payment") -> None:
        super().__init__(
            status_code=409,
            code="INVALID_BOOKING_STATE",
            message=message,
        )


class PaymentNotFoundError(AppError):
    """Raised when a payment or order record does not exist."""

    def __init__(self, identifier: str) -> None:
        super().__init__(
            status_code=404,
            code="NOT_FOUND",
            message="Payment order not found",
            details={"order_id": identifier},
        )


class PaymentGatewayError(AppError):
    """Raised when the upstream Razorpay API returns an error."""

    def __init__(self, message: str = "Payment gateway request failed") -> None:
        super().__init__(
            status_code=502,
            code="PAYMENT_GATEWAY_ERROR",
            message=message,
        )
