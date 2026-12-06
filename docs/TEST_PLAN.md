# Kế hoạch kiểm thử

Kiểm thử theo hợp đồng v1 của [Requirements](REQUIREMENTS.md). Tài liệu này định nghĩa dữ liệu đối chiếu, cách chạy và cổng nghiệm thu dự kiến cho các milestone triển khai.

## Chiến lược

| Lớp | Công cụ dự kiến | Phạm vi |
| --- | --- | --- |
| Backend unit | Pytest | Parser, chuẩn hóa, phạm vi kỳ, tỷ lệ, intent router, schema tool và renderer. |
| Backend integration | Pytest, FastAPI test client, PostgreSQL test database | Migration, PK/FK ghép, import atomic, truy vấn KPI, API error, report CSV và cấu hình. |
| Adapter AI | Pytest với fake Gemini client | Function Calling, schema có kiểu, bằng chứng, dữ liệu outbound, timeout, quota, fallback. |
| Frontend | Vitest và React Testing Library | Bộ lọc, chuyển đổi ngày, hiển thị VND, điều hướng bàn phím, loading/empty/error, setting và lựa chọn Gemini. |
| Demo E2E | Playwright với Compose trên Windows | Import → Overview → Sales → Customers → Copilot local → Reports CSV; đổi nguồn, refresh, lỗi và responsive. |

Dùng cơ sở dữ liệu kiểm thử riêng, áp migration thật. Cô lập dữ liệu theo test và dùng clock cố định khi liên quan timestamp. Bộ test mặc định chạy với Gemini giả lập hoặc tắt. Smoke test live chỉ chạy tự nguyện, có cấu hình và dữ liệu giả lập. Ghi riêng kết quả kiểm tra nhận diện tool và schema trên model đã chọn.

## Fixture đối chiếu chuẩn

Đây là đặc tả của dữ liệu giả lập sẽ tạo ở M2. Mọi ngày thuộc tháng 01/2025. `P1` có tên `Alpha`, `P2` là `Beta`, `P3` là `Gamma`. Dấu «—» trong bảng biểu thị ô rỗng.

| Ngày | Đơn | Dòng | Khách | Sản phẩm | Danh mục | SL | Giá VND | Vốn VND |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| 01 | O1 | L1 | C1 | P1 | A | 2 | 100 | 60 |
| 03 | O2 | L1 | C2 | P2 | — | 1 | 50 | 30 |
| 04 | O3 | L1 | C1 | P1 | A | 1 | 100 | 60 |
| 04 | O3 | L2 | C1 | P2 | — | 2 | 50 | 30 |
| 05 | O4 | L1 | C3 | P2 | — | 1 | 50 | 30 |
| 06 | O5 | L1 | C3 | P1 | A | 3 | 100 | 60 |
| 06 | O6 | L1 | C4 | P3 | A | 1 | 0 | 10 |

Cố định kỳ hiện tại `[2025-01-04, 2025-01-07)`, kỳ trước `[2025-01-01, 2025-01-04)`. Dòng ngày 04 nằm trong kỳ. Tạo một biến thể có thêm đơn vào ngày 07 và kiểm tra KPI của hai kỳ giữ nguyên.

| Giá trị quan sát | Kỳ hiện tại | Kỳ trước |
| --- | ---: | ---: |
| Doanh thu VND | 550 | 250 |
| Lợi nhuận gộp VND | 210 | 100 |
| Đơn hàng | 4 | 2 |
| Khách hàng | 3 | 2 |
| Biên lợi nhuận gộp | 38,18% | 40,00% |
| Khách mới | 2 | 2 |
| Khách quay lại | 1 | 0 |
| Khách mua lặp | 1 | 0 |
| Tỷ lệ mua lặp | 33,33% | 0,00% |

Tăng trưởng doanh thu là 120,00%. Chuỗi ngày doanh thu/lợi nhuận lần lượt là `200/80`, `50/20`, `300/110`. Xếp theo doanh thu, sản phẩm P1, P2, P3 có cặp `400/160`, `150/60`, `0/−10`. Danh mục A có `400/150`, nhóm `null` có `150/60`. Tháng 01 trong kỳ phải khớp tổng kỳ. Thêm một dòng trống và một bản sao của O3/L2 vẫn trả bảy dòng, `skipped_blank_rows=1`, `duplicate_rows=1` và `missing_category_rows=3`.

Giá trị đơn trung bình là 138 VND, doanh thu trung bình mỗi khách là 183 VND. C3 dẫn đầu với 350 VND từ hai đơn, tiếp theo là C1 với 200 VND và C4 với 0 VND. Nhóm có 1, 2, 3, từ 4 đơn lần lượt có 2, 1, 0, 0 khách. Nếu bắt đầu từ ngày 05 và giữ nguyên ngày kết thúc, tỷ lệ quay lại là 0% còn tỷ lệ mua lặp là 50%.

## Ma trận kiểm thử

