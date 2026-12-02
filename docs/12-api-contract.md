# 12 — API Contract, Phân quyền (RBAC) & Biến môi trường

> Tài liệu này là **hợp đồng cứng** giữa Backend (**Neon**) và Frontend (**Hydrogen**). Không bên nào được tự ý đổi đường dẫn, method, tên trường JSON hay mã lỗi khi chưa cập nhật file này.

---

## 1. Biến môi trường (`backend/.env.example`)

```dotenv
PORT=4000
NODE_ENV=development
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wedtruyen?schema=public"
JWT_SECRET="change-me-to-a-32-char-secret-in-production"
CORS_ORIGIN="http://localhost:5173"
UPLOAD_DIR="./uploads"
ADMIN_EMAIL="admin@wedtruyen.local"
ADMIN_PASSWORD="Admin@123456"
```

*(Trên `frontend/vite.config.ts`: cấu hình proxy cho cả `/api` và `/uploads` trỏ về `http://localhost:4000` khi chạy dev).*

---

## 2. Ma trận Phân quyền (RBAC)

| Nhóm API | Guest (Không token) | `USER` (Có Bearer JWT) | `ADMIN` (Có Bearer JWT `role=ADMIN`) |
|---|---|---|---|
| `GET /api/health`, `/api/config/public`, `/api/genres`, `/api/stories*` | Cho phép | Cho phép | Cho phép |
| `POST /api/auth/register`, `POST /api/auth/login` | Cho phép | Cho phép | Cho phép |
| `GET /api/auth/me` | `401` | Cho phép | Cho phép |
| `GET /api/history`, `PUT /api/history/:storyId`, `POST /api/history/sync` | `401` (dùng `localStorage`) | Cho phép (của chính mình) | Cho phép (của chính mình) |
| `GET /api/chapters/:chapterId/comments` | Cho phép | Cho phép | Cho phép |
| `POST /api/chapters/:chapterId/comments` | `401` | Cho phép (rate-limit 15s) | Cho phép (rate-limit 15s) |
| `DELETE /api/comments/:commentId` | `401` | Chỉ bình luận của mình (`403` nếu của người khác) | Cho phép xoá mọi bình luận |
| Toàn bộ `/api/admin/*` | `401` | `403` | Cho phép toàn quyền |

---

## 3. Shared Data Types (Chuẩn hoá cho `src/types/api.ts`)

```typescript
export type UserRole = 'USER' | 'ADMIN';
export type StoryStatus = 'ONGOING' | 'COMPLETED' | 'HIDDEN';
export type BannerPosition = 'HOME_TOP' | 'CHAPTER_END';

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthUserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface AuthResponseDto {
  token: string;
  user: AuthUserDto;
}

export interface GenreDto {
  id: string;
  name: string;
  slug: string;
}

export interface StorySummaryDto {
  id: string;
  title: string;
  slug: string;
  altTitle: string | null;
  author: string | null;
  coverUrl: string | null;
  status: StoryStatus;
  isFeatured: boolean;
  totalViews: number;
  lastChapterAt: string | null;
  latestChapters: Array<{
    id: string;
    chapterNumber: number;
    title: string | null;
    publishedAt: string | null;
  }>;
  genres: GenreDto[];
}

export interface StoryDetailDto extends Omit<StorySummaryDto, 'latestChapters'> {
  description: string | null;
  chapters: Array<{
    id: string;
    chapterNumber: number;
    title: string | null;
    viewCount: number;
    isPublished?: boolean; // Chỉ có mặt ở API admin
    publishedAt: string | null;
  }>;
}

export interface ChapterPageDto {
  id: string;
  pageNumber: number;
  imageUrl: string;
  width: number | null;
  height: number | null;
  isLocalUpload: boolean;
}

export interface ChapterDetailDto {
  id: string;
  story: {
    id: string;
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  chapterNumber: number;
  title: string | null;
  viewCount: number;
  publishedAt: string | null;
  prevChapterNumber: number | null;
  nextChapterNumber: number | null;
  pages: ChapterPageDto[];
}

export interface ReadingHistoryItemDto {
  storyId: string;
  story?: {
    title: string;
    slug: string;
    coverUrl: string | null;
  };
  lastChapterId: string;
  lastChapterNumber: number;
  pageIndex: number;
  scrollPercent: number;
  readChapterIds: string[];
  updatedAt: string;
}

export interface CommentDto {
  id: string;
  chapterId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    displayName: string;
    role: UserRole;
  };
}

export interface BannerDto {
  id: string;
  title: string;
  position: BannerPosition;
  imageUrl: string;
  targetUrl: string;
  width: number;
  height: number;
  sortOrder: number;
  isActive: boolean;
}

export interface PublicConfigDto {
  vietqr: {
    enabled: boolean;
    bankId: string;
    accountNo: string;
    accountName: string;
    defaultMessage: string;
    thankYouText: string;
  };
  sponsor: {
    enabled: boolean;
    urls: string[];
    cooldownMinutes: number;
  };
  banners: {
    homeTop: BannerDto[];
    chapterEnd: BannerDto[];
  };
}
```

