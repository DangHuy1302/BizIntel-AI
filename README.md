# BizIntel AI

**AI-Powered Business Intelligence Copilot** · Dự án portfolio của **Bùi Đăng Huy** ([DangHuy1302](https://github.com/DangHuy1302)), ngành Hệ thống thông tin, Đại học Thủy lợi.

BizIntel AI chuyển dữ liệu bán hàng từ CSV hoặc Excel thành dashboard. Người dùng chọn bộ dữ liệu và khoảng ngày, theo dõi KPI và hỏi Copilot bằng tiếng Việt hoặc tiếng Anh. Câu trả lời có số liệu, kỳ, nguồn và bằng chứng từ PostgreSQL.

## Trạng thái phát triển

**Giai đoạn 05 · Reports và Settings.** Cả bảy màn hình chạy qua Docker Compose trên Windows. Reports đối chiếu KPI của hai kỳ và tải CSV. Settings lưu ngôn ngữ mặc định và quyền sử dụng Gemini trong PostgreSQL. Local Copilot đã chạy với dữ liệu thật từ fixture. Gemini đã qua kiểm thử mock trên Google GenAI SDK và chưa được kiểm chứng live.

## Chạy trên Windows

Mở Docker Desktop ở chế độ Linux containers. Trong PowerShell tại thư mục dự án, chạy:

```powershell
if (-not (Test-Path .env)) {
    $migrationPassword = [guid]::NewGuid().ToString('N')
    $appPassword = [guid]::NewGuid().ToString('N')
    (Get-Content .env.example) |
        ForEach-Object {
            $_ -replace '^POSTGRES_PASSWORD=$', "POSTGRES_PASSWORD=$migrationPassword" `
               -replace '^APP_DB_PASSWORD=$', "APP_DB_PASSWORD=$appPassword"
        } | Set-Content -Encoding ascii .env
}
docker compose up --build -d --wait
```

- Ứng dụng tại [127.0.0.1:8080](http://127.0.0.1:8080), API docs tại [127.0.0.1:8080/api/docs](http://127.0.0.1:8080/api/docs) và health tại [127.0.0.1:8080/api/v1/health](http://127.0.0.1:8080/api/v1/health).
- Chỉ cổng web được publish. API tự chạy Alembic trước khi khởi động. Tài khoản PostgreSQL của API có quyền đọc, chèn và cập nhật đúng hai cột cấu hình. Tài khoản migration quản lý schema. Giữ `.env` cục bộ và giữ thông tin đăng nhập khớp với volume PostgreSQL đã khởi tạo.
- Chạy `docker compose down` để dừng dịch vụ và giữ volume. Dashboard và Local Copilot hoạt động khi thiếu Gemini API key.

### Demo nhanh

1. Mở **Data Sources** và tải một trong hai tệp mẫu giả lập [CSV](fixtures/synthetic/sales-demo.csv) hoặc [XLSX](fixtures/synthetic/sales-demo.xlsx).
2. Chọn tệp, bấm **Nhập dữ liệu** rồi **Mở Overview**. Kết quả nhập hiển thị 7 dòng hợp lệ và 3 dòng chưa phân loại. Nhập lại cùng tệp để xem thông báo tái sử dụng dataset.
3. Chọn từ 04/01/2025 đến hết 06/01/2025 và bấm **Áp dụng**. Kết quả là doanh thu **550 VND**, lợi nhuận gộp **210 VND**, **4** đơn, **3** khách và doanh thu tăng **120%** so với kỳ liền trước.
4. Để xem xu hướng dài hơn, tải **CSV bán hàng 2025** trong Data Sources và nhập [bộ dữ liệu tổng hợp 14.602 dòng](fixtures/synthetic/business-demo.csv). Trên Sales, chọn nửa cuối năm 2025 và nhóm theo tháng. Trên Customers, chọn tháng 12/2025 để xem xu hướng ngày, tần suất mua và xếp hạng khách. Dùng seed `20250301` để tái tạo tệp theo [hướng dẫn fixture](fixtures/synthetic/README.md).
5. Mở **AI Copilot** và giữ fixture nhỏ cùng kỳ 04/01/2025 đến hết 06/01/2025. Chọn câu hỏi mẫu hoặc nhập một câu trực tiếp. Mở bảng bằng chứng để đối chiếu kết quả với dashboard.
6. Mở **Reports** từ sidebar để giữ bộ lọc. Xem lại KPI của hai kỳ, sau đó chọn **Xuất CSV**. Doanh thu trong tệp là **550 VND** ở kỳ hiện tại và **250 VND** ở kỳ so sánh.
7. Mở **Settings**, chọn tiếng Việt hoặc tiếng Anh rồi lưu. Giao diện áp dụng thay đổi ngay, và ứng dụng nạp lại lựa chọn từ PostgreSQL khi mở lần sau.

| Câu hỏi mẫu | Kết quả với fixture nhỏ trong kỳ trên |
| --- | --- |
| Doanh thu và lợi nhuận kỳ này? | Doanh thu **550 VND**, lợi nhuận gộp **210 VND**, tăng trưởng doanh thu **120,00%**. |
| Show the monthly revenue trend. | January 2025 có **550 VND** doanh thu trong phạm vi ba ngày được chọn. |
| Top 2 products by gross profit | Alpha **160 VND**, Beta **60 VND**. |
| How often did customers buy again? | **1** khách mua lặp, tỷ lệ **33.33%**. |

### Chế độ Local và Gemini

**Local** là mặc định của mỗi lượt. Câu hỏi mẫu chạy tool đã định kiểu. Câu tự nhập được đối sánh với mẫu nghiệp vụ Việt/Anh. Khi cần đổi kỳ, dùng bộ lọc rồi gửi lại câu hỏi. Mỗi lượt dùng phạm vi hiện tại và không sử dụng lịch sử chat để suy luận câu tiếp theo.

Để kiểm thử **Gemini** trên fixture giả lập, điền model và khóa của dự án Gemini Developer API **Free Tier** vào `.env` cục bộ. Chạy lại `docker compose up -d --wait api` và `docker compose restart web`. Trong **Settings**, bật **Cho phép dùng Gemini** và lưu. Chọn Gemini cho lượt hỏi cần kiểm thử. **Configured** cho biết backend có đủ khóa và model. Việc xác thực khóa và quyền sử dụng model diễn ra khi gọi Gemini. [Model và Free Tier](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

Sau khi nâng cấp từ M4, mở **Settings** để lưu quyền Gemini cho bản M5.

```dotenv
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_API_KEY=
```

Gemini nhận tín hiệu nghiệp vụ đã lọc và số liệu tổng hợp để chọn tool và mẫu trả lời. Nội dung câu hỏi, tên nguồn và các mã định danh ở lại backend. Khi Gemini thiếu cấu hình, hết quota, timeout hoặc trả cấu trúc sai, Copilot chuyển sang Local và hiển thị lý do. Xem [sơ đồ luồng Copilot](docs/ARCHITECTURE.md#luồng-copilot) và [hợp đồng bằng chứng](docs/AI_COPILOT_DESIGN.md#bằng-chứng-và-structured-output).

## Ảnh giao diện thực tế

Ảnh chụp từ Microsoft Edge trên Windows với ứng dụng Compose và dữ liệu mẫu giả lập.

![Overview hiển thị KPI và biểu đồ từ dữ liệu đã nhập](docs/screenshots/overview.png)

![Data Sources hiển thị kết quả nhập lại và hai bộ dữ liệu mẫu](docs/screenshots/data-sources.png)

![Sales hiển thị KPI, xu hướng theo tháng và xếp hạng sản phẩm](docs/screenshots/sales.png)

![Customers hiển thị nhóm khách, tần suất và xếp hạng doanh thu](docs/screenshots/customers.png)

![Local Copilot trả lời với phạm vi đã chọn và thẻ KPI từ dữ liệu PostgreSQL](docs/screenshots/copilot.png)

![Local Copilot hiển thị bảng bằng chứng cho xếp hạng sản phẩm](docs/screenshots/copilot-evidence.png)

![Reports xem trước KPI hai kỳ, xu hướng và nút xuất CSV](docs/screenshots/reports.png)

![Settings hiển thị cấu hình Gemini và ngôn ngữ mặc định](docs/screenshots/settings.png)

## Kiến trúc hiện tại

React, TypeScript, Vite, Tailwind CSS và Recharts chạy trong SPA do Nginx phục vụ. Nginx chuyển tiếp `/api/` cùng origin đến FastAPI. Backend dùng Pydantic cho hợp đồng phản hồi và SQLAlchemy cho truy cập PostgreSQL. Alembic tạo schema và dữ liệu cấu hình ban đầu.

Import kiểm tra định dạng và giới hạn, chuẩn hóa dòng, rồi ghi snapshot trong một transaction. Hash SHA-256 nhận diện lần nhập lại. Analytics, Reports và Copilot dùng chung các truy vấn KPI. CSV UTF-8 BOM chứa KPI tổng hợp, mã dataset và các biên kỳ. Ô trống biểu thị giá trị chưa xác định. Settings lưu hai tùy chọn trong PostgreSQL và suy ra trạng thái Gemini tại backend. [Kiến trúc](docs/ARCHITECTURE.md) · [Hợp đồng API](docs/API_DESIGN.md) · [Hợp đồng dữ liệu](docs/REQUIREMENTS.md)

## Kiểm thử

Khởi động Compose trước khi chạy các kiểm thử HTTP và trình duyệt. Các kiểm thử HTTP sẽ nhập fixture giả lập vào instance đã chọn.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
$env:BIZINTEL_TEST_URL = 'http://127.0.0.1:8080'
Push-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location

Push-Location frontend
npm.cmd ci
npm.cmd run build
npm.cmd test
$env:BIZINTEL_BROWSER = 'msedge'
npm.cmd run test:e2e
Pop-Location
```

