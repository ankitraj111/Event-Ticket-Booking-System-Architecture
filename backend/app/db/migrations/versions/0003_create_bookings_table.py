"""create bookings table

Revision ID: 0003_create_bookings
Revises: 0002_create_events
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_create_bookings"
down_revision: str | Sequence[str] | None = "0002_create_events"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    booking_status = sa.Enum("CONFIRMED", "CANCELLED", name="booking_status")
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "event_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("events.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("tickets", sa.Integer(), nullable=False),
        sa.Column("unit_price", sa.Numeric(10, 2), nullable=False),
        sa.Column("total_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("status", booking_status, nullable=False, server_default="CONFIRMED"),
        sa.Column("booked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("tickets >= 1", name="ck_bookings_tickets_positive"),
    )
    op.create_index(
        "ix_bookings_user_booked_at",
        "bookings",
        ["user_id", sa.text("booked_at DESC")],
    )
    op.create_index("ix_bookings_event_status", "bookings", ["event_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_bookings_event_status", table_name="bookings")
    op.drop_index("ix_bookings_user_booked_at", table_name="bookings")
    op.drop_table("bookings")
    sa.Enum("CONFIRMED", "CANCELLED", name="booking_status").drop(op.get_bind(), checkfirst=True)
