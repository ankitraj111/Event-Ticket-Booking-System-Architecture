.PHONY: up down lint test test-backend test-frontend build

up:
	docker compose up --build

down:
	docker compose down -v

lint:
	cd backend && uv run ruff check app tests && uv run ruff format --check app tests && uv run mypy app
	cd frontend && npm run lint && npm run typecheck

test-backend:
	cd backend && uv run pytest --cov=app --cov-report=term-missing

test-frontend:
	cd frontend && npm test

test: test-backend test-frontend

build:
	cd frontend && npm run build
