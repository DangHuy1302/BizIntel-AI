import logging
from hashlib import sha256
from pathlib import PurePosixPath
from threading import Lock
from time import perf_counter
from uuid import UUID, uuid4

from fastapi import FastAPI, File, Query, Request, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

from app.copilot.contracts import CopilotRequest, CopilotResult
from app.copilot.gemini_service import run_gemini
from app.copilot.service import run_local
from app.db import engine
from app.errors import ApiError, limit_error, unsupported_file
from app.integrations.gemini import GeminiConfig
from app.repositories import datasets
from app.schemas import (
    CustomerAnalytics, Dataset, DatasetPage, ImportResult, Overview, ReportSummary, SalesAnalytics, SalesGroup, SalesMetric,
)
from app.services.analytics import customers, get_period, order_scope, overview, report_summary, result_scope, sales
from app.services.imports import MAX_FILE_BYTES, read_sales
from app.services.reports import summary_csv, summary_filename
from app.services.settings import SettingsPatch, SettingsView, preferences, status_view, update_preferences

app = FastAPI(title="BizIntel AI", version="0.2.0", docs_url="/api/docs", openapi_url="/api/openapi.json",
              redoc_url=None)
PREFIX = "/api/v1"
LOCAL_HOSTS = {"localhost", "127.0.0.1"}
UPLOAD_SLOT = Lock()
log = logging.getLogger("uvicorn.error")


def error_response(request, status, code, message, details=None):
    request.state.error_code = code
    return JSONResponse(status_code=status, content={"error": {
        "code": code, "message": message, "details": details or {}, "request_id": request.state.request_id,
    }})


@app.middleware("http")
async def request_context(request: Request, call_next):
    request.state.request_id = str(uuid4())
    started = perf_counter()
    host = request.url.hostname
    origin = request.headers.get("origin")
    is_upload = request.method == "POST" and request.url.path == f"{PREFIX}/datasets"
    is_copilot = request.method == "POST" and request.url.path.endswith("/copilot")
    is_settings_update = request.method == "PATCH" and request.url.path == f"{PREFIX}/settings"
    try:
        if host not in LOCAL_HOSTS or ((is_upload or is_copilot or is_settings_update) and origin is not None
                                       and origin != f"http://{request.headers.get('host')}"):
            raise ApiError(403, "FORBIDDEN_ORIGIN", "Use the local application origin.")
        if is_copilot or is_settings_update:
            length = request.headers.get("content-length", "")
            if not length.isascii() or not length.isdecimal() or len(length) > 10:
                raise ApiError(400, "INVALID_REQUEST", "Send JSON with a valid content length.")
            if int(length) > 8192:
                raise ApiError(413, "REQUEST_LIMIT_EXCEEDED", "The JSON payload exceeds 8 KiB.")
        if is_upload:
            # Bound multipart framing as well as the uploaded file itself.
            length = request.headers.get("content-length")
            if length is None or not length.isascii() or not length.isdecimal() or len(length) > 10:
                raise ApiError(400, "INVALID_REQUEST", "Send a multipart upload with a valid content length.")
            if int(length) > MAX_FILE_BYTES + 64 * 1024:
                raise limit_error()
            if not UPLOAD_SLOT.acquire(blocking=False):
                raise ApiError(503, "SERVICE_UNAVAILABLE", "An import is in progress. Try again shortly.")
            try:
                response = await call_next(request)
            finally:
                UPLOAD_SLOT.release()
        else:
            response = await call_next(request)
    except ApiError as exc:
        response = error_response(request, exc.status, exc.code, exc.message, exc.details)
    except Exception:
        response = error_response(request, 500, "INTERNAL_ERROR", "The request could not be completed.")
    response.headers["X-Request-ID"] = request.state.request_id
    response.headers["Cache-Control"] = "no-store"
    route = getattr(request.scope.get("route"), "path", "unmatched")
    log.info("%s %s %s %dms request_id=%s code=%s fallback=%s", request.method, route, response.status_code,
             (perf_counter() - started) * 1000, request.state.request_id,
             getattr(request.state, "error_code", "-"), getattr(request.state, "fallback_reason", "-"))
    return response


