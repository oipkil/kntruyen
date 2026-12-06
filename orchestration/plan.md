# Orchestration Plan — WedTruyen MVP (Giai đoạn 3)

## Trạng thái tổng quan
- **Giai đoạn hiện tại:** Hoàn tất Giai đoạn 4 — Người dùng đã nghiệm thu và chấp nhận bản MVP (`2026-12-02`)
- **Điều phối viên:** Gemini 4 Neon (chỉ lập kế hoạch, giao task card, review diff, chạy kiểm chứng và chấm điểm — không tự code ứng dụng)
- **Cổng duyệt #2:** Đã duyệt (`2026-12-02`)

## Danh sách Task & Phụ thuộc

| ID | Tên task | Model giao | Wave | Phụ thuộc | Phạm vi được sửa | Trạng thái |
|---|---|---|---|---|---|---|
| **T01** | Backend Foundation: Prisma Schema, Seed, Types, Libs (`sharp` WebP/Slice, Unaccent), Middlewares & Unit Tests | `gemini-4-neon-medium` | 1 | Không | `backend/`, `orchestration/handoff/T01.md` | `DONE (97/100)` |
| **T02** | Frontend Foundation: Deps, Proxy, API Types/Client, Hooks (`useTheme`, `useAuth`, `useReadingHistory`, `useSponsorCooldown`), Layout & Unit Tests | `gemini-4-hydrogen-medium` | 1 | Không | `frontend/`, `orchestration/handoff/T02.md` | `DONE (96/100)` |
| **T03** | Backend Reader & Engagement APIs: Auth, Public Config/Stories/Chapter Reader (anti-F5), History Sync, Comments (15s limit) & Tests | `gemini-4-neon-medium` | 2 | T01 | `backend/`, `orchestration/handoff/T03.md` | `DONE (97/100)` |
| **T04** | Frontend Reader Experience: Home, Search, Story Detail, Webtoon Reader (Zero-CLS, Preload 70%, Auto-scroll), VietQR Modal, Sponsor Banner, Comments, Auth & Tests | `gemini-4-hydrogen-medium` | 2 | T02 | `frontend/`, `orchestration/handoff/T04.md` | `DONE (94/100)` |
| **T05** | Backend Admin APIs: Genres, Stories, Chapters, Multi-image WebP Upload/URLs/Reorder/Cleanup, Monetization Config, Banners, Comment Moderation & Tests | `gemini-4-neon-medium` | 3 | T03 | `backend/`, `orchestration/handoff/T05.md` | `DONE (98/100)` |
| **T06** | Frontend Admin CMS (`/admin`): Admin Guard/Layout, Genres, Stories, Chapters (Drag-drop Natural Sort & URL list), Monetization/VietQR/Banners, Comments Moderation & Tests | `gemini-4-hydrogen-medium` | 3 | T04 | `frontend/`, `orchestration/handoff/T06.md` | `DONE (95/100)` |
| **T07** | Full Verification: Lint, Typecheck, All Tests, Production Build (`backend/` + `frontend/`) & Cập nhật `reuse-catalog.md` | `gemini-4-hydrogen-medium` | 4 | T05, T06 | `docs/00-foundation/reuse-catalog.md`, `orchestration/handoff/T07.md` | `DONE (97/100)` |
| **T08** | Final Security & Architecture Audit (JWT, RBAC, `sharp`/Path Traversal, XSS, Zero-CLS, Cooldown, Transactions) | `gemini-4-carbon-high` | 4 | T07 | Chỉ đọc + `orchestration/handoff/T08.md` | `DONE (98/100 — PASS)` |
| **T09A** | Polish Frontend Admin (`[M-01]` clearable optional fields khi sửa truyện, `[M-02]` `&sortByName=false` khi upload hàng đợi) & Tests | `gemini-4-hydrogen-medium` | 5 | T08 | `frontend/`, `orchestration/handoff/T09A.md` | `DONE (98/100)` |
| **T09B** | Polish Backend Security (`[M-03]` `trust proxy` + `req.ip` chống spoof `X-Forwarded-For` + FIFO cap `50_000` cho `viewDedupCache`) & Tests | `gemini-4-neon-medium` | 5 | T08 | `backend/`, `orchestration/handoff/T09B.md` | `DONE (98/100)` |
| **T10** | V2 Backend: Bookmarks, `story_daily_views`, Ranking APIs (docs/13) | `gemini-4-neon-medium` | 6 | T09 | `backend/`, `orchestration/handoff/T10.md` | `DONE (98/100)` |
| **T11** | V2 Frontend: Tủ truyện, nút Theo dõi, Xếp hạng (docs/13) | `gemini-4-hydrogen-medium` | 6 | T09 | `frontend/`, `orchestration/handoff/T11.md` | `DONE (98/100)` |
| **T12** | V3 Backend: Chapter Reports, Story Ratings, Notifications Seen, Admin Dashboard (docs/14) | `gemini-4-neon-medium` | 7 | T10 | `backend/`, `orchestration/handoff/T12.md` | `DONE (98/100)` |
| **T13** | V3 Frontend: Report Modal, Notification Bell, Star Rating, Admin Dashboard/Reports, Chapter Pagination (docs/14) | `gemini-4-hydrogen-medium` | 7 | T11 | `frontend/`, `orchestration/handoff/T13.md` | `DONE (98/100)` |
| T14 | Backend V4A: Reply/Like comment, Related stories, Translator RBAC, SEO OG meta | `gemini-4-neon-medium` | Wave 8 | `DONE` |
| T15 | Frontend V4A: Reply/Like UI, Reader modes, Related stories, Admin Users & Translator UI | `gemini-4-hydrogen-medium` | Wave 8 | `DONE` |
| T16 | Backend V4B: Google OAuth, SMTP Reset Password, Cloudflare R2 fallback, Donate Webhook & Leaderboard | `gemini-4-neon-medium` | Wave 9 | `DONE` |
| T17 | Frontend V4B: Google Login, Forgot/Reset Password pages, Top Donate Leaderboard | `gemini-4-hydrogen-medium` | Wave 9 | `DONE` |
| T18 | Frontend Rebrand: Đổi tên hiển thị trên web từ `WedTruyen` sang `KNTruyen` | `gemini-4-hydrogen-medium` | Wave 10 | `DONE` |
| T19 | Backend Rebrand: Đổi tên thương hiệu SEO, Email & Donate mặc định sang `KNTruyen` | `gemini-4-neon-medium` | Wave 10 | `DONE` |
| T20 | Frontend UI: Áp dụng bố cục, tỷ lệ khoảng cách và bảng màu phong cách Netflix (tông xanh lá Emerald) cho KNTruyen | `gemini-4-hydrogen-medium` | Wave 11 | `DONE` |
| T21 | Frontend UI/UX Polish: Giảm rối mắt trên Card, tăng điểm nhấn Hero/Carousel Netflix và tối ưu chạm Mobile (`>= 44px` + Bottom Nav) | `gemini-4-hydrogen-medium` | Wave 12 | `DONE` |
| T22 | Frontend Hero Fix: Thu gọn Hero Billboard và hiển thị rõ ảnh bìa truyện trên cả Mobile lẫn Desktop | `gemini-4-hydrogen-medium` | Wave 13 | `DONE` |
| T23 | Frontend Layout: Học hỏi Asura Scans — Bố cục 2 cột (Main + Sticky Popular Sidebar), Latest Updates 2 chương mới & Quick Genres | `gemini-4-hydrogen-medium` | Wave 14 | `DONE` |
| T24 | Frontend Visual Upgrade: Học hỏi bảng màu & điểm nhấn Asura Scans (nền Obsidian-Violet, điểm nhấn Tím-Emerald, Section Title Bar, Editor's Pick nổi bật) | `gemini-4-hydrogen-medium` | Wave 15 | `DONE` |
| T25 | Frontend UI: Giới hạn Đọc tiếp 2 truyện, thêm nút xem tất cả lịch sử đọc (`/library?tab=history`) & thiết kế nút có khung kiểu Asura | `gemini-4-hydrogen-medium` | Wave 16 | `DONE` |
| T26 | Frontend Spotlight Carousel: Thay Hero 1 truyện bằng Coverflow Carousel nhiều truyện lướt qua lại kiểu Asura Scans | `gemini-4-hydrogen-medium` | Wave 17 | `DONE` |
| T27 | Frontend Spotlight Backdrop: Làm nền ảnh mờ của truyện đang chọn hiện rõ hơn giống lúc đầu | `gemini-4-hydrogen-medium` | Wave 18 | `DONE` |
| T28 | Frontend Spotlight Swipe: Bỏ 2 nút trái/phải, nâng cấp lướt cảm ứng & kéo mượt theo ngón tay/chuột trong `SpotlightCarousel` | `gemini-4-hydrogen-medium` | Wave 19 | `DONE` |
| T29 | Frontend Spotlight Transition: Chuyển cảnh Coverflow đồng nhất (giữ stable `key={story.id}` để slide + scale + crossfade mượt mà) | `gemini-4-hydrogen-medium` | Wave 20 | `DONE` |
| T30 | UI/UX Pro Max Polish: Áp dụng checklist của `ui-ux-pro-max-skill` (Skip-link, `prefers-reduced-motion`, `focus-visible` ring, contrast >= 4.5:1, `tabular-nums`, keyboard arrows cho Spotlight) | `gemini-4-hydrogen-medium` | Wave 21 | `DONE` |
| T31 | Laptop/Desktop UI/UX Redesign: Cân đối Spotlight 2 cột trên Laptop, chỉnh tỷ lệ Card Mới cập nhật (`h-32 w-24`) & bổ sung tab Ngày/Tuần/Tháng cho Popular Sidebar | `gemini-4-hydrogen-medium` | Wave 22 | `DONE` |
| T32 | Frontend Fix: Căn thẳng hàng tuyệt đối icon/số lượt xem và chữ `Đang ra` / `Hoàn thành` trong card Mới cập nhật | `gemini-4-hydrogen-medium` | Wave 23 | `DONE` |
| T33 | Frontend Fix: Bỏ khung đen thô ở góc dưới `StoryCard`, đặt lượt xem & sao đánh giá gọn lên nền gradient đáy ảnh | `gemini-4-hydrogen-medium` | Wave 24 | `DONE` |
| T34 | Frontend Fix: Thêm `overscroll-behavior-y: none` và màu nền đồng bộ trên `html, body` để không bị hở khoảng đen khi kéo lên hết cỡ | `gemini-4-hydrogen-medium` | Wave 25 | `DONE` |
| T35 | Frontend UI: Thiết kế thanh cuộn (scrollbar) mảnh, bo tròn và đồng bộ màu Light/Dark Obsidian-Violet | `gemini-4-hydrogen-medium` | Wave 26 | `DONE` |
| T36 | Frontend Fix: Bỏ `lg:sticky lg:top-20` trên `<aside>` cột phải `HomePage.tsx` để hết lỗi giật khi cuộn lên xuống | `gemini-4-hydrogen-medium` | Wave 27 | `DONE` |
| T37 | Frontend Polish: Đồng bộ nền Obsidian-Violet (`#181624`) cho toàn bộ trang phụ, `React.lazy` code-splitting cho `/admin/*`, và hiệu ứng chuyển tab mượt cho Popular Sidebar | `gemini-4-hydrogen-medium` | Wave 28 | `DONE` |
| T38 | Backend Multi-Genre Filter: Hỗ trợ lọc đa thể loại (AND logic `genre=slug1,slug2`) trong `GET /api/stories` | `gemini-4-neon-medium` | Wave 29 | `DONE` |
| T39 | Frontend Multi-Genre Filter: Cho phép chọn nhiều thể loại cùng lúc (chips toggle + đếm số lượng) trên `SearchPage.tsx` | `gemini-4-hydrogen-medium` | Wave 29 | `DONE` |
| T40 | Frontend Motion Polish: Tối ưu GPU compositing (`translate3d`, `transform-gpu`), giảm lag blur trên Spotlight, thêm page transition & easing đồng nhất `cubic-bezier(0.22, 1, 0.36, 1)` | `gemini-4-hydrogen-medium` | Wave 30 | `DONE` |
