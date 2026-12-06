# Nghiệm thu BizIntel AI MVP v1.0.0

Ngày kiểm thử trên Windows là 06/12/2026. Môi trường Compose có PostgreSQL cô lập, fixture 7 dòng để đối chiếu KPI, fixture tổng hợp 14.602 dòng để kiểm tra giao diện và fixture tổng hợp 50.000 dòng để đo tải. [Yêu cầu](REQUIREMENTS.md) · [MoSCoW](PROJECT_SCOPE.md#ưu-tiên-moscow) · [Kế hoạch kiểm thử](TEST_PLAN.md) · [Báo cáo hiệu năng](PERFORMANCE_REPORT.md)

## Ma trận nghiệm thu

| Mã | Kết quả quan sát | Minh chứng | Trạng thái |
| --- | --- | --- | --- |
| FR-01 | CSV và XLSX 7 dòng tạo hai snapshot có cùng KPI. Retry đúng bytes trả lại cùng ID. Dữ liệu sai bị từ chối với chẩn đoán theo vị trí. Luồng Data Sources nhập và chọn snapshot. | T01–T02. `test_imports.py`, `test_api.py`, `test_transactions.py`, `import-overview.spec.ts`. | Đạt |
| FR-02 | Kỳ 04–06/01/2025 cho doanh thu 550 VND, lợi nhuận gộp 210 VND, 4 đơn, 3 khách và tăng trưởng 120%. Đổi kỳ hoặc dataset truy vấn lại đúng phạm vi. | T03. `test_analytics.py`, `analytics.spec.ts`, `import-overview.spec.ts`. | Đạt |
| FR-03 | Sales theo ngày/tháng, sản phẩm/danh mục, xếp hạng và phân trang. Tổng nhóm khớp KPI cùng kỳ. Kỳ rỗng và lợi nhuận âm có kiểm thử. | T03. `test_analytics.py`, `analytics.spec.ts`. | Đạt |
| FR-04 | Fixture trả 2 khách mới, 1 quay lại, 1 mua lặp, tỷ lệ mua lặp 33,33%. Xếp hạng và xu hướng giữ phạm vi dataset. | T03. `test_analytics.py`, `analytics.spec.ts`. | Đạt |
| FR-05 | Local trả lời Việt/Anh từ Analytics với kỳ, nguồn và bằng chứng. Câu mơ hồ và kỳ rỗng dùng trạng thái riêng. Mock qua SDK kiểm tra Function Calling, Structured Output, giới hạn outbound và fallback. | T04–T05. `test_copilot.py`, `test_gemini.py`, `copilot.spec.ts`. | Đạt cho MVP. Gemini live chờ cấu hình. |
| FR-06 | Reports và CSV có cùng phạm vi và KPI như Overview và Customers. Kỳ rỗng xuất được. CSV giữ số âm, phân biệt `0` với ô rỗng, tự sinh tên file và dùng UTF-8 BOM. | T06. `test_reports.py`, `reports-settings.spec.ts`. | Đạt |
| FR-07 | Lưu ngôn ngữ và quyền Gemini, đọc lại sau restart. API chỉ trả ba trường công khai. Local vẫn chạy khi Gemini thiếu cấu hình. | T05, T07. `test_settings.py`, `reports-settings.spec.ts`, `test-settings-restart.ps1`. | Đạt |
| NFR-01 | Build web và API trên Windows. PostgreSQL sạch áp hai migration và health trả HTTP 200. Demo chạy với Gemini tắt. | T09. `docker compose build --no-cache`, `up -d --wait`, `/api/v1/health`. | Đạt |
| NFR-02 | Rollback, ghi đồng thời cùng hash, ràng buộc chéo dataset và timeout đã kiểm tra. Sáu lần import và năm endpoint nằm trong ngân sách tại máy tham chiếu. | T01–T02, T09. `test_transactions.py`, `test_api.py`, [benchmark](PERFORMANCE_REPORT.md). | Đạt |
| NFR-03 | Web bind loopback. API và DB dùng mạng Compose. Đường ghi kiểm tra Origin, dữ liệu Gemini giới hạn theo schema và log dùng mẫu route. | T01, T05–T07. [Rà soát bảo mật](#rà-soát-bảo-mật). | Đạt trong phạm vi cục bộ |
| NFR-04 | Bảy màn hình kiểm tra ở 1.440, 900 và 360 px. Menu hỗ trợ Escape, ô ngày liên kết lỗi, dữ liệu biểu đồ mở được bằng bàn phím. Có ca tải, rỗng và lỗi. | T08. `analytics.spec.ts`, `copilot.spec.ts`, `reports-settings.spec.ts`. | Đạt trên Edge |
| NFR-05 | Các màn hình tái sử dụng một dịch vụ KPI. Fixture đối chiếu, hướng dẫn chạy, kết quả kiểm thử và kịch bản demo nằm trong repo. | T09. [README](../README.md), [hướng dẫn](USER_GUIDE.md), [demo](DEMO_GUIDE.md). | Đạt |

Mọi mục **Must** dùng các tiêu chí FR-01–FR-07 và NFR-01–NFR-05 ở bảng trên. Kiểm thử Gemini live là bước tùy chọn khi có cấu hình Free Tier. Template CSV và bộ lọc URL cũng đã triển khai.

## Kết quả kiểm thử

| Kiểm thử | Kết quả trên bản phát hành |
| --- | --- |
| Compose từ môi trường sạch | `build --pull --no-cache` và `up -d --wait` thành công. PostgreSQL 17.12 áp migration đến `0002_app_settings_update`. Health trả HTTP 200 và OpenAPI báo `1.0.0`. |
| Pytest | 102 đạt trong 36,02 giây. 4 ca giao dịch được chạy riêng trên PostgreSQL cô lập. |
| PostgreSQL | 4/4 đạt. Rollback sau lỗi ràng buộc, ghi đồng thời theo hash, khóa ngoại chéo dataset và phạm vi thiết lập của transaction đọc. |
| Vitest | 6/6 đạt. |
| Playwright | 17/17 đạt trong 46,7 giây. Microsoft Edge 158.0.4370.61 trên Windows. Bảy màn hình chạy ở desktop, tablet và mobile. Luồng điều hướng bình thường có 0 lỗi/cảnh báo console và 0 phản hồi API lỗi quan sát được. |
| Kiểm tra bổ sung | Settings giữ lựa chọn qua restart. Local Copilot trả lời trên dữ liệu đã nhập khi Gemini tắt. Trên Edge ở 360 px, Overview hiển thị đủ 365 ngày, Sales đủ 12 tháng và Customers khớp tổng khách API trên dataset 50.000 dòng. |

Chạy lệnh Pytest, Vitest và Playwright theo [README](../README.md#kiểm-thử), với `BIZINTEL_TEST_URL` trỏ tới Compose cô lập. Thực hiện ba nhóm theo thứ tự để Settings và dữ liệu fixture giữ trạng thái dự đoán được.

Tám ảnh chụp từ Compose bản phát hành bao phủ bảy màn hình và một ảnh bằng chứng Copilot. Có thể chụp lại khi chạy Playwright từ `frontend`, bằng cách đặt `BIZINTEL_SCREENSHOTS`, `BIZINTEL_COPILOT_SCREENSHOTS` và `BIZINTEL_M5_SCREENSHOTS` tới `../docs/screenshots`. [Ảnh trong README](../README.md#ảnh-giao-diện-thực-tế)

Các bài kiểm thử giao dịch dùng database riêng trên PostgreSQL. `$composeArgs` là các đối số chỉ tới Compose cô lập theo [hướng dẫn tái chạy](PERFORMANCE_REPORT.md#tái-chạy-trên-windows). Dùng một tên database mới cho mỗi lượt.

```powershell
$testDb = 'bizintel_test_' + (Get-Date -Format yyyyMMddHHmmss)
docker compose @composeArgs exec -T -e TEST_DB=$testDb db sh -ec 'createdb -U $POSTGRES_USER $TEST_DB'
Get-Content -Raw backend/tests/test_transactions.py |
    docker compose @composeArgs run --rm --no-deps -T -e DB_NAME=$testDb -e BIZINTEL_TEST_TRANSACTIONS=1 api sh -ec 'alembic upgrade head && python -'
& ./scripts/test-settings-restart.ps1 -BaseUrl 'http://127.0.0.1:18082' -ComposeArgs $composeArgs
```

## Rà soát bảo mật

| Phạm vi | Kiểm tra và biện pháp |
| --- | --- |
| Bí mật và lịch sử Git | `.env` và tệp credentials được ignore. Rà working tree và lịch sử công khai theo mẫu token, private key, URL chứa thông tin xác thực và các giá trị bí mật cục bộ. Fixture công khai chỉ có dữ liệu tổng hợp. |
| SQL injection và phạm vi | Parameters đi qua UUID, enum và kiểm tra ngày. SQLAlchemy bind biến cho truy vấn. Analytics, Reports và tool Copilot đọc trong transaction chỉ đọc. PostgreSQL chặn tham chiếu chéo dataset. |
| Prompt injection và Gemini | Registry cho phép đúng tool đọc có schema. Backend tự gắn phạm vi, kiểm tra evidence và dựng số liệu. Mock SDK kiểm chứng dữ liệu gửi đi gồm tín hiệu định sẵn và KPI tổng hợp. |
| CSV injection | CSV export dùng mã KPI cố định, UUID, ngày, cờ và số đã định kiểu. Tên nguồn, tên sản phẩm và dữ liệu văn bản của file nguồn ở ngoài trường CSV. |
| Upload | Giới hạn bytes multipart, loại file, giải nén XLSX, số dòng và slot xử lý. Parser từ chối công thức, lỗi cấu trúc và dữ liệu xung đột. Chẩn đoán có số hàng và cột. |
| CORS và mạng | Docker publish web qua `127.0.0.1`. API và DB chỉ dùng mạng nội bộ. FastAPI kiểm tra Host và Origin đối với đường ghi. |
| Logs và phản hồi | API dùng mẫu route, HTTP status, request ID và mã lỗi. Bản phát hành tắt access log Nginx và hạ chi tiết lỗi tại proxy. Cảnh báo XLSX có thể chứa giá trị ô được chặn. Settings API chỉ trả cấu hình công khai. |

`pip-audit` kiểm tra 42 gói Python runtime và `npm audit` kiểm tra lockfile, cùng trả 0 cảnh báo. Trivy 0.77.0 quét gói hệ điều hành của ba image. Sau khi bổ sung cập nhật gói khi build, số cặp gói–CVE mức High hoặc Critical giảm từ 54 xuống 47 ở API, từ 13 xuống 0 ở web và từ 14 xuống 0 ở DB. 47 mục còn lại là 11 CVE mức High trên Debian, chưa có phiên bản vá trong nhánh đang dùng theo cơ sở dữ liệu đã quét. Cả ba image có 0 mục Critical. [Một bản vá OpenSSL của Debian](https://security-tracker.debian.org/tracker/CVE-2026-107494) · [Phạm vi quét Trivy](https://trivy.dev/docs/latest/target/container_image/)

Lệnh quét gồm `npm --prefix frontend audit`, `pip-audit --no-deps --disable-pip -r <danh-sách-pip-freeze-từ-image-api>`, `gitleaks git --redact=100 --log-opts=--all` và `trivy image --pkg-types os --scanners vuln --severity HIGH,CRITICAL <image>` cho ba image cục bộ. Kết quả phản ánh cơ sở dữ liệu advisory và phiên bản tại thời điểm nghiệm thu.

Ứng dụng chạy theo mô hình cục bộ một người dùng. Việc mở rộng ra mạng cần xác thực và phân quyền.

## Smoke test Gemini live

Trạng thái tại bản phát hành là **chưa chạy live**. Quy trình này dùng `sales-demo.csv` hoặc `sales-demo.xlsx` trong repository, từ dự án Gemini Developer API Free Tier. Khai báo `GEMINI_API_KEY` và `GEMINI_MODEL` trong `.env` cục bộ. Giữ khóa trong backend và kiểm tra model, hạn mức Free Tier trong AI Studio trước khi chạy. [Model và giá](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

1. Chạy `docker compose up -d --wait api` rồi `docker compose restart web`. Trong Settings, bật quyền Gemini và xác nhận **Configured**.
2. Chọn fixture 7 dòng trong Copilot và kỳ **04–06/01/2025**. Gửi “Doanh thu và lợi nhuận kỳ này?” với chế độ **Gemini**. Ghi HTTP status, thời gian của request `/copilot`, `mode`, `status` và `fallback_reason` ở Network trong DevTools. `mode=gemini`, `status=answered` và `fallback_reason=null` cho thấy cả Function Calling và Structured Output đã qua xác thực backend.
3. Đối chiếu kỳ, nguồn và bằng chứng với Overview cùng bộ lọc. Doanh thu kỳ hiện tại là 550 VND và lợi nhuận gộp là 210 VND. Kiểm tra hai pha chỉ nhận tín hiệu nghiệp vụ, locale, biên kỳ, tool/ID evidence và số liệu tổng hợp theo các assertion của `test_gemini.py`. Ghi lại kết quả kiểm tra mà không trích xuất nội dung request nhà cung cấp.
4. Tắt quyền Gemini trong Settings rồi gửi cùng câu hỏi ở chế độ Gemini bằng API cục bộ, dùng body `{"question":"Doanh thu và lợi nhuận kỳ này?","locale":"vi","mode":"gemini","from":"2025-01-04","to":"2025-01-07"}` tại `/api/v1/datasets/{dataset_id}/copilot`. Xác nhận `mode=local`, `fallback_reason=gemini_disabled` và KPI giữ nguyên. Kiểm thử mock đã bao phủ timeout, quota và dữ liệu trả sai.
