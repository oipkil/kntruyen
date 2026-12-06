# Scoreboard — Bảng tổng hợp điểm

> Cập nhật sau mỗi lần chấm điểm (`orchestration/scores/Txx.md`). Ngưỡng đạt: `≥ 85/100`.

| Task | Model | Lần | Điểm | Quyết định | Ghi chú |
|---|---|---|---|---|---|
| T01 | Gemini 4 Neon | 1 | 97/100 | Đạt | Backend Foundation, Prisma 10 bảng, `sharp` WebP/slice, 22/22 tests pass |
| T02 | Gemini 4 Hydrogen | 1 | 96/100 | Đạt | Frontend Foundation, 4 hooks lõi, Layout, 7/7 tests pass |
| T03 | Gemini 4 Neon | 1 | 97/100 | Đạt | Backend Reader/Auth/History/Comments APIs, 36/36 tests pass |
| T04 | Gemini 4 Hydrogen | 1 | 94/100 | Đạt | Frontend Reader Experience (Home, Search, Reader Zero-CLS, VietQR, Comments), 15/15 tests pass |
| T05 | Gemini 4 Neon | 1 | 98/100 | Đạt | Backend Admin APIs (23 endpoints, WebP upload/slice/cleanup), 44/44 tests pass |
| T06 | Gemini 4 Hydrogen | 1 | 95/100 | Đạt | Frontend Admin CMS (`/admin/*`), 19/19 tests pass |
| T07 | Gemini 4 Hydrogen | 1 | 97/100 | Đạt | Full Verification (63/63 tests, lint, typecheck, build) & cập nhật `reuse-catalog.md` |
| T08 | Gemini 4 Carbon | 1 | 98/100 | Đạt (`PASS`) | Final Security & Architecture Audit (`0 CRITICAL`, `3 MEDIUM`, `5 LOW`, khớp 30/30 APIs) |
| T09A | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Xử lý `[M-01]` & `[M-02]` (Admin Stories clearable fields & Chapters `sortByName=false`), 21/21 frontend tests pass |
| T09B | Gemini 4 Neon | 1 | 98/100 | Đạt | Xử lý `[M-03]` (`trust proxy` + `req.ip` + FIFO cap `50_000` `viewDedupCache`), 47/47 backend tests pass |
| T10 | Gemini 4 Neon | 1 | 98/100 | Đạt | V2 Backend: Bookmarks, `story_daily_views`, Ranking APIs, 52/52 backend tests pass |
| T11 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | V2 Frontend: Tủ truyện `/library`, nút Theo dõi, Xếp hạng `/ranking` & Top 5, 29/29 frontend tests pass |
| T12 | Gemini 4 Neon | 1 | 98/100 | Đạt | V3 Backend: Reports, Ratings, Notifications Seen, Admin Dashboard, 56/56 backend tests pass |
| T13 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | V3 Frontend: ReportModal, NotificationBell, StarRating, AdminDashboard/Reports, Chapter Pagination, 34/34 frontend tests pass |
| T14 | Gemini 4 Neon | 1 | 98/100 | Đạt | V4A Backend: Reply/Like comment, Related stories, `TRANSLATOR` RBAC & Admin Users, SEO OG meta, 61/61 backend tests pass |
| T15 | Gemini 4 Hydrogen | 1 | 96/100 | Đạt | V4A Frontend: Reply/Like UI, Reader Vertical/Horizontal/Width/Auto-scroll, Related stories, Admin Users & Translator UI, 39/39 frontend tests pass |
| T16 | Gemini 4 Neon | 1 | 98/100 | Đạt | V4B Backend: Google OAuth, SMTP Reset Password, Cloudflare R2 fallback, Donate Webhook & Leaderboard, 69/69 backend tests pass |
| T17 | Gemini 4 Hydrogen | 1 | 97/100 | Đạt | V4B Frontend: Google Login, Forgot/Reset Password, Top Donate Leaderboard, 44/44 frontend tests pass |
| T18 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Frontend Rebrand: Đổi tên hiển thị sang `KNTruyen`, 44/44 frontend tests pass |
| T19 | Gemini 4 Neon | 1 | 98/100 | Đạt | Backend Rebrand: Đổi SEO/Email/VietQR sang `KNTruyen`, 69/69 backend tests pass |
| T20 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Netflix-inspired Emerald UI (`#141414`, Billboard Hero, Horizontal Carousel, `max-w-[1400px]`), 44/44 frontend tests pass |
| T21 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Senior UI/UX Polish: Tối giản badge StoryCard, floating carousel arrows, touch target >=44px & Mobile Bottom Nav, 44/44 tests pass |
| T22 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Hero Billboard Fix: Thu gọn chiều cao và hiển thị rõ ảnh bìa truyện trên cả Mobile & Desktop, 44/44 tests pass |
| T23 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Asura Scans Layout: 2 cột Main + Sticky Popular Sidebar, Latest Updates 2 chương mới, Editor's Pick & Quick Genres, 44/44 tests pass |
| T24 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Asura Visual Upgrade: Obsidian-Violet surfaces (`#0F0E17`), Dual Emerald+Purple accents, Section Title Bars, Editor's Pick, 44/44 tests pass |
| T25 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Đọc tiếp 2 truyện + tab Lịch sử đọc (`/library?tab=history`) + nút có khung kiểu Asura, 44/44 tests pass |
| T26 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Spotlight Coverflow Carousel: 3-card coverflow lướt qua lại kiểu Asura Scans, vuốt mobile + dots + auto-slide, 44/44 tests pass |
| T27 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Spotlight Backdrop: Làm rõ nền mờ `opacity-65 blur-[6px]` của truyện đang chọn, 44/44 tests pass |
| T28 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Spotlight Interactive Swipe: Bỏ 2 nút mũi tên, kéo/vuốt mượt theo ngón tay bằng Pointer Events, 44/44 tests pass |
| T29 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Spotlight Unified Transition: Stable `key={story.id}` Coverflow slide+scale + crossfade backdrop, 44/44 tests pass |
| T30 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | UI/UX Pro Max Polish: Skip-link, reduced-motion, focus-visible, contrast >=4.5:1, tabular-nums, keyboard carousel, 44/44 tests pass |
| T31 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Laptop/Desktop Redesign: Spotlight 2-column (info + Coverflow), Latest Updates `h-32 w-24`, Sidebar Popular tabs & limit 8, 44/44 tests pass |
| T32 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Alignment Fix: Căn thẳng hàng lượt xem & trạng thái `Đang ra` trong card Mới cập nhật, 44/44 tests pass |
| T33 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | StoryCard Clean Stats: Bỏ khung đen thô, đặt lượt xem/rating gọn trên gradient đáy ảnh, 44/44 tests pass |
| T34 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Overscroll Fix: `overscroll-behavior-y: none` & matched `html/body` background, 44/44 tests pass |
| T35 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Scrollbar Polish: Thanh cuộn 8px mảnh, bo tròn, đồng bộ Light/Dark Obsidian-Violet, 44/44 tests pass |
| T36 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Scroll Jitter Fix: Bỏ `sticky` trên `<aside>` cột phải `HomePage.tsx`, 44/44 tests pass |
| T37 | Gemini 4 Hydrogen | 1 | 99/100 | Đạt | Subpages Dark Sync + Admin `React.lazy` Code-Splitting (`529 kB -> 445.6 kB`) + Smooth Tab Fade, 44/44 tests pass |
| T38 | Gemini 4 Neon | 1 | 98/100 | Đạt | Multi-Genre Backend: AND filter (`where.AND`) cho `GET /api/stories?genre=a,b`, 70/70 backend tests pass |
| T39 | Gemini 4 Hydrogen | 1 | 98/100 | Đạt | Multi-Genre Frontend: Chips toggle chọn nhiều thể loại trên `SearchPage.tsx`, 45/45 frontend tests pass |
| T40 | Gemini 4 Hydrogen | 1 | 99/100 | Đạt | GPU Motion Polish: `translate3d`, page transitions, Spotlight blur optimization, unified `cubic-bezier` easing, 45/45 tests pass |
