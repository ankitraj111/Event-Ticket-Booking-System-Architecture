from collections.abc import Callable
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import ColumnElement, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import EventModel
from app.modules.events.domain import (
    Event,
    EventCodeExistsError,
    EventHasConfirmedBookingsError,
    EventNotFoundError,
    EventSortField,
)
from app.modules.events.filters import EventSearchCriteria
from app.modules.events.ports import PaginatedEvents


def _to_domain(row: EventModel) -> Event:
    return Event(
        id=row.id,
        code=row.code,
        name=row.name,
        venue=row.venue,
        category=row.category,
        starts_at=row.starts_at,
        ticket_price=row.ticket_price,
        total_seats=row.total_seats,
        seats_available=row.seats_available,
        created_at=row.created_at,
        updated_at=row.updated_at,
        city=row.city,
        country=row.country,
        latitude=row.latitude,
        longitude=row.longitude,
        description=row.description,
        event_type=row.event_type,
        tags=row.tags,
        banner_url=row.banner_url,
        organizer_name=row.organizer_name,
        interested_count=row.interested_count,
        currency=row.currency,
    )


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


_SqlClauseBuilder = Callable[[EventSearchCriteria], ColumnElement[bool] | None]


def _q_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.q and criteria.q.strip():
        pattern = f"%{_escape_like(criteria.q.strip())}%"
        return or_(
            EventModel.name.ilike(pattern, escape="\\"),
            EventModel.venue.ilike(pattern, escape="\\"),
            EventModel.city.ilike(pattern, escape="\\"),
            EventModel.organizer_name.ilike(pattern, escape="\\"),
            EventModel.tags.ilike(pattern, escape="\\"),
        )
    return None


def _venue_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.venue and criteria.venue.strip():
        pattern = f"%{_escape_like(criteria.venue.strip())}%"
        return EventModel.venue.ilike(pattern, escape="\\")
    return None


def _city_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.city and criteria.city.strip():
        pattern = f"%{_escape_like(criteria.city.strip())}%"
        return EventModel.city.ilike(pattern, escape="\\")
    return None


def _category_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.category is not None:
        return EventModel.category == criteria.category
    return None


def _event_type_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.event_type and criteria.event_type.strip():
        needle = criteria.event_type.strip()
        if needle.lower() == "free events":
            return EventModel.ticket_price == Decimal("0.00")
        pattern = f"%{_escape_like(needle)}%"
        return or_(
            EventModel.event_type.ilike(pattern, escape="\\"),
            EventModel.tags.ilike(pattern, escape="\\"),
        )
    return None


def _is_free_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.is_free is True:
        return EventModel.ticket_price == Decimal("0.00")
    if criteria.is_free is False:
        return EventModel.ticket_price > Decimal("0.00")
    return None


def _min_price_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.min_price is not None:
        return EventModel.ticket_price >= criteria.min_price
    return None


def _max_price_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.max_price is not None:
        return EventModel.ticket_price <= criteria.max_price
    return None


def _date_from_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.date_from is not None:
        return EventModel.starts_at >= criteria.date_from
    return None


def _date_to_clause(criteria: EventSearchCriteria) -> ColumnElement[bool] | None:
    if criteria.date_to is not None:
        return EventModel.starts_at <= criteria.date_to
    return None


_SQL_FILTERS: tuple[_SqlClauseBuilder, ...] = (
    _q_clause,
    _venue_clause,
    _city_clause,
    _category_clause,
    _event_type_clause,
    _is_free_clause,
    _min_price_clause,
    _max_price_clause,
    _date_from_clause,
    _date_to_clause,
)


class NoOpEventBookingChecker:
    """Default checker until the bookings module is wired in Phase 3."""

    def has_confirmed_bookings(self, event_id: UUID) -> bool:
        return False


