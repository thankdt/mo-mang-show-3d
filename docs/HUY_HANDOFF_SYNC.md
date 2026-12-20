# Tài Liệu Đồng Bộ & Bàn Giao Tích Hợp Giữa Web 3D Storefront ↔ Backend Huy (`vigo-jsc/momangshow-ticket`)

Tài liệu này ghi nhận việc đã hoàn thiện tích hợp **Web Đặt Vé 3D Digital Twin Tam Đảo** vào đầy đủ **11 bước API (`/api/v1`) + Socket.IO** của repo `vigo-jsc/momangshow-ticket`, đồng thời bàn giao tệp sơ đồ ghế cập nhật mới nhất (`tam-dao-venue-seats-v15.json`) và danh sách đầu việc cần hoàn thiện phía Backend/Worker của Huy trước khi Go-Live.

---

## 1. Cách Chạy Web 3D Kết Nối Trực Tiếp Backend Của Huy

Web 3D (`mo-mang-show-3d`) hỗ trợ chạy song song 2 chế độ:
- **Chế độ Production / Huy API (`/api/v1` + Socket.IO):**
  1. Sao chép `.env.example` → `.env.local` ở thư mục gốc dự án Web 3D:
     ```env
     VITE_API_MODE=huy
     VITE_API_URL=http://localhost:4000/api/v1
     VITE_SOCKET_URL=http://localhost:4000
     VITE_HUY_ADMIN_URL=http://localhost:3001
     ```
     *(Trên Production sau Nginx đặt `VITE_API_URL=/api/v1`, `VITE_SOCKET_URL=`, `VITE_HUY_ADMIN_URL=https://admin.momangshow.vn`. Khi chạy ở chế độ Huy, nút **Quản trị** / đường dẫn `/admin` trên Web 3D sẽ chuyển thẳng sang Cổng Quản trị & Soát vé tập trung của Huy — Hướng 1, dùng chung 1 Admin duy nhất).*
  2. Khởi chạy Web 3D (`npm run dev` hoặc `npm run build`).
  3. **Test nóng không cần build lại:** Truyền trực tiếp tham số trên URL trình duyệt (hoạt động cả trên bản đã deploy):
     `https://thankdt.github.io/mo-mang-show-3d/?huyApi=https://<api-domain>/api/v1&huyAdmin=https://admin.momangshow.vn`
     *(Tắt chế độ ghi đè bằng `?huyApi=off`).*
  4. **Đảm bảo `CORS_ORIGINS` trên Backend Huy** bao gồm origin của Web 3D (ví dụ `http://localhost:5173,https://thankdt.github.io,https://momangshow.vn`).

### Toàn bộ 11 bước tích hợp đã đấu nối trong Web 3D
| Bước | Endpoint / Socket Event bên Huy | File xử lý phía Web 3D |
| :---: | :--- | :--- |
| 1 | `GET /api/v1/shows` | `src/services/huyApiClient.ts` (`huyGetShows`) |
| 2 | `GET /shows/:id/seat-map`, `/seats`, `/suggest-seats` | `src/services/huyApiClient.ts` (map tự động 2 chiều `seatCode ↔ UUIDv7` cho 876 ghế) |
| 3 | Socket.IO `/socket.io` (`show:join`, `seat:status-changed`, reconnect resync) | `src/services/huyRealtime.ts` (`connectHuyShowSocket`) |
| 4 | `GET /shows/:id/holds/current` (khôi phục ghế giữ & đếm ngược khi F5) | `src/store/useVenueStore.ts` (`syncServerShowState`) |
| 5 | `POST /holds`, `DELETE /holds/seats`, `DELETE /holds` (`expectedTabVersion`, `SEAT_CONFLICT`, `TAB_VERSION_CONFLICT`) | `src/services/huyApiClient.ts` + `src/store/useVenueStore.ts` |
| 6 | `POST /api/v1/promotions/validate` | `src/features/booking/BookingModal.tsx` |
| 7 | `POST /api/v1/orders` (`Idempotency-Key`, lưu `lookupToken` một lần duy nhất, truyền `agencyCode` từ `?ref=`/`?agency=`) | `src/services/huyApiClient.ts` (`huyCreateOrderAndPayosPayment`) |
| 8 | `POST /orders/:orderNumber/payments/payos` (hiển thị VietQR từ EMVCo `qrCode`, chống tin `returnUrl`) | `src/features/booking/BookingModal.tsx` + `src/App.tsx` |
| 9 | Socket.IO `order:subscribe` (đủ `sessionId` + `lookupToken`), `order:paid`, `order:expired` + polling dự phòng 3s | `src/features/booking/BookingModal.tsx` + `src/services/huyRealtime.ts` |
| 10 | `POST /orders/:orderNumber/cancel` | `src/features/booking/BookingModal.tsx` |
| 11 | `POST /orders/lookup`, `POST /orders/:orderNumber/resend` + tải vé lẻ PDF / PNG / K80 & trọn bộ A4 ký số HMAC | `src/components/pages/SecondaryViews.tsx` + `BookingModal.tsx` |

---

## 2. Đồng Bộ Sơ Đồ 876 Ghế Mới Nhất (`tam-dao-venue-seats-v15.json`)

File xuất chuẩn theo đúng lược đồ `SeatMapDataFile` của Huy được lưu tại:
- `docs/tam-dao-venue-seats-v15.json` (tái tạo bất kỳ lúc nào bằng lệnh `node scripts/export-huy-seatmap.mjs`).

### Các thay đổi so với bản cũ `v14` trong repo Huy:
1. **Tách riêng 2 phân khu `A1` và `A2` (`14` khu → `15` khu, vẫn giữ nguyên đủ `876/876` mã ghế):**
   - `A1`: `36` ghế (`A1-01`..`A1-36`, đúng 2 dãy đầu chính diện sân khấu).
   - `A2`: `12` ghế (`A2-01`..`A2-12`, dãy ghế cam riêng phía sau `A1` và trước Lưới võng).
