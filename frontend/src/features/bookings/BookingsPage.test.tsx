import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import type { BookingItem } from "../../lib/api/types";
import { renderWithProviders, seedTestAuthSession } from "../../test/renderWithProviders";
import { server } from "../../test/server";
import { BookingsPage } from "./BookingsPage";

const USER = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  role: "USER" as const,
  created_at: "2026-12-10T10:00:00Z",
};

describe("BookingsPage", () => {
  beforeEach(() => {
    seedTestAuthSession(USER);
  });

  it("shows Cancel button only for confirmed upcoming bookings and cancels via confirmation modal", async () => {
    const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const pastStart = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    let bookings: BookingItem[] = [
      {
        id: "b-upcoming",
        user_id: "u1",
        event_id: "e1",
        event_code: "UP-1",
        event_name: "Upcoming Jazz",
        event_venue: "Blue Note",
        event_starts_at: futureStart,
        tickets: 2,
        unit_price: "50.00",
        total_price: "100.00",
        status: "CONFIRMED",
        booked_at: "2026-12-10T11:00:00Z",
        cancelled_at: null,
      },
      {
        id: "b-past",
        user_id: "u1",
        event_id: "e2",
        event_code: "PAST-1",
        event_name: "Started Rock",
        event_venue: "Club",
        event_starts_at: pastStart,
        tickets: 1,
        unit_price: "30.00",
        total_price: "30.00",
        status: "CONFIRMED",
        booked_at: "2026-12-08T11:00:00Z",
        cancelled_at: null,
      },
      {
        id: "b-cancelled",
        user_id: "u1",
        event_id: "e3",
        event_code: "CANC-1",
        event_name: "Already Cancelled",
        event_venue: "Hall",
        event_starts_at: futureStart,
        tickets: 1,
        unit_price: "20.00",
        total_price: "20.00",
        status: "CANCELLED",
        booked_at: "2026-12-09T11:00:00Z",
        cancelled_at: "2026-12-09T12:00:00Z",
      },
    ];

    server.use(
      http.get("*/api/bookings/me", () =>
        HttpResponse.json({
          items: bookings,
          total: bookings.length,
          page: 1,
          page_size: 10,
        })
      ),
      http.post("*/api/bookings/b-upcoming/cancel", () => {
        const updated: BookingItem = {
          ...bookings[0],
          status: "CANCELLED",
          cancelled_at: new Date().toISOString(),
        };
        bookings = [updated, bookings[1], bookings[2]];
        return HttpResponse.json(updated);
      })
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/bookings" element={<BookingsPage />} />
      </Routes>,
      { initialEntries: ["/bookings"] }
    );

    expect(await screen.findByText("Upcoming Jazz")).toBeInTheDocument();

    // Open Digital Pass modal
    await user.click(screen.getAllByRole("button", { name: /view pass/i })[0]);
    expect(await screen.findByLabelText(/digital pass verification matrix/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^done$/i }));

    const cancelButtons = screen.getAllByRole("button", { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);

    await user.click(cancelButtons[0]);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirm cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /cancel booking/i })).not.toBeInTheDocument();
    });
  });
});
