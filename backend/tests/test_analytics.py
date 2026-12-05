from pathlib import Path
import subprocess
import sys

import pytest

from app.services.analytics import percentage, ratio
from test_api import live

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures" / "synthetic"
PERIOD = {"from": "2025-01-04", "to": "2025-01-07"}


@pytest.fixture
def analytics(live):
    def for_csv(filename, content=None):
        data = content if content is not None else (FIXTURES / filename).read_bytes()
        response = live.post("/datasets", files={"file": (filename, data)})
        assert response.status_code in (200, 201), response.text
        dataset_id = response.json()["dataset"]["id"]

        def get(page, params=PERIOD):
            response = live.get(f"/datasets/{dataset_id}/analytics/{page}", params=params)
            assert response.status_code == 200, response.text
            return response.json()

        return get

    return for_csv


def test_overview_sales_and_customer_metrics_match(analytics):
    get = analytics("sales-demo.csv")
    overview = get("overview")
    sales = get("sales")
    customers = get("customers")
    assert overview["scope"] == sales["scope"] == customers["scope"]
    for key in ("revenue", "gross_profit", "orders", "gross_margin_pct"):
        assert sales["metrics"][key] == overview["metrics"][key]
        assert sales["comparison"]["metrics"][key] == overview["comparison"]["metrics"][key]
    for key in ("customers", "new_customers", "returning_customers", "repeat_customers", "repeat_rate_pct"):
        assert customers[key] == overview["metrics"][key]
    assert sales["metrics"]["average_order_value"] == "138"
    assert sales["comparison"]["metrics"]["average_order_value"] == "125"
    assert sales["revenue_growth_pct"] == overview["revenue_growth_pct"] == "120.00"
    assert sum(int(row["revenue"]) for row in customers["items"]) == int(sales["metrics"]["revenue"])
    assert sum(row["orders"] for row in customers["items"]) == sales["metrics"]["orders"]
    assert customers["average_customer_revenue"] == "183"
    assert customers["returning_rate_pct"] == "33.33"
    assert [item["customers"] for item in customers["frequency"]] == [2, 1, 0, 0]


def test_sales_groups_partial_month_and_pagination(analytics):
    get = analytics("sales-demo.csv")
    months = get("sales", {**PERIOD, "group_by": "month"})
    assert months["pagination"] is None
    assert [(row["group_key"], row["revenue"]) for row in months["items"]] == [("2025-01-01", "550")]
    groups = get("sales", {**PERIOD, "group_by": "category"})
    assert [(row["group_key"], row["gross_profit"]) for row in groups["items"]] == [("A", "150"), (None, "60")]
    products = {**PERIOD, "group_by": "product", "metric": "gross_profit", "limit": 1}
    second_page = get("sales", {**products, "offset": 1})
    assert second_page["pagination"] == {"total": 3, "limit": 1, "offset": 1}
    assert second_page["items"][0]["group_key"] == "P2"
    assert second_page["metrics"]["gross_profit"] == "210"
    final = get("sales", {**products, "offset": 2})
    assert final["items"][0]["gross_profit"] == "-10"
    after_last = get("sales", {**products, "offset": 3})
    assert after_last["pagination"]["total"] == 3
    assert after_last["items"] == []


def test_customer_ranking_and_different_rate_definitions(analytics):
    get = analytics("sales-demo.csv")
    second = get("customers", {**PERIOD, "limit": 1, "offset": 1})
    assert second["items"] == [{
        "customer_id": "C1", "revenue": "200", "orders": 1,
        "segment": "returning", "first_order_date": "2025-01-01", "last_order_date": "2025-01-04",
    }]
    assert second["pagination"] == {"total": 3, "limit": 1, "offset": 1}
    customers = get("customers", {"from": "2025-01-05", "to": "2025-01-07"})
    assert customers["returning_rate_pct"] == "0.00"
    assert customers["repeat_rate_pct"] == "50.00"
    assert [(row["new_customers"], row["returning_customers"]) for row in customers["series"]] == [(1, 0), (2, 0)]


def test_empty_period_boundaries_and_zero_revenue(analytics):
    source = (FIXTURES / "sales-demo.csv").read_bytes().rstrip() + b"\n"
    extra = b"O7,L1,2025-01-07,C5,P3,Gamma,A,1,0,10\n"
    get = analytics("analytics-boundaries.csv", source + extra)
    assert get("sales")["metrics"]["revenue"] == "550"
    zero = {"from": "2025-01-07", "to": "2025-01-08"}
    sales = get("sales", zero)
    assert sales["scope"]["has_data"]
    assert sales["metrics"] == {"revenue": "0", "gross_profit": "-10", "orders": 1,
                                "gross_margin_pct": None, "average_order_value": "0"}
    assert sales["revenue_growth_pct"] == "-100.00"
    assert get("customers", zero)["average_customer_revenue"] == "0"
    empty = {"from": "2025-02-01", "to": "2025-02-02"}
    assert get("sales", empty)["metrics"]["average_order_value"] is None
    assert get("sales", {**empty, "group_by": "month"})["items"] == []
    customers = get("customers", empty)
    assert customers["items"] == customers["series"] == []
    assert customers["returning_rate_pct"] is customers["repeat_rate_pct"] is customers["average_customer_revenue"] is None
    assert all(bucket["customers"] == 0 for bucket in customers["frequency"])


def test_zero_filled_dates_and_deterministic_ties(analytics):
    source = (FIXTURES / "sales-demo.csv").read_bytes().rstrip() + b"\n"
    tied = b"O7,L1,2025-01-06,C5,P4,Delta,,1,0,10\n"
    get = analytics("analytics-ties.csv", source + tied)
    sales = get("sales", {**PERIOD, "group_by": "product", "metric": "gross_profit"})
    assert [item["group_key"] for item in sales["items"]][-2:] == ["P3", "P4"]
    assert [item["customer_id"] for item in get("customers")["items"]][-2:] == ["C4", "C5"]
    dates = {"from": "2025-01-01", "to": "2025-01-04"}
    assert get("sales", dates)["items"][1]["revenue"] == "0"
    assert get("customers", dates)["series"][1]["new_customers"] == 0


@pytest.mark.parametrize("page", ["sales", "customers"])
def test_endpoint_rejects_invalid_ranges_and_page_size(live, page):
    dataset = live.post("/datasets", files={"file": ("sales-demo.csv", (FIXTURES / "sales-demo.csv").read_bytes())})
    assert dataset.status_code in (200, 201)
    path = f"/datasets/{dataset.json()['dataset']['id']}/analytics/{page}"
    for params in ({"from": "2025-01-01"}, {"from": "2024-01-01", "to": "2025-01-02"}, {"limit": 51}):
        assert live.get(path, params=params).status_code == 422
    assert live.get(path, params={"from": "2024-01-01", "to": "2025-01-01"}).status_code == 200
    if page == "sales":
        assert live.get(path, params={"group_by": "region"}).status_code == 422


def test_ratios_round_half_up_and_keep_zero_distinct_from_null():
    assert ratio(550, 4) == "138"
    assert ratio(0, 1) == "0"
    assert ratio(0, 0) is None
    assert percentage(-1, 32) == "-3.13"


def test_demo_csv_is_reproducible(tmp_path):
    output = tmp_path / "demo.csv"
    script = FIXTURES.parents[1] / "scripts" / "generate_demo_data.py"
    subprocess.run([sys.executable, str(script), "--output", str(output)], check=True)
    assert output.read_bytes() == (FIXTURES / "business-demo.csv").read_bytes()