2. **Dời cây thông sân khấu lệch sang cánh trái:** `heroPines[0]` đổi từ `(x: 0.08, z: -12.75)` sang `(x: -2.65, z: -13.05)` và cập nhật lại toàn bộ `obstructionNote` của các ghế liên quan.
3. **Cập nhật tọa độ 2D SVG & chiều cao mái kính sân khấu:** `svgViewBox: "0 0 640 460"`, `stageCanopyHeight: 5.02`, bổ sung đủ `10` `cameraPresets` (tách riêng `zone-a1` và `zone-a2`).

### Lệnh nạp lại trên Backend Huy (giữ nguyên `layoutSlug: "tam-dao-main-stage-v14"` để upsert không gãy dữ liệu cũ):
```bash
# 1. Thay thế file nguồn
cp tam-dao-venue-seats-v15.json backend/database/data/tam-dao-venue-seats.json

# 2. Kiểm tra khô trước khi ghi DB
corepack pnpm --filter @momang/database exec ts-node src/import-seats.ts --dry-run

# 3. Nạp cập nhật 15 khu & 876 ghế (idempotent)
corepack pnpm --filter @momang/database exec ts-node src/import-seats.ts --init-shows
```
> **Lưu ý khi chuyển từ 14 khu sang 15 khu:** Sau khi chạy `import-seats.ts`, zone cũ `"A1 - A2"` sẽ có `0` ghế gắn vào (toàn bộ 48 ghế đã chuyển sang `"A1"` và `"A2"`). Nên soft-delete (`deleted_at = NOW()`) bản ghi zone `"A1 - A2"` cũ trong bảng `zones` để tránh hiển thị 1 khu rỗng trên bộ lọc Admin.

---

## 3. Danh Sách 6 Hạng Mục Cần Hoàn Thiện Phía Backend / Admin Huy Trước Go-Live

Qua rà soát trực tiếp từng dòng code trên commit `d575a2c` của `vigo-jsc/momangshow-ticket`:

| # | Mức độ | Hạng mục | Vị trí code bên Huy | Yêu cầu xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Cao (Bug SDK)** | `connectShowSocket` thiếu xác thực khi đăng ký phòng đơn hàng | `frontend/api-client/src/socket.ts:29-31` | Truyền thêm `sessionId` và `lookupToken` trong `socket.emit('order:subscribe', { orderNumber, sessionId, lookupToken })` để khớp với `realtime.gateway.ts:135-177`. *(Web 3D của mình đã tự truyền đủ trong `src/services/huyRealtime.ts`)*. |
| **2** | **Cao (Nghiệp vụ)** | Zalo OA / ZNS mới là stub giả, chưa gửi thật | `backend/worker/src/services/notification-adapters.ts:65-77`<br>`backend/api/src/payments/order-settlement.service.ts:206-228` | Thay `ZaloZnsStubAdapter` bằng gọi API Zalo ZNS thật (refresh access token OA + gửi template ZNS kèm mã đơn/ghế/link tải vé), đồng thời đẩy thêm 1 bản ghi outbox kênh `ZALO_ZNS` trong `settleInsideTx`. |
| **3** | **Cao (UX khách)** | Email xác nhận chưa đính kèm file vé PDF/PNG hay QR | `backend/worker/src/services/notification-adapters.ts:37-62` | Đính kèm file PDF/PNG (hoặc chèn trực tiếp link tải ký số HMAC `pdfUrl`/`pngUrl`/`orderA4DownloadUrl`) vào email gửi khách + escape HTML cho `guestName`. |
| **4** | **Trung bình (Nghiệp vụ)** | Bổ sung 3 yêu cầu quản trị của chủ đầu tư | `backend/api/src/shows/admin-catalog.controller.ts`<br>`backend/api/src/agencies/agencies.service.ts`<br>`backend/worker/src/processors/reconciliation.processor.ts` | (a) Endpoint upload ảnh poster trực tiếp lên MinIO/S3 cho trang `/shows`.<br>(b) Tự động cập nhật trạng thái show sang `SOLD_OUT` khi hết ghế trống và `COMPLETED` khi quá `endsAt`.<br>(c) Hỗ trợ phân cấp Đại lý → CTV/Sales và cấu hình % chiết khấu riêng theo từng show / khoảng ngày (thay vì 1 % cố định trên bảng `agencies`). |
| **5** | **Trung bình (Vận hành)** | Soát vé dự phòng khi mất mạng tại Tam Đảo | `frontend/admin/src/app/checkin/page.tsx:399-407` | Bổ sung Service Worker + cache IndexedDB danh sách `scanTokenHash` của suất diễn đang trực để vẫn soát vé khi sóng 4G trên núi chập chờn rồi đồng bộ bù khi có mạng. |
| **6** | **Cao (Bảo mật Prod)** | Khóa bảo mật trước khi mở public Production | `backend/api/src/swagger.ts:59-61`<br>`infrastructure/nginx/default.conf:26`<br>`packages/config/src/env.ts:154`<br>`backend/api/src/orders/orders.service.ts:378` | (a) Tắt hoặc bảo vệ mật khẩu cho `/api/docs` khi `NODE_ENV=production`.<br>(b) Bắt buộc fail-fast trên Production nếu `SCAN_TOKEN_ENCRYPTION_KEY` vẫn dùng chuỗi mặc định `0123456789abcdef...`.<br>(c) Thay `Math.random().toString(36)` khi sinh `orderNumber` bằng `crypto.randomBytes` kèm vòng lặp tránh trùng mã. |
