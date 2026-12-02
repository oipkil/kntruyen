# 04 — Business Rules (Quy tắc nghiệp vụ)

> Mọi quy tắc dưới đây là **bắt buộc**. Code của Backend (Neon) và Frontend (Hydrogen) phải khớp chính xác từng ngưỡng số học và điều kiện rẽ nhánh tại đây.

---

## 1. Tài khoản, Xác thực & Phân quyền (`BR-001` – `BR-004`)

- **`BR-001` (Chuẩn dữ liệu tài khoản):**
  - `email`: chuẩn định dạng email, tự động `trim()` và chuyển về chữ thường (`lowercase`) trước khi lưu/tra cứu, duy nhất trong toàn hệ thống.
  - `password`: độ dài từ `6` đến `72` ký tự; lưu trong DB dưới dạng chuỗi băm `bcryptjs` với `saltRounds = 10`.
  - `displayName`: độ dài từ `2` đến `50` ký tự sau khi `trim()`. Nếu khi đăng ký người dùng không truyền `displayName`, hệ thống tự lấy phần trước ký tự `@` của `email` (nếu ngắn hơn 2 ký tự thì đệm thành `"DocGia"`).
- **`BR-002` (Phiên JWT & Tài khoản Admin khởi tạo):**
  - Đăng nhập/Đăng ký thành công trả về JWT ký bằng `JWT_SECRET` có thời hạn `7 ngày` (`expiresIn: '7d'`), payload chứa `{ sub: userId, role, email }`.
  - Hệ thống chỉ có đúng 2 vai trò (`UserRole`): `USER` (mặc định cho mọi lượt đăng ký qua API) và `ADMIN`. Không có API công khai nào cho phép tự đăng ký làm `ADMIN`; tài khoản `ADMIN` được tạo/cập nhật qua script seed đọc từ biến môi trường `ADMIN_EMAIL` và `ADMIN_PASSWORD`.
- **`BR-003` (Bảo vệ phân hệ Quản trị):**
  - Mọi endpoint dưới `/api/admin/*` bắt buộc có JWT hợp lệ và `role === 'ADMIN'`.
- **`BR-004` (Quyền truy cập mở của Độc giả vãng lai):**
  - Khách chưa đăng nhập (`Guest`) được phép sử dụng toàn bộ API đọc công khai (trang chủ, tìm kiếm, chi tiết truyện, đọc chương, xem bình luận, lấy cấu hình VietQR/Banner/Sponsor) mà không bị chặn.

---

## 2. Truyện, Tìm kiếm không dấu & Bộ đếm lượt xem (`BR-005` – `BR-008`)

- **`BR-005` (Chuẩn hoá Slug & Tìm kiếm tiếng Việt không dấu):**
  - Hàm chuẩn hoá tiếng Việt chuyển chuỗi về `lowercase`, tách dấu Unicode (`NFD` + xoá `[\u0300-\u036f]`), đổi `đ/Đ → d`, gộp khoảng trắng thừa.
  - `slug` của Truyện và Thể loại được sinh từ tên đã bỏ dấu nối bằng dấu `-`; nếu trùng `slug` khi tạo truyện thì tự nối hậu tố số (`-2`, `-3`...) để đảm bảo duy nhất.
  - Mỗi Truyện lưu cột `searchText` = chuỗi chuẩn hoá không dấu của `"{title} {altTitle ?? ''} {author ?? ''}"`. Khi tìm kiếm với từ khoá `q`, backend chuẩn hoá `q` theo cùng hàm và lọc `searchText CONTAINS normalizedQ`.
- **`BR-006` (Quy tắc hiển thị công khai):**
  - Các API công khai dành cho độc giả **chỉ** trả về truyện có `status IN ('ONGOING', 'COMPLETED')` và chương có `isPublished = true`.
  - Truyện có `status = 'HIDDEN'` hoặc chương có `isPublished = false` chỉ xuất hiện trong API `/api/admin/*`.
- **`BR-007` (Cập nhật thời điểm ra chương mới):**
  - Mỗi khi Admin tạo mới một chương có `isPublished = true`, hoặc chuyển một chương từ `isPublished = false` sang `true`, trường `lastChapterAt` của truyện cha phải được cập nhật thành thời điểm hiện tại (`now()`) để phục vụ sắp xếp *"Mới cập nhật"*.
