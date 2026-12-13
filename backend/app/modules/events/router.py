from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.clock import Clock
from app.modules.auth.dependencies import get_clock, get_current_user, require_admin
from app.modules.auth.domain import AuthenticatedUser
from app.modules.events.dependencies import get_event_service
from app.modules.events.domain import EventCategory, EventSortField
from app.modules.events.filters import EventSearchCriteria
from app.modules.events.schemas import (
    AddSeatsRequest,
    EventCreateRequest,
    EventResponse,
    EventUpdateRequest,
    PaginatedEventsResponse,
)
from app.modules.events.service import EventService

router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("", response_model=PaginatedEventsResponse)
def list_upcoming_events(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    _current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> PaginatedEventsResponse:
    """List upcoming events ordered by start date."""
    result = service.list_upcoming(page=page, page_size=page_size)
    now = clock.now()
    return PaginatedEventsResponse(
        items=[EventResponse.from_domain(e, now=now) for e in result.items],
        total=result.total,
        page=result.page,
        page_size=result.page_size,
    )


# Registered before /{event_id} so '/api/events/search' is never captured as an ID.
@router.get("/search", response_model=PaginatedEventsResponse)
def search_events(
    q: Annotated[str | None, Query(max_length=150)] = None,
    venue: Annotated[str | None, Query(max_length=150)] = None,
    category: Annotated[EventCategory | None, Query()] = None,
    date_from: Annotated[datetime | None, Query()] = None,
    date_to: Annotated[datetime | None, Query()] = None,
    min_price: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    max_price: Annotated[Decimal | None, Query(ge=Decimal("0.00"))] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    sort: Annotated[EventSortField, Query()] = EventSortField.DATE,
    _current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> PaginatedEventsResponse:
    """Search events with composable filters, sorting, and pagination."""
    criteria = EventSearchCriteria(
        q=q,
        venue=venue,
        category=category,
        date_from=date_from,
        date_to=date_to,
        min_price=min_price,
        max_price=max_price,
        page=page,
        page_size=page_size,
        sort=sort,
    )
    result = service.search_events(criteria)
    now = clock.now()
    return PaginatedEventsResponse(
        items=[EventResponse.from_domain(e, now=now) for e in result.items],
        total=result.total,
        page=result.page,
        page_size=result.page_size,
    )


@router.get("/{event_id}", response_model=EventResponse)
def get_event_detail(
    event_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> EventResponse:
    """Retrieve a single event by ID."""
    event = service.get_event(event_id)
    return EventResponse.from_domain(event, now=clock.now())


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreateRequest,
    _admin: AuthenticatedUser = Depends(require_admin),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> EventResponse:
    """Create a new event (ADMIN only)."""
    event = service.create_event(
        code=payload.code,
        name=payload.name,
        venue=payload.venue,
        category=payload.category,
        starts_at=payload.starts_at,
        ticket_price=payload.ticket_price,
        total_seats=payload.total_seats,
        city=payload.city,
        country=payload.country,
        latitude=payload.latitude,
        longitude=payload.longitude,
        description=payload.description,
        event_type=payload.event_type,
        tags=payload.tags,
        banner_url=payload.banner_url,
        organizer_name=payload.organizer_name,
        currency=payload.currency,
    )
    return EventResponse.from_domain(event, now=clock.now())


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: UUID,
    payload: EventUpdateRequest,
    _admin: AuthenticatedUser = Depends(require_admin),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> EventResponse:
    """Update an existing event (ADMIN only)."""
    event = service.update_event(
        event_id=event_id,
        code=payload.code,
        name=payload.name,
        venue=payload.venue,
        category=payload.category,
        starts_at=payload.starts_at,
        ticket_price=payload.ticket_price,
        total_seats=payload.total_seats,
        city=payload.city,
        country=payload.country,
        latitude=payload.latitude,
        longitude=payload.longitude,
        description=payload.description,
        event_type=payload.event_type,
        tags=payload.tags,
        banner_url=payload.banner_url,
        organizer_name=payload.organizer_name,
        currency=payload.currency,
    )
    return EventResponse.from_domain(event, now=clock.now())


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: UUID,
    _admin: AuthenticatedUser = Depends(require_admin),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
) -> Response:
    """Delete an event if it has no confirmed bookings (ADMIN only)."""
    service.delete_event(event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: UUID,
    payload: AddSeatsRequest,
    _admin: AuthenticatedUser = Depends(require_admin),  # noqa: B008
    service: EventService = Depends(get_event_service),  # noqa: B008
    clock: Clock = Depends(get_clock),  # noqa: B008
) -> EventResponse:
    """Increase total and available seats for an event (ADMIN only)."""
    event = service.add_seats(event_id=event_id, seats=payload.seats)
    return EventResponse.from_domain(event, now=clock.now())
