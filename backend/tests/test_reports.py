import codecs
import csv
from io import StringIO

import pytest

from app.services.reports import CSV_HEADER, csv_number
from test_api import SAMPLES, live

DATES = {"from": "2025-01-04", "to": "2025-01-07"}


@pytest.mark.parametrize("value,text", [(None, ""), (0, "0"), ("-10", "-10"), ("0.00", "0.00")])
def test_csv_number_preserves_null_zero_and_negative_values(value, text):
    assert csv_number(value) == text


@pytest.mark.parametrize("value", ["=1+1", "+1", "@name", "1,2", "1\n2", "\t0"])
def test_csv_number_allows_only_numeric_cells(value):
    with pytest.raises(ValueError):
        csv_number(value)


@pytest.fixture
def dataset_path(live):
    uploaded = live.post("/datasets", files={"file": ("sales-demo.csv", (SAMPLES / "sales-demo.csv").read_bytes())})
    uploaded.raise_for_status()
    return "/datasets/" + uploaded.json()["dataset"]["id"]


def report_csv(live, path, params):
    response = live.get(path + "/reports/summary.csv", params=params)
    response.raise_for_status()
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.content.startswith(codecs.BOM_UTF8)
    reader = csv.DictReader(StringIO(response.content.decode("utf-8-sig")))
    assert tuple(reader.fieldnames) == CSV_HEADER
    rows = list(reader)
    assert len(rows) == len({row["metric"] for row in rows})
    return response, {row["metric"]: row for row in rows}


def test_preview_and_csv_match_analytics_and_copilot(live, dataset_path):
    overview = live.get(dataset_path + "/analytics/overview", params=DATES)
    preview = live.get(dataset_path + "/reports/summary", params=DATES)
    overview.raise_for_status()
    preview.raise_for_status()
    report = preview.json()
    assert report == {key: value for key, value in overview.json().items() if key != "series"}
    customers = live.get(dataset_path + "/analytics/customers", params=DATES).json()
    for key in ("customers", "new_customers", "returning_customers", "repeat_customers", "repeat_rate_pct"):
        assert customers[key] == report["metrics"][key]
    answer = live.post(dataset_path + "/copilot", json={**DATES, "query": {"name": "get_overview", "arguments": {}}})
    answer.raise_for_status()
    for item in answer.json()["evidence"]:
        metrics = report["metrics"] if item["period"] == "current" else report["comparison"]["metrics"]
        if item["metric"] == "revenue_growth_pct":
            assert item["value"] == report["revenue_growth_pct"]
        else:
            assert item["value"] == metrics[item["metric"]]

    response, rows = report_csv(live, dataset_path, DATES)
    identifier = report["scope"]["dataset_id"]
    assert response.headers["content-disposition"] == f'attachment; filename="bizintel-summary-{identifier}-2025-01-04-2025-01-07.csv"'
    assert len(rows) == len(report["metrics"]) + 1
    for key, value in report["metrics"].items():
        assert rows[key]["current_value"] == str(value)
        assert rows[key]["previous_value"] == str(report["comparison"]["metrics"][key])
        assert rows[key]["dataset_id"] == identifier and rows[key]["currency"] == "VND"
        assert rows[key]["comparison_from"] == "2025-01-01" and rows[key]["comparison_to"] == "2025-01-04"
    assert rows["revenue_growth_pct"]["current_value"] == "120.00"
    assert rows["revenue_growth_pct"]["previous_value"] == ""
    assert b"sales-demo.csv" not in response.content and b"Alpha" not in response.content


def test_empty_period_preserves_comparison_and_distinguishes_zero_from_null(live, dataset_path):
    _, rows = report_csv(live, dataset_path, {"from": "2025-01-07", "to": "2025-01-08"})
    revenue = rows["revenue"]
    assert revenue["has_data"] == "false" and revenue["comparison_has_data"] == "true"
    assert revenue["current_value"] == "0" and revenue["previous_value"] == "300"
    assert rows["gross_margin_pct"]["current_value"] == "" and rows["repeat_rate_pct"]["current_value"] == ""


def test_csv_preserves_negative_profit_when_revenue_is_zero(live):
    raw = (SAMPLES / "sales-demo.csv").read_bytes().rstrip() + b"\nO7,L1,2025-01-07,C5,P3,Gamma,A,1,0,10\n"
    uploaded = live.post("/datasets", files={"file": ("analytics-boundaries.csv", raw)})
    uploaded.raise_for_status()
    path = "/datasets/" + uploaded.json()["dataset"]["id"]
    _, rows = report_csv(live, path, {"from": "2025-01-07", "to": "2025-01-08"})
    assert rows["gross_profit"]["current_value"] == "-10"
    assert rows["gross_margin_pct"]["current_value"] == ""
    assert rows["revenue_growth_pct"]["current_value"] == "-100.00"


def test_invalid_scope_is_rejected_on_both_routes(live, dataset_path):
    for suffix in ("", ".csv"):
        response = live.get(dataset_path + "/reports/summary" + suffix, params={"from": "2025-01-01"})
        assert response.status_code == 422 and "content-disposition" not in response.headers