---

## 4. Danh mục Endpoint Chi tiết

### 4.1 Auth (`/api/auth`)
1. **`POST /api/auth/register`**
   - Body: `{ email: string, password: string, displayName?: string }`
   - Response `201`: `{ data: AuthResponseDto }`
   - Errors: `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_EXISTS`, `429 TOO_MANY_REQUESTS`
2. **`POST /api/auth/login`**
   - Body: `{ email: string, password: string }`
   - Response `200`: `{ data: AuthResponseDto }`
   - Errors: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 TOO_MANY_REQUESTS`
3. **`GET /api/auth/me`** *(Bearer JWT)*
   - Response `200`: `{ data: AuthUserDto }`

### 4.2 Public Discovery & Reader (`/api/config`, `/api/genres`, `/api/stories`)
1. **`GET /api/config/public`**
   - Response `200`: `{ data: PublicConfigDto }`
2. **`GET /api/genres`**
   - Response `200`: `{ data: GenreDto[] }`
3. **`GET /api/stories`**
   - Query: `q?: string`, `genre?: string` (slug), `status?: 'ONGOING' | 'COMPLETED'`, `featured?: 'true' | 'false'`, `sort?: 'latest' | 'views' | 'newest'` (default `'latest'`), `page?: number` (default `1`), `limit?: number` (default `20`, max `50`)
   - Response `200`: `{ data: StorySummaryDto[], meta: { page: number, limit: number, total: number, totalPages: number } }`
4. **`GET /api/stories/:slug`**
   - Response `200`: `{ data: StoryDetailDto }` (chỉ gồm các chương `isPublished = true`, `chapterNumber DESC`)
   - Errors: `404 STORY_NOT_FOUND`
5. **`GET /api/stories/:slug/chapters/:chapterNumber`**
   - Query: `preload?: '1'` (nếu `preload=1` thì **không** tăng `viewCount` / `totalViews`)
   - Response `200`: `{ data: ChapterDetailDto }`
   - Errors: `404 STORY_NOT_FOUND`, `404 CHAPTER_NOT_FOUND`

### 4.3 Reading History (`/api/history` — *Bearer JWT*)
1. **`GET /api/history`**
   - Response `200`: `{ data: ReadingHistoryItemDto[] }` (sắp xếp `updatedAt DESC`, tối đa `100` mục)
2. **`PUT /api/history/:storyId`**
   - Body: `{ lastChapterId: string, pageIndex: number, scrollPercent: number, readChapterIds?: string[], updatedAt?: string }`
   - Response `200`: `{ data: ReadingHistoryItemDto }` (tự union `readChapterIds` hiện có với `lastChapterId` và `readChapterIds` gửi lên)
3. **`POST /api/history/sync`**
   - Body: `{ items: Array<{ storyId: string, lastChapterId: string, pageIndex: number, scrollPercent: number, readChapterIds: string[], updatedAt: string }> }`
   - Response `200`: `{ data: ReadingHistoryItemDto[] }` (kết quả toàn bộ lịch sử sau khi hợp nhất theo `BR-018`)

### 4.4 Comments (`/api/chapters/:chapterId/comments` & `/api/comments/:commentId`)
1. **`GET /api/chapters/:chapterId/comments`**
   - Query: `page?: number` (default `1`), `limit?: number` (default `20`, max `50`)
   - Response `200`: `{ data: CommentDto[], meta: { page: number, limit: number, total: number, hasMore: boolean } }`
2. **`POST /api/chapters/:chapterId/comments`** *(Bearer JWT)*
   - Body: `{ content: string }`
   - Response `201`: `{ data: CommentDto }`
   - Errors: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 CHAPTER_NOT_FOUND`, `429 COMMENT_RATE_LIMITED`
