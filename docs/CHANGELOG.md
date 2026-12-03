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
| 2026-12-02 | V2-Delta | Thêm `docs/13-delta-bookmark-ranking.md` + `00-foundation/survey-bookmark-ranking.md`: Theo dõi truyện (Tủ truyện) và Bảng xếp hạng ngày/tuần/tháng; thêm bảng `bookmarks`, `story_daily_views`, API `/api/bookmarks*`, `/api/ranking` (UC-13..16, BR-027..032, EX-021..024, TC-037..044) | Người dùng yêu cầu nâng cấp tính năng mới (brownfield) | Đã duyệt |
| 2026-12-02 | V2-Impl | Hoàn tất T10 (Backend `52/52` tests pass) & T11 (Frontend `29/29` tests pass), đẩy schema `bookmarks` & `story_daily_views` lên PostgreSQL | Triển khai tính năng Theo dõi truyện & Bảng xếp hạng | Đã duyệt |
| 2026-12-03 | V3-Delta | Thêm `docs/14-delta-v3-features.md` + `00-foundation/survey-v3-features.md`: Báo lỗi chương, Thông báo chương mới, Đánh giá sao, Dashboard Admin, Phân trang chương (`UC-17..21`, `BR-033..038`, `EX-025..028`, `TC-045..052`) | Người dùng yêu cầu nâng cấp V3 (brownfield) | Đã duyệt |
| 2026-12-03 | V3-Impl | Hoàn tất T12 (Backend `56/56` tests pass) & T13 (Frontend `34/34` tests pass), đẩy schema V3 lên PostgreSQL | Triển khai 5 tính năng V3, sẵn sàng nghiệm thu | Đã duyệt |
| 2026-12-03 | V4A-Delta | Thêm `docs/15-delta-v4a-features.md` + `00-foundation/survey-v4a-features.md`: Reply/Like bình luận, Chế độ đọc Ngang/Độ rộng/Auto-scroll, Gợi ý truyện tương tự, Nhóm dịch `TRANSLATOR`, SEO OG tags (`UC-22..26`, `BR-039..044`, `TC-053..059`) | Người dùng duyệt chia đợt 4A & 4B (brownfield) | Đã duyệt |
| 2026-12-03 | V4A-Impl | Hoàn tất T14 (Backend `61/61` tests pass) & T15 (Frontend `39/39` tests pass), đẩy schema V4A lên PostgreSQL | Triển khai 5 tính năng Đợt V4A, sẵn sàng nghiệm thu | Đã duyệt |
| 2026-12-03 | V4B-Delta | Thêm `docs/16-delta-v4b-features.md` + `00-foundation/survey-v4b-features.md`: Google OAuth, Quên mật khẩu SMTP, Cloudflare R2 (fallback local), Webhook Donate & Top Donate (`UC-27..30`, `BR-045..050`, `TC-060..066`) + đề xuất thêm `nodemailer`, `@aws-sdk/client-s3` | Người dùng duyệt triển khai Đợt V4B (brownfield) | Đã duyệt |
| 2026-12-03 | V4B-Impl | Hoàn tất T16 (Backend `69/69` tests pass) & T17 (Frontend `44/44` tests pass), đẩy schema V4B lên PostgreSQL | Triển khai 4 tính năng Đợt V4B, sẵn sàng nghiệm thu | Đã duyệt |
