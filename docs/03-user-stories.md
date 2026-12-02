# 03 — User Stories & Tiêu chí chấp nhận (Given / When / Then)

---

### `US-01` — Tiếp tục đọc ngay từ Trang chủ (`UC-01`, `UC-05`)
> **Là** một độc giả đang theo dõi dở một bộ Webtoon, **tôi muốn** thấy ngay kệ *"Đọc tiếp"* ở đầu Trang chủ và nhảy thẳng tới khung tranh đang đọc dở **để** không tốn thời gian tìm lại chương hay cuộn lại từ đầu.

- **Given** độc giả đã từng đọc Chương 12 của truyện *"Thợ Săn Hạng S"* tới khung tranh thứ 18 (`pageIndex = 18`),
- **When** độc giả mở Trang chủ `/` và bấm vào thẻ truyện trong kệ *"Đọc tiếp"*,
- **Then** hệ thống mở thẳng Chương 12 và tự động cuộn khung nhìn tới đúng khung tranh thứ 18.

---

### `US-02` — Tìm truyện tiếng Việt không dấu & Lọc nhanh (`UC-02`)
> **Là** một độc giả gõ nhanh trên điện thoại, **tôi muốn** gõ tên truyện không dấu (ví dụ `"tho san"`) và lọc theo thể loại/trạng thái **để** tìm thấy truyện mong muốn chỉ trong vài giây.

- **Given** trong hệ thống có truyện công khai tên *"Thợ Săn Hạng S"* thuộc thể loại `Action`, trạng thái `ONGOING`,
- **When** độc giả nhập từ khoá `"tho san"` và chọn lọc thể loại `Action`,
- **Then** danh sách kết quả trả về truyện *"Thợ Săn Hạng S"*, còn các truyện đang ở trạng thái `HIDDEN` không xuất hiện.

---

### `US-03` — Nhận biết các chương đã đọc (`UC-03`, `UC-05`)
> **Là** độc giả xem trang Chi tiết truyện, **tôi muốn** các chương mình đã từng mở đọc được làm mờ đi **để** biết ngay chương nào mình chưa xem.

- **Given** độc giả đã mở đọc Chương 1 và Chương 2 của một bộ truyện (còn Chương 3 chưa đọc),
- **When** độc giả vào trang Chi tiết bộ truyện đó,
- **Then** dòng Chương 1 và Chương 2 hiển thị kiểu chữ/màu đã đọc (làm mờ), Chương 3 giữ màu nổi bật chưa đọc, và nút chính hiển thị *"Đọc tiếp Chương 2"*.

---

### `US-04` — Đọc cuộn dọc mượt không giật khung hình trên cả Mobile & Laptop (`UC-04`)
> **Là** độc giả trẻ đọc truyện trên cả điện thoại lẫn laptop, **tôi muốn** ảnh nối liền mạch, căn giữa vừa mắt trên laptop, tràn viền trên điện thoại, không bị nhảy trang khi ảnh đang tải và bấm sang chương kế là hiện ngay **để** có trải nghiệm đọc cuốn hút nhất.

- **Given** một chương có các ảnh đã upload lên server kèm `width` và `height`, và có chương kế tiếp đã xuất bản,
- **When** độc giả mở chương và cuộn đọc xuống quá `70%` chiều dài chương,
- **Then** trên laptop khung ảnh căn giữa tối đa `800px` (trên điện thoại rộng `100%`), các khung chưa tải xong vẫn giữ đúng tỷ lệ `width/height` không gây giật trang (`CLS = 0`), thanh công cụ tự ẩn khi cuộn xuống / hiện khi chạm, và 3 ảnh đầu của chương kế tiếp được tải ngầm sẵn.

---

### `US-05` — Giao diện Sáng/Tối theo thiết bị (`UC-01`, `UC-04`)
> **Là** độc giả hay đọc truyện vào ban đêm, **tôi muốn** web tự nhận giao diện Tối/Sáng theo cài đặt máy của tôi và cho phép bấm đổi tay khi cần **để** không bị chói mắt.

- **Given** độc giả lần đầu vào web trên thiết bị đang bật chế độ tối của hệ điều hành (`prefers-color-scheme: dark`),
- **When** trang web hiển thị,
- **Then** giao diện tự động áp dụng chủ đề Tối (`dark`), và khi người dùng bấm nút chuyển sang Sáng (`light`), giao diện đổi ngay lập tức và ghi nhớ lựa chọn cho các lần vào sau.

---

