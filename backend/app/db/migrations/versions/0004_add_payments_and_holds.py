"""add payments table and booking hold fields

Revision ID: 0004_add_payments_and_holds
Revises: 0003_create_bookings
Create Date: 2026-12-12
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_add_payments_and_holds"
down_revision: str | Sequence[str] | None = "0003_create_bookings"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'PENDING_PAYMENT'")
        op.execute("ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'EXPIRED'")

    op.add_column(
        "bookings",
        sa.Column("hold_expires_at", sa.DateTime(timezone=True), nullable=True),
    )

    payment_provider = sa.Enum("RAZORPAY", name="payment_provider")
    payment_status = sa.Enum("CREATED", "PAID", "FAILED", "REFUNDED", name="payment_status")
    op.create_table(
        "payments",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "booking_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("bookings.id", ondelete="RESTRICT"),
            nullable=False,
            unique=True,
        ),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("provider", payment_provider, nullable=False),
        sa.Column("provider_order_id", sa.String(length=100), nullable=False, unique=True),
        sa.Column("provider_payment_id", sa.String(length=100), nullable=True),
        sa.Column("provider_signature", sa.String(length=255), nullable=True),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(length=8), nullable=False),
        sa.Column("status", payment_status, nullable=False, server_default="CREATED"),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_payments_user_id", "payments", ["user_id"])
    op.create_index(
        "ix_payments_user_idempotency",
        "payments",
        ["user_id", "idempotency_key"],
        unique=True,
        postgresql_where=sa.text("idempotency_key IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_payments_user_idempotency", table_name="payments")
    op.drop_index("ix_payments_user_id", table_name="payments")
    op.drop_table("payments")
    sa.Enum("CREATED", "PAID", "FAILED", "REFUNDED", name="payment_status").drop(
        op.get_bind(), checkfirst=True
    )
    sa.Enum("RAZORPAY", name="payment_provider").drop(op.get_bind(), checkfirst=True)
    op.drop_column("bookings", "hold_expires_at")
