# 02 — Use Cases (Đặc tả Ca sử dụng)

> Mọi Use Case đều liên kết chéo tới Business Rules (`BR-xxx`), Flows (`FL-xx`), State Machines (`SM-xx`), Exceptions (`EX-xxx`) và Test Cases (`TC-xxx`).

---

## Danh mục Use Case

| Mã | Tên Use Case | Actor chính |
|---|---|---|
| `UC-01` | Xem Trang chủ & Kệ "Đọc tiếp" | Guest, `USER`, `ADMIN` |
| `UC-02` | Tìm kiếm tiếng Việt không dấu & Lọc truyện | Guest, `USER`, `ADMIN` |
| `UC-03` | Xem Chi tiết truyện & Danh sách chương | Guest, `USER`, `ADMIN` |
| `UC-04` | Đọc chương cuộn dọc (Webtoon Reader) & Tải ngầm chương kế | Guest, `USER`, `ADMIN` |
| `UC-05` | Tự động lưu & khôi phục tiến độ đọc | Guest, `USER`, `ADMIN` |
| `UC-06` | Đăng ký, Đăng nhập & Hợp nhất lịch sử đọc xuyên thiết bị | Guest, `USER` |
| `UC-07` | Xem, Gửi & Xoá bình luận dưới chương | Guest (chỉ xem), `USER`, `ADMIN` |
| `UC-08` | Ủng hộ qua VietQR động | Guest, `USER` |
| `UC-09` | Kích hoạt Quảng cáo nút bấm (có Cooldown) & Banner tự host | Guest, `USER` |
| `UC-10` | Quản trị Thể loại & Truyện | `ADMIN` |
| `UC-11` | Quản trị Chương & Upload/Cắt lát ảnh WebP | `ADMIN` |
| `UC-12` | Quản trị Cấu hình Doanh thu (VietQR, Link Cooldown, Banner) | `ADMIN` |

---

### `UC-01` — Xem Trang chủ & Kệ "Đọc tiếp"
- **Actor:** Guest, `USER`, `ADMIN`
- **Tiền điều kiện:** Không yêu cầu đăng nhập.
- **Luồng chính:**
  1. Người dùng truy cập `/`.
  2. Hệ thống áp dụng chế độ màu sắc (`system` / `light` / `dark`) từ `localStorage` hoặc thiết bị.
  3. Frontend tải song song: cấu hình công khai + Banner `HOME_TOP`, danh sách Truyện nổi bật (`isFeatured = true`), danh sách Truyện mới cập nhật (`status != HIDDEN`, sắp xếp `lastChapterAt DESC`), và Lịch sử đọc (từ API nếu đã đăng nhập, hoặc từ `localStorage` nếu là Guest).
  4. Nếu có lịch sử đọc (`≥ 1` truyện), hiển thị kệ **"Đọc tiếp"** ngay đầu trang kèm chương đang đọc dở và thanh tiến độ `%`; bấm vào thẻ sẽ nhảy thẳng tới chương & vị trí đang đọc dở (`UC-04`, `UC-05`).
- **Luồng phụ:**
  - `1a.` Chưa có lịch sử đọc: ẩn hoàn toàn kệ "Đọc tiếp" (không hiện khung trống thừa).
  - `1b.` Không có Banner `HOME_TOP` đang bật: ẩn vùng banner.
- **Hậu điều kiện:** Trang chủ hiển thị đầy đủ, không nhảy bố cục.
- **Truy vết:** `BR-004`, `BR-006`, `BR-007`, `BR-015`, `BR-025`, `BR-026` | `FL-01` | `SM-01`, `SM-04` | `EX-001` | `TC-001`, `TC-002`, `TC-036`

---

