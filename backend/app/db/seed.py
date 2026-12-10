from uuid import uuid4

from sqlalchemy.orm import Session

from app.core.clock import Clock, SystemClock
from app.core.config import Settings, get_settings
from app.core.security import Argon2PasswordHasher, PasswordHasher
from app.db.session import get_session_factory
from app.modules.auth.domain import User, UserRole
from app.modules.auth.repository import SqlAlchemyUserRepository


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


def main() -> None:
    session_factory = get_session_factory()
    with session_factory() as session:
        admin = seed_admin(session)
        print(f"Seeded admin user: {admin.email} ({admin.role})")


if __name__ == "__main__":
    main()
