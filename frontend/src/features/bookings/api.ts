import { apiRequest } from "../../lib/api/client";
import type { BookingItem, PaginatedBookings } from "../../lib/api/types";

export async function listMyBookings(page = 1, pageSize = 10): Promise<PaginatedBookings> {
  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  return apiRequest<PaginatedBookings>(`/bookings/me?${query.toString()}`);
}

export async function cancelBooking(bookingId: string): Promise<BookingItem> {
  return apiRequest<BookingItem>(`/bookings/${bookingId}/cancel`, {
    method: "POST",
  });
}
