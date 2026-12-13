import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import App from "./App";

describe("App", () => {
  it("renders public global discovery home and protects /bookings for unauthenticated visitors", () => {
    const homeClient = new QueryClient();
    render(
      <QueryClientProvider client={homeClient}>
        <MemoryRouter initialEntries={["/"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      screen.getByRole("heading", { name: /live\. don't just exist\./i })
    ).toBeInTheDocument();

    const bookingsClient = new QueryClient();
    render(
      <QueryClientProvider client={bookingsClient}>
        <MemoryRouter initialEntries={["/bookings"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();
  });
});
