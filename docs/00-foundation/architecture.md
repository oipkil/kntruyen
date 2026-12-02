# Architecture — Kiến trúc tổng quan

> Trạng thái: **Đã chốt cho MVP (đồng bộ với `01-requirements.md`)**

## 1. Tech Stack & Thư viện được duyệt

> **Quy tắc:** Worker chỉ được cài đặt và sử dụng các thư viện trong danh sách dưới đây. Mọi thư viện ngoài danh sách này đều tính là *"thứ mới phát sinh"* (xem mục 3.3 `WORKFLOW.md`).

### 1.1 Backend (`backend/`)
- **Runtime & Framework:** Node.js (ESM) + Express 4 + TypeScript
- **Database & ORM:** PostgreSQL + Prisma (`@prisma/client`, `prisma`)
- **Bảo mật & Auth:** `helmet`, `cors`, `bcryptjs` (`@types/bcryptjs`), `jsonwebtoken` (`@types/jsonwebtoken`), `express-rate-limit`
- **Validation:** `zod`
- **Upload & Xử lý ảnh:** `multer` (`@types/multer`), `sharp` (kiểm tra magic bytes, nén `.webp`, cắt lát dọc ảnh Webtoon quá dài, lấy `width`/`height`), lưu trữ file tĩnh tại `backend/uploads/`
- **Cấu hình & Test:** `dotenv`, `tsx`, `vitest`, `supertest` (`@types/supertest`), `eslint`, `typescript-eslint`

### 1.2 Frontend (`frontend/`)
- **Core & Build:** React 19 + Vite + TypeScript
- **Styling & Icons:** Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Routing:** `react-router-dom`
- **Test & Lint:** `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `eslint`

## 2. Cấu trúc hệ thống & Luồng giao tiếp

```mermaid
flowchart LR
    subgraph Client["Frontend (React + Vite :5173)"]
        UI["Pages & Webtoon Reader"]
        LS["localStorage<br/>(Theme, Guest History, Ad Cooldown)"]
    end

    subgraph Server["Backend (Express :4000)"]
        API["REST API (/api/*)"]
        STATIC["Static Files (/uploads/*)<br/>Immutable Cache"]
        SHARP["Image Pipeline (sharp)<br/>Validate -> Slice -> WebP"]
    end

    DB[("PostgreSQL<br/>(Prisma)")]
    DISK[("Local Disk<br/>backend/uploads/")]
    VIETQR["img.vietqr.io<br/>(QR Image QuickLink)"]

    UI <-->|"JSON / JWT"| API
    UI <--> LS
    UI -->|"GET WebP Images"| STATIC
    UI -.->|"GET QR Image"| VIETQR
    API <--> DB
    API --> SHARP --> DISK
    STATIC --> DISK
```

- `frontend/` giao tiếp với `backend/` qua `/api/*` và tải ảnh tĩnh qua `/uploads/*` (được cấu hình proxy trong Vite khi chạy dev).
- File ảnh upload được phục vụ tĩnh từ `backend/uploads/` với header `Cache-Control: public, max-age=31536000, immutable` (tên file có UUID/hash chống đè cache).
- Tiến độ đọc của khách lưu ở `localStorage`; khi đăng nhập sẽ đồng bộ hai chiều qua `/api/history/sync`.

## 3. Ranh giới sở hữu thư mục theo Model (tránh xung đột khi `/swarm`)

| Khu vực thư mục | Model phụ trách | Ghi chú |
|---|---|---|
| `docs/`, `backend/prisma/`, `backend/src/types/`, `frontend/src/types/` | **Carbon** / **Neon** | Chốt schema Prisma & API types trước khi chạy song song |
| `backend/src/`, `backend/tests/` | **Neon** | Routes, middlewares, auth, image pipeline (`sharp`), business logic, API tests |
| `frontend/src/`, `frontend/tests/` | **Hydrogen** | Giao diện độc giả, khung đọc Webtoon, trang `/admin`, hooks `localStorage`, UI tests |
