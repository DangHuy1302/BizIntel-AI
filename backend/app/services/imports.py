import csv
import re
from dataclasses import dataclass
from datetime import date, datetime, time
from io import TextIOWrapper
from warnings import catch_warnings, filterwarnings
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from defusedxml.common import DefusedXmlException
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from app.errors import ApiError, limit_error, unsupported_file

MAX_FILE_BYTES = 10 * 1024**2
MAX_ROWS = 50_000
MAX_EXPANDED_BYTES = 50 * 1024**2
IDS = ("order_id", "line_id", "customer_id", "product_id")
NUMBERS = {"quantity": (1, 1_000_000), "unit_price": (0, 999_999_999), "unit_cost": (0, 999_999_999)}
REQUIRED = (*IDS, "order_date", "product_name", *NUMBERS)
IDENTIFIER = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
ISO_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
MIN_DATE = date(1901, 1, 1)
MAX_DATE = date(2099, 12, 31)


@dataclass(frozen=True, slots=True)
class SalesRow:
    order_id: str
    line_id: str
    customer_id: str
    product_id: str
    order_date: date
    product_name: str
    quantity: int
    unit_price: int
    unit_cost: int
    category: str | None = None


@dataclass(slots=True)
class ParsedSales:
    rows: list[SalesRow]
    skipped_blank_rows: int
    duplicate_rows: int


class Issues:
    def __init__(self):
        self.items = []
        self.truncated = False

    def add(self, code, row, column=None):
        if len(self.items) < 50:
            self.items.append({"code": code, "row": row, "column": column})
        else:
            self.truncated = True

    def check(self):
        if self.items:
            raise ApiError(422, "IMPORT_VALIDATION_FAILED", "The file contains invalid sales data.",
                           {"issues": self.items, "truncated": self.truncated})


def csv_rows(file, issues):
    stream = TextIOWrapper(file, encoding="utf-8-sig", newline="")
    try:
        reader = csv.reader(stream, strict=True)
        while True:
            start = reader.line_num + 1
            try:
                values = next(reader)
            except StopIteration:
                break
            except (UnicodeError, csv.Error):
                issues.add("INVALID_CSV", start)
                issues.check()
            yield start, values
    finally:
        stream.detach()


def workbook_rows(file, issues):
    try:
        with ZipFile(file) as archive:
            members = archive.infolist()
            paths = {item.filename for item in members}
            if "[Content_Types].xml" not in paths or "xl/workbook.xml" not in paths:
                raise unsupported_file()
            if any("vbaproject" in name.lower() for name in paths):
                raise unsupported_file()
            if len(members) > 1_000 or sum(item.file_size for item in members) > MAX_EXPANDED_BYTES:
                raise limit_error()
        file.seek(0)
        workbook = load_workbook(file, read_only=True, data_only=False, keep_links=False)
        try:
            if len(workbook.sheetnames) != 1 or len(workbook.worksheets) != 1:
                issues.add("INVALID_WORKSHEET_COUNT", 1)
                issues.check()
            sheet = workbook.worksheets[0]
            if sheet.sheet_state != "visible":
                issues.add("HIDDEN_WORKSHEET", 1)
                issues.check()
            sheet.reset_dimensions()
            for number, cells in enumerate(sheet.iter_rows(), 1):
                if number > MAX_ROWS + 1:
                    raise limit_error()
                values = []
                for index, cell in enumerate(cells, 1):
                    if cell.data_type in {"f", "e"}:
                        issues.add("FORMULA_NOT_ALLOWED" if cell.data_type == "f" else "INVALID_CELL",
                                   number, f"#{index}")
                    values.append(cell.value)
                while values and values[-1] is None:
                    values.pop()
                yield number, values
        finally:
            workbook.close()
    except (BadZipFile, InvalidFileException):
        raise unsupported_file() from None
    except (ValueError, KeyError, IndexError, TypeError, OSError, RuntimeError, ParseError, DefusedXmlException, OverflowError):
        issues.add("INVALID_WORKBOOK", 1)
        issues.check()


