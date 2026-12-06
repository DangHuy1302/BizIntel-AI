# Báo cáo hiệu năng MVP v1.0.0

Ngày đo 06/12/2026. Máy Windows 11 Home build 26300 dùng Intel Core i5-13500H, 16 luồng CPU và 15,64 GiB RAM Windows báo khả dụng. Docker Desktop có Docker Engine 29.8.1, Compose 5.5.1, cgroup v2, 16 vCPU và 3,82 GiB RAM cho Linux VM. PostgreSQL 17.12 chạy từ image xây trên `postgres:17-alpine` với gói hệ điều hành đã cập nhật. Tác vụ đo chạy từ Python 3.14.2 trên host Windows, qua Nginx tại `127.0.0.1:18082`. [Ngưỡng tham chiếu](TEST_PLAN.md#cổng-nghiệm-thu-và-ngân-sách-tham-chiếu)

## Dữ liệu và phương pháp

- Fixture 50.000 dòng tổng hợp dùng seed `20250301` và cùng generator với `business-demo.csv`. Tạo ba bản đầy đủ và lấy thêm mẫu cách đều từ bản thứ tư để giữ độ phủ năm 2025. Mã đơn và mã khách có tiền tố theo bản sao. Các fixture nhỏ đối chiếu KPI vẫn giữ nguyên.
- Ba lần CSV dùng UTF-8, UTF-8 BOM hoặc kết thúc dòng CRLF. Ba lần XLSX có tiêu đề worksheet khác nhau và cùng bản ghi đã chuẩn hóa. Seed tái tạo nội dung dòng. Metadata ZIP của XLSX có thể thay đổi khi sinh lại. Lượt nghiệm thu phát lại đúng sáu file tổng hợp đã tạo ở lượt đầu.
- Mỗi lượt nhập chạy với API và web mới, PostgreSQL chung trong project benchmark có volume riêng. Bắt đầu bấm giờ ngay trước `POST /datasets`, dừng khi đã đọc response. Kiểm tra cả sáu phản hồi HTTP `201`, `reused=false`, 50.000 dòng giữ lại, SHA-256 khác nhau, ID mới và KPI bằng nhau.
- Đọc `memory.peak` của cgroup API ngay sau import. Chỉ số bao gồm tiến trình trong API container và bộ nhớ được cgroup tính từ lúc khởi động mới. Đơn vị MiB tính theo 1.048.576 bytes. [Linux cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html)
- Đo API trên snapshot CSV đầu tiên với `from=2025-01-01`, `to=2026-01-01` loại trừ, Sales nhóm theo sản phẩm. Local Copilot dùng câu “Doanh thu và lợi nhuận kỳ này?”. Mỗi endpoint có 5 request làm nóng và 30 request tuần tự qua cùng HTTP client. Báo median làm p50, mẫu thứ 29 sau khi sắp tăng làm p95, và giá trị lớn nhất. Thời gian tính đến khi đã nhận toàn bộ body.

## Xử lý lỗi hiệu năng

Lượt đầu ghi được cả sáu snapshot, nhưng câu SQL tổng hợp theo ngày của lần đối chiếu thứ sáu bị PostgreSQL hủy theo `statement_timeout=30000`. Đo lại trên volume đó sau khi thống kê đã cập nhật cho HTTP 200. `EXPLAIN` với kế hoạch chung ước tính 163 đơn và chọn nested loop cho một kỳ năm có 32.645 đơn thực tế. Kế hoạch theo tham số chọn parallel hash join, với thời gian thực thi 26,0 ms trong phép chẩn đoán trên dữ liệu đã có thống kê. [PostgreSQL PREPARE](https://www.postgresql.org/docs/17/sql-prepare.html)

Thử áp kế hoạch theo tham số cho toàn bộ kết nối khiến một lượt XLSX gặp HTTP 504 trong lúc PostgreSQL vẫn ghi dòng. Giới hạn thiết lập vào transaction đọc khôi phục tốc độ import, nhưng phép đối chiếu vẫn chạm timeout ngay trước khi PostgreSQL tự cập nhật thống kê. Bản sửa cuối cùng lập kế hoạch theo tham số và giảm ưu tiên nested loop chỉ trong transaction đọc của Analytics, Reports và Copilot. Ghi hàng loạt dùng chính sách mặc định. Đo lại trên PostgreSQL sạch với nguyên sáu file. Kiểm thử PostgreSQL kiểm tra các thiết lập này tự hết khi trả kết nối về pool.

## Kết quả nghiệm thu

Cả sáu lượt trên các image đã vá tạo snapshot mới, cho cùng KPI và đạt ngưỡng 30 giây cùng 768 MiB. Lượt chậm nhất mất **17,919 giây**. Đỉnh bộ nhớ cao nhất là **201,83 MiB**.

| Định dạng | Lượt | Bytes | Tiền tố SHA-256 | Thời gian (giây) | Đỉnh API (MiB) |
| --- | ---: | ---: | --- | ---: | ---: |
| CSV | 1 | 5.496.718 | `ff515e9d` | 8,642 | 191,91 |
| CSV | 2 | 5.496.721 | `2b337276` | 8,716 | 190,39 |
| CSV | 3 | 5.546.719 | `8f031d7a` | 7,970 | 196,53 |
| XLSX | 1 | 2.351.055 | `5477eaa2` | 17,919 | 197,76 |
| XLSX | 2 | 2.351.057 | `6e9bac4c` | 17,600 | 198,60 |
| XLSX | 3 | 2.351.056 | `12875398` | 17,358 | 201,83 |

| Endpoint | p50 (ms) | p95 (ms) | Lớn nhất (ms) | Ngưỡng p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Overview | 70,2 | 113,6 | 114,5 | 2.000 |
| Sales theo sản phẩm | 68,5 | 78,7 | 82,0 | 2.000 |
| Customers | 231,1 | 295,4 | 338,5 | 2.000 |
| Local Copilot | 76,2 | 115,6 | 139,1 | 3.000 |
| Reports CSV | 63,3 | 77,1 | 88,7 | 2.000 |

Cả 150 request trong mẫu đo trả HTTP 200. Local Copilot trả `answered` ở `mode=local`. Trong bước đối chiếu sáu snapshot trước warmup, hai request Overview mới nhập mất khoảng 6,5 và 6,7 giây theo log API. Tất cả trả HTTP 200. p95 trong bảng áp dụng cho tải sau warmup theo đặc tả. Gemini live chờ cấu hình nên chưa có số đo nhà cung cấp.

## Tái chạy trên Windows

Chuẩn bị Python dependencies theo [README](../README.md#kiểm-thử). Từ thư mục repo, chọn project mới và cổng loopback còn trống. Đo trước khi nhập fixture khác hoặc chạy hồi quy trên project đó. Mỗi lượt có thể sinh file trong thư mục output hoặc đọc lại sáu file giả lập đã lưu bằng `--fixtures`.

```powershell
$project = 'bizintel-m6-' + (Get-Date -Format yyyyMMddHHmmss)
$runDir = "tmp/$project"
New-Item -ItemType Directory -Path $runDir | Out-Null
$envFile = "$runDir/isolated.env"
$overrideFile = "$runDir/compose.override.yaml"
@(
    "POSTGRES_PASSWORD=$([guid]::NewGuid().ToString('N'))"
    "APP_DB_PASSWORD=$([guid]::NewGuid().ToString('N'))"
    'GEMINI_MODEL='
    'GEMINI_API_KEY='
) | Set-Content -Encoding ASCII $envFile
@'
services:
  web:
    ports: !override
      - "127.0.0.1:18082:80"
'@ | Set-Content -Encoding ASCII $overrideFile
$composeArgs = @('-p', $project, '--env-file', $envFile, '-f', 'compose.yaml', '-f', $overrideFile)
docker compose @composeArgs build --pull --no-cache
docker compose @composeArgs up -d --wait
.\.venv\Scripts\python.exe scripts/benchmark.py --project $project --env-file $envFile --override $overrideFile --url http://127.0.0.1:18082 --output "$runDir/results"
```

Xem `benchmark.json` để đọc kết quả, `imports.jsonl` để kiểm tra từng lần nhập. Mã thoát là 1 nếu một ngân sách bị vượt. Dùng `docker compose @composeArgs down` để dừng project và giữ volume của lần đo. Cgroup v2 cần có `memory.peak`. Máy và tải nền khác có thể cho số đo khác.
