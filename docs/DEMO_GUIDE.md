# Kịch bản demo portfolio

Thời lượng khoảng 4 phút. Người trình bày là **Bùi Đăng Huy**. Mở ứng dụng qua Docker Compose, để giao diện tiếng Việt và dùng Local Copilot. Chuẩn bị fixture 7 dòng và nhập trước CSV tổng hợp 14.602 dòng để chuyển sang phần biểu đồ nhanh. [Chạy ứng dụng](../README.md#chạy-trên-windows) · [Các fixture giả lập](../fixtures/synthetic/README.md)

| Thời gian | Thao tác | Điểm trình bày |
| --- | --- | --- |
| 0:00–0:35 | Mở Data Sources, chọn `sales-demo.csv` hoặc `sales-demo.xlsx` và nhập. | Từ một bảng tính có thể tạo nguồn phân tích tái sử dụng. Chỉ vào 7 dòng hợp lệ, 3 dòng chưa phân loại và dataset được lưu. |
| 0:35–1:20 | Mở Overview, nhập kỳ 04/01/2025 đến hết 06/01/2025. | Doanh thu 550 VND, lợi nhuận gộp 210 VND, 4 đơn, 3 khách, tăng trưởng 120% từ 250 VND. Mở bảng số liệu dưới biểu đồ. |
| 1:20–2:15 | Mở Sales, chọn `business-demo.csv`, chọn tháng 7–12/2025 rồi nhóm theo tháng. Xem xếp hạng sản phẩm. Sang Customers và xem tần suất mua cùng ngày mua đầu tiên. | Sales cho biết nhóm đóng góp doanh thu. Customers phân biệt từng mua trước kỳ với mua từ hai lần trong kỳ. |
| 2:15–3:10 | Sang AI Copilot, chọn fixture 7 dòng và lại chọn đúng kỳ 04–06/01/2025. Hỏi “Doanh thu và lợi nhuận kỳ này?” rồi mở bằng chứng. | Copilot truy vấn cùng dịch vụ Analytics và hiển thị nguồn, kỳ, doanh thu 550 VND và lợi nhuận 210 VND. |
| 3:10–3:45 | Mở Reports qua sidebar, xem bảng hai kỳ và tải CSV. | Bản xem trước và file có cùng snapshot, kỳ và KPI. Dòng `revenue` chứa `550` và `250`. |
| 3:45–4:20 | Mở Settings, đổi sang tiếng Anh, lưu và tải lại trang. Khôi phục ngôn ngữ sau demo. | PostgreSQL giữ tùy chọn. Trình bày kết quả nghiệm thu, benchmark và giới hạn triển khai một người dùng cục bộ. |

Nếu ứng dụng đã có fixture 7 dòng, lần nhập lại hiện thông báo tái sử dụng. Có thể mở kỳ 07/01/2025 để minh họa trạng thái rỗng và cách Reports phân biệt 0 với ô chưa xác định. [Ảnh giao diện](../README.md#ảnh-giao-diện-thực-tế) · [Ma trận nghiệm thu](MVP_ACCEPTANCE.md) · [Kết quả hiệu năng](PERFORMANCE_REPORT.md)
