from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.clock import Clock
from app.db.session import get_db
from app.modules.auth.dependencies import get_clock
from app.modules.events.dependencies import get_event_service
from app.modules.events.domain import EventCategory, EventNotFoundError, EventSortField
from app.modules.events.filters import EventSearchCriteria
from app.modules.events.repository import SqlAlchemyEventDiscoveryRepository
from app.modules.events.schemas import (
    CitySummaryResponse,
    EventResponse,
    InterestResponse,
    PaginatedEventsResponse,
    PublicEventDetailResponse,
    ToggleInterestRequest,
)
from app.modules.events.service import EventService

router = APIRouter(prefix="/api/public/events", tags=["public-discovery"])


def _slugify_city(city: str) -> str:
    return "-".join(city.strip().lower().split())


@router.get("", response_model=PaginatedEventsResponse)
def discover_public_events(
    q: Annotated[str | None, Query(max_length=150)] = None,
    venue: Annotated[str | None, Query(max_length=150)] = None,
    city: Annotated[str | None, Query(max_length=100)] = None,
    category: Annotated[EventCategory | None, Query()] = None,
    event_type: Annotated[str | None, Query(max_length=60)] = None,
    is_free: Annotated[bool | None, Query()] = None,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
    min_price: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    max_price: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    sort: Annotated[EventSortField, Query()] = EventSortField.POPULAR,
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> PaginatedEventsResponse:
    """Public event discovery endpoint supporting city, category, and date filters."""
    now = clock.now()
    effective_from = date_from if date_from is not None else now
    criteria = EventSearchCriteria(
        q=q,
        venue=venue,
        city=city,
        category=category,
        event_type=event_type,
        is_free=is_free,
        date_from=effective_from,
        date_to=date_to,
        min_price=min_price,
        max_price=max_price,
        page=page,
        page_size=page_size,
        sort=sort,
    )
    result = service.search_events(criteria)
    return PaginatedEventsResponse(
        items=[EventResponse.from_domain(e, now=now) for e in result.items],
        total=result.total,
        page=result.page,
        page_size=result.page_size,
    )


@router.get("/cities", response_model=list[CitySummaryResponse])
def list_discovery_cities(
    db: Session = Depends(get_db),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> list[CitySummaryResponse]:
    """Return active cities with coordinates and upcoming event counts."""
    repo = SqlAlchemyEventDiscoveryRepository(db)
    rows = repo.list_city_counts(now=clock.now())
    return [
        CitySummaryResponse(
            city=city,
            country=country,
            slug=_slugify_city(city),
            latitude=lat,
            longitude=lng,
            event_count=count,
        )
        for city, country, lat, lng, count in rows
    ]


@router.get("/{event_id}", response_model=PublicEventDetailResponse)
def get_public_event_detail(
    event_id: UUID,
    db: Session = Depends(get_db),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> PublicEventDetailResponse:
    """Public event detail endpoint including similar upcoming events."""
    now = clock.now()
    event = service.get_event(event_id)
    similar = SqlAlchemyEventDiscoveryRepository(db).list_similar(event=event, now=now, limit=4)
    return PublicEventDetailResponse(
        event=EventResponse.from_domain(event, now=now),
        similar_events=[EventResponse.from_domain(item, now=now) for item in similar],
    )


@router.post("/{event_id}/interest", response_model=InterestResponse)
def toggle_public_event_interest(
    event_id: UUID,
    payload: ToggleInterestRequest,
    db: Session = Depends(get_db),  # noqa: B008
) -> InterestResponse:
    """Increment or decrement an event's interested count for social proof."""
    updated = SqlAlchemyEventDiscoveryRepository(db).update_interest(
        event_id=event_id,
        delta=payload.delta,
    )
    if updated is None:
        raise EventNotFoundError(event_id)
    return InterestResponse(event_id=event_id, interested_count=updated)
