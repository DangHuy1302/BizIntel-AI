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


class Metrics(BaseModel):
    revenue: str
    gross_profit: str
    orders: int
    customers: int
    gross_margin_pct: str | None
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


class Overview(BaseModel):
    scope: Scope
    metrics: Metrics
    comparison: Comparison
    revenue_growth_pct: str | None
    series: list[DailyPoint]
