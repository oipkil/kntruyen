# Survey — Nâng cấp V3 (Báo lỗi chương, Thông báo chương mới, Đánh giá sao, Dashboard Admin, Phân trang chương)

> Chế độ B (Brownfield). Nguồn: mã nguồn hiện có + `docs/00-foundation/reuse-catalog.md`.

## (a) Tái dùng nguyên trạng
- `users`, `stories`, `chapters`, `comments`, `bookmarks`, `story_daily_views`.
- Middlewares `requireAuth`, `requireAdmin`, `optionalAuth`, `AppError`, `errorHandler`.
- `useAuth`, `useBookmarks` (đã có sẵn `hasNewChapter` từ T10/T11), `useReadingHistory`, `apiClient`, `StoryCard`, `AdminLayout`, `Header`.
- Bảng `story_daily_views` (T10) tái dùng trực tiếp cho biểu đồ/bảng lượt xem theo ngày trên Dashboard Admin mà không cần thêm bảng thống kê mới.

## (b) Mở rộng / sửa
- `backend/prisma/schema.prisma`: thêm trường `ratingAvg` (`Float`, default `0`) và `ratingCount` (`Int`, default `0`) trên `Story` (giúp hiển thị sao trên `StoryCard` mà không cần `GROUP BY` nặng mỗi lần list); thêm `notificationsSeenAt` (`DateTime?`) trên `User`; thêm enum `ReportReason`, `ReportStatus` và 2 model `ChapterReport`, `StoryRating`.
- `backend/src/services/publicService.ts` & `bookmarkService.ts`: trả thêm `ratingAvg`, `ratingCount` trong `StorySummaryDto` / `StoryDetailDto`; tính `hasNewChapter` có xét thêm `notificationsSeenAt` của user (nếu có).
- `backend/src/routes/adminRoutes.ts` & `app.ts`: gắn route `/api/reports`, `/api/stories/:storyId/rating`, `/api/notifications/seen`, và thêm endpoints `/api/admin/dashboard`, `/api/admin/reports*`.
- `frontend/src/components/Header.tsx`: thêm biểu tượng Chuông thông báo chương mới (kèm badge số lượng & popover danh sách).
- `frontend/src/components/StoryCard.tsx` & `StoryDetailPage.tsx`: hiển thị điểm sao trung bình; thêm khối chấm `1–5` sao và phân trang/tìm nhanh chương (`30` chương/trang) ở `StoryDetailPage.tsx`.
- `frontend/src/pages/ChapterReaderPage.tsx`: thêm nút **"Báo lỗi chương"** (mở modal gọn ở thanh trên hoặc Trạm dừng cuối chương).
- `frontend/src/pages/admin/AdminLayout.tsx` & `App.tsx`: thêm tab **Tổng quan (`/admin/dashboard`)** làm trang mặc định của `/admin`, và tab **Báo lỗi (`/admin/reports`)**.

## (c) Phải tạo mới (cần duyệt)
- **Database:** Bảng `chapter_reports`, `story_ratings`, cột `stories.rating_avg`, `stories.rating_count`, `users.notifications_seen_at`.
- **Backend:** `reportService.ts`, `ratingService.ts`, `adminDashboardService.ts`, `reportRoutes.ts`, các endpoint rating/notifications, `tests/v3Features.test.ts`.
- **Frontend:** `NotificationBell.tsx`, `StarRating.tsx`, `ReportChapterModal.tsx`, `AdminDashboardPage.tsx`, `AdminReportsPage.tsx`, `tests/v3Features.test.tsx`.
- **Không thêm thư viện mới** (biểu đồ cột lượt xem trên Dashboard Admin dựng trực tiếp bằng Tailwind CSS flex bars gọn nhẹ).

## (d) Xung đột / Nợ kỹ thuật
- Các truyện đã tạo trước V3 có `ratingAvg = 0`, `ratingCount = 0` — hoàn toàn tương thích mặc định.
- Phân trang chương ở `StoryDetailPage` thực hiện ở phía client trên mảng `chapters` đã trả về từ `GET /api/stories/:slug` (đủ nhanh tới vài nghìn chương, không làm thay đổi API cũ).
