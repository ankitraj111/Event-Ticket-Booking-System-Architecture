import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from app.core.clock import SystemClock
from app.core.security import Argon2PasswordHasher
from app.db.models import BookingModel, EventModel
from app.modules.auth.domain import User, UserRole
from app.modules.auth.repository import SqlAlchemyUserRepository
from app.modules.bookings.domain import (
    BookingAlreadyCancelledError,
    BookingStatus,
    InsufficientSeatsError,
)
from app.modules.bookings.repository import SqlAlchemyBookingRepository
from app.modules.bookings.service import BookingService
from app.modules.events.domain import Event, EventCategory
from app.modules.events.repository import SqlAlchemyEventRepository
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session, sessionmaker


@pytest.mark.concurrency
def test_20_concurrent_buyers_for_5_seats_never_oversells(
    pg_engine: Engine,
    db_session: Session,
) -> None:
    session_factory = sessionmaker(
        bind=pg_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    now = datetime.now(UTC)
    hasher = Argon2PasswordHasher()
    pw_hash = hasher.hash("Password123!")

    user_repo = SqlAlchemyUserRepository(db_session)
    buyers = [
        user_repo.create(
            User(
                id=uuid4(),
                name=f"Buyer {i}",
                email=f"buyer{i}@example.com",
                password_hash=pw_hash,
                role=UserRole.USER,
                created_at=now,
            )
        )
        for i in range(20)
    ]

    event_repo = SqlAlchemyEventRepository(db_session)
    event = event_repo.create(
        Event(
            id=uuid4(),
            code="HOT-5",
            name="Limited Seats Show",
            venue="Intimate Club",
            category=EventCategory.CONCERT,
            starts_at=now + timedelta(days=5),
            ticket_price=Decimal("40.00"),
            total_seats=5,
            seats_available=5,
            created_at=now,
            updated_at=now,
        )
    )

    barrier = threading.Barrier(20)

    def attempt_book(user_id):
        with session_factory() as session:
            service = BookingService(
                events=SqlAlchemyEventRepository(session),
                bookings=SqlAlchemyBookingRepository(session),
                clock=SystemClock(),
            )
            barrier.wait(timeout=10)
            try:
                service.book_tickets(user_id=user_id, event_id=event.id, tickets=1)
                return "BOOKED"
            except InsufficientSeatsError:
                return "INSUFFICIENT_SEATS"

    with ThreadPoolExecutor(max_workers=20) as pool:
        outcomes = list(pool.map(attempt_book, [u.id for u in buyers]))

    assert outcomes.count("BOOKED") == 5
    assert outcomes.count("INSUFFICIENT_SEATS") == 15

    with session_factory() as check_session:
        ev_row = check_session.get(EventModel, event.id)
        assert ev_row is not None
        assert ev_row.seats_available == 0
        confirmed_count = check_session.scalar(
            select(func.count(BookingModel.id)).where(
                BookingModel.event_id == event.id,
                BookingModel.status == BookingStatus.CONFIRMED,
            )
        )
        assert confirmed_count == 5


@pytest.mark.concurrency
def test_concurrent_cancellations_refund_seats_only_once(
    pg_engine: Engine,
    db_session: Session,
) -> None:
    session_factory = sessionmaker(
        bind=pg_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    now = datetime.now(UTC)
    hasher = Argon2PasswordHasher()
    buyer = SqlAlchemyUserRepository(db_session).create(
        User(
            id=uuid4(),
            name="Buyer",
            email="cancel-race@example.com",
            password_hash=hasher.hash("Password123!"),
            role=UserRole.USER,
            created_at=now,
        )
    )
    event = SqlAlchemyEventRepository(db_session).create(
        Event(
            id=uuid4(),
            code="RACE-CANCEL",
            name="Cancel Race Show",
            venue="Arena",
            category=EventCategory.CONCERT,
            starts_at=now + timedelta(days=5),
            ticket_price=Decimal("30.00"),
            total_seats=10,
            seats_available=10,
            created_at=now,
            updated_at=now,
        )
    )
    booking = BookingService(
        events=SqlAlchemyEventRepository(db_session),
        bookings=SqlAlchemyBookingRepository(db_session),
        clock=SystemClock(),
    ).book_tickets(user_id=buyer.id, event_id=event.id, tickets=4)

    barrier = threading.Barrier(5)

    def attempt_cancel(_idx: int) -> str:
        with session_factory() as session:
            service = BookingService(
                events=SqlAlchemyEventRepository(session),
                bookings=SqlAlchemyBookingRepository(session),
                clock=SystemClock(),
            )
            barrier.wait(timeout=10)
            try:
                service.cancel_booking(booking_id=booking.booking.id, caller_id=buyer.id)
                return "CANCELLED"
            except BookingAlreadyCancelledError:
                return "ALREADY_CANCELLED"

    with ThreadPoolExecutor(max_workers=5) as pool:
        outcomes = list(pool.map(attempt_cancel, range(5)))

    assert outcomes.count("CANCELLED") == 1
    assert outcomes.count("ALREADY_CANCELLED") == 4

    with session_factory() as check_session:
        ev_row = check_session.get(EventModel, event.id)
        assert ev_row is not None
        assert ev_row.seats_available == 10
