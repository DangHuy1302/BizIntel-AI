"""Allow the app role to update its two persistent preferences."""

import os

from alembic import op

revision = "0002_app_settings_update"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def app_role():
    role = os.getenv("DB_USER", "bizintel_app")
    return op.get_context().dialect.identifier_preparer.quote_identifier(role)


def upgrade():
    op.execute(f"GRANT UPDATE (default_locale, gemini_enabled) ON TABLE app_settings TO {app_role()}")


def downgrade():
    op.execute(f"REVOKE UPDATE (default_locale, gemini_enabled) ON TABLE app_settings FROM {app_role()}")
