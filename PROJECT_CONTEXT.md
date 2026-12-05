# Bối cảnh dự án

## Người dùng và mục tiêu

BizIntel AI là dự án cá nhân của Bùi Đăng Huy dùng để trình diễn năng lực Software Development, Artificial Intelligence, Business Intelligence và Data Analytics khi ứng tuyển thực tập. Người dùng mục tiêu của bản demo là một chủ cửa hàng hoặc chuyên viên phân tích cần kiểm tra số liệu bán hàng từ bảng tính và giải thích biến động cho người ra quyết định.

Luồng demo mục tiêu bắt đầu với một file bán hàng giả lập. Người dùng nhập file, kiểm tra phạm vi dữ liệu, đối chiếu KPI giữa dashboard, Copilot và báo cáo, rồi tải CSV. Một người xem demo phải phân biệt được số liệu, cách tính và khoảng thời gian sử dụng.

## Quyết định kỹ thuật

| ID | Quyết định | Lý do |
| --- | --- | --- |
| DEC-01 | React SPA, FastAPI modular monolith và PostgreSQL, chạy cục bộ qua Compose. | Giữ một backend triển khai và một đường tính KPI, phù hợp nguồn lực máy cá nhân. |
| DEC-02 | Mỗi lần nhập file hợp lệ tạo một dataset bất biến. Chọn dataset bằng ID trên mọi luồng phân tích. | Truy vết nguồn, mở lại báo cáo theo cùng dữ liệu và tránh cộng dồn giữa các file. |
| DEC-03 | Import đồng bộ có giới hạn, toàn bộ dữ liệu nghiệp vụ ghi trong một transaction. | Giữ luồng triển khai đơn giản, rollback sạch và xử lý được retry cùng nội dung file. |
| DEC-04 | Một hợp đồng sales line, đơn vị VND, ngày kinh doanh theo lịch của dataset. | Định nghĩa KPI rõ ràng, kiểm thử được trên file nhỏ và so sánh chính xác. |
| DEC-05 | Một dịch vụ KPI, tool đọc có kiểu dữ liệu, phản hồi dựng từ bằng chứng. Gemini tắt mặc định. | Dashboard, Reports và Copilot dùng cùng số liệu. Demo có thể chạy cục bộ. |
| DEC-06 | Báo cáo MVP theo mẫu cố định có bản xem trước và CSV tổng hợp. | Đủ cho luồng đối chiếu và xuất dữ liệu trong demo. |
| DEC-07 | Chạy cho một người dùng trên loopback. Cấu hình AI không nhạy cảm lưu trong PostgreSQL. Bí mật và giới hạn vận hành đọc từ môi trường backend. | Giữ đơn giản cho demo cục bộ và tách khóa khỏi trình duyệt. |

## Giả định và giới hạn

- File biểu diễn giao dịch bán đã ghi nhận, có mã đơn, mã dòng, mã khách, mã sản phẩm và giá vốn. Giá và vốn là số nguyên VND theo đơn vị. Doanh thu và lợi nhuận là chỉ số bán hàng theo dữ liệu nhập.
- Các loại giao dịch như hoàn tiền, thuế, tỷ giá và chi phí hoạt động cần mô hình riêng khi mở rộng. Kết luận về khách mới áp dụng trong lịch sử có mặt trong từng dataset.
- Một lần nhập tối đa 10 MiB và 50.000 dòng dữ liệu. Thiết bị tham chiếu và ngưỡng hiệu năng MVP được nêu trong [kế hoạch kiểm thử](docs/TEST_PLAN.md).
- Người dùng chuẩn bị file theo mẫu chuẩn. Mỗi dataset giữ metadata nguồn và các bản ghi chuẩn hóa. File gốc chỉ dùng trong lúc xử lý.
- Bản demo Copilot hỗ trợ câu hỏi và câu trả lời tiếng Việt và tiếng Anh. M4 bật quyền Gemini qua cấu hình backend, cần khóa và model hợp lệ, và người dùng chủ động chọn Gemini trên từng lượt. Giao diện Settings thuộc M5.

Các điều kiện nghiệm thu chi tiết nằm trong [Requirements](docs/REQUIREMENTS.md). Các điều chỉnh phạm vi cần phản ánh tại [Project Scope](docs/PROJECT_SCOPE.md).
