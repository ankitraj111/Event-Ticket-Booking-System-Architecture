from fastapi import Depends
from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.db.session import get_db
from app.modules.auth.dependencies import get_clock
from app.modules.bookings.repository import SqlAlchemyEventBookingChecker
from app.modules.events.ports import EventBookingChecker
from app.modules.events.repository import SqlAlchemyEventRepository
from app.modules.events.service import EventService


def get_event_booking_checker(
    db: Session = Depends(get_db),  # noqa: B008
) -> EventBookingChecker:
    """Provide the booking checker port for safe event deletion."""
    return SqlAlchemyEventBookingChecker(db)


def get_event_service(
    db: Session = Depends(get_db),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
    booking_checker: EventBookingChecker = Depends(get_event_booking_checker),  # noqa: B008
) -> EventService:
    """Construct EventService wired to SQLAlchemy and the injectable Clock."""
    return EventService(
        events=SqlAlchemyEventRepository(db),
        booking_checker=booking_checker,
        clock=clock,
    )