3. **`DELETE /api/comments/:commentId`** *(Bearer JWT — tác giả hoặc `ADMIN`)*
   - Response `200`: `{ data: { deleted: true } }`
   - Errors: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 COMMENT_NOT_FOUND`

### 4.5 Admin (`/api/admin` — *Bearer JWT `role === 'ADMIN'`*)
1. **Genres:**
   - `POST /api/admin/genres` — Body: `{ name: string }` → `201 { data: GenreDto }`
   - `PATCH /api/admin/genres/:id` — Body: `{ name: string }` → `200 { data: GenreDto }`
   - `DELETE /api/admin/genres/:id` → `200 { data: { deleted: true } }`
2. **Stories:**
   - `GET /api/admin/stories` — Query: `q?, status?, page?, limit?` (trả cả truyện `HIDDEN`) → `200 { data: StorySummaryDto[], meta }`
   - `GET /api/admin/stories/:id` → `200 { data: StoryDetailDto & { genreIds: string[] } }` (trả cả chương nháp `isPublished = false`)
   - `POST /api/admin/stories` — Body: `{ title, altTitle?, author?, description?, status?, isFeatured?, coverUrl?, genreIds?: string[] }` → `201 { data: StoryDetailDto }`
   - `PATCH /api/admin/stories/:id` — Body tương tự (partial) → `200 { data: StoryDetailDto }`
   - `POST /api/admin/stories/:id/cover` — `multipart/form-data` field `file` (1 ảnh) → nén `.webp` lưu `/uploads/covers/` → `200 { data: { coverUrl: string } }`
   - `DELETE /api/admin/stories/:id` → xoá DB + dọn file ảnh cục bộ → `200 { data: { deleted: true } }`
3. **Chapters & Pages:**
   - `GET /api/admin/chapters/:id` → `200 { data: ChapterDetailDto & { isPublished: boolean } }`
   - `POST /api/admin/stories/:storyId/chapters` — Body: `{ chapterNumber: number, title?: string, isPublished?: boolean }` (nếu tạo rỗng thì `isPublished` mặc định `false`) → `201`
   - `PATCH /api/admin/chapters/:id` — Body: `{ chapterNumber?: number, title?: string | null, isPublished?: boolean }` (chặn `EX-019` nếu bật `isPublished=true` khi `0` trang) → `200`
   - `DELETE /api/admin/chapters/:id` → xoá chương + dọn file ảnh cục bộ → `200 { data: { deleted: true } }`
   - `POST /api/admin/chapters/:id/pages/upload` — `multipart/form-data` field `files` (tối đa `100` file, kèm query/body `mode?: 'append' | 'replace'`, mặc định `'replace'`): xếp `natural sort` nếu client chưa xếp, cắt lát dọc `> 4000px` & nén `.webp` (`BR-011`) → `201 { data: ChapterPageDto[] }`
   - `PUT /api/admin/chapters/:id/pages/urls` — Body: `{ urls: string[], mode?: 'append' | 'replace' }` (dán danh sách URL ngoài) → `200 { data: ChapterPageDto[] }`
   - `PUT /api/admin/chapters/:id/pages/reorder` — Body: `{ pageIds: string[] }` (đổi thứ tự hoặc xoá bớt trang không còn trong mảng) → `200 { data: ChapterPageDto[] }`
4. **Monetization & Moderation:**
   - `GET /api/admin/config` → `200 { data: SiteConfigDto }`
   - `PUT /api/admin/config` — Body: `{ vietqrEnabled, vietqrBankId, vietqrAccountNo, vietqrAccountName, vietqrDefaultMessage, vietqrThankYouText, sponsorEnabled, sponsorUrls, cooldownMinutes }` → `200`
   - `GET /api/admin/banners` → `200 { data: BannerDto[] }`
   - `POST /api/admin/banners` — `multipart/form-data` (`file` + `title`, `position`, `targetUrl`, `sortOrder?`, `isActive?`) → `201 { data: BannerDto }`
   - `PATCH /api/admin/banners/:id` — Body: `{ title?, position?, targetUrl?, sortOrder?, isActive? }` → `200 { data: BannerDto }`
   - `DELETE /api/admin/banners/:id` → xoá DB + xoá file ảnh banner → `200 { data: { deleted: true } }`
   - `GET /api/admin/comments` — Query: `page?, limit?, q?` (danh sách bình luận mới nhất toàn web để kiểm duyệt nhanh) → `200 { data: Array<CommentDto & { storySlug: string, chapterNumber: number }>, meta }`
