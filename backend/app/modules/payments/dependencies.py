from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.modules.auth.dependencies import get_clock
from app.modules.events.repository import SqlAlchemyEventRepository
from app.modules.payments.gateway import (
    PaymentGateway,
    RazorpayGateway,
    SimulatedRazorpayGateway,
)
from app.modules.payments.repository import SqlAlchemyPaymentRepository
from app.modules.payments.service import PaymentService


def get_payment_gateway(
    settings: Annotated[Settings, Depends(get_settings)],
) -> PaymentGateway:
    """Return live RazorpayGateway when keys are configured, else local HMAC sandbox."""
    if settings.razorpay_key_id and settings.razorpay_key_secret:
        return RazorpayGateway(
            key_id=settings.razorpay_key_id,
            key_secret=settings.razorpay_key_secret,
            webhook_secret=settings.razorpay_webhook_secret,
            currency=settings.razorpay_currency,
        )
    return SimulatedRazorpayGateway(
        webhook_secret=settings.razorpay_webhook_secret or "local_sandbox_webhook_secret",
        currency=settings.razorpay_currency,
    )


def get_payment_service(
    db: Annotated[Session, Depends(get_db)],
    gateway: Annotated[PaymentGateway, Depends(get_payment_gateway)],
    clock: Annotated[Clock, Depends(get_clock)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PaymentService:
    """Construct PaymentService wired to SQLAlchemy repositories and Razorpay gateway."""
    return PaymentService(
        events=SqlAlchemyEventRepository(db),
        payments=SqlAlchemyPaymentRepository(db),
        gateway=gateway,
        clock=clock,
        hold_minutes=settings.payment_hold_minutes,
    )
