# WORKFLOW — Code cùng AI đa agent trong Antigravity (Grilling → Spec → Điều phối → Chấm điểm)

> Mục tiêu: người và AI hiểu nhau trước khi code, mọi thứ được viết thành tài liệu, mỗi agent chỉ làm đúng 1 việc, kết quả luôn được chấm điểm và người dùng là chốt chặn cuối cùng.

---

## 1. Tổng quan

```mermaid
flowchart TD
    A[0. Chuẩn bị công cụ] --> MODE{0B. Dự án mới<br/>hay đang chạy?}
    MODE -- Mới --> INIT[Init dự án:<br/>khung docs + quy tắc]
    MODE -- Đang chạy --> SURVEY[Khảo sát docs khung<br/>+ code có sẵn, tái dùng]
    INIT --> B[1. Đưa yêu cầu + Grilling]
    SURVEY --> B
    B --> C{Người duyệt<br/>yêu cầu đã rõ?}
    C -- Chưa --> B
    C -- Rồi --> D[2. Viết tài liệu chi tiết]
    D --> E{Người duyệt<br/>tài liệu?}
    E -- Sửa --> D
    E -- OK --> F[3. Phiên điều phối]
    F --> G["Giao task qua /swarm<br/>(hoặc subagent)"]
    G --> H[Agent con làm 1 việc]
    H --> I[Điều phối chấm điểm]
    H -. Phát sinh thứ mới .-> CR[Dừng → hỏi người<br/>→ cập nhật docs → duyệt]
    CR --> F
    I --> J{Đạt?}
    J -- Không --> K[Giao lại / nâng model]
    K --> G
    J -- Đạt --> L{Còn task?}
    L -- Còn --> G
    L -- Hết --> M[4. Người dùng kiểm cuối]
    M --> N{Chấp nhận?}
    N -- Không --> F
    N -- Có --> O[Hoàn tất]
```

| Giai đoạn | Ai làm chính | Đầu ra | Cổng duyệt |
|---|---|---|---|
| 0. Chuẩn bị | Người | Môi trường sẵn sàng | Checklist môi trường |
| 0B. Chọn chế độ | Người + Carbon/Neon | Khung docs + quy tắc (dự án mới) hoặc báo cáo khảo sát (giữa dự án) | Người duyệt |
| 1. Grilling | Người + Carbon/Neon | `docs/01-requirements.md` | Người duyệt |
| 2. Tài liệu chi tiết | Carbon / Neon | Bộ tài liệu trong `docs/` | Người duyệt |
| 3. Điều phối & thực thi | Neon (điều phối) + Hydrogen/Neon (agent con) | Code, test, handoff, điểm | Điều phối chấm điểm mỗi task |
| 4. Nghiệm thu | Người (+ Carbon review cuối) | Quyết định chấp nhận/trả lại | Người |

---

## 2. Giai đoạn 0 — Chuẩn bị công cụ

### 2.1 Danh sách công cụ (Antigravity)

- [ ] **Antigravity `/swarm`** (hoặc `invoke_subagent`): cơ chế chạy nhiều worker/session con song song hoặc tiếp sức, giao tiếp qua board và file.
- [ ] **Lệnh `/grill-me`** (hoặc skill grilling): dùng ở Giai đoạn 1 để tra hỏi làm rõ yêu cầu.
- [ ] **Model khả dụng**: đã bật quyền và còn quota cho **Gemini 4 Carbon**, **Gemini 4 Neon**, **Gemini 4 Hydrogen**.
- [ ] **Git** + repo dự án, nhánh làm việc riêng.
- [ ] Công cụ test/lint/build của dự án chạy được từ terminal.

### 2.2 Phân tầng 3 model (Carbon – Neon – Hydrogen)

