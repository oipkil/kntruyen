# 13 — Delta: Theo dõi truyện (Tủ truyện) & Bảng xếp hạng

> Chỉ phần mới/đổi. Tham chiếu: `01-requirements.md`, `04-business-rules.md` (BR-004, BR-008, BR-015..BR-018), `06-erd.md`, `12-api-contract.md`.
> Quyết định đã chốt với người dùng: (1) khách được theo dõi bằng localStorage và tự gộp khi đăng nhập; (2) lưu lượt xem theo ngày bằng bảng tổng hợp; (3) trang `/library`, `/ranking` + nút Theo dõi ở chi tiết truyện + Top 5 ở Trang chủ.

## 1. Use case
- **UC-13 Theo dõi / bỏ theo dõi truyện** (Guest, USER, ADMIN): bấm nút Theo dõi ở `/stories/:slug`; trạng thái đổi ngay (optimistic), khách ghi localStorage, người đăng nhập gọi API.
- **UC-14 Xem Tủ truyện** (Guest, USER, ADMIN): `/library` liệt kê truyện đang theo dõi, mới theo dõi trước, kèm chương mới nhất và dấu "Có chương mới" nếu truyện có chương xuất bản sau thời điểm đọc gần nhất (so `lastChapterAt` với `ReadingHistory.updatedAt`; chưa có lịch sử thì không hiện dấu).
- **UC-15 Hợp nhất Tủ truyện khi đăng nhập** (USER): sau đăng nhập/đăng ký, gửi danh sách local lên server.
- **UC-16 Xem Bảng xếp hạng** (mọi actor): `/ranking` có tab Ngày / Tuần / Tháng; Trang chủ có khối Top 5 (tab Tuần mặc định).

## 2. Business rules
- **BR-027** Mỗi cặp (user, truyện) có tối đa 1 bookmark; theo dõi lặp là idempotent (trả 200, không lỗi). Chỉ theo dõi được truyện công khai (`status IN ONGOING, COMPLETED`); truyện bị ẩn thì bookmark cũ không hiển thị ở API công khai nhưng không bị xoá.
- **BR-028** Localstorage key `wedtruyen_bookmarks` lưu mảng `{ storyId, story:{title,slug,coverUrl}, createdAt }`, tối đa 200 mục (vượt thì bỏ mục cũ nhất); mọi truy cập bọc `try/catch` như BR-016.
- **BR-029** Đồng bộ `POST /api/bookmarks/sync`: hợp (union) theo `storyId`, giữ `createdAt` sớm hơn, bỏ qua `storyId` không tồn tại (như EX-020), tối đa 200 mục/yêu cầu, chạy trong transaction; trả toàn bộ danh sách sau hợp nhất.
- **BR-030** Mỗi lần một lượt xem chương được tính (đã qua cửa sổ chống F5 BR-008, không phải `?preload=1`), hệ thống upsert `story_daily_views` (+1 cho ngày hiện tại theo giờ `Asia/Ho_Chi_Minh`) trong cùng `$transaction` với việc tăng `viewCount`/`totalViews`.
- **BR-031** Xếp hạng: `period=day` = hôm nay; `week` = 7 ngày gần nhất tính cả hôm nay; `month` = 30 ngày gần nhất. Điểm = tổng `views` trong khoảng. Sắp xếp giảm dần, hoà thì `totalViews` giảm dần rồi `title`. Chỉ truyện công khai, bỏ truyện có 0 lượt. `limit` mặc định 10, tối đa 50.
- **BR-032** Dữ liệu `story_daily_views` cũ hơn 90 ngày có thể bị xoá; API xếp hạng không phụ thuộc dữ liệu cũ hơn 30 ngày.

## 3. ERD (thêm)
- `bookmarks`: `id` UUID PK, `user_id` FK users ON DELETE CASCADE, `story_id` FK stories ON DELETE CASCADE, `created_at`; `UNIQUE(user_id, story_id)`; index `(user_id, created_at DESC)`.
- `story_daily_views`: `id` UUID PK, `story_id` FK stories ON DELETE CASCADE, `day` DATE, `views` INT default 0; `UNIQUE(story_id, day)`; index `(day, views DESC)`.

