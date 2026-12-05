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
    return {"revenue": str(revenue), "gross_profit": str(profit), "orders": int(count_orders),
            "gross_margin_pct": percentage(profit, revenue)}


def revenue_growth(current, previous, has_data):
    previous_revenue = int(previous["revenue"])
    return percentage(int(current["revenue"]) - previous_revenue, previous_revenue) if has_data else None


def customer_activity(dataset_id, scope):
    period_orders = (
        select(orders.c.customer_id, func.count().label("order_count"),
               func.max(orders.c.order_date).label("last_order_date"))
        .where(scope).group_by(orders.c.customer_id)
        .subquery()
    )
    history = orders.alias("history")
    first_order = (
        select(history.c.order_date)
        .where(history.c.dataset_id == dataset_id, history.c.customer_id == period_orders.c.customer_id)
        .order_by(history.c.order_date).limit(1).scalar_subquery()
    )
    # Resolve the indexed first order once per active customer before joining daily orders.
    return (
        select(period_orders, first_order.label("first_order_date"))
        .cte("customer_activity").prefix_with("MATERIALIZED", dialect="postgresql")
    )


def customer_counts(connection, activity, start):
    frequency = activity.c.order_count
    return connection.execute(select(
        func.count().label("customers"),
        func.coalesce(func.sum(frequency), 0).label("orders"),
        func.count().filter(activity.c.first_order_date >= start).label("new_customers"),
        func.count().filter(frequency >= 2).label("repeat_customers"),
        func.count().filter(frequency == 1).label("once"),
        func.count().filter(frequency == 2).label("twice"),
        func.count().filter(frequency == 3).label("three"),
        func.count().filter(frequency >= 4).label("four_plus"),
    )).mappings().one()


def customer_metrics(counts):
    customers = counts["customers"]
    new = counts["new_customers"]
    repeat = counts["repeat_customers"]
    return {
        "customers": customers, "new_customers": new, "returning_customers": customers - new,
        "repeat_customers": repeat, "repeat_rate_pct": percentage(repeat, customers),
    }


def period_totals(connection, dataset_id, start, end):
    scope = order_scope(dataset_id, start, end)
    daily = daily_amounts(connection, scope)
    counts = customer_counts(connection, customer_activity(dataset_id, scope), start)
    return daily, {**sales_metrics(daily, counts["orders"]), **customer_metrics(counts)}


def summarize_periods(connection, dataset, start, end):
    start, end = get_period(dataset, start, end)
    previous_start = start - (end - start)
    daily, metrics = period_totals(connection, dataset["id"], start, end)
    previous_daily, previous = period_totals(connection, dataset["id"], previous_start, start)
    return {
        "scope": result_scope(dataset, start, end, bool(daily)),
        "metrics": metrics,
        "comparison": {"from": previous_start, "to": start, "has_data": bool(previous_daily), "metrics": previous},
        "revenue_growth_pct": revenue_growth(metrics, previous, bool(daily)),
    }, daily


def report_summary(connection, dataset, start, end):
    summary, _ = summarize_periods(connection, dataset, start, end)
    return summary


def overview(connection, dataset, start, end):
    summary, daily = summarize_periods(connection, dataset, start, end)
    scope = summary["scope"]
    series = []
    if daily:
        for offset in range((scope["to"] - scope["from"]).days):
            day = scope["from"] + offset * DAY
            revenue, profit = daily.get(day, (0, 0))
            series.append({"date": day, "revenue": str(revenue), "gross_profit": str(profit)})
    return {**summary, "series": series}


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


def customer_trend(connection, scope, activity, start, end):
    daily_buyer = func.count(orders.c.customer_id.distinct())
    query = (
        select(orders.c.order_date, daily_buyer.filter(activity.c.first_order_date >= start),
               daily_buyer.filter(activity.c.first_order_date < start))
        .select_from(orders.join(activity, orders.c.customer_id == activity.c.customer_id))
        .where(scope).group_by(orders.c.order_date)
    )
    buckets = {day: (new, returning) for day, new, returning in connection.execute(query)}
    series = []
    for offset in range((end - start).days):
        day = start + offset * DAY
        new, returning = buckets.get(day, (0, 0))
        series.append({"date": day, "new_customers": new, "returning_customers": returning})
    return series


def ranked_customers(connection, scope, activity, start, limit, offset):
    revenue = func.sum(LINE_REVENUE).label("revenue")
    ranking = (
        select(orders.c.customer_id, revenue)
        .select_from(orders.join(lines)).where(scope).group_by(orders.c.customer_id)
        .order_by(revenue.desc(), orders.c.customer_id.collate("C"))
        .limit(limit).offset(offset).subquery()
    )
    query = (
        select(ranking, activity.c.order_count, activity.c.first_order_date, activity.c.last_order_date)
        .select_from(ranking.join(activity, ranking.c.customer_id == activity.c.customer_id))
        .order_by(ranking.c.revenue.desc(), ranking.c.customer_id.collate("C"))
    )
    return [
        {"customer_id": row["customer_id"], "revenue": str(int(row["revenue"])), "orders": row["order_count"],
         "first_order_date": row["first_order_date"], "last_order_date": row["last_order_date"],
         "segment": "new" if row["first_order_date"] >= start else "returning"}
        for row in connection.execute(query).mappings()
    ]


def customer_summary(connection, dataset_id, start, end):
    scope = order_scope(dataset_id, start, end)
    activity = customer_activity(dataset_id, scope)
    counts = customer_counts(connection, activity, start)
    metrics = customer_metrics(counts)
    total = metrics["customers"]
    revenue = sum(value[0] for value in daily_amounts(connection, scope).values()) if total else 0
    metrics["returning_rate_pct"] = percentage(metrics["returning_customers"], total)
    metrics["average_customer_revenue"] = ratio(revenue, total)
    return metrics, counts


def customers(connection, dataset, start, end, *, limit, offset):
    start, end = get_period(dataset, start, end)
    dataset_id = dataset["id"]
    scope = order_scope(dataset_id, start, end)
    activity = customer_activity(dataset_id, scope)
    metrics, counts = customer_summary(connection, dataset_id, start, end)
    total = metrics["customers"]
    return {
        "scope": result_scope(dataset, start, end, bool(total)),
        **metrics,
        "series": customer_trend(connection, scope, activity, start, end) if total else [],
        "frequency": [{"bucket": bucket, "customers": counts[key]} for bucket, key in
                      (("1", "once"), ("2", "twice"), ("3", "three"), ("4+", "four_plus"))],
        "items": ranked_customers(connection, scope, activity, start, limit, offset) if offset < total else [],
        "pagination": {"total": total, "limit": limit, "offset": offset},
    }
