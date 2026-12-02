# 05 — Flows (Sơ đồ luồng xử lý chức năng)

---

## `FL-01` — Luồng Trang chủ, Tìm kiếm không dấu & Chọn truyện (`UC-01`, `UC-02`, `UC-03`)

```mermaid
sequenceDiagram
    actor Reader as Độc giả
    participant FE as Frontend (React)
    participant LS as localStorage
    participant API as Backend API
    participant DB as PostgreSQL

    Reader->>FE: Mở Trang chủ (/)
    FE->>LS: Đọc theme & lịch sử đọc local
    par Tải dữ liệu Trang chủ
        FE->>API: GET /api/config/public
        API->>DB: Lấy SiteConfig + Banner (HOME_TOP)
        API-->>FE: Cấu hình VietQR, Sponsor, Banners
    and
        FE->>API: GET /api/stories?featured=true & GET /api/stories?sort=latest
        API->>DB: Truy vấn truyện công khai (status != HIDDEN)
        API-->>FE: Danh sách truyện nổi bật & mới cập nhật
    and
        opt Đã đăng nhập (có JWT)
            FE->>API: GET /api/history
            API->>DB: Lấy ReadingHistory theo userId
            API-->>FE: Danh sách lịch sử đọc
        end
    end
    FE-->>Reader: Hiển thị Kệ "Đọc tiếp" + Banner + Danh sách truyện

    Reader->>FE: Nhập từ khoá không dấu (vd: "tho san") + chọn Thể loại
    Note over FE: Debounce 300ms
    FE->>API: GET /api/stories?q=tho+san&genre=action
    API->>API: Chuẩn hoá q -> "tho san" (BR-005)
    API->>DB: WHERE status != 'HIDDEN' AND search_text LIKE '%tho san%'
    DB-->>API: Danh sách truyện khớp
    API-->>FE: Kết quả tìm kiếm + meta phân trang
    FE-->>Reader: Cập nhật lưới truyện
```

---

## `FL-02` — Luồng Đọc chương Webtoon, Tự lưu tiến độ & Preload chương kế (`UC-04`, `UC-05`)

```mermaid
sequenceDiagram
    actor Reader as Độc giả
    participant FE as Webtoon Reader (FE)
    participant LS as localStorage
    participant API as Backend API
    participant Disk as Static /uploads

    Reader->>FE: Mở /stories/:slug/chapters/:chapterNumber
    FE->>API: GET /api/stories/:slug/chapters/:chapterNumber
    API->>API: Kiểm tra cửa sổ chống F5 10 phút (BR-008)
    API-->>FE: Metadata chương + Mảng pages (url, width, height) + prev/next
    FE->>FE: Dựng khung ảnh giữ chỗ aspect-ratio (CLS = 0)
    FE->>Disk: Tải eager 3 ảnh đầu, lazy các ảnh sau (.webp)
    opt Đang mở chương trùng lastChapterId đã lưu
        FE->>FE: Cuộn mượt tới ảnh thứ pageIndex (BR-017)
    end

    loop Trong khi độc giả cuộn đọc
        Reader->>FE: Cuộn dọc qua các khung tranh
        Note over FE: Debounce 2000ms (BR-016)
        FE->>LS: Lưu { lastChapterId, pageIndex, scrollPercent, readChapterIds, updatedAt }
        opt Đã đăng nhập
            FE->>API: PUT /api/history/:storyId
            API-->>FE: 200 OK
        end
        opt Cuộn >= 70% chương & có nextChapterNumber (chạy 1 lần)
            FE->>API: GET /api/stories/:slug/chapters/:nextChapterNumber?preload=1
            API-->>FE: Danh sách pages chương kế (không tăng viewCount)
            FE->>Disk: Preload ngầm 3 ảnh đầu chương kế (BR-014)
        end
    end
```

---

## `FL-03` — Luồng Đăng nhập / Đăng ký & Hợp nhất Lịch sử đọc (`UC-06`)

