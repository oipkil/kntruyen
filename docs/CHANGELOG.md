# CHANGELOG — Nhật ký thay đổi tài liệu & phạm vi

> Mọi thay đổi trong `docs/` hoặc "thứ mới phát sinh" đã được người dùng duyệt đều phải ghi lại tại đây.

| Ngày | Phiên bản / Mã | Nội dung thay đổi | Lý do | Người duyệt |
|---|---|---|---|---|
| 2026-12-02 | Init | Khởi tạo khung quy trình `WORKFLOW.md`, `AGENTS.md`, `docs/00-foundation/` và `orchestration/` | Thiết lập quy trình đa agent (Carbon – Neon – Hydrogen) | Đã duyệt |
| 2026-12-02 | 0B-Stack | Chốt stack: `frontend/` (React + Vite + TypeScript + Tailwind CSS) và `backend/` (Express + TypeScript + Prisma + PostgreSQL) | Người dùng chọn stack cho dự án `wedtruyen` | Đã duyệt |
| 2026-12-02 | G1-Reqs | Hoàn thành Grilling và chốt `docs/01-requirements.md` | Người dùng duyệt Cổng #1 | Đã duyệt |
| 2026-12-02 | G2-Specs | Hoàn thiện bộ tài liệu chi tiết `docs/02-usecases.md` → `docs/12-api-contract.md` và đồng bộ danh sách thư viện chuẩn trong `docs/00-foundation/` | Đặc tả đầy đủ Use Cases, User Stories, 26 Business Rules, Flows, ERD, State Machines, 20 Exceptions, 36 Test Cases, NFR & API Contract | Đã duyệt |
| 2026-12-02 | G3-Impl | Hoàn tất triển khai toàn bộ MVP (`T01`–`T08`), cập nhật `docs/00-foundation/reuse-catalog.md`, `63/63` tests pass, Carbon Security Audit `PASS` | Hoàn thành Giai đoạn 3, chờ nghiệm thu Giai đoạn 4 | Đã duyệt |
| 2026-12-02 | G3-T09 | Xử lý dứt điểm 3 mục `MEDIUM` (`M-01`, `M-02`, `M-03`) từ Carbon Audit (`T09A`, `T09B`), tổng `68/68` tests pass (`47` backend + `21` frontend) | Người dùng yêu cầu mở T09 xử lý 3 mục MEDIUM | Đã duyệt |
| 2026-12-02 | G4-Done | Thêm ô chọn chương nhanh trên thanh điều hướng khung đọc, thiết kế lại giao diện theo phong cách Webtoon Editorial (`design-taste-frontend`), kiểm thử thực tế với dữ liệu mẫu từ MangaDex API | Người dùng nghiệm thu & xác nhận hoàn tất Giai đoạn 4 | Đã duyệt (Hoàn tất MVP) |
