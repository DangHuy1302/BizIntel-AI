"""Run against a fresh disposable PostgreSQL database with a migrated schema."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from threading import Barrier
from unittest import TestCase, main, skipUnless
import os

from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError

from app.db import database_url, datasets, lines, orders, products, customers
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

    def test_rollback_after_database_check_failure(self):
        content_hash = "a" * 64
        invalid = replace(self.row, unit_cost=-1)
        with self.assertRaises(IntegrityError), self.engine.begin() as connection:
            create_snapshot(connection, ParsedSales([invalid], 0, 0),
                            content_hash=content_hash, filename="rollback.csv", source_format="csv", size=100)
        with self.engine.connect() as connection:
            self.assertIsNone(find(connection, content_hash=content_hash))
            for table in (datasets, customers, products, orders, lines):
                self.assertIsNone(connection.execute(select(table).limit(1)).first())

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
            self.assertEqual(len(connection.execute(select(datasets)).all()), 1)


if __name__ == "__main__":
    main(verbosity=2)
