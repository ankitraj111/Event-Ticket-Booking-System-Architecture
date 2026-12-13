export type UserRole = "USER" | "ADMIN";

export type EventCategory =
  | "CONCERT"
  | "CONFERENCE"
  | "SPORTS"
  | "THEATRE"
  | "WORKSHOP"
  | "OTHER";

export type EventStatusHint = "AVAILABLE" | "SOLD_OUT" | "STARTED";

export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED";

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
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  event_type?: string;
  tags?: string;
  banner_url?: string;
  organizer_name?: string;
  interested_count?: number;
  currency?: string;
}

export interface PaginatedEvents {
  items: EventItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface CitySummary {
  city: string;
  country: string;
  slug: string;
  latitude: number;
  longitude: number;
  event_count: number;
}

export interface PublicEventDetailResponse {
  event: EventItem;
  similar_events: EventItem[];
}

export interface InterestResponse {
  event_id: string;
  interested_count: number;
}

export interface EventPayload {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  starts_at: string;
  ticket_price: string;
  total_seats: number;
  city?: string;
  country?: string;
  description?: string;
  event_type?: string;
  tags?: string;
  organizer_name?: string;
  currency?: string;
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
  hold_expires_at?: string | null;
}

export interface RazorpayOrderResponse {
  booking_id: string;
  payment_id: string;
  order_id: string;
  amount_minor: number;
  currency: string;
  key_id: string;
  mode: "live" | "simulated";
  hold_expires_at: string;
  event_name: string;
}

export interface VerifyRazorpayPaymentPayload {
  booking_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface DemoAuthorizeResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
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
