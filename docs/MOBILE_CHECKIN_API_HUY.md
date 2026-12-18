# TÀI LIỆU TÍCH HỢP MOBILE APP QUÉT QR SOÁT VÉ (DÀNH CHO DEV HUY)

Tài liệu này quy định chuẩn **mã QR vé điện tử**, **REST API xác thực & check-in**, **đồng bộ offline khi mạng 4G Tam Đảo yếu**, và **WebSocket đồng bộ thời gian thực** giữa **Mobile App quét QR của Huy** với **Hệ thống Web & Báo cáo Mơ Màng Show**.

---

## 1. Cấu trúc chuỗi QR trên mỗi vé điện tử

Mỗi ghế đã thanh toán thành công được cấp **01 mã vé & 01 mã QR độc lập** chứa chuỗi JSON gọn (~125 bytes, quét cực nhanh trong điều kiện ánh sáng ban đêm):

```json
{
  "v": 1,
  "t": "TKT-MM26-A110-9F4K2",
  "o": "MM26-8F4A2",
  "s": "6b1285f4293eb55cec12f656",
  "st": "A1-10",
  "sig": "a3f8c291e7b405d1"
}
```

| Trường | Ý nghĩa |
|---|---|
| `v` | Phiên bản payload QR (`1`) |
| `t` | Mã vé duy nhất cho từng ghế (`ticketCode`) |
| `o` | Mã đơn hàng (`orderCode`) |
| `s` | ID suất diễn (`showId`) |
| `st` | Mã số ghế (`seatId`, VD `A1-10`, `LV-04`, `D5-10`) |
| `sig` | 16 ký tự hex đầu của `HMAC-SHA256(QR_SIGNING_SECRET, "v|t|o|s|st")` — chống giả mạo QR |

> **Lưu ý cho App Huy:** App **không cần** tự giải mã hoặc giữ `QR_SIGNING_SECRET` trên thiết bị. Chỉ cần gửi nguyên chuỗi `qrRaw` đọc từ camera lên API — Backend tự xác thực chữ ký, kiểm tra trạng thái thanh toán, chống quét trùng 2 máy song song và đẩy số liệu lên toàn bộ Dashboard báo cáo tức thì.

---

## 2. Cấu hình Base URL & Đăng nhập lấy JWT

- **Local Demo:** `http://<LAN_IP_OR_127.0.0.1>:4001`
- **Production VPS:** `https://<domain-vps-cua-show>`
- **Tài khoản soát vé demo sẵn có:** `soatve1` / `123456` (role: `checkin`; hoặc dùng tài khoản `admin` / `admin123`).

### `POST /api/auth/login`
**Request:**
```json
{
  "username": "soatve1",
  "password": "123456"
}
```
**Response (`200 OK`):**
```json
{
  "ok": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 5,
    "username": "soatve1",
    "fullName": "Nhân viên Soát vé Cổng 1 (App Huy)",
    "role": "checkin"
  }
}
```
Mọi request `/api/mobile/*` đính kèm header:
```http
Authorization: Bearer <token>
Content-Type: application/json
```

---

## 3. Bộ Endpoint REST API cho Mobile App quét QR

### 3.1. Lấy danh sách suất diễn & bộ đếm cổng
`GET /api/mobile/shows`

Trả về danh sách suất diễn kèm `soldTickets`, `checkedInTickets`, `pendingCheckin`, `checkinRatePct` để nhân viên chọn đúng đêm diễn đang mở cổng.

---

### 3.2. Kiểm tra vé (Xem trước — KHÔNG đánh dấu đã vào cửa)
`POST /api/mobile/tickets/verify`

**Request:**
```json
{
  "qrRaw": "{\"v\":1,\"t\":\"TKT-MM26-A110-9F4K2\",\"o\":\"MM26-8F4A2\",\"s\":\"6b1285f4293eb55cec12f656\",\"st\":\"A1-10\",\"sig\":\"a3f8c291e7b405d1\"}",
  "showId": "6b1285f4293eb55cec12f656"
}
```
*(Nếu nhân viên nhập tay mã vé, có thể gửi `{ "ticketCode": "TKT-MM26-A110-9F4K2", "showId": "..." }`)*

---

### 3.3. Xác thực & Check-in vào cửa Atomic (Endpoint chính)
`POST /api/mobile/tickets/checkin`

**Request:**
```json
{
  "qrRaw": "<nguyên chuỗi QR quét từ camera>",
  "showId": "6b1285f4293eb55cec12f656",
  "deviceId": "huy-iphone-gate-01",
  "gateName": "Cổng 1 - Soát vé chính",
  "scannedAt": "2026-12-19T19:15:22.000Z"
}
```

**Response thành công (`200 OK`):**
```json
{
  "ok": true,
  "code": "CHECKED_IN_SUCCESS",
  "message": "Xác nhận vào cửa THÀNH CÔNG — Ghế A1-10 (A1 • VVIP)",
  "ticket": {
    "ticketCode": "TKT-MM26-A110-9F4K2",
    "orderCode": "MM26-8F4A2",
    "showId": "6b1285f4293eb55cec12f656",
    "seatId": "A1-10",
    "zoneLabel": "A1",
    "tier": "VVIP",
    "customerName": "Nguyễn Minh Anh",
    "customerPhone": "0912345678",
    "status": "checked_in",
    "checkedInAt": "2026-12-19T19:15:22.000Z",
    "checkedInByName": "Nhân viên Soát vé Cổng 1 (App Huy)",
    "checkedInDevice": "huy-iphone-gate-01",
    "gateName": "Cổng 1 - Soát vé chính"
  },
  "stats": {
    "showId": "6b1285f4293eb55cec12f656",
    "soldTickets": 120,
    "checkedInTickets": 45,
    "pendingCheckin": 75,
    "checkinRatePct": 37.5
  }
}
```

