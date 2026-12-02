# Definition of Done (DoD) chung

Mọi task card (`orchestration/tasks/Txx.md`) chỉ được coi là hoàn thành khi đạt đủ các tiêu chí sau:

- [ ] Thực hiện đúng 100% các Use Case / Business Rules / Exception được giao trong task card.
- [ ] Chỉ chỉnh sửa trong phạm vi file được phép; không tự ý thêm thư viện, bảng DB, API ngoài `docs/`.
- [ ] Đã kiểm tra `docs/00-foundation/reuse-catalog.md` và tái dùng thành phần có sẵn (không tạo trùng).
- [ ] Toàn bộ test case liên quan pass thật (kèm output lệnh chạy).
- [ ] `lint`, `typecheck`, `build` sạch lỗi.
- [ ] Đã ghi đầy đủ, trung thực vào `orchestration/handoff/Txx.md`.
- [ ] Đã được Điều phối (Neon) chấm điểm `≥ 85/100` tại `orchestration/scores/Txx.md`.