| Tầng | Model | Vai trò | Dùng cho |
|---|---|---|---|
| **Bậc cao nhất** | **Gemini 4 Carbon** | Kiến trúc sư trưởng / Security Lead / Reviewer cuối | Grilling (G1), thiết kế kiến trúc & ERD/Auth phức tạp (G2), xử lý bug hóc búa / task fail ≥ 2 lần, audit bảo mật trước release (G4) |
| **Điều phối & Lõi** | **Gemini 4 Neon** | Điều phối viên (`/swarm` Coordinator) & Core Dev | Đọc `docs/`, lập `orchestration/plan.md`, viết task card, giao việc, **chấm điểm** mọi task, code backend/API/logic phức tạp |
| **Nhanh & Tiết kiệm** | **Gemini 4 Hydrogen** | Thợ code (UI / Boilerplate / QA) | Code theo task card rõ ràng (`src/components/`, pages, unit test, mock data), chạy lint/typecheck/build, sửa lỗi nhỏ |

Quy tắc chọn: **suy nghĩ/kiến trúc/bảo mật → Carbon; điều phối/logic lõi/chấm điểm → Neon; làm theo đặc tả rõ ràng/UI/test → Hydrogen.** Nếu Hydrogen fail 2 lần cùng một task thì leo thang lên Neon hoặc Carbon.

### 2.3 Cấu trúc thư mục chuẩn

```text
project/
├─ WORKFLOW.md
├─ AGENTS.md                    # hướng dẫn chung cho mọi agent/worker, trỏ tới docs/00-foundation
├─ docs/
│  ├─ CHANGELOG.md              # nhật ký mọi thay đổi docs / thứ mới phát sinh
│  ├─ 00-foundation/            # khung dự án (tạo khi init, hoặc đã có sẵn)
│  │  ├─ architecture.md
│  │  ├─ conventions.md         # cấu trúc thư mục, đặt tên, git, xử lý lỗi, log
│  │  ├─ coding-rules.md        # quy tắc lập trình đã chọn + lý do
│  │  ├─ dod.md                 # Definition of Done chung
│  │  ├─ reuse-catalog.md       # danh mục thành phần tái dùng (module, util, component, API, bảng)
│  │  └─ survey-<tính năng>.md  # báo cáo khảo sát (chỉ dùng khi giữa dự án)
│  ├─ 01-requirements.md        # kết quả grilling
│  ├─ 02-usecases.md
│  ├─ 03-user-stories.md
│  ├─ 04-business-rules.md
│  ├─ 05-flows.md
│  ├─ 06-erd.md
│  ├─ 07-state-machines.md
│  ├─ 08-exceptions.md
│  ├─ 09-test-cases.md
│  ├─ 10-nfr-and-risks.md
│  └─ 11-glossary.md
└─ orchestration/
   ├─ plan.md                   # danh sách task + phụ thuộc + trạng thái
   ├─ tasks/T01.md ...          # task card
   ├─ handoff/T01.md ...        # ghi chú bàn giao của agent con
   ├─ scores/T01.md ...         # phiếu chấm điểm
   └─ scoreboard.md             # tổng hợp điểm theo task/model
```

---

## 3. Giai đoạn 0B — Chọn chế độ: dự án mới hay đang chạy

Trước khi grilling, xác định đang ở chế độ nào. Hai chế độ khác nhau ở **việc đầu tiên** và **nguồn sự thật**.

| | **A. Dự án mới (Greenfield)** | **B. Giữa dự án (Brownfield)** |
|---|---|---|
| Dấu hiệu | Chưa có repo/code, mới có ý tưởng | Đã có code, khung docs, quy ước |
| Việc đầu tiên | Init dự án + dựng khung docs & quy tắc | Đọc khung docs, khảo sát code có sẵn |
| Nguồn sự thật | Khung docs vừa tạo | Khung docs + code hiện có |
| Nguyên tắc | Tạo nền đúng ngay từ đầu | **Tái dùng trước, tạo mới sau** |

### 3.1 Chế độ A — Init dự án mới

