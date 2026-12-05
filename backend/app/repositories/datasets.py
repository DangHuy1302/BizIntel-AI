from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.db import customers, datasets, lines, orders, products

PUBLIC_COLUMNS = [column for column in datasets.c if column.key != "content_sha256"]


def find(connection, *, dataset_id=None, content_hash=None):
    predicate = datasets.c.id == dataset_id if dataset_id is not None else datasets.c.content_sha256 == content_hash
    return connection.execute(select(*PUBLIC_COLUMNS).where(predicate)).mappings().one_or_none()


def list_datasets(connection, limit, offset):
    query = select(*PUBLIC_COLUMNS).order_by(datasets.c.imported_at.desc(), datasets.c.id.desc())
    return {
        "items": connection.execute(query.limit(limit).offset(offset)).mappings().all(),
        "total": connection.scalar(select(func.count()).select_from(datasets)),
        "limit": limit,
        "offset": offset,
    }


def create_snapshot(connection, parsed, *, content_hash, filename, source_format, size):
    rows = parsed.rows
    dataset_id = uuid4()
    statement = insert(datasets).values(
        id=dataset_id, content_sha256=content_hash, original_name=filename,
        source_format=source_format, file_size_bytes=size, row_count=len(rows),
        skipped_blank_rows=parsed.skipped_blank_rows, duplicate_rows=parsed.duplicate_rows,
        missing_category_rows=sum(row.category is None for row in rows),
        min_order_date=min(row.order_date for row in rows), max_order_date=max(row.order_date for row in rows),
    ).on_conflict_do_nothing(index_elements=[datasets.c.content_sha256]).returning(*PUBLIC_COLUMNS)
    dataset = connection.execute(statement).mappings().one_or_none()
    if dataset is None:
        return find(connection, content_hash=content_hash), True

    customer_ids = sorted({row.customer_id for row in rows})
    product_rows = {row.product_id: row for row in rows}
    order_rows = {row.order_id: row for row in rows}
    connection.execute(customers.insert(), [
        {"dataset_id": dataset_id, "customer_id": customer_id} for customer_id in customer_ids
    ])
    connection.execute(products.insert(), [
        {"dataset_id": dataset_id, "product_id": row.product_id,
         "product_name": row.product_name, "category": row.category}
        for row in product_rows.values()
    ])
    connection.execute(orders.insert(), [
        {"dataset_id": dataset_id, "order_id": row.order_id,
         "order_date": row.order_date, "customer_id": row.customer_id}
        for row in order_rows.values()
    ])
    connection.execute(lines.insert(), [
        {"dataset_id": dataset_id, "order_id": row.order_id, "line_id": row.line_id,
         "product_id": row.product_id, "quantity": row.quantity,
         "unit_price": row.unit_price, "unit_cost": row.unit_cost}
        for row in rows
    ])
    return dataset, False