@app.exception_handler(ApiError)
async def application_error(request, exc):
    return error_response(request, exc.status, exc.code, exc.message, exc.details)


@app.exception_handler(RequestValidationError)
async def invalid_parameters(request, exc):
    malformed = any(error["type"] == "json_invalid" for error in exc.errors())
    return error_response(request, 400 if malformed else 422,
                          "INVALID_REQUEST" if malformed else "VALIDATION_ERROR",
                          "Check the request fields and their types.")


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    code = {400: "INVALID_REQUEST", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
    return error_response(request, exc.status_code, code, "The request could not be processed.")


@app.exception_handler(SQLAlchemyError)
async def database_error(request, exc):
    if getattr(getattr(exc, "orig", None), "sqlstate", None) in {"23502", "23503", "23505", "23514"}:
        return error_response(request, 500, "INTERNAL_ERROR", "The database rejected the operation.")
    return error_response(request, 503, "SERVICE_UNAVAILABLE", "The database is unavailable.")


@app.get(f"{PREFIX}/health")
def health():
    with engine.connect() as connection:
        version = connection.scalar(text("SELECT version_num FROM alembic_version"))
        if version != "0002_app_settings_update":
            raise ApiError(503, "SERVICE_UNAVAILABLE", "The database migration is required.")
        connection.execute(text("SELECT id FROM datasets LIMIT 0"))
        connection.execute(text("SELECT 1 FROM sales_orders JOIN sales_lines USING (dataset_id, order_id) LIMIT 0"))
        if connection.scalar(text("SELECT id FROM app_settings WHERE id = 1")) != 1:
            raise ApiError(503, "SERVICE_UNAVAILABLE", "The initial settings are missing.")
    return {"status": "ok"}


@app.get(f"{PREFIX}/datasets", response_model=DatasetPage)
def dataset_list(limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=2**63 - 1)):
    with engine.connect() as connection:
        return datasets.list_datasets(connection, limit, offset)


def require_dataset(connection, dataset_id):
    dataset = datasets.find(connection, dataset_id=dataset_id)
    if dataset is None:
        raise ApiError(404, "DATASET_NOT_FOUND", "The dataset could not be found.")
    return dataset


@app.get(f"{PREFIX}/datasets/{{dataset_id}}", response_model=Dataset)
def dataset_details(dataset_id: UUID):
    with engine.connect() as connection:
        return require_dataset(connection, dataset_id)


@app.get(f"{PREFIX}/datasets/{{dataset_id}}/analytics/overview", response_model=Overview)
def dataset_overview(dataset_id: UUID, start: str | None = Query(None, alias="from"), to: str | None = None):
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        return overview(connection, require_dataset(connection, dataset_id), start, to)


@app.get(f"{PREFIX}/datasets/{{dataset_id}}/analytics/sales", response_model=SalesAnalytics)
def dataset_sales(
    dataset_id: UUID, start: str | None = Query(None, alias="from"), to: str | None = None,
    group_by: SalesGroup = "day", metric: SalesMetric = "revenue",
    limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=2**63 - 1),
):
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        return sales(connection, require_dataset(connection, dataset_id), start, to,
                     group_by=group_by, metric=metric, limit=limit, offset=offset)


@app.get(f"{PREFIX}/datasets/{{dataset_id}}/analytics/customers", response_model=CustomerAnalytics)
def dataset_customers(
    dataset_id: UUID, start: str | None = Query(None, alias="from"), to: str | None = None,
    limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=2**63 - 1),
):
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        return customers(connection, require_dataset(connection, dataset_id), start, to, limit=limit, offset=offset)