### `UC-02` — Tìm kiếm tiếng Việt không dấu & Lọc truyện
- **Actor:** Guest, `USER`, `ADMIN`
- **Tiền điều kiện:** Không yêu cầu đăng nhập.
- **Luồng chính:**
  1. Người dùng gõ từ khoá vào ô tìm kiếm trên Header hoặc mở trang `/search` và chọn bộ lọc: Thể loại (`genreSlug`), Trạng thái (`ONGOING` / `COMPLETED` / Tất cả), Sắp xếp (`latest` / `views` / `newest`).
  2. Client debounce `300ms` khi gõ phím rồi gọi `GET /api/stories`.
  3. Backend chuẩn hoá từ khoá sang chữ thường bỏ dấu tiếng Việt và đối chiếu trên cột `searchText` của các truyện đang công khai (`status != HIDDEN`), kết hợp điều kiện lọc và phân trang.
  4. Hiển thị lưới kết quả truyện kèm chương mới nhất và tổng lượt xem.
- **Luồng phụ:**
  - `3a.` Không có truyện khớp: hiển thị trạng thái rỗng thân thiện và nút xoá bộ lọc.
- **Hậu điều kiện:** Danh sách truyện khớp tiêu chí được hiển thị chính xác.
- **Truy vết:** `BR-004`, `BR-005`, `BR-006` | `FL-01` | `SM-01` | `EX-002` | `TC-003`, `TC-004`, `TC-005`

---

### `UC-03` — Xem Chi tiết truyện & Danh sách chương
- **Actor:** Guest, `USER`, `ADMIN`
- **Tiền điều kiện:** Truyện tồn tại và `status != HIDDEN`.
- **Luồng chính:**
  1. Người dùng mở `/stories/:slug`.
  2. Hệ thống tải thông tin truyện, danh sách thể loại, và danh sách chương đã xuất bản (`isPublished = true`, sắp xếp theo `chapterNumber DESC`).
  3. Hệ thống đối chiếu lịch sử đọc của người dùng với truyện này:
     - Các chương có ID nằm trong `readChapterIds` được hiển thị làm mờ để phân biệt đã đọc / chưa đọc.
     - Nếu người dùng đã có tiến độ ở truyện này, hiển thị nút chính **"Đọc tiếp Chương X"** cạnh nút **"Đọc từ đầu"**; nếu chưa đọc bao giờ thì hiển thị **"Đọc từ đầu"** và **"Đọc chương mới nhất"**.
  4. Hiển thị thêm nút **"Ủng hộ nhóm dịch (VietQR)"** (`UC-08`).
- **Luồng phụ:**
  - `1a.` Truyện không tồn tại hoặc đang ở trạng thái `HIDDEN`: hiển thị trang 404 (`EX-003`).
  - `2a.` Truyện chưa có chương nào xuất bản: vô hiệu hoá nút đọc và báo *"Truyện đang cập nhật chương mới"*.
- **Hậu điều kiện:** Người đọc nắm rõ thông tin truyện và chọn chương muốn đọc.
- **Truy vết:** `BR-004`, `BR-006`, `BR-015`, `BR-024` | `FL-01` | `SM-01`, `SM-02` | `EX-003` | `TC-006`, `TC-007`

---

### `UC-04` — Đọc chương cuộn dọc (Webtoon Reader) & Tải ngầm chương kế
- **Actor:** Guest, `USER`, `ADMIN`
- **Tiền điều kiện:** Chương tồn tại, `isPublished = true`, và truyện cha `status != HIDDEN`.
- **Luồng chính:**
  1. Người dùng mở `/stories/:slug/chapters/:chapterNumber`.
  2. Backend trả về thông tin chương, danh sách các trang ảnh (`imageUrl`, `width`, `height`, `pageNumber`), thông tin chương trước / chương tiếp theo (nếu có), và ghi nhận lượt xem theo quy tắc chống spam F5 (`BR-008`).
  3. Khung đọc hiển thị dải ảnh dọc liền mạch (`gap = 0`), tràn viền trên màn hình `< 800px`, căn giữa `max-width: 800px` trên màn hình lớn; giữ sẵn khung tỷ lệ `width / height` (`CLS = 0`).
  4. Khi người dùng cuộn xuống, thanh điều hướng trên/dưới tự ẩn; khi chạm vào vùng ảnh hoặc cuộn ngược lên, thanh điều hướng hiện lại.
  5. Khi người dùng cuộn qua mốc `70%` chương hiện tại và có chương kế tiếp, trình duyệt gọi lấy metadata chương kế và preload ngầm `3` ảnh đầu tiên của chương kế tiếp (`BR-014`).
  6. Cuối chương hiển thị **Trạm dừng cuối chương**: cụm nút `Chương trước` / `Chọn chương` / `Chương tiếp`, nút `Ủng hộ (VietQR)`, `Banner cuối chương` (nếu có), và khu vực `Bình luận` (`UC-07`).
