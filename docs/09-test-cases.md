# 09 — Test Cases (Kịch bản kiểm thử & Ma trận truy vết)

> Yêu cầu Cổng duyệt #2: **Mỗi Use Case (`UC-01`..`UC-12`) và mỗi Business Rule (`BR-001`..`BR-026`) đều có ít nhất 1 Test Case kiểm chứng.**

---

## 1. Danh sách Kịch bản Kiểm thử

### Nhóm A — Trang chủ, Tìm kiếm & Chi tiết truyện (`TC-001` – `TC-007`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-001` | Happy | Guest chưa đăng nhập gọi `GET /api/stories` và `GET /api/config/public` nhận `200 OK`; Trang chủ có lịch sử đọc trong `localStorage` hiển thị kệ *"Đọc tiếp"*, không có lịch sử thì ẩn kệ *"Đọc tiếp"*. | `UC-01`, `BR-004`, `BR-015` |
| `TC-002` | Security / Visibility | Tạo 3 truyện (`ONGOING`, `COMPLETED`, `HIDDEN`) và 2 chương (`isPublished=true`, `isPublished=false`): API công khai chỉ trả về 2 truyện công khai và 1 chương đã xuất bản; truyện `HIDDEN` trả `404`. | `UC-01`, `UC-03`, `BR-006`, `EX-003` |
| `TC-003` | Happy (Unaccent) | Có truyện *"Độc Bộ Tiêu Dao"* (tác giả *"Mặc Hương"*): tìm `q="doc bo"` hoặc `q="mac huong"` trả đúng truyện đó; slug sinh ra không dấu duy nhất (`doc-bo-tieu-dao`, trùng tên thì sinh `doc-bo-tieu-dao-2`). | `UC-02`, `BR-005` |
| `TC-004` | Happy | Lọc truyện kết hợp `genre`, `status=COMPLETED` và sắp xếp theo `sort=latest` (dựa trên `lastChapterAt DESC`) hoặc `sort=views` (`totalViews DESC`) trả đúng thứ tự. | `UC-02`, `BR-007` |
| `TC-005` | Negative | Truyền `limit=999` hoặc `page=-1` vào `GET /api/stories` nhận `400 VALIDATION_ERROR`. | `UC-02`, `EX-002` |
| `TC-006` | Happy | Trang Chi tiết truyện đánh dấu làm mờ các chương có mặt trong `readChapterIds` và hiển thị nút *"Đọc tiếp Chương X"* khớp `lastChapterNumber`. | `UC-03`, `BR-015` |
| `TC-007` | Negative | Mở `/stories/khong-ton-tai` hoặc chương chưa xuất bản hiển thị trạng thái `404` thân thiện. | `UC-03`, `UC-04`, `EX-003` |

### Nhóm B — Khung đọc Webtoon, Lượt xem & Preload (`TC-008` – `TC-011`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-008` | Happy (Zero-CLS) | Render `ChapterReaderPage` với danh sách trang có `width=800, height=3200`: khung đọc có `max-w-[800px]` căn giữa, các thẻ `<img>` xếp sát không khe hở và có sẵn `width`, `height` / `aspect-ratio: 800 / 3200`; 3 ảnh đầu `loading="eager"`, ảnh sau `loading="lazy"`. | `UC-04`, `BR-013` |
| `TC-009` | Concurrency / Dedup | Cùng 1 IP/User gọi `GET /api/stories/:slug/chapters/1` liên tiếp 5 lần trong vòng 1 phút: `chapter.viewCount` và `story.totalViews` chỉ tăng đúng `+1` (không tăng thêm 4 lần F5). Gọi với `?preload=1` không tăng `viewCount`. | `UC-04`, `BR-008`, `BR-014` |
| `TC-010` | Happy | Khi tiến độ cuộn chương đạt `>= 70%` và có `nextChapterNumber`, client kích hoạt đúng 1 lần tải metadata chương kế và preload tối đa `3` ảnh đầu chương kế. | `UC-04`, `BR-014` |
| `TC-011` | Exception | Giả lập sự kiện `error` trên 1 thẻ `<img>` trong chương: hiển thị nút *"Tải lại ảnh"* cho đúng trang đó, các trang khác vẫn hiển thị bình thường. | `UC-04`, `EX-004` |

