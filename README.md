# Event Ticket Booking System

A full-stack Event Ticket Booking platform built with **FastAPI**, **PostgreSQL 16**, and **React 18 + TypeScript + Tailwind CSS**, following clean layered architecture and strict Test-Driven Development (Red-Green-Refactor).

---

## Architecture Overview

- **Backend (`backend/`)**: Modular monolith (`auth`, `events`, `bookings`) layered into Presentation (routers/schemas), Application (services), Domain (entities/rules), and Infrastructure (repositories/SQLAlchemy/clock/security).
- **Frontend (`frontend/`)**: React 18 + Vite + TypeScript SPA using TanStack Query, React Router, React Hook Form + Zod, and Tailwind CSS.
- **Database**: PostgreSQL 16 with ACID transactions, row locks (`SELECT ... FOR UPDATE`), atomic guarded seat updates, `NUMERIC` money types, and UTC timestamps.

---

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` if customizing values:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, backend API, and frontend SPA:
   ```bash
   docker compose up --build
   ```
3. Access:
   - Frontend SPA: `http://localhost:3000`
   - Backend API & OpenAPI Docs: `http://localhost:8000/docs`
   - Health Check: `http://localhost:8000/health`

---

## Local Development Setup

### Backend (Python 3.12 + uv)

```bash
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --reload --port 8000
```

Run backend checks & tests:
```bash
cd backend
uv run ruff check app tests
uv run ruff format --check app tests
uv run mypy app
uv run pytest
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

---

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `APP_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `APP_NAME` | Application display name | `Event Ticket Booking System` |
| `LOG_LEVEL` | Logging verbosity | `INFO` |
| `DATABASE_URL` | Primary PostgreSQL connection URI | `postgresql+psycopg://booking:booking_dev_password@localhost:5432/booking_db` |
| `TEST_DATABASE_URL` | Test PostgreSQL connection URI | `postgresql+psycopg://booking:booking_dev_password@localhost:5433/booking_test_db` |
| `JWT_SECRET` | Signing secret for JWTs (keep secret in production) | `change-me` |
| `JWT_ALGORITHM` | JWT signing algorithm | `HS256` |
| `JWT_EXPIRE_MINUTES` | Access token lifetime in minutes | `60` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:5173,http://localhost:3000` |
| `VITE_API_BASE_URL` | Base API URL for frontend | `http://localhost:8000` |

---

## API Summary

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness health check |
| `POST` | `/api/auth/register` | Public | Register user (`USER` role) |
| `POST` | `/api/auth/login` | Public | Obtain JWT access token |
| `GET` | `/api/auth/me` | User | Current authenticated user identity |
| `GET` | `/api/events` | User | List upcoming events *(Phase 2)* |
| `GET` | `/api/events/search` | User | Search & filter events *(Phase 2)* |
| `GET` | `/api/events/{id}` | User | Event details *(Phase 2)* |
| `POST` | `/api/events` | Admin | Create event *(Phase 2)* |
| `PUT` | `/api/events/{id}` | Admin | Update event *(Phase 2)* |
| `DELETE` | `/api/events/{id}` | Admin | Delete event *(Phase 2)* |
| `POST` | `/api/events/{id}/add-seats` | Admin | Increase seat capacity *(Phase 2)* |
| `POST` | `/api/events/{id}/book` | User | Book tickets *(Phase 3)* |
| `GET` | `/api/bookings/me` | User | List caller's bookings *(Phase 3)* |
| `POST` | `/api/bookings/{id}/cancel` | User (owner) | Cancel booking & return seats *(Phase 3)* |

---

## Design Decisions

- **Atomic Seat Reservation**: Ticket booking uses a guarded `UPDATE` (`seats_available >= n AND starts_at > now`) backed by PostgreSQL `CHECK` constraints to prevent overselling under concurrency.
- **Event Deletion Protection**: Deleting an event with existing confirmed bookings returns `409 Conflict` rather than silently orphaning financial records.
- **Money & Time Representation**: Prices use `NUMERIC` / `Decimal` (never `float`); timestamps are stored in UTC and formatted in the user's locale in the browser.
- **Role Enforcement**: `USER` is assigned server-side on registration; admin routes enforce role checks on the server.

---

## Screenshots

*(To be added in Phase 6 after frontend completion.)*

---

## Test Report

*(To be updated with CI coverage and test results as phases complete.)*

---

## My AI Usage

- **Tools used**: Antigravity
- **How they were used**: Project scaffolding, architecture setup, and TDD implementation assistance. Unedited session transcripts are stored in [`prompts/`](./prompts).
- **Reflection**: *(To be completed at release.)*
