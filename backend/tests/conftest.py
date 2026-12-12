import os
from collections.abc import Generator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.main import create_app
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _resolve_test_db_url() -> str:
    return os.getenv("TEST_DATABASE_URL") or get_settings().test_database_url


@pytest.fixture(scope="session")
def pg_engine() -> Generator[Engine, None, None]:
    """Session-scoped PostgreSQL engine with Alembic migrations applied."""
    db_url = _resolve_test_db_url()
    engine = create_engine(db_url, pool_pre_ping=True)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:
        engine.dispose()
        if os.getenv("CI") == "true":
            pytest.fail(f"PostgreSQL must be reachable in CI ({db_url}): {exc}")
        pytest.skip(f"PostgreSQL not reachable at {db_url}; skipping DB integration tests")

    alembic_cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def db_session(pg_engine: Engine) -> Generator[Session, None, None]:
    """Provide a clean PostgreSQL session per test, truncating tables afterward."""
    session_factory = sessionmaker(
        bind=pg_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    with session_factory() as session:
        session.execute(
            text("TRUNCATE TABLE payments, bookings, events, users RESTART IDENTITY CASCADE")
        )
        session.commit()
        yield session


@pytest.fixture()
def pg_client(pg_engine: Engine, db_session: Session) -> Generator[TestClient, None, None]:
    """FastAPI TestClient wired to the live PostgreSQL test database."""
    settings = Settings(
        database_url=str(pg_engine.url),
        test_database_url=str(pg_engine.url),
        jwt_secret="integration-test-secret-key-at-least-32-bytes",
    )
    app = create_app(settings)
    session_factory = sessionmaker(
        bind=pg_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )

    def _override_get_db() -> Generator[Session, None, None]:
        with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: settings

    with TestClient(app) as client:
        yield client
