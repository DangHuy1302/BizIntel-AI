import os
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.main import UPLOAD_SLOT, app, engine

SAMPLES = Path(__file__).resolve().parents[2] / "fixtures" / "synthetic"


def test_health_error_hides_exception_details(monkeypatch):
    def unavailable():
        raise OperationalError("database details", {}, RuntimeError("private details"))

    monkeypatch.setattr(engine, "connect", unavailable)
    response = TestClient(app, base_url="http://localhost").get("/api/v1/health")
    assert response.status_code == 503
    assert response.json()["error"]["request_id"] == response.headers["X-Request-ID"]
    assert "private details" not in response.text


def test_busy_upload_returns_retryable_error_before_parsing():
    with TestClient(app, base_url="http://localhost") as client, UPLOAD_SLOT:
        response = client.post("/api/v1/datasets", files={"file": ("demo.csv", b"test fixture")})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert response.headers["X-Request-ID"] == response.json()["error"]["request_id"]


@pytest.fixture
def live():
    url = os.getenv("BIZINTEL_TEST_URL")
    if not url:
        pytest.skip("Set BIZINTEL_TEST_URL to a running local instance")
    with httpx.Client(base_url=url + "/api/v1", timeout=20) as client:
        yield client


def test_live_csv_xlsx_retry_and_kpis(live):
    assert live.get("/health").json() == {"status": "ok"}
    ids = []
    for extension in ("csv", "xlsx"):
        name = f"sales-demo.{extension}"
        payload = (SAMPLES / name).read_bytes()
        first = live.post("/datasets", files={"file": (name, payload)})
        assert first.status_code in (200, 201), first.text
        dataset = first.json()["dataset"]
        ids.append(dataset["id"])
        assert dataset["row_count"] == 7 and dataset["missing_category_rows"] == 3
        duplicate = live.post("/datasets", files={"file": ("other-" + name, payload)})
        assert duplicate.status_code == 200 and duplicate.json() == {"dataset": dataset, "reused": True}
        assert live.get(f"/datasets/{dataset['id']}").json() == dataset
        response = live.get(f"/datasets/{dataset['id']}/analytics/overview",
                            params={"from": "2025-01-04", "to": "2025-01-07"})
        assert response.status_code == 200, response.text
        value = response.json()
        assert value["metrics"] == {
            "revenue": "550", "gross_profit": "210", "orders": 4, "customers": 3,
            "gross_margin_pct": "38.18", "new_customers": 2, "returning_customers": 1,
            "repeat_customers": 1, "repeat_rate_pct": "33.33",
        }
        assert value["revenue_growth_pct"] == "120.00"
        assert [point["revenue"] for point in value["series"]] == ["200", "50", "300"]
    assert ids[0] != ids[1]
    assert live.get("/datasets?limit=1").json()["total"] >= 2


def test_live_empty_period_and_invalid_ranges(live):
    sample = (SAMPLES / "sales-demo.csv").read_bytes()
    result = live.post("/datasets", files={"file": ("sales-demo.csv", sample)}).json()
    path = f"/datasets/{result['dataset']['id']}/analytics/overview"
    response = live.get(path, params={"from": "2025-02-01", "to": "2025-02-02"}).json()
    assert response["scope"]["has_data"] is False and response["series"] == []
    assert response["metrics"]["revenue"] == "0" and response["revenue_growth_pct"] is None
    assert live.get(path, params={"from": "2025-01-01"}).status_code == 422
    assert live.get(f"/datasets/{uuid4()}").status_code == 404


def test_live_invalid_import_does_not_create_dataset(live):
    before = live.get("/datasets").json()["total"]
    data = (SAMPLES / "sales-demo.csv").read_bytes().replace(b",100,60", b",100,")
    result = live.post("/datasets", files={"file": ("invalid.csv", data)})
    assert result.status_code == 422
    assert result.json()["error"]["details"]["issues"][0]["row"] == 2
    assert live.get("/datasets").json()["total"] == before


@pytest.mark.parametrize("path,headers,expected", [
    ("bad.txt", {}, 415),
    ("sales.csv", {"Origin": "https://outside.example"}, 403),
])
def test_live_upload_rejections(live, path, headers, expected):
    response = live.post("/datasets", files={"file": (path, b"data")}, headers=headers)
    assert response.status_code == expected