- **`BR-008` (Đếm lượt xem chống F5 liên tục):**
  - Khi gọi API đọc chi tiết chương công khai (`GET /api/stories/:slug/chapters/:chapterNumber`), hệ thống kiểm tra khoá chống lặp trong bộ nhớ (`{chapterId}:{userId || clientIp}`) với cửa sổ thời gian `10 phút`:
    - Nếu chưa tồn tại trong `10 phút` gần nhất: tăng `chapter.viewCount += 1` và `story.totalViews += 1`, sau đó ghi khoá vào bộ nhớ đệm.
    - Nếu đã tồn tại trong vòng `10 phút`: giữ nguyên số lượt xem.

---

## 3. Xử lý Ảnh Webtoon & Khung đọc (`BR-009` – `BR-014`)

- **`BR-009` (Kiểm định an toàn file ảnh upload):**
  - Chỉ chấp nhận file ảnh có định dạng thực tế (đọc qua `sharp(buffer).metadata()`) thuộc tập `['jpeg', 'png', 'webp', 'avif']`.
  - Giới hạn dung lượng tối đa `15MB / file`; số lượng tối đa `100 file / 1 request upload chương` (và `1 file` cho ảnh bìa hoặc banner).
  - Tên file lưu xuống `backend/uploads/{covers|chapters|banners}/` bắt buộc sinh mới bằng `crypto.randomUUID() + '.webp'`, tuyệt đối không dùng tên file gốc từ máy người dùng.
- **`BR-010` (Sắp xếp tự nhiên khi upload nhiều ảnh):**
  - Khi Admin kéo-thả nhiều file ảnh vào một chương, mặc định sắp xếp danh sách file theo `natural sort` không phân biệt hoa thường (`numeric: true`, ví dụ: `page_1.jpg`, `page_2.jpg`, `page_10.jpg`). Admin có thể kéo/đổi lại thứ tự trang trước hoặc sau khi lưu.
- **`BR-011` (Chuẩn hoá chiều rộng, Cắt lát ảnh dài & Nén `.webp`):**
  - Với mỗi file ảnh chương upload lên server:
    1. Nếu chiều rộng gốc `> 1000px`, thu phóng về chiều rộng `1000px` theo đúng tỷ lệ gốc (`withoutEnlargement: true`).
    2. Gọi chiều cao sau bước thu phóng là `H`. Nếu `H <= 4000px`: xuất thành 1 file `.webp` (`quality: 82`) và lưu `width`, `height` thật vào bản ghi `ChapterPage`.
    3. Nếu `H > 4000px` (dải ảnh Webtoon dài, hoặc ảnh vượt ngưỡng `16.383px` của chuẩn WebP — dùng `sharp(..., { limitInputPixels: false })` để đọc an toàn trong giới hạn `15MB`): tự động cắt dọc từ trên xuống thành các lát liên tiếp có chiều cao tối đa `4000px` (lát cuối có chiều cao bằng phần dư còn lại; nếu phần dư `< 100px` thì gộp luôn vào lát liền trước để tránh mẩu ảnh quá mỏng ≤ `4099px`), xuất từng lát ra `.webp` (`quality: 82`) và tạo các bản ghi `ChapterPage` liên tiếp theo đúng thứ tự từ trên xuống.
  - Với ảnh bìa truyện (`covers/`): thu phóng tối đa chiều rộng `600px`, nén `.webp` (`quality: 82`).
  - Với ảnh banner (`banners/`): thu phóng tối đa chiều rộng `1200px`, nén `.webp` (`quality: 85`), lưu `width` và `height`.
- **`BR-012` (Hỗ trợ trang ảnh từ URL ngoài):**
  - Admin có thể thêm trang chương bằng danh sách URL ngoài bắt đầu bằng `http://` hoặc `https://`. Các trang này lưu `isLocalUpload = false`, `width = null`, `height = null` (trừ khi truyền kèm kích thước).
- **`BR-013` (Quy tắc hiển thị Khung đọc Zero-CLS):**
  - Các ảnh của chương xếp dọc không khoảng cách (`gap: 0`, `margin: 0`, `display: block`, `width: 100%`).
  - Trên màn hình `< 800px`: khung ảnh rộng `100vw` tràn viền. Trên màn hình `>= 800px`: khung ảnh căn giữa với `max-width: 800px`.
  - Mọi `ChapterPage` có `width` và `height` khác `null` phải được gán thuộc tính `width`, `height` và `style={{ aspectRatio: `${width} / ${height}` }}` ngay từ lúc chưa tải ảnh để giữ chỗ chính xác (`CLS = 0`). `3` ảnh đầu tiên của chương dùng `loading="eager"`, các ảnh tiếp theo dùng `loading="lazy"` kèm `decoding="async"`.
