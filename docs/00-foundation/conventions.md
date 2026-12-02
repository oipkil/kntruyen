# Conventions — Quy ước dự án

> Trạng thái: **Đã chốt cho MVP**

## 1. Cấu trúc thư mục chuẩn

```text
wedtruyen/
├─ backend/
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  └─ seed.ts              # Khởi tạo tài khoản ADMIN + SiteConfig mặc định
│  ├─ uploads/                # Thư mục lưu ảnh .webp (covers/, chapters/, banners/) — gitignored
│  ├─ src/
│  │  ├─ app.ts               # Khởi tạo Express, middlewares, static /uploads, routes, error handler
│  │  ├─ index.ts             # Entry point lắng nghe PORT
│  │  ├─ lib/                 # Prisma singleton, JWT helper, Vietnamese text normalizer, sharp helper
│  │  ├─ middlewares/         # authMiddleware, adminMiddleware, validateMiddleware, errorHandler, rateLimiters
│  │  ├─ routes/              # auth, stories, chapters, history, comments, config, admin
│  │  ├─ services/            # Xử lý nghiệp vụ cho từng phân hệ
│  │  └─ types/               # Shared API DTOs & Express Request augmentation
│  └─ tests/                  # Vitest + Supertest integration/unit tests
├─ frontend/
│  ├─ src/
│  │  ├─ App.tsx              # Router & ThemeProvider
│  │  ├─ components/          # Header, StoryCard, DonateModal, SponsorBanner, CommentSection...
│  │  ├─ pages/               # HomePage, SearchPage, StoryDetailPage, ChapterReaderPage, AuthPage, admin/*
│  │  ├─ hooks/               # useTheme, useReadingHistory, useSponsorCooldown, useAuth
│  │  ├─ services/            # apiClient.ts & các hàm gọi /api/*
│  │  └─ types/               # Đồng bộ kiểu dữ liệu API với backend/src/types/
│  └─ tests/                  # Vitest + React Testing Library
├─ docs/                      # Nguồn sự thật duy nhất (00-foundation + 01..12)
└─ orchestration/             # plan.md, tasks/, handoff/, scores/, scoreboard.md
```

## 2. Quy ước đặt tên
- **React Component:** `PascalCase.tsx` (ví dụ: `ChapterReaderPage.tsx`, `DonateModal.tsx`)
- **Hooks:** `useCamelCase.ts` (ví dụ: `useReadingHistory.ts`)
- **Backend modules / utils / routes:** `camelCase.ts` (ví dụ: `imageProcessor.ts`, `storyRoutes.ts`)
- **Biến & hàm:** `camelCase`
- **Type / Interface / Enum:** `PascalCase`
- **Hằng số & Key `localStorage`:** `UPPER_SNAKE_CASE` (prefix `wedtruyen_`, ví dụ `wedtruyen_theme`, `wedtruyen_guest_history`, `wedtruyen_sponsor_last_ts`, `wedtruyen_auth_token`)
- **Prisma Models:** Model `PascalCase`, trường `camelCase`, ánh xạ bảng PostgreSQL `snake_case` qua `@@map`

## 3. Chuẩn phản hồi API & Xử lý lỗi
- **Thành công:** Trả HTTP `200` / `201` với JSON trực tiếp theo đặc tả trong `docs/12-api-contract.md` (ví dụ `{ data: ... }` hoặc `{ data: [...], meta: { ... } }`).
- **Thất bại:** Mọi lỗi nghiệp vụ hoặc hệ thống đều đi qua `errorHandler` tập trung và trả JSON thống nhất:
  ```json
  {
    "error": {
      "code": "COMMENT_RATE_LIMITED",
      "message": "Bạn thao tác quá nhanh, vui lòng thử lại sau 15 giây.",
      "details": {}
    }
  }
  ```
- Không bao giờ trả stack trace ra ngoài khi `NODE_ENV=production`; không log mật khẩu hay JWT token.

## 4. Git & Commit
- **Nhánh:** `main`, `feat/<tên>`, `fix/<tên>`
- **Commit:** Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`)
