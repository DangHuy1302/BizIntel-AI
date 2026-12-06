import csv
from io import BytesIO, StringIO
from pathlib import Path
from warnings import catch_warnings, warn_explicit

import pytest
from openpyxl import load_workbook

from app.errors import ApiError
from app.services import imports
from app.services.imports import read_sales

SAMPLES = Path(__file__).resolve().parents[2] / "fixtures" / "synthetic"


def fixture_rows():
    return list(csv.reader((SAMPLES / "sales-demo.csv").read_text(encoding="utf-8").splitlines()))


def csv_file(rows):
    stream = StringIO()
    csv.writer(stream).writerows(rows)
    return BytesIO(stream.getvalue().encode("utf-8-sig"))


def test_csv_and_xlsx_match():
    with (SAMPLES / "sales-demo.csv").open("rb") as csv_source, (SAMPLES / "sales-demo.xlsx").open("rb") as xlsx_source:
        assert read_sales(csv_source, "csv").rows == read_sales(xlsx_source, "xlsx").rows


def test_import_normalizes_blanks_duplicates_and_text_ids():
    rows = fixture_rows()
    rows[1][0] = " 001 "
    rows[2:2] = [[], rows[1].copy()]
    result = read_sales(csv_file(rows), "csv")
    assert result.rows[0].order_id == "001"
    assert len(result.rows) == 7
    assert (result.skipped_blank_rows, result.duplicate_rows) == (1, 1)
    assert sum(row.category is None for row in result.rows) == 3


@pytest.mark.parametrize("column,value,code", [
    (9, "", "MISSING_REQUIRED_VALUE"),
    (7, "0", "INVALID_VALUE"),
    (8, "1.0", "INVALID_VALUE"),
    (1, "L1", "CONFLICTING_LINE"),
    (3, "C8", "CONFLICTING_ORDER"),
    (6, "A", "CONFLICTING_PRODUCT"),
])
def test_invalid_inputs_report_source_location(column, value, code):
    rows = fixture_rows()
    rows[4][column] = value
    with pytest.raises(ApiError) as failure:
        read_sales(csv_file(rows), "csv")
    assert failure.value.status == 422
    assert {"code": code, "row": 5, "column": rows[0][column]} in failure.value.details["issues"]


def test_csv_physical_line_and_diagnostic_cap():
    rows = fixture_rows()
    line = rows[1].copy()
    line[9] = ""
    rows[1][5] = "invalid\nname"
    with pytest.raises(ApiError) as failure:
        read_sales(csv_file(rows[:2] + [line] * 52), "csv")
    issues = failure.value.details["issues"]
    assert issues[1]["row"] == 4
    assert len(issues) == 50 and failure.value.details["truncated"]


def test_xlsx_formulas_are_rejected():
    workbook = load_workbook(SAMPLES / "sales-demo.xlsx")
    workbook.active["H2"] = "=1+1"
    stream = BytesIO()
    workbook.save(stream)
    stream.seek(0)
    with pytest.raises(ApiError) as failure:
        read_sales(stream, "xlsx")
    assert failure.value.details["issues"][0] == {"code": "FORMULA_NOT_ALLOWED", "row": 2, "column": "#8"}


def test_xlsx_library_errors_use_safe_workbook_diagnostic(monkeypatch):
    def corrupt_shared_strings(*args, **kwargs):
        raise IndexError("private workbook content")

    monkeypatch.setattr(imports, "load_workbook", corrupt_shared_strings)
    with (SAMPLES / "sales-demo.xlsx").open("rb") as stream, pytest.raises(ApiError) as failure:
        read_sales(stream, "xlsx")
    assert failure.value.status == 422
    assert failure.value.details["issues"] == [{"code": "INVALID_WORKBOOK", "row": 1, "column": None}]


def test_xlsx_suppresses_warnings_that_contain_source_values(monkeypatch):
    def reader_with_warning(*args, **kwargs):
        warn_explicit("private cell value", UserWarning, "_reader.py", 210, module="openpyxl.worksheet._reader")
        return load_workbook(*args, **kwargs)

    monkeypatch.setattr(imports, "load_workbook", reader_with_warning)
    with (SAMPLES / "sales-demo.xlsx").open("rb") as stream, catch_warnings(record=True) as warnings:
        assert len(read_sales(stream, "xlsx").rows) == 7
    assert warnings == []


def test_row_cap_counts_blank_rows():
    rows = fixture_rows()
    with pytest.raises(ApiError) as failure:
        read_sales(csv_file(rows[:2] + [[]] * 50_000), "csv")
    assert failure.value.status == 413


def test_xlsx_checks_expanded_size_before_loading(monkeypatch):
    monkeypatch.setattr(imports, "MAX_EXPANDED_BYTES", 1024)
    with (SAMPLES / "sales-demo.xlsx").open("rb") as stream, pytest.raises(ApiError) as failure:
        read_sales(stream, "xlsx")
    assert failure.value.status == 413