| ID | Yêu cầu | Ca kiểm thử và điều kiện qua |
| --- | --- | --- |
| T01 | FR-01, NFR-02, NFR-03 | CSV UTF-8 BOM, XLSX, mã chuỗi có số 0 đầu, ô 0, ô bắt buộc thiếu, cột lạ, dòng lặp và xung đột đơn/sản phẩm. Đối chiếu số dòng, mã lỗi và vị trí vật lý. Thử file sai loại, công thức XLSX, vượt giới hạn và chẩn đoán rút gọn. |
| T02 | FR-01, NFR-02 | Lỗi giả lập khi ghi giữa chừng để lại 0 bản ghi cho lần nhập. Hai request tranh cùng hash sau khi parse tạo một snapshot, trả 201/200 và cùng ID. Nếu chạm giới hạn job parse, 503 cho phép retry và cuối cùng nhận ID đã có. Hai file khác bytes có ID khác. FK chặn quan hệ chéo dataset. |
| T03 | FR-02, FR-03, FR-04 | Đối chiếu fixture theo kỳ, chuỗi tháng một phần, ranh giới ngày, ngày không giao dịch, kỳ rỗng, trần 366 ngày, doanh thu kỳ trước bằng 0, lợi nhuận âm, đồng hạng và phân trang. Đếm khách mua lặp theo đơn phân biệt. |
| T04 | FR-05 | Hỏi Việt/Anh và so số với API. Thử query typed, kỳ rỗng, kỳ xung đột, câu mơ hồ, tool ngoài registry, args thừa, nhiều tool, evidence ID giả và template sai loại. Chỉ evidence hợp lệ xuất hiện trong kết quả. |
| T05 | FR-05, FR-07, NFR-03 | Tắt Gemini, thiếu biến môi trường, mock quota/timeout/provider error và JSON sai. Kiểm tra mode, fallback reason, nhánh dùng lại evidence và khả năng trả câu làm rõ. Provider spy xác nhận thiếu quyền thì 0 cuộc gọi, payload hợp lệ loại nhãn nguồn và mã định danh nghiệp vụ. |
| T06 | FR-06 | So tổng quan, preview, CSV trên cùng scope. So tiền âm, dấu phẩy CSV, ô null, số 0, UUID, kỳ trước và cờ dữ liệu. Tên file và nhãn dữ liệu tùy ý không đi vào trường text của CSV. |
| T07 | FR-07, NFR-03 | PATCH lựa chọn hợp lệ, từ chối field lạ và origin trái phép, giữ cấu hình sau restart. Kiểm tra API, log, trình duyệt và request tracing về rò rỉ key, dữ liệu nguồn, prompt và phản hồi thô. |
| T08 | NFR-04 | Từ 360 px đến desktop, thao tác filter và form qua bàn phím, trạng thái focus, trạng thái tải/rỗng/lỗi, đọc số liệu thay thế cho chart. Đổi filter khi request đang chạy để kiểm tra tránh hiển thị phản hồi cũ. |
| T09 | NFR-01, NFR-02, NFR-05 | Checkout sạch trên Windows, Compose, migration, health, smoke demo local và đo ngân sách. Kiểm tra README và ghi lại version thực tế, thời gian và kết quả. |

Ở M4, `test_copilot.py` đối chiếu bốn tool với Analytics và kiểm tra kỳ rỗng, yêu cầu sai, prompt injection và khóa phạm vi. `test_gemini.py` mô phỏng HTTP qua Google GenAI SDK để kiểm tra hai pha, dữ liệu outbound, phản hồi sai, timeout và quota. `copilot.spec.ts` kiểm chứng chat Local trên Compose, sao chép, thông báo fallback, đổi dataset/kỳ và giao diện 360 px. Dùng fixture giả lập và chạy Gemini tắt trong bộ hồi quy.

Ở M5, `test_reports.py` đối chiếu CSV với bản xem trước, Overview, Customers và Copilot. `test_settings.py` kiểm tra PATCH, quyền truy cập từ origin, trạng thái Gemini và dữ liệu phản hồi. Chạy `powershell -ExecutionPolicy Bypass -File scripts/test-settings-restart.ps1` từ thư mục gốc với Compose đang chạy để kiểm tra cấu hình sau khi API khởi động lại. Script phục hồi cấu hình ban đầu. `reports-settings.spec.ts` kiểm tra tệp tải về, lỗi tải và lưu, đổi ngôn ngữ và điều hướng bảy màn hình ở 1.440, 900 và 360 px.

Ở M6, `scripts/benchmark.py` chạy upload và đo API trên một project Compose mới. Ma trận nghiệm thu ghi kết quả hồi quy, PostgreSQL, bảo mật và bước kiểm thử Gemini khi có cấu hình. [Nghiệm thu MVP](MVP_ACCEPTANCE.md) · [Cách tái chạy benchmark](PERFORMANCE_REPORT.md#tái-chạy-trên-windows)

## Cổng nghiệm thu và ngân sách tham chiếu

- Máy tham chiếu Windows có ít nhất 4 luồng CPU, RAM 8 GiB và Docker được cấp tối thiểu 2 vCPU cùng 3 GiB RAM. Với fixture tổng hợp 50.000 dòng, mỗi lần trong 3 lượt import CSV/XLSX đo riêng sau khi service sẵn sàng hoàn thành trong 30 giây và bộ nhớ đỉnh container API tối đa 768 MiB. Tạo file có bytes khác giữa các lượt đo để đi qua nhánh parse.
- Trên cùng máy và dataset, p95 trong 30 request tuần tự cho từng endpoint Overview, Sales và Customers sau warmup tối đa 2 giây. Copilot local p95 tối đa 3 giây và Reports CSV p95 tối đa 2 giây trong cùng cách đo. Ghi cả độ trễ, tốc độ/định dạng nhập và đỉnh bộ nhớ. Gemini dùng ngân sách provider trong thiết kế Copilot và đo riêng.
- Trước khi chốt M6, chạy các test bắt buộc cho FR-01–FR-07 và NFR-01–NFR-05. Kết quả phải có môi trường, fixture, lệnh, trạng thái và vấn đề mở. Flow local phải demo được. Kiểm thử live Gemini ghi là chưa chạy nếu thiếu cấu hình và chỉ xác nhận triển khai live khi có kết quả thực tế.

[Thiết kế hệ thống](ARCHITECTURE.md) · [Lộ trình](ROADMAP.md)
