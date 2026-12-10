from collections.abc import Generator
from functools import lru_cache
from typing import Annotated, Any

from fastapi import Depends
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings


@lru_cache
def create_db_engine(database_url: str) -> Engine:
    """Create and cache a SQLAlchemy engine for the configured database URL."""
    connect_args: dict[str, Any] = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    engine = create_engine(database_url, pool_pre_ping=True, connect_args=connect_args)

    if database_url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def get_session_factory(database_url: str | None = None) -> sessionmaker[Session]:
    """Return a configured SQLAlchemy sessionmaker."""
    url = database_url or get_settings().database_url
    engine = create_db_engine(url)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db(
    settings: Annotated[Settings, Depends(get_settings)],
) -> Generator[Session, None, None]:
    """FastAPI dependency providing a scoped database session."""
    session_factory = get_session_factory(settings.database_url)
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