### Nhóm C — Lịch sử đọc, Tài khoản & Hợp nhất đa thiết bị (`TC-012` – `TC-018`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-012` | Happy / Boundary | Cuộn đọc lưu tiến độ sau debounce `2000ms`; khi lưu vượt quá `100` bộ truyện trong `localStorage`, hệ thống giữ đúng `100` bộ có `updatedAt` mới nhất và xoá bộ thứ `101` cũ nhất. | `UC-05`, `BR-015`, `BR-016`, `EX-005` |
| `TC-013` | Happy | Mở lại chương trùng `lastChapterId` với `pageIndex = 5`: khung đọc tự gọi `scrollIntoView` / cuộn tới đúng phần tử trang ảnh chỉ số `5`. | `UC-05`, `BR-017` |
| `TC-014` | Resilience | Khi user đã đăng nhập nhưng `PUT /api/history/:storyId` gặp lỗi mạng, tiến độ mới vẫn được giữ trong `localStorage` để đồng bộ sau. | `UC-05`, `EX-005` |
| `TC-015` | Happy | Đăng ký với `email="  Reader@Test.COM "` và mật khẩu `123456` (không truyền `displayName`): tạo user `role=USER`, `email="reader@test.com"`, `displayName="reader"`, mật khẩu được băm `bcrypt` (không lưu plain text), trả JWT hạn `7d`. | `UC-06`, `BR-001`, `BR-002` |
| `TC-016` | Negative / Security | Đăng ký trùng email trả `409 EMAIL_ALREADY_EXISTS`; đăng nhập sai mật khẩu trả `401 INVALID_CREDENTIALS`; mật khẩu `< 6` ký tự trả `400`; spam đăng nhập vượt ngưỡng trả `429`. | `UC-06`, `BR-001`, `EX-006`, `EX-007`, `EX-008`, `EX-009` |
| `TC-017` | Happy (Sync Merge) | `POST /api/history/sync`: Truyện A trên local mới hơn DB (`Ch.10` vs `Ch.8`) → kết quả lấy `Ch.10` của local và `readChapterIds` là hợp của `[1..8] ∪ [9,10]`; Truyện B trên DB mới hơn local → giữ tiến độ DB + hợp `readChapterIds`. | `UC-06`, `BR-018` |
| `TC-018` | Edge Case | `POST /api/history/sync` gửi kèm 1 `storyId` không còn tồn tại trong DB: không báo lỗi 500, tự bỏ qua mục mồ côi và đồng bộ thành công các truyện hợp lệ còn lại. | `UC-06`, `BR-018`, `EX-020` |

### Nhóm D — Bình luận dưới chương (`TC-019` – `TC-022`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-019` | Happy & Security | User đăng nhập gửi bình luận `"Hay quá <script>alert(1)</script>"`: lưu thành công `201`, hiển thị đầu danh sách dưới dạng text thuần (không thực thi `<script>`). Guest chưa đăng nhập vẫn gọi `GET` xem được danh sách bình luận nhưng gọi `POST` bị chặn `401`. | `UC-07`, `BR-004`, `BR-019`, `EX-009`, `EX-012` |
| `TC-020` | Boundary | Bình luận toàn khoảng trắng `"   "` hoặc dài `501` ký tự bị từ chối `400 VALIDATION_ERROR`; đúng `500` ký tự được chấp nhận. | `UC-07`, `BR-019`, `EX-012` |
| `TC-021` | Rate Limit | Cùng 1 user gửi 2 bình luận cách nhau `3 giây` (`< 15s`): bình luận thứ 2 bị chặn `429 COMMENT_RATE_LIMITED`. | `UC-07`, `BR-020`, `EX-010` |
| `TC-022` | RBAC | User A tạo bình luận: User B gọi `DELETE` nhận `403 FORBIDDEN`; chính User A hoặc tài khoản `ADMIN` gọi `DELETE` nhận `200 OK` và bình luận biến mất. | `UC-07`, `BR-021`, `EX-011` |

