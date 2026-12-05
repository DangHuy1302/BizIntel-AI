from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import and_, func, select

from app.db import lines, orders
from app.errors import ApiError
from app.services.imports import ISO_DATE, MAX_DATE, MIN_DATE

DAY = timedelta(days=1)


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
    if not denominator:
        return None
    return str((Decimal(numerator) * 100 / Decimal(denominator)).quantize(Decimal(".01"), ROUND_HALF_UP))


def period_totals(connection, dataset_id, start, end):
    scoped = orders.c.dataset_id == dataset_id
    within = and_(orders.c.order_date >= start, orders.c.order_date < end)
    daily_query = (
        select(orders.c.order_date, func.sum(lines.c.quantity * lines.c.unit_price),
               func.sum(lines.c.quantity * (lines.c.unit_price - lines.c.unit_cost)))
        .select_from(orders.join(lines)).where(scoped, within)
        .group_by(orders.c.order_date)
    )
    daily = {day: (int(revenue), int(profit)) for day, revenue, profit in connection.execute(daily_query)}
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
    revenue = sum(value[0] for value in daily.values())
    profit = sum(value[1] for value in daily.values())
    return daily, {
        "revenue": str(revenue), "gross_profit": str(profit), "orders": count_orders,
        "customers": customers, "gross_margin_pct": percentage(profit, revenue),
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
    prev_revenue = int(previous["revenue"])
    return {
        "scope": {"dataset_id": dataset["id"], "source_name": dataset["original_name"],
                  "currency": "VND", "from": start, "to": end, "has_data": bool(daily)},
        "metrics": metrics,
        "comparison": {"from": previous_start, "to": start, "has_data": bool(previous_daily), "metrics": previous},
        "revenue_growth_pct": percentage(int(metrics["revenue"]) - prev_revenue, prev_revenue) if daily else None,
        "series": series,
    }
