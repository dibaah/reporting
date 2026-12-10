"""Rename the three report types to their business names.

Revision ID: 0005
Revises: 0004
"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

NAMES = {
    "12H": "CTEP Daily Report",
    "Biweekly": "Abnormal Event Report",
    "Monthly": "PMR Report",
}


def upgrade() -> None:
    for old, new in NAMES.items():
        op.execute(f"UPDATE report.report_types SET name = '{new}' WHERE name = '{old}'")


def downgrade() -> None:
    for old, new in NAMES.items():
        op.execute(f"UPDATE report.report_types SET name = '{old}' WHERE name = '{new}'")