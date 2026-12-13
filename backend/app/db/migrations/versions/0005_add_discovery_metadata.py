"""add discovery metadata columns to events

Revision ID: 0005_add_discovery_metadata
Revises: 0004_add_payments_and_holds
Create Date: 2026-12-12
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_add_discovery_metadata"
down_revision: str | Sequence[str] | None = "0004_add_payments_and_holds"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "events",
        sa.Column("city", sa.String(length=100), nullable=False, server_default="Mumbai"),
    )
    op.add_column(
        "events",
        sa.Column("country", sa.String(length=100), nullable=False, server_default="India"),
    )
    op.add_column(
        "events",
        sa.Column("latitude", sa.Float(), nullable=False, server_default="19.076"),
    )
    op.add_column(
        "events",
        sa.Column("longitude", sa.Float(), nullable=False, server_default="72.8777"),
    )
    op.add_column(
        "events",
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
    )
    op.add_column(
        "events",
        sa.Column("event_type", sa.String(length=60), nullable=False, server_default=""),
    )
    op.add_column(
        "events",
        sa.Column("tags", sa.String(length=255), nullable=False, server_default=""),
    )
    op.add_column(
        "events",
        sa.Column("banner_url", sa.String(length=500), nullable=False, server_default=""),
    )
    op.add_column(
        "events",
        sa.Column(
            "organizer_name",
            sa.String(length=120),
            nullable=False,
            server_default="StagePass Live",
        ),
    )
    op.add_column(
        "events",
        sa.Column("interested_count", sa.Integer(), nullable=False, server_default="120"),
    )
    op.add_column(
        "events",
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="INR"),
    )

    op.create_index(
        "ix_events_city_starts_at",
        "events",
        [sa.text("lower(city)"), "starts_at"],
    )
    op.create_index(
        "ix_events_interested_count",
        "events",
        [sa.text("interested_count DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_events_interested_count", table_name="events")
    op.drop_index("ix_events_city_starts_at", table_name="events")
    op.drop_column("events", "currency")
    op.drop_column("events", "interested_count")
    op.drop_column("events", "organizer_name")
    op.drop_column("events", "banner_url")
    op.drop_column("events", "tags")
    op.drop_column("events", "event_type")
    op.drop_column("events", "description")
    op.drop_column("events", "longitude")
    op.drop_column("events", "latitude")
    op.drop_column("events", "country")
    op.drop_column("events", "city")