## 4. API contract (thêm; format response/lỗi theo `12-api-contract.md`)
- `GET /api/bookmarks` *(JWT)* → `{ data: BookmarkDto[] }` (createdAt giảm dần, tối đa 200).
- `PUT /api/bookmarks/:storyId` *(JWT)* → `200 { data: BookmarkDto }`; `404 STORY_NOT_FOUND` nếu truyện không tồn tại/ẩn.
- `DELETE /api/bookmarks/:storyId` *(JWT)* → `200 { data: { deleted: true } }` (idempotent: không có cũng 200).
- `POST /api/bookmarks/sync` *(JWT)* body `{ items: [{ storyId, createdAt }] }` (≤200) → `{ data: BookmarkDto[] }`.
- `GET /api/ranking?period=day|week|month&limit=10` *(công khai)* → `{ data: Array<StorySummaryDto & { rankViews: number }> }`; `400 VALIDATION_ERROR` nếu `period`/`limit` sai.
- `BookmarkDto = { storyId, createdAt, hasNewChapter: boolean, story: StorySummaryDto }`.

## 5. Exception
- **EX-021** Thao tác bookmark khi chưa đăng nhập → client dùng localStorage, không gọi API; nếu gọi API trực tiếp: `401 UNAUTHORIZED`.
- **EX-022** Sync chứa >200 mục hoặc `storyId` sai định dạng UUID: `400 VALIDATION_ERROR`.
- **EX-023** Ghi `story_daily_views` lỗi: toàn bộ transaction đếm lượt xem rollback như hiện tại, người đọc vẫn đọc được chương (lỗi đếm không chặn đọc: bắt lỗi, log, trả chương bình thường).
- **EX-024** Xếp hạng không có dữ liệu: trả mảng rỗng, UI hiện trạng thái rỗng thân thiện.

## 6. Test case
- **TC-037** (BR-027) PUT bookmark 2 lần → 1 bản ghi, cả hai 200; truyện HIDDEN → 404. 
- **TC-038** (BR-027, EX-021) GET/PUT/DELETE không token → 401; DELETE không tồn tại → 200.
- **TC-039** (BR-029, EX-022) sync gộp union + giữ `createdAt` sớm hơn, bỏ `storyId` mồ côi, 201 mục → 400.
- **TC-040** (BR-028) frontend: khách bấm Theo dõi → ghi `wedtruyen_bookmarks`; vượt 200 bỏ mục cũ nhất; localStorage lỗi không làm vỡ UI.
- **TC-041** (BR-030, EX-023) mở chương 5 lần liên tiếp trong 10 phút → `story_daily_views.views` tăng đúng +1; `?preload=1` không tăng; lỗi ghi ngày không chặn đọc chương.
- **TC-042** (BR-031) dữ liệu 3 truyện nhiều ngày → thứ tự đúng cho day/week/month, tie-break `totalViews`, truyện HIDDEN và truyện 0 lượt bị loại, `limit>50` → 400.
- **TC-043** (UC-14) `/library` hiện "Có chương mới" khi `lastChapterAt` > `updatedAt` lịch sử; trạng thái rỗng; khách xem được bằng localStorage.
- **TC-044** (UC-16) `/ranking` đổi tab gọi đúng `period`; Trang chủ hiện Top 5, ẩn khi rỗng.

## 7. Phạm vi file dự kiến
- Backend (Neon): `prisma/schema.prisma`, `src/services/bookmarkService.ts`, `rankingService.ts`, `routes/bookmarkRoutes.ts`, `rankingRoutes.ts`, sửa `publicService.ts`, `app.ts`, `types/api.ts`, tests.
- Frontend (Hydrogen): `types/api.ts`, `hooks/useBookmarks.tsx`, `components/BookmarkButton.tsx`, `pages/LibraryPage.tsx`, `RankingPage.tsx`, `components/TopRankingSection.tsx`, sửa `Header`, `StoryDetailPage`, `HomePage`, `App.tsx`, tests.
