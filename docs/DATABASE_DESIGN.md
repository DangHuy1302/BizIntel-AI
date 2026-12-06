# Thiết kế cơ sở dữ liệu

PostgreSQL lưu snapshot đã nhập cùng metadata nguồn. Mỗi dòng nghiệp vụ thuộc một dataset qua khóa chính và khóa ngoại ghép. Tên và mã nguồn được chuẩn hóa theo [hợp đồng nhập](REQUIREMENTS.md#hợp-đồng-đầu-vào-bán-hàng-v1).

## ERD

```mermaid
erDiagram
    DATASETS ||--|{ CUSTOMERS : contains
    DATASETS ||--|{ PRODUCTS : contains
    CUSTOMERS ||--|{ SALES_ORDERS : places
    SALES_ORDERS ||--|{ SALES_LINES : includes
    PRODUCTS ||--|{ SALES_LINES : appears_in

    DATASETS {
        uuid id PK
        char content_sha256 UK
        varchar original_name
        varchar source_format
        integer file_size_bytes
        timestamptz imported_at
        date min_order_date
        date max_order_date
        integer row_count
        integer skipped_blank_rows
        integer duplicate_rows
        integer missing_category_rows
    }
    CUSTOMERS {
        uuid dataset_id PK,FK
        varchar customer_id PK
    }
    PRODUCTS {
        uuid dataset_id PK,FK
        varchar product_id PK
        varchar product_name
        varchar category
    }
    SALES_ORDERS {
        uuid dataset_id PK,FK
        varchar order_id PK
        varchar customer_id FK
        date order_date
    }
    SALES_LINES {
        uuid dataset_id PK,FK
        varchar order_id PK,FK
        varchar line_id PK
        varchar product_id FK
        integer quantity
        numeric unit_price
        numeric unit_cost
    }
    APP_SETTINGS {
        smallint id PK
        varchar default_locale
        boolean gemini_enabled
    }
```

## Bảng và ràng buộc

Tất cả trường bắt buộc `NOT NULL`, ngoại trừ `products.category`. Khóa ghép trong bảng dưới đây mô tả đầy đủ ràng buộc được giản lược trong ERD.

| Bảng | Khóa và ràng buộc |
| --- | --- |
| `datasets` | PK `id`. UNIQUE `content_sha256` có 64 ký tự hex thường. `source_format` thuộc `csv\|xlsx`. `original_name` là basename an toàn tối đa 255 ký tự. `imported_at` ghi UTC. Kiểm tra dải ngày theo hợp đồng nguồn, `min_order_date <= max_order_date`, `file_size_bytes` trong 1–10.485.760 và `row_count` trong 1–50.000. Các bộ đếm khác không âm, `missing_category_rows <= row_count`, tổng số dòng giữ lại, trống và trùng không vượt 50.000. |
| `customers` | PK `(dataset_id, customer_id)`. FK `dataset_id → datasets.id`. Chỉ giữ mã giả danh từ nguồn. |
| `products` | PK `(dataset_id, product_id)`. FK `dataset_id → datasets.id`. Tên và danh mục tuân theo độ dài hợp đồng. |
| `sales_orders` | PK `(dataset_id, order_id)`. FK `(dataset_id, customer_id) → customers`. Một đơn mang một ngày kinh doanh và một khách hàng. |
| `sales_lines` | PK `(dataset_id, order_id, line_id)`. FK `(dataset_id, order_id) → sales_orders` và `(dataset_id, product_id) → products`. `quantity` là integer hợp lệ. `unit_price`, `unit_cost` dùng `numeric(9,0)` có CHECK phạm vi, parser từ chối đầu vào có phần lẻ trước khi lưu. |
| `app_settings` | PK `id` với CHECK `id = 1`. Migration seed đúng một hàng với `default_locale = 'vi'`, `gemini_enabled = false`. Locale thuộc `vi\|en`. |

Migration `0002_app_settings_update` cấp cho tài khoản API quyền UPDATE đúng hai cột `default_locale` và `gemini_enabled`. PATCH chỉ cập nhật các trường đã gửi, vì vậy các cập nhật trên hai cột khác nhau có thể thực hiện độc lập.

- Ràng buộc khai báo dùng hành vi xóa mặc định `NO ACTION`. MVP coi snapshot bất biến sau khi import thành công, không có REST API cập nhật/xóa.
- Chỉ mục ban đầu ngoài PK và UNIQUE gồm `datasets(imported_at DESC, id DESC)`, `sales_orders(dataset_id, order_date)`, `sales_orders(dataset_id, customer_id, order_date)` và `sales_lines(dataset_id, product_id)`. Khi có kết quả đo, xem truy vấn và chi phí ghi trước khi mở rộng chỉ mục.
- Truy vấn analytics giữ bộ lọc dataset và ngày trên `sales_orders`. Customer Analytics nhóm đơn trong kỳ theo khách và dùng chỉ mục `(dataset_id, customer_id, order_date)` để tìm đơn đầu tiên trong lịch sử. PostgreSQL materialize tập khách đang hoạt động trong mỗi câu SQL cần dùng phân nhóm, giúp tránh tính lại ngày mua đầu tiên khi nối với xu hướng ngày.
- Transaction đọc của Analytics, Reports và Copilot lập kế hoạch theo tham số và giảm ưu tiên nested loop. Khi thống kê PostgreSQL chưa có snapshot vừa nhập, ước tính thấp có thể dẫn đến quét lặp tập dòng bán. Các thiết lập chỉ áp dụng trong transaction đọc. [Phân tích benchmark](PERFORMANCE_REPORT.md#xử-lý-lỗi-hiệu-năng)
- Tính doanh thu và lợi nhuận bằng toán tử `numeric`, giữ phép tổng và phép chia tỷ lệ ở kiểu chính xác. PostgreSQL hỗ trợ cộng và nhân chính xác trên `numeric` trong phạm vi kiểu. [PostgreSQL Numeric Types](https://www.postgresql.org/docs/current/datatype-numeric.html)

## Transaction nhập và truy vết nguồn

1. Stream file, xác thực giới hạn và định dạng, tính SHA-256 bytes gốc. Tìm dataset theo hash và trả metadata hiện có nếu đã commit.
2. Chuẩn hóa, loại trùng và xác thực toàn file. Kiểm tra tham chiếu đơn, khách và sản phẩm trước khi ghi.
3. Mở transaction. Chèn hàng `datasets` bằng `INSERT … ON CONFLICT (content_sha256) DO NOTHING RETURNING id`. Nếu chèn được, ghi dimensions, đơn và dòng theo thứ tự FK rồi commit.
4. Nếu xảy ra xung đột hash ở mức `READ COMMITTED`, đọc hàng thắng bằng câu lệnh SELECT tiếp theo. Rollback khi bất kỳ thao tác ghi nào thất bại. Lần gọi mới cùng hash có thể thử lại sau rollback.

Hai file khác bytes có thể tạo hai snapshot có cùng nội dung nghiệp vụ, ví dụ CSV và XLSX. Báo cáo lấy provenance từ snapshot đang chọn. Hash và metadata thuộc bản nhập thành công đầu tiên. Kết quả phân tích có thể tính lại từ bảng nguồn và quy tắc KPI hiện hành. [PostgreSQL Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

Alembic quản lý schema và seed cấu hình qua migration có thứ tự. Bảng nghiệp vụ giữ trên volume PostgreSQL. File gốc, API key, prompt, phản hồi Gemini và bản báo cáo sinh ra không lưu trong database.
