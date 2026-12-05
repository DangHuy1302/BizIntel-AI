# Thiết kế AI Copilot

Copilot trả lời các câu hỏi Việt/Anh về KPI, xu hướng, xếp hạng bán hàng và hành vi khách trong dataset và kỳ đã chọn. Số liệu và provenance đến từ backend. `mode=local` là mặc định. Gemini hỗ trợ nhận diện câu hỏi tự nhiên và chọn cách trình bày theo ngữ cảnh.

## Phạm vi và điều phối

1. API xác thực request và khóa dataset, kỳ, locale. Phạm vi đến từ payload hoặc kỳ mặc định của dataset. Nếu câu hỏi yêu cầu kỳ khác, trả hướng dẫn chỉnh bộ lọc và hỏi lại.
2. Với chế độ cục bộ, nhận một `query` có kiểu hoặc đối sánh câu hỏi với mẫu Việt/Anh đã kiểm thử. Nếu không xác định được ý định, trả `clarification` và đề xuất câu hỏi mẫu. Query có kiểu luôn chạy được với dataset và kỳ hợp lệ.
3. Với chế độ Gemini, kiểm tra quyền trong Settings, cấu hình backend và lựa chọn lượt hiện tại. Gọi Gemini ở chế độ Function Calling để đề xuất đúng một tool. Xác thực tên, kiểu, enum và giới hạn bằng Pydantic. Backend buộc scope từ bước 1.
4. Gọi Analytics cùng logic với dashboard, tạo evidence nội bộ và áp giới hạn đầu ra. Kỳ rỗng trả `no_data` kèm scope. Lỗi PostgreSQL đi qua API error envelope.
5. Khi có bằng chứng và đang ở đường Gemini, gửi tập evidence đã lược dữ liệu sang lượt Structured Output riêng. Backend kiểm tra kết quả và dựng câu trả lời Việt/Anh từ template cùng giá trị Analytics. Chế độ cục bộ dựng câu trả lời bằng cùng tập template.

Mỗi lượt độc lập và có tối đa một tool. UI có thể giữ hội thoại trong bộ nhớ của trang. Payload gửi từng câu hỏi, vì vậy câu nối tiếp thiếu ngữ cảnh nhận yêu cầu làm rõ. Khi đổi dataset hoặc kỳ, UI bắt đầu lượt hiển thị mới.

## Công cụ đọc

Mỗi `query` có dạng `{name, arguments}`. Các object tham số từ chối trường dư. UUID, ngày, SQL, tên bảng và URL không thuộc schema tool. Backend đưa scope đã xác thực vào service.

| Tên tool | Arguments | Dữ liệu trả từ Analytics | Ví dụ |
| --- | --- | --- | --- |
| `get_overview` | `{}` | `ReportSummary` gồm KPI, kỳ trước và tăng trưởng. | «Doanh thu và lợi nhuận kỳ này?» |
| `get_sales_trend` | `{group_by: day\|month}` | Sales theo ngày hoặc tháng. | “Show the monthly revenue trend.” |
| `get_sales_breakdown` | `{group_by: product\|category, metric: revenue\|gross_profit, limit: 1..10}` | Các nhóm xếp theo metric với offset 0. | «Năm sản phẩm có lợi nhuận cao nhất?» |
| `get_customer_summary` | `{}` | Số khách, khách mới/quay lại, khách mua lặp và tỷ lệ. | “How often did customers buy again?” |

Gemini planner còn có thể đề xuất `request_clarification` với `{reason: scope_mismatch|ambiguous|unsupported}`. Đây là nhánh định tuyến. Backend dựng hướng dẫn bằng mẫu và trả evidence rỗng. Tên này không có trong public `query`. Các mẫu cục bộ hỗ trợ cụm câu đầy đủ ở hai ngôn ngữ, có chuẩn hóa dấu câu và hoa thường. Chỉ nhận tham số có trong mẫu. Các yêu cầu ngày hoặc phép tính mới cần làm rõ qua bộ lọc hoặc gợi ý.

## Bằng chứng và Structured Output