- **Luồng phụ:**
  - `3a.` Một ảnh gặp lỗi mạng khi tải: hiển thị khung báo lỗi gọn tại đúng vị trí ảnh đó kèm nút *"Thử tải lại ảnh"* mà không làm hỏng các ảnh còn lại (`EX-004`).
- **Hậu điều kiện:** Độc giả đọc mượt hết chương và tăng đúng bộ đếm lượt xem.
- **Truy vết:** `BR-008`, `BR-013`, `BR-014`, `BR-024`, `BR-025`, `BR-026` | `FL-02` | `SM-02`, `SM-03` | `EX-003`, `EX-004` | `TC-008`, `TC-009`, `TC-010`, `TC-011`

---

### `UC-05` — Tự động lưu & khôi phục tiến độ đọc
- **Actor:** Guest, `USER`, `ADMIN`
- **Tiền điều kiện:** Người dùng đang mở một chương hợp lệ trong `UC-04`.
- **Luồng chính:**
  1. Ngay khi vào chương, hệ thống thêm `chapterId` vào `readChapterIds` của truyện. Nếu người dùng đi vào từ nút *"Đọc tiếp"* (hoặc mở lại đúng chương đang lưu dở), khung đọc tự cuộn tới đúng khung tranh `pageIndex` đã lưu (`BR-017`).
  2. Trong lúc người dùng cuộn đọc, hệ thống xác định khung tranh đang hiển thị ở vùng nhìn chính (`pageIndex`) và tỷ lệ cuộn (`scrollPercent`), lưu lại theo debounce `2 giây` (và lưu tức thì khi chuyển chương / thoát trang):
     - Với Guest: ghi vào `localStorage` (giữ tối đa `100` truyện mới nhất).
     - Với người đã đăng nhập: ghi đồng thời vào `localStorage` (làm bộ đệm nhanh) và gửi `PUT /api/history/:storyId`.
- **Luồng phụ:**
  - `2a.` Người đã đăng nhập bị rớt mạng tạm thời khi lưu API: dữ liệu vẫn nằm an toàn trong `localStorage` với `updatedAt` mới nhất để tự đồng bộ lại ở lần kết nối tiếp theo (`EX-005`).
- **Hậu điều kiện:** Tiến độ đọc luôn phản ánh đúng chương vừa xem gần nhất và vị trí khung tranh đang đọc.
- **Truy vết:** `BR-015`, `BR-016`, `BR-017` | `FL-02`, `FL-03` | `SM-05` | `EX-005` | `TC-012`, `TC-013`, `TC-014`

---

### `UC-06` — Đăng ký, Đăng nhập & Hợp nhất lịch sử đọc xuyên thiết bị
- **Actor:** Guest, `USER`
- **Tiền điều kiện:** Người dùng mở trang `/login` hoặc `/register`.
- **Luồng chính:**
  1. Người dùng nhập Email + Mật khẩu (+ Tên hiển thị tuỳ chọn khi đăng ký).
  2. Backend kiểm tra dữ liệu hợp lệ, tạo tài khoản băm mật khẩu (`bcryptjs`) hoặc đối chiếu mật khẩu, rồi cấp JWT (`7 ngày`).
  3. Ngay sau khi nhận JWT, nếu trong `localStorage` đang có dữ liệu lịch sử đọc của Guest, Frontend gọi `POST /api/history/sync` gửi danh sách tiến độ local lên server.
  4. Backend hợp nhất từng bộ truyện trong transaction: giữ `chapterId`, `pageIndex`, `scrollPercent` của phía có `updatedAt` mới hơn, và gộp (union) toàn bộ `readChapterIds` của cả hai bên (`BR-018`).
  5. Trả về danh sách lịch sử đọc đã đồng bộ để cập nhật giao diện ngay lập tức.
