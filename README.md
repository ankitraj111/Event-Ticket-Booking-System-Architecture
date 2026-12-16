# Event Ticket Booking System (StagePass)

A full-stack global Event Discovery & Ticket Booking platform built with **FastAPI**, **PostgreSQL**, and **React 18 + TypeScript + Tailwind CSS**, following clean layered architecture, SOLID principles, and Test-Driven Development (Red-Green-Refactor).

- **Live App (User)**: https://stagepass-booking-chi.vercel.app/
- **Live Admin Portal**: https://stagepass-booking-chi.vercel.app/admin

---

## Architecture Overview

```mermaid
flowchart LR
  SPA["React 18 + Vite + Tailwind SPA"] -->|HTTPS JSON + Bearer JWT| Edge["Vercel Edge / Reverse Proxy"]
  Edge --> API["FastAPI Modular Monolith"]
  subgraph API_Layers["Layered Clean Architecture"]
    P["Presentation: Routers, Pydantic v2, Auth, Error Contract"]
    A["Application: AuthService, EventService, BookingService, RazorpayPaymentService"]
    D["Domain: Entities, BookingRules, EventFilters, Exceptions"]
    I["Infrastructure: SQLAlchemy 2.0, Alembic, Argon2, JWT, Razorpay Gateway, Clock"]
    P --> A --> D
    A --> I
  end
  API --> DB[("PostgreSQL (ACID, Row Locks, Atomic Guards)")]
  API --> RZP["Razorpay Orders & Webhooks"]
```

---

## Quick Start (Docker Compose)

1. Optionally copy `.env.example` to `.env` to customize credentials:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL 16, run Alembic migrations, seed the initial admin + sample events, and start the API and SPA:
   ```bash
   docker compose up --build
   ```
3. Access:
   - **Frontend SPA**: `http://localhost:3000`
   - **Backend OpenAPI / Swagger UI**: `http://localhost:8000/docs`
   - **Health / Readiness / Metrics**: `http://localhost:8000/health`, `/ready`, `/metrics`

---

## Local Development Setup

### Backend (Python 3.12 + uv)

```bash
cd backend
uv sync --python 3.12
uv run alembic upgrade head
uv run python -m app.db.seed
uv run uvicorn app.main:app --reload --port 8000
```

Run backend checks & tests:
```bash
cd backend
uv run ruff check app tests
uv run ruff format --check app tests
uv run mypy app
uv run pytest --cov=app --cov-report=term-missing
```

### Frontend (Node 22 + Vite)

```bash
cd frontend
npm install
npm run dev
```

Run frontend checks & tests:
```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

Run Playwright E2E (against running stack at `http://localhost:3000`):
```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

---

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `APP_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `APP_NAME` | Application display name | `Event Ticket Booking System` |
| `LOG_LEVEL` | Logging verbosity | `INFO` |
| `DATABASE_URL` | Primary PostgreSQL connection URI | `postgresql+psycopg://booking:booking_dev_password@localhost:5432/booking_db` |
| `TEST_DATABASE_URL` | Test PostgreSQL connection URI | `postgresql+psycopg://booking:booking_dev_password@localhost:5433/booking_test_db` |
| `JWT_SECRET` | Signing secret for JWTs (change in production) | `change-me` |
| `JWT_ALGORITHM` | JWT signing algorithm | `HS256` |
| `JWT_EXPIRE_MINUTES` | Access token lifetime in minutes | `60` |
| `ADMIN_NAME` | Seeded admin display name | `Admin User` |
| `ADMIN_EMAIL` | Seeded admin email | `admin@example.com` |
| `ADMIN_PASSWORD` | Seeded admin password | `ChangeMe123!` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:5173,http://localhost:3000` |
| `VITE_API_BASE_URL` | Base API URL for frontend (`http://localhost:8000` or `/api`) | `http://localhost:8000` |
| `RAZORPAY_KEY_ID` | Razorpay API key ID (omit locally to enable simulated sandbox mode) | `""` |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret for Orders API & Checkout HMAC verification | `""` |
| `RAZORPAY_WEBHOOK_SECRET` | Secret used to verify `X-Razorpay-Signature` on `/api/payments/razorpay/webhook` | `""` |
| `RAZORPAY_CURRENCY` | Currency passed to Razorpay Orders API (`INR` / `USD`) | `INR` |
| `PAYMENT_HOLD_MINUTES` | Minutes a seat hold remains active in `PENDING_PAYMENT` before expiry | `10` |

---