### Nhóm E — Doanh thu (VietQR, Quảng cáo Cooldown, Banner) & Theme (`TC-023` – `TC-027`, `TC-036`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-023` | Happy | Mở `DonateModal` với `bankId="MB"`, `accountNo="0123456789"`, chọn mức `20.000đ` và lời nhắn `"Ủng hộ truyện!"`: sinh đúng URL `img.vietqr.io/image/MB-0123456789-compact2.png` có `amount=20000` và `addInfo=Ung%20ho%20truyen`; chọn *"Tuỳ tâm"* (`0đ`) thì URL không có tham số `amount`. | `UC-08`, `BR-022` |
| `TC-024` | Resilience | Khi `vietqrEnabled=false` nút Donate ẩn; khi ảnh QR báo lỗi tải (`onError`), Modal vẫn hiển thị STK và nút Copy hoạt động bình thường. | `UC-08`, `BR-022`, `EX-013` |
| `TC-025` | Happy (Cooldown) | Cấu hình `sponsorEnabled=true`, `sponsorUrls=['https://a.example', 'https://b.example']`, `cooldownMinutes=30`: click *"Chương tiếp"* lần 1 gọi `window.open('https://a.example', ...)` và chuyển chương; click lần 2 sau 5 phút **không** gọi `window.open`; tiến đồng hồ thêm 31 phút rồi click lần 3 gọi `window.open('https://b.example', ...)`. Bấm *"Chương trước"* không bao giờ mở quảng cáo. | `UC-09`, `BR-023`, `BR-024` |
| `TC-026` | Resilience | Giả lập `window.open` trả `null` hoặc ném lỗi (bị trình duyệt chặn popup): thao tác chuyển sang chương tiếp theo vẫn hoàn tất bình thường. | `UC-09`, `BR-024`, `EX-014` |
| `TC-027` | Happy | Banner có `isActive=true, position='CHAPTER_END'` hiển thị đúng thứ tự `sortOrder` với thuộc tính `width/height` giữ khung; banner `isActive=false` không xuất hiện ở API công khai. | `UC-09`, `BR-025` |
| `TC-036` | Happy (Theme) | Mặc định không có `localStorage`, khi `matchMedia('(prefers-color-scheme: dark)')` trả `true` thì `<html>` tự mang class `dark`; khi bấm chuyển sang `light` thì xoá class `dark` và lưu `wedtruyen_theme='light'`. | `UC-01`, `UC-04`, `BR-026` |

### Nhóm F — Quản trị `/admin` & Xử lý ảnh `sharp` (`TC-028` – `TC-035`)

