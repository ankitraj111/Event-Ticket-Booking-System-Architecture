import { apiRequest } from "../../lib/api/client";
import type {
  BookingItem,
  CitySummary,
  EventCategory,
  EventItem,
  InterestResponse,
  PaginatedEvents,
  PublicEventDetailResponse,
} from "../../lib/api/types";

export interface EventSearchParams {
  q?: string;
  venue?: string;
  city?: string;
  category?: EventCategory | "";
  event_type?: string;
  is_free?: boolean | null;
  min_price?: string;
  max_price?: string;
  date_from?: string;
  date_to?: string;
  sort?: "date" | "price" | "popular";
  page?: number;
  page_size?: number;
}

function buildSearchQuery(params: EventSearchParams): string {
  const query = new URLSearchParams();
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.venue?.trim()) query.set("venue", params.venue.trim());
  if (params.city?.trim()) query.set("city", params.city.trim());
  if (params.category) query.set("category", params.category);
  if (params.event_type?.trim()) query.set("event_type", params.event_type.trim());
  if (params.is_free === true) query.set("is_free", "true");
  if (params.is_free === false) query.set("is_free", "false");
  if (params.min_price?.trim()) query.set("min_price", params.min_price.trim());
  if (params.max_price?.trim()) query.set("max_price", params.max_price.trim());
  if (params.date_from) query.set("date_from", new Date(params.date_from).toISOString());
  if (params.date_to) query.set("date_to", new Date(params.date_to).toISOString());
  if (params.sort) query.set("sort", params.sort);
  query.set("page", String(params.page ?? 1));
  query.set("page_size", String(params.page_size ?? 12));
  return query.toString();
}

export async function discoverPublicEvents(
  params: EventSearchParams = {}
): Promise<PaginatedEvents> {
  return apiRequest<PaginatedEvents>(`/public/events?${buildSearchQuery(params)}`, {
    skipUnauthorizedCallback: true,
  });
}

export async function listDiscoveryCities(): Promise<CitySummary[]> {
  return apiRequest<CitySummary[]>("/public/events/cities", {
    skipUnauthorizedCallback: true,
  });
}

export async function getPublicEventDetail(eventId: string): Promise<PublicEventDetailResponse> {
  return apiRequest<PublicEventDetailResponse>(`/public/events/${eventId}`, {
    skipUnauthorizedCallback: true,
  });
}

export async function toggleEventInterest(
  eventId: string,
  delta: 1 | -1
): Promise<InterestResponse> {
  return apiRequest<InterestResponse>(`/public/events/${eventId}/interest`, {
    method: "POST",
    body: JSON.stringify({ delta }),
    skipUnauthorizedCallback: true,
  });
}

export async function listUpcomingEvents(page = 1, pageSize = 9): Promise<PaginatedEvents> {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  return apiRequest<PaginatedEvents>(`/events?${query.toString()}`);
}

export async function searchEvents(params: EventSearchParams): Promise<PaginatedEvents> {
  return apiRequest<PaginatedEvents>(`/events/search?${buildSearchQuery(params)}`);
}

export async function getEventById(eventId: string): Promise<EventItem> {
  return apiRequest<EventItem>(`/events/${eventId}`);
}

export async function bookTickets(eventId: string, tickets: number): Promise<BookingItem> {
  return apiRequest<BookingItem>(`/events/${eventId}/book`, {
    method: "POST",
    body: JSON.stringify({ tickets }),
  });
}
