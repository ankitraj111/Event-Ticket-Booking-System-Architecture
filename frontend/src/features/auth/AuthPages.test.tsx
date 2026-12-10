import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { server } from "../../test/server";
import { renderWithProviders } from "../../test/renderWithProviders";
import { LoginPage } from "./LoginPage";
import { RegisterPage } from "./RegisterPage";

describe("Auth pages", () => {
  it("validates weak password client-side on register", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      { initialEntries: ["/register"] }
    );

    await user.type(screen.getByLabelText(/full name/i), "Alice");
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "weak");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText(/password must be at least 8 characters/i)
    ).toBeInTheDocument();
  });

  it("displays API error message on invalid login credentials", async () => {
    server.use(
      http.post("*/api/auth/login", () =>
        HttpResponse.json(
          {
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Invalid email or password",
              details: {},
            },
          },
          { status: 401 }
        )
      )
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      { initialEntries: ["/login"] }
    );

    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "WrongPass1!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid email or password/i);
  });

  it("registers and navigates to login page on success", async () => {
    server.use(
      http.post("*/api/auth/register", () =>
        HttpResponse.json(
          {
            id: "u1",
            name: "Alice",
            email: "alice@example.com",
            role: "USER",
            created_at: "2026-12-10T12:00:00Z",
          },
          { status: 201 }
        )
      )
    );

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      { initialEntries: ["/register"] }
    );

    await user.type(screen.getByLabelText(/full name/i), "Alice");
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /sign in to your account/i })
      ).toBeInTheDocument();
    });
  });
});