| Mã | Loại | Mô tả kịch bản & Kỳ vọng | Truy vết |
|---|---|---|---|
| `TC-028` | RBAC | Guest (không token) và tài khoản `role=USER` gọi bất kỳ API `/api/admin/*` nào đều bị chặn lần lượt bằng `401` và `403`. Seed tạo đúng tài khoản `ADMIN` truy cập được `/api/admin/*`. | `UC-10`, `UC-11`, `UC-12`, `BR-002`, `BR-003`, `EX-009`, `EX-011` |
| `TC-029` | Happy & Conflict | Admin tạo Thể loại và Truyện thành công, cập nhật `searchText` khi đổi tên truyện; tạo Thể loại trùng tên nhận `409 DUPLICATE_RESOURCE`. | `UC-10`, `BR-005`, `EX-015` |
| `TC-030` | Cleanup | Admin xóa Truyện hoặc Chương có ảnh upload cục bộ: bản ghi DB bị xóa cascade và file `.webp` tương ứng trong `backend/uploads/` cũng được dọn sạch. | `UC-10`, `UC-11`, `BR-009` |
| `TC-031` | Natural Sort | Admin upload 3 file tên `10.png`, `2.png`, `1.png`: hệ thống sắp xếp mặc định đúng thứ tự `1.png` (trang 1) → `2.png` (trang 2) → `10.png` (trang 3). | `UC-11`, `BR-010` |
| `TC-032` | Happy (WebP Slice) | Admin upload 1 ảnh hợp lệ kích thước `1200x9000px`: backend thu phóng chiều rộng về `1000px` (chiều cao tương ứng `7500px`), tự động cắt dọc thành 2 lát `.webp` (`1000x4000` và `1000x3500`), lưu chính xác `width`, `height` của cả 2 trang vào DB và cập nhật `story.lastChapterAt` khi xuất bản. | `UC-11`, `BR-007`, `BR-009`, `BR-011` |
| `TC-033` | Happy (External URL) & Guard | Admin tạo chương nháp (`isPublished=false`), thử bật xuất bản khi chưa có trang ảnh bị chặn `400 EMPTY_CHAPTER_PUBLISH`; sau khi dán danh sách URL ảnh ngoài hợp lệ (`https://...`) thì xuất bản thành công (`width=null, height=null, isLocalUpload=false`). | `UC-11`, `BR-012`, `EX-015`, `EX-019` |
| `TC-034` | Security (Fake Image) | Admin upload file text giả mạo tên `hack.jpg` (nội dung `"not an image"`): `sharp` phát hiện không phải ảnh thật, trả `400 INVALID_IMAGE_FILE` và không để sót file rác trên ổ cứng. File vượt giới hạn dung lượng trả `413`. | `UC-11`, `BR-009`, `EX-016`, `EX-017` |
| `TC-035` | Happy & Validation | Admin cập nhật `SiteConfig` (VietQR + Sponsor `cooldownMinutes=45`) và upload Banner mới thành công; thử bật `sponsorEnabled=true` với `sponsorUrls=[]` hoặc `cooldownMinutes=0` bị chặn `400 VALIDATION_ERROR`. | `UC-12`, `BR-022`, `BR-023`, `BR-025`, `EX-018` |

---

## 2. Ma trận đối chiếu độ phủ (100% UC & BR)

- **Độ phủ Use Cases (`12/12`):**
  - `UC-01`: `TC-001`, `TC-002`, `TC-036` | `UC-02`: `TC-003`, `TC-004`, `TC-005` | `UC-03`: `TC-002`, `TC-006`, `TC-007` | `UC-04`: `TC-007`..`TC-011`, `TC-036` | `UC-05`: `TC-012`, `TC-013`, `TC-014` | `UC-06`: `TC-015`..`TC-018` | `UC-07`: `TC-019`..`TC-022` | `UC-08`: `TC-023`, `TC-024` | `UC-09`: `TC-025`, `TC-026`, `TC-027` | `UC-10`: `TC-028`, `TC-029`, `TC-030` | `UC-11`: `TC-028`, `TC-030`..`TC-034` | `UC-12`: `TC-028`, `TC-035`.
- **Độ phủ Business Rules (`26/26`):**
  - `BR-001`: `TC-015`, `TC-016` | `BR-002`: `TC-015`, `TC-028` | `BR-003`: `TC-028` | `BR-004`: `TC-001`, `TC-019` | `BR-005`: `TC-003`, `TC-029` | `BR-006`: `TC-002` | `BR-007`: `TC-004`, `TC-032` | `BR-008`: `TC-009` | `BR-009`: `TC-030`, `TC-032`, `TC-034` | `BR-010`: `TC-031` | `BR-011`: `TC-032` | `BR-012`: `TC-033` | `BR-013`: `TC-008` | `BR-014`: `TC-009`, `TC-010` | `BR-015`: `TC-001`, `TC-006`, `TC-012` | `BR-016`: `TC-012` | `BR-017`: `TC-013` | `BR-018`: `TC-017`, `TC-018` | `BR-019`: `TC-019`, `TC-020` | `BR-020`: `TC-021` | `BR-021`: `TC-022` | `BR-022`: `TC-023`, `TC-024`, `TC-035` | `BR-023`: `TC-025`, `TC-035` | `BR-024`: `TC-025`, `TC-026` | `BR-025`: `TC-027`, `TC-035` | `BR-026`: `TC-036`.