- **`BR-014` (Preload ngầm đầu chương kế tiếp):**
  - Khi độc giả cuộn đạt `>= 70%` chiều cao chương hiện tại (hoặc đang xem trong nhóm `5` trang cuối cùng) và chương hiện tại có `nextChapterNumber != null`, client tự động gọi lấy dữ liệu chương kế tiếp (một lần duy nhất mỗi chương) và tạo đối tượng `new Image()` tải ngầm trước tối đa `3` trang ảnh đầu tiên của chương kế tiếp vào bộ nhớ đệm trình duyệt.

---

## 4. Lịch sử đọc & Đồng bộ đa thiết bị (`BR-015` – `BR-018`)

- **`BR-015` (Cấu trúc tiến độ đọc của một bộ truyện):**
  - Mỗi bản ghi lịch sử đọc gắn với 1 `storyId`, lưu:
    - `lastChapterId`, `lastChapterNumber`: chương vừa mở đọc gần nhất.
    - `pageIndex` (số nguyên `>= 0`): chỉ số khung tranh đang nằm tại mốc `1/3` phía trên màn hình nhìn thấy.
    - `scrollPercent` (số thực `0`–`100`): tỷ lệ phần trăm đã cuộn trong chương đó.
    - `readChapterIds`: tập hợp không trùng lặp các `chapterId` của truyện đó mà người dùng đã từng mở.
    - `updatedAt` (ISO timestamp): thời điểm cập nhật tiến độ gần nhất.
- **`BR-016` (Tần suất lưu & Giới hạn bộ nhớ Local):**
  - Khi mở chương mới: ghi nhận ngay lập tức `lastChapterId` và thêm `chapterId` vào `readChapterIds`.
  - Khi cuộn trong chương: cập nhật `pageIndex`, `scrollPercent`, `updatedAt` theo cơ chế debounce `2000ms` (và flush ngay khi chuyển chương hoặc sự kiện `pagehide`/`unmount`).
  - Trong `localStorage` (`wedtruyen_guest_history`), chỉ giữ tối đa `100` bộ truyện có `updatedAt` mới nhất; nếu vượt `100` thì loại bỏ bản ghi cũ nhất.
- **`BR-017` (Khôi phục vị trí đọc xuyên kích thước màn hình):**
  - Khi độc giả đi vào chương trùng với `lastChapterId` đang lưu (từ kệ *"Đọc tiếp"* hoặc nút *"Đọc tiếp Chương X"*): sau khi khung ảnh đã dựng sẵn tỷ lệ khung (`aspect-ratio`), trình duyệt cuộn thẳng tới phần tử ảnh có chỉ số `pageIndex` (nếu `pageIndex` vượt số trang thực tế thì cuộn theo `scrollPercent`). Nhờ định vị theo `pageIndex` thay vì số pixel cứng, vị trí khung tranh luôn khớp khi đổi từ điện thoại sang laptop.
- **`BR-018` (Quy tắc hợp nhất Lịch sử đọc khi Đăng nhập / Đăng ký):**
  - Khi gọi `POST /api/history/sync` với mảng tiến độ từ `localStorage` (tối đa `100` mục):
    - Nếu truyện chưa có trong lịch sử DB của user: tạo mới bản ghi DB từ dữ liệu local.
    - Nếu truyện đã có trên cả local và DB: so sánh `local.updatedAt` và `db.updatedAt` — phía nào có thời gian **mới hơn** thì lấy bộ `(lastChapterId, pageIndex, scrollPercent, updatedAt)` của phía đó (nếu `lastChapterId` trên local không còn tồn tại trong DB thì giữ bản DB); riêng `readChapterIds` luôn lấy **hợp (union)** các `chapterId` hợp lệ của cả hai phía.

---

## 5. Bình luận dưới chương (`BR-019` – `BR-021`)

- **`BR-019` (Nội dung & Quyền gửi bình luận):**
  - Chỉ user đã đăng nhập (`USER` hoặc `ADMIN`) mới được gửi bình luận.
  - Nội dung `content` sau khi `trim()` phải có độ dài từ `1` đến `500` ký tự; lưu nguyên gốc và chỉ hiển thị dạng text thuần (React text node), không cho phép nhúng HTML/script.