1. Chốt stack, ngôn ngữ, công cụ (grilling ngắn nếu chưa rõ).
2. Dựng khung repo: cấu trúc thư mục, lint/format/test/CI, `.gitignore`, `README.md`.
3. Dựng **khung docs** trong `docs/00-foundation/`:
   - `architecture.md`: kiến trúc tổng quan, các tầng/module, ranh giới trách nhiệm & ranh giới thư mục theo model.
   - `conventions.md`: cấu trúc thư mục, đặt tên, git/branch/commit, xử lý lỗi, log, test.
   - `coding-rules.md`: chọn các quy tắc lập trình hợp với dự án (SOLID, Clean Code, bảo mật, transaction...) và ghi rõ lý do.
   - `dod.md`: Definition of Done chung cho mọi task.
   - `reuse-catalog.md`: danh mục thành phần tái dùng (ban đầu rỗng, cập nhật dần).
4. Kiểm tra `AGENTS.md` trỏ đúng tới khung docs.
5. Người duyệt khung docs.

**Cổng duyệt #0 (A):**
- [ ] Repo chạy được lint/test/build rỗng
- [ ] Khung docs đủ 5 file nền, `coding-rules.md` có lý do chọn quy tắc
- [ ] `AGENTS.md` trỏ đúng tới khung docs
- [ ] Người ký duyệt → sang giai đoạn 1

### 3.2 Chế độ B — Giữa dự án

1. **Đọc khung docs có sẵn:** architecture, conventions, coding-rules, reuse-catalog. Nếu thiếu hoặc lỗi thời → dựng/bổ sung khung docs từ code hiện có (người duyệt) trước khi đi tiếp.
2. **Khảo sát code:** quét cấu trúc; tìm module, util, component, API, bảng DB tương tự với yêu cầu mới; xem convention *thực tế* trong code (có thể khác docs).
3. **Viết báo cáo khảo sát** `docs/00-foundation/survey-<tính năng>.md`:
   - (a) Tái dùng nguyên trạng được
   - (b) Mở rộng / sửa được
   - (c) Phải tạo mới
   - (d) Xung đột, lệch convention, nợ kỹ thuật phát hiện
4. **Grilling** (giai đoạn 1) dựa trên báo cáo này; hỏi người mọi chỗ xung đột hoặc lựa chọn giữa tái dùng và tạo mới.
5. **Tài liệu** (giai đoạn 2) chỉ viết phần **delta** và trỏ về tài liệu cũ.
6. **Task card** ghi rõ "thành phần có sẵn cần tái dùng" và "thứ được phép tạo mới".

**Cổng duyệt #0 (B):**
- [ ] Báo cáo khảo sát đủ 4 nhóm (a)–(d)
- [ ] Người xác nhận danh sách tái dùng / tạo mới
- [ ] Người ký duyệt → sang giai đoạn 1

### 3.3 Khi phát sinh thứ mới (áp dụng cho cả hai chế độ)

"Thứ mới" = module, thư viện phụ thuộc, bảng/cột DB, API, pattern, quy tắc nghiệp vụ hoặc thay đổi hành vi **chưa có trong docs**.

```mermaid
flowchart LR
    A[Agent/điều phối phát hiện<br/>cần thứ mới] --> B[Dừng phần liên quan<br/>ghi vào handoff]
    B --> C{Có thứ có sẵn<br/>dùng được?<br/>reuse-catalog + code}
    C -- Có --> D[Dùng thứ có sẵn]
    C -- Không --> E[HỎI người dùng]
    E --> F{Người duyệt?}
    F -- Không --> G[Dùng phương án khác<br/>hoặc loại khỏi phạm vi]
    F -- Có --> H[Cập nhật docs + CHANGELOG<br/>+ reuse-catalog]
    H --> I[Người duyệt docs]
    I --> J[Cập nhật plan / task card<br/>rồi mới giao việc]
```

Khi hỏi người dùng, nêu đủ: **cần gì, vì sao, đã xét thứ có sẵn nào, đề xuất gì, tác động tới phần khác.**

