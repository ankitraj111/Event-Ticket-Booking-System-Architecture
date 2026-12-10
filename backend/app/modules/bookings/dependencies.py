from fastapi import Depends
from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.db.session import get_db
from app.modules.auth.dependencies import get_clock
from app.modules.bookings.repository import SqlAlchemyBookingRepository
from app.modules.bookings.service import BookingService
from app.modules.events.repository import SqlAlchemyEventRepository


def get_booking_service(
    db: Session = Depends(get_db),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> BookingService:
    """Construct BookingService wired to SQLAlchemy repositories and Clock."""
    return BookingService(
        events=SqlAlchemyEventRepository(db),
        bookings=SqlAlchemyBookingRepository(db),
        clock=clock,
    )