Đã kiểm chứng trên Windows với Python 3.14, Node.js 22, Docker Desktop và Microsoft Edge. Pytest kiểm tra parser, HTTP qua Compose, phân trang, tỷ lệ và đối chiếu KPI giữa ba màn hình. Vitest kiểm tra khoảng ngày, số 0 và số liệu tiền chính xác. Playwright kiểm tra nhập file, giữ bộ lọc, bảng và biểu đồ, phân trang, trạng thái rỗng/lỗi và giao diện ở 360 px. Hai ca giao dịch PostgreSQL chạy riêng trên database tạm đã áp migration.

Kiểm thử giai đoạn 04 bổ sung đối chiếu evidence với dashboard, câu hỏi Việt/Anh, yêu cầu sai và đổi bộ lọc. Mock Gemini dùng HTTP transport giả lập qua SDK thật, kiểm tra Function Calling, Structured Output, dữ liệu outbound và fallback. Chạy bộ hồi quy với Gemini tắt. Để tạo lại hai ảnh Copilot, đặt `BIZINTEL_COPILOT_SCREENSHOTS=../docs/screenshots` trong môi trường của lệnh Playwright tại thư mục frontend.

Kiểm thử M5 đối chiếu Reports với Overview, Customers và Copilot, kiểm tra BOM, tên tệp và nội dung CSV. Chạy `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-settings-restart.ps1` từ thư mục gốc để kiểm tra Settings sau khi API khởi động lại. Playwright kiểm tra bảy màn hình ở 1.440, 900 và 360 px, gồm điều hướng bằng bàn phím và đổi ngôn ngữ. Đặt `BIZINTEL_M5_SCREENSHOTS=../docs/screenshots` để chụp lại hai ảnh M5 khi chạy Playwright.