Docs cần cập nhật (tuỳ mức độ ảnh hưởng): use case, user story, BR, flow, ERD, state, exception, test case, `coding-rules.md`, `reuse-catalog.md`, và luôn ghi `docs/CHANGELOG.md`.

> Agent con **không bao giờ tự thêm thứ mới**. Chỉ điều phối mới đưa vấn đề lên người dùng.

---

## 4. Giai đoạn 1 — Đưa yêu cầu + Grilling

**Mục đích:** biến yêu cầu mơ hồ thành yêu cầu mà người và AI hiểu **giống hệt nhau**.

### Cách làm

1. Người viết yêu cầu thô (mục tiêu, người dùng, bối cảnh, ràng buộc, thứ không làm).
2. Mở phiên với **Carbon** (hoặc Neon), kích hoạt `/grill-me`.
3. AI "tra hỏi" từng điểm mơ hồ: từng câu hỏi một, truy đến khi hết chỗ hở (giả định, ngoại lệ, phạm vi, ưu tiên, tiêu chí thành công).
4. Người trả lời; AI tóm tắt lại bằng lời của mình để xác nhận hiểu đúng.
5. Ghi toàn bộ kết quả vào `docs/01-requirements.md`.
6. **Giữa dự án:** AI đọc báo cáo khảo sát (mục 3.2) trước khi hỏi, và hỏi người về mọi chỗ yêu cầu mới xung đột hoặc lệch với thứ đang có.

### Nội dung tối thiểu của `docs/01-requirements.md`

- Mục tiêu & vấn đề cần giải quyết
- Đối tượng người dùng / actor
- Phạm vi: **trong** / **ngoài** phạm vi
- Các quyết định đã chốt (kèm lý do)
- Giả định & câu hỏi còn mở
- Tiêu chí thành công (đo được)
- Ràng buộc (công nghệ, thời gian, chi phí, tuân thủ)

### Cổng duyệt #1

- [ ] Không còn câu hỏi mở chặn việc thiết kế
- [ ] AI tóm tắt lại và người xác nhận "đúng ý"
- [ ] (Giữa dự án) Đã chốt cái gì tái dùng, cái gì tạo mới
- [ ] Người ký duyệt → mới sang giai đoạn 2

---

## 5. Giai đoạn 2 — Tài liệu chi tiết

**Người dùng duyệt xong yêu cầu mới viết tài liệu.** Carbon (hoặc Neon) viết, người duyệt từng phần hoặc cả bộ.

### 5.1 Bộ tài liệu bắt buộc

| # | Tài liệu | Nội dung chính |
|---|---|---|
| 02 | **Use case** | Actor, tiền điều kiện, luồng chính, luồng phụ, hậu điều kiện |
| 03 | **User story** | "Là… tôi muốn… để…" + tiêu chí chấp nhận (Given/When/Then) |
| 04 | **Business rules** | Quy tắc nghiệp vụ đánh mã (BR-001…), công thức, giới hạn, quyền hạn |
| 05 | **Flow** | Sơ đồ luồng xử lý từng chức năng (mermaid/sequence) |
| 06 | **ERD** | Thực thể, thuộc tính, khóa, quan hệ, ràng buộc, index, quy tắc xóa/lưu vết |
| 07 | **State** | Máy trạng thái của từng thực thể: trạng thái, sự kiện, điều kiện chuyển, chuyển bị cấm |
| 08 | **Exception / nhánh if** | Mọi nhánh rẽ, lỗi, timeout, dữ liệu sai, xung đột, thao tác lặp, mất kết nối… và cách xử lý |
| 09 | **Test case** | Happy path, biên, âm tính, phân quyền, đồng thời; truy vết về BR/use case |
| 10 | **NFR & rủi ro** | Hiệu năng, bảo mật, log, backup, khả năng mở rộng, rủi ro + cách giảm thiểu |
| 11 | **Glossary** | Thuật ngữ thống nhất giữa người và AI |

