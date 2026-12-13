from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Protocol

from app.modules.events.domain import (
    Event,
    EventCategory,
    EventSortField,
    InvalidSearchFilterError,
)


@dataclass(frozen=True, slots=True)
class EventSearchCriteria:
    """Validated search, filter, sort, and pagination parameters."""

    q: str | None = None
    venue: str | None = None
    city: str | None = None
    category: EventCategory | None = None
    event_type: str | None = None
    is_free: bool | None = None
    date_from: datetime | None = None
    date_to: datetime | None = None
    min_price: Decimal | None = None
    max_price: Decimal | None = None
    page: int = 1
    page_size: int = 12
    sort: EventSortField = EventSortField.DATE

    def __post_init__(self) -> None:
        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise InvalidSearchFilterError("min_price cannot exceed max_price")
        if (
            self.date_from is not None
            and self.date_to is not None
            and self.date_from > self.date_to
        ):
            raise InvalidSearchFilterError("date_from cannot be after date_to")
        if self.page < 1:
            raise InvalidSearchFilterError("page must be >= 1")
        if not 1 <= self.page_size <= 100:
            raise InvalidSearchFilterError("page_size must be between 1 and 100")


class EventFilter(Protocol):
    """Composable predicate interface for Open/Closed event filtering."""

    def matches(self, event: Event) -> bool:
        """Return True if the event satisfies this filter."""
        ...


@dataclass(frozen=True, slots=True)
class NameQueryFilter:
    query: str

    def matches(self, event: Event) -> bool:
        needle = self.query.lower()
        return (
            needle in event.name.lower()
            or needle in event.venue.lower()
            or needle in event.organizer_name.lower()
            or needle in event.tags.lower()
            or needle in event.city.lower()
        )


@dataclass(frozen=True, slots=True)
class VenueFilter:
    venue: str

    def matches(self, event: Event) -> bool:
        return self.venue.lower() in event.venue.lower()


@dataclass(frozen=True, slots=True)
class CityFilter:
    city: str

    def matches(self, event: Event) -> bool:
        return self.city.lower() == event.city.lower() or self.city.lower() in event.city.lower()


@dataclass(frozen=True, slots=True)
class CategoryFilter:
    category: EventCategory

    def matches(self, event: Event) -> bool:
        return event.category == self.category


@dataclass(frozen=True, slots=True)
class EventTypeFilter:
    event_type: str

    def matches(self, event: Event) -> bool:
        needle = self.event_type.lower()
        if needle == "free events":
            return event.ticket_price == Decimal("0.00")
        return needle in event.event_type.lower() or needle in event.tags.lower()


@dataclass(frozen=True, slots=True)
class IsFreeFilter:
    is_free: bool

    def matches(self, event: Event) -> bool:
        if self.is_free:
            return event.ticket_price == Decimal("0.00")
        return event.ticket_price > Decimal("0.00")


@dataclass(frozen=True, slots=True)
class MinPriceFilter:
    min_price: Decimal

    def matches(self, event: Event) -> bool:
        return event.ticket_price >= self.min_price


@dataclass(frozen=True, slots=True)
class MaxPriceFilter:
    max_price: Decimal

    def matches(self, event: Event) -> bool:
        return event.ticket_price <= self.max_price


@dataclass(frozen=True, slots=True)
class DateFromFilter:
    date_from: datetime

    def matches(self, event: Event) -> bool:
        return event.starts_at >= self.date_from


@dataclass(frozen=True, slots=True)
class DateToFilter:
    date_to: datetime

    def matches(self, event: Event) -> bool:
        return event.starts_at <= self.date_to


def build_filters(criteria: EventSearchCriteria) -> list[EventFilter]:
    """Compose active filter objects from search criteria."""
    filters: list[EventFilter] = []
    if criteria.q and criteria.q.strip():
        filters.append(NameQueryFilter(criteria.q.strip()))
    if criteria.venue and criteria.venue.strip():
        filters.append(VenueFilter(criteria.venue.strip()))
    if criteria.city and criteria.city.strip():
        filters.append(CityFilter(criteria.city.strip()))
    if criteria.category is not None:
        filters.append(CategoryFilter(criteria.category))
    if criteria.event_type and criteria.event_type.strip():
        filters.append(EventTypeFilter(criteria.event_type.strip()))
    if criteria.is_free is not None:
        filters.append(IsFreeFilter(criteria.is_free))
    if criteria.min_price is not None:
        filters.append(MinPriceFilter(criteria.min_price))
    if criteria.max_price is not None:
        filters.append(MaxPriceFilter(criteria.max_price))
    if criteria.date_from is not None:
        filters.append(DateFromFilter(criteria.date_from))
    if criteria.date_to is not None:
        filters.append(DateToFilter(criteria.date_to))
    return filters


def matches_criteria(event: Event, criteria: EventSearchCriteria) -> bool:
    """Evaluate all composable filters against an event using AND semantics."""
    return all(flt.matches(event) for flt in build_filters(criteria))
