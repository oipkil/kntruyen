# 10 — Non-Functional Requirements (NFR) & Quản trị Rủi ro

---

## 1. Yêu cầu Phi chức năng (NFR)

### 1.1 Hiệu năng & Trải nghiệm Đọc (`NFR-PERF`)
- **Zero-CLS (`CLS = 0`):** Toàn bộ ảnh upload cục bộ bắt buộc trả kèm `width` và `height` từ DB để trình duyệt cấp phát khung tỷ lệ trước khi ảnh tải về.
- **Tối ưu dung lượng & Giải mã ảnh:** Mọi ảnh upload được nén sang `.webp` (`quality = 82..85`) và giới hạn chiều cao mỗi lát `<= 4000px` để tránh tràn bộ nhớ GPU trên trình duyệt điện thoại tầm trung.
- **HTTP Caching dài hạn:** Route tĩnh `/uploads` trả kèm `Cache-Control: public, max-age=31536000, immutable` (vì mỗi lần sửa/thay ảnh đều sinh file UUID mới).
- **Thời gian phản hồi API:** Các truy vấn đọc công khai (`GET /api/stories`, `GET /api/stories/:slug/chapters/:num`) đạt `p95 < 200ms` ở quy mô hàng nghìn chương nhờ bộ index PostgreSQL đã định nghĩa tại `docs/06-erd.md`.

### 1.2 Bảo mật (`NFR-SEC`)
- **Xác thực & Mật khẩu:** Mật khẩu băm bằng `bcryptjs` (`cost = 10`); JWT ký bằng `JWT_SECRET` độ dài tối thiểu 32 ký tự từ biến môi trường.
- **Chống Upload độc hại & Path Traversal:**
  - Không bao giờ dùng `file.originalname` để đặt tên lưu ổ cứng; chỉ dùng `UUID + '.webp'`.
  - Xác thực nội dung nhị phân thật của file qua `sharp(buffer).metadata()` trước khi ghi xuống đĩa; giới hạn `15MB/file` tại `multer`.
  - Route tĩnh `express.static` gắn cứng vào thư mục tuyệt đối `backend/uploads` với `dotfiles: 'deny'`.
- **Chống XSS & Injection:**
  - Bình luận chỉ lưu/hiển thị văn bản thuần qua React JSX escaping; `helmet()` bật CSP và các header bảo mật mặc định; `cors()` giới hạn theo `CORS_ORIGIN` trong môi trường production.
  - Mọi truy vấn DB đi qua Prisma ORM (parameterized queries), chống SQL Injection.
- **Rate Limiting:**
  - `/api/auth/*`: tối đa `10 requests / 15 phút / IP` (khi chạy thực tế; có thể cấu hình linh hoạt trong môi trường test).
  - `POST /api/chapters/:id/comments`: tối đa `1 bình luận / 15 giây / userId`.

### 1.3 Khả năng tương thích & Responsive (`NFR-UI`)
- Hỗ trợ mượt mà từ màn hình điện thoại nhỏ (`360px`) tới màn hình desktop rộng (`1920px+`), không xuất hiện thanh cuộn ngang ngoài ý muốn.
- Hỗ trợ cảm ứng (chạm vùng đọc ẩn/hiện thanh công cụ) và bàn phím trên laptop (phím mũi tên Trái/Phải chuyển Chương trước/sau khi không đang gõ trong ô input/textarea).

### 1.4 Sao lưu, Vận hành & Khả năng mở rộng (`NFR-OPS`)
- **Logging:** Ghi log request lỗi `4xx/5xx` kèm method, path, mã lỗi; tuyệt đối không log `password`, `Authorization` header hay JWT token.
- **Sao lưu (Backup):** Dữ liệu bền vững nằm ở đúng 2 nơi: cơ sở dữ liệu PostgreSQL (`pg_dump` định kỳ) và thư mục `backend/uploads/` (sao lưu thư mục/volume định kỳ).
- **Khả năng mở rộng sau MVP:** Toàn bộ URL ảnh cục bộ trong DB lưu dạng đường dẫn tương đối `/uploads/chapters/<uuid>.webp` (hoặc ghép qua biến cấu hình base URL), giúp sau này khi lưu lượng tăng cao có thể chuyển toàn bộ thư mục `uploads/` sang Cloudflare R2 / CDN chỉ bằng cách đổi tiền tố domain ảnh mà không phải sửa lại cấu trúc bảng.

---

## 2. Ma trận Rủi ro & Biện pháp Giảm thiểu

| Mã | Rủi ro | Mức độ | Cách giảm thiểu đã thiết kế sẵn |
|---|---|---|---|
| `RSK-01` | Ảnh Webtoon gốc dài `15.000px–30.000px` làm lỗi bộ mã hoá WebP (giới hạn cứng `16.383px`) hoặc đơ trình duyệt điện thoại | Cao | `imageProcessor` đọc ảnh với `limitInputPixels: false` (sau khi chặn trần `15MB`) và tự động cắt dọc thành các lát `<= 4000px` trước khi nén `.webp` (`BR-011`). |
| `RSK-02` | Đầy ổ cứng VPS hoặc nghẽn RAM khi Admin upload hàng chục ảnh lớn cùng lúc | Trung bình | Xử lý tuần tự từng ảnh (hoặc giới hạn đồng thời `2` ảnh) trong `sharp` thay vì `Promise.all` bung hết vào RAM; tự động xoá file `.webp` cũ khi xóa/thay chương (`06-erd.md`). |
| `RSK-03` | Trình chặn quảng cáo (uBlock / Brave) chặn nhầm vùng banner hoặc làm treo nút chuyển chương | Trung bình | Không dùng `<script>` mạng quảng cáo thứ 3; ảnh banner tự host tại `/uploads/banners/`; đặt tên component/CSS trung tính (ví dụ `PromoCard`, `featured-partner` thay vì `.ad-banner`, `.adsbox`); bọc `window.open` trong `try/catch` (`EX-014`). |
| `RSK-04` | Lệch tiến độ đọc khi đổi giữa màn hình hẹp (điện thoại) và màn hình rộng (laptop) | Trung bình | Lưu tiến độ theo chỉ số khung tranh `pageIndex` kết hợp `scrollPercent`, thay vì lưu toạ độ `scrollY` tính bằng pixel (`BR-017`). |
| `RSK-05` | Bot spam bình luận rác / link cờ bạc dưới chương truyện | Trung bình | Bắt buộc đăng nhập mới được bình luận, chỉ hiển thị text thuần (không biến link thành thẻ `<a>` bấm được), khoá tốc độ `15 giây/lần` và cho phép Admin xoá nhanh ngay trên trang đọc (`BR-019`..`BR-021`). |