- **Luồng phụ:**
  - `2a.` Email đã tồn tại (khi đăng ký) hoặc sai Email/Mật khẩu (khi đăng nhập): trả lỗi `409` / `401` rõ ràng (`EX-006`, `EX-007`).
  - `2b.` Gửi sai mật khẩu quá giới hạn rate-limit: trả lỗi `429` (`EX-008`).
- **Hậu điều kiện:** Người dùng đăng nhập thành công và đồng bộ trọn vẹn lịch sử đọc giữa điện thoại và laptop.
- **Truy vết:** `BR-001`, `BR-002`, `BR-018` | `FL-03` | `SM-05` | `EX-006`, `EX-007`, `EX-008`, `EX-009` | `TC-015`, `TC-016`, `TC-017`, `TC-018`

---

### `UC-07` — Xem, Gửi & Xoá bình luận dưới chương
- **Actor:** Guest (chỉ xem), `USER`, `ADMIN`
- **Tiền điều kiện:** Chương tồn tại và công khai.
- **Luồng chính:**
  1. Cuối khung đọc chương hiển thị danh sách bình luận mới nhất lên đầu (`20` bình luận/trang, có nút *"Xem thêm bình luận"*).
  2. Người dùng đã đăng nhập nhập nội dung (`1`–`500` ký tự) và bấm *"Gửi"*.
  3. Backend kiểm tra JWT, kiểm tra giới hạn tốc độ `15 giây / bình luận` (`BR-020`), lưu text thuần vào DB và trả về bình luận mới để gắn lên đầu danh sách.
  4. Trên mỗi bình luận, nếu người đang xem là tác giả bình luận đó hoặc có `role = ADMIN`, hiển thị nút *"Xoá"* để xoá bình luận.
- **Luồng phụ:**
  - `2a.` Guest chưa đăng nhập: ẩn khung nhập hoặc hiện nút *"Đăng nhập để bình luận"* dẫn sang `/login` (kèm redirect quay lại đúng chương sau khi đăng nhập).
  - `3a.` Người dùng gửi liên tiếp chưa đủ `15 giây`: trả lỗi `429 COMMENT_RATE_LIMITED` (`EX-010`).
  - `4a.` Người dùng thường cố xoá bình luận của người khác qua API: trả lỗi `403 FORBIDDEN` (`EX-011`).
- **Hậu điều kiện:** Bình luận hiển thị an toàn dạng text thuần, không có mã độc XSS.
- **Truy vết:** `BR-019`, `BR-020`, `BR-021` | `FL-04` | `EX-009`, `EX-010`, `EX-011`, `EX-012` | `TC-019`, `TC-020`, `TC-021`, `TC-022`

---

### `UC-08` — Ủng hộ qua VietQR động
- **Actor:** Guest, `USER`
- **Tiền điều kiện:** Admin đã bật cấu hình VietQR (`vietqrEnabled = true` và có đủ `bankId`, `accountNo`, `accountName`).
- **Luồng chính:**
  1. Độc giả bấm nút **"Ủng hộ (Donate)"** ở trang Chi tiết truyện hoặc cuối chương.
  2. Mở Modal Donate hiển thị lời cảm ơn, các mức chọn nhanh (`10.000đ`, `20.000đ`, `50.000đ`, `Tuỳ tâm`), và ô lời nhắn (mặc định gợi ý `"Ung ho <Tên truyện>"` bỏ dấu gọn gàng).
  3. Modal tự động cập nhật ảnh mã QR từ URL chuẩn **VietQR QuickLink** khớp đúng số tiền và nội dung, kèm nút **Copy Số tài khoản** và **Copy Nội dung** 1 chạm.
- **Luồng phụ:**
  - `1a.` Admin đang tắt VietQR (`vietqrEnabled = false`): ẩn nút Donate trên giao diện.
  - `3a.` Ảnh từ `img.vietqr.io` không tải được do mạng người dùng: vẫn hiển thị rõ Tên ngân hàng, Số tài khoản, Chủ tài khoản và nút Copy để chuyển khoản thủ công (`EX-013`).