```mermaid
flowchart TD
    A["Khách đang đọc bằng localStorage"] --> B["Gửi form Đăng nhập / Đăng ký"]
    B --> C{"Thông tin hợp lệ?"}
    C -- Không --> D["Trả lỗi 400 / 401 / 409 / 429"]
    C -- Có --> E["Backend cấp JWT (7 ngày)"]
    E --> F{"localStorage có lịch sử đọc?"}
    F -- Không --> G["Gọi GET /api/history nạp về máy"]
    F -- Có --> H["Gọi POST /api/history/sync gửi mảng local"]
    H --> I["Với mỗi storyId trong transaction"]
    I --> J{"Truyện đã có trong DB user?"}
    J -- Chưa --> K["Tạo bản ghi ReadingHistory mới từ local"]
    J -- Rồi --> L{"local.updatedAt > db.updatedAt?"}
    L -- Đúng --> M["Lấy chapterId + pageIndex + scrollPercent của local;<br/>readChapterIds = Union(local, db)"]
    L -- Sai --> N["Giữ chapterId + pageIndex + scrollPercent của DB;<br/>readChapterIds = Union(local, db)"]
    K --> O["Trả về toàn bộ lịch sử đã hợp nhất"]
    M --> O
    N --> O
    G --> O
    O --> P["Đồng bộ xong giữa Điện thoại & Laptop"]
```

---

## `FL-04` — Luồng Gửi & Xoá Bình luận dưới chương (`UC-07`)

```mermaid
flowchart TD
    A["Người dùng bấm Gửi bình luận"] --> B{"Đã đăng nhập JWT?"}
    B -- Chưa --> C["401 UNAUTHORIZED (Yêu cầu đăng nhập)"]
    B -- Rồi --> D{"1 <= trim(content).length <= 500?"}
    D -- Không --> E["400 VALIDATION_ERROR"]
    D -- Đúng --> F{"Cách bình luận trước >= 15 giây?"}
    F -- Không --> G["429 COMMENT_RATE_LIMITED"]
    F -- Đúng --> H["Lưu text thuần vào bảng comments"]
    H --> I["Trả 201 Created -> Gắn lên đầu danh sách (escaped text)"]
```

---

## `FL-05` — Luồng Quảng cáo Nút bấm Cooldown & VietQR Donate (`UC-08`, `UC-09`)

```mermaid
flowchart TD
    subgraph Sponsor["Khi bấm nút Đọc ngay / Đọc tiếp / Chương tiếp"]
        S1["Người dùng click nút hành động"] --> S2{"sponsorEnabled == true<br/>và sponsorUrls không rỗng?"}
        S2 -- Không --> S6["Chuyển sang chương đích bình thường"]
        S2 -- Có --> S3{"now - lastSponsorTs >= cooldownMinutes * 60s?"}
        S3 -- Không --> S6
        S3 -- Có --> S4["Lấy URL kế tiếp (round-robin)<br/>Gọi window.open(url, '_blank', 'noopener,noreferrer')"]
        S4 --> S5["Ghi lastSponsorTs = now vào localStorage"]
        S5 --> S6
    end

    subgraph Donate["Khi bấm nút Ủng hộ (VietQR)"]
        D1["Mở DonateModal"] --> D2["Chọn mệnh giá (10k/20k/50k/Tuỳ tâm) + Lời nhắn"]
        D2 --> D3["Chuẩn hoá lời nhắn không dấu <= 50 ký tự"]
        D3 --> D4["Sinh URL ảnh VietQR QuickLink + Nút Copy STK"]
    end
```

---

## `FL-06` — Luồng Admin Upload nhiều ảnh chương & Tự cắt lát WebP (`UC-11`)

```mermaid
flowchart TD
    A["Admin kéo-thả N file ảnh vào chương"] --> B["Frontend xếp mặc định theo Natural Sort tên file<br/>(cho phép kéo đổi thứ tự)"]
    B --> C["Gửi multipart/form-data lên POST /api/admin/chapters/:id/pages/upload"]
    C --> D{"role == ADMIN & số file <= 100<br/>& mỗi file <= 15MB?"}
    D -- Không --> E["Trả lỗi 400 / 403 / 413"]
    D -- Đúng --> F["Duyệt tuần tự từng file qua sharp"]
    F --> G{"Định dạng thật thuộc<br/>jpeg / png / webp / avif?"}
    G -- Không --> H["Xoá mọi file .webp vừa sinh trong request này<br/>Trả 400 INVALID_IMAGE_FILE"]
    G -- Đúng --> I["Resize chiều rộng tối đa 1000px (giữ tỷ lệ)"]
    I --> J{"Chiều cao H > 4000px?"}
    J -- Không --> K["Nén 1 file UUID.webp (quality 82)<br/>Ghi nhận (width, height)"]
    J -- Có --> L["Cắt dọc thành các lát <= 4000px<br/>(gộp phần dư cuối nếu < 100px)<br/>Xuất từng lát ra UUID.webp + (width, height)"]
    K --> M["Lưu toàn bộ ChapterPage + cập nhật lastChapterAt trong prisma.$transaction"]
    L --> M
    M --> N["Trả 201 Created danh sách trang ảnh mới"]
```
