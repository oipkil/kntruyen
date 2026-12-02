# 01 — Requirements (Kết quả Grilling Giai đoạn 1)

> Trạng thái: **Đã duyệt Cổng #1**
> Ngày chốt: `2026-12-02`

---

## 1. Mục tiêu & Vấn đề cần giải quyết

Xây dựng **WedTruyen** — nền tảng web đọc truyện tranh ưu tiên định dạng cuộn dọc (**Webtoon / Manhwa / Manhua**) phục vụ độc giả trẻ giải trí trên cả **điện thoại** lẫn **laptop**.

Ba lợi thế cốt lõi ("điểm ăn tiền") của sản phẩm ở bản MVP:
1. **Tốc độ tải ảnh nhanh & không giật trang:** Ảnh upload lên server được tự động nén sang `.webp`, tự cắt lát nếu dải ảnh quá dài, lưu sẵn kích thước thật (`width`, `height`) để giữ khung sẵn (`CLS = 0`) và tải ngầm trước (preload) đầu chương kế tiếp.
2. **Hiển thị tự co giãn chuẩn theo thiết bị:** Tràn viền và vuốt dọc mượt trên điện thoại; căn giữa khung đọc vừa mắt (~`800px`) trên laptop; tự động theo chế độ Sáng/Tối của thiết bị người dùng kèm nút chuyển tay; tự ẩn/hiện thanh công cụ khi cuộn/chạm.
3. **Tự động lưu & đồng bộ tiến độ đọc:** Độc giả vào đọc ngay không cần tài khoản (lưu ở `localStorage`), nhớ chính xác chương vừa đọc + vị trí khung tranh/tỷ lệ cuộn, làm mờ các chương đã đọc; khi đăng nhập sẽ tự gộp và đồng bộ tiến độ đọc giữa điện thoại và laptop.

Mô hình doanh thu trực tiếp, gọn gàng, không phá trải nghiệm đọc:
- **Donate qua VietQR động** (chuẩn VietQR QuickLink, quét mã chuyển khoản nhanh).
- **Quảng cáo tự quản lý (First-party Sponsor/Affiliate):** Gắn link vào nút hành động ("Đọc ngay / Chương tiếp") có giới hạn tần suất (cooldown theo phút) + Banner ảnh tự lưu trên server đặt gọn ở Trang chủ và Cuối chương.

---

## 2. Đối tượng người dùng (Actors)

| Actor | Mô tả & Quyền hạn chính |
|---|---|
| **Guest (Độc giả vãng lai)** | Vào web đọc truyện ngay không cần đăng nhập; tìm kiếm & lọc truyện; lưu lịch sử + vị trí cuộn trên trình duyệt (`localStorage`); xem bình luận dưới chương; ủng hộ qua VietQR; tương tác banner/link tài trợ. |
| **Registered User (`USER`)** | Đăng ký / đăng nhập bằng **Email + Mật khẩu** (JWT); toàn bộ quyền của Guest + tự động hợp nhất lịch sử đọc từ máy lên tài khoản và đồng bộ xuyên thiết bị (điện thoại ↔ laptop); gửi bình luận dưới chương và tự xoá bình luận của mình. |
| **Admin (`ADMIN`)** | Chủ web duy nhất (tài khoản khởi tạo qua seed `.env`); truy cập `/admin` để quản lý Thể loại, Truyện, Chương (kéo-thả nhiều file ảnh hoặc dán list URL ảnh), cấu hình VietQR, cấu hình link quảng cáo nút bấm + thời gian cooldown, quản lý Banner quảng cáo và xoá bình luận vi phạm. |

---

## 3. Phạm vi dự án (Scope)

### 3.1 Trong phạm vi MVP (In-Scope)

