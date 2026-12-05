# Quy tắc phát triển BizIntel AI

- Đọc [bối cảnh dự án](PROJECT_CONTEXT.md), [yêu cầu](docs/REQUIREMENTS.md) và tài liệu của module trước khi sửa. Kiểm tra trạng thái workspace và bảo toàn những thay đổi của người dùng.
- Thực hiện milestone được giao. Ở giai đoạn 01, tạo và kiểm tra tài liệu. Chỉ tạo repository từ xa, push hoặc bật dịch vụ có chi phí khi người dùng yêu cầu rõ.
- Viết tên file mã nguồn, identifier và commit message bằng tiếng Anh. Ưu tiên tiếng Việt cho tài liệu dự án. Ghi trạng thái triển khai theo những gì đã chạy và kiểm thử.
- Giữ API, nghiệp vụ, nhập liệu, truy cập dữ liệu và adapter Gemini thành các module trong một backend. Ưu tiên hàm và service sẵn có. Khởi đầu với Docker Compose và các phụ thuộc cần cho milestone.
- Tập trung công thức KPI tại dịch vụ phân tích. Dashboard, Reports và Copilot phải dùng API hoặc service chung. Giữ kiểu decimal cho tiền, áp dụng cùng phạm vi ngày và phạm vi dataset, kiểm thử biên kỳ và mẫu số bằng 0.
- Thiết kế migration có thể áp dụng trên PostgreSQL sạch. Xử lý nguyên tử khi nhập file, kiểm thử retry và ràng buộc đồng thời khi thay logic nhập. Truy vấn luôn truyền dataset ID đã xác thực và tham số lọc qua SQLAlchemy.
- Copilot chỉ truy cập công cụ đọc trong danh sách cho phép. Xác thực tên tool, tham số, kỳ, bằng chứng và schema phản hồi. Dựng số liệu từ kết quả backend. Giữ chế độ cục bộ hoạt động khi Gemini tắt hoặc lỗi.
- Đọc bí mật từ biến môi trường ở backend. Tránh ghi khóa, nội dung câu hỏi, dữ liệu hàng và nội dung phản hồi của nhà cung cấp vào log. Chỉ commit fixture tổng hợp, ghi rõ là dữ liệu giả lập. Giữ file riêng tư và file tạm trong thư mục đã loại trừ.
- Dùng loading, empty và error state cho các tác vụ gọi API. Duy trì khả năng dùng bàn phím và hiển thị rõ phạm vi dữ liệu trên biểu đồ, báo cáo, Copilot.
- Khi thay đổi hợp đồng, cập nhật tài liệu API, quy tắc nghiệp vụ và kiểm thử liên quan trong cùng thay đổi. Chạy các kiểm tra sát phạm vi công việc và báo rõ phần còn thiếu bằng chứng.
- Giới hạn chỉnh sửa trong workspace dự án. Kiểm tra diff và tệp chuẩn bị commit để phát hiện secrets, dữ liệu riêng tư và thay đổi ngoài phạm vi.
