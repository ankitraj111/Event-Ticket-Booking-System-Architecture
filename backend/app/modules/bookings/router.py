from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status

from app.modules.auth.dependencies import get_current_user
from app.modules.auth.domain import AuthenticatedUser
from app.modules.bookings.dependencies import get_booking_service
from app.modules.bookings.schemas import (
    BookingResponse,
    BookTicketsRequest,
    PaginatedBookingsResponse,
)
from app.modules.bookings.service import BookingService

router = APIRouter(tags=["bookings"])


@router.post(
    "/api/events/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_tickets(
    event_id: UUID,
    payload: BookTicketsRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: BookingService = Depends(get_booking_service),  # noqa: B008
) -> BookingResponse:
    """Book one or more tickets for an upcoming event."""
    created = service.book_tickets(
        user_id=current_user.id,
        event_id=event_id,
        tickets=payload.tickets,
    )
    return BookingResponse.from_domain(created)


@router.get("/api/bookings/me", response_model=PaginatedBookingsResponse)
def list_my_bookings(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 12,
    current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: BookingService = Depends(get_booking_service),  # noqa: B008
) -> PaginatedBookingsResponse:
    """List bookings belonging to the authenticated caller."""
    result = service.list_my_bookings(
        user_id=current_user.id,
        page=page,
        page_size=page_size,
    )
    return PaginatedBookingsResponse(
        items=[BookingResponse.from_domain(item) for item in result.items],
        total=result.total,
        page=result.page,
        page_size=result.page_size,
    )


@router.post("/api/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),  # noqa: B008
    service: BookingService = Depends(get_booking_service),  # noqa: B008
) -> BookingResponse:
    """Cancel a confirmed booking owned by the caller before event start."""
    cancelled = service.cancel_booking(
        booking_id=booking_id,
        caller_id=current_user.id,
    )
    return BookingResponse.from_domain(cancelled)
