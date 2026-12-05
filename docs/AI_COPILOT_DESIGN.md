# Thiết kế AI Copilot

Copilot trả lời các câu hỏi Việt/Anh về KPI, xu hướng, xếp hạng bán hàng và hành vi khách trong dataset và kỳ đã chọn. Số liệu và provenance đến từ backend. `mode=local` là mặc định. Gemini hỗ trợ nhận diện câu hỏi tự nhiên và chọn cách trình bày theo ngữ cảnh.

## Phạm vi và điều phối

1. API xác thực request và khóa dataset, kỳ, locale. Phạm vi đến từ payload hoặc kỳ mặc định của dataset. Nếu câu hỏi yêu cầu kỳ khác, trả hướng dẫn chỉnh bộ lọc và hỏi lại.
2. Với chế độ cục bộ, nhận một `query` có kiểu hoặc đối sánh câu hỏi với mẫu Việt/Anh đã kiểm thử. Nếu không xác định được ý định, trả `clarification` và đề xuất câu hỏi mẫu. Query có kiểu luôn chạy được với dataset và kỳ hợp lệ.
3. Trong M4, quyền kết nối Gemini do người vận hành bật bằng `GEMINI_ENABLED=true` ở backend. Cần model, khóa và lựa chọn Gemini tường minh trên lượt hiện tại. Function Calling đề xuất đúng một tool. Pydantic xác thực tên, kiểu, enum và giới hạn. Backend buộc scope từ bước 1 và giữ nguyên tham số của yêu cầu cục bộ đã nhận diện rõ.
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
- Backend chọn tối đa 12 bucket cuối cho cả hai chế độ. Câu trả lời ghi rõ khi evidence xu hướng chỉ minh họa một phần kỳ. Xếp hạng trả tối đa 10 nhóm. Tên nhóm, mã nhóm và nguồn được dựng tại backend cho giao diện.
- Template quyết định lời diễn giải dựa trên evidence đã kiểm tra. Backend sinh toàn bộ số, đơn vị, mô tả tăng/giảm và nhãn. Khi thiếu giá trị gốc, template nói rõ dữ liệu thiếu. Giả thuyết nguyên nhân và dự báo nằm ngoài tập template. Câu trả lời được gửi dạng văn bản thuần cùng evidence máy đọc được.

Adapter dùng Google GenAI Python SDK ở hai pha độc lập, một pha Function Calling thủ công và một pha Structured Output. Model cấu hình đề xuất là `gemini-3.5-flash-lite`, có hỗ trợ cả hai pha và có Free Tier cho text Standard. Kiểm thử mock chạy qua SDK thật với HTTP transport giả lập. Kiểm thử live cần API key từ dự án Free Tier. [Model và giá](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Gemini Function Calling](https://aistudio.google.com/docs/function-calling) · [Gemini Structured Outputs](https://aistudio.google.com/docs/structured-output)

## Ranh giới dữ liệu

- Backend phân tích văn bản câu hỏi tại chỗ và dựng tín hiệu nghiệp vụ từ tập thuật ngữ cố định. Giao diện thông báo về hai loại dữ liệu gửi ra ngoài khi người dùng chọn Gemini. Sử dụng fixture tổng hợp cho kiểm thử live và demo công khai.
- Pha lập kế hoạch gửi tín hiệu nghiệp vụ, locale, phạm vi ngày và tham số đã định kiểu nếu có. Pha trình bày gửi enum, ID bằng chứng tạm, kỳ và số tổng hợp. Văn bản câu hỏi, tên file, nhãn và mã nhóm, mã khách, mã đơn, ID dataset và hàng nguồn chỉ được xử lý cục bộ.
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

Giới hạn tối đa hai lần gọi Gemini trên một lượt, tối đa 6 giây mỗi lần và 12 giây tổng ngân sách cho provider. JSON nghiệp vụ tối đa 4 KiB mỗi pha, đầu ra model tối đa 512 token. Backend tắt retry, tự gọi tool và tự tiếp tục của SDK. Mặc định quyền kết nối outbound tắt. Log chỉ ghi metadata chẩn đoán và mã fallback. [Hợp đồng REST](API_DESIGN.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
