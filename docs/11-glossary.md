# 11 — Glossary (Bảng thuật ngữ thống nhất)

| Thuật ngữ | Định nghĩa thống nhất trong dự án |
|---|---|
| **Webtoon / Truyện cuộn dọc** | Định dạng truyện tranh thiết kế để đọc bằng cách cuộn dọc liên tục từ trên xuống dưới, các khung tranh nối sát nhau không có lề ngang/dọc giữa các trang. |
| **Image Slice (Lát ảnh)** | Một phần ảnh được backend tự động cắt dọc ra từ dải ảnh gốc quá cao (`> 4000px`) để đảm bảo nén `.webp` hợp lệ và hiển thị mượt trên điện thoại. Mỗi lát tương ứng 1 bản ghi `ChapterPage`. |
| **Zero-CLS (`CLS = 0`)** | Cumulative Layout Shift bằng 0 trong khung đọc: các khung ảnh giữ sẵn đúng chiều cao tỷ lệ (`width / height`) trước khi tải xong dữ liệu ảnh, không làm nhảy vị trí đang đọc. |
| **Trạm dừng cuối chương** | Khu vực xuất hiện ngay dưới bức ảnh cuối cùng của một chương, chứa cụm nút điều hướng chương, nút Ủng hộ VietQR, Banner cuối chương và mục Bình luận. |
| **Preload đầu chương kế** | Cơ chế tải ngầm metadata và tối đa `3` bức ảnh đầu tiên của chương tiếp theo khi người dùng đã đọc qua `70%` chương hiện tại. |
| **Kệ "Đọc tiếp"** | Khu vực ưu tiên trên Trang chủ hiển thị các bộ truyện người dùng đang đọc dở (lấy từ `ReadingHistory` hoặc `localStorage`), bấm vào nhảy thẳng tới chương & khung tranh đang đọc gần nhất. |
| **Natural Sort (Sắp xếp tự nhiên)** | Thuật toán so sánh chuỗi nhận biết giá trị số bên trong tên file (`1.jpg < 2.jpg < 10.jpg`), dùng khi Admin kéo-thả nhiều trang ảnh cùng lúc. |
| **Sponsor Cooldown** | Khoảng thời gian chờ tối thiểu (tính bằng phút, do Admin cấu hình) giữa 2 lần mở tab link tài trợ/quảng cáo khi độc giả bấm nút bắt đầu/chuyển chương. |
| **Banner tự host (First-party Banner)** | Hình ảnh quảng cáo/tài trợ được lưu và phục vụ trực tiếp từ thư mục `/uploads/banners/` của chính hệ thống thay vì nhúng mã script từ mạng quảng cáo bên thứ ba. |
| **VietQR QuickLink** | Chuẩn URL sinh ảnh mã QR chuyển khoản ngân hàng Việt Nam (`img.vietqr.io`) chứa sẵn mã ngân hàng, số tài khoản, số tiền và nội dung chuyển khoản. |
| **`searchText`** | Cột văn bản đã được chuẩn hoá chữ thường và loại bỏ dấu tiếng Việt của truyện (`title + altTitle + author`), dùng để tìm kiếm không dấu. |
