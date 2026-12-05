# Yêu cầu và tiêu chí nghiệm thu

Các mã FR và NFR liên kết với [kế hoạch kiểm thử](TEST_PLAN.md). Bảng quy tắc dưới đây là chuẩn nghiệp vụ chung cho API, Reports và Copilot.

## Yêu cầu chức năng

| ID | Yêu cầu | Tiêu chí nghiệm thu |
| --- | --- | --- |
| FR-01 | Nhập và chọn dataset từ CSV/XLSX. | Hai định dạng của cùng fixture cho KPI giống nhau. Bỏ dòng trống, ghi nhận danh mục thiếu, loại trùng khớp hoàn toàn và báo lỗi có vị trí với dữ liệu thiếu bắt buộc hoặc trùng xung đột. File lỗi để lại dữ liệu nghiệp vụ nguyên vẹn. Retry cùng nội dung trả cùng ID. Data Sources liệt kê và cho chọn dataset đã nhập. |
| FR-02 | Tổng quan theo dataset và kỳ. | Hiển thị doanh thu, lợi nhuận gộp, đơn hàng, khách, tăng trưởng doanh thu và chuỗi ngày. Giá trị và kỳ so sánh khớp fixture. Thay dataset hoặc khoảng ngày cập nhật kết quả và provenance. |
| FR-03 | Phân tích doanh thu và lợi nhuận. | Có chuỗi theo ngày/tháng, bảng sản phẩm/danh mục có phân trang và xếp hạng theo chỉ số đang chọn. Cộng các nhóm đầy đủ cho kết quả bằng tổng cùng kỳ. Tổng số đơn/khách lấy trực tiếp từ KPI vì có thể xuất hiện trong nhiều nhóm. |
| FR-04 | Phân tích khách hàng. | Tổng số khách, khách mới, khách quay lại, khách mua lặp và tỷ lệ mua lặp khớp fixture, kể cả khách có lịch sử trước kỳ. |
| FR-05 | Copilot dựa trên dữ liệu. | Câu hỏi thuộc nhóm hỗ trợ cho kết quả tiếng Việt hoặc tiếng Anh, có nguồn, kỳ và bằng chứng. Tool hoặc phản hồi Gemini sai schema, lỗi dịch vụ và hết quota chuyển sang phân tích cục bộ. Câu hỏi mơ hồ hoặc ngoài phạm vi yêu cầu làm rõ. Kỳ rỗng có trạng thái riêng. |
| FR-06 | Xem và tải báo cáo. | Bản xem trước và CSV có cùng dataset, kỳ hiện tại, kỳ so sánh, đơn vị và KPI như Overview và Customers. Tải đúng kết quả với bộ lọc hiện hành và phân biệt giá trị rỗng với 0. |
| FR-07 | Cấu hình hệ thống và AI. | Người dùng đổi ngôn ngữ mặc định và quyền Gemini, giữ được sau khi khởi động lại. Settings phân biệt tắt, thiếu cấu hình và cấu hình sẵn. API không trả giá trị khóa. Khi thiếu cấu hình, phân tích cục bộ vẫn mở được. |

## Hợp đồng đầu vào bán hàng v1

