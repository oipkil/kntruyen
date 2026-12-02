# Coding Rules — Quy tắc lập trình áp dụng cho WedTruyen

> Trạng thái: **Đã chốt cho MVP**

| Mã | Quy tắc | Áp dụng? | Lý do chọn / không chọn |
|---|---|---|---|
| CR-01 | **Strict TypeScript (`strict: true`, không dùng `any` bừa bãi)** | Có | Giữ hợp đồng dữ liệu chặt chẽ giữa Neon (`backend/`) và Hydrogen (`frontend/`). |
| CR-02 | **Boundary Validation bằng `zod`** | Có | Mọi request body/query/params vào Express API phải qua schema `zod` trước khi tới service. |
| CR-03 | **Single Responsibility & Tách `app.ts` / `services/`** | Có | Giúp viết test Supertest độc lập không cần mở port thật, dễ tách task card nhỏ. |
| CR-04 | **DRY & Tái dùng trước (`reuse-catalog.md`)** | Có | Tránh viết lặp logic bỏ dấu tiếng Việt, lấy JWT user, xử lý ảnh `sharp`, hay format thời gian. |
| CR-05 | **Zero-CLS Image Rendering** | Có | Mọi thẻ `<img>` trong khung đọc và banner có `width`/`height` bắt buộc đặt `width`, `height` hoặc `aspect-ratio` để trình duyệt giữ chỗ trước khi tải ảnh. |
| CR-06 | **Plain-text Comment Rendering (Chống XSS)** | Có | Tuyệt đối không dùng `dangerouslySetInnerHTML` cho bình luận hay dữ liệu người dùng nhập. |
| CR-07 | **An toàn File Upload (Magic bytes + UUID filename)** | Có | Đọc metadata bằng `sharp` để xác nhận file là ảnh thật; đổi tên lưu trên đĩa bằng UUID + `.webp`, không bao giờ nối trực tiếp tên file gốc của client vào đường dẫn ổ cứng (chống Path Traversal). |
| CR-08 | **Database Transaction (`prisma.$transaction`)** | Có | Bắt buộc dùng khi lưu danh sách trang ảnh chương, cập nhật `lastChapterAt` của truyện, hoặc hợp nhất lịch sử đọc khi đăng nhập. |
| CR-09 | **CQRS / Event Sourcing / Microservices** | **Không** | Quá nặng so với quy mô MVP monolith `frontend/` + `backend/`; kiến trúc phân lớp chuẩn (Route → Service → Prisma) là đủ gọn và nhanh. |
