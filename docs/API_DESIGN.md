# Thiết kế REST API

API dự kiến dùng prefix `/api/v1`. FastAPI sinh OpenAPI từ schema Pydantic. Payload JSON dùng `snake_case`. GET trả `200` trừ khi có lỗi. POST import và các status khác được chỉ rõ trong từng nhóm.

## Endpoint

| Method và path | Chức năng | Hợp đồng kết quả |
| --- | --- | --- |
| `GET /health` | Kiểm tra API, database và schema sử dụng được. | `200 {"status":"ok"}` hoặc `503`. Health không gọi Gemini. |
| `GET /datasets` | Danh sách dataset đã commit. | `{items, total, limit, offset}`, mới nhất trước theo `imported_at DESC, id DESC`. |
| `POST /datasets` | Nhập một file qua multipart `file`. | `201` nếu tạo mới hoặc `200` khi đã có cùng hash. Body `{dataset, reused}`. |
| `GET /datasets/{dataset_id}` | Lấy metadata của một dataset. | Đối tượng `Dataset`. |
| `GET /datasets/{dataset_id}/analytics/overview` | Tổng quan, xu hướng ngày và KPI kỳ trước. | `ReportSummary` kèm `series`. |
| `GET /datasets/{dataset_id}/analytics/sales` | KPI, so sánh kỳ, xu hướng và xếp hạng bán hàng. | `{scope, metrics, comparison, revenue_growth_pct, group_by, metric, items, pagination}`. |
| `GET /datasets/{dataset_id}/analytics/customers` | KPI khách hàng, tần suất, xu hướng ngày và bảng xếp hạng. | `{scope, customers, new_customers, returning_customers, repeat_customers, repeat_rate_pct, returning_rate_pct, average_customer_revenue, series, frequency, items, pagination}`. |
| `POST /datasets/{dataset_id}/copilot` | Phân tích một câu hỏi hoặc query có kiểu. | `CopilotResult`, bao gồm kết quả cục bộ khi cần fallback. |
| `GET /datasets/{dataset_id}/reports/summary` | Bản xem trước tổng hợp. | `ReportSummary`. |
| `GET /datasets/{dataset_id}/reports/summary.csv` | CSV của cùng mẫu báo cáo. | `text/csv; charset=utf-8`, `Content-Disposition: attachment`. |
| `GET /settings` | Đọc cấu hình cho UI. | `Settings`. |
| `PATCH /settings` | Đổi lựa chọn ứng dụng. | `Settings` sau khi commit. |

## Kiểu dữ liệu và tham số chung

- `Dataset` gồm `id` UUID, `original_name`, `source_format`, `file_size_bytes`, `imported_at` ISO-8601 UTC, `min_order_date`, `max_order_date` đều bao gồm, và `row_count`, `skipped_blank_rows`, `duplicate_rows`, `missing_category_rows`. Hash dùng nội bộ.
- Analytics và Reports nhận cặp `from`, `to` qua query string. Copilot nhận cặp đó trong JSON. Cặp có thể cùng vắng mặt để dùng kỳ mặc định. Cặp có mặt dùng ISO `YYYY-MM-DD`, giữ `from < to`, dài tối đa 366 ngày và nằm trong hai biên 1901-01-01, 2100-01-01. Kỳ so sánh do backend tính và có thể bắt đầu trước biên nhập.
- `Scope = {dataset_id, source_name, currency, from, to, has_data}`. `source_name` lấy từ `original_name`, `currency` là `VND`. Kỳ hợp lệ có thể nằm ngoài khoảng phủ file. `has_data=false` phản ánh kỳ rỗng theo quy tắc KPI.
- `Metrics` gồm `revenue`, `gross_profit`, `orders`, `customers`, `gross_margin_pct`, `new_customers`, `returning_customers`, `repeat_customers`, `repeat_rate_pct`. Tiền là chuỗi nguyên, tỷ lệ là chuỗi hai chữ số thập phân hoặc `null`, số đếm là integer.
- Danh sách dataset dùng `limit` mặc định 20, từ 1 đến 50, và `offset` mặc định 0, tối thiểu 0. `total` là số phần tử trước phân trang.