- Một hàng dữ liệu biểu diễn một dòng đơn hàng. Tên cột sau khi xóa khoảng trắng đầu cuối phải khớp, có thể đổi thứ tự. Cột lạ, tên cột trùng và thiếu cột bắt buộc báo lỗi. CSV dùng dấu phẩy, UTF-8 có hoặc không BOM. XLSX có đúng một worksheet, ở trạng thái hiển thị và có bảng bắt đầu ở hàng 1. Ô công thức trong bảng bị từ chối, kể cả ô có kết quả lưu sẵn.
- Tối đa 10 MiB/file, 50.000 hàng sau header trước chuẩn hóa, tính cả hàng trống trong phạm vi đọc. Với XLSX, tổng kích thước giải nén tối đa 50 MiB. File rỗng hoặc chỉ còn header và hàng trống báo lỗi.
- Xóa khoảng trắng đầu cuối của chuỗi. Bỏ hàng trống hoàn toàn và đếm vào `skipped_blank_rows`. Danh mục vắng mặt hoặc trống được lưu `null`, đếm vào `missing_category_rows` trên các hàng giữ lại và hiển thị là «Chưa phân loại».
- Sau chuẩn hóa, khóa dòng là `(order_id, line_id)`. Với khóa trùng, giữ dòng đầu và đếm các dòng trùng hoàn toàn vào `duplicate_rows`. Nếu cùng khóa nhưng khác nội dung, từ chối file. Các dòng cùng đơn cần thống nhất ngày và mã khách. Các dòng cùng sản phẩm cần thống nhất tên và danh mục sau chuẩn hóa, kể cả danh mục trống.
- Tính toán và lưu `unit_price`, `unit_cost` ở kiểu số chính xác. Giá vốn thiếu cần sửa tại nguồn. Số 0 hợp lệ cho giá và giá vốn. Giữ nguyên định danh có số 0 ở đầu bằng cách đọc CSV theo kiểu text và yêu cầu ô định danh XLSX là text.

| Cột | Bắt buộc | Kiểu và miền giá trị |
| --- | --- | --- |
| `order_id`, `line_id`, `customer_id`, `product_id` | Có | Chuỗi phân biệt hoa thường, khớp `[A-Za-z0-9][A-Za-z0-9._-]{0,63}`. Dùng mã khách giả danh. |
| `order_date` | Có | ISO `YYYY-MM-DD` hoặc ô ngày XLSX có giờ bằng 00:00:00 nếu biểu diễn dạng datetime, từ 1901-01-01 đến 2099-12-31. |
| `product_name` | Có | Chuỗi sau trim từ 1 đến 128 ký tự. |
| `category` | Tùy chọn | Chuỗi sau trim tối đa 128 ký tự hoặc `null`. |
| `quantity` | Có | Số nguyên từ 1 đến 1.000.000. |
| `unit_price`, `unit_cost` | Có | Số nguyên VND từ 0 đến 999.999.999; CSV dùng chữ số không có dấu phân tách. |

Lỗi toàn file áp dụng rollback hoàn toàn. Phản hồi dữ liệu sai trả tối đa 50 vấn đề với mã lỗi, cột nếu xác định được và vị trí hàng vật lý bắt đầu từ 1. Header là hàng 1. Đối với bản ghi CSV có nhiều dòng, dùng dòng vật lý bắt đầu của bản ghi. Đặt cờ rút gọn khi còn vấn đề vượt giới hạn trả về. Hai upload thành công có cùng SHA-256 của bytes nguồn trả cùng một dataset đã commit, kể cả khi ghi song song.

## Quy tắc KPI

- Phạm vi phân tích là một dataset, theo `[from, to)` với ngày bắt đầu bao gồm và ngày kết thúc loại trừ. UI hiển thị hai đầu ngày bao gồm và chuyển đổi khi gửi API. Kỳ mặc định kết thúc sau ngày mới nhất một ngày, lấy tối đa 30 ngày và bắt đầu tại ngày sớm nhất nếu dataset ngắn hơn. Kỳ người dùng chọn dài tối đa 366 ngày. Giao dịch dùng ngày kinh doanh trong file.
- Kỳ trước kết thúc tại `from` và dài đúng bằng kỳ hiện tại. Một kỳ có dữ liệu nếu chứa ít nhất một dòng bán. Khi kỳ rỗng, tổng tiền và số đếm bằng 0, tỷ lệ không xác định là `null`, chuỗi xu hướng rỗng và `has_data=false`. Trong kỳ có dữ liệu, các ngày hoặc tháng không có giao dịch có tổng tiền bằng 0 trên biểu đồ.
- Tiền được tính chính xác, trả dưới dạng chuỗi số nguyên có thể mang dấu âm. Tỷ lệ theo đơn vị phần trăm trả dưới dạng chuỗi decimal, làm tròn half-up đến hai chữ số sau dấu chấm, hoặc `null` nếu không xác định. Sắp xếp số liệu theo giá trị trước định dạng.

