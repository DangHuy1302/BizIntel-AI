from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class Dataset(BaseModel):
    id: UUID
    original_name: str
    source_format: Literal["csv", "xlsx"]
    file_size_bytes: int
    imported_at: datetime
    min_order_date: date
    max_order_date: date
    row_count: int
    skipped_blank_rows: int
    duplicate_rows: int
    missing_category_rows: int


class DatasetPage(BaseModel):
    items: list[Dataset]
    total: int
    limit: int
    offset: int


class ImportResult(BaseModel):
    dataset: Dataset
    reused: bool


class SalesTotals(BaseModel):
    revenue: str
    gross_profit: str
    orders: int
    gross_margin_pct: str | None


class Metrics(SalesTotals):
    customers: int
    new_customers: int
    returning_customers: int
    repeat_customers: int
    repeat_rate_pct: str | None


class Period(BaseModel):
    from_date: date = Field(alias="from")
    to: date
    has_data: bool


class Scope(Period):
    dataset_id: UUID
    source_name: str
    currency: Literal["VND"]


class Comparison(Period):
    metrics: Metrics


class DailyPoint(BaseModel):
    date: date
    revenue: str
    gross_profit: str


class ReportSummary(BaseModel):
    scope: Scope
    metrics: Metrics
    comparison: Comparison
    revenue_growth_pct: str | None


class Overview(ReportSummary):
    series: list[DailyPoint]


SalesGroup = Literal["day", "month", "product", "category"]
SalesMetric = Literal["revenue", "gross_profit"]


class SalesMetrics(SalesTotals):
    average_order_value: str | None


class SalesComparison(Period):
    metrics: SalesMetrics


class Pagination(BaseModel):
    total: int
    limit: int
    offset: int


class SalesItem(BaseModel):
    group_key: str | None
    label: str | None
    revenue: str
    gross_profit: str


class SalesAnalytics(BaseModel):
    scope: Scope
    group_by: SalesGroup
    metric: SalesMetric
    metrics: SalesMetrics
    comparison: SalesComparison
    revenue_growth_pct: str | None
    items: list[SalesItem]
    pagination: Pagination | None


class CustomerPoint(BaseModel):
    date: date
    new_customers: int
    returning_customers: int


class FrequencyItem(BaseModel):
    bucket: Literal["1", "2", "3", "4+"]
    customers: int


class CustomerItem(BaseModel):
    customer_id: str
    revenue: str
    orders: int
    first_order_date: date
    last_order_date: date
    segment: Literal["new", "returning"]


class CustomerAnalytics(BaseModel):
    scope: Scope
    customers: int
    new_customers: int
    returning_customers: int
    repeat_customers: int
    repeat_rate_pct: str | None
    returning_rate_pct: str | None
    average_customer_revenue: str | None
    series: list[CustomerPoint]
    frequency: list[FrequencyItem]
    items: list[CustomerItem]
    pagination: Pagination
