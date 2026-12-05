# Dữ liệu giả lập

Hai tệp sales-demo chứa cùng bảy dòng đơn hàng giả lập. Mã khách và sản phẩm chỉ dùng để kiểm thử. Kỳ từ 04/01/2025 đến hết 06/01/2025 có doanh thu 550 VND, lợi nhuận gộp 210 VND, 4 đơn, 3 khách và tăng trưởng doanh thu 120%. Xem [kế hoạch kiểm thử](../../docs/TEST_PLAN.md#fixture-đối-chiếu-chuẩn).

`business-demo.csv` là dữ liệu tổng hợp sinh từ seed cố định `20250301`. Tệp gồm 14.602 dòng bán hàng trong năm 2025, với 24 sản phẩm giả lập thuộc 6 danh mục và mã khách do chương trình sinh. Tần suất mua, xu hướng theo mùa và giá trị bán được tạo để trình diễn dashboard. Tạo lại từ thư mục gốc bằng `python scripts/generate_demo_data.py`.
