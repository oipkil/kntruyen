# 07 — State Machines (Máy trạng thái)

---

## `SM-01` — Trạng thái Truyện (`Story.status`)

```mermaid
stateDiagram-v2
    [*] --> HIDDEN : Admin tạo bản nháp
    [*] --> ONGOING : Admin tạo & công khai ngay
    HIDDEN --> ONGOING : Admin bật hiển thị (Đang ra)
    HIDDEN --> COMPLETED : Admin bật hiển thị (Hoàn thành)
    ONGOING --> COMPLETED : Admin đánh dấu Hoàn thành
    COMPLETED --> ONGOING : Admin mở lại (ra ngoại truyện)
    ONGOING --> HIDDEN : Admin ẩn truyện
    COMPLETED --> HIDDEN : Admin ẩn truyện
    HIDDEN --> [*] : Admin xóa truyện
    ONGOING --> [*] : Admin xóa truyện
    COMPLETED --> [*] : Admin xóa truyện
```

- **Quy tắc chuyển & Chuyển bị cấm:**
  - Chỉ `ADMIN` mới được phép kích hoạt mọi sự kiện chuyển trạng thái.
  - Ở trạng thái `HIDDEN`, mọi truy vấn công khai (`GET /api/stories`, `GET /api/stories/:slug`, đọc chương) đều trả về rỗng / `404 STORY_NOT_FOUND`.

---

## `SM-02` — Trạng thái Xuất bản Chương (`Chapter.isPublished`)

```mermaid
stateDiagram-v2
    [*] --> Draft : Tạo chương (isPublished = false)
    [*] --> Published : Tạo chương & xuất bản (isPublished = true)
    Draft --> Published : Admin xuất bản (cập nhật Story.lastChapterAt)
    Published --> Draft : Admin gỡ ẩn tạm để sửa ảnh
    Draft --> [*] : Admin xóa chương
    Published --> [*] : Admin xóa chương
```

- **Quy tắc chuyển & Chuyển bị cấm:**
  - Không cho phép chuyển sang `Published` (hoặc cảnh báo chặn ở API xuất bản) nếu chương đang có `0` trang ảnh (`EX-019`) để tránh độc giả bấm vào chương trắng.
  - Mỗi lần chuyển `Draft -> Published` (hoặc tạo thẳng `Published`) đều cập nhật `story.lastChapterAt = now()` (`BR-007`).

---

## `SM-03` — Trạng thái Cooldown Quảng cáo Nút bấm trên Trình duyệt (`SponsorCooldown`)

```mermaid
stateDiagram-v2
    [*] --> Disabled : sponsorEnabled == false hoặc sponsorUrls rỗng
    [*] --> Ready : sponsorEnabled == true & chưa có hoặc đã hết cooldown
    Disabled --> Ready : Admin bật cấu hình hợp lệ
    Ready --> CooldownActive : Độc giả click Đọc ngay / Chương tiếp (mở tab + lưu lastSponsorTs)
    CooldownActive --> CooldownActive : Độc giả click chuyển chương khi chưa hết X phút (KHÔNG mở tab)
    CooldownActive --> Ready : Đã trôi qua >= cooldownMinutes phút
    Ready --> Disabled : Admin tắt sponsorEnabled
    CooldownActive --> Disabled : Admin tắt sponsorEnabled
```

- **Chuyển bị cấm:**
  - Tuyệt đối cấm chuyển `Ready -> CooldownActive` (tức cấm tự mở tab quảng cáo) khi không có thao tác click của người dùng vào các nút bắt đầu/chuyển chương được quy định tại `BR-024` (ví dụ: không được tự bung quảng cáo khi cuộn trang, khi bấm `"Chương trước"`, hay khi bấm đổi chế độ Sáng/Tối).

---

## `SM-04` — Trạng thái Banner Quảng cáo (`Banner.isActive`)

```mermaid
stateDiagram-v2
    [*] --> Active : Admin tạo banner (isActive = true)
    [*] --> Inactive : Admin tạo banner tạm tắt (isActive = false)
    Active --> Inactive : Admin tắt hiển thị
    Inactive --> Active : Admin bật hiển thị
    Active --> [*] : Admin xóa banner (+ xóa file ảnh .webp)
    Inactive --> [*] : Admin xóa banner (+ xóa file ảnh .webp)
```

---

## `SM-05` — Trạng thái Lưu & Đồng bộ Lịch sử đọc phía Client

```mermaid
stateDiagram-v2
    [*] --> GuestLocal : Chưa có JWT (đọc/ghi localStorage)
    GuestLocal --> Merging : Đăng nhập / Đăng ký thành công
    Merging --> SyncedAuth : POST /api/history/sync thành công
    Merging --> SyncedAuthOfflinePending : Mất mạng lúc sync (giữ hàng đợi local)
    SyncedAuth --> SyncedAuth : Cuộn đọc -> lưu localStorage + PUT /api/history/:storyId
    SyncedAuth --> SyncedAuthOfflinePending : PUT /api/history/:storyId lỗi mạng
    SyncedAuthOfflinePending --> SyncedAuth : Có mạng lại -> POST /api/history/sync thành công
    SyncedAuth --> GuestLocal : Người dùng Đăng xuất (xoá JWT)
```