### 5.2 Các mục bổ sung nên cân nhắc

- Đặc tả API / contract (`src/types/api.ts`: request, response, mã lỗi)
- Mô hình phân quyền (role × hành động)
- Idempotency, retry, giao dịch/rollback, xử lý đồng thời
- Migration & dữ liệu mẫu (seed)
- Kế hoạch triển khai, cấu hình môi trường, feature flag
- Logging / monitoring / audit trail

### 5.3 Quy tắc viết tài liệu

- Mỗi quy tắc/ngoại lệ/test có **mã định danh** để truy vết (UC-01, BR-003, EX-012, TC-045…).
- Mỗi use case phải trỏ được tới BR, flow, state, exception và test case liên quan.
- Tài liệu phải đủ rõ để **Hydrogen** làm theo mà không phải đoán.
- Chỗ chưa chắc ghi `OPEN-QUESTION`, không tự suy diễn.
- **Dự án mới:** tài liệu phải tuân thủ khung docs vừa init (`docs/00-foundation/`).
- **Giữa dự án:** chỉ viết phần **delta** (cái mới/đổi), trỏ về tài liệu cũ bằng mã định danh; sửa các mục docs cũ bị ảnh hưởng thay vì viết trùng.
- Tài liệu thêm/đổi thành phần nào thì cập nhật `reuse-catalog.md` và `CHANGELOG.md`.

### Cổng duyệt #2

- [ ] Mỗi use case có ít nhất 1 test case, mỗi BR có test case kiểm chứng
- [ ] Mọi nhánh if/ngoại lệ đã được liệt kê
- [ ] Không còn `OPEN-QUESTION`
- [ ] Không mâu thuẫn với khung docs và docs cũ
- [ ] Người ký duyệt → mới sang giai đoạn 3

---

## 6. Giai đoạn 3 — Điều phối & thực thi tiếp sức

### 6.1 Phiên điều phối (Orchestrator — Gemini 4 Neon)

Chạy bằng **Gemini 4 Neon**, giữ vai trò:

1. Đọc toàn bộ `docs/` (kể cả `docs/00-foundation/`).
2. Chia thành các **task nhỏ, độc lập, kiểm chứng được** → ghi `orchestration/plan.md` (kèm phụ thuộc, thứ tự và model được giao).
3. Với mỗi task: viết **task card** (`orchestration/tasks/Txx.md`), tạo worker qua `/swarm` (dùng `workspace: "share"` nếu chạy song song nhiều worker sửa code) hoặc `invoke_subagent`, giao việc.
4. Nhận `orchestration/handoff/Txx.md`, **chấm điểm**, quyết định: đạt → task kế tiếp; chưa đạt → giao lại hoặc leo thang lên **Carbon**.
5. Cập nhật `orchestration/plan.md` và `orchestration/scoreboard.md` sau mỗi task.

> Điều phối **không tự code**; chỉ chia việc, giao việc, kiểm tra, chấm điểm.

### 6.2 Nguyên tắc worker / session con

- **1 worker/session = 1 việc** (một task card), xong thì kết thúc hoặc nhận task mới sạch ngữ cảnh, không kéo thêm việc.
- Chỉ nhận **ngữ cảnh cần thiết**: task card + các đoạn tài liệu liên quan + handoff của task trước.
- Không sửa ngoài phạm vi task card. Phát hiện vấn đề ngoài phạm vi → ghi vào handoff, không tự xử lý.
- **Tái dùng trước, tạo mới sau:** kiểm tra `reuse-catalog.md` và code có sẵn trước khi viết; tuân theo `conventions.md` và `coding-rules.md`.
- **Không tự thêm thứ mới** (module, thư viện, bảng, API, pattern) ngoài docs: ghi vào handoff và báo điều phối để xử lý theo mục 3.3.
- Phải chạy test/lint/build liên quan và báo kết quả thật.

