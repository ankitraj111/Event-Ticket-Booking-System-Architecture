from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt


class CreateRazorpayOrderRequest(BaseModel):
    """Payload to hold seats and create a Razorpay order."""

    event_id: UUID
    tickets: StrictInt = Field(ge=1)


class CreateRazorpayOrderResponse(BaseModel):
    """Order metadata returned to launch Razorpay Checkout."""

    booking_id: UUID
    payment_id: UUID
    order_id: str
    amount_minor: int
    currency: str
    key_id: str
    mode: str
    hold_expires_at: datetime
    event_name: str


class VerifyRazorpayPaymentRequest(BaseModel):
    """Razorpay Checkout callback verification payload."""

    booking_id: UUID
    razorpay_order_id: str = Field(min_length=1, max_length=100)
    razorpay_payment_id: str = Field(min_length=1, max_length=100)
    razorpay_signature: str = Field(min_length=1, max_length=255)


class CancelRazorpayOrderRequest(BaseModel):
    """Request to release held seats for an abandoned/failed checkout."""

    booking_id: UUID


class DemoAuthorizeRequest(BaseModel):
    """Local sandbox helper payload to obtain a valid test signature."""

    booking_id: UUID
    order_id: str = Field(min_length=1, max_length=100)


class DemoAuthorizeResponse(BaseModel):
    """Signed Razorpay test credentials returned in simulated mode."""

    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