1. **Luồng 1 — Tìm truyện & Khám phá:**
   - **Trang chủ:** Kệ *"Đọc tiếp"* (lấy trực tiếp từ lịch sử đọc, bấm 1 chạm nhảy tới đúng vị trí đang đọc dở), khu vực Banner trang chủ, Truyện nổi bật/đề cử, và danh sách Truyện mới cập nhật.
   - **Tìm kiếm & Bộ lọc:** Tìm kiếm tức thì hỗ trợ **tiếng Việt không dấu**; lọc theo **Thể loại (Genre)**, **Trạng thái** (`Đang ra` / `Hoàn thành`), sắp xếp theo `Mới cập nhật`, `Xem nhiều`, `Mới đăng`.
   - **Trang Chi tiết truyện:** Ảnh bìa, tên, tên khác, tác giả, mô tả, thể loại, trạng thái, lượt xem, nút *"Đọc từ đầu"* / *"Đọc tiếp Chương X"*, nút Donate VietQR, danh sách chương (làm mờ các chương độc giả đã đọc).
2. **Luồng 2 — Đọc truyện cuộn dọc (Webtoon Reader):**
   - Các ảnh trong chương xếp dọc liền mạch không khe hở (`gap: 0`); tràn viền trên mobile, căn giữa tối đa `800px` trên màn hình lớn.
   - Dùng `width/height` của từng ảnh để giữ khung tỷ lệ chuẩn trước khi ảnh tải xong, kết hợp lazy-load theo tầm nhìn + preload trước các khung tranh sắp cuộn tới.
   - Thanh điều hướng trên/dưới (Quay lại truyện, Chọn chương nhanh, Chương trước/sau, Đổi nền Sáng/Tối) tự ẩn khi cuộn xuống, hiện lại khi chạm vào vùng đọc hoặc cuộn nhẹ lên.
   - **Trạm dừng cuối chương:** Nút `Chương trước` / `Chọn chương` / `Chương tiếp`, nút `Ủng hộ (VietQR)`, khu vực `Banner cuối chương`, và khu vực `Bình luận chương`. Khi người đọc cuộn gần cuối chương hiện tại, trình duyệt tự động tải ngầm sẵn các ảnh đầu của chương kế tiếp.
3. **Luồng 3 — Tự lưu tiến độ & Đồng bộ lịch sử đọc:**
   - Lưu **chương vừa mở gần nhất** của mỗi truyện + **chỉ số khung tranh / tỷ lệ cuộn** (cập nhật tự động theo debounce khi dừng cuộn) + danh sách các chương đã từng mở của truyện đó (để hiển thị làm mờ).
   - Khách chưa đăng nhập lưu ở `localStorage`. Khi đăng ký/đăng nhập, client gửi lịch sử local lên API hợp nhất (nếu trùng bộ truyện thì giữ bản ghi có `updatedAt` mới hơn).
4. **Luồng 4 — Bình luận đơn giản dưới chương:**
   - Chỉ `USER` và `ADMIN` đã đăng nhập mới được gửi bình luận.
   - Danh sách phẳng 1 cấp, sắp xếp mới nhất lên đầu, có nút tải thêm (phân trang), chỉ nhận văn bản thuần (tối đa `500` ký tự, chống XSS), giới hạn tốc độ gửi `15 giây / bình luận`.
   - Tác giả bình luận và `ADMIN` có nút xoá bình luận.
5. **Luồng 5 — Doanh thu (VietQR & Quảng cáo tự quản lý):**
   - **VietQR Donate:** Bấm nút Donate mở Modal chọn nhanh mệnh giá (`10.000đ`, `20.000đ`, `50.000đ` hoặc nhập số tiền/để trống tuỳ tâm) + lời nhắn ủng hộ → sinh mã QR động theo chuẩn **VietQR QuickLink** từ cấu hình Ngân hàng/STK/Tên chủ TK do Admin cài đặt + nút Copy nhanh STK/Nội dung.
   - **Nút bấm gắn link quảng cáo có Cooldown:** Admin cấu hình công tắc Bật/Tắt, URL đích (hoặc danh sách URL xoay vòng) và thời gian chờ `X` phút (ví dụ `30` phút). Khi độc giả bấm `"Đọc ngay"` hoặc `"Chương tiếp"`, nếu đã hết thời gian cooldown thì mở link quảng cáo ở tab mới (từ thao tác click thật của người dùng, không nhúng script mạng quảng cáo thứ 3) đồng thời vẫn chuyển chương bình thường, sau đó khoá cooldown suốt `X` phút kế tiếp.
   - **Banner quảng cáo tự host:** Ảnh banner lưu trực tiếp trên server của web (tránh bị chặn bởi bộ lọc domain bên thứ 3), đặt cố định khung tỷ lệ ở Trang chủ và Cuối chương, click mở URL đích do Admin cấu hình.
