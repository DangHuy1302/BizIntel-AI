# Kiến trúc hệ thống

React SPA và FastAPI modular monolith chạy trên máy người dùng. PostgreSQL là nguồn chuẩn của dữ liệu nghiệp vụ. Web proxy phục vụ SPA và chuyển tiếp `/api/*` cùng origin sang API. SQLAlchemy quản lý truy vấn có tham số. Alembic quản lý migration.

```mermaid
flowchart LR
    Browser["Trình duyệt"]
    subgraph Local["Docker Compose cục bộ"]
        Web["Web proxy và React SPA"]
        API["FastAPI / Pydantic"]
        Import["Import service"]
        BI["Analytics service"]
        Report["Reports service"]
        Copilot["Copilot orchestrator"]
        Settings["Settings service"]
        DB[("PostgreSQL")]
        Web --> API
        API --> Import
        API --> BI
        API --> Report
        API --> Copilot
        API --> Settings
        Report --> BI
        Copilot --> BI
        Copilot --> Settings
        Import --> DB
        BI --> DB
        Settings --> DB
    end
    Gemini["Gemini API tùy chọn"]
    Browser --> Web
    Copilot -.-> Gemini
```

## Trách nhiệm module và ranh giới

| Module | Trách nhiệm |
| --- | --- |
| Web | Chọn dataset và kỳ, gọi REST API, dựng trạng thái UI, bảng và biểu đồ. |
| API | Kiểm tra request, ánh xạ status và error envelope, gắn request ID. |
| Import | Giới hạn input, phân tích CSV/XLSX, chuẩn hóa, chẩn đoán và commit nguyên tử. |
| Analytics | Kiểm tra scope, tính KPI, xu hướng, bảng xếp hạng và phân nhóm khách. |
| Reports | Dùng kết quả Analytics và mã hóa bản xem trước/CSV theo mẫu. |
| Copilot | Định tuyến cục bộ, điều phối Gemini, xác thực tool và evidence, diễn giải. |
| Settings | Lưu lựa chọn ứng dụng, suy ra trạng thái từ biến môi trường backend. |
| Data access | Repository và SQLAlchemy quản lý session, transaction, truy vấn phạm vi dataset và migration. |

Trong giai đoạn triển khai, backend có thể dùng `app/api/`, `app/services/`, `app/repositories/` và `app/integrations/`. Frontend tổ chức theo màn hình và thành phần dùng chung. Pandas hỗ trợ thao tác dạng bảng trong giới hạn import. Giá trị nghiệp vụ phải qua bước xác thực kiểu trước khi được ghi và tính KPI. PostgreSQL tính các phép tổng hợp trên dữ liệu đã chuẩn hóa.

## Nhập file

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant API as FastAPI
    participant Importer as Import service
    participant DB as PostgreSQL
    User->>API: Upload CSV hoặc XLSX
    API->>Importer: Stream có giới hạn và SHA-256
    Importer->>DB: Tìm dataset cùng hash
    alt Dataset đã commit
        DB-->>Importer: Metadata của snapshot
        API-->>User: 200 và dataset_id hiện có
    else File mới
        Importer->>Importer: Kiểm tra, chuẩn hóa và loại trùng
        alt File lỗi
            API-->>User: 4xx và chẩn đoán giới hạn
        else File hợp lệ
            Importer->>DB: Ghi snapshot và các bảng trong một transaction
            DB-->>Importer: Commit hoặc trả snapshot đã commit cùng hash
            API-->>User: 201 hoặc 200 và dataset_id
        end
    end
```

UI chuyển sang dataset đã chọn sau khi có phản hồi thành công. Bộ lọc ngày lấy từ API hoặc được người dùng đặt. Các màn hình phân tích, báo cáo và Copilot luôn gửi dataset ID rõ ràng. Snapshot bất biến giữ kết quả ổn định giữa lượt xem, hỏi và tải CSV.

## Luồng Copilot

```mermaid
flowchart TD
    Ask["Câu hỏi, ngôn ngữ, dataset và khoảng ngày"]
    Scope["Backend khóa phạm vi phân tích"]
    Consent{"Backend cho phép và lượt chọn Gemini?"}
    Project["Chiếu câu hỏi thành tín hiệu nghiệp vụ"]
    Plan["Gemini đề xuất một tool"]
    LocalPlan["Query có cấu trúc hoặc bộ định tuyến cục bộ"]
    Check["Xác thực tool, tham số và scope"]
    Analytics["Analytics đọc số liệu từ PostgreSQL"]
    Output["Gemini Structured Output chọn mẫu và evidence"]
    Build["Backend kiểm tra evidence và dựng câu trả lời"]
    Result["Trả số liệu, kỳ, nguồn và trạng thái"]
    Ask --> Scope --> Consent
    Consent -->|Có| Project --> Plan
    Consent -->|Cục bộ hoặc Gemini bị chặn| LocalPlan
    Plan -->|Tool hợp lệ| Check
    Plan -->|Cần làm rõ| Result
    Plan -->|Lỗi hoặc tool sai| LocalPlan
    LocalPlan -->|Nhận diện được| Check
    LocalPlan -->|Cần làm rõ| Result
    Check --> Analytics
    Analytics -->|Có dữ liệu và dùng Gemini| Output
    Analytics -->|Cục bộ hoặc kỳ rỗng| Build
    Output -->|Mẫu hợp lệ| Build
    Output -->|Lỗi hoặc evidence sai| Build
    Build --> Result
```

## Triển khai, dữ liệu và vận hành

- Compose dự kiến có `web`, `api`, `db` và một volume PostgreSQL. Chỉ publish web tại `127.0.0.1:8080`. API và DB trao đổi qua mạng nội bộ. Web dev dùng Vite proxy và bind loopback. Xác thực Host và Origin cho thao tác ghi từ trình duyệt. Giữ chính sách same-origin và từ chối origin ngoài cấu hình trên các đường ghi.
- API xử lý upload bằng file tạm có tên do server sinh, trong thư mục riêng, dọn ở mọi nhánh xử lý. Chặn định dạng lạ, kiểm tra cấu trúc XLSX và áp giới hạn dung lượng nén/giải nén trước khi đọc. Dùng một API worker, giới hạn số upload đang xử lý và chạy một parser tại một thời điểm. Các request vượt sức chứa nhận `503` và có thể thử lại. Connection, giới hạn parser và deadline là cấu hình server.
- Log ghi request ID, route, trạng thái, thời lượng và mã lỗi hoặc fallback. Không ghi tên file, nội dung upload, prompt, phản hồi thô Gemini, khóa hay chuỗi kết nối. Thiết lập timeout ở lời gọi Gemini và ngân sách tổng cho một lượt.
- Database role vận hành ứng dụng và role migration tách quyền. Analytics và Copilot dùng session đọc. AI có thể đề xuất tên tool trong allowlist. Backend sở hữu toàn bộ logic truy vấn và dữ liệu truyền ra nhà cung cấp.

[Thiết kế dữ liệu](DATABASE_DESIGN.md) · [REST API](API_DESIGN.md) · [Copilot](AI_COPILOT_DESIGN.md) · [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
