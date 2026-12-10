import { expect, test } from "@playwright/test";

test.describe("Event Ticket Booking end-to-end flow", () => {
  test("register, login, browse, book tickets, and cancel booking", async ({ page }) => {
    const email = `e2e-${Date.now()}@example.com`;
    const password = "Password123!";

    await page.goto("/register");
    await page.getByLabel(/full name/i).fill("E2E User");
    await page.getByLabel(/email address/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /create account/i }).click();

    await expect(page.getByRole("heading", { name: /sign in to your account/i })).toBeVisible();

    await page.getByLabel(/email address/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page.getByRole("heading", { name: /discover events/i })).toBeVisible();

    const firstEventLink = page.getByRole("link", { name: /view & book/i }).first();
    await firstEventLink.click();

    await page.getByRole("button", { name: /increase tickets/i }).click();
    await page.getByRole("button", { name: /book tickets/i }).click();

    await expect(page.getByText(/booking confirmed/i)).toBeVisible();
    await page.getByRole("link", { name: /view my bookings/i }).click();

    await expect(page.getByRole("heading", { name: /my bookings/i })).toBeVisible();
    await page.getByRole("button", { name: /cancel booking/i }).first().click();
    await page.getByRole("button", { name: /confirm cancel/i }).click();

    await expect(page.getByText("CANCELLED").first()).toBeVisible();
  });
});
