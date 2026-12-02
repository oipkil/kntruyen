# Survey — Tính năng Theo dõi truyện (Bookmark / Tủ truyện) & Bảng xếp hạng

> Chế độ B (Brownfield). Nguồn: code hiện có + `reuse-catalog.md`.

## (a) Tái dùng nguyên trạng
- Bảng `users`, `stories`, `chapters`; middleware `requireAuth`/`optionalAuth`, `AppError`, `errorHandler`.
- Cơ chế đồng bộ khách → tài khoản của lịch sử đọc: `useReadingHistory` (localStorage `wedtruyen_guest_history`, tối đa 100 mục, `POST /api/history/sync`, hợp nhất theo `updatedAt`) — mẫu để nhân bản cho Bookmark.
- `StoryCard`, `PromoBannerSlot`, `apiClient`, `useAuth`, `Header`/`Layout`.
- Dedup lượt xem 10 phút (`viewDedupCache`, BR-008) trong `publicService.getChapter` — điểm móc để ghi lượt xem theo ngày.
- `listStories` (`sort=views`) làm cơ sở cho xếp hạng "toàn thời gian".

## (b) Mở rộng / sửa
- `publicService.getChapter`: khi tăng `viewCount`/`totalViews` trong `$transaction` thì upsert thêm bảng lượt xem theo ngày.
- `Header` (thêm link Tủ truyện, Xếp hạng), `StoryDetailPage` (nút Theo dõi), `HomePage` (khối Top 5), `App.tsx` (route mới), `backend/src/app.ts` (gắn router), `types/api.ts` ở cả hai phía.

## (c) Phải tạo mới (cần duyệt)
- Bảng `bookmarks` (user_id, story_id, created_at; UNIQUE(user_id, story_id)).
- Bảng `story_daily_views` (story_id, day, views; UNIQUE(story_id, day)).
- API: `/api/bookmarks` (GET, PUT/DELETE theo storyId, POST sync), `/api/ranking`.
- Frontend: `useBookmarks`, `BookmarkButton`, `LibraryPage`, `RankingPage`, `TopRankingSection`.
- Không thêm thư viện mới.

## (d) Xung đột / nợ kỹ thuật
- `viewDedupCache` nằm trong bộ nhớ tiến trình: khởi động lại hoặc chạy nhiều instance sẽ đếm lại (đã ghi nhận ở audit M-03, chấp nhận ở MVP).
- Ngày thống kê tính theo múi giờ `Asia/Ho_Chi_Minh` (UTC+7) để "hôm nay" khớp người dùng Việt.
- Lượt xem lịch sử trước khi nâng cấp không có dữ liệu theo ngày: xếp hạng ngày/tuần/tháng bắt đầu từ thời điểm triển khai.
