# Reuse Catalog — Danh mục thành phần tái dùng

> Nguyên tắc: **Tái dùng trước, tạo mới sau.** Cập nhật danh mục này mỗi khi có module, util, component, API hoặc bảng DB mới được duyệt và hoàn thành.

## 1. Database Tables / Models
| Tên | Đường dẫn / Schema | Mô tả | Task tạo |
|---|---|---|---|
| `User` (`users`) | `backend/prisma/schema.prisma` | Tài khoản người dùng (`USER` / `ADMIN`), email, `password_hash`, `display_name` | T01 |
| `Genre` (`genres`) | `backend/prisma/schema.prisma` | Thể loại truyện (`name`, `slug` unique) | T01 |
| `Story` (`stories`) | `backend/prisma/schema.prisma` | Thông tin truyện (`title`, `slug`, `search_text`, `status`, `is_featured`, `total_views`, `last_chapter_at`) | T01 |
| `StoryGenre` (`story_genres`) | `backend/prisma/schema.prisma` | Bảng nối N-N giữa `stories` và `genres` (`ON DELETE CASCADE`) | T01 |
| `Chapter` (`chapters`) | `backend/prisma/schema.prisma` | Chương truyện (`story_id`, `chapter_number` Float, `is_published`, `view_count`, `published_at`) | T01 |
| `ChapterPage` (`chapter_pages`) | `backend/prisma/schema.prisma` | Trang ảnh của chương (`page_number`, `image_url`, `width`, `height`, `is_local_upload`) | T01 |
| `ReadingHistory` (`reading_histories`) | `backend/prisma/schema.prisma` | Lịch sử đọc đồng bộ theo user & truyện (`last_chapter_id`, `page_index`, `scroll_percent`, `read_chapter_ids` JSONB) | T01 |
| `Comment` (`comments`) | `backend/prisma/schema.prisma` | Bình luận phẳng theo chương (`chapter_id`, `user_id`, `content` tối đa 500 ký tự) | T01 |
| `SiteConfig` (`site_configs`) | `backend/prisma/schema.prisma` | Cấu hình singleton (`id = 1`) cho VietQR & Sponsor Cooldown | T01 |
| `Banner` (`banners`) | `backend/prisma/schema.prisma` | Banner tự host (`HOME_TOP` / `CHAPTER_END`, `width`, `height`, `sort_order`, `is_active`) | T01 |
| Enums (`UserRole`, `StoryStatus`, `BannerPosition`) | `backend/prisma/schema.prisma` | Enum phân quyền, trạng thái truyện (`ONGOING`/`COMPLETED`/`HIDDEN`) và vị trí banner | T01 |

## 2. API Endpoints / Services
| Endpoint / Service | Đường dẫn | Mô tả | Task tạo |
|---|---|---|---|
| `GET /api/health` | `backend/src/app.ts` | Health check server | T00 |
| `authService` & `authRoutes` (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) | `backend/src/services/authService.ts`, `backend/src/routes/authRoutes.ts` | Đăng ký, đăng nhập (rate-limited), lấy hồ sơ user hiện tại | T03 |
| `publicService` & `publicRoutes` (`GET /api/config/public`, `GET /api/genres`, `GET /api/stories`, `GET /api/stories/:slug`, `GET /api/stories/:slug/chapters/:chapterNumber`) | `backend/src/services/publicService.ts`, `backend/src/routes/publicRoutes.ts` | Cấu hình công khai, danh sách thể loại, tìm kiếm/lọc truyện công khai, chi tiết truyện & đọc chương (dedup view 10p, `?preload=1`) | T03 |
| `historyService` & `historyRoutes` (`GET /api/history`, `PUT /api/history/:storyId`, `POST /api/history/sync`) | `backend/src/services/historyService.ts`, `backend/src/routes/historyRoutes.ts` | Lấy, cập nhật và đồng bộ lịch sử đọc tối đa 100 truyện trong transaction | T03 |
| `commentService` & `commentRoutes` (`GET/POST /api/chapters/:chapterId/comments`, `DELETE /api/comments/:commentId`) | `backend/src/services/commentService.ts`, `backend/src/routes/commentRoutes.ts` | Đọc bình luận công khai, gửi bình luận (rate limit 15s/user), xoá bình luận (chính chủ hoặc ADMIN) | T03 |
| `adminStoryService` & `adminRoutes` (`/api/admin/genres*`, `/api/admin/stories*`, `POST /api/admin/stories/:id/cover`) | `backend/src/services/adminStoryService.ts`, `backend/src/routes/adminRoutes.ts` | CRUD Thể loại & Truyện (gồm `HIDDEN`), upload & nén ảnh bìa `.webp`, dọn file cục bộ | T05 |
| `adminChapterService` & `adminRoutes` (`/api/admin/stories/:storyId/chapters`, `/api/admin/chapters/:id*`, `.../pages/upload`, `.../pages/urls`, `.../pages/reorder`) | `backend/src/services/adminChapterService.ts`, `backend/src/routes/adminRoutes.ts` | CRUD Chương, upload nhiều ảnh cắt lát `.webp`, dán URL ngoài, sắp xếp lại trang ảnh | T05 |
| `adminMonetizationService` & `adminRoutes` (`GET/PUT /api/admin/config`, `/api/admin/banners*`, `GET /api/admin/comments`) | `backend/src/services/adminMonetizationService.ts`, `backend/src/routes/adminRoutes.ts` | Cấu hình VietQR/Sponsor, CRUD Banner (nén `.webp`), danh sách kiểm duyệt bình luận toàn web | T05 |
| `apiClient` (`apiRequest`, `apiClient`, `ApiError`, `getStoredAuthToken`, `setStoredAuthToken`) | `frontend/src/services/apiClient.ts` | HTTP client frontend tự gắn Bearer token, hỗ trợ `FormData`, phát `wedtruyen:unauthorized` khi `401` | T02 |