6. **Luồng 6 — Trang Quản trị (`/admin`):**
   - Bảo vệ bởi JWT + middleware kiểm tra role `ADMIN`.
   - CRUD Thể loại, Truyện, Chương.
   - Thêm trang ảnh cho chương bằng 2 cách: (a) **Kéo-thả upload nhiều file ảnh** (tự sắp thứ tự tự nhiên theo tên file `1, 2, ..., 10`, cho phép kéo đổi thứ tự; backend dùng `sharp` nén sang `.webp`, tự cắt lát dọc nếu chiều cao vượt ngưỡng an toàn và trích xuất `width/height` lưu vào `backend/uploads/`); hoặc (b) **Dán danh sách URL ảnh ngoài**.
   - Trang cấu hình Doanh thu (thông tin VietQR, link nút bấm + số phút cooldown, quản lý Banner) và quản lý/xoá Bình luận.

### 3.2 Ngoài phạm vi MVP (Out-of-Scope)

- Đăng nhập bằng Google / Facebook OAuth; gửi email xác thực tài khoản hoặc email quên mật khẩu (SMTP).
- Tính năng Theo dõi / Bookmark tách riêng ngoài Lịch sử đọc; thông báo đẩy khi có chương mới.
- Bình luận trả lời lồng nhiều cấp (Reply), thả cảm xúc, đính kèm ảnh/sticker trong bình luận; đánh giá sao (Rating).
- Nạp xu, ví tiền ảo, khoá chương trả phí (VIP), tích hợp webhook ngân hàng tự động đối soát giao dịch Donate.
- Hệ thống nhiều nhóm dịch / cộng tác viên phân quyền theo từng truyện; tính năng gửi báo lỗi chương.
- Lưu trữ ảnh trên dịch vụ đám mây bên thứ 3 (AWS S3, Cloudflare R2, Cloudinary) — MVP lưu trực tiếp tại `backend/uploads/`.

---

## 4. Các quyết định thiết kế đã chốt & Lý do

| # | Quyết định | Lý do |
|---|---|---|
| D-01 | Đọc không cần đăng nhập (`localStorage`) + Tuỳ chọn đăng nhập Email/Mật khẩu (JWT) để đồng bộ | Giữ rào cản vào đọc bằng 0 trên mobile nhưng vẫn giải quyết trọn vẹn nhu cầu đọc nối tiếp giữa điện thoại và laptop. |
| D-02 | Chỉ dùng Email + Mật khẩu cơ bản ở MVP | Không phụ thuộc cấu hình OAuth bên ngoài hay dịch vụ gửi mail SMTP, triển khai nhanh và kiểm soát hoàn toàn. |
| D-03 | Lưu ảnh tại `backend/uploads/`, tự nén `.webp`, tự cắt lát ảnh quá cao & lưu `width/height` | Đảm bảo tốc độ tải nhanh, không vỡ giới hạn chiều cao của chuẩn WebP (`16.383px`) và giữ khung chống nhảy trang (`CLS = 0`) mà chưa tốn chi phí Cloud Storage. |
| D-04 | Chuyển chương bằng trạm dừng cuối chương + Preload ngầm đầu chương kế (thay vì cuộn vô tận nối chương) | Vừa cho cảm giác bấm chuyển chương tức thì, vừa tạo không gian tự nhiên đặt nút Donate VietQR, Banner và Bình luận ở cuối chương. |
| D-05 | Quảng cáo First-party: gắn link nút chuyển chương có cooldown + Banner tự host | Không phụ thuộc mạng quảng cáo bên thứ 3 (tránh bị chặn script gây vỡ giao diện), đồng thời giới hạn cooldown giúp không làm phiền độc giả khi đang đọc cuốn. |
| D-06 | VietQR động qua chuẩn VietQR QuickLink, không dùng webhook ngân hàng ở MVP | Tạo trải nghiệm ủng hộ chuyên nghiệp, đúng số tiền & nội dung chỉ bằng cấu hình STK, không tốn phí duy trì cổng thanh toán hay rủi ro bảo mật webhook. |
| D-07 | Giao diện Sáng/Tối tự động theo hệ điều hành thiết bị (`prefers-color-scheme`) kèm nút chuyển tay | Tôn trọng thói quen sẵn có của người dùng trên cả điện thoại lẫn laptop và bảo vệ mắt khi đọc ban đêm. |
| D-08 | Bình luận phẳng 1 cấp, chỉ cho người đã đăng nhập, text thuần ≤ 500 ký tự, chờ 15s/lần | Đáp ứng nhu cầu tương tác cộng đồng dưới mỗi chương mà vẫn chặn được bot spam rác và XSS với chi phí phát triển thấp nhất. |

