"""Run against a fresh disposable PostgreSQL database with a migrated schema."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from threading import Barrier
from unittest import TestCase, main, skipUnless
import os

from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError

from app.db import analytics_connection, database_url, datasets, lines, orders, products, customers
from app.repositories.datasets import create_snapshot, find
from app.services.imports import ParsedSales, SalesRow


@skipUnless(os.getenv("BIZINTEL_TEST_TRANSACTIONS") == "1", "Requires a disposable PostgreSQL database")
class TransactionTests(TestCase):
    @classmethod
    def setUpClass(cls):
        url = database_url(migration=True)
        if not url.database or not url.database.startswith("bizintel_test_"):
            raise RuntimeError("Use a fresh test database whose name starts with bizintel_test_")
        cls.engine = create_engine(url, hide_parameters=True)
        cls.row = SalesRow("O1", "L1", "C1", "P1", date(2025, 1, 1), "Alpha", 1, 100, 60)

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def test_analytics_planner_policy_is_local_to_read_only_transaction(self):
        with analytics_connection(self.engine) as connection:
            self.assertEqual(connection.exec_driver_sql("SHOW plan_cache_mode").scalar_one(), "force_custom_plan")
            self.assertEqual(connection.exec_driver_sql("SHOW enable_nestloop").scalar_one(), "off")
            self.assertEqual(connection.exec_driver_sql("SHOW transaction_read_only").scalar_one(), "on")
        with self.engine.begin() as connection:
            self.assertEqual(connection.exec_driver_sql("SHOW plan_cache_mode").scalar_one(), "auto")
            self.assertEqual(connection.exec_driver_sql("SHOW enable_nestloop").scalar_one(), "on")
            self.assertEqual(connection.exec_driver_sql("SHOW transaction_read_only").scalar_one(), "off")

    def test_foreign_keys_block_cross_dataset_references(self):
        with self.engine.begin() as connection:
            first, _ = create_snapshot(connection, ParsedSales([self.row], 0, 0),
                                       content_hash="c" * 64, filename="first.csv", source_format="csv", size=100)
            second, _ = create_snapshot(connection, ParsedSales([replace(self.row, product_id="P2")], 0, 0),
                                        content_hash="d" * 64, filename="second.csv", source_format="csv", size=100)
            with self.assertRaises(IntegrityError) as failure, connection.begin_nested():
                connection.execute(lines.insert().values(
                    dataset_id=second["id"], order_id=self.row.order_id, line_id="L2", product_id=self.row.product_id,
                    quantity=1, unit_price=100, unit_cost=60,
                ))
            self.assertEqual(failure.exception.orig.sqlstate, "23503")
            self.assertIsNotNone(find(connection, dataset_id=first["id"]))
            self.assertIsNone(connection.scalar(select(lines.c.line_id).where(lines.c.line_id == "L2")))

    def test_rollback_after_database_check_failure(self):
        content_hash = "a" * 64
        invalid = replace(self.row, unit_cost=-1)
        tables = (datasets, customers, products, orders, lines)
        with self.engine.connect() as connection:
            before = [connection.scalar(select(func.count()).select_from(table)) for table in tables]
        with self.assertRaises(IntegrityError), self.engine.begin() as connection:
            create_snapshot(connection, ParsedSales([invalid], 0, 0),
                            content_hash=content_hash, filename="rollback.csv", source_format="csv", size=100)
        with self.engine.connect() as connection:
            self.assertIsNone(find(connection, content_hash=content_hash))
            self.assertEqual([connection.scalar(select(func.count()).select_from(table)) for table in tables], before)

    def test_same_hash_race_keeps_one_snapshot(self):
        ready = Barrier(2)
        content_hash = "b" * 64

        def import_sample():
            ready.wait(timeout=5)
            with self.engine.begin() as connection:
                return create_snapshot(connection, ParsedSales([self.row], 0, 0),
                                       content_hash=content_hash, filename="race.csv", source_format="csv", size=100)

        with ThreadPoolExecutor(max_workers=2) as executor:
            first, second = list(executor.map(lambda _: import_sample(), range(2)))
        self.assertEqual(first[0]["id"], second[0]["id"])
        self.assertEqual({first[1], second[1]}, {False, True})
        with self.engine.connect() as connection:
            self.assertEqual(len(connection.execute(select(datasets).where(datasets.c.content_sha256 == content_hash)).all()), 1)


if __name__ == "__main__":
    main(verbosity=2)
