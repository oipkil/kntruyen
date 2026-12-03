# Đặc tả Delta — Đợt V4B (`UC-27`..`UC-30`)

> Tài liệu bổ sung cho hệ thống WedTruyen (sau Đợt V4A), định nghĩa chi tiết các tích hợp dịch vụ ngoài: Google OAuth, Quên mật khẩu SMTP, Cloudflare R2 Storage, và Webhook Donate tự động + Bảng vinh danh.

## 1. Use Cases (`UC-27`..`UC-30`)

| Mã | Tên Use Case | Mô tả ngắn |
|---|---|---|
| `UC-27` | Đăng nhập bằng Google | Người dùng bấm "Đăng nhập bằng Google" trên `/login`, gửi `idToken` về `POST /api/auth/google`; hệ thống xác thực token, tự tạo tài khoản mới hoặc liên kết email sẵn có và cấp JWT 7 ngày. |
| `UC-28` | Quên mật khẩu qua Email SMTP | Người dùng yêu cầu đặt lại mật khẩu tại `/forgot-password` (`POST /api/auth/forgot-password`), nhận email chứa token có hiệu lực 15 phút, và đặt mật khẩu mới tại `/reset-password` (`POST /api/auth/reset-password`). |
| `UC-29` | Lưu trữ ảnh trên Cloudflare R2 | Khi cấu hình đủ `R2_*`, ảnh bìa, trang chương và banner được upload lên Cloudflare R2 qua S3 API; nếu thiếu cấu hình R2, tự động fallback về local `./uploads`. |
| `UC-30` | Webhook Donate tự động & Vinh danh | `POST /api/webhooks/donate` nhận biến động số dư từ SePay/Casso (xác thực secret), lưu bảng `donations` chống trùng `externalTxId`; `GET /api/donations/leaderboard` hiển thị Top Donate trên giao diện. |

## 2. Business Rules (`BR-045`..`BR-050`)

- **`BR-045` (Google OAuth an toàn):** `POST /api/auth/google` chỉ chấp nhận token có `email_verified === true`; nếu `GOOGLE_CLIENT_ID` được cấu hình, bắt buộc `aud === GOOGLE_CLIENT_ID`. Tài khoản tạo qua Google có `passwordHash = null` và không thể đăng nhập bằng mật khẩu cho đến khi đặt mật khẩu qua flow reset.
- **`BR-046` (Quên mật khẩu không lộ email):** `POST /api/auth/forgot-password` luôn trả `200 OK` với thông báo chung dù email có tồn tại hay không. Token reset là chuỗi ngẫu nhiên 32-byte, chỉ lưu SHA-256 `tokenHash` trong DB, hết hạn sau 15 phút và chỉ dùng được 1 lần (`usedAt`).
- **`BR-047` (Fallback R2 → Local Disk):** Hệ thống kiểm tra đủ 5 biến `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`. Nếu thiếu bất kỳ biến nào, `storage.ts` tự động lưu/xóa file tại `UPLOAD_DIR` (`/uploads/...`) mà không làm gián đoạn upload.
- **`BR-048` (Xác thực Webhook Donate):** `POST /api/webhooks/donate` bắt buộc kiểm tra secret qua `Authorization: Apikey <secret>` hoặc `x-webhook-secret` / `secure-token` khớp với `DONATE_WEBHOOK_SECRET` bằng `crypto.timingSafeEqual` (trả `401` nếu thiếu hoặc sai, `503` nếu server chưa cấu hình `DONATE_WEBHOOK_SECRET`).
- **`BR-049` (Idempotency Webhook):** Mỗi giao dịch donate phải có `externalTxId` duy nhất (`@unique`); nếu webhook gửi lại cùng `externalTxId`, hệ thống trả `200 OK` (`duplicate: true`) và không cộng dồn lại.
- **`BR-050` (Bảng vinh danh công khai):** `GET /api/donations/leaderboard` tổng hợp top 10 người ủng hộ theo tổng số tiền (`amount > 0`) và 10 giao dịch gần nhất.

## 3. Hợp đồng API Đợt V4B

| Method & Path | Auth | Mô tả |
|---|---|---|
| `POST /api/auth/google` | Public | Body `{ idToken }` → trả `{ data: { token, user } }` |
| `POST /api/auth/forgot-password` | Public | Body `{ email }` → gửi email reset nếu hợp lệ, luôn trả `200` |
| `POST /api/auth/reset-password` | Public | Body `{ token, newPassword }` → đổi mật khẩu và vô hiệu hóa token |
| `POST /api/webhooks/donate` | Webhook Secret | Nhận payload SePay/Casso, lưu `Donation` idempotent |
| `GET /api/donations/leaderboard` | Public | Trả `{ data: { topDonors, recentDonations } }` |
| `GET /api/admin/donations` | `ADMIN` | Danh sách lịch sử donate phân trang |
| `POST /api/admin/donations` | `ADMIN` | Ghi nhận donate thủ công (`provider: 'MANUAL'`) |

## 4. Test Cases (`TC-060`..`TC-066`)

- **`TC-060` (Backend):** `POST /api/auth/google` tạo mới user hoặc liên kết user cũ khi token hợp lệ; từ chối token chưa verify email (`401`).
- **`TC-061` (Backend):** `POST /api/auth/forgot-password` tạo `PasswordResetToken` (hash) và gọi mailer; `POST /api/auth/reset-password` đổi được mật khẩu và từ chối tái sử dụng token (`400`).
- **`TC-062` (Backend):** `storage.ts` tự fallback về local disk khi thiếu env R2 và gọi `S3Client` khi có cấu hình R2 (mock).
- **`TC-063` (Backend):** `POST /api/webhooks/donate` từ chối secret sai (`401`), lưu giao dịch hợp lệ (`200`), và chống trùng khi gửi lại cùng `externalTxId` (`duplicate: true`).
- **`TC-064` (Backend):** `GET /api/donations/leaderboard` trả đúng thứ hạng tổng tiền và giao dịch gần nhất.
- **`TC-065` (Frontend):** `ForgotPasswordPage` và `ResetPasswordPage` submit đúng API và hiển thị thông báo rõ ràng.
- **`TC-066` (Frontend):** `DonateModal` / `RankingPage` hiển thị bảng vinh danh Top Donate khi có dữ liệu từ API.
