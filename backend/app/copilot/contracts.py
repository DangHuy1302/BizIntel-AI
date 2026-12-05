from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

from app.schemas import Scope, SalesMetric

Locale = Literal["vi", "en"]
Mode = Literal["local", "gemini"]
ClarificationReason = Literal["scope_mismatch", "ambiguous", "unsupported"]
FallbackReason = Literal[
    "gemini_disabled", "gemini_unconfigured", "gemini_quota", "gemini_timeout",
    "gemini_unavailable", "invalid_tool_call", "invalid_structured_output",
]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class EmptyArguments(StrictModel):
    pass


class TrendArguments(StrictModel):
    group_by: Literal["day", "month"]


class BreakdownArguments(StrictModel):
    group_by: Literal["product", "category"]
    metric: SalesMetric
    limit: int = Field(ge=1, le=10)


class OverviewQuery(StrictModel):
    name: Literal["get_overview"]
    arguments: EmptyArguments


class TrendQuery(StrictModel):
    name: Literal["get_sales_trend"]
    arguments: TrendArguments


class BreakdownQuery(StrictModel):
    name: Literal["get_sales_breakdown"]
    arguments: BreakdownArguments


class CustomersQuery(StrictModel):
    name: Literal["get_customer_summary"]
    arguments: EmptyArguments


ToolQuery = Annotated[OverviewQuery | TrendQuery | BreakdownQuery | CustomersQuery, Field(discriminator="name")]
TOOL_ARGUMENTS = {
    "get_overview": EmptyArguments,
    "get_sales_trend": TrendArguments,
    "get_sales_breakdown": BreakdownArguments,
    "get_customer_summary": EmptyArguments,
}


class ClarificationArguments(StrictModel):
    reason: ClarificationReason


class ClarificationQuery(StrictModel):
    name: Literal["request_clarification"]
    arguments: ClarificationArguments


PlannerQuery = Annotated[
    OverviewQuery | TrendQuery | BreakdownQuery | CustomersQuery | ClarificationQuery, Field(discriminator="name")
]
PLANNER_QUERY = TypeAdapter(PlannerQuery)


class CopilotRequest(StrictModel):
    question: str | None = Field(default=None, min_length=1, max_length=500)
    query: ToolQuery | None = None
    mode: Mode = "local"
    locale: Locale | None = None
    start: str | None = Field(default=None, alias="from", max_length=10)
    end: str | None = Field(default=None, alias="to", max_length=10)

    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def one_input(self) -> Self:
        if (self.question is None) == (self.query is None):
            raise ValueError("Provide exactly one input.")
        if self.query is not None and self.mode != "local":
            raise ValueError("Structured queries use local mode.")
        return self


MetricName = Literal[
    "revenue", "gross_profit", "orders", "customers", "gross_margin_pct", "revenue_growth_pct",
    "new_customers", "returning_customers", "repeat_customers", "returning_rate_pct",
    "repeat_rate_pct", "average_customer_revenue",
]


class MetricEvidence(StrictModel):
    id: str
    kind: Literal["metric"] = "metric"
    metric: MetricName
    period: Literal["current", "comparison"]
    value: str | int | None
    unit: Literal["VND", "count", "percent"]


class TimeEvidence(StrictModel):
    id: str
    kind: Literal["time_bucket"] = "time_bucket"
    group_by: Literal["day", "month"]
    group_key: str
    revenue: str
    gross_profit: str


class RankedEvidence(StrictModel):
    id: str
    kind: Literal["ranked_group"] = "ranked_group"
    group_by: Literal["product", "category"]
    group_key: str | None
    label: str | None
    rank: int
    revenue: str
    gross_profit: str


Evidence = Annotated[MetricEvidence | TimeEvidence | RankedEvidence, Field(discriminator="kind")]
Template = Literal["overview", "comparison", "trend", "ranking", "customers"]


class Section(StrictModel):
    template_id: Template
    evidence_ids: list[Annotated[str, Field(pattern=r"^e[1-9][0-9]?$")]] = Field(min_length=1, max_length=12)


class Presentation(StrictModel):
    sections: list[Section] = Field(min_length=1, max_length=3)


class CopilotResult(BaseModel):
    status: Literal["answered", "no_data", "clarification"]
    mode: Mode
    locale: Locale
    scope: Scope
    answer: str
    evidence: list[Evidence]
    fallback_reason: FallbackReason | None