## API Summary & Error Contract

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness probe |
| `GET` | `/ready` | Public | Readiness probe (`SELECT 1` on PostgreSQL) |
| `GET` | `/metrics` | Public | Prometheus-compatible request counters & latency |
| `POST` | `/api/auth/register` | Public | Register user (`USER` role enforced server-side) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT access token |
| `GET` | `/api/auth/me` | User | Current authenticated caller identity |
| `GET` | `/api/events` | User | List upcoming events (paginated) |
| `GET` | `/api/events/search` | User | Search & filter events (`q`, `venue`, `category`, date/price ranges, `sort`) |
| `GET` | `/api/events/{id}` | User | Event detail with `status_hint` (`AVAILABLE`, `SOLD_OUT`, `STARTED`) |
| `POST` | `/api/events` | Admin | Create event |
| `PUT` | `/api/events/{id}` | Admin | Update event (checks unique code & capacity >= sold) |
| `DELETE` | `/api/events/{id}` | Admin | Delete event (rejected with `409` if bookings exist) |
| `POST` | `/api/events/{id}/add-seats` | Admin | Atomically add seats to `total_seats` and `seats_available` |
| `POST` | `/api/events/{id}/book` | User | Book whole number `>= 1` tickets atomically |
| `POST` | `/api/payments/razorpay/create-order` | User | Atomically hold seats (`PENDING_PAYMENT`) & create Razorpay order (`Idempotency-Key` supported) |
| `POST` | `/api/payments/razorpay/verify` | User | Verify Razorpay HMAC-SHA256 signature & promote booking to `CONFIRMED` |
| `POST` | `/api/payments/razorpay/cancel-order` | User | Cancel a `PENDING_PAYMENT` order & atomically release held seats |
| `POST` | `/api/payments/razorpay/demo-authorize` | User | Simulated sandbox helper (active only when Razorpay keys are omitted) |
| `POST` | `/api/payments/razorpay/webhook` | Webhook | Verify `X-Razorpay-Signature` (`payment.captured` / `payment.failed`) idempotently |
| `GET` | `/api/bookings/me` | User | Paginated caller bookings (confirmed & cancelled) |
| `POST` | `/api/bookings/{id}/cancel` | User (owner) | Cancel confirmed booking before start and return seats |

All errors return one consistent shape:
```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats available", "details": {} } }
```

---

## Business Rules Coverage

| Rule | Description | Named Tests |
|---|---|---|
| **BR1** | Unique event code across create & update (case-insensitive) | `test_create_event_initializes_seats_and_enforces_br1_unique_code`, `test_update_event_checks_br1_and_capacity_against_sold_seats`, `test_events_crud_br1_search_and_add_seats_against_postgres` |
| **BR2** | Tickets integer `>= 1` and `<= seats_available`; failure leaves seats unchanged | `test_validate_booking_request_enforces_br2_and_br3`, `test_book_tickets_rejects_invalid_qty_insufficient_seats_and_past_event`, `test_20_concurrent_buyers_for_5_seats_never_oversells` |
| **BR3** | Past events cannot be booked | `test_validate_booking_request_enforces_br2_and_br3`, `test_book_tickets_rejects_invalid_qty_insufficient_seats_and_past_event` |
| **BR4** | Booking persists user, event, tickets, `unit_price` snapshot, `total_price`, `booked_at`, `status` | `test_calculate_total_price_uses_exact_decimal_multiplication`, `test_book_tickets_decrements_seats_and_stores_price_snapshot`, `test_booking_price_snapshot_and_cancel_flow_against_postgres` |
| **BR5** | Cancel: owner only, before start, marks `CANCELLED`, returns seats, never twice | `test_validate_cancellation_enforces_br5_owner_status_and_start_time`, `test_cancel_booking_returns_seats_once_and_enforces_owner_and_start_time`, `test_concurrent_cancellations_refund_seats_only_once` |

---

## Design Decisions

- **Atomic Seat Guard**: Booking executes a single guarded `UPDATE events SET seats_available = seats_available - :n WHERE id = :id AND seats_available >= :n AND starts_at > :now` backed by PostgreSQL `CHECK` constraints, preventing overselling under parallel load.
- **Row-Locked Cancellation**: Cancellation acquires `SELECT ... FOR UPDATE` on both the booking and event rows so concurrent cancel requests cannot refund seats twice.
- **Event Deletion Protection**: Deleting an event with existing bookings returns `409 Conflict` rather than orphaning or cascading over financial history.
- **Exact Money & UTC Time**: Backend stores prices as `NUMERIC` / `Decimal` serialized as 2-decimal strings in JSON; frontend multiplies using integer minor units (cents). All datetimes are stored in UTC ISO-8601 and formatted in the user's locale in the browser.
- **Auth Token Persistence Trade-off**: The SPA keeps the JWT in React memory with `sessionStorage` fallback so page refreshes stay authenticated without persisting tokens across browser restarts; an `httpOnly` refresh cookie is a clean Phase 2 hardening option.
- **Razorpay Dual-Mode Gateway & Seat Holds**: `create-order` enforces `Idempotency-Key` and atomically decrements seats into `PENDING_PAYMENT` (`PAYMENT_HOLD_MINUTES` TTL) before verifying the HMAC-SHA256 signature (`order_id|payment_id`). When `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` are unset, a local `SimulatedRazorpayGateway` exercises the exact same signature verification and frontend checkout flow out of the box.

