# KNTruyen — Nền tảng đọc Webtoon & Manga trực tuyến

Ứng dụng web đọc truyện tranh trực tuyến full-stack (React + Vite + TypeScript + Tailwind CSS & Node.js + Express + Prisma + PostgreSQL), hỗ trợ giao diện Sáng/Tối Obsidian-Violet & Emerald thích ứng cả Laptop lẫn Điện thoại.

## Tính năng chính

- **Trải nghiệm đọc truyện mượt mà:**
  - 2 chế độ đọc **Cuộn dọc (Webtoon)** & **Lật trang ngang (Manga)**, tùy chỉnh độ rộng khung đọc (`600px` / `800px` / `1000px` / `100%`), và **Tự động cuộn** 3 tốc độ (lưu cấu hình vào `localStorage`).
  - Tự động lưu lịch sử đọc & tiến độ theo chương (hỗ trợ cả khách vãng lai lẫn đồng bộ tài khoản).
- **Khám phá & Tìm kiếm nâng cao:**
  - **Spotlight Coverflow Carousel** lướt cảm ứng mượt mà theo ngón tay/chuột.
  - Tìm kiếm không dấu tiếng Việt, **lọc đa thể loại đồng thời (AND logic)**, lọc trạng thái và sắp xếp mới nhất / lượt xem.
  - Bảng xếp hạng **Top Ngày / Tuần / Tháng**, gợi ý **Truyện tương tự**, và **Tủ truyện + Lịch sử đọc**.
- **Cộng đồng & Tương tác:**
  - Bình luận lồng 1 cấp (trả lời + thích bình luận), đánh giá sao, thông báo chương mới theo dõi, báo lỗi chương hỏng.
- **Tài khoản & Tích hợp mở rộng:**
  - Đăng ký/Đăng nhập JWT, **Google OAuth**, **Quên/Đặt lại mật khẩu qua Email SMTP**, lưu trữ ảnh **Cloudflare R2** (tự fallback về local `./uploads`).
  - Hỗ trợ **VietQR Donate**, **Webhook SePay/Casso** & **Bảng vinh danh Top Ủng Hộ**.
- **Quản trị & Nhóm dịch (`ADMIN` / `TRANSLATOR`):**
  - CMS quản lý truyện, upload ảnh chương nén & cắt WebP tự động (`sharp`), quản lý thể loại, bình luận, báo lỗi, người dùng (`USER ↔ TRANSLATOR`), banner và dashboard thống kê.

## Công nghệ sử dụng

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router v7, Lucide Icons, Vitest + Testing Library.
- **Backend:** Express, TypeScript, Prisma ORM, PostgreSQL 16, Sharp, Multer, JWT, Zod, Nodemailer, AWS SDK S3 (Cloudflare R2), Vitest + Supertest.

## Cấu trúc thư mục

- `frontend/` — Giao diện React + Vite + Tailwind CSS
- `backend/` — REST API Express + TypeScript + Prisma + PostgreSQL
- `docs/` — Đặc tả tính năng, quy ước, business rules, ERD, test cases
- `orchestration/` — Kế hoạch triển khai, task cards, handoff & báo cáo chấm điểm

## Hướng dẫn chạy Local

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```
*(API chạy mặc định tại `http://localhost:4000`)*

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
*(Web chạy mặc định tại `http://localhost:5173`)*
