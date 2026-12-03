# Survey — Đợt V4A (Reply/Like Bình luận, Chế độ đọc Ngang/Auto-scroll/Độ rộng, Gợi ý truyện, Nhóm dịch TRANSLATOR, SEO OG)

> Chế độ B (Brownfield). Nguồn: mã nguồn hiện có + `docs/00-foundation/reuse-catalog.md`.

## (a) Tái dùng nguyên trạng
- `CommentSection.tsx`, `commentService.ts`, `commentRoutes.ts` (rate-limit 15s, text thuần chống XSS).
- `ChapterReaderPage.tsx` (Zero-CLS, preload 70%, toolbar auto-hide).
- `StoryDetailPage.tsx`, `StoryCard.tsx`, `adminStoryService.ts`, `adminChapterService.ts`, `adminRoutes.ts`, `AdminLayout.tsx`.
- Hệ thống JWT (`authMiddleware`), `AppError`, `errorHandler`.

## (b) Mở rộng / sửa
- `backend/prisma/schema.prisma`:
  - Thêm `TRANSLATOR` vào `UserRole`.
  - `Story`: thêm `ownerId` (`String? @map("owner_id")`, FK `users(id) ON DELETE SET NULL`).
  - `Comment`: thêm `parentId` (`String? @map("parent_id")`, self-relation `ON DELETE CASCADE`) và `likeCount` (`Int @default(0)`).
  - Thêm model `CommentLike` (`comment_likes`: `commentId`, `userId`, PK/Unique `(commentId, userId)`).
- `backend/src/middlewares/auth.ts`: thêm `requireStaff` (cho phép `ADMIN` hoặc `TRANSLATOR`).
- `backend/src/routes/adminRoutes.ts` & `adminStoryService.ts` / `adminChapterService.ts`:
  - Các route `/api/admin/stories*` và `/api/admin/chapters*` dùng `requireStaff`, lọc/kiểm tra `story.ownerId === currentUser.sub` nếu `role === 'TRANSLATOR'`.
  - Thêm `/api/admin/users` (chỉ `ADMIN`) để liệt kê user & đổi `role` (`USER` ↔ `TRANSLATOR`).
- `backend/src/services/commentService.ts` & `commentRoutes.ts`: hỗ trợ `parentId` (lồng tối đa 1 cấp), trả kèm `replies[]`, `likeCount`, `isLiked`, thêm `POST /api/comments/:commentId/like` (toggle like).
- `backend/src/services/publicService.ts`: thêm `GET /api/stories/:slug/related` (tối đa 5 truyện công khai cùng thể loại).
- `backend/src/app.ts`: thêm SEO OpenGraph HTML injector cho `/stories/:slug` khi chạy production build (`frontend/dist/index.html`).
- `frontend/src/pages/ChapterReaderPage.tsx`: thêm thanh tuỳ chỉnh chế độ đọc (Cuộn dọc / Lật trang ngang, Độ rộng `600px | 800px | 1000px | 100%`, Auto-scroll Bật/Tắt + tốc độ).
- `frontend/src/components/CommentSection.tsx`: hỗ trợ nút **Thích** + **Trả lời** (lồng 1 cấp).
- `frontend/src/pages/StoryDetailPage.tsx`: thêm khối **"Có thể bạn sẽ thích"** (truyện tương tự).
- `frontend/src/pages/admin/AdminLayout.tsx` & `App.tsx`: cho phép `TRANSLATOR` vào `/admin/stories` và `/admin/stories/:storyId/chapters`; thêm `AdminUsersPage.tsx` (`/admin/users`) cho `ADMIN`.

## (c) Phải tạo mới (cần duyệt)
- **Database:** Enum `TRANSLATOR`, cột `stories.owner_id`, `comments.parent_id`, `comments.like_count`, bảng `comment_likes`.
- **Backend:** `seoMiddleware.ts` (hoặc helper inject OG tags), `adminUserService.ts`, endpoints `/api/comments/:commentId/like`, `/api/stories/:slug/related`, `/api/admin/users*`, `tests/v4aFeatures.test.ts`.
- **Frontend:** `AdminUsersPage.tsx`, cập nhật `ChapterReaderPage.tsx`, `CommentSection.tsx`, `StoryDetailPage.tsx`, `Header.tsx`, `tests/v4aFeatures.test.tsx`.
- **Không thêm thư viện mới** trong Đợt V4A.

## (d) Xung đột / Nợ kỹ thuật
- Các truyện đã tạo trước V4A có `ownerId = null`: chỉ `ADMIN` chỉnh sửa được, không thuộc nhóm dịch nào.
- Auto-scroll sử dụng `requestAnimationFrame` / `setInterval` mượt và tự tạm dừng khi người dùng chạm/cuộn tay hoặc mở modal.
