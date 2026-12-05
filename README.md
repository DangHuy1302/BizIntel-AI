# BizIntel AI

**AI-Powered Business Intelligence Copilot** · Dự án portfolio của **Bùi Đăng Huy** ([DangHuy1302](https://github.com/DangHuy1302)), ngành Hệ thống thông tin, Đại học Thủy lợi.

BizIntel AI chuyển dữ liệu bán hàng từ CSV hoặc Excel thành dashboard. Người dùng nhập tệp, chọn bộ dữ liệu và khoảng ngày, rồi đối chiếu KPI với dữ liệu lưu trong PostgreSQL. Báo cáo và Copilot là các milestone tiếp theo.

## Trạng thái phát triển

**Giai đoạn 02 · Nền tảng, nhập dữ liệu và Overview.** Health API, migration PostgreSQL, Data Sources và Overview đã chạy qua Docker Compose trên Windows. Data Sources hỗ trợ CSV/XLSX, lỗi theo dòng/cột, loại trùng và chọn snapshot. Overview có KPI, so sánh kỳ, xu hướng ngày và bảng số liệu. Sales, Customers, AI Copilot, Reports và Settings đang hiển thị trạng thái chờ triển khai.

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
- Chỉ cổng web được publish. API tự chạy Alembic trước khi khởi động. Tài khoản PostgreSQL của API có quyền đọc và chèn. Tài khoản migration quản lý schema riêng. Giữ `.env` cục bộ và giữ thông tin đăng nhập khớp với volume PostgreSQL đã khởi tạo.
- Chạy `docker compose down` để dừng dịch vụ và giữ volume. Bản chạy hiện tại dùng dịch vụ cục bộ, không cần Gemini API key.

### Demo nhanh

1. Mở **Data Sources** và tải một trong hai tệp mẫu giả lập [CSV](fixtures/synthetic/sales-demo.csv) hoặc [XLSX](fixtures/synthetic/sales-demo.xlsx).
2. Chọn tệp, bấm **Nhập dữ liệu** rồi **Mở Overview**. Kết quả nhập hiển thị 7 dòng hợp lệ và 3 dòng chưa phân loại. Nhập lại cùng tệp để xem thông báo tái sử dụng dataset.
3. Chọn từ 04/01/2025 đến hết 06/01/2025 và bấm **Áp dụng**. Kết quả là doanh thu **550 VND**, lợi nhuận gộp **210 VND**, **4** đơn, **3** khách và doanh thu tăng **120%** so với kỳ liền trước.

## Ảnh giao diện thực tế

Ảnh chụp từ Microsoft Edge trên Windows với ứng dụng Compose và dữ liệu mẫu giả lập.

![Overview hiển thị KPI và biểu đồ từ dữ liệu đã nhập](docs/screenshots/overview.png)

![Data Sources hiển thị kết quả nhập lại và hai bộ dữ liệu mẫu](docs/screenshots/data-sources.png)

## Kiến trúc hiện tại

React, TypeScript, Vite, Tailwind CSS và Recharts chạy trong SPA do Nginx phục vụ. Nginx chuyển tiếp `/api/` cùng origin đến FastAPI. Backend dùng Pydantic cho hợp đồng phản hồi và SQLAlchemy cho truy cập PostgreSQL. Alembic tạo schema và dữ liệu cấu hình ban đầu.

Import kiểm tra định dạng và giới hạn, chuẩn hóa dòng, rồi ghi snapshot trong một transaction. Hash SHA-256 nhận diện lần nhập lại. Dịch vụ Analytics đọc theo dataset đã chọn và tính KPI, xu hướng và kỳ so sánh bằng SQL và số học decimal. [Kiến trúc](docs/ARCHITECTURE.md) · [Hợp đồng API](docs/API_DESIGN.md) · [Hợp đồng dữ liệu](docs/REQUIREMENTS.md)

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

Đã kiểm chứng trên Windows với Python 3.14, Node.js 22, Docker Desktop và Microsoft Edge. Pytest kiểm tra parser, HTTP trên Compose và KPI. Vitest kiểm tra định dạng ngày, tiền và tỷ lệ. Playwright kiểm tra nhập file, bộ lọc sau tải lại, hiển thị lỗi và layout 360 px. Bộ `backend/tests/test_transactions.py` đã kiểm tra rollback và cạnh tranh hash trên PostgreSQL trong một database tạm được migrate riêng.

## Roadmap

| Milestone | Trạng thái |
| --- | --- |
| M0 · Thiết kế | Hoàn thành tài liệu và hợp đồng. |
| M1–M2 · Nền tảng và nhập liệu | Đã chạy và kiểm thử trên Windows. |
| M3 · Analytics | Overview đã chạy và kiểm thử. Sales và Customers là phần triển khai tiếp theo. |
| M4–M6 · Copilot, báo cáo, cấu hình và chốt MVP | Chờ triển khai theo [lộ trình](docs/ROADMAP.md). |

## MVP dự kiến

| Màn hình | Công việc của người dùng |
| --- | --- |
| Overview | Theo dõi doanh thu, lợi nhuận gộp, đơn hàng, khách hàng và xu hướng so với kỳ liền trước. |
| Data Sources | Nhập CSV/XLSX, đọc lỗi theo dòng và chọn bộ dữ liệu để phân tích. |
| Sales | Xem doanh thu và lợi nhuận theo ngày, tháng, sản phẩm và danh mục. |
| Customers | Xem khách mới, khách quay lại và tỷ lệ mua lặp trong kỳ. |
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
