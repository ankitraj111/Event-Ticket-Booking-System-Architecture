from typing import Annotated

from fastapi import APIRouter, Depends, Header, Request, status

from app.modules.auth.dependencies import get_current_user
from app.modules.auth.domain import AuthenticatedUser
from app.modules.bookings.schemas import BookingResponse
from app.modules.payments.dependencies import get_payment_service
from app.modules.payments.schemas import (
    CancelRazorpayOrderRequest,
    CreateRazorpayOrderRequest,
    CreateRazorpayOrderResponse,
    DemoAuthorizeRequest,
    DemoAuthorizeResponse,
    VerifyRazorpayPaymentRequest,
)
from app.modules.payments.service import PaymentService

router = APIRouter(prefix="/api/payments/razorpay", tags=["payments"])


@router.post(
    "/create-order",
    response_model=CreateRazorpayOrderResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_razorpay_order(
    payload: CreateRazorpayOrderRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PaymentService, Depends(get_payment_service)],
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key", max_length=128)] = None,
) -> CreateRazorpayOrderResponse:
    """Hold seats and create a Razorpay payment order."""
    order = service.create_razorpay_order(
        user_id=current_user.id,
        event_id=payload.event_id,
        tickets=payload.tickets,
        idempotency_key=idempotency_key,
    )
    return CreateRazorpayOrderResponse(
        booking_id=order.booking_id,
        payment_id=order.payment_id,
        order_id=order.order_id,
        amount_minor=order.amount_minor,
        currency=order.currency,
        key_id=order.key_id,
        mode=order.mode,
        hold_expires_at=order.hold_expires_at,
        event_name=order.event_name,
    )


@router.post("/verify", response_model=BookingResponse)
def verify_razorpay_payment(
    payload: VerifyRazorpayPaymentRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PaymentService, Depends(get_payment_service)],
) -> BookingResponse:
    """Verify Razorpay Checkout HMAC signature and confirm the held booking."""
    confirmed = service.verify_razorpay_payment(
        caller_id=current_user.id,
        booking_id=payload.booking_id,
        razorpay_order_id=payload.razorpay_order_id,
        razorpay_payment_id=payload.razorpay_payment_id,
        razorpay_signature=payload.razorpay_signature,
    )
    return BookingResponse.from_domain(confirmed)


@router.post("/cancel-order", response_model=BookingResponse)
def cancel_pending_razorpay_order(
    payload: CancelRazorpayOrderRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PaymentService, Depends(get_payment_service)],
) -> BookingResponse:
    """Release held seats when Razorpay checkout is dismissed or fails."""
    cancelled = service.cancel_pending_order(
        caller_id=current_user.id,
        booking_id=payload.booking_id,
    )
    return BookingResponse.from_domain(cancelled)


@router.post("/demo-authorize", response_model=DemoAuthorizeResponse)
def demo_authorize_simulated_payment(
    payload: DemoAuthorizeRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PaymentService, Depends(get_payment_service)],
) -> DemoAuthorizeResponse:
    """Sign a sandbox Razorpay payment when running without live Razorpay keys."""
    order_id, payment_id, signature = service.authorize_simulated_payment(
        caller_id=current_user.id,
        booking_id=payload.booking_id,
        order_id=payload.order_id,
    )
    return DemoAuthorizeResponse(
        razorpay_order_id=order_id,
        razorpay_payment_id=payment_id,
        razorpay_signature=signature,
    )


@router.post("/webhook")
async def razorpay_webhook(
    request: Request,
    service: Annotated[PaymentService, Depends(get_payment_service)],
    x_razorpay_signature: Annotated[str, Header(alias="X-Razorpay-Signature")] = "",
) -> dict[str, str]:
    """Handle signed Razorpay webhook events (payment.captured / payment.failed)."""
    raw_body = await request.body()
    service.handle_razorpay_webhook(raw_body=raw_body, signature=x_razorpay_signature)
    return {"status": "ok"}
