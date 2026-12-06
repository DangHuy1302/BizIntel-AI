import os
from contextlib import contextmanager

from sqlalchemy import (
    CHAR, Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey,
    ForeignKeyConstraint, Index, Integer, MetaData, Numeric, SmallInteger,
    String, Table, Uuid, create_engine, func,
)
from sqlalchemy.engine import URL, Engine

metadata = MetaData()
datasets = Table(
    "datasets", metadata,
    Column("id", Uuid, primary_key=True),
    Column("content_sha256", CHAR(64), unique=True, nullable=False),
    Column("original_name", String(255), nullable=False),
    Column("source_format", String(4), nullable=False),
    Column("file_size_bytes", Integer, nullable=False),
    Column("imported_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("min_order_date", Date, nullable=False),
    Column("max_order_date", Date, nullable=False),
    Column("row_count", Integer, nullable=False),
    Column("skipped_blank_rows", Integer, nullable=False),
    Column("duplicate_rows", Integer, nullable=False),
    Column("missing_category_rows", Integer, nullable=False),
    CheckConstraint("content_sha256 ~ '^[0-9a-f]{64}$'", name="valid_sha256"),
    CheckConstraint("source_format IN ('csv', 'xlsx')", name="valid_source_format"),
    CheckConstraint("file_size_bytes BETWEEN 1 AND 10485760", name="valid_file_size"),
    CheckConstraint("min_order_date >= '1901-01-01' AND max_order_date <= '2099-12-31' "
                    "AND min_order_date <= max_order_date", name="valid_dataset_dates"),
    CheckConstraint("row_count BETWEEN 1 AND 50000 AND duplicate_rows >= 0 "
                    "AND skipped_blank_rows >= 0 AND missing_category_rows BETWEEN 0 AND row_count "
                    "AND row_count + duplicate_rows + skipped_blank_rows <= 50000", name="valid_row_counts"),
)
customers = Table(
    "customers", metadata,
    Column("dataset_id", Uuid, ForeignKey("datasets.id"), primary_key=True),
    Column("customer_id", String(64), primary_key=True),
)
products = Table(
    "products", metadata,
    Column("dataset_id", Uuid, ForeignKey("datasets.id"), primary_key=True),
    Column("product_id", String(64), primary_key=True),
    Column("product_name", String(128), nullable=False),
    Column("category", String(128)),
    CheckConstraint("length(product_name) > 0", name="nonempty_product_name"),
)
orders = Table(
    "sales_orders", metadata,
    Column("dataset_id", Uuid, primary_key=True),
    Column("order_id", String(64), primary_key=True),
    Column("customer_id", String(64), nullable=False),
    Column("order_date", Date, nullable=False),
    ForeignKeyConstraint(["dataset_id", "customer_id"], ["customers.dataset_id", "customers.customer_id"]),
    CheckConstraint("order_date BETWEEN '1901-01-01' AND '2099-12-31'", name="valid_order_date"),
)
lines = Table(
    "sales_lines", metadata,
    Column("dataset_id", Uuid, primary_key=True),
    Column("order_id", String(64), primary_key=True),
    Column("line_id", String(64), primary_key=True),
    Column("product_id", String(64), nullable=False),
    Column("quantity", Integer, nullable=False),
    Column("unit_price", Numeric(9, 0), nullable=False),
    Column("unit_cost", Numeric(9, 0), nullable=False),
    ForeignKeyConstraint(["dataset_id", "order_id"], ["sales_orders.dataset_id", "sales_orders.order_id"]),
    ForeignKeyConstraint(["dataset_id", "product_id"], ["products.dataset_id", "products.product_id"]),
    CheckConstraint("quantity BETWEEN 1 AND 1000000", name="valid_quantity"),
    CheckConstraint("unit_price BETWEEN 0 AND 999999999 AND unit_cost BETWEEN 0 AND 999999999",
                    name="valid_line_amounts"),
)
settings = Table(
    "app_settings", metadata,
    Column("id", SmallInteger, primary_key=True, autoincrement=False),
    Column("default_locale", String(2), nullable=False),
    Column("gemini_enabled", Boolean, nullable=False),
    CheckConstraint("id = 1", name="singleton_settings"),
    CheckConstraint("default_locale IN ('vi', 'en')", name="valid_locale"),
)
Index("ix_datasets_recent", datasets.c.imported_at.desc(), datasets.c.id.desc())
Index("ix_orders_date", orders.c.dataset_id, orders.c.order_date)
Index("ix_orders_customer_date", orders.c.dataset_id, orders.c.customer_id, orders.c.order_date)
Index("ix_lines_product", lines.c.dataset_id, lines.c.product_id)


def database_url(*, migration=False):
    return URL.create(
        "postgresql+psycopg",
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "5432")),
        database=os.getenv("DB_NAME", "bizintel"),
        username=os.getenv("MIGRATION_DB_USER" if migration else "DB_USER"),
        password=os.getenv("MIGRATION_DB_PASSWORD" if migration else "DB_PASSWORD"),
    )


engine = create_engine(
    database_url(), pool_pre_ping=True, pool_timeout=5,
    connect_args={"connect_timeout": 3, "options": "-c timezone=UTC -c statement_timeout=30000"},
    hide_parameters=True,
)


@contextmanager
def analytics_connection(database: Engine):
    with database.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        # Keep queries responsive before statistics include newly imported snapshots.
        # Costs based on stale dataset distributions can favor a repeated large inner scan.
        connection.exec_driver_sql("SET LOCAL plan_cache_mode = force_custom_plan")
        connection.exec_driver_sql("SET LOCAL enable_nestloop = off")
        yield connection