def xlsx_rows(file, issues):
    with catch_warnings():
        # openpyxl may embed raw cell coordinates and values in diagnostic warnings.
        filterwarnings("ignore", category=UserWarning, module=r"openpyxl\.")
        yield from workbook_rows(file, issues)


def clean(value):
    if isinstance(value, str):
        return value.strip()
    return value


def normalize(column, value):
    if column in IDS and isinstance(value, str) and IDENTIFIER.fullmatch(value):
        return value
    if column in {"product_name", "category"} and isinstance(value, str):
        if len(value) <= 128 and not any(ord(char) < 32 for char in value):
            return value
    if column in NUMBERS:
        if type(value) is int:
            number = value
        elif isinstance(value, str) and re.fullmatch(r"[0-9]+", value):
            digits = value.lstrip("0") or "0"
            number = int(digits) if len(digits) <= 9 else -1
        else:
            raise ValueError
        low, high = NUMBERS[column]
        if low <= number <= high:
            return number
    if column == "order_date":
        if isinstance(value, datetime):
            value = value.date() if value.time() == time() else None
        if isinstance(value, str) and ISO_DATE.fullmatch(value):
            value = date.fromisoformat(value)
        if isinstance(value, date) and MIN_DATE <= value <= MAX_DATE:
            return value
    raise ValueError


def read_sales(file, source_format):
    issues = Issues()
    source = csv_rows if source_format == "csv" else xlsx_rows
    iterator = source(file, issues)
    try:
        return parse_rows(iterator, issues)
    finally:
        iterator.close()


def parse_rows(iterator, issues):
    _, headers = next(iterator, (1, []))
    headers = [clean(value) for value in headers]
    expected = {*REQUIRED, "category"}
    if not headers or any(not isinstance(key, str) for key in headers):
        issues.add("INVALID_HEADER", 1)
        issues.check()
    for key in expected:
        if key in REQUIRED and key not in headers:
            issues.add("MISSING_REQUIRED_COLUMN", 1, key)
        if headers.count(key) > 1:
            issues.add("DUPLICATE_COLUMN", 1, key)
    if set(headers) - expected:
        issues.add("UNKNOWN_COLUMN", 1)
    issues.check()

    rows = {}
    orders = {}
    products = {}
    skipped = duplicates = 0
    for count, (number, values) in enumerate(iterator, 1):
        if count > MAX_ROWS:
            raise limit_error()
        if all(clean(value) in ("", None) for value in values):
            skipped += 1
            continue
        if len(values) > len(headers):
            issues.add("EXTRA_CELLS", number)
            continue
        normalized = {}
        for index, column in enumerate(headers):
            value = clean(values[index]) if index < len(values) else None
            if value in ("", None):
                if column in REQUIRED:
                    issues.add("MISSING_REQUIRED_VALUE", number, column)
                continue
            try:
                normalized[column] = normalize(column, value)
            except ValueError:
                issues.add("INVALID_VALUE", number, column)
        if any(key not in normalized for key in REQUIRED):
            continue
        record = SalesRow(**normalized)
        line_key = (record.order_id, record.line_id)
        if line_key in rows:
            if rows[line_key] == record:
                duplicates += 1
            else:
                issues.add("CONFLICTING_LINE", number, "line_id")
            continue
        order_fields = (record.order_date, record.customer_id)
        product_fields = (record.product_name, record.category)
        original_order = orders.setdefault(record.order_id, order_fields)
        if original_order != order_fields:
            column = "order_date" if original_order[0] != record.order_date else "customer_id"
            issues.add("CONFLICTING_ORDER", number, column)
        original_product = products.setdefault(record.product_id, product_fields)
        if original_product != product_fields:
            column = "product_name" if original_product[0] != record.product_name else "category"
            issues.add("CONFLICTING_PRODUCT", number, column)
        rows[line_key] = record
    if not rows and not issues.items:
        issues.add("EMPTY_DATASET", 1)
    issues.check()
    return ParsedSales(list(rows.values()), skipped, duplicates)