### `US-06` — Đồng bộ lịch sử đọc giữa Điện thoại và Laptop (`UC-06`)
> **Là** độc giả đang đọc dở trên điện thoại bằng chế độ khách rồi chuyển sang laptop, **tôi muốn** đăng ký/đăng nhập bằng Email + Mật khẩu để toàn bộ lịch sử đọc trên máy tự gộp vào tài khoản **để** đọc nối tiếp liền mạch giữa hai thiết bị.

- **Given** trên máy hiện tại (`localStorage`) có tiến độ truyện A ở Chương 10 (`updatedAt = 09:00`), còn trên tài khoản DB đã có truyện A ở Chương 8 (`updatedAt = 08:00`) và truyện B ở Chương 5,
- **When** người dùng đăng nhập vào tài khoản đó,
- **Then** hệ thống hợp nhất giữ tiến độ truyện A ở Chương 10 (mới hơn), gộp đủ tập các chương đã đọc của truyện A, đồng thời giữ nguyên truyện B ở Chương 5 trên cả client và server.

---

### `US-07` — Bình luận văn minh dưới mỗi chương (`UC-07`)
> **Là** độc giả đã đăng nhập, **tôi muốn** để lại bình luận cảm nhận ngay cuối chương và xoá được bình luận của mình nếu viết nhầm **để** giao lưu cùng các độc giả khác.

- **Given** người dùng đã đăng nhập đang ở cuối một chương truyện,
- **When** người dùng gửi bình luận hợp lệ (`1`–`500` ký tự) và chưa gửi bình luận nào trong `15 giây` qua,
- **Then** bình luận xuất hiện ngay đầu danh sách dưới dạng text thuần an toàn; nếu gửi tiếp ngay lập tức trong vòng `< 15 giây` thì hệ thống từ chối và báo thời gian chờ.

---

### `US-08` — Ủng hộ nhanh qua VietQR (`UC-08`)
> **Là** độc giả yêu thích bộ truyện, **tôi muốn** bấm nút Donate, chọn nhanh mức tiền ủng hộ và quét mã QR ngân hàng ngay **để** ủng hộ web mà không phải gõ tay số tài khoản.

- **Given** Admin đã cấu hình VietQR đang bật,
- **When** độc giả bấm nút *"Ủng hộ (Donate)"* và chọn mức `20.000đ`,
- **Then** Modal hiển thị mã ảnh VietQR chứa đúng số tiền `20000`, STK, ngân hàng và lời nhắn ủng hộ kèm nút Copy STK 1 chạm.

---

### `US-09` — Quảng cáo nút bấm có Cooldown & Banner gọn gàng (`UC-09`)
> **Là** chủ web, **tôi muốn** gắn link quảng cáo vào nút đọc/chuyển chương theo chu kỳ thời gian chờ (ví dụ 30 phút/lần) và đặt banner tự lưu trên server ở Trang chủ/Cuối chương **để** có doanh thu ổn định mà trình chặn quảng cáo không làm vỡ giao diện và độc giả không bị làm phiền liên tục.

- **Given** Admin bật quảng cáo nút bấm với `cooldownMinutes = 30` và danh sách link đích hợp lệ,
- **When** độc giả bấm *"Chương tiếp"* lần đầu tiên,
- **Then** hệ thống mở link quảng cáo ở tab mới đồng thời chuyển sang chương kế tiếp; và trong suốt `30 phút` sau đó, mọi lần độc giả bấm *"Chương tiếp"* đều chỉ chuyển chương mượt mà mà **không** mở thêm tab quảng cáo nào.

---

### `US-10` — Admin kéo-thả đăng chương ảnh Webtoon siêu tốc (`UC-10`, `UC-11`, `UC-12`)
> **Là** Admin quản trị web, **tôi muốn** kéo-thả hàng chục file ảnh của một chương để hệ thống tự xếp đúng thứ tự tên file, tự cắt các dải ảnh quá dài và nén sang `.webp` **để** đăng truyện nhanh và đảm bảo tốc độ tải nhanh cho độc giả.

- **Given** Admin đăng nhập vào `/admin` và kéo-thả các file `1.png`, `2.png`, `10.png` (trong đó `2.png` là dải ảnh dài `800x9500px`),
- **When** Admin bấm lưu chương,
- **Then** hệ thống xếp đúng thứ tự `1.png → 2.png → 10.png`, tự cắt `2.png` thành 3 lát dọc (`4000px + 4000px + 1500px`), nén toàn bộ sang `.webp`, lưu `width/height` của từng lát vào DB và xuất bản chương thành công.
