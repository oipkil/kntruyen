# WedTruyen

Dự án web truyện sử dụng React (Vite + TypeScript + Tailwind CSS) và Express (TypeScript + Prisma + PostgreSQL), phát triển theo quy trình đa agent trong [WORKFLOW.md](./WORKFLOW.md).

## Cấu trúc thư mục

- `frontend/` — React + Vite + TypeScript + Tailwind CSS
- `backend/` — Express + TypeScript + Prisma + PostgreSQL
- `docs/` — Tài liệu thiết kế, quy ước, business rules, ERD, test cases
- `orchestration/` — Kế hoạch, task card, handoff và chấm điểm

## Chạy local

### Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
