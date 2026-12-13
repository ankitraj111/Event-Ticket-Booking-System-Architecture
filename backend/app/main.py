from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import Settings, get_settings
from app.core.errors import AppError, register_exception_handlers
from app.core.logging import RequestLoggingMiddleware, configure_logging
from app.core.metrics import MetricsRegistry
from app.db.base import Base
from app.db.seed import seed_admin, seed_demo_user, seed_sample_events
from app.db.session import create_db_engine, get_session_factory
from app.modules.auth.router import router as auth_router
from app.modules.bookings.router import router as bookings_router
from app.modules.events.public_router import router as public_events_router
from app.modules.events.router import router as events_router
from app.modules.payments.router import router as payments_router


def check_database_ready(
    settings: Annotated[Settings, Depends(get_settings)],
) -> bool:
    """Execute a lightweight SELECT 1 probe against the configured database."""
    engine = create_db_engine(settings.database_url)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError:
        return False


def _bootstrap_sqlite_dev_db(settings: Settings) -> None:
    """Create schema and seed dev data when running locally with SQLite."""
    if not settings.database_url.startswith("sqlite"):
        return
    engine = create_db_engine(settings.database_url)
    Base.metadata.create_all(engine)
    session_factory = get_session_factory(settings.database_url)
    with session_factory() as session:
        seed_admin(session, settings=settings)
        seed_demo_user(session)
        seed_sample_events(session)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings.log_level)
    _bootstrap_sqlite_dev_db(resolved_settings)
    metrics_registry = MetricsRegistry()

    application = FastAPI(
        title=resolved_settings.app_name,
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    if settings is not None:
        application.dependency_overrides[get_settings] = lambda: resolved_settings

    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.add_middleware(RequestLoggingMiddleware, metrics=metrics_registry)
    register_exception_handlers(application)
    application.include_router(auth_router)
    application.include_router(events_router)
    application.include_router(public_events_router)
    application.include_router(bookings_router)
    application.include_router(payments_router)

    @application.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        """Liveness probe endpoint."""
        return {"status": "ok"}

    @application.get("/ready", tags=["system"])
    def ready(db_ok: bool = Depends(check_database_ready)) -> dict[str, str]:
        """Readiness probe verifying database connectivity."""
        if not db_ok:
            raise AppError(
                status_code=503,
                code="SERVICE_UNAVAILABLE",
                message="Database is not ready",
            )
        return {"status": "ready"}

    @application.get("/metrics", tags=["system"], response_class=PlainTextResponse)
    def metrics() -> PlainTextResponse:
        """Prometheus-compatible text metrics endpoint."""
        return PlainTextResponse(
            content=metrics_registry.render_prometheus(),
            media_type="text/plain; version=0.0.4; charset=utf-8",
        )

    return application


app = create_app()