---

## Screenshots

UI pages implemented and verified via Vitest + RTL + MSW and ready for browser capture when running `docker compose up`:
- `/login` & `/register` — Auth forms with Zod inline validation and API error alerts
- `/` — Responsive Upcoming Events grid with search bar, category chips, price/date filters, pagination, and dark-mode toggle
- `/events/:id` — Event detail with quantity stepper, live total price, disabled `Sold Out`/`Event Started` states, and booking confirmation toast
- `/bookings` — My Bookings list with `CONFIRMED`/`CANCELLED` badges and accessible Cancel confirmation modal
- `/admin/events` — Admin-only table with Create/Edit Event modal, Add Seats modal, and Delete confirmation

---

## Test Report

Latest verified runs (commit `ba52d12`):

- **GitHub Actions CI (PostgreSQL 16 + Full Suite)**: [Run #48607261409](https://github.com/ankitraj111/Event-Ticket-Booking-System-Architecture/actions/runs/48607261409) — **PASSED** (`Backend (Lint, Type-check, Test, Audit)` and `Frontend (Lint, Type-check, Test, Build, Audit)` both `success`).

### Backend (`cd backend && uv run pytest --cov=app --cov-report=term-missing`)
- **Unit tests**: **39 passed** (`0` failures)
- **PostgreSQL integration & concurrency tests**: **7 tests** ([test_auth_integration.py](backend/tests/integration/test_auth_integration.py), [test_events_integration.py](backend/tests/integration/test_events_integration.py), [test_bookings_integration.py](backend/tests/integration/test_bookings_integration.py), [test_booking_concurrency.py](backend/tests/concurrency/test_booking_concurrency.py)) — **passed in GitHub Actions CI** against `postgres:16-alpine` (`CI=true`), skipped locally when PostgreSQL is unavailable.
- **Coverage on core domain/application/API layers**:
  - `app/modules/auth/domain.py`, `service.py`, `router.py`, `ports.py`: **100%**
  - `app/modules/events/domain.py`, `ports.py`, `router.py`: **100%**; `service.py`, `filters.py`: **98%**
  - `app/modules/bookings/ports.py`, `router.py`, `schemas.py`: **100%**; `domain.py`: **99%**; `service.py`: **97%**
  - Total backend coverage (unit suite only, before Postgres integration run): **81%**
- **Static checks**: `ruff check`, `ruff format --check`, `mypy --strict`, `pip-audit` — all passed.

### Frontend (`cd frontend && npm test && npm run build`)
- **Vitest + React Testing Library + MSW**: **5 test files, 10 tests passed**
- **Static & build checks**: `eslint .` (`0` errors, `0` warnings), `tsc --noEmit` (`0` errors), `vite build` (`dist/` built), `npm audit --omit=dev --audit-level=high` (`0` vulnerabilities).
- **End-to-End**: Playwright spec defined in [frontend/e2e/booking-flow.spec.ts](frontend/e2e/booking-flow.spec.ts).

---

## My AI Usage

- **Tools used**: Antigravity (AI coding assistant).
- **How they were used**:
  - Scaffolded the monorepo, Docker Compose, GitHub Actions CI, and Alembic setup.
  - Followed Red-Green-Refactor TDD commits across Auth, Events, Bookings, and Observability (`test:` failing tests committed before `feat:` implementations).
  - Generated React + TypeScript + Tailwind UI components and MSW-backed component tests.
- **Reflection**:
  - Strict Red-Green-Refactor commits and an injectable `Clock` kept domain logic deterministic and decoupled from infrastructure.
  - Testing against real PostgreSQL concurrency (`ThreadPoolExecutor` + `Barrier`) and checking case-sensitive vs. case-insensitive filesystem behavior (`useAuth.ts` vs `AuthContext.tsx` on macOS) caught subtle issues early that unit fakes alone wouldn't surface.
  - Raw unedited AI session exports belong in [`prompts/`](./prompts).
