# Thiết kế UI/UX

## Bố cục và điều hướng

Bố cục kiểu enterprise SaaS dùng sidebar trái, header theo màn hình và vùng nội dung sáng. Sidebar giữ bảy mục theo thứ tự Overview, Data Sources, Sales, Customers, AI Copilot, Reports, Settings. Mỗi mục có tên và trạng thái active. Desktop dùng sidebar khoảng 232 px và lưới nội dung. Dưới 768 px chuyển sang menu thu gọn và xếp dọc thẻ.

Overview, Sales, Customers, Copilot và Reports dùng bộ chọn dataset và khoảng ngày tại đầu nội dung. Ngày kết thúc UI bao gồm, chuyển sang `to` loại trừ khi gửi API. Chọn dataset mới đặt về kỳ mặc định của dataset. Nếu chưa chọn, chọn dataset mới nhất đã commit. Ưu tiên biểu diễn bộ lọc bằng URL để mở lại cùng view sau refresh. State chọn dataset có thể chia sẻ giữa các màn hình qua router. Khi dataset trong URL không còn hợp lệ, hiện lỗi và nút chọn dataset.

## Hệ thống thiết kế

| Token | Giá trị và cách dùng |
| --- | --- |
| Navigation | `#0F172A` cho sidebar, `#E2E8F0` cho nhãn trên nền tối. |
| Primary | `#1D4ED8` cho tác vụ chính, liên kết và trạng thái focus trên nền sáng. |
| Surface | `#F8FAFC` cho nền trang, `#FFFFFF` cho panel, `#E2E8F0` cho viền. |
| Text | `#0F172A` cho nội dung chính, `#475569` cho nội dung phụ. |
| Feedback | `#166534`, `#92400E`, `#B91C1C` lần lượt cho tích cực, cảnh báo và lỗi, đi kèm chữ hoặc biểu tượng. |
| Typography | System sans-serif, nội dung chính 14–16 px, tiêu đề màn hình 24–28 px, số KPI dạng tabular khi font hỗ trợ. |
| Spacing | Lưới 4 px, khoảng cách sử dụng thường xuyên 8, 16, 24 và 32 px. Focus hiển thị rõ trên nút, filter và liên kết. |

Nhãn giao diện có hai locale và giữ lựa chọn mặc định từ Settings. Dùng formatter nhất quán cho VND, phần trăm và ngày. Giữ chuỗi decimal cho số hiển thị chính xác. Khi Recharts cần số JavaScript để vẽ, chỉ chuyển đổi cho tọa độ trình bày. Tooltip và bảng lấy giá trị chính xác từ API. Tỷ lệ `null` hiển thị «—» kèm lý do phù hợp, số 0 hiển thị là 0.

## Màn hình

| Màn hình | Bố cục và tác vụ |
| --- | --- |
| Overview | Filter, dãy thẻ doanh thu/lợi nhuận gộp/đơn/khách, tăng trưởng và khoảng kỳ trước, biểu đồ xu hướng ngày. Tooltip cho từng ngày và bảng số liệu tương đương. |
| Data Sources | Khu vực chọn file CSV/XLSX hỗ trợ bàn phím, giới hạn, schema và mẫu cột. Một vùng hiển thị tóm tắt lần nhập và chẩn đoán theo dòng/cột. Danh sách dataset có tên nguồn, định dạng, ngày nhập, độ phủ và số dòng hợp lệ. |
| Sales | So sánh doanh thu, lợi nhuận gộp, biên lợi nhuận, số đơn và giá trị đơn trung bình với kỳ trước. Chuyển xu hướng theo ngày/tháng. Chọn sản phẩm hoặc danh mục và chỉ số xếp hạng trong bảng phân trang. |
| Customers | Thẻ tổng khách, khách mới/quay lại, tỷ lệ quay lại, doanh thu mỗi khách và tỷ lệ mua lặp. Biểu đồ ngày và tần suất mua đi cùng bảng xếp hạng doanh thu có số đơn, ngày mua đầu trong dataset và ngày mua cuối trong kỳ. |
| AI Copilot | Hiển thị nguồn và kỳ đã khóa, ô nhập và câu hỏi mẫu dùng query có kiểu. Mặc định Local trên mỗi lượt. Gemini có hành động chọn riêng và mô tả dữ liệu gửi đến nhà cung cấp. Có lựa chọn ngôn ngữ trả lời, nút sao chép, badge mode, lý do fallback, thẻ KPI và bảng bằng chứng dưới câu trả lời. |
| Reports | Bản xem trước KPI hiện tại và kỳ trước, tên nguồn, biểu đồ xu hướng ngày và nút tải CSV theo bộ lọc. Kỳ rỗng vẫn tải được. Bảng phân biệt 0 và giá trị chưa xác định. |
| Settings | Chọn ngôn ngữ mặc định và quyền Gemini, xem trạng thái API và PostgreSQL. Hiển thị Disabled, Unconfigured hoặc Configured, hướng dẫn điền biến môi trường backend và phản hồi khi lưu. |

## Trạng thái và khả năng truy cập

- Khi tải dữ liệu, hiện skeleton ở đúng vị trí, đặt `aria-busy` và khóa hành động cần kết quả mới. Upload và Copilot có trạng thái đang xử lý. Hủy yêu cầu cũ hoặc bỏ phản hồi cũ nếu dataset/bộ lọc đã thay đổi.
- Khi chưa có dataset, hướng người dùng đến Data Sources. Khi kỳ rỗng, giữ kỳ và hướng dẫn đổi khoảng ngày. Báo cáo vẫn có thể xuất giá trị rỗng hoặc 0 có giải thích. Khi tải lỗi, giữ bộ lọc và hiển thị thao tác thử lại cùng request ID khi có. Gemini lỗi hiển thị kết quả cục bộ hoặc gợi ý câu hỏi phù hợp.
- Mỗi input có label và lỗi liên kết. Hỗ trợ bàn phím cho sidebar, selector, bộ lọc, upload, bảng và dialog. Thông báo kết quả bằng live region. Biểu đồ có chú giải, bảng/đọc số liệu tương đương và dùng dấu hiệu bổ sung cho màu.
- Ở 360 px, filter và thẻ xếp dọc, bảng nhiều cột có vùng cuộn riêng có thể focus, trang không cuộn ngang. Trên mobile, nút menu mở hay đóng danh sách điều hướng bằng bàn phím. Escape thu gọn menu và đưa focus về nút.

[Yêu cầu](REQUIREMENTS.md) · [REST API](API_DESIGN.md) · [Kế hoạch kiểm thử](TEST_PLAN.md)