- **`BR-020` (Giới hạn tốc độ chống spam bình luận):**
  - Cùng một `userId` không được gửi quá `1` bình luận trong vòng `15 giây` (kiểm tra theo `createdAt` của bình luận gần nhất của user đó hoặc bộ nhớ rate-limit theo `userId`).
- **`BR-021` (Hiển thị & Quyền xoá bình luận):**
  - Bình luận hiển thị phẳng 1 cấp, sắp xếp `createdAt DESC` (mới nhất lên đầu), phân trang `20` mục mỗi trang.
  - Chỉ người tạo bình luận (`comment.userId === currentUser.id`) hoặc người dùng có `role === 'ADMIN'` mới được phép xoá bình luận đó.

---

## 6. Doanh thu & Giao diện (`BR-022` – `BR-026`)

- **`BR-022` (Sinh mã VietQR động):**
  - Khi `vietqrEnabled = true` và có đủ `bankId`, `accountNo`, `accountName`:
    - Các mức gợi ý nhanh trên Modal: `10000`, `20000`, `50000` (VNĐ) hoặc `0` (*"Tuỳ tâm"*), cho phép nhập số nguyên không âm `<= 500_000_000`.
    - Lời nhắn chuyển khoản tự động chuẩn hoá bỏ dấu tiếng Việt, chỉ giữ chữ cái, chữ số và khoảng trắng, tối đa `50` ký tự để tương thích mọi ngân hàng.
    - URL ảnh QR sinh theo mẫu: `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?accountName=${encodeURIComponent(accountName)}` kèm `&amount=${amount}` (nếu `amount > 0`) và `&addInfo=${encodeURIComponent(cleanMessage)}` (nếu có lời nhắn).
- **`BR-023` (Cấu hình Quảng cáo nút bấm):**
  - `SiteConfig` lưu `sponsorEnabled: boolean`, `sponsorUrls: string[]` (mỗi phần tử phải là URL `http://` hoặc `https://` hợp lệ), và `cooldownMinutes: number` (số nguyên trong đoạn `[1, 1440]`, mặc định `30`).
- **`BR-024` (Thực thi Cooldown Quảng cáo nút bấm):**
  - Áp dụng trên các nút bắt đầu/chuyển chương: `"Đọc từ đầu"`, `"Đọc tiếp"`, `"Đọc chương mới nhất"` và `"Chương tiếp"`. (Không áp dụng cho nút `"Chương trước"` hoặc nút đóng/quay lại).
  - Khi người dùng click thật vào một trong các nút trên:
    - Nếu `sponsorEnabled === true`, `sponsorUrls.length > 0`, và `(now - lastTriggerTs >= cooldownMinutes * 60_000)`: chọn URL kế tiếp theo chỉ số xoay vòng (`round-robin` lưu ở `localStorage`), gọi `window.open(url, '_blank', 'noopener,noreferrer')`, cập nhật ngay `lastTriggerTs = now` vào `localStorage`, rồi điều hướng sang chương đích bình thường.
    - Trong mọi trường hợp còn lại (đang tắt, danh sách rỗng, chưa hết cooldown, hoặc trình duyệt chặn popup): điều hướng thẳng sang chương đích không gián đoạn.
- **`BR-025` (Banner quảng cáo tự host):**
  - Banner chỉ có 2 vị trí hợp lệ (`BannerPosition`): `HOME_TOP` (đầu Trang chủ) và `CHAPTER_END` (trong Trạm dừng cuối chương).
  - Chỉ hiển thị các banner có `isActive = true`, sắp xếp theo `sortOrder ASC, createdAt DESC`. Ảnh banner phục vụ trực tiếp từ `/uploads/banners/...` kèm `width/height` giữ khung cố định, bấm vào mở `targetUrl` trong tab mới (`noopener,noreferrer`).
- **`BR-026` (Chế độ Sáng / Tối theo thiết bị):**
  - Mặc định khi chưa có lựa chọn trong `localStorage` (`wedtruyen_theme`), giao diện ở chế độ `system` — tự động lắng nghe `window.matchMedia('(prefers-color-scheme: dark)')` để bật/tắt class `.dark` trên phần tử `<html>` ngay cả khi người dùng đổi giao diện hệ điều hành lúc đang mở web. Khi người dùng chọn tay `light` hoặc `dark` (hoặc chọn lại `system`), giá trị được lưu vào `localStorage` và áp dụng tức thì.
