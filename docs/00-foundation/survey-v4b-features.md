# Khảo sát Brownfield — Đợt V4B (Tích hợp dịch vụ ngoài)

> **Mục tiêu:** Đánh giá hiện trạng codebase sau Đợt V4A (`d65dc5d`) để thiết kế 4 tính năng tích hợp dịch vụ ngoài (`UC-27`..`UC-30`) theo nguyên tắc tương thích ngược, an toàn khi chưa điền API key thực tế (graceful fallback), và không phá vỡ 61 backend tests / 39 frontend tests hiện có.

## 1. Hiện trạng liên quan

| Khu vực | File hiện có | Ghi chú khảo sát |
|---|---|---|
| **Auth & User** | `backend/prisma/schema.prisma`, `backend/src/services/authService.ts`, `frontend/src/pages/AuthPage.tsx` | `User.passwordHash` đang bắt buộc (`String`). Chưa có `googleId`, `avatarUrl`, hay bảng `PasswordResetToken`. |
| **Lưu trữ ảnh** | `backend/src/lib/imageProcessor.ts`, `adminStoryService.ts`, `adminChapterService.ts`, `adminMonetizationService.ts` | Ảnh bìa, trang chương và banner đang ghi trực tiếp ra `UPLOAD_DIR` (`./uploads`) và trả URL `/uploads/...`. |
| **Donate & VietQR** | `SiteConfig` trong `schema.prisma`, `DonateModal.tsx` | Đã có cấu hình VietQR tĩnh (`vietqrBankId`, `vietqrAccountNo`, ...), chưa có bảng `Donation`, chưa có webhook nhận biến động số dư và chưa có bảng vinh danh. |
| **Dependencies** | `backend/package.json`, `frontend/package.json` | Chưa có `nodemailer` và `@aws-sdk/client-s3`. |

## 2. Thư viện cần bổ sung (chỉ ở `backend/`)

| Package | Mục đích | Ghi chú |
|---|---|---|
| `nodemailer` + `@types/nodemailer` | Gửi email khôi phục mật khẩu qua SMTP (`UC-28`) | Dùng `nodemailer.createTransport(...)` và hỗ trợ inject mock transport khi test |
| `@aws-sdk/client-s3` | Upload/xóa ảnh lên Cloudflare R2 qua S3-compatible API (`UC-29`) | Chỉ kích hoạt khi đủ biến môi trường `R2_*`; nếu thiếu sẽ fallback về `./uploads` |

> **Google OAuth (`UC-27`):** Backend dùng `fetch` sẵn có của Node 22 gọi `https://oauth2.googleapis.com/tokeninfo?id_token=...` (có thể inject verifier trong unit test), Frontend tải Google Identity Services (`gsi/client`) động khi có `VITE_GOOGLE_CLIENT_ID` → không cần cài thêm package nặng.

## 3. Thay đổi Schema dự kiến (`backend/prisma/schema.prisma`)

1. `User`: `passwordHash String?`, thêm `googleId String? @unique @map("google_id")`, `avatarUrl String? @map("avatar_url")`, `passwordResetTokens PasswordResetToken[]`, `donations Donation[]`.
2. Model mới `PasswordResetToken`: `id`, `userId`, `tokenHash` (`@unique`), `expiresAt`, `usedAt?`, `createdAt`.
3. Model mới `Donation`: `id`, `userId?`, `donorName`, `amount` (`Int`), `message?`, `provider` (`SEPAY | CASSO | MANUAL`), `externalTxId` (`@unique`), `createdAt`.

## 4. Bản đồ sở hữu file Đợt V4B

- **Backend (`T16` — Neon):** `backend/package.json`, `backend/.env.example`, `backend/prisma/schema.prisma`, `backend/src/lib/storage.ts`, `backend/src/lib/mailer.ts`, `backend/src/lib/imageProcessor.ts`, `backend/src/services/authService.ts`, `backend/src/services/donationService.ts`, `backend/src/routes/authRoutes.ts`, `backend/src/routes/donationRoutes.ts`, `backend/src/routes/adminRoutes.ts`, `backend/src/app.ts`, `backend/tests/v4bFeatures.test.ts`.
- **Frontend (`T17` — Hydrogen):** `frontend/.env.example`, `frontend/src/types/api.ts`, `frontend/src/services/apiClient.ts`, `frontend/src/pages/AuthPage.tsx`, `frontend/src/pages/ForgotPasswordPage.tsx`, `frontend/src/pages/ResetPasswordPage.tsx`, `frontend/src/components/DonateModal.tsx`, `frontend/src/pages/RankingPage.tsx`, `frontend/src/App.tsx`, `frontend/tests/v4bFeatures.test.tsx`.
