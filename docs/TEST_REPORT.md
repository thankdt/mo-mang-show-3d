# BÁO CÁO KIỂM THỬ & NGHIỆM THU CHẤT LƯỢNG (TEST_REPORT.md)

**Dự án:** Mơ Màng Show Tam Đảo — Digital Twin 3D Experience (V2.0 / Visual Polish V2.1)  
**Ngày kiểm thử:** 08/12/2026  
**Môi trường kiểm thử:** Windows 11 • Intel Core i5-1145G7 • Intel Iris Xe Graphics • Node.js `v24.19.0` • Chrome (Desktop `1440×900` & Mobile `390×844` DPR 2)  
**Server kiểm thử:** Frontend Vite (`http://127.0.0.1:5173`) + Backend Seat-Lock & WebSocket (`http://127.0.0.1:4001`)

---

## 1. Kết quả kiểm thử tự động & Build sản xuất

| Hạng mục | Lệnh chạy | Kết quả |
|---|---|---|
| Kiểm tra kiểu TypeScript (`strict: true`) | `npm run typecheck` (`tsc --noEmit`) | **PASS (0 lỗi)** |
| Kiểm thử toàn vẹn dữ liệu 868 ghế / 44 nhóm | `npm test` (`vitest run`) | **PASS (7/7 tests)** |
| Build sản xuất Vite (Rollup WASM) | `npm run build` | **PASS (0 lỗi)** |
| Xuất tệp bàn giao JSON & SVG tĩnh | `node scripts/assets/export-seats-json.mjs` | **PASS (`seats-868.json`, `venue-map-2d.svg`)** |
| Biên dịch tài sản 3D `.glb` & Texture PBR | `npm run assets:all` | **PASS (8 `.glb` + 16 `.png` PBR)** |

---

## 2. Kiểm tra Console, Mạng & Accessibility trên Chrome thực tế

| Chỉ tiêu | Vòng kiểm thử 1 | Vòng kiểm thử cuối (Sau nâng cấp V2.1) |
|---|---|---|
| JavaScript / React Console Errors | `1` (`favicon.ico 404`) | **0 lỗi** |
| WebGL / Three.js Shader Warnings | `0` | **0 cảnh báo** |
| WebSocket Warnings (`/ws`) | `1` (StrictMode handshake) | **0 cảnh báo** |
| HTTP 404 / 500 Asset Failures | `1` (`favicon.ico`) | **0 lỗi** (8/8 `.glb`, 16/16 PBR `.png`, 9/9 preset `.png`, `favicon.svg` đều hợp lệ) |
| Chrome DevTools Form / A11y Issues | `2–6` thiếu `id`/`label` | **0 lỗi** trên Desktop, Modal So sánh và Mobile Drawer |

---

## 3. Kiểm thử chất lượng hình ảnh — 10+ góc chụp thực tế từ Website đang chạy

Toàn bộ ảnh báo cáo dưới đây đều được **chụp trực tiếp từ trình duyệt Chrome đang chạy ứng dụng WebGL 2**, lưu đầy đủ tại thư mục `docs/screenshots/`:

