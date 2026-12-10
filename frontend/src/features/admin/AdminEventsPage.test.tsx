import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import type { EventItem, EventPayload } from "../../lib/api/types";
import { renderWithProviders, seedTestAuthSession } from "../../test/renderWithProviders";
import { server } from "../../test/server";
import { AdminRoute } from "../auth/ProtectedRoute";
import { AdminEventsPage } from "./AdminEventsPage";
import { AdminLoginPage } from "./AdminLoginPage";

const ADMIN = {
  id: "a1",
  name: "Admin User",
  email: "admin@example.com",
  role: "ADMIN" as const,
  created_at: "2026-12-10T10:00:00Z",
};

const NORMAL_USER = {
  id: "u1",
  name: "Normal User",
  email: "user@example.com",
  role: "USER" as const,
  created_at: "2026-12-10T10:00:00Z",
};

describe("Admin Portal", () => {
  it("redirects unauthenticated visitors to /admin/login and non-admins to /", () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<div>Admin Login Screen</div>} />
        <Route element={<AdminRoute />}>
          <Route path="/admin/events" element={<AdminEventsPage />} />
        </Route>
      </Routes>,
      { initialEntries: ["/admin/events"] }
    );
    expect(screen.getByText("Admin Login Screen")).toBeInTheDocument();

    seedTestAuthSession(NORMAL_USER);
    renderWithProviders(
      <Routes>
        <Route path="/" element={<div>Home Dashboard</div>} />
        <Route element={<AdminRoute />}>
          <Route path="/admin/events" element={<AdminEventsPage />} />
        </Route>
      </Routes>,
      { initialEntries: ["/admin/events"] }
    );

    expect(screen.getByText("Home Dashboard")).toBeInTheDocument();
  });

  it("rejects standard USER login on /admin/login and allows ADMIN", async () => {
    server.use(
      http.post("*/api/auth/login", async ({ request }) => {
        const body = (await request.json()) as { email: string };
        if (body.email === "user@example.com") {
          return HttpResponse.json({
            access_token: "user-jwt",
            token_type: "bearer",
            user: NORMAL_USER,
          });
        }
        return HttpResponse.json({
          access_token: "admin-jwt",
          token_type: "bearer",
          user: ADMIN,
        });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/events" element={<div>Admin Events Console</div>} />
      </Routes>,
      { initialEntries: ["/admin/login"] }
    );

    await user.type(screen.getByLabelText(/admin email/i), "user@example.com");
    await user.type(screen.getByLabelText(/password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /sign in to admin portal/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/restricted to administrators/i);

    await user.clear(screen.getByLabelText(/admin email/i));
    await user.type(screen.getByLabelText(/admin email/i), "admin@example.com");
    await user.click(screen.getByRole("button", { name: /sign in to admin portal/i }));

    expect(await screen.findByText("Admin Events Console")).toBeInTheDocument();
  });

  it("allows admin to create an event and add seats", async () => {
    seedTestAuthSession(ADMIN);
    let events: EventItem[] = [
      {
        id: "e1",
        code: "CONF-1",
        name: "Annual Summit",
        venue: "Main Center",
        category: "CONFERENCE",
        starts_at: "2027-02-10T10:00:00Z",
        ticket_price: "99.00",
        total_seats: 100,
        seats_available: 80,
        status_hint: "AVAILABLE",
        created_at: "2026-12-10T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
      },
    ];

    server.use(
      http.get("*/api/events/search", () =>
        HttpResponse.json({ items: events, total: events.length, page: 1, page_size: 50 })
      ),
      http.post("*/api/events", async ({ request }) => {
        const body = (await request.json()) as EventPayload;
        const created: EventItem = {
          id: "e2",
          ...body,
          seats_available: body.total_seats,
          status_hint: "AVAILABLE",
          created_at: "2026-12-10T10:00:00Z",
          updated_at: "2026-12-10T10:00:00Z",
        };
        events = [...events, created];
        return HttpResponse.json(created, { status: 201 });
      }),
      http.post("*/api/events/e1/add-seats", async ({ request }) => {
        const body = (await request.json()) as { seats: number };
        events = events.map((e) =>
          e.id === "e1"
            ? {
                ...e,
                total_seats: e.total_seats + body.seats,
                seats_available: e.seats_available + body.seats,
              }
            : e
        );
        return HttpResponse.json(events[0]);
      })
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route element={<AdminRoute />}>
          <Route path="/admin/events" element={<AdminEventsPage />} />
        </Route>
      </Routes>,
      { initialEntries: ["/admin/events"] }
    );

    expect(await screen.findByText("Annual Summit")).toBeInTheDocument();

    // Add 25 seats
    await user.click(screen.getByRole("button", { name: /add seats to annual summit/i }));
    await user.click(screen.getByRole("button", { name: /confirm add seats/i }));
    await waitFor(() => {
      expect(screen.getByText("105 / 125")).toBeInTheDocument();
    });

    // Create new event
    await user.click(screen.getByRole("button", { name: /new event/i }));
    await user.type(screen.getByLabelText(/^code$/i), "JAZZ-2");
    await user.type(screen.getByLabelText(/event name/i), "Spring Jazz");
    await user.type(screen.getByLabelText(/venue/i), "Town Hall");
    await user.type(screen.getByLabelText(/starts at/i), "2027-03-01T19:00");
    await user.click(screen.getByRole("button", { name: /^create event$/i }));

    expect(await screen.findByText("Spring Jazz")).toBeInTheDocument();
  });
});
