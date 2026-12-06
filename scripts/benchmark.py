"""Measure the BizIntel AI MVP on a fresh, dedicated Compose project."""

import argparse
import csv
import json
import math
import subprocess
from hashlib import sha256
from pathlib import Path
from statistics import median
from time import perf_counter
from urllib.parse import urlencode, urlsplit

import httpx
from openpyxl import Workbook

from generate_demo_data import FIELDS, SEED, sales_rows

ROWS = 50_000
IMPORT_RUNS = 3
WARMUP = 5
REQUESTS = 30
PERIOD = {"from": "2025-01-01", "to": "2026-01-01"}
MIB = 1024**2


def fixture_paths(folder):
    return [folder / f"synthetic-50000-{run}.{extension}"
            for run in range(1, IMPORT_RUNS + 1) for extension in ("csv", "xlsx")]


def generate_fixtures(folder):
    base = list(sales_rows())
    complete, remaining = divmod(ROWS, len(base))
    rows = []
    for copy in range(complete + 1):
        for index, row in enumerate(base):
            if copy == complete and index * remaining // len(base) == (index + 1) * remaining // len(base):
                continue
            order, line, day, customer, *product = row
            rows.append((f"BENCH-{copy + 1}-{order}", line, day, f"BENCH-{copy + 1}-{customer}", *product))

    folder.mkdir(exist_ok=True, parents=True)
    for run in range(1, IMPORT_RUNS + 1):
        csv_path = folder / f"synthetic-50000-{run}.csv"
        with csv_path.open("w", encoding="utf-8-sig" if run == 2 else "utf-8", newline="") as stream:
            writer = csv.writer(stream, lineterminator="\r\n" if run == 3 else "\n")
            writer.writerow(FIELDS)
            writer.writerows(rows)
        xlsx_path = csv_path.with_suffix(".xlsx")
        workbook = Workbook(write_only=True)
        sheet = workbook.create_sheet(f"Synthetic sales {run}")
        sheet.append(FIELDS)
        for row in rows:
            sheet.append(row)
        workbook.save(xlsx_path)
    return fixture_paths(folder)


def docker(*args):
    result = subprocess.run(["docker", *args], capture_output=True, text=True, encoding="utf-8")
    if result.returncode:
        raise RuntimeError(f"Docker command failed: {result.stderr.strip()}")
    return result.stdout.strip()


def upload(client, compose, path):
    # Reset the cgroup high-water mark before each measurement. Recreate web too
    # so Nginx resolves the current API container IP. Keep the benchmark DB.
    docker(*compose, "up", "-d", "--wait", "--no-deps", "--force-recreate", "api", "web")
    client.get("/api/v1/health").raise_for_status()
    payload = path.read_bytes()
    with httpx.Client(base_url=str(client.base_url), timeout=90, trust_env=False) as upload_client:
        started = perf_counter()
        response = upload_client.post("/api/v1/datasets", files={"file": (path.name, payload)})
        elapsed = perf_counter() - started
    response.raise_for_status()
    result = response.json()
    dataset = result["dataset"]
    if response.status_code != 201 or result["reused"] or dataset["row_count"] != ROWS:
        raise RuntimeError(f"{path.name} did not create a new {ROWS}-row snapshot")
    peak = int(docker(*compose, "exec", "-T", "api", "cat", "/sys/fs/cgroup/memory.peak"))
    return {
        "file": path.name, "sha256": sha256(payload).hexdigest(), "file_bytes": len(payload),
        "status": response.status_code, "reused": result["reused"], "rows": dataset["row_count"],
        "dataset_id": dataset["id"], "seconds": round(elapsed, 4), "peak_mib": round(peak / MIB, 2),
        "passed": elapsed <= 30 and peak <= 768 * MIB,
    }


def check_fixture_parity(client, imports):
    totals = []
    for result in imports:
        response = client.get(f"/api/v1/datasets/{result['dataset_id']}/analytics/overview", params=PERIOD)
        response.raise_for_status()
        totals.append(response.json()["metrics"])
    if any(metrics != totals[0] for metrics in totals[1:]):
        raise RuntimeError("The six encodings of the benchmark fixture produced different KPIs")