| Chỉ số | Công thức |
| --- | --- |
| `revenue` | Tổng `quantity × unit_price` của các dòng trong kỳ. |
| `gross_profit` | Tổng `quantity × (unit_price − unit_cost)` trong kỳ. Đây là lợi nhuận gộp. |
| `orders` | Số `order_id` phân biệt trong kỳ. |
| `customers` | Số `customer_id` phân biệt có đơn trong kỳ. |
| `gross_margin_pct` | `100 × gross_profit / revenue` khi doanh thu lớn hơn 0. Trả `null` khi mẫu số bằng 0. |
| `average_order_value` | `revenue / orders`, làm tròn half-up tới 1 VND. Trả `null` khi không có đơn. |
| `revenue_growth_pct` | `100 × (doanh thu kỳ hiện tại − doanh thu kỳ trước) / doanh thu kỳ trước` khi kỳ hiện tại có dữ liệu và doanh thu kỳ trước lớn hơn 0. Các trường hợp còn lại trả `null`. |
| `new_customers`, `returning_customers` | Trong số khách có đơn trong kỳ, nhóm mới có đơn đầu tiên trong lịch sử dataset nằm trong kỳ. Nhóm quay lại có đơn đầu tiên trước kỳ. Hai nhóm cộng lại bằng `customers`. |
| `repeat_customers`, `repeat_rate_pct` | Khách mua lặp có từ hai đơn phân biệt trong kỳ. Tỷ lệ là `100 × repeat_customers / customers`, trả `null` khi số khách bằng 0. |
| `returning_rate_pct` | `100 × returning_customers / customers`, trả `null` khi số khách bằng 0. |
| `average_customer_revenue` | `revenue / customers`, làm tròn half-up tới 1 VND, trả `null` khi số khách bằng 0. |

## Yêu cầu phi chức năng

| ID | Yêu cầu | Tiêu chí nghiệm thu |
| --- | --- | --- |
| NFR-01 | Chạy được trên Windows với Docker Compose. | Checkout sạch chạy được web, API, migration và PostgreSQL theo hướng dẫn. Demo cục bộ chạy khi thiếu Gemini API key. |
| NFR-02 | Độ tin cậy và hiệu năng trên máy cá nhân. | Đạt ngưỡng tham chiếu trong kế hoạch kiểm thử. Import giữ tính nguyên tử. Request có ID tương quan và giới hạn timeout. |
| NFR-03 | Bảo vệ dữ liệu và bí mật. | Chỉ mở cổng web trên localhost. Khóa Gemini chỉ ở backend. Log và lỗi đã lược bỏ dữ liệu nhạy cảm. Gemini chỉ gọi khi có quyền và lựa chọn rõ ràng. Quản lý upload, cấu hình và export theo thiết kế. |
| NFR-04 | Responsive và khả năng truy cập. | Các tác vụ chính dùng được trên màn hình 360 px và desktop. Có nhãn, focus, thao tác bàn phím, trạng thái tải/rỗng/lỗi và cách đọc số liệu tương đương cho biểu đồ. |
| NFR-05 | Khả năng bảo trì và trình diễn. | Module tách trách nhiệm. Fixture giả lập đi kèm giá trị đối chiếu. Tài liệu có hướng dẫn chạy và demo sau triển khai. Kiểm thử chốt MVP dựa trên yêu cầu và lưu được kết quả. |

[Hợp đồng REST](API_DESIGN.md) · [Thiết kế dữ liệu](DATABASE_DESIGN.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
