"""Initial PostgreSQL schema for datasets and settings."""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "datasets",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("content_sha256", sa.CHAR(64), nullable=False, unique=True),
        sa.Column("original_name", sa.String(255), nullable=False),
        sa.Column("source_format", sa.String(4), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("min_order_date", sa.Date(), nullable=False),
        sa.Column("max_order_date", sa.Date(), nullable=False),
        sa.Column("row_count", sa.Integer(), nullable=False),
        sa.Column("skipped_blank_rows", sa.Integer(), nullable=False),
        sa.Column("duplicate_rows", sa.Integer(), nullable=False),
        sa.Column("missing_category_rows", sa.Integer(), nullable=False),
        sa.CheckConstraint("content_sha256 ~ '^[0-9a-f]{64}$'", name="valid_sha256"),
        sa.CheckConstraint("source_format IN ('csv', 'xlsx')", name="valid_source_format"),
        sa.CheckConstraint("file_size_bytes BETWEEN 1 AND 10485760", name="valid_file_size"),
        sa.CheckConstraint("min_order_date >= '1901-01-01' AND max_order_date <= '2099-12-31' "
                           "AND min_order_date <= max_order_date", name="valid_dataset_dates"),
        sa.CheckConstraint("row_count BETWEEN 1 AND 50000 AND duplicate_rows >= 0 "
                           "AND skipped_blank_rows >= 0 AND missing_category_rows BETWEEN 0 AND row_count "
                           "AND row_count + duplicate_rows + skipped_blank_rows <= 50000", name="valid_row_counts"),
    )
    op.create_index("ix_datasets_recent", "datasets", [sa.text("imported_at DESC"), sa.text("id DESC")])
    op.create_table(
        "customers",
        sa.Column("dataset_id", sa.Uuid(), sa.ForeignKey("datasets.id"), primary_key=True),
        sa.Column("customer_id", sa.String(64), primary_key=True),
    )
    op.create_table(
        "products",
        sa.Column("dataset_id", sa.Uuid(), sa.ForeignKey("datasets.id"), primary_key=True),
        sa.Column("product_id", sa.String(64), primary_key=True),
        sa.Column("product_name", sa.String(128), nullable=False),
        sa.Column("category", sa.String(128)),
        sa.CheckConstraint("length(product_name) > 0", name="nonempty_product_name"),
    )
    op.create_table(
        "sales_orders",
        sa.Column("dataset_id", sa.Uuid(), primary_key=True),
        sa.Column("order_id", sa.String(64), primary_key=True),
        sa.Column("customer_id", sa.String(64), nullable=False),
        sa.Column("order_date", sa.Date(), nullable=False),
        sa.ForeignKeyConstraint(["dataset_id", "customer_id"], ["customers.dataset_id", "customers.customer_id"]),
        sa.CheckConstraint("order_date BETWEEN '1901-01-01' AND '2099-12-31'", name="valid_order_date"),
    )
    op.create_index("ix_orders_date", "sales_orders", ["dataset_id", "order_date"])
    op.create_index("ix_orders_customer_date", "sales_orders", ["dataset_id", "customer_id", "order_date"])
    op.create_table(
        "sales_lines",
        sa.Column("dataset_id", sa.Uuid(), primary_key=True),
        sa.Column("order_id", sa.String(64), primary_key=True),
        sa.Column("line_id", sa.String(64), primary_key=True),
        sa.Column("product_id", sa.String(64), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price", sa.Numeric(9, 0), nullable=False),
        sa.Column("unit_cost", sa.Numeric(9, 0), nullable=False),
        sa.ForeignKeyConstraint(["dataset_id", "order_id"], ["sales_orders.dataset_id", "sales_orders.order_id"]),
        sa.ForeignKeyConstraint(["dataset_id", "product_id"], ["products.dataset_id", "products.product_id"]),
        sa.CheckConstraint("quantity BETWEEN 1 AND 1000000", name="valid_quantity"),
        sa.CheckConstraint("unit_price BETWEEN 0 AND 999999999 AND unit_cost BETWEEN 0 AND 999999999",
                           name="valid_line_amounts"),
    )
    op.create_index("ix_lines_product", "sales_lines", ["dataset_id", "product_id"])
    app_settings = op.create_table(
        "app_settings",
        sa.Column("id", sa.SmallInteger(), primary_key=True, autoincrement=False),
        sa.Column("default_locale", sa.String(2), nullable=False),
        sa.Column("gemini_enabled", sa.Boolean(), nullable=False),
        sa.CheckConstraint("id = 1", name="singleton_settings"),
        sa.CheckConstraint("default_locale IN ('vi', 'en')", name="valid_locale"),
    )
    op.bulk_insert(app_settings, [{"id": 1, "default_locale": "vi", "gemini_enabled": False}])


def downgrade():
    for table in ("app_settings", "sales_lines", "sales_orders", "products", "customers", "datasets"):
        op.drop_table(table)
