import { apiRequest } from "../../lib/api/client";
import type { EventItem, EventPayload } from "../../lib/api/types";

export async function createEvent(payload: EventPayload): Promise<EventItem> {
  return apiRequest<EventItem>("/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateEvent(eventId: string, payload: EventPayload): Promise<EventItem> {
  return apiRequest<EventItem>(`/events/${eventId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteEvent(eventId: string): Promise<void> {
  return apiRequest<void>(`/events/${eventId}`, {
    method: "DELETE",
  });
}

export async function addSeats(eventId: string, seats: number): Promise<EventItem> {
  return apiRequest<EventItem>(`/events/${eventId}/add-seats`, {
    method: "POST",
    body: JSON.stringify({ seats }),
  });
}