- Backend tạo evidence có ID ổn định trong lượt. Một item chỉ số có `{id, kind: "metric", metric, period, value, unit}` với `period=current|comparison` và `unit=VND|count|percent`. Kỳ so sánh dùng biên từ ReportSummary. Tăng trưởng nằm ở `current` và chỉ có một giá trị cho cặp kỳ.
- Item chuỗi thời gian có `{id, kind: "time_bucket", group_by, group_key, revenue, gross_profit}`. Item xếp hạng có `{id, kind: "ranked_group", group_by, group_key, label, rank, revenue, gross_profit}`. Scope cung cấp VND cho các item tiền. ID được dùng để ràng buộc schema trình bày.
- Structured Output từ Gemini gồm `{sections: [{template_id, evidence_ids}]}` với 1–3 section, mỗi section tham chiếu tối đa 12 ID. `template_id` lấy từ enum `overview|comparison|trend|ranking|customers`. Pydantic kiểm tra schema, sau đó backend kiểm tra quan hệ giữa template, loại evidence và tool. Mẫu `comparison` bắt buộc có số liệu thích hợp cho hai kỳ và áp điều kiện so sánh trên giá trị gốc.
- Backend chọn tối đa 12 bucket cuối theo thời gian để gửi Gemini. UI ghi rõ khi evidence xu hướng chỉ minh họa một phần kỳ. Backend gửi tối đa 10 nhóm xếp hạng theo yêu cầu. Các nhãn lấy từ nguồn và ID dataset được thêm khi dựng phản hồi về UI.
- Template quyết định lời diễn giải dựa trên evidence đã kiểm tra. Backend sinh toàn bộ số, đơn vị, mô tả tăng/giảm và nhãn. Khi thiếu giá trị gốc, template nói rõ dữ liệu thiếu. Giả thuyết nguyên nhân và dự báo nằm ngoài tập template. Câu trả lời được gửi dạng văn bản thuần cùng evidence máy đọc được.

Adapter gọi Python SDK ở hai pha độc lập, một pha Function Calling thủ công và một pha Structured Output. Xác minh model cấu hình hỗ trợ cả hai pha trong M4. [Gemini Function Calling](https://aistudio.google.com/docs/function-calling) · [Gemini Structured Outputs](https://aistudio.google.com/docs/structured-output)

## Ranh giới dữ liệu

- Gemini chỉ nhận câu hỏi đã trim sau khi người dùng chọn chế độ và được thông báo rằng văn bản câu hỏi sẽ gửi ra ngoài. Giao diện nhắc dùng câu hỏi nghiệp vụ và tránh nhập thông tin định danh. Dùng dữ liệu tổng hợp giả lập cho kiểm thử live và demo công khai.
- Pha lập kế hoạch gửi câu hỏi, locale và phạm vi ngày. Pha trình bày gửi enum, ID bằng chứng tạm, kỳ và số tổng hợp cần cho mẫu. Tách tên file, nhãn sản phẩm/danh mục, mã khách, mã đơn, ID dataset và hàng nguồn khỏi payload nhà cung cấp.
- Prompt và tool call là đầu vào không tin cậy. Dùng registry cố định, schema nghiêm ngặt, repository có tham số và session đọc. Dữ liệu người dùng không biến thành câu lệnh, đường dẫn, URL hay quyền truy cập. Bỏ mọi trường hoặc tool ngoài giao thức bằng cách từ chối phản hồi đó.

## Xử lý lỗi và ngân sách

| Điều kiện | Kết quả |
| --- | --- |
| Người dùng chọn local | `mode=local`, `fallback_reason=null`. |
| Yêu cầu Gemini khi quyền tắt hoặc thiếu cấu hình | Dùng bộ định tuyến local với `gemini_disabled` hoặc `gemini_unconfigured`. |
| Quota, timeout hoặc nhà cung cấp lỗi | Chuyển local với `gemini_quota`, `gemini_timeout` hoặc `gemini_unavailable`. Nếu Analytics đã chạy với tool hợp lệ thì tái sử dụng evidence. |
| Không có tool hợp lệ, có nhiều tool hoặc args sai | Định tuyến lại local với `invalid_tool_call`. |
| Structured Output sai schema, ID hoặc template | Dựng mẫu local từ evidence có sẵn với `invalid_structured_output`. |
| Câu hỏi mơ hồ hoặc ngoài phạm vi | `status=clarification`, có hướng dẫn tiếp theo. Giữ mã fallback nếu đã chuyển đường thực thi. |
| Ý định hợp lệ, phạm vi rỗng | `status=no_data`, có scope và evidence rỗng. |

Giới hạn tối đa hai lần gọi Gemini trên một lượt, tối đa 6 giây mỗi lần và 12 giây tổng ngân sách cho provider. Chuyển local ngay khi vượt giới hạn hoặc bị rate limit. MVP không retry tự động. Mặc định không có kết nối outbound. Chỉ lưu metadata chẩn đoán đã lược bỏ nội dung. [Hợp đồng REST](API_DESIGN.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
