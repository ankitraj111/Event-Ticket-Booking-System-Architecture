import { apiRequest } from "../../lib/api/client";
import type {
  BookingItem,
  EventCategory,
  EventItem,
  PaginatedEvents,
} from "../../lib/api/types";

export interface EventSearchParams {
  q?: string;
  venue?: string;
  category?: EventCategory | "";
  min_price?: string;
  max_price?: string;
  date_from?: string;
  date_to?: string;
  sort?: "date" | "price";
  page?: number;
  page_size?: number;
}

export async function listUpcomingEvents(page = 1, pageSize = 9): Promise<PaginatedEvents> {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  return apiRequest<PaginatedEvents>(`/events?${query.toString()}`);
}

export async function searchEvents(params: EventSearchParams): Promise<PaginatedEvents> {
  const query = new URLSearchParams();
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.venue?.trim()) query.set("venue", params.venue.trim());
  if (params.category) query.set("category", params.category);
  if (params.min_price?.trim()) query.set("min_price", params.min_price.trim());
  if (params.max_price?.trim()) query.set("max_price", params.max_price.trim());
  if (params.date_from) query.set("date_from", new Date(params.date_from).toISOString());
  if (params.date_to) query.set("date_to", new Date(params.date_to).toISOString());
  if (params.sort) query.set("sort", params.sort);
  query.set("page", String(params.page ?? 1));
  query.set("page_size", String(params.page_size ?? 9));
  return apiRequest<PaginatedEvents>(`/events/search?${query.toString()}`);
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