- **Hậu điều kiện:** Độc giả quét mã hoặc sao chép thông tin chuyển khoản nhanh chóng.
- **Truy vết:** `BR-004`, `BR-022` | `FL-05` | `EX-013` | `TC-023`, `TC-024`

---

### `UC-09` — Kích hoạt Quảng cáo nút bấm (có Cooldown) & Banner tự host
- **Actor:** Guest, `USER`
- **Tiền điều kiện:** Admin đã bật cấu hình link quảng cáo nút bấm hoặc có Banner đang `isActive = true`.
- **Luồng chính:**
  1. **Nút bấm gắn link quảng cáo:** Khi độc giả bấm `"Đọc từ đầu"`, `"Đọc tiếp"` hoặc `"Chương tiếp"`, hook `useSponsorCooldown` kiểm tra cấu hình công khai:
     - Nếu `sponsorEnabled = true`, danh sách `sponsorUrls` không rỗng, và `Date.now() - lastSponsorTs >= cooldownMinutes * 60_000`: mở URL đích ở tab mới (`noopener,noreferrer`), lưu ngay `lastSponsorTs = Date.now()` vào `localStorage`, và vẫn chuyển chương bình thường.
     - Nếu chưa hết thời gian cooldown: chỉ chuyển chương bình thường, không mở tab quảng cáo.
  2. **Banner tự host:** Hiển thị ảnh `.webp` từ `/uploads/banners/...` tại vị trí `HOME_TOP` hoặc `CHAPTER_END` theo đúng khung `width/height` đã lưu; khi người đọc chủ động click vào banner thì mở `targetUrl` ở tab mới.
- **Luồng phụ:**
  - `1a.` Trình duyệt chặn mở tab mới (`window.open` trả `null`): bỏ qua êm ái, tuyệt đối không làm kẹt thao tác chuyển chương của độc giả (`EX-014`).
- **Hậu điều kiện:** Vừa đảm bảo hiển thị quảng cáo/link tài trợ ổn định vừa không spam độc giả khi đọc liên tiếp.
- **Truy vết:** `BR-023`, `BR-024`, `BR-025` | `FL-05` | `SM-03`, `SM-04` | `EX-014` | `TC-025`, `TC-026`, `TC-027`

---

### `UC-10` — Quản trị Thể loại & Truyện
- **Actor:** `ADMIN`
- **Tiền điều kiện:** Đăng nhập bằng tài khoản có `role = ADMIN`.
- **Luồng chính:**
  1. Admin vào `/admin/genres` hoặc `/admin/stories`.
  2. Tạo/sửa/xoá Thể loại (`name`, tự sinh `slug` duy nhất).
  3. Tạo/sửa Truyện (`title`, `altTitle`, `author`, `description`, `status`: `ONGOING`/`COMPLETED`/`HIDDEN`, `isFeatured`, gắn nhiều Thể loại, và upload ảnh bìa nén `.webp` vào `backend/uploads/covers/` hoặc nhập URL ảnh bìa). Backend tự sinh `slug` duy nhất và cột `searchText` không dấu (`BR-005`).
  4. Xoá Truyện (nếu cần): xoá toàn bộ chương, trang ảnh, bình luận, lịch sử đọc liên quan và dọn file ảnh vật lý thuộc truyện đó trong `backend/uploads/`.
- **Luồng phụ:**
  - `1a.` Chưa đăng nhập hoặc `role != ADMIN`: trả `401` / `403` và chuyển hướng khỏi `/admin` (`EX-009`, `EX-011`).
  - `2a.` Trùng tên thể loại / slug: trả lỗi `409 CONFLICT` (`EX-015`).
- **Hậu điều kiện:** Dữ liệu truyện và thể loại được cập nhật nhất quán kèm chỉ mục tìm kiếm không dấu.
- **Truy vết:** `BR-003`, `BR-005`, `BR-006`, `BR-009` | `FL-06` | `SM-01` | `EX-009`, `EX-011`, `EX-015`, `EX-016` | `TC-028`, `TC-029`, `TC-030`

