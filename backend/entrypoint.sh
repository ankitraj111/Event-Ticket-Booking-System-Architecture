#!/usr/bin/env sh
set -eu

uv run --no-dev alembic upgrade head
uv run --no-dev python -m app.db.seed
exec uv run --no-dev uvicorn app.main:app --host 0.0.0.0 --port 8000
