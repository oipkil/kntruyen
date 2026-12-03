# 14 — Delta V3: Báo lỗi chương, Thông báo chương mới, Đánh giá sao, Dashboard Admin & Phân trang chương

> Chỉ đặc tả phần mới/đổi so với `01..13`.
> Quyết định đã chốt với người dùng: (1) Chỉ `USER`/`ADMIN` đã đăng nhập mới được gửi báo lỗi chương; (2) Chỉ `USER`/`ADMIN` đã đăng nhập mới được chấm `1–5` sao (1 đánh giá/user/truyện, sửa được); (3) Chuông thông báo chương mới hoạt động cho cả Khách (`localStorage`) và User từ danh sách đang Theo dõi, kèm nút đánh dấu đã xem.

---

## 1. Use Cases (`UC-17` – `UC-21`)

- **`UC-17` — Báo lỗi chương (`USER`, `ADMIN`):**
  - Tại `ChapterReaderPage`, bấm nút **"Báo lỗi"** → mở `ReportChapterModal` chọn lý do (`BROKEN_IMAGE` Ảnh hỏng/không tải được, `WRONG_ORDER` Sai thứ tự ảnh, `MISSING_PAGES` Thiếu trang, `OTHER` Lỗi khác) + ghi chú tuỳ chọn (`<= 500` ký tự) → gửi `POST /api/chapters/:chapterId/reports`.
  - Khách chưa đăng nhập bấm nút sẽ được mời đăng nhập (`/login?redirect=...`).
  - Admin xem danh sách báo lỗi tại `/admin/reports`, lọc theo trạng thái (`PENDING` / `RESOLVED` / `DISMISSED`), bấm chuyển trạng thái `Đã xử lý` hoặc `Bỏ qua`, hoặc nhảy thẳng tới trang quản lý chương bị lỗi.
- **`UC-18` — Thông báo chương mới cho truyện đang theo dõi (Guest, `USER`, `ADMIN`):**
  - Biểu tượng **Chuông** trên `Header` hiển thị badge tổng số truyện đang theo dõi có `hasNewChapter === true` và `lastChapterAt > notificationsSeenAt` (lưu `wedtruyen_notif_seen_at` ở `localStorage` cho Guest, và đồng bộ `users.notifications_seen_at` qua `POST /api/notifications/seen` cho User).
  - Bấm Chuông mở danh sách rút gọn các truyện có chương mới (kèm tên chương mới nhất, bấm vào nhảy thẳng tới trang truyện/chương) và nút **"Đánh dấu đã xem tất cả"**.
- **`UC-19` — Đánh giá sao truyện (Guest xem, `USER`/`ADMIN` chấm sao):**
  - `StoryCard` và `StoryDetailPage` hiển thị điểm trung bình (`★ 4.8 (12)`) khi `ratingCount > 0`.
  - Tại `StoryDetailPage`, User đã đăng nhập bấm chọn `1–5` sao (`PUT /api/stories/:storyId/rating`) để chấm điểm hoặc cập nhật lại điểm của mình; backend tính lại `ratingAvg` và `ratingCount` trong transaction.
- **`UC-20` — Dashboard thống kê Admin (`ADMIN`):**
  - Mở `/admin` mặc định vào `/admin/dashboard`: hiển thị 4 thẻ KPI (Tổng truyện công khai/ẩn, Tổng chương, Tổng bình luận, Báo lỗi đang chờ `PENDING`), biểu đồ cột lượt xem `14 ngày` gần nhất từ `story_daily_views`, và bảng Top 5 truyện xem nhiều nhất.
- **`UC-21` — Phân trang & Tìm nhanh số chương ở Chi tiết truyện (Guest, `USER`, `ADMIN`):**
  - Tại `StoryDetailPage`, khi danh sách chương `> 30` chương: hiển thị ô **"Tìm số chương..."** (lọc tức thì theo số hoặc tiêu đề chương) và thanh phân trang `30` chương/trang (`Trang trước` / `Trang sau` / số trang).

---

## 2. Business Rules (`BR-033` – `BR-038`)

