from dataclasses import dataclass
from datetime import date

from app.copilot.contracts import (
    BreakdownQuery, CustomersQuery, Evidence, MetricEvidence, OverviewQuery, RankedEvidence, TimeEvidence,
    ToolQuery, TrendQuery,
)
from app.services import analytics

MAX_TREND_BUCKETS = 12
OVERVIEW_METRICS = ("revenue", "gross_profit", "orders", "customers", "gross_margin_pct")
CUSTOMER_METRICS = (
    "customers", "new_customers", "returning_customers", "returning_rate_pct",
    "repeat_customers", "repeat_rate_pct", "average_customer_revenue",
)
METRIC_UNITS = {
    "revenue": "VND", "gross_profit": "VND", "average_customer_revenue": "VND",
    "gross_margin_pct": "percent", "revenue_growth_pct": "percent", "returning_rate_pct": "percent",
    "repeat_rate_pct": "percent",
}


@dataclass(frozen=True, slots=True)
class EvidenceSet:
    query: ToolQuery
    items: tuple[Evidence, ...]
    comparison: tuple[date, date] | None = None
    truncated: bool = False


def metrics_for(names, values, period, offset=0):
    return tuple(
        MetricEvidence(id=f"e{offset + index}", metric=name, value=values[name],
                       period=period, unit=METRIC_UNITS.get(name, "count"))
        for index, name in enumerate(names, 1)
    )


def overview_evidence(connection, dataset, start, end, query):
    data = analytics.report_summary(connection, dataset, start.isoformat(), end.isoformat())
    current = metrics_for(
        (*OVERVIEW_METRICS, "revenue_growth_pct"),
        {**data["metrics"], "revenue_growth_pct": data["revenue_growth_pct"]}, "current",
    )
    previous = data["comparison"]
    comparison = metrics_for(OVERVIEW_METRICS, previous["metrics"], "comparison", len(current))
    return EvidenceSet(query, current + comparison, (previous["from"], previous["to"]))


def trend_evidence(connection, dataset, start, end, query):
    scope = analytics.order_scope(dataset["id"], start, end)
    group_by = query.arguments.group_by
    items = analytics.time_items(analytics.daily_amounts(connection, scope), start, end, group_by == "month")
    points = tuple(
        TimeEvidence(id=f"e{index}", group_by=group_by, group_key=item["group_key"],
                     revenue=item["revenue"], gross_profit=item["gross_profit"])
        for index, item in enumerate(items[-MAX_TREND_BUCKETS:], 1)
    )
    return EvidenceSet(query, points, truncated=len(items) > MAX_TREND_BUCKETS)


def breakdown_evidence(connection, dataset, start, end, query):
    args = query.arguments
    scope = analytics.order_scope(dataset["id"], start, end)
    items, _ = analytics.ranked_products(connection, scope, args.group_by, args.metric, args.limit, 0)
    return EvidenceSet(query, tuple(
        RankedEvidence(id=f"e{index}", group_by=args.group_by, rank=index, **item)
        for index, item in enumerate(items, 1)
    ))


def customer_evidence(connection, dataset, start, end, query):
    metrics, _ = analytics.customer_summary(connection, dataset["id"], start, end)
    return EvidenceSet(query, metrics_for(CUSTOMER_METRICS, metrics, "current"))


TOOL_REGISTRY = {
    OverviewQuery: overview_evidence,
    TrendQuery: trend_evidence,
    BreakdownQuery: breakdown_evidence,
    CustomersQuery: customer_evidence,
}


def fetch_evidence(engine, dataset, start, end, query):
    handler = TOOL_REGISTRY[type(query)]
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        return handler(connection, dataset, start, end, query)
