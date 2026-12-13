# TEST & VISUAL QA REPORT — V3.1 (OPEN-AIR LUMINOUS EDITION)

- **Ngày kiểm thử:** 2026-12-13
- **Môi trường:** Windows 11, Vite 5.4.21 + React 18 + Three.js / R3F + Chrome DevTools (`1440×900` Desktop & `390×844` Mobile)
- **Live Demo URL:** `https://thankdt.github.io/mo-mang-show-3d/`

---

## 1. Kiểm thử tự động (Unit Tests & TypeScript Build)

| Hạng mục | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `vitest run` (`tests/venue.test.ts`) | **PASS (7/7)** | Đủ 868 ghế duy nhất, 44 nhóm chính thức `2778.png`, chênh cao đa tầng `> 6.0m` (`0.25m – 8.25m`), 5 loại ghế GLB riêng biệt, 5 show chính thức có đủ poster, 9 preset camera |
| `tsc --noEmit` | **PASS (0 lỗi)** | Toàn bộ TypeScript strict sạch lỗi |
| `export-seats-json.mjs` | **PASS** | Xuất đồng bộ `public/data/seats-868.json` & `public/data/venue-map-2d.svg` (`viewBox 640×460`) |
| `vite build` | **PASS** | Bundle sạch, relative asset URLs (`./`) tương thích GitHub Pages |

---

## 2. Kiểm thử trực tiếp trên trình duyệt Chrome (Live WebGL 2)

| Hạng mục kiểm tra | Kết quả | Bằng chứng / Ghi chú |
| :--- | :---: | :--- |
| Console Errors / Warnings | **0 / 0** | Không có bất kỳ lỗi JS, WebGL, hay cảnh báo React/Three nào |
| Network Requests | **227/227 HTTP 200/304** | Đầy đủ 8 file `.glb`, 16 texture PBR `.png`, 9 preset thumbnail, 5 poster chính thức, 8 ảnh thư viện thực tế |
| Toàn cảnh đêm (`Overview`) | **PASS** | `docs/screenshots/v31-01-overview-night.png` — Không vướng cột/ghế/tán lá; hiện rõ sân khấu mở hướng thung lũng, bậc sóng vàng, đèn thác & khán đài D/E/C |
| Nhìn từ trên cao (`Top-down`) | **PASS** | `docs/screenshots/v31-05-top-down-open.png` — 100% không gian mở, khớp 1:1 với sơ đồ SVG 2D bên phải |
| Ngồi thử hàng sau cùng cánh phải (`D10-12`) | **PASS** | `docs/screenshots/v31-06-seat-d10-12-backrow.png` — Thấy trọn 100% mặt sân khấu, ban nhạc & biển hiệu phía dưới |
| Ngồi thử hàng sau cùng giữa tầng 2 (`E5-16`) | **PASS** | `docs/screenshots/v31-07-seat-e5-16-backrow.png` — Chính diện `0°`, thấy trọn sân khấu & mây núi |
| Ngồi thử hàng sau cùng có mái che (`B4-10`) | **PASS** | `docs/screenshots/v31-08-seat-b4-10-backrow.png` — Trần cao thoáng, không cắt nóc sân khấu |
| Ngồi thử hàng sau cùng tầng 3 trái (`E12-08`) | **PASS** | `docs/screenshots/v31-09-seat-e12-08-backrow.png` — Tầm nhìn toàn cảnh sân khấu & cánh D không vật cản |
| Poster 5 show thật & 8 ảnh gallery | **PASS** | Mọi ảnh chính thức từ `momangshow.vn` tải hoàn chỉnh (`naturalWidth > 0`) |
| Responsive Mobile (`390×844`) | **PASS** | Thanh công cụ nổi gọn, Quick-Seat pill & Bottom Bar đặt vé + Drawer Sơ đồ 2D hoạt động mượt |
