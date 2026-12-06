# Lịch sử thay đổi

## v1.0.0 · M6 · 06/12/2026

- Nghiệm thu luồng demo trên Windows, với Docker Compose và PostgreSQL cô lập.
- Thêm bộ đo import CSV/XLSX 50.000 dòng, bộ nhớ API và độ trễ của Analytics, Local Copilot và Reports CSV. Cho PostgreSQL lập kế hoạch theo tham số thật để xử lý ổn định các kỳ có số dòng chênh lệch lớn.
- Liên kết thông báo lỗi khoảng ngày với hai trường ngày, kiểm tra bảng số liệu bằng bàn phím và rà soát bảy màn hình ở ba kích thước.
- Lược dữ liệu đầu vào trong log proxy và cảnh báo XLSX. Trả chẩn đoán an toàn cho workbook lỗi cấu trúc.
- Áp dụng bản vá gói hệ điều hành có sẵn khi build image API, web và PostgreSQL. Ghi các CVE nền còn mở trong ma trận nghiệm thu.
- Bổ sung ma trận nghiệm thu, báo cáo hiệu năng, hướng dẫn người dùng và kịch bản demo. Gemini live chờ cấu hình Free Tier. Local và Gemini qua mock nằm trong bộ hồi quy đã chạy.

## M5 · Reports, Settings và giao diện Việt/Anh

- Thêm báo cáo tổng hợp hai kỳ và xuất CSV UTF-8 BOM, đối chiếu với Overview, Customers và Copilot.
- Lưu ngôn ngữ và quyền Gemini trong PostgreSQL. Hoàn thiện trạng thái cấu hình và điều hướng trên desktop, tablet và mobile.

## M4 · AI Copilot

- Thêm tool đọc có schema, nhận diện câu hỏi tiếng Việt/Anh, bằng chứng và giao diện Copilot.
- Tích hợp hai pha Gemini với Function Calling, Structured Output và fallback cục bộ. Kiểm thử bằng mock qua Google GenAI SDK.

## M3 · Analytics

- Thêm Sales và Customers, dùng chung quy tắc KPI với Overview. Bổ sung lọc kỳ, xếp hạng phân trang, biểu đồ và dữ liệu tổng hợp 14.602 dòng.

## M2 · Nhập liệu

- Thêm hợp đồng CSV/XLSX, hai fixture đối chiếu 7 dòng, kiểm tra lỗi theo vị trí và lưu snapshot nguyên tử với retry theo hash.

## M1 · Nền tảng

- Dựng React, FastAPI, PostgreSQL và Alembic qua Docker Compose. Thêm health API và khung điều hướng trên localhost.

## M0 · Thiết kế

- Chốt phạm vi, kiến trúc, các công thức KPI, hợp đồng API, mô hình dữ liệu, giao diện và kế hoạch kiểm thử.