- **`BR-033` (Báo lỗi chương & Rate-limit):** Chỉ user đã đăng nhập (`USER` hoặc `ADMIN`) mới được gửi báo lỗi. Mỗi `userId` chỉ được gửi tối đa `1` báo lỗi mỗi `60 giây` (`429 REPORT_RATE_LIMITED`). Lý do thuộc enum `ReportReason`; ghi chú tối đa `500` ký tự sau `trim()`.
- **`BR-034` (Xử lý báo lỗi của Admin):** Mặc định khi tạo có `status = 'PENDING'`. Chỉ `ADMIN` mới được xem danh sách và đổi trạng thái sang `RESOLVED` hoặc `DISMISSED`.
- **`BR-035` (Đánh giá sao truyện):** Chỉ `USER`/`ADMIN` đã đăng nhập mới được chấm điểm; `score` là số nguyên từ `1` đến `5`. Mỗi cặp `(userId, storyId)` có tối đa `1` bản ghi `StoryRating` (upsert). Chỉ chấm được truyện công khai (`status != HIDDEN`). Trong cùng `prisma.$transaction`, tính lại `ratingAvg` (làm tròn 2 chữ số thập phân) và `ratingCount` lưu vào bảng `stories`.
- **`BR-036` (Mốc "Đã xem thông báo"):** Khi người dùng bấm **"Đánh dấu đã xem tất cả"**, hệ thống ghi `seenAt = now()` (`localStorage` key `wedtruyen_notif_seen_at` cho Guest; gọi `POST /api/notifications/seen` lưu vào `users.notifications_seen_at` cho User). Badge chuông chỉ đếm các truyện đang theo dõi có `hasNewChapter === true` VÀ (`seenAt == null` hoặc `story.lastChapterAt > seenAt`).
- **`BR-037` (Dashboard Admin):** Toàn bộ số liệu tổng hợp (`totalStories`, `totalChapters`, `totalComments`, `pendingReports`, `totalViews`, `dailyViews` 14 ngày gần nhất tính theo UTC+7) chỉ phục vụ cho `role === 'ADMIN'` qua `GET /api/admin/dashboard`.
- **`BR-038` (Phân trang chương phía Client):** Trang `StoryDetailPage` chia `30` chương mỗi trang (`CHAPTERS_PER_PAGE = 30`). Khi người dùng gõ vào ô tìm nhanh số chương, danh sách lọc theo chuỗi khớp `chapterNumber` hoặc `title` và reset về trang `1`.

---

## 3. ERD bổ sung (`backend/prisma/schema.prisma`)

- **Enum mới:**
  - `ReportReason`: `'BROKEN_IMAGE' | 'WRONG_ORDER' | 'MISSING_PAGES' | 'OTHER'`
  - `ReportStatus`: `'PENDING' | 'RESOLVED' | 'DISMISSED'`
- **Cột thêm vào bảng cũ:**
  - `stories`: `rating_avg FLOAT DEFAULT 0`, `rating_count INT DEFAULT 0`
  - `users`: `notifications_seen_at TIMESTAMPTZ NULL`
- **Bảng mới:**
  - `chapter_reports`: `id` UUID PK, `chapter_id` FK `chapters(id) ON DELETE CASCADE`, `user_id` FK `users(id) ON DELETE CASCADE`, `reason` `ReportReason`, `description` VARCHAR(500) NULL, `status` `ReportStatus` DEFAULT `'PENDING'`, `created_at`, `updated_at`. Index: `(status, created_at DESC)`, `(user_id, created_at DESC)`.
  - `story_ratings`: `id` UUID PK, `story_id` FK `stories(id) ON DELETE CASCADE`, `user_id` FK `users(id) ON DELETE CASCADE`, `score` INT (`1..5`), `created_at`, `updated_at`. Unique: `(user_id, story_id)`. Index: `(story_id)`.

---

## 4. API Contract bổ sung

1. **`POST /api/chapters/:chapterId/reports`** *(Bearer JWT)*
   - Body: `{ reason: ReportReason, description?: string }`
   - Response `201`: `{ data: ChapterReportDto }`
   - Errors: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 CHAPTER_NOT_FOUND`, `429 REPORT_RATE_LIMITED`
2. **`GET /api/stories/:storyId/rating`** *(optionalAuth)*
   - Response `200`: `{ data: { ratingAvg: number, ratingCount: number, userScore: number | null } }`
3. **`PUT /api/stories/:storyId/rating`** *(Bearer JWT)*
   - Body: `{ score: number }` (`1..5`)
   - Response `200`: `{ data: { ratingAvg: number, ratingCount: number, userScore: number } }`
   - Errors: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 STORY_NOT_FOUND`
