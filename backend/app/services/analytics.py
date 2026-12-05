from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import and_, func, select

from app.db import lines, orders, products
from app.errors import ApiError
from app.services.imports import ISO_DATE, MAX_DATE, MIN_DATE

DAY = timedelta(days=1)
LINE_REVENUE = lines.c.quantity * lines.c.unit_price
LINE_PROFIT = lines.c.quantity * (lines.c.unit_price - lines.c.unit_cost)


def get_period(dataset, start, end):
    if start is None and end is None:
        return max(dataset["min_order_date"], dataset["max_order_date"] - 29 * DAY), dataset["max_order_date"] + DAY
    try:
        if not all(value and ISO_DATE.fullmatch(value) for value in (start, end)):
            raise ValueError
        first, last = date.fromisoformat(start), date.fromisoformat(end)
        if MIN_DATE <= first < last <= MAX_DATE + DAY and (last - first).days <= 366:
            return first, last
    except ValueError:
        pass
    raise ApiError(422, "VALIDATION_ERROR", "Provide a valid date pair spanning at most 366 days.")


def percentage(numerator, denominator):
    return ratio(numerator * 100, denominator, ".01")


def ratio(numerator, denominator, precision="1"):
    if not denominator:
        return None
    return str((Decimal(numerator) / Decimal(denominator)).quantize(Decimal(precision), ROUND_HALF_UP))


def order_scope(dataset_id, start, end):
    return and_(orders.c.dataset_id == dataset_id, orders.c.order_date >= start, orders.c.order_date < end)


def result_scope(dataset, start, end, has_data):
    return {"dataset_id": dataset["id"], "source_name": dataset["original_name"], "currency": "VND",
            "from": start, "to": end, "has_data": has_data}


def daily_amounts(connection, scope):
    query = (
        select(orders.c.order_date, func.sum(LINE_REVENUE), func.sum(LINE_PROFIT))
        .select_from(orders.join(lines)).where(scope).group_by(orders.c.order_date)
    )
    return {day: (int(revenue), int(profit)) for day, revenue, profit in connection.execute(query)}


def sales_metrics(daily, count_orders):
    revenue = sum(amount[0] for amount in daily.values())
    profit = sum(amount[1] for amount in daily.values())
    return {"revenue": str(revenue), "gross_profit": str(profit), "orders": count_orders,
            "gross_margin_pct": percentage(profit, revenue)}


def revenue_growth(current, previous, has_data):
    previous_revenue = int(previous["revenue"])
    return percentage(int(current["revenue"]) - previous_revenue, previous_revenue) if has_data else None


def period_totals(connection, dataset_id, start, end):
    scoped = orders.c.dataset_id == dataset_id
    within = and_(orders.c.order_date >= start, orders.c.order_date < end)
    daily = daily_amounts(connection, scope=and_(scoped, within))
    by_customer = (
        select(orders.c.customer_id, func.min(orders.c.order_date).label("first_order"),
               func.count().filter(within).label("order_count"))
        .where(scoped, orders.c.order_date < end)
        .group_by(orders.c.customer_id).having(func.count().filter(within) > 0)
        .subquery()
    )
    customers, count_orders, new, repeat = connection.execute(select(
        func.count(), func.coalesce(func.sum(by_customer.c.order_count), 0),
        func.count().filter(by_customer.c.first_order >= start),
        func.count().filter(by_customer.c.order_count >= 2),
    )).one()
    return daily, {
        **sales_metrics(daily, count_orders), "customers": customers,
        "new_customers": new, "returning_customers": customers - new,
        "repeat_customers": repeat, "repeat_rate_pct": percentage(repeat, customers),
    }


def overview(connection, dataset, start, end):
    start, end = get_period(dataset, start, end)
    previous_start = start - (end - start)
    daily, metrics = period_totals(connection, dataset["id"], start, end)
    previous_daily, previous = period_totals(connection, dataset["id"], previous_start, start)
    series = []
    if daily:
        for offset in range((end - start).days):
            day = start + offset * DAY
            revenue, profit = daily.get(day, (0, 0))
            series.append({"date": day, "revenue": str(revenue), "gross_profit": str(profit)})
    return {
        "scope": result_scope(dataset, start, end, bool(daily)),
        "metrics": metrics,
        "comparison": {"from": previous_start, "to": start, "has_data": bool(previous_daily), "metrics": previous},
        "revenue_growth_pct": revenue_growth(metrics, previous, bool(daily)),
        "series": series,
    }


def sales_totals(connection, dataset_id, start, end):
    scope = order_scope(dataset_id, start, end)
    daily = daily_amounts(connection, scope)
    count_orders = connection.scalar(select(func.count()).select_from(orders).where(scope)) if daily else 0
    metrics = sales_metrics(daily, count_orders)
    metrics["average_order_value"] = ratio(int(metrics["revenue"]), count_orders)
    return daily, metrics


def time_items(daily, start, end, monthly):
    if not daily:
        return []
    buckets = {}
    for offset in range((end - start).days):
        day = start + offset * DAY
        bucket = day.replace(day=1) if monthly else day
        revenue, profit = daily.get(day, (0, 0))
        total_revenue, total_profit = buckets.get(bucket, (0, 0))
        buckets[bucket] = (total_revenue + revenue, total_profit + profit)
    return [{"group_key": day.isoformat(), "label": day.isoformat(),
             "revenue": str(revenue), "gross_profit": str(profit)}
            for day, (revenue, profit) in buckets.items()]


def ranked_products(connection, scope, group_by, metric, limit, offset):
    by_product = group_by == "product"
    key = products.c.product_id if by_product else products.c.category
    label = products.c.product_name if by_product else key
    groups = (
        select(key.label("group_key"), label.label("label"),
               func.sum(LINE_REVENUE).label("revenue"), func.sum(LINE_PROFIT).label("gross_profit"))
        .select_from(orders.join(lines).join(products))
        .where(scope).group_by(key, label).subquery()
    )
    page = connection.execute(
        select(groups, func.count().over().label("total"))
        .order_by(groups.c[metric].desc(), groups.c.group_key.collate("C").asc().nulls_last())
        .limit(limit).offset(offset)
    ).mappings().all()
    total = page[0]["total"] if page else 0
    if not page and offset:
        total = connection.scalar(select(func.count()).select_from(groups))
    return (
        [{"group_key": row["group_key"], "label": row["label"],
          "revenue": str(int(row["revenue"])), "gross_profit": str(int(row["gross_profit"]))} for row in page],
        {"total": total, "limit": limit, "offset": offset},
    )


def sales(connection, dataset, start, end, *, group_by, metric, limit, offset):
    start, end = get_period(dataset, start, end)
    previous_start = start - (end - start)
    dataset_id = dataset["id"]
    daily, metrics = sales_totals(connection, dataset_id, start, end)
    previous_daily, previous = sales_totals(connection, dataset_id, previous_start, start)
    pagination = None
    if group_by in {"day", "month"}:
        items = time_items(daily, start, end, group_by == "month")
    elif daily:
        items, pagination = ranked_products(connection, order_scope(dataset_id, start, end),
                                            group_by, metric, limit, offset)
    else:
        items, pagination = [], {"total": 0, "limit": limit, "offset": offset}
    return {
        "scope": result_scope(dataset, start, end, bool(daily)),
        "metrics": metrics,
        "comparison": {"from": previous_start, "to": start, "has_data": bool(previous_daily), "metrics": previous},
        "revenue_growth_pct": revenue_growth(metrics, previous, bool(daily)),
        "group_by": group_by, "metric": metric, "items": items, "pagination": pagination,
    }
