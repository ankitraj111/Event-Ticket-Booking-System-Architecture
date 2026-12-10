export type UserRole = "USER" | "ADMIN";

export type EventCategory =
  | "CONCERT"
  | "CONFERENCE"
  | "SPORTS"
  | "THEATRE"
  | "WORKSHOP"
  | "OTHER";

export type EventStatusHint = "AVAILABLE" | "SOLD_OUT" | "STARTED";

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  user: User;
}

export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  ticket_price: string;
  total_seats: number;
  seats_available: number;
  status_hint: EventStatusHint;
  created_at: string;
  updated_at: string;
}

export interface PaginatedEvents {
  items: EventItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface EventPayload {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  ticket_price: string;
  total_seats: number;
}

export interface BookingItem {
  id: string;
  user_id: string;
  event_id: string;
  event_code: string;
  event_name: string;
  event_venue: string;
  event_starts_at: string;
  tickets: number;
  unit_price: string;
  total_price: string;
  status: BookingStatus;
  booked_at: string;
  cancelled_at: string | null;
}

export interface PaginatedBookings {
  items: BookingItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}