### Overview, Sales và Reports

`ReportSummary = {scope, metrics, comparison: {from, to, has_data, metrics}, revenue_growth_pct}`. Overview bổ sung `series` với mỗi item `{date, revenue, gross_profit}` theo ngày tăng dần.

Sales nhận `group_by` thuộc `day|month|product|category` (mặc định `day`) và `metric` thuộc `revenue|gross_profit` (mặc định `revenue`). Mỗi item chứa `group_key`, `label`, `revenue`, `gross_profit`. Nhóm ngày và tháng trả theo thứ tự thời gian, mã nhóm là ngày hoặc ngày đầu tháng. Tháng đầu/cuối chỉ tính giao dịch trong kỳ. `pagination=null` cho hai nhóm thời gian. Sản phẩm dùng `product_id` và tên sản phẩm. Danh mục dùng giá trị gốc hoặc `null` cho nhóm thiếu tên. Hai nhóm xếp hạng nhận `limit`, `offset` như danh sách dataset, mặc định giới hạn 20, sắp theo metric giảm dần, hòa dùng `group_key` tăng dần theo Unicode code point và `null` cuối. `pagination={total, limit, offset}`. Kỳ rỗng có `items=[]`.

KPI bán hàng hiện tại và `comparison.metrics` gồm `revenue`, `gross_profit`, `orders`, `gross_margin_pct` và `average_order_value`. Kỳ so sánh và tăng trưởng dùng cùng công thức Overview. Các KPI tính trên toàn kỳ, độc lập với nhóm và trang đang trả về. Schema nguồn v1 chưa có khu vực.

CSV tổng hợp UTF-8 BOM có header cố định `dataset_id,from,to,comparison_from,comparison_to,currency,has_data,comparison_has_data,metric,current_value,previous_value`. Mỗi KPI của `Metrics` và `revenue_growth_pct` có một dòng. Ô không xác định để trống. `previous_value` của tăng trưởng để trống vì chỉ dùng cặp kỳ hiện tại và kỳ trước. Filename được dựng từ UUID và ngày. File chỉ xuất cột đã định kiểu và mã KPI do server định nghĩa, giữ số âm hợp lệ. Cùng phạm vi trả số liệu tương đương trong bản xem trước và CSV. [OWASP CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection)

Tên tệp theo mẫu `bizintel-summary-{dataset_id}-{from}-{to}.csv`. Biên `to` trong tên và nội dung CSV là ngày loại trừ. Hai cờ dữ liệu được ghi dưới dạng `true` hoặc `false`. Biểu đồ xem trước đọc chuỗi ngày từ Overview với cùng bộ lọc.

### Customers

`returning_rate_pct` và `average_customer_revenue` dùng mẫu số là số khách có đơn trong kỳ. `series` đếm khách phân biệt mỗi ngày trong hai nhóm cố định theo kỳ, với từng điểm `{date, new_customers, returning_customers}`. Cùng một khách có thể xuất hiện trong nhiều điểm ngày. Kỳ có dữ liệu bổ sung ngày không có giao dịch với số đếm 0. Kỳ rỗng có `series=[]`.

`frequency` luôn có bốn nhóm `1|2|3|4+` với mỗi item `{bucket, customers}`, tính theo số đơn phân biệt trong kỳ. `items` nhận `limit` và `offset` như danh sách dataset, sắp theo doanh thu giảm dần rồi mã khách tăng dần. Mỗi item có `customer_id`, `revenue`, `orders`, `first_order_date` trong lịch sử dataset, `last_order_date` trong kỳ và `segment` thuộc `new|returning`. Các KPI, chuỗi và tần suất luôn tính trên toàn kỳ. Chỉ bảng xếp hạng áp dụng phân trang.