### 6.3 Tiếp sức (relay) & Song song

```text
Worker T01 ──handoff──▶ Điều phối (Neon) chấm điểm ──▶ Worker T02 (nhận handoff T01) ──▶ ...
```

- Task phụ thuộc nhau: chạy **tuần tự**, task sau nhận handoff của task trước.
- Task độc lập (không đụng cùng file): chạy **song song** qua `/swarm` với `workspace: "share"` để tránh xung đột file.
- Kết quả truyền qua **file** (`orchestration/handoff/Txx.md`), không dựa vào trí nhớ của phiên.

### 6.4 Mẫu task card (`orchestration/tasks/Txx.md`)

```markdown
# Txx — <tên task>

- **Model giao việc:** Hydrogen / Neon / Carbon
- **Phụ thuộc:** Txx, Tyy (hoặc "không")
- **Mục tiêu:** <1–2 câu>
- **Tài liệu tham chiếu:** UC-xx, BR-xx, EX-xx, TC-xx (+ đường dẫn file)
- **Phạm vi được sửa:** <file/thư mục>
- **Ngoài phạm vi:** <những thứ không được đụng>
- **Thành phần có sẵn cần tái dùng:** <module/util/component/API + đường dẫn>
- **Được phép tạo mới:** <danh sách đã duyệt trong docs, hoặc "không">
- **Đầu vào từ task trước:** orchestration/handoff/Tyy.md
- **Định nghĩa hoàn thành (DoD):**
  - [ ] Code đúng các BR/EX liệt kê
  - [ ] Đã tái dùng thành phần có sẵn, không tạo trùng chức năng
  - [ ] Các test case TC-xx pass
  - [ ] Lint/build sạch
  - [ ] Đã viết handoff tại `orchestration/handoff/Txx.md`
- **Cách tự kiểm:** <lệnh chạy test/lint>
```

### 6.5 Mẫu handoff (`orchestration/handoff/Txx.md`)

```markdown
# Handoff Txx

- **Trạng thái:** Xong / Xong một phần / Bị chặn
- **Đã làm:** <tóm tắt>
- **File thay đổi:** <danh sách>
- **Kết quả test:** <lệnh + kết quả thật>
- **Quyết định đã đưa ra:** <và lý do>
- **Điều chưa chắc / lệch khỏi tài liệu:** <nếu có>
- **Phát hiện ngoài phạm vi:** <nếu có>
- **Thứ mới phát sinh cần duyệt:** <nếu có — chưa tự thêm>
- **Gợi ý cho task kế tiếp:** <nếu có>
```

---

## 7. Chấm điểm sau mỗi task

Sau **mỗi lần** agent con xong, điều phối (Neon) kiểm tra (đọc diff, chạy test) rồi chấm.

### 7.1 Thang điểm (100)

| Tiêu chí | Trọng số | Câu hỏi kiểm |
|---|---|---|
| Đúng đặc tả | 30 | Có đúng UC/BR/EX đã giao không? Thiếu/lệch gì? |
| Test | 25 | Test case liên quan có pass thật không? Có tự viết thêm test hợp lý không? |
| Chất lượng code | 15 | Tuân thủ khung docs & `coding-rules.md`, tái dùng code có sẵn, dễ đọc, không lặp, xử lý lỗi đúng |
| Giữ phạm vi | 10 | Có sửa ngoài phạm vi / tự thêm thứ mới chưa qua duyệt không? |
| Handoff | 10 | Trung thực, đủ thông tin cho task sau |
| Hiệu quả | 10 | Số vòng sửa, thời gian, chi phí token |

### 7.2 Ngưỡng quyết định

| Điểm | Quyết định |
|---|---|
| **≥ 85** | Đạt → nhận kết quả, sang task kế |
| **70 – 84** | Đạt có điều kiện → giao lại phần sửa nhỏ (cùng model) |
| **< 70** | Không đạt → làm lại; fail lần 2 thì leo thang lên model bậc cao (Neon → Carbon) |