| # | Góc kiểm thử bắt buộc (Mục 26) | Tệp ảnh thực tế đã lưu | Đánh giá đối chiếu với video & ảnh mục tiêu |
|---|---|---|---|
| 1 | Toàn cảnh ban đêm nhìn từ bên cạnh sân khấu | `docs/screenshots/01-overview-night.png` | **PASS** — Đúng bố cục sân khấu gỗ cong bên trái, cây thông đèn dây vàng, ghế cam A1–A2, ghế xếp A7–A9, ghế trắng A4–A5 & B, quầy Bar phải, khán đài nhiều tầng D/E/C & 9 thumbnail góc máy sống động. |
| 2 | Cận cảnh sân khấu gỗ cong & nhạc cụ | `docs/screenshots/02-stage-closeup.png` | **PASS** — Sân khấu 5 bậc LED cong, biển `Mơ Màng Show` phát sáng, trụ hoa cẩm tú cầu alpha-masked, đàn guitar dáng số 8, trống acoustic, piano, micro & 5 loa monitor `.glb`. |
| 3 | Góc nhìn từ khán đài cao xuống sân khấu (`Khu D`) | `docs/screenshots/16-high-stand-d.png` | **PASS** — Khớp góc `00:54` video thực tế: ghế nhựa cam + bàn nước tròn tiền cảnh nhìn thẳng xuống toàn bộ sân khấu, cây thông đèn vàng & thung lũng không bị che mái. |
| 4 | Góc nhìn từ sân khấu về phía khán giả | `docs/screenshots/03-from-stage.png` | **PASS** — Bao quát toàn bộ khối khán đài nhiều tầng, gối lười lưới võng, ghế trắng hoa văn dưới đèn lồng giấy nhiều màu, tranh tường nhiệt đới, tầng D và mái vòm C. |
| 5 | Góc nhìn khu ghế nhựa cam (`A1 - A2`) | `docs/screenshots/04-orange-chairs-a1-a2.png` | **PASS** — Hàng ghế nhựa cam cong uốn theo bậc sân khấu LED vàng rõ độ dày vỏ & chân thép tối. |
| 6 | Góc nhìn khu ghế sắt trắng hoa văn (`A4 - A5`) | `docs/screenshots/05-white-chairs-a4-a5.png` | **PASS** — Ghế sắt trắng lưng hoa văn trái tim cổ điển đúng video thực tế (`00:36`, `00:48`). |
| 7 | Góc nhìn khu lưới võng (`A3`) | `docs/screenshots/06-hammock-a3.png` | **PASS** — Mặt lưới đan xuyên thấu alpha + đệm/gối lười nhiều màu trên sàn gỗ viền LED. |
| 8 | Góc nhìn khu mái che & đèn lồng (`Khu B`) | `docs/screenshots/15-zone-b-covered.png` | **PASS** — Hàng ghế trắng hoa văn dưới trần gỗ, đèn lồng giấy nhiều sắc màu và lối lên ghế băng B4. |
| 9 | Góc nhìn các tầng trên (`Khu C`) | `docs/screenshots/07-upper-tiers-c.png` | **PASS** — Nhìn bao quát mái vòm trắng E, mái bạt cam mờ D và toàn cảnh sân khấu, không còn cột thép thừa. |
| 10 | Góc nhìn từ trên cao (`Top-down`) | `docs/screenshots/08-top-down-aerial.png` | **PASS** — Thấy rõ cấu trúc đồng tâm các khu ghế quanh sân khấu. |
| 11 | Toàn cảnh ban ngày (`Ban ngày`) | `docs/screenshots/09-overview-day.png` | **PASS** — Bầu trời xanh cao nguyên, rừng thông xanh nắng, đèn dây tự tắt hoàn toàn vào ban ngày. |
| 12 | Toàn cảnh hoàng hôn (`Hoàng hôn`) | `docs/screenshots/10-overview-sunset.png` | **PASS** — Ánh chiều tím-cam Tam Đảo tách biệt rõ với ban ngày và ban đêm. |
| 13 | Ngồi thử tầm mắt (`Seat View A1-10`) | `docs/screenshots/11-seat-view-a1-10.png` | **PASS** — Đặt đúng tọa độ tầm mắt, xoay đầu 360°, hiển thị trung thực cảnh báo mô phỏng gần trục cây thông. |
| 14 | So sánh góc nhìn 2 ghế (`A1-10` vs `D5-10`) | `docs/screenshots/12-compare-2-seats.png` | **PASS** — Chia đôi 2 viewport trực tiếp trong 1 WebGL context, xoay đầu độc lập, chọn mua ngay. |
| 15 | Quy trình đặt vé + Voucher + Vé QR Demo | `docs/screenshots/13-booking-qr-ticket.png` | **PASS** — Giữ chỗ có đồng hồ đếm ngược, áp mã `MOMANG10` (`550.000đ → 495.000đ`), sinh mã QR quét được, cập nhật ghế đã bán (`704/868 trống`) và lưu vào `Vé của tôi`. |
| 16 | Giao diện Mobile Responsive (`390×844`) | `docs/screenshots/14-mobile-responsive.png` | **PASS** — Chống răng cưa sắc nét, thẻ ghế nổi 1 dòng gọn gàng, thanh đặt vé cố định dưới cùng và ngăn kéo Sơ đồ 2D mượt mà. |

---

## 4. Ghi nhận giới hạn & lưu ý vận hành

- **Hiệu năng FPS:** Chưa công bố cam kết số FPS cố định cho mọi máy khách vì phụ thuộc GPU người dùng; đã cung cấp 3 chế độ `ULTRA` / `HIGH` / `MOBILE` cùng chế độ dự phòng Sơ đồ 2D nếu thiết bị không có WebGL 2.
- **Môi trường không có Blender / Python / COLMAP:** Đã sử dụng bộ biên dịch `.glb` thuần Node.js (`scripts/assets/build-glb-assets.mjs`) để tạo đầy đủ 8 tệp `.glb` thật, đồng thời bàn giao sẵn script Blender Python và script đánh giá video Photogrammetry để mở rộng trên máy trạm chuyên dụng.
- **Công cụ build trên Windows Smart App Control:** Sử dụng `@rollup/wasm-node` chính thức từ nhóm phát triển Rollup để biên dịch Vite sạch sẽ mà không cần can thiệp chính sách bảo mật Windows.
