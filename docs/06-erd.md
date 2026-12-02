# 06 — Entity-Relationship Diagram (ERD & Thiết kế Cơ sở dữ liệu)

> Áp dụng cho PostgreSQL + Prisma (`backend/prisma/schema.prisma`). Tuân thủ quy ước Model `PascalCase` trong Prisma và ánh xạ bảng/cột `snake_case` trong PostgreSQL.

---

## 1. Sơ đồ Quan hệ Thực thể (Mermaid ERD)

```mermaid
erDiagram
    USERS ||--o{ READING_HISTORIES : "syncs"
    USERS ||--o{ COMMENTS : "writes"
    STORIES ||--o{ STORY_GENRES : "tagged_with"
    GENRES ||--o{ STORY_GENRES : "categorizes"
    STORIES ||--o{ CHAPTERS : "contains"
    STORIES ||--o{ READING_HISTORIES : "tracked_in"
    CHAPTERS ||--o{ CHAPTER_PAGES : "has_pages"
    CHAPTERS ||--o{ COMMENTS : "has_comments"
    CHAPTERS ||--o{ READING_HISTORIES : "last_read_chapter"

    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar display_name
        enum role "USER | ADMIN"
        timestamptz created_at
        timestamptz updated_at
    }

    GENRES {
        uuid id PK
        varchar name UK
        varchar slug UK
        timestamptz created_at
    }

    STORIES {
        uuid id PK
        varchar title
        varchar slug UK
        varchar alt_title
        varchar author
        text description
        varchar cover_url
        text search_text "Lowercase unaccented title + alt_title + author"
        enum status "ONGOING | COMPLETED | HIDDEN"
        boolean is_featured
        int total_views
        timestamptz last_chapter_at
        timestamptz created_at
        timestamptz updated_at
    }

    STORY_GENRES {
        uuid story_id PK, FK
        uuid genre_id PK, FK
    }

    CHAPTERS {
        uuid id PK
        uuid story_id FK
        float chapter_number "Unique per story_id"
        varchar title
        boolean is_published
        int view_count
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    CHAPTER_PAGES {
        uuid id PK
        uuid chapter_id FK
        int page_number "1-based sequential order"
        varchar image_url
        int width "Nullable for external URLs"
        int height "Nullable for external URLs"
        boolean is_local_upload
        timestamptz created_at
    }

    READING_HISTORIES {
        uuid id PK
        uuid user_id FK
        uuid story_id FK
        uuid last_chapter_id FK
        int page_index
        float scroll_percent
        jsonb read_chapter_ids "Array of read chapter UUIDs"
        timestamptz updated_at
    }

    COMMENTS {
        uuid id PK
        uuid chapter_id FK
        uuid user_id FK
        varchar content "1..500 plain text"
        timestamptz created_at
    }

    SITE_CONFIGS {
        int id PK "Singleton id = 1"
        boolean vietqr_enabled
        varchar vietqr_bank_id
        varchar vietqr_account_no
        varchar vietqr_account_name
        varchar vietqr_default_message
        varchar vietqr_thank_you_text
        boolean sponsor_enabled
        jsonb sponsor_urls "Array of URL strings"
        int cooldown_minutes
        timestamptz updated_at
    }

    BANNERS {
        uuid id PK
        varchar title
        enum position "HOME_TOP | CHAPTER_END"
        varchar image_url
        varchar target_url
        int width
        int height
        int sort_order
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 2. Đặc tả chi tiết Bảng, Ràng buộc & Index

### 2.1 Enum Types
- `UserRole`: `'USER' | 'ADMIN'`
- `StoryStatus`: `'ONGOING' | 'COMPLETED' | 'HIDDEN'`
- `BannerPosition`: `'HOME_TOP' | 'CHAPTER_END'`

### 2.2 Các bảng chính

| Bảng PostgreSQL | Khóa chính | Ràng buộc Unique | Khóa ngoại & Quy tắc xóa (`ON DELETE`) | Index bắt buộc |
|---|---|---|---|---|
| `users` | `id` (UUID) | `UNIQUE(email)` | — | `email` (unique) |
| `genres` | `id` (UUID) | `UNIQUE(name)`, `UNIQUE(slug)` | — | `slug` (unique) |
| `stories` | `id` (UUID) | `UNIQUE(slug)` | — | `(status, last_chapter_at DESC)`, `(status, total_views DESC)`, `(status, is_featured)`, `search_text` |
| `story_genres` | `(story_id, genre_id)` | PK kết hợp | `story_id -> stories(id) ON DELETE CASCADE`<br/>`genre_id -> genres(id) ON DELETE CASCADE` | `(genre_id, story_id)` |
| `chapters` | `id` (UUID) | `UNIQUE(story_id, chapter_number)` | `story_id -> stories(id) ON DELETE CASCADE` | `(story_id, is_published, chapter_number DESC)` |
| `chapter_pages` | `id` (UUID) | `UNIQUE(chapter_id, page_number)` | `chapter_id -> chapters(id) ON DELETE CASCADE` | `(chapter_id, page_number ASC)` |
| `reading_histories` | `id` (UUID) | `UNIQUE(user_id, story_id)` | `user_id -> users(id) ON DELETE CASCADE`<br/>`story_id -> stories(id) ON DELETE CASCADE`<br/>`last_chapter_id -> chapters(id) ON DELETE CASCADE` | `(user_id, updated_at DESC)` |
| `comments` | `id` (UUID) | — | `chapter_id -> chapters(id) ON DELETE CASCADE`<br/>`user_id -> users(id) ON DELETE CASCADE` | `(chapter_id, created_at DESC)`, `(user_id, created_at DESC)` |
| `site_configs` | `id` (`Int`, luôn `= 1`) | Singleton (`id = 1`) | — | — |
| `banners` | `id` (UUID) | — | — | `(position, is_active, sort_order ASC)` |

---

## 3. Quy tắc Xóa & Dọn file vật lý (`backend/uploads/`)

1. **Xóa cứng (`Hard Delete` có kiểm soát):** Bản MVP không yêu cầu thùng rác khôi phục, dùng `ON DELETE CASCADE` để tránh dữ liệu mồ côi.
2. **Đồng bộ xóa file trên đĩa cứng:**
   - Khi Admin **xóa Trang ảnh / thay mới toàn bộ trang chương / xóa Chương / xóa Truyện / xóa Banner / thay Ảnh bìa mới**: Service phải thu thập danh sách các đường dẫn file cục bộ (`isLocalUpload = true` hoặc bắt đầu bằng `/uploads/`) bị thay thế/xóa, thực hiện xóa DB trước, sau đó gọi xóa file tương ứng trong `backend/uploads/` (bỏ qua lỗi `ENOENT` nếu file đã mất để không làm gãy request).
3. **Seed mặc định (`backend/prisma/seed.ts`):**
   - Tạo/upsert bản ghi `site_configs` với `id = 1` (`vietqrEnabled = false`, `sponsorEnabled = false`, `sponsorUrls = []`, `cooldownMinutes = 30`).
   - Tạo/upsert tài khoản `ADMIN` từ `process.env.ADMIN_EMAIL` (mặc định dev: `admin@wedtruyen.local`) và `process.env.ADMIN_PASSWORD` (mặc định dev: `Admin@123456`).