@app.get(f"{PREFIX}/datasets/{{dataset_id}}/reports/summary", response_model=ReportSummary)
def dataset_report(dataset_id: UUID, start: str | None = Query(None, alias="from"), to: str | None = None):
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        return report_summary(connection, require_dataset(connection, dataset_id), start, to)


@app.get(f"{PREFIX}/datasets/{{dataset_id}}/reports/summary.csv", response_class=Response,
         responses={200: {"content": {"text/csv": {"schema": {"type": "string"}}}}})
def dataset_report_csv(dataset_id: UUID, start: str | None = Query(None, alias="from"), to: str | None = None):
    report = ReportSummary.model_validate(dataset_report(dataset_id, start, to))
    return Response(summary_csv(report), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{summary_filename(report)}"',
                             "X-Content-Type-Options": "nosniff"})


@app.get(f"{PREFIX}/settings", response_model=SettingsView)
def get_settings():
    with engine.connect() as connection:
        return status_view(preferences(connection))


@app.patch(f"{PREFIX}/settings", response_model=SettingsView)
def patch_settings(patch: SettingsPatch):
    with engine.begin() as connection:
        return status_view(update_preferences(connection, patch))


def load_copilot_scope(dataset_id, data):
    with engine.connect() as connection:
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        dataset = require_dataset(connection, dataset_id)
        start, end = get_period(dataset, data.start, data.end)
        has_data = connection.scalar(select(select(1).where(order_scope(dataset_id, start, end)).exists()))
        return dataset, result_scope(dataset, start, end, has_data), preferences(connection)


@app.post(f"{PREFIX}/datasets/{{dataset_id}}/copilot", response_model=CopilotResult)
async def dataset_copilot(dataset_id: UUID, data: CopilotRequest, request: Request):
    dataset, scope, prefs = await run_in_threadpool(load_copilot_scope, dataset_id, data)
    locale = prefs["default_locale"]
    if data.mode == "gemini":
        config = GeminiConfig.from_environment(enabled=prefs["gemini_enabled"])
        result = await run_gemini(engine, data, dataset, scope, locale, config=config)
        request.state.fallback_reason = result["fallback_reason"] or "-"
        return result
    return await run_in_threadpool(run_local, engine, data, dataset, scope, locale)


@app.post(f"{PREFIX}/datasets", status_code=201, response_model=ImportResult,
          responses={200: {"model": ImportResult, "description": "Existing dataset"}})
def upload_dataset(response: Response, file: UploadFile = File()):
    filename = PurePosixPath((file.filename or "").replace("\\", "/")).name
    source_format = PurePosixPath(filename).suffix.lower().removeprefix(".")
    if source_format not in {"csv", "xlsx"}:
        raise unsupported_file()
    filename = "".join(char for char in filename if char.isprintable())[-255:]
    digest = sha256()
    size = 0
    for chunk in iter(lambda: file.file.read(64 * 1024), b""):
        size += len(chunk)
        if size > MAX_FILE_BYTES:
            raise limit_error()
        digest.update(chunk)
    if not size:
        raise ApiError(422, "IMPORT_VALIDATION_FAILED", "The file is empty.",
                       {"issues": [{"code": "EMPTY_DATASET", "row": 1, "column": None}], "truncated": False})
    content_hash = digest.hexdigest()
    file.file.seek(0)
    is_zip = file.file.read(4) == b"PK\x03\x04"
    if (source_format == "xlsx") != is_zip:
        raise unsupported_file()
    file.file.seek(0)
    with engine.connect() as connection:
        existing = datasets.find(connection, content_hash=content_hash)
    if existing is not None:
        response.status_code = 200
        return {"dataset": existing, "reused": True}
    parsed = read_sales(file.file, source_format)
    with engine.begin() as connection:
        dataset, reused = datasets.create_snapshot(
            connection, parsed, content_hash=content_hash, filename=filename, source_format=source_format, size=size,
        )
    if reused:
        response.status_code = 200
    return {"dataset": dataset, "reused": reused}