4. **`POST /api/notifications/seen`** *(Bearer JWT)*
   - Response `200`: `{ data: { seenAt: string } }`
   - *(Bổ sung vào `GET /api/auth/me` & `AuthUserDto`: `notificationsSeenAt?: string | null`)*
5. **`GET /api/admin/dashboard`** *(Admin JWT)*
   - Response `200`: `{ data: AdminDashboardDto }` gồm `{ counts: { stories, chapters, comments, pendingReports, totalViews }, dailyViews: Array<{ day: string, views: number }>, topStories: StorySummaryDto[] }`
6. **`GET /api/admin/reports`** *(Admin JWT)*
   - Query: `status?: ReportStatus`, `page?`, `limit?` → `200 { data: AdminChapterReportDto[], meta }`
7. **`PATCH /api/admin/reports/:id`** *(Admin JWT)*
   - Body: `{ status: 'PENDING' | 'RESOLVED' | 'DISMISSED' }` → `200 { data: AdminChapterReportDto }`
8. **Mở rộng DTO có sẵn:** `StorySummaryDto` và `StoryDetailDto` thêm `ratingAvg: number`, `ratingCount: number`.

---

## 5. Exceptions & Test Cases (`EX-025`–`EX-028`, `TC-045`–`TC-052`)

- **`EX-025`:** Guest gọi `POST /api/chapters/:id/reports` hoặc `PUT /api/stories/:id/rating` → `401 UNAUTHORIZED`.
- **`EX-026`:** Gửi 2 báo lỗi liên tiếp trong `< 60 giây` cùng 1 user → `429 REPORT_RATE_LIMITED`.
- **`EX-027`:** Điểm rating ngoài `1..5` (vd `0`, `6`, `3.5`) hoặc `reason` lạ → `400 VALIDATION_ERROR`.
- **`EX-028`:** Chấm sao hoặc báo lỗi cho truyện `HIDDEN` / chương nháp → `404`.

- **`TC-045`:** (`UC-17`, `BR-033`, `EX-025`, `EX-026`) User gửi báo lỗi chương thành công `201`; gửi lần 2 sau `10s` bị chặn `429`; Guest bị chặn `401`.
- **`TC-046`:** (`UC-17`, `BR-034`) Admin lọc `PENDING`, đổi trạng thái báo lỗi sang `RESOLVED`; User thường gọi `/api/admin/reports` bị chặn `403`.
- **`TC-047`:** (`UC-19`, `BR-035`, `EX-027`) User A chấm 5 sao, User B chấm 3 sao → `ratingAvg = 4`, `ratingCount = 2`; User A đổi thành 4 sao → `ratingAvg = 3.5`, `ratingCount = 2` (không tăng count); score `6` bị `400`.
- **`TC-048`:** (`UC-20`, `BR-037`) Admin gọi `GET /api/admin/dashboard` nhận đủ KPI counts, mảng `14` ngày gần nhất và Top 5 truyện; User thường bị `403`.
- **`TC-049`:** (`UC-18`, `BR-036`) `NotificationBell` hiện badge số truyện có chương mới, bấm "Đánh dấu đã xem tất cả" làm badge về 0 và lưu `wedtruyen_notif_seen_at` / gọi `POST /api/notifications/seen`.
- **`TC-050`:** (`UC-19`) `StarRating` hiển thị điểm trung bình & cho phép user đăng nhập chấm sao ngay trên `StoryDetailPage`.
- **`TC-051`:** (`UC-17`) `ReportChapterModal` trên `ChapterReaderPage` gửi báo lỗi đúng payload và hiện thông báo thành công.
- **`TC-052`:** (`UC-21`, `BR-038`) `StoryDetailPage` với `65` chương tự chia `3` trang (`30 + 30 + 5`), gõ tìm số chương lọc tức thì và reset về trang 1.
