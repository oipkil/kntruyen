# 15 — Delta V4A: Cộng đồng (Reply/Like), Chế độ đọc nâng cao, Gợi ý truyện, Nhóm dịch & SEO OG

> Chỉ đặc tả phần mới/đổi của Đợt V4A (không thêm thư viện ngoài).

---

## 1. Use Cases (`UC-22` – `UC-26`)

- **`UC-22` — Trả lời & Thích bình luận (`USER`, `ADMIN`, `TRANSLATOR`):**
  - User đã đăng nhập bấm **"Trả lời"** dưới một bình luận gốc để gửi bình luận con (lồng tối đa **1 cấp**); bấm **"Thích"** (`POST /api/comments/:commentId/like`) để bật/tắt thích và tăng/giảm `likeCount`.
- **`UC-23` — Tuỳ chỉnh Chế độ đọc: Ngang / Độ rộng / Auto-scroll (Guest, User):**
  - Trên `ChapterReaderPage`, người đọc chọn:
    - **Chế độ hiển thị:** `Cuộn dọc (Webtoon)` (mặc định) hoặc `Lật trang (Manga)` (hiển thị 1 trang vừa màn hình, nút/phím Trái-Phải lật từng trang, tới trang cuối chuyển sang chương kế).
    - **Độ rộng khung (khi cuộn dọc):** `600px` / `800px` (mặc định) / `1000px` / `100%` (lưu `wedtruyen_reader_prefs` vào `localStorage`).
    - **Tự động cuộn (Auto-scroll):** Bật/Tắt + chọn tốc độ (`Chậm`, `Vừa`, `Nhanh`) khi ở chế độ cuộn dọc.
- **`UC-24` — Gợi ý truyện tương tự (Guest, User):**
  - Cuối trang `StoryDetailPage`, hiển thị tối đa `5` truyện công khai khác có chung ít nhất `1` thể loại (ưu tiên trùng nhiều thể loại + lượt xem cao).
- **`UC-25` — Phân quyền Nhóm dịch (`TRANSLATOR`) & Quản lý Tài khoản (`ADMIN`):**
  - `ADMIN` vào `/admin/users` tìm user và nâng/hạ quyền `USER` ↔ `TRANSLATOR` (`PATCH /api/admin/users/:id/role`).
  - `TRANSLATOR` truy cập `/admin/stories` và `/admin/stories/:storyId/chapters`, tự tạo truyện (`ownerId = currentUser.sub`) và chỉ xem/sửa/xoá được truyện & chương của chính mình (`403 FORBIDDEN` nếu đụng truyện người khác); không truy cập được Dashboard tổng, Thể loại, Doanh thu/Banner, Báo lỗi tổng hay Tài khoản.
- **`UC-26` — SEO OpenGraph Meta Tags động cho trang truyện:**
  - Khi có `frontend/dist/index.html` (chạy production), nếu request tới `/stories/:slug` từ trình duyệt/crawler, Express đọc metadata truyện công khai và chèn động `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image` vào HTML trả về. Đồng thời cung cấp `GET /api/stories/:slug/meta` để kiểm chứng.

---

## 2. Business Rules (`BR-039` – `BR-044`)

- **`BR-039` (Bình luận Reply 1 cấp & Rate-limit):** Nếu truyền `parentId`, bình luận cha phải thuộc cùng `chapterId` và chính bình luận cha phải có `parentId === null` (nếu cố reply vào 1 reply con → `400 NESTED_REPLY_NOT_ALLOWED`). Vẫn áp dụng rate-limit `15 giây/lần` và text thuần `1..500` ký tự.
- **`BR-040` (Toggle Like bình luận):** Mỗi cặp `(userId, commentId)` tối đa 1 lượt thích. Bấm lần 1 tạo `CommentLike` + `likeCount += 1`; bấm lần 2 xoá `CommentLike` + `likeCount -= 1` (trong `prisma.$transaction`, không âm).
- **`BR-041` (Quyền Nhóm dịch `TRANSLATOR`):**
  - `requireStaff` cho phép `ADMIN` hoặc `TRANSLATOR`.
  - Mọi thao tác xem chi tiết/sửa/xoá truyện, upload bìa, tạo/sửa/xoá chương & trang ảnh: nếu `currentUser.role === 'TRANSLATOR'` mà `story.ownerId !== currentUser.sub` → trả `403 FORBIDDEN`.
  - Khi `GET /api/admin/stories`, nếu `role === 'TRANSLATOR'` chỉ trả các truyện có `ownerId === currentUser.sub`.
