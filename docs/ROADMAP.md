# Lộ trình phát triển

M0 là giai đoạn 01. Giai đoạn 02 triển khai M1, M2 và phần Overview của M3. Giai đoạn 03 hoàn thiện Sales và Customers của M3. Trong giai đoạn 04, Copilot cục bộ đã chạy trên Compose và adapter Gemini tùy chọn đã qua kiểm thử mock. Smoke test live Gemini cần khóa Free Tier. Xem kết quả chạy và kiểm thử hiện tại trong [README](../README.md).

| Milestone | Nội dung | Phụ thuộc | Điều kiện hoàn tất |
| --- | --- | --- | --- |
| M0 · Thiết kế | Chốt phạm vi, schema, KPI, API, Copilot, giao diện và test plan. | Workspace dự án | Các hợp đồng khớp nhau và các rủi ro có hướng kiểm chứng. |
| M1 · Nền tảng | Khởi tạo frontend/backend, Compose local, cấu hình mẫu, migration PostgreSQL, health API và khung điều hướng. | M0 | `docker compose up --build` trên Windows dựng đủ service. Migration chạy trên DB sạch và health kiểm tra được trạng thái. |
| M2 · Dữ liệu | Fixture CSV/XLSX giả lập, parser, validation, transaction, metadata API, Data Sources và template import. | M1 | Luồng chọn file → nhập → chọn dataset hoạt động. Hai định dạng đối chiếu khớp. File sai rollback và import lặp trả cùng ID. |
| M3 · Analytics | Dịch vụ KPI và API cho Overview, Sales, Customers. UI có filter, biểu đồ, bảng và đủ trạng thái. | M2 | Số liệu fixture khớp trên mọi endpoint, có kiểm thử biên ngày và chia cho 0. |
| M4 · Copilot | Tool registry, định tuyến local và evidence trước. Thêm adapter Gemini, Structured Output, fallback và màn hình Copilot. | M3 | Demo local hai ngôn ngữ. Kiểm chứng Gemini với mock, rồi smoke test live khi có cấu hình miễn phí được người dùng chọn. |
| M5 · Báo cáo và cấu hình | Reports preview và CSV, hoàn thiện Settings, chỉnh UX và trải nghiệm responsive. | M3, M4 | File CSV đối chiếu được với preview và dashboard. Settings lưu qua lần khởi động lại. |
| M6 · Chốt MVP | Kiểm thử trên Windows, đo tài nguyên, tài liệu lệnh chạy và kịch bản demo portfolio. | M1–M5 | Đạt các mục Must, lưu kết quả nghiệm thu và ghi rõ trạng thái test Gemini live. |
| M7 · Mở rộng | Đánh giá bất thường, RFM, dự báo, Telegram, đa nguồn, người dùng và phân quyền. | M6 | Lập yêu cầu và thứ tự ưu tiên theo chất lượng dữ liệu, nhu cầu và chi phí triển khai. |

## Kế hoạch giai đoạn 02

1. Chốt và ghi version toolchain sau khi kiểm tra Python, Node.js và Docker trên máy Windows. Tạo bộ khung `frontend/` và `backend/`, cấu hình Compose và `.env.example` chỉ chứa placeholder. Dựng health và migration tối thiểu trước.
2. Tạo bộ fixture giả lập dựa trên [giá trị đối chiếu](TEST_PLAN.md#fixture-đối-chiếu-chuẩn) trong `fixtures/synthetic/`. Bổ sung tình huống dữ liệu thiếu, trùng, nhiều dòng trên một đơn, kỳ rỗng và số 0.
3. Thực hiện một luồng dọc Data Sources từ màn hình qua import API đến PostgreSQL. Chạy migration sạch, test parser, rollback, retry, hai upload đồng thời và giới hạn tài nguyên. Viết lệnh chạy dev/demo thực tế vào README.
4. Bàn giao demo nhập hợp lệ, lỗi theo dòng, import lại và chọn snapshot. Dùng cùng fixture làm điểm bắt đầu cho KPI ở M3.

## Rủi ro và thời điểm kiểm tra

| Rủi ro | Cách xử lý | Khi kiểm tra |
| --- | --- | --- |
| File thực tế thiếu line ID, giá vốn hoặc dùng ngày/số theo locale khác. | Dùng mẫu v1, chẩn đoán có vị trí và ghi nhận các phép ánh xạ cần hỗ trợ sau. | M2 |
| Pandas và XLSX nặng trên Windows hoặc bộ tệp vượt ngân sách. | Đọc theo giới hạn, giới hạn một job parse đồng thời trong một API worker, đo bằng fixture trần và tối ưu phần đo được. | M2, M6 |
| Lịch sử dataset ngắn làm sai cách hiểu về tăng trưởng hoặc khách mới. | Hiển thị kỳ và phạm vi nguồn, làm rõ mẫu số và lịch sử quan sát được. | M3 |
| Gemini đổi model khả dụng, hạn mức hoặc phản hồi biến động. | Model từ môi trường, kiểm thử adapter bằng mock, xác minh cấu hình tại M4 và hoàn thiện demo local. | M4, M6 |
| Dataset chứa thông tin nhạy cảm hoặc log bị lộ. | Demo dùng fixture giả lập. Giới hạn nhãn và dữ liệu gửi provider, kiểm tra log và file chuẩn bị commit. | M2, M4, M6 |
| Local chưa có tài khoản/phân quyền. | Giữ loopback. Rà soát xác thực, phân quyền và vòng đời dữ liệu trước khi mở ra mạng. | M1, M7 |

[Phạm vi MoSCoW](PROJECT_SCOPE.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