---

## 5. Giả định & Câu hỏi mở

- **Giả định:**
  - Server chạy dự án có ổ cứng đủ dung lượng lưu thư mục `backend/uploads/` và được mount bền vững (volume) nếu đóng gói Docker sau này.
  - VietQR sử dụng URL ảnh chuẩn công khai của `img.vietqr.io` (hoặc hiển thị thông tin chuyển khoản dự phòng kèm nút Copy nếu người đọc mất kết nối tới dịch vụ sinh ảnh QR).
  - Các link ảnh ngoài do Admin dán trực tiếp (không upload qua server) có thể không biết trước `width/height` ở phía server nên sẽ dùng khung giữ chỗ tối thiểu trên client cho tới khi ảnh tải xong.
- **Câu hỏi mở (`OPEN-QUESTION`):** Không còn câu hỏi mở chặn thiết kế.

---

## 6. Tiêu chí thành công (Đo được)

1. **Hiệu năng hiển thị khung đọc:** Với chương dùng ảnh upload lên server, chỉ số dịch chuyển bố cục tích lũy (**CLS**) của vùng ảnh = `0`; ảnh tĩnh từ `/uploads` trả kèm header `Cache-Control: public, max-age=31536000, immutable`.
2. **Độ chính xác lưu tiến độ:** Mở lại bộ truyện đang đọc dở (trên cùng máy hoặc trên thiết bị khác sau khi đăng nhập) tự động khôi phục đúng chương vừa đọc và cuộn tới đúng khung tranh đang xem (sai lệch ≤ 1 khung tranh).
3. **Trải nghiệm đa thiết bị:** Giao diện hoạt động không tràn ngang từ màn hình mobile `360px` tới desktop `1920px+`; trên màn hình rộng khung ảnh đọc căn giữa đúng giới hạn chiều rộng thiết kế (`~800px`).
4. **Kiểm soát tần suất quảng cáo:** Khi đã kích hoạt mở link tài trợ trên nút chuyển chương, mọi lần bấm chuyển chương tiếp theo trong vòng `X` phút cooldown tuyệt đối không mở lại tab quảng cáo.
5. **Chất lượng kỹ thuật:** Toàn bộ test case nghiệp vụ ở Giai đoạn 2, `lint`, `typecheck` và `build` của cả `backend/` và `frontend/` đều pass 100%.

---

## 7. Ràng buộc kỹ thuật & Vận hành

- **Tech Stack cố định (từ Giai đoạn 0B):**
  - `frontend/`: React 19 + Vite + TypeScript + Tailwind CSS v4 + Vitest.
  - `backend/`: Express + TypeScript + Prisma + PostgreSQL + Vitest.
- **Bảo mật:** Mật khẩu băm bằng `bcrypt`/`argon2`; xác thực bằng JWT; nội dung bình luận lọc/hiển thị dưới dạng text thuần chống XSS; kiểm tra định dạng thực tế (magic bytes / `sharp` metadata) và giới hạn dung lượng khi Admin upload ảnh; giới hạn tốc độ (rate-limit) cho API đăng nhập và gửi bình luận.