Đo p95 cục bộ với 30 request tuần tự cho mỗi endpoint sau warmup, trên snapshot tổng hợp 14.602 dòng và kỳ nửa cuối 2025. Overview đạt **68,2 ms**, Sales theo sản phẩm **61,0 ms**, Customers **89,5 ms**. Bộ đo hiệu năng ở ngưỡng 50.000 dòng thuộc đợt chốt MVP.

Trong M4, câu hỏi doanh thu chạy ở chế độ Local đạt **57,9 ms p95** qua 30 request tuần tự sau warmup trên cùng snapshot, với kỳ tháng 12/2025.

Trong M5, Reports CSV đạt **58,5 ms p95** với cùng dữ liệu, kỳ và cách đo. Bộ hồi quy M5 có **98 ca Pytest**, **2 ca giao dịch PostgreSQL chạy riêng**, **6 ca Vitest** và **15 ca Playwright** đạt.

## Roadmap

| Milestone | Trạng thái |
| --- | --- |
| M0 · Thiết kế | Hoàn thành tài liệu và hợp đồng. |
| M1–M2 · Nền tảng và nhập liệu | Đã chạy và kiểm thử trên Windows. |
| M3 · Analytics | Overview, Sales và Customers đã chạy và kiểm thử. Phân tích theo khu vực cần trường khu vực trong schema nguồn. |
| M4 · AI Copilot | Local đã chạy trên Compose. Gemini đã qua mock, chưa chạy live. |
| M5 · Báo cáo, cấu hình và UX | Reports và Settings đã chạy và kiểm thử trên Windows. |
| M6 · Chốt MVP | Đo ngưỡng 50.000 dòng, chạy và ghi nghiệm thu trên môi trường sạch, kiểm thử Gemini live khi có khóa Free Tier. |