class SqlAlchemyEventRepository:
    """PostgreSQL/SQLAlchemy implementation of EventRepository."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, event_id: UUID) -> Event | None:
        row = self._session.get(EventModel, event_id)
        return _to_domain(row) if row is not None else None

    def get_by_code(self, code: str) -> Event | None:
        normalized = code.strip().lower()
        stmt = select(EventModel).where(func.lower(EventModel.code) == normalized)
        row = self._session.scalar(stmt)
        return _to_domain(row) if row is not None else None

    def list_upcoming(
        self,
        *,
        now: datetime,
        page: int,
        page_size: int,
    ) -> PaginatedEvents:
        condition = EventModel.starts_at > now
        total = self._session.scalar(select(func.count(EventModel.id)).where(condition)) or 0
        offset = (page - 1) * page_size
        stmt = (
            select(EventModel)
            .where(condition)
            .order_by(EventModel.starts_at.asc(), EventModel.id.asc())
            .offset(offset)
            .limit(page_size)
        )
        rows = self._session.scalars(stmt).all()
        return PaginatedEvents(
            items=[_to_domain(r) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
        )

    def search(self, criteria: EventSearchCriteria) -> PaginatedEvents:
        clauses = [clause for builder in _SQL_FILTERS if (clause := builder(criteria)) is not None]
        count_stmt = select(func.count(EventModel.id))
        stmt = select(EventModel)
        if clauses:
            count_stmt = count_stmt.where(*clauses)
            stmt = stmt.where(*clauses)

        total = self._session.scalar(count_stmt) or 0
        if criteria.sort == EventSortField.PRICE:
            stmt = stmt.order_by(EventModel.ticket_price.asc(), EventModel.starts_at.asc())
        elif criteria.sort == EventSortField.POPULAR:
            stmt = stmt.order_by(EventModel.interested_count.desc(), EventModel.starts_at.asc())
        else:
            stmt = stmt.order_by(EventModel.starts_at.asc(), EventModel.id.asc())

        offset = (criteria.page - 1) * criteria.page_size
        rows = self._session.scalars(stmt.offset(offset).limit(criteria.page_size)).all()
        return PaginatedEvents(
            items=[_to_domain(r) for r in rows],
            total=total,
            page=criteria.page,
            page_size=criteria.page_size,
        )

    def create(self, event: Event) -> Event:
        model = EventModel(
            id=event.id,
            code=event.code,
            name=event.name,
            venue=event.venue,
            category=event.category,
            starts_at=event.starts_at,
            ticket_price=event.ticket_price,
            total_seats=event.total_seats,
            seats_available=event.seats_available,
            city=event.city,
            country=event.country,
            latitude=event.latitude,
            longitude=event.longitude,
            description=event.description,
            event_type=event.event_type,
            tags=event.tags,
            banner_url=event.banner_url,
            organizer_name=event.organizer_name,
            interested_count=event.interested_count,
            currency=event.currency,
            created_at=event.created_at,
            updated_at=event.updated_at,
        )
        self._session.add(model)
        try:
            self._session.commit()
        except IntegrityError as exc:
            self._session.rollback()
            raise EventCodeExistsError(event.code) from exc
        self._session.refresh(model)
        return _to_domain(model)

    def update(self, event: Event) -> Event:
        model = self._session.get(EventModel, event.id)
        if model is None:
            raise EventNotFoundError(event.id)

        model.code = event.code
        model.name = event.name
        model.venue = event.venue
        model.category = event.category
        model.starts_at = event.starts_at
        model.ticket_price = event.ticket_price
        model.total_seats = event.total_seats
        model.seats_available = event.seats_available
        model.city = event.city
        model.country = event.country
        model.latitude = event.latitude
        model.longitude = event.longitude
        model.description = event.description
        model.event_type = event.event_type
        model.tags = event.tags
        model.banner_url = event.banner_url
        model.organizer_name = event.organizer_name
        model.interested_count = event.interested_count
        model.currency = event.currency
        model.updated_at = event.updated_at

        try:
            self._session.commit()
        except IntegrityError as exc:
            self._session.rollback()
            raise EventCodeExistsError(event.code) from exc
        self._session.refresh(model)
        return _to_domain(model)

    def add_seats(self, *, event_id: UUID, seats: int, updated_at: datetime) -> Event | None:
        stmt = (
            update(EventModel)
            .where(EventModel.id == event_id)
            .values(
                total_seats=EventModel.total_seats + seats,
                seats_available=EventModel.seats_available + seats,
                updated_at=updated_at,
            )
            .returning(EventModel)
        )
        row = self._session.scalar(stmt)
        if row is None:
            self._session.rollback()
            return None
        self._session.commit()
        self._session.refresh(row)
        return _to_domain(row)

    def delete(self, event_id: UUID) -> bool:
        stmt = delete(EventModel).where(EventModel.id == event_id).returning(EventModel.id)
        try:
            deleted_id = self._session.scalar(stmt)
            self._session.commit()
        except IntegrityError as exc:
            self._session.rollback()
            raise EventHasConfirmedBookingsError(event_id) from exc
        return deleted_id is not None


class SqlAlchemyEventDiscoveryRepository:
    """Public discovery queries (city counts, similar events, social interest)."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def list_city_counts(self, *, now: datetime) -> list[tuple[str, str, float, float, int]]:
        stmt = (
            select(
                EventModel.city,
                EventModel.country,
                func.avg(EventModel.latitude),
                func.avg(EventModel.longitude),
                func.count(EventModel.id),
            )
            .where(EventModel.starts_at > now)
            .group_by(EventModel.city, EventModel.country)
            .order_by(func.count(EventModel.id).desc(), EventModel.city.asc())
        )
        rows = self._session.execute(stmt).all()
        return [
            (str(city), str(country), float(lat or 0.0), float(lng or 0.0), int(cnt))
            for city, country, lat, lng, cnt in rows
        ]

    def list_similar(self, *, event: Event, now: datetime, limit: int = 4) -> list[Event]:
        stmt = (
            select(EventModel)
            .where(
                EventModel.id != event.id,
                EventModel.starts_at > now,
                or_(
                    func.lower(EventModel.city) == event.city.strip().lower(),
                    EventModel.category == event.category,
                ),
            )
            .order_by(EventModel.interested_count.desc(), EventModel.starts_at.asc())
            .limit(limit)
        )
        rows = self._session.scalars(stmt).all()
        return [_to_domain(r) for r in rows]

    def update_interest(self, *, event_id: UUID, delta: int) -> int | None:
        stmt = (
            update(EventModel)
            .where(EventModel.id == event_id)
            .values(
                interested_count=func.max(0, EventModel.interested_count + delta),
            )
            .returning(EventModel.interested_count)
        )
        updated = self._session.scalar(stmt)
        if updated is None:
            self._session.rollback()
            return None
        self._session.commit()
        return int(updated)