**Điểm chặn (tự động không đạt):** test fail; sửa file ngoài phạm vi gây rủi ro; báo cáo sai sự thật về kết quả test; vi phạm BR quan trọng; tự thêm thứ mới ngoài docs mà không hỏi.

### 7.3 Mẫu phiếu chấm (`orchestration/scores/Txx.md`)

```markdown
# Score Txx — lần <n>

- **Model thực hiện:** <tên>
- **Đúng đặc tả:** __/30 — <nhận xét>
- **Test:** __/25 — <nhận xét>
- **Chất lượng code:** __/15 — <nhận xét>
- **Giữ phạm vi:** __/10 — <nhận xét>
- **Handoff:** __/10 — <nhận xét>
- **Hiệu quả:** __/10 — <nhận xét>
- **Tổng:** __/100
- **Quyết định:** Đạt / Sửa nhỏ / Làm lại / Leo thang
- **Việc cần sửa:** <danh sách cụ thể>
```

---

## 8. Giai đoạn 4 — Người dùng kiểm cuối

Khi mọi task đã đạt, có thể cho **Carbon** review bảo mật & logic tổng thể một lượt, sau đó người dùng nghiệm thu:

- [ ] Chạy toàn bộ test + build
- [ ] Chạy thử các use case chính theo `docs/02-usecases.md`
- [ ] Thử các ngoại lệ quan trọng trong `docs/08-exceptions.md`
- [ ] Đối chiếu tiêu chí thành công trong `docs/01-requirements.md`
- [ ] Xem `orchestration/scoreboard.md` để biết task nào đạt sát ngưỡng → soi kỹ hơn
- [ ] Soát diff tổng thể (bảo mật, dữ liệu nhạy cảm, hiệu năng)
- [ ] Docs đồng bộ với code: `docs/CHANGELOG.md`, `docs/00-foundation/reuse-catalog.md` đã cập nhật, không có thứ mới nào chưa vào docs

**Kết quả:**
- **Chấp nhận** → merge, đóng dự án.
- **Trả lại** → ghi rõ lỗi/thiếu sót, quay về điều phối tạo task sửa (nếu lỗi do tài liệu sai thì quay về giai đoạn 2).

---

## 9. Quy tắc vàng

1. **Chưa grilling xong thì chưa viết tài liệu; chưa duyệt tài liệu thì chưa code.**
2. **Mỗi session một việc**, kết quả truyền bằng file.
3. **Tài liệu là nguồn sự thật.** Code lệch tài liệu → sửa code, hoặc sửa tài liệu có người duyệt.
4. **Điều phối không tự code; agent con không tự mở rộng phạm vi.**
5. **Chấm điểm mọi lần**, không bỏ qua dù task nhỏ.
6. **Người dùng luôn là chốt chặn cuối cùng.**
7. Gặp điều không rõ → dừng và hỏi (ghi `OPEN-QUESTION`), không đoán.
8. **Dự án mới → init khung docs + quy tắc trước. Giữa dự án → đọc khung có sẵn, kiểm tra code và tái dùng trước khi tạo mới.**
9. **Có thứ mới → dừng, hỏi người, cập nhật docs, được duyệt rồi mới làm.**

---

## 10. Checklist nhanh

- [ ] G0: Antigravity `/swarm`, `/grill-me` + 3 model (Carbon, Neon, Hydrogen) sẵn sàng
- [ ] G0B: Dự án mới → khung docs + quy tắc được duyệt / Giữa dự án → báo cáo khảo sát xong
- [ ] G1: Grilling xong → `docs/01-requirements.md` được duyệt
- [ ] G2: Bộ tài liệu 02–11 được duyệt
- [ ] G3: `orchestration/plan.md` + task cards tạo xong
- [ ] G3: Mỗi task đều có handoff + phiếu chấm
- [ ] G4: Người dùng nghiệm thu và chấp nhận
