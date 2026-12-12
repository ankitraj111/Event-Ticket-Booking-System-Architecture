import { apiRequest } from "../../lib/api/client";
import type {
  BookingItem,
  DemoAuthorizeResponse,
  RazorpayOrderResponse,
  VerifyRazorpayPaymentPayload,
} from "../../lib/api/types";

export async function createRazorpayOrder(
  eventId: string,
  tickets: number,
  idempotencyKey: string
): Promise<RazorpayOrderResponse> {
  return apiRequest<RazorpayOrderResponse>("/payments/razorpay/create-order", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ event_id: eventId, tickets }),
  });
}

export async function verifyRazorpayPayment(
  payload: VerifyRazorpayPaymentPayload
): Promise<BookingItem> {
  return apiRequest<BookingItem>("/payments/razorpay/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function cancelPendingRazorpayOrder(bookingId: string): Promise<BookingItem> {
  return apiRequest<BookingItem>("/payments/razorpay/cancel-order", {
    method: "POST",
    body: JSON.stringify({ booking_id: bookingId }),
  });
}

export async function demoAuthorizeRazorpay(
  bookingId: string,
  orderId: string
): Promise<DemoAuthorizeResponse> {
  return apiRequest<DemoAuthorizeResponse>("/payments/razorpay/demo-authorize", {
    method: "POST",
    body: JSON.stringify({ booking_id: bookingId, order_id: orderId }),
  });
}
