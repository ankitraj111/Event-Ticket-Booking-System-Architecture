import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import type { EventItem } from "../../lib/api/types";
import { renderWithProviders, seedTestAuthSession } from "../../test/renderWithProviders";
import { server } from "../../test/server";
import { EventDetailPage } from "./EventDetailPage";
import { EventsPage } from "./EventsPage";

const BASE_USER = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  role: "USER" as const,
  created_at: "2026-12-10T10:00:00Z",
};

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: "e1",
    code: "JAZZ-1",
    name: "Midnight Jazz",
    venue: "Blue Note",
    category: "CONCERT",
    starts_at: "2027-01-15T19:00:00Z",
    ticket_price: "45.00",
    total_seats: 100,
    seats_available: 10,
    status_hint: "AVAILABLE",
    created_at: "2026-12-10T10:00:00Z",
    updated_at: "2026-12-10T10:00:00Z",
    ...overrides,
  };
}

describe("Events and Razorpay Booking flow", () => {
  beforeEach(() => {
    seedTestAuthSession(BASE_USER);
  });

  it("renders events list and filters via search endpoint", async () => {
    server.use(
      http.get("*/api/events", () =>
        HttpResponse.json({
          items: [makeEvent()],
          total: 1,
          page: 1,
          page_size: 9,
        })
      ),
      http.get("*/api/events/search", ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get("q") === "summit") {
          return HttpResponse.json({
            items: [makeEvent({ id: "e2", code: "CONF-1", name: "Tech Summit", category: "CONFERENCE" })],
            total: 1,
            page: 1,
            page_size: 9,
          });
        }
        return HttpResponse.json({ items: [], total: 0, page: 1, page_size: 9 });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/" element={<EventsPage />} />
      </Routes>
    );

    expect(await screen.findByText("Midnight Jazz")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search by event name/i), "summit");
    expect(await screen.findByText("Tech Summit")).toBeInTheDocument();
  });

  it("disables Book button when event is SOLD_OUT or STARTED", async () => {
    server.use(
      http.get("*/api/events/sold-out-id", () =>
        HttpResponse.json(makeEvent({ id: "sold-out-id", seats_available: 0, status_hint: "SOLD_OUT" }))
      ),
      http.get("*/api/events/started-id", () =>
        HttpResponse.json(makeEvent({ id: "started-id", status_hint: "STARTED" }))
      )
    );

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>,
      { initialEntries: ["/events/sold-out-id"] }
    );

    const soldOutBtn = await screen.findByRole("button", { name: /sold out/i });
    expect(soldOutBtn).toBeDisabled();
    expect(screen.getByText(/all seats are sold out/i)).toBeInTheDocument();

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>,
      { initialEntries: ["/events/started-id"] }
    );

    const startedBtn = await screen.findByRole("button", { name: /event started/i });
    expect(startedBtn).toBeDisabled();
    expect(screen.getByText(/event has already started/i)).toBeInTheDocument();
  });

  it("completes Razorpay sandbox checkout and confirms booking", async () => {
    let available = 10;
    server.use(
      http.get("*/api/events/e1", () =>
        HttpResponse.json(makeEvent({ seats_available: available }))
      ),
      http.post("*/api/payments/razorpay/create-order", async ({ request }) => {
        const body = (await request.json()) as { tickets: number };
        available -= body.tickets;
        return HttpResponse.json(
          {
            booking_id: "b1",
            payment_id: "p1",
            order_id: "order_sim_123",
            amount_minor: 9000,
            currency: "INR",
            key_id: "rzp_test_sim",
            mode: "simulated",
            hold_expires_at: new Date(Date.now() + 600_000).toISOString(),
            event_name: "Midnight Jazz",
          },
          { status: 201 }
        );
      }),
      http.post("*/api/payments/razorpay/demo-authorize", () =>
        HttpResponse.json({
          razorpay_order_id: "order_sim_123",
          razorpay_payment_id: "pay_sim_456",
          razorpay_signature: "sig_valid",
        })
      ),
      http.post("*/api/payments/razorpay/verify", () =>
        HttpResponse.json({
          id: "b1",
          user_id: "u1",
          event_id: "e1",
          event_code: "JAZZ-1",
          event_name: "Midnight Jazz",
          event_venue: "Blue Note",
          event_starts_at: "2027-01-15T19:00:00Z",
          tickets: 2,
          unit_price: "45.00",
          total_price: "90.00",
          status: "CONFIRMED",
          booked_at: "2026-12-10T12:00:00Z",
          cancelled_at: null,
        })
      )
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>,
      { initialEntries: ["/events/e1"] }
    );

    expect(await screen.findByText(/10 of 100 seats remaining/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /increase tickets/i }));
    expect(screen.getByTestId("live-total-price")).toHaveTextContent("$90.00");

    await user.click(screen.getByRole("button", { name: /book tickets/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /pay inr 90\.00 now/i }));

    await waitFor(() => {
      expect(screen.getByText(/8 of 100 seats remaining/i)).toBeInTheDocument();
      expect(screen.getByText(/booking confirmed!/i)).toBeInTheDocument();
    });
  });
});