---

### `UC-11` — Quản trị Chương & Upload/Cắt lát ảnh WebP
- **Actor:** `ADMIN`
- **Tiền điều kiện:** Đăng nhập `ADMIN`; truyện cha đã tồn tại.
- **Luồng chính:**
  1. Admin mở quản lý chương của một truyện, tạo/sửa Chương (`chapterNumber` cho phép số thập phân như `1`, `1.5`, `2`; `title` tuỳ chọn; `isPublished`).
  2. Admin thêm trang ảnh cho chương theo 1 trong 2 chế độ (hoặc kết hợp sắp xếp lại):
     - **Upload nhiều file ảnh:** Kéo-thả nhiều file, tự sắp xếp theo `natural sort` tên file (`1, 2, ..., 10`). Backend đọc từng file bằng `sharp`, kiểm tra định dạng thật & dung lượng `≤ 15MB`, thu phóng chiều rộng tối đa `1000px`, tự cắt dọc thành nhiều lát `≤ 4000px` nếu ảnh quá dài (`BR-011`), xuất file `.webp` ra `backend/uploads/chapters/` và ghi `imageUrl`, `width`, `height`, `pageNumber` vào DB trong transaction.
     - **Dán danh sách URL ảnh ngoài:** Mỗi dòng 1 URL `http/https` hợp lệ (`BR-012`).
  3. Nếu chương có `isPublished = true`, cập nhật `lastChapterAt` của truyện cha (`BR-007`).
- **Luồng phụ:**
  - `1a.` Số thứ tự chương `chapterNumber` bị trùng trong cùng một truyện: trả lỗi `409 CHAPTER_NUMBER_EXISTS` (`EX-015`).
  - `2a.` Có file giả mạo không phải ảnh hoặc vượt `15MB`: huỷ đợt upload, dọn sạch các file tạm vừa sinh và trả lỗi `400 INVALID_IMAGE_FILE` (`EX-016`, `EX-017`).
- **Hậu điều kiện:** Chương sẵn sàng hiển thị mượt không giật khung hình trên khung đọc.
- **Truy vết:** `BR-003`, `BR-007`, `BR-009`, `BR-010`, `BR-011`, `BR-012` | `FL-06` | `SM-02` | `EX-015`, `EX-016`, `EX-017` | `TC-031`, `TC-032`, `TC-033`, `TC-034`

---

### `UC-12` — Quản trị Cấu hình Doanh thu (VietQR, Link Cooldown, Banner)
- **Actor:** `ADMIN`
- **Tiền điều kiện:** Đăng nhập `ADMIN`.
- **Luồng chính:**
  1. Admin vào `/admin/monetization`.
  2. Cập nhật cấu hình hệ thống (`SiteConfig`): bật/tắt & điền thông tin VietQR (`bankId`, `accountNo`, `accountName`, `defaultMessage`, `thankYouText`); bật/tắt quảng cáo nút bấm, nhập danh sách `sponsorUrls` và `cooldownMinutes` (`1`–`1440`).
  3. Tạo/sửa/bật-tắt/xoá Banner quảng cáo (`title`, vị trí `HOME_TOP` hoặc `CHAPTER_END`, upload ảnh banner nén `.webp` lấy `width/height`, `targetUrl`, `sortOrder`, `isActive`).
- **Luồng phụ:**
  - `2a.` Bật `vietqrEnabled = true` nhưng để trống `bankId` hoặc `accountNo`, hoặc bật `sponsorEnabled = true` nhưng danh sách `sponsorUrls` rỗng / sai định dạng URL: trả lỗi `400 VALIDATION_ERROR` (`EX-018`).
- **Hậu điều kiện:** Thay đổi doanh thu có hiệu lực ngay cho mọi độc giả ở lần tải tiếp theo.
- **Truy vết:** `BR-003`, `BR-022`, `BR-023`, `BR-025` | `FL-05` | `SM-03`, `SM-04` | `EX-018` | `TC-035`
