from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from sqlalchemy.orm import Session

from app.core.clock import Clock, SystemClock
from app.core.config import Settings, get_settings
from app.core.security import Argon2PasswordHasher, PasswordHasher
from app.db.session import get_session_factory
from app.modules.auth.domain import User, UserRole
from app.modules.auth.repository import SqlAlchemyUserRepository
from app.modules.events.domain import Event, EventCategory
from app.modules.events.repository import SqlAlchemyEventRepository


def seed_admin(
    session: Session,
    *,
    settings: Settings | None = None,
    hasher: PasswordHasher | None = None,
    clock: Clock | None = None,
) -> User:
    """Create the initial ADMIN account if it does not already exist."""
    cfg = settings or get_settings()
    pw_hasher = hasher or Argon2PasswordHasher()
    clk = clock or SystemClock()
    repo = SqlAlchemyUserRepository(session)

    normalized_email = cfg.admin_email.strip().lower()
    existing = repo.get_by_email(normalized_email)
    if existing is not None:
        return existing

    admin = User(
        id=uuid4(),
        name=cfg.admin_name.strip(),
        email=normalized_email,
        password_hash=pw_hasher.hash(cfg.admin_password),
        role=UserRole.ADMIN,
        created_at=clk.now(),
    )
    return repo.create(admin)


def seed_demo_user(
    session: Session,
    *,
    hasher: PasswordHasher | None = None,
    clock: Clock | None = None,
) -> User:
    """Create a standard demo USER account idempotently for preview/testing."""
    pw_hasher = hasher or Argon2PasswordHasher()
    clk = clock or SystemClock()
    repo = SqlAlchemyUserRepository(session)

    demo_email = "demo@example.com"
    existing = repo.get_by_email(demo_email)
    if existing is not None:
        return existing

    demo = User(
        id=uuid4(),
        name="Demo User",
        email=demo_email,
        password_hash=pw_hasher.hash("Password123!"),
        role=UserRole.USER,
        created_at=clk.now(),
    )
    return repo.create(demo)


def seed_sample_events(session: Session, *, clock: Clock | None = None) -> list[Event]:
    """Create sample upcoming events idempotently."""
    clk = clock or SystemClock()
    now = clk.now()
    repo = SqlAlchemyEventRepository(session)

    samples = [
        (
            "JAZZ-2027",
            "Midnight Jazz Collective",
            "Blue Note Hall",
            EventCategory.CONCERT,
            7,
            "45.00",
            120,
        ),
        (
            "PYCON-2027",
            "Python & FastAPI Summit",
            "Metro Convention Center",
            EventCategory.CONFERENCE,
            14,
            "149.00",
            300,
        ),
        (
            "DERBY-2027",
            "City Championship Finals",
            "National Arena",
            EventCategory.SPORTS,
            21,
            "75.50",
            500,
        ),
        (
            "HAMLET-2027",
            "Hamlet Modern Staging",
            "Royal Playhouse",
            EventCategory.THEATRE,
            28,
            "60.00",
            180,
        ),
    ]
    created: list[Event] = []
    for code, name, venue, category, days, price, seats in samples:
        existing = repo.get_by_code(code)
        if existing is not None:
            created.append(existing)
            continue
        event = Event(
            id=uuid4(),
            code=code,
            name=name,
            venue=venue,
            category=category,
            starts_at=now + timedelta(days=days),
            ticket_price=Decimal(price),
            total_seats=seats,
            seats_available=seats,
            created_at=now,
            updated_at=now,
        )
        created.append(repo.create(event))
    return created


def main() -> None:
    session_factory = get_session_factory()
    with session_factory() as session:
        admin = seed_admin(session)
        demo_user = seed_demo_user(session)
        events = seed_sample_events(session)
        print(
            f"Seeded admin: {admin.email} ({admin.role}), "
            f"demo user: {demo_user.email} ({demo_user.role}), "
            f"{len(events)} sample events"
        )


if __name__ == "__main__":
    main()
