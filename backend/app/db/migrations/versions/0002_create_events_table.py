"""create events table

Revision ID: 0002_create_events
Revises: 0001_create_users
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_create_events"
down_revision: str | Sequence[str] | None = "0001_create_users"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    event_category = sa.Enum(
        "CONCERT",
        "CONFERENCE",
        "SPORTS",
        "THEATRE",
        "WORKSHOP",
        "OTHER",
        name="event_category",
    )
    op.create_table(
        "events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("venue", sa.String(length=150), nullable=False),
        sa.Column("category", event_category, nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ticket_price", sa.Numeric(10, 2), nullable=False),
        sa.Column("total_seats", sa.Integer(), nullable=False),
        sa.Column("seats_available", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("ticket_price >= 0", name="ck_events_ticket_price_non_negative"),
        sa.CheckConstraint("total_seats >= 0", name="ck_events_total_seats_non_negative"),
        sa.CheckConstraint(
            "seats_available >= 0 AND seats_available <= total_seats",
            name="ck_events_seats_available_bounds",
        ),
    )

    op.create_index("ix_events_code_lower", "events", [sa.text("lower(code)")], unique=True)
    op.create_index("ix_events_starts_at", "events", ["starts_at"])
    op.create_index("ix_events_category_starts_at", "events", ["category", "starts_at"])
    op.create_index("ix_events_ticket_price", "events", ["ticket_price"])
    op.create_index(
        "ix_events_name_trgm",
        "events",
        ["name"],
        postgresql_using="gin",
        postgresql_ops={"name": "gin_trgm_ops"},
    )
    op.create_index(
        "ix_events_venue_trgm",
        "events",
        ["venue"],
        postgresql_using="gin",
        postgresql_ops={"venue": "gin_trgm_ops"},
    )


def downgrade() -> None:
    op.drop_index("ix_events_venue_trgm", table_name="events")
    op.drop_index("ix_events_name_trgm", table_name="events")
    op.drop_index("ix_events_ticket_price", table_name="events")
    op.drop_index("ix_events_category_starts_at", table_name="events")
    op.drop_index("ix_events_starts_at", table_name="events")
    op.drop_index("ix_events_code_lower", table_name="events")
    op.drop_table("events")
    sa.Enum(
        "CONCERT",
        "CONFERENCE",
        "SPORTS",
        "THEATRE",
        "WORKSHOP",
        "OTHER",
        name="event_category",
    ).drop(op.get_bind(), checkfirst=True)
