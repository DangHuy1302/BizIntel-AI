# Phạm vi dự án

MVP hướng đến một luồng demo hoàn chỉnh trên Windows. Một người dùng nhập một file bán hàng theo mẫu, chọn bộ dữ liệu và kỳ phân tích, khám phá KPI, hỏi Copilot và tải báo cáo. Người dùng có thể giữ nhiều snapshot để chọn lần lượt trong giao diện.

## Ưu tiên MoSCoW

| Ưu tiên | Phạm vi | Yêu cầu |
| --- | --- | --- |
| Must | Import CSV UTF-8 và Excel XLSX, xác thực dữ liệu, xử lý thiếu và trùng, thông báo kết quả. | FR-01 |
| Must | Overview có KPI, so sánh kỳ, xu hướng, lọc dataset và ngày. | FR-02 |
| Must | Sales theo ngày, tháng, sản phẩm và danh mục. | FR-03 |
| Must | Customers có số khách, phân nhóm mới/quay lại và hành vi mua lặp. | FR-04 |
| Must | Copilot Việt/Anh, chế độ cục bộ, tích hợp Gemini tùy chọn với Function Calling, Structured Output, nguồn bằng chứng và fallback. | FR-05 |
| Must | Báo cáo tổng hợp xem được trong trình duyệt và tải CSV. | FR-06 |
| Must | Settings cho ngôn ngữ mặc định, quyền dùng Gemini và trạng thái cấu hình. | FR-07 |
| Must | Demo local trên Windows, fixture giả lập, giao diện responsive, trạng thái tải, rỗng, lỗi và quy tắc bảo vệ dữ liệu. | NFR-01–NFR-05 |
| Should | Template CSV công khai trong repo và tải trực tiếp từ Data Sources. | FR-01 |
| Should | Bảo toàn bộ lọc khi tải lại ứng dụng và hiển thị trình tạo file demo có hướng dẫn. | UI/UX, M2–M6 |
| Could | Thêm mẫu câu hỏi theo ngữ cảnh và nút sao chép phần trả lời của Copilot. | UI/UX, M4 |
| Won't trong MVP | Dự báo, bất thường, RFM, Telegram Bot, người dùng/phân quyền, tích hợp và hợp nhất nhiều nguồn. | M7 |
| Won't trong MVP | Lập lịch báo cáo, PDF/Excel export, dữ liệu realtime, tùy biến KPI và triển khai Internet công khai. | Đánh giá sau M6 |

Điều kiện chốt MVP là đạt tất cả mục Must trên fixture chuẩn, chạy được demo bằng Compose, và có hướng dẫn tiếp tục khi Gemini thiếu key hoặc gặp lỗi. [Yêu cầu](REQUIREMENTS.md) · [Lộ trình](ROADMAP.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