def measure(client, method, path, *, budget, body=None):
    durations = []
    for index in range(WARMUP + REQUESTS):
        started = perf_counter()
        response = client.request(method, path, json=body)
        elapsed = (perf_counter() - started) * 1000
        response.raise_for_status()
        if body is not None:
            result = response.json()
            if result["mode"] != "local" or result["status"] != "answered" or result["fallback_reason"] is not None:
                raise RuntimeError("Local Copilot did not answer through its local tool")
        if index >= WARMUP:
            durations.append(elapsed)
    p95 = sorted(durations)[math.ceil(0.95 * REQUESTS) - 1]
    return {"p50_ms": round(median(durations), 1), "p95_ms": round(p95, 1), "max_ms": round(max(durations), 1),
            "requests": REQUESTS, "budget_ms": budget, "passed": p95 <= budget}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, help="Dedicated fresh Compose project, named bizintel-m6-…")
    parser.add_argument("--env-file", type=Path, required=True)
    parser.add_argument("--override", type=Path, required=True, help="Compose override for the separate loopback port")
    parser.add_argument("--url", required=True)
    parser.add_argument("--output", type=Path, required=True, help="Directory for files and benchmark.json")
    parser.add_argument("--fixtures", type=Path, help="Replay previously generated synthetic benchmark files")
    args = parser.parse_args()
    url = urlsplit(args.url)
    if (not args.project.startswith("bizintel-m6-") or url.scheme != "http" or url.hostname != "127.0.0.1"
            or url.port in {None, 8080} or url.path not in {"", "/"} or url.query or url.fragment or url.username):
        parser.error("Use a dedicated bizintel-m6- project at an alternate loopback port")

    compose = ("compose", "-p", args.project, "--env-file", str(args.env_file), "-f", "compose.yaml",
               "-f", str(args.override))
    if docker(*compose, "port", "web", "80") != url.netloc:
        parser.error("The selected Compose project does not own the benchmark URL")
    with httpx.Client(base_url=args.url, timeout=20, trust_env=False) as client:
        initial = client.get("/api/v1/datasets", params={"limit": 1}).raise_for_status().json()
        if initial["total"] != 0:
            parser.error("The benchmark requires an empty database in a dedicated Compose project")
        files = fixture_paths(args.fixtures) if args.fixtures else generate_fixtures(args.output)
        if not all(path.is_file() for path in files):
            parser.error("The directory must contain all six generated benchmark fixtures")
        args.output.mkdir(parents=True, exist_ok=True)
        import_log = args.output / "imports.jsonl"
        import_log.write_text("", encoding="utf-8")
        imports = []
        for path in files:
            result = upload(client, compose, path)
            print(f"{path.name}: {result['seconds']:.3f} s, {result['peak_mib']:.2f} MiB", flush=True)
            imports.append(result)
            with import_log.open("a", encoding="utf-8") as log:
                log.write(json.dumps(result) + "\n")
        if any(len({item[key] for item in imports}) != len(imports) for key in ("sha256", "dataset_id")):
            raise RuntimeError("The upload runs did not use unique files and snapshots")
        check_fixture_parity(client, imports)

        prefix = f"/api/v1/datasets/{imports[0]['dataset_id']}"
        dates = urlencode(PERIOD)
        endpoints = {
            "overview": ("GET", f"/analytics/overview?{dates}", 2000, None),
            "sales": ("GET", f"/analytics/sales?{dates}&group_by=product", 2000, None),
            "customers": ("GET", f"/analytics/customers?{dates}", 2000, None),
            "local_copilot": ("POST", "/copilot", 3000,
                              {**PERIOD, "question": "Doanh thu và lợi nhuận kỳ này?", "locale": "vi", "mode": "local"}),
            "reports_csv": ("GET", f"/reports/summary.csv?{dates}", 2000, None),
        }
        timings = {}
        for name, (method, path, budget, body) in endpoints.items():
            timings[name] = measure(client, method, prefix + path, budget=budget, body=body)
            print(f"{name}: {timings[name]}", flush=True)

    docker_info = json.loads(docker("info", "--format", '{{json .}}'))
    passed = all(item["passed"] for item in [*imports, *timings.values()])
    report = {
        "seed": SEED, "period": PERIOD, "warmup_per_endpoint": WARMUP, "imports": imports, "endpoints": timings,
        "docker": {key: docker_info[key] for key in ("ServerVersion", "OperatingSystem", "NCPU", "MemTotal", "CgroupVersion")},
        "passed": passed,
    }
    (args.output / "benchmark.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
