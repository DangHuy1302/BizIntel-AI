import csv
import re
from io import StringIO

from app.schemas import Metrics, ReportSummary

CSV_HEADER = (
    "dataset_id", "from", "to", "comparison_from", "comparison_to", "currency", "has_data",
    "comparison_has_data", "metric", "current_value", "previous_value",
)


def csv_number(value: str | int | None) -> str:
    if value is None:
        return ""
    cell = str(value)
    if re.fullmatch(r"-?[0-9]+(?:\.[0-9]{2})?", cell) is None:
        raise ValueError("Invalid numeric report value.")
    return cell


def summary_csv(report: ReportSummary) -> bytes:
    scope = report.scope
    comparison = report.comparison
    prefix = (
        scope.dataset_id, scope.from_date, scope.to, comparison.from_date, comparison.to, scope.currency,
        str(scope.has_data).lower(), str(comparison.has_data).lower(),
    )
    stream = StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(CSV_HEADER)
    for metric in Metrics.model_fields:
        writer.writerow((*prefix, metric, csv_number(getattr(report.metrics, metric)),
                         csv_number(getattr(comparison.metrics, metric))))
    writer.writerow((*prefix, "revenue_growth_pct", csv_number(report.revenue_growth_pct), ""))
    return stream.getvalue().encode("utf-8-sig")


def summary_filename(report: ReportSummary) -> str:
    scope = report.scope
    return f"bizintel-summary-{scope.dataset_id}-{scope.from_date}-{scope.to}.csv"