- **`BR-042` (Quản lý Role của Admin):** Chỉ `ADMIN` mới được gọi `/api/admin/users*`. Không cho phép hạ quyền của chính mình (`400 CANNOT_CHANGE_OWN_ROLE`) và chỉ cho phép chuyển giữa `USER` ↔ `TRANSLATOR` qua API này.
- **`BR-043` (Gợi ý truyện tương tự):** `GET /api/stories/:slug/related` trả tối đa `5` truyện `status != HIDDEN` khác truyện hiện tại có ít nhất 1 thể loại trùng khớp (nếu truyện hiện tại chưa gắn thể loại thì trả tối đa `5` truyện xem nhiều nhất khác truyện đó).
- **`BR-044` (Tuỳ chọn Reader phía Client):** Lưu `wedtruyen_reader_prefs` (`{ mode: 'vertical' | 'paged', width: '600' | '800' | '1000' | 'full', autoScrollSpeed: 'slow' | 'medium' | 'fast' }`) vào `localStorage` bọc `try/catch`.

---

## 3. API Contract bổ sung

1. **`POST /api/chapters/:chapterId/comments`:** Body mở rộng `{ content: string, parentId?: string }`. `GET /api/chapters/:chapterId/comments` trả các bình luận gốc (`parentId: null`) kèm `likeCount`, `isLiked`, và `replies: CommentDto[]` (sắp xếp `createdAt ASC`).
2. **`POST /api/comments/:commentId/like`** *(Bearer JWT)* → `200 { data: { liked: boolean, likeCount: number } }`.
3. **`GET /api/stories/:slug/related`** *(công khai)* → `200 { data: StorySummaryDto[] }`.
4. **`GET /api/stories/:slug/meta`** *(công khai)* → `200 { data: { title: string, description: string, image: string | null, url: string } }` (`404` nếu truyện ẩn/không tồn tại).
5. **`GET /api/admin/users`** *(Admin JWT)* — Query `q?, role?, page?, limit?` → `200 { data: Array<AuthUserDto & { createdAt: string }>, meta }`.
6. **`PATCH /api/admin/users/:id/role`** *(Admin JWT)* — Body `{ role: 'USER' | 'TRANSLATOR' }` → `200 { data: AuthUserDto }`.

---

## 4. Test Cases (`TC-053` – `TC-059`)

- **`TC-053`:** (`UC-22`, `BR-039`) User trả lời bình luận gốc thành công (`201`); cố trả lời lồng vào reply con bị chặn `400 NESTED_REPLY_NOT_ALLOWED`.
- **`TC-054`:** (`UC-22`, `BR-040`) User bấm Like bình luận lần 1 → `{ liked: true, likeCount: 1 }`; bấm lần 2 → `{ liked: false, likeCount: 0 }`; Guest bị `401`.
- **`TC-055`:** (`UC-24`, `BR-043`) `GET /api/stories/:slug/related` trả tối đa 5 truyện công khai cùng thể loại, không chứa chính nó và không chứa truyện `HIDDEN`.
- **`TC-056`:** (`UC-25`, `BR-041`, `BR-042`) Admin nâng User thành `TRANSLATOR`; `TRANSLATOR` tạo truyện thành công (`ownerId = userId`), sửa truyện của mình `200`, cố sửa truyện của Admin/nhóm khác bị `403 FORBIDDEN`, gọi `/api/admin/config` hoặc `/api/admin/users` bị `403`.
- **`TC-057`:** (`UC-26`) `GET /api/stories/:slug/meta` trả đúng `title`, `description`, `image` cho truyện công khai và `404` cho truyện `HIDDEN`.
- **`TC-058`:** (`UC-23`, `BR-044`) Frontend `ChapterReaderPage` chuyển giữa `Cuộn dọc` và `Lật trang (Manga)`, đổi độ rộng khung đọc (`600px` / `1000px` / `100%`) và lưu `wedtruyen_reader_prefs`.
- **`TC-059`:** (`UC-22`) Frontend `CommentSection` hiển thị replies con, nút Trả lời & nút Thích cập nhật số tim.
