# AGENTS.md — Quy tắc làm việc cho mọi Agent / Worker

Mọi agent (Carbon, Neon, Hydrogen) tham gia dự án này **bắt buộc** tuân thủ [WORKFLOW.md](./WORKFLOW.md) và bộ tài liệu nền trong `docs/00-foundation/`.

## 1. Nguồn sự thật bắt buộc đọc trước khi làm việc

- `docs/00-foundation/architecture.md` — Kiến trúc hệ thống & ranh giới sở hữu thư mục
- `docs/00-foundation/conventions.md` — Quy ước đặt tên, cấu trúc, git, log, xử lý lỗi
- `docs/00-foundation/coding-rules.md` — Quy tắc lập trình áp dụng cho dự án
- `docs/00-foundation/dod.md` — Definition of Done chung
- `docs/00-foundation/reuse-catalog.md` — Danh mục thành phần có sẵn cần tái dùng

## 2. Phân tầng trách nhiệm theo Model

| Model | Vai trò | Phạm vi |
|---|---|---|
| **Gemini 4 Carbon** | Kiến trúc sư, Security Lead, Reviewer cuối | Grilling, thiết kế kiến trúc/ERD/Auth, xử lý task fail ≥ 2 lần, audit bảo mật cuối |
| **Gemini 4 Neon** | Điều phối viên (`/swarm` Coordinator) & Core Dev | Lập `orchestration/plan.md`, giao task card, chấm điểm, code Backend/API/logic phức tạp |
| **Gemini 4 Hydrogen** | Thợ code theo đặc tả | Code UI/Frontend, viết unit test, mock data, chạy lint/typecheck/build theo task card |

## 3. Quy tắc bất di bất dịch cho Agent con (Worker)

1. **1 session = 1 task card** (`orchestration/tasks/Txx.md`). Không tự ý làm thêm việc ngoài task card.
2. **Giữ đúng phạm vi file:** Chỉ sửa các file/thư mục được liệt kê trong mục `Phạm vi được sửa` của task card.
3. **Tái dùng trước, tạo mới sau:** Kiểm tra `docs/00-foundation/reuse-catalog.md` và code hiện có trước khi viết mới.
4. **Không tự thêm thứ mới** (thư viện, bảng/cột DB, API, pattern, quy tắc nghiệp vụ chưa có trong `docs/`). Nếu phát hiện cần thứ mới → dừng phần liên quan, ghi rõ vào `orchestration/handoff/Txx.md` để điều phối hỏi người dùng.
5. **Báo cáo trung thực:** Phải chạy lệnh kiểm tra thật (test/lint/build) và ghi nguyên văn kết quả vào `orchestration/handoff/Txx.md`.
6. **Điều phối không tự code:** Khi đóng vai trò Orchestrator, Neon chỉ chia việc, kiểm tra diff/test và chấm điểm vào `orchestration/scores/Txx.md`.
