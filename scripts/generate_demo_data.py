"""Build the seeded synthetic sales CSV. No customer or product source data is used."""

import argparse
import csv
from datetime import date, timedelta
from itertools import accumulate
from pathlib import Path
from random import Random

SEED = 20250301
YEAR_START = date(2025, 1, 1)
OUTPUT = Path(__file__).resolve().parents[1] / "fixtures" / "synthetic" / "business-demo.csv"
FIELDS = (
    "order_id", "line_id", "order_date", "customer_id", "product_id",
    "product_name", "category", "quantity", "unit_price", "unit_cost",
)

CATALOG = (
    ("Thiết bị văn phòng", ("Bàn phím", "Chuột không dây", "Giá đỡ màn hình", "Hub USB"), 260_000),
    ("Đồ dùng nhà bếp", ("Bình giữ nhiệt", "Bộ ly thủy tinh", "Khay gỗ", "Hộp đựng thực phẩm"), 185_000),
    ("Văn phòng phẩm", ("Sổ kẻ ngang", "Bộ bút gel", "Lịch để bàn", "Túi hồ sơ"), 58_000),
    ("Sắp xếp nhà cửa", ("Giỏ vải", "Kệ treo nhỏ", "Hộp lưu trữ", "Móc treo"), 124_000),
    ("Di chuyển", ("Túi đeo chéo", "Túi chống sốc", "Ví du lịch", "Balo gọn nhẹ"), 220_000),
    ("Ánh sáng", ("Đèn bàn LED", "Đèn đọc sách", "Đèn ngủ", "Đèn cảm biến"), 195_000),
)


def sales_rows():
    rng = Random(SEED)
    products = []
    for category, names, base_price in CATALOG:
        for index, name in enumerate(names):
            price = base_price + index * (base_price // 5)
            cost = price * rng.randint(54, 76) // 100
            products.append((f"SKU-{len(products) + 1:03}", name, category, price, cost))
    product_weights = [rng.randint(2, 14) for _ in products]

    # Synthetic shoppers join throughout the year and retain different visit propensities.
    customers = [(0, rng.randint(1, 9)) for _ in range(420)]
    customers += [(rng.randrange(1, 355), rng.randint(1, 7)) for _ in range(880)]
    customers.sort()
    order = 0
    for day in range(365):
        order_date = YEAR_START + timedelta(days=day)
        active_weights = list(accumulate(weight for joined, weight in customers if joined <= day))
        order_volume = 14 + day // 23 + rng.randint(-5, 6)
        if order_date.weekday() in (5, 6):
            order_volume += 5
        if order_date.month in (11, 12):
            order_volume += 8
        for _ in range(order_volume):
            order += 1
            buyer = rng.choices(range(1, len(active_weights) + 1), cum_weights=active_weights)[0]
            basket = rng.choices((1, 2, 3), weights=(50, 37, 13))[0]
            for line, index in enumerate(rng.choices(range(len(products)), weights=product_weights, k=basket), 1):
                product_id, name, category, price, cost = products[index]
                discount = rng.choices((100, 92, 84), weights=(80, 15, 5))[0]
                quantity = rng.choices((1, 2, 3, 4), weights=(65, 23, 9, 3))[0]
                yield (f"DEMO-{order:05}", f"L{line}", order_date.isoformat(), f"CUST-{buyer:04}",
                       product_id, name, category, quantity, price * discount // 100, cost)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    output = parser.parse_args().output
    with output.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(FIELDS)
        writer.writerows(sales_rows())


if __name__ == "__main__":
    main()