## Chức năng MVP

| Màn hình | Công việc của người dùng |
| --- | --- |
| Overview | Theo dõi doanh thu, lợi nhuận gộp, đơn hàng, khách hàng và xu hướng so với kỳ liền trước. |
| Data Sources | Nhập CSV/XLSX, đọc lỗi theo dòng và chọn bộ dữ liệu để phân tích. |
| Sales | So sánh KPI bán hàng với kỳ trước, xem xu hướng ngày/tháng và xếp hạng theo sản phẩm hoặc danh mục. |
| Customers | Theo dõi khách mới, khách quay lại, mua lặp, doanh thu mỗi khách, xu hướng và xếp hạng theo doanh thu. |
| AI Copilot | Hỏi đáp dựa trên các công cụ phân tích của ứng dụng và xem kỳ, nguồn cùng bằng chứng. |
| Reports | Xem báo cáo KPI và tải bản CSV theo bộ lọc đang chọn. |
| Settings | Chọn ngôn ngữ mặc định, bật quyền sử dụng Gemini và xem trạng thái cấu hình. |

Phạm vi sau MVP gồm phát hiện bất thường, RFM, dự báo, Telegram Bot, người dùng và phân quyền, cùng tích hợp nhiều nguồn dữ liệu.

## Công nghệ theo lộ trình

| Lớp | Công nghệ |
| --- | --- |
| Giao diện | React, TypeScript, Vite, Tailwind CSS, Recharts |
| API và dữ liệu | Python, FastAPI, Pydantic, SQLAlchemy, Alembic, PostgreSQL |
| Nhập liệu và phân tích | Python CSV, openpyxl, SQL tham số hóa |
| AI | Google Gemini API, Function Calling, Structured Output và bộ phân tích cục bộ |
| Kiểm thử và vận hành | Pytest, Vitest, React Testing Library, Playwright cho luồng demo, Docker Compose, Git |

## Tài liệu

| Nội dung | Tài liệu |
| --- | --- |
| Bối cảnh, quyết định và quy tắc phát triển | [Project Context](PROJECT_CONTEXT.md), [Agent Instructions](AGENTS.md) |
| Phạm vi, yêu cầu, công thức KPI | [Project Scope](docs/PROJECT_SCOPE.md), [Requirements](docs/REQUIREMENTS.md) |
| Thiết kế hệ thống và giao diện | [Architecture](docs/ARCHITECTURE.md), [Database](docs/DATABASE_DESIGN.md), [REST API](docs/API_DESIGN.md), [AI Copilot](docs/AI_COPILOT_DESIGN.md), [UI/UX](docs/UI_UX_DESIGN.md) |
| Triển khai và nghiệm thu | [Roadmap](docs/ROADMAP.md), [Test Plan](docs/TEST_PLAN.md) |