**Các mã lỗi chuẩn để App hiển thị màu sắc + âm thanh cảnh báo:**

| HTTP | `code` | Màu gợi ý UI App | Ý nghĩa |
|---|---|---|---|
| `200` | `CHECKED_IN_SUCCESS` | 🟢 Xanh lá (Beep OK) | Vé hợp lệ, đã ghi nhận vào cửa & đồng bộ báo cáo! |
| `409` | `ALREADY_CHECKED_IN` | 🔴 Đỏ (Rung cảnh báo) | Vé **đã được quét trước đó** (kèm giờ quét, tên cổng & thiết bị trong `message` và `ticket`) |
| `409` | `WRONG_SHOW` | 🟡 Vàng cam | Vé hợp lệ nhưng thuộc suất diễn ngày khác |
| `409` | `TICKET_CANCELLED` | 🔴 Đỏ | Vé đã bị Admin hủy |
| `402` | `ORDER_UNPAID` | 🟡 Vàng cam | Đơn hàng chưa hoàn tất thanh toán PayOS |
| `400` | `INVALID_SIGNATURE` | 🔴 Đỏ | **Cảnh báo vé giả / QR bị chỉnh sửa** |
| `404` | `TICKET_NOT_FOUND` | 🔴 Đỏ | Không tồn tại mã vé trên hệ thống |

> **An toàn chống quét trùng 2 máy song song:** Database dùng giao dịch `BEGIN IMMEDIATE` + điều kiện `WHERE status = 'valid'`. Nếu 2 điện thoại quét cùng 1 mã QR trong cùng 1 mili-giây, chỉ duy nhất 1 máy nhận `200 CHECKED_IN_SUCCESS`, máy thứ 2 lập tức nhận `409 ALREADY_CHECKED_IN`.

---

### 3.4. Đồng bộ hàng loạt khi rớt mạng (Offline Queue Batch Sync)
`POST /api/mobile/tickets/checkin/batch`

Khi mạng 4G trên Tam Đảo chập chờn, App lưu các lượt quét vào SQLite/AsyncStorage cục bộ rồi đẩy lên khi có mạng trở lại:
```json
{
  "deviceId": "huy-iphone-gate-01",
  "gateName": "Cổng 1",
  "scans": [
    {
      "clientScanId": "local-uuid-001",
      "qrRaw": "...",
      "showId": "6b1285f4293eb55cec12f656",
      "scannedAt": "2026-12-19T19:10:00.000Z"
    }
  ]
}
```
Server xử lý lần lượt tối đa **200 lượt quét/request** (nếu hàng đợi offline lớn hơn, App chia nhỏ từng gói 200 vé), trả về kết quả chi tiết cho từng `clientScanId`, chuẩn hóa mốc `scannedAt` chống sai lệch đồng hồ thiết bị, và chỉ phát **01 sự kiện đồng bộ tổng hợp** cho mỗi suất diễn lên Dashboard để tránh nghẽn mạng.

---

### 3.5. Tải bảng Manifest vé hợp lệ cho chế độ Offline
`GET /api/mobile/shows/:showId/manifest`

Trả về toàn bộ danh sách `ticketCode`, `seatId`, `zoneLabel`, `tier`, `customerName`, `sig`, `status` của suất diễn để App lưu cache kiểm tra ngoại tuyến khi mất mạng.

### 3.6. Thống kê cổng soát vé real-time
`GET /api/mobile/shows/:showId/stats`

Trả về `soldTickets`, `checkedInTickets`, `pendingCheckin`, `checkinRatePct`, phân theo hạng vé (`byTier`) và 30 lượt quét gần nhất (`recentLogs`).

---

## 4. Đồng bộ WebSocket thời gian thực (`/ws?token=<JWT>`)

> **Bảo mật WebSocket:** Kết nối WebSocket **bắt buộc** đính kèm JWT token lấy từ `POST /api/auth/login` qua query string `wss://<domain>/ws?token=<JWT_TOKEN>` để nhận sự kiện `checkin_update`. Các kết nối ẩn danh không có token chỉ nhận trạng thái ghế trống/đã bán và không nhận dữ liệu kiểm soát vé nội bộ.

Ngay khi App Huy gọi `POST /api/mobile/tickets/checkin` (hoặc `checkin/batch`) thành công, server tự phát sự kiện qua `wss://<domain>/ws?token=<JWT_TOKEN>`:

```json
{
  "type": "checkin_update",
  "action": "checked_in",
  "showId": "6b1285f4293eb55cec12f656",
  "ticket": { "ticketCode": "...", "seatId": "A1-10", "status": "checked_in" },
  "stats": { "soldTickets": 120, "checkedInTickets": 45, "pendingCheckin": 75, "checkinRatePct": 37.5 },
  "timestamp": 1797619000000
}
```
- **Trang Giám sát hoạt động (`/admin` → 05)**, **Trang Kiểm soát vé tại quầy (`/admin` → 09)**, và **các điện thoại soát vé khác của Huy** (nếu kết nối `/ws`) đều tự nhảy số tức thì trong `< 100ms` mà không cần reload!
