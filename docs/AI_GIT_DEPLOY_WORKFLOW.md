# LUẬT BẮT BUỘC CHO MỌI AI LÀM VIỆC TRÊN REPO `mo-mang-show-3d` — QUY TRÌNH GIT, REVIEW & DEPLOY

> **Phạm vi áp dụng:** BẮT BUỘC tuyệt đối với **tất cả AI Agent** (Antigravity, Claude Code, Cursor, Codex, Copilot...) và lập trình viên thao tác trên repository `mo-mang-show-3d` (Mơ Màng Show Tam Đảo — Interactive 3D Digital Twin & Ticket Booking Platform).  
> **Mục tiêu:** Chấm dứt 100% tình trạng đè code người khác, deploy từ nhánh cũ bị tụt commit so với `origin/main`, làm mất tính năng đang chạy trên Production, hoặc để server chạy code chưa được đẩy lên `origin`.

---

## Quy trình 6 bước bắt buộc (KHÔNG ĐƯỢC BỎ BƯỚC, KHÔNG ĐƯỢC ĐẢO THỨ TỰ)

```text
[1] Pull mới nhất từ origin
       ↓
[2] Thực hiện code & test cục bộ
       ↓
[3] Pull lại mới nhất từ origin & Merge vào
       ↓
[4] Review Shift-Left & Pass 100% typecheck / test / build
       ↓
[5] Push code mới đã merge lên origin
       ↓
[6] Deploy Production & Kiểm chứng live
```

---

### BƯỚC 1 — Trước khi viết code: BẮT BUỘC kéo code mới nhất từ `origin`

Trước khi sửa bất kỳ dòng code nào, AI **BẮT BUỘC** thực hiện:

1. Kiểm tra trạng thái hiện tại:
   ```bash
   git status -s
   git fetch origin
   git rev-list --left-right --count origin/main...HEAD
   ```
2. **Nếu working tree có thay đổi chưa commit không phải của phiên này** (của người dùng hoặc agent khác):
   - **DỪNG LẠI NGAY VÀ BÁO NGƯỜI DÙNG.** Tuyệt đối không ghi đè, không `git checkout --`, không `git reset --hard`, không tự ý xóa thay đổi.
3. **Nếu đang ở nhánh `main` (working tree sạch):**
   - Bắt buộc chạy `git pull --ff-only origin main` (hoặc merge sạch nếu có commit cục bộ) để đảm bảo làm việc trên nền mới nhất của `origin/main`.
4. **Nếu đang ở nhánh tính năng (`feat/...`, `fix/...`):**
   - Kiểm tra độ lệch so với `origin/main` và `origin/<nhánh hiện tại>`.
   - Nếu nhánh đang tụt sau `origin/main` → kéo và gộp `origin/main` vào nhánh (hoặc báo người dùng trước khi code nếu cần giữ nhánh tách biệt). **CẤM sửa code mù trên nhánh cũ chưa kiểm tra `origin`.**

---

### BƯỚC 2 — Thực hiện code & Kiểm thử cục bộ

1. Chỉ sửa đúng phạm vi yêu cầu; không xóa/sửa ngoài phạm vi, không phá tính năng cũ (3D Digital Twin, Landing, Booking/PayOS, Admin/Checkin), không hardcode bí mật (API key, mật khẩu, token).
2. Kiểm thử cục bộ ngay sau khi code xong:
   - `npm run typecheck` (`tsc --noEmit`)
   - `npm test` (`vitest run`)
   - `npm run build` (`tsc --noEmit && vite build`)

---

### BƯỚC 3 — Sau khi code xong: BẮT BUỘC kiểm tra lại, pull code mới nhất trên `origin` & merge vào

Trong thời gian AI đang code, đồng đội hoặc agent khác có thể đã đẩy commit mới lên `origin`. Vì vậy, **TRƯỚC KHI REVIEW CUỐI & PUSH**, bắt buộc làm lại:

1. Commit gọn thay đổi của mình (không lẫn file tạm, không lẫn bí mật).
2. Kéo lại cập nhật mới nhất từ `origin`:
   ```bash
   git fetch origin
   git log --oneline HEAD..origin/main
   ```
3. **Nếu `origin/main` (hoặc nhánh đích) có commit mới** (hoặc đang merge từ feature branch vào `main`):
   - **BẮT BUỘC merge code mới nhất từ `origin/main` vào** (hoặc chuyển sang `main` đã `git pull --ff-only origin main` rồi `git merge --no-ff <nhánh>`).
   - **Khi có xung đột (conflict):** giải quyết thủ công cẩn thận, **bảo toàn 100% tính năng mới từ `origin` lẫn thay đổi của mình**. Tuyệt đối **CẤM** dùng `git checkout --ours` mù quáng để đè mất code vừa được đẩy lên `origin`.

---

### BƯỚC 4 — Review Shift-Left & Kiểm duyệt SAU KHI MERGE

**CHỈ tính kết quả review & test chạy SAU KHI đã hoàn tất Bước 3 (merge `origin` mới nhất):**

1. **Review Shift-Left trên diff hợp nhất (`git diff origin/main..HEAD`):**
   - Kiểm tra không làm mất tính năng vừa merge từ `origin`, không lộ bí mật/credential, không lỗi runtime trên cả Desktop và Mobile.
   - Kiểm tra `git diff --check` sạch, không có marker xung đột (`<<<<<<<`, `=======`, `>>>>>>>`), không có file rỗng hoặc bị cắt cụt.
2. **Chạy kiểm duyệt bắt buộc trên bản code sau merge:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
   - Yêu cầu **PASS 100%**. Nếu có lỗi → quay lại sửa, kiểm tra lại `origin`, rồi chạy lại toàn bộ kiểm duyệt.

---

### BƯỚC 5 — Push code mới lên `origin` TRƯỚC KHI DEPLOY

1. Push nhánh đã merge, review và pass kiểm thử lên `origin`:
   ```bash
   git push origin main
   ```
   *(Nếu push bị từ chối `non-fast-forward` → quay lại **Bước 3**: `git fetch origin` → merge → **Bước 4** review + build/test lại → rồi mới push lại.)*
2. Xác nhận `git status -s` sạch và `git rev-list --left-right --count origin/main...HEAD` trả về `0	0`.
3. **Nguyên tắc bất di bất dịch:** Tuyệt đối **KHÔNG BAO GIỜ** deploy bản code chưa có trên `origin`.

---

### BƯỚC 6 — Deploy Production & Kiểm chứng Live

1. **CHỈ ĐƯỢC DEPLOY** khi đã hoàn tất **đủ Bước 1 → Bước 5** và có yêu cầu/xác nhận deploy của người dùng (tham khảo `docs/VPS_DEPLOY.md`).
2. Kiểm chứng live ngay sau deploy: trang chủ, 3D/2D map, luồng đặt vé & các endpoint chính trả HTTP 200 sạch lỗi console.

---

## Các hành vi NGHIÊM CẤM TUYỆT ĐỐI (Zero Tolerance)

- ❌ **Cấm viết/sửa code** trước khi chạy `git fetch origin` / `git pull` kiểm tra code mới nhất trên `origin`.
- ❌ **Cấm bỏ qua bước pull & merge lại `origin`** sau khi code xong.
- ❌ **Cấm deploy** khi chưa review Shift-Left và chưa pass `typecheck` / `test` / `build` trên bản code sau merge.
- ❌ **Cấm deploy trước khi `git push` lên `origin`**.
- ❌ **Cấm deploy thẳng từ nhánh cũ tụt commit so với `origin/main`**.
- ❌ **Cấm `git push --force` / `git reset --hard`** đè lịch sử `origin/main` hoặc đè thay đổi chưa commit của người khác / agent khác.
