# Hướng dẫn sử dụng BizIntel AI

Khởi động Docker Compose theo [README](../README.md#chạy-trên-windows), rồi mở `http://127.0.0.1:8080`. Bản MVP phục vụ một người dùng trên máy cục bộ. Mỗi dataset là một bản ghi cố định của file tại lần nhập đầu tiên.

## Nhập và chọn nguồn

1. Mở **Data Sources**. Tải CSV hoặc XLSX 7 dòng để đối chiếu số liệu, hoặc dùng CSV bán hàng năm 2025 để xem xu hướng. Các tệp mẫu đều là dữ liệu giả lập.
2. Chọn tệp rồi bấm **Nhập dữ liệu**. Hệ thống kiểm tra cột, kiểu dữ liệu, ngày, giá vốn và dòng trùng. File XLSX cần một worksheet hiển thị, với header ở dòng 1 và mã định danh lưu dạng văn bản. Giới hạn mỗi tệp là 10 MiB và 50.000 dòng.
3. Nếu tệp lỗi, đọc mã lỗi, cột và số dòng, sửa file rồi nhập lại. Kết quả thành công cho biết số dòng lưu, dòng trống đã bỏ, dòng trùng và dòng thiếu danh mục. Nhập lại đúng bytes của file sẽ dùng lại dataset đã có.
4. Dùng **Mở Overview** hoặc nút **Mở** trong cột **Phân tích** của danh sách nguồn. Có thể đổi dataset tại đầu mỗi màn hình phân tích.

## Xem KPI theo kỳ

Chọn **Từ ngày**, **Đến hết ngày**, rồi chọn **Áp dụng**. Hai ngày đều tính vào kỳ trên giao diện. Kỳ trước dài bằng kỳ đã chọn và kết thúc ngay trước ngày bắt đầu kỳ hiện tại. Khi đổi dataset, ứng dụng chọn tối đa 30 ngày cuối của dataset mới. Các liên kết giữa dashboard, Copilot và Reports giữ bộ lọc trong URL.

| Màn hình | Cách đọc |
| --- | --- |
| Overview | Xem doanh thu, lợi nhuận gộp, đơn, khách và tăng trưởng. Mở bảng dưới biểu đồ để đọc giá trị mỗi ngày. |
| Sales | Chuyển nhóm ngày/tháng, chọn sản phẩm hoặc danh mục, rồi sắp theo doanh thu hoặc lợi nhuận. Các thẻ KPI tính trên toàn kỳ. |
| Customers | Khách mới có đơn đầu tiên trong kỳ theo lịch sử dataset. Khách quay lại từng mua trước kỳ. Khách mua lặp có từ hai đơn phân biệt trong kỳ. Bảng xếp hạng có mã khách, số đơn và ngày mua. |
| Reports | Đối chiếu chỉ số hai kỳ. **Xuất CSV** dùng bộ lọc hiện tại. Trong CSV, `to` là ngày loại trừ, ô rỗng là chỉ số chưa xác định và `0` là giá trị bằng không. |

## Hỏi AI Copilot

Chọn nguồn, kỳ và ngôn ngữ trả lời. Chọn câu hỏi mẫu hoặc nhập câu như “Doanh thu và lợi nhuận kỳ này?”. Copilot dùng Local mặc định. Mở mục bằng chứng để kiểm tra chỉ số, nguồn và ngày. Đổi kỳ bằng bộ lọc trước khi hỏi về giai đoạn khác. Mỗi lượt phân tích câu hỏi hiện tại. Nếu ứng dụng cần làm rõ, dùng một câu mẫu hoặc hỏi rõ KPI cần xem.

Để sử dụng Gemini, khai báo khóa Free Tier và model trong `.env` cục bộ, cấp quyền trong Settings và chọn Gemini cho lượt hỏi. Khi tích hợp thiếu cấu hình hoặc lỗi, thông báo của Copilot cho biết lý do chuyển sang Local. Bản MVP đã kiểm chứng chế độ Local và hai pha Gemini qua SDK giả lập. [Hướng dẫn smoke test live](MVP_ACCEPTANCE.md#smoke-test-gemini-live)

## Cấu hình và xử lý sự cố

- Trong **Settings**, chọn tiếng Việt hoặc tiếng Anh và bấm lưu. PostgreSQL giữ ngôn ngữ và quyền Gemini qua lần khởi động lại API. **Configured** cho biết backend thấy đủ hai biến môi trường. Khả năng gọi được model cần smoke test live.
- Khi kỳ trống, đổi khoảng ngày hoặc kiểm tra độ phủ của dataset trong Data Sources. Reports vẫn cho tải CSV của kỳ rỗng.
- Khi API lỗi, dùng **Thử lại** và lưu mã yêu cầu nếu cần xem log API. Khi hệ thống chưa sẵn sàng, kiểm tra `docker compose ps` và `/api/v1/health`.
- Dùng `Tab` để qua các bộ lọc, nút tác vụ và vùng bảng. `Enter` mở bảng dưới biểu đồ hoặc menu mobile. `Escape` đóng menu mobile và trả focus về nút menu.