## 3. Shared Utils / Helpers / Types
| Tên | Đường dẫn | Mô tả | Task tạo |
|---|---|---|---|
| `prisma` | `backend/src/lib/prisma.ts` | PrismaClient singleton | T01 |
| `normalizeVietnamese`, `slugify`, `buildSearchText`, `naturalCompare`, `naturalSort` | `backend/src/lib/text.ts` | Chuẩn hoá tiếng Việt không dấu, sinh slug, tạo `searchText` và natural sort tên file | T01 |
| `signToken`, `verifyToken` | `backend/src/lib/jwt.ts` | Ký & xác thực JWT (hạn 7 ngày) | T01 |
| `validateImageBuffer`, `computeSliceRanges`, `processChapterImage`, `processChapterImages`, `processCoverImage`, `processBannerImage`, `deleteLocalFiles`, `createSingleImageUpload`, `createChapterPagesUpload` | `backend/src/lib/imageProcessor.ts` | Kiểm tra magic bytes, resize & cắt lát dọc WebP (`4000px`), dọn file an toàn, cấu hình Multer | T01 |
| `optionalAuth`, `requireAuth`, `requireAdmin` | `backend/src/middlewares/auth.ts` | Middleware xác thực JWT & phân quyền `ADMIN` | T01 |
| `AppError`, `errorHandler` | `backend/src/middlewares/errorHandler.ts` | Chuẩn hoá lỗi `{ error: { code, message, details? } }` cho `AppError`, `ZodError`, `MulterError` | T01 |
| `createAuthRateLimiter`, `authRateLimiter` | `backend/src/middlewares/rateLimiters.ts` | Giới hạn tần suất request đăng nhập/đăng ký (10 req / 15 phút) | T01 |
| Backend Shared DTOs (`ApiErrorResponse`, `AuthUserDto`, `StorySummaryDto`, ...) | `backend/src/types/api.ts` | Shared DTOs & Express `Request.user` augmentation | T01 |
| Frontend Shared DTOs (`UserRole`, `StoryStatus`, `BannerPosition`, `StoryDetailDto`, ...) | `frontend/src/types/api.ts` | Shared DTOs phía frontend khớp `docs/12-api-contract.md` | T02 |
| `ThemeProvider`, `useTheme` | `frontend/src/hooks/useTheme.tsx` | Quản lý theme `system`/`light`/`dark` (`wedtruyen_theme`, class `.dark`) | T02 |
| `AuthProvider`, `useAuth` | `frontend/src/hooks/useAuth.tsx` | Quản lý phiên đăng nhập (`login`, `register`, `logout`, `refreshUser`) | T02 |
| `ReadingHistoryProvider`, `useReadingHistory` | `frontend/src/hooks/useReadingHistory.tsx` | Lưu lịch sử đọc `localStorage` (`wedtruyen_guest_history`, tối đa 100 truyện, debounce 2000ms) & đồng bộ `/api/history/sync` | T02 |
| `useSponsorCooldown` | `frontend/src/hooks/useSponsorCooldown.ts` | Xoay vòng round-robin sponsor URL theo `cooldownMinutes` và bọc `try/catch` popup | T02 |
| `PublicConfigProvider`, `usePublicConfig` | `frontend/src/hooks/usePublicConfig.tsx` | Tải & cache cấu hình công khai `GET /api/config/public` kèm fallback mặc định | T04 |

## 4. UI Components
| Tên | Đường dẫn | Mô tả | Task tạo |
|---|---|---|---|
| `Header` | `frontend/src/components/Header.tsx` | Header responsive: logo, thanh tìm kiếm, nút đổi theme, điều hướng Auth/Admin, menu di động | T02 |
| `Layout` | `frontend/src/components/Layout.tsx` | Shell layout gồm `Header`, `Outlet`, footer hỗ trợ dark mode | T02 |
| `PromoBannerSlot` | `frontend/src/components/PromoBannerSlot.tsx` | Slot banner tự host (`HOME_TOP`, `CHAPTER_END`), class trung tính chống adblock, giữ khung Zero-CLS | T04 |
| `StoryCard` | `frontend/src/components/StoryCard.tsx` | Thẻ hiển thị truyện responsive (ảnh bìa 3:4, trạng thái, huy hiệu Hot, lượt xem, chương mới nhất) | T04 |
| `DonateModal` | `frontend/src/components/DonateModal.tsx` | Modal VietQR QuickLink (chọn mức, lời nhắn không dấu <= 50 ký tự, copy STK/nội dung, fallback khi QR lỗi) | T04 |
| `CommentSection` | `frontend/src/components/CommentSection.tsx` | Khu vực bình luận phẳng 1 cấp, phân trang 20 mục, chống XSS, xử lý rate limit 429 & nút xoá | T04 |
| Reader Pages (`HomePage`, `SearchPage`, `StoryDetailPage`, `ChapterReaderPage`, `AuthPage`, `NotFoundPage`) | `frontend/src/pages/*.tsx` | Các trang trải nghiệm độc giả: trang chủ, tìm kiếm không dấu, chi tiết truyện, khung đọc Webtoon, đăng nhập/đăng ký, 404 | T04 |
| Admin CMS Pages (`AdminLayout`, `AdminStoriesPage`, `AdminChaptersPage`, `AdminGenresPage`, `AdminMonetizationPage`, `AdminCommentsPage`) | `frontend/src/pages/admin/*.tsx` | Giao diện quản trị `/admin/*`: guard ADMIN, CRUD thể loại/truyện/chương, natural sort upload/URL/reorder trang ảnh, VietQR/Banner, kiểm duyệt bình luận | T06 |