### Copilot và Settings

- `CopilotRequest` nhận đúng một trong hai trường `question` (1–500 ký tự sau trim) và `query` (tool có schema trong [thiết kế Copilot](AI_COPILOT_DESIGN.md#công-cụ-đọc)). Có thêm `locale` tùy chọn (`vi|en`, mặc định nhận diện theo câu hỏi rồi dùng locale mặc định của hệ thống), `mode` (`local|gemini`, mặc định `local`), và cặp `from`, `to`. `query` chỉ dùng với `mode=local`. Trường lạ, tham số tool sai kiểu và body JSON vượt giới hạn 8 KiB bị từ chối.
- `CopilotResult = {status, mode, locale, scope, answer, evidence, fallback_reason}`. `status` thuộc `answered|no_data|clarification`. `mode` là đường thực thi đã cho kết quả cuối. `answer` là plain text. `evidence` là danh sách typed, rỗng khi cần làm rõ hoặc kỳ rỗng. `fallback_reason` là enum nullable theo [Copilot](AI_COPILOT_DESIGN.md#xử-lý-lỗi-và-ngân-sách).
- `Settings = {default_locale, gemini_enabled, gemini_status}`. `gemini_status` là `disabled` khi quyền tắt, `unconfigured` khi quyền bật nhưng backend thiếu key hoặc model, `configured` khi có cả hai. Trạng thái chỉ kiểm tra cấu hình cục bộ. PATCH nhận một hoặc cả hai trường `default_locale` và `gemini_enabled`, từ chối null, kiểu sai, field lạ và body rỗng. Backend chỉ đọc `GEMINI_API_KEY` và `GEMINI_MODEL` từ môi trường.

## Lỗi, trace và truy cập

```json
{
  "error": {
    "code": "IMPORT_VALIDATION_FAILED",
    "message": "The file contains invalid sales rows.",
    "details": {
      "issues": [
        {"code": "MISSING_REQUIRED_VALUE", "row": 8, "column": "unit_cost"}
      ],
      "truncated": false
    },
    "request_id": "ad0f8c54-81cd-4f11-871b-5ddfe84964ee"
  }
}
```

| HTTP | Mã ứng dụng và trường hợp |
| --- | --- |
| 400 | `INVALID_REQUEST` cho JSON hoặc multipart lỗi cú pháp. |
| 403 | `FORBIDDEN_ORIGIN` cho POST import, Copilot hoặc PATCH Settings từ origin không được phép. |
| 404 | `DATASET_NOT_FOUND` cho UUID hợp lệ nhưng vắng mặt. |
| 413 | `IMPORT_LIMIT_EXCEEDED` khi vượt ngưỡng input, số hàng hoặc giải nén. `REQUEST_LIMIT_EXCEEDED` khi body Copilot hoặc Settings vượt 8 KiB. |
| 415 | `UNSUPPORTED_FILE_TYPE` cho định dạng upload không thuộc hợp đồng. |
| 422 | `VALIDATION_ERROR` cho tham số hoặc schema sai, `IMPORT_VALIDATION_FAILED` cho nội dung file sai. |
| 500 | `INTERNAL_ERROR` cho lỗi không dự kiến, trả mô tả an toàn kèm request ID. |
| 503 | `SERVICE_UNAVAILABLE` khi database không sẵn sàng hoặc import slot đã bận. |

Response dùng `X-Request-ID` và `Cache-Control: no-store` trên API dữ liệu/cấu hình. Các client có thể gửi cùng file lại sau lỗi kết nối. Với API phân tích, kỳ rỗng và Copilot cần làm rõ là kết quả `200` có trạng thái nghiệp vụ. Lỗi Gemini được ánh xạ sang fallback. API local theo [kiến trúc vận hành](ARCHITECTURE.md#triển-khai-dữ-liệu-và-vận-hành).
