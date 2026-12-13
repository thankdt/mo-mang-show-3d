# TEST & VISUAL QA REPORT — V5.0 (CINEMA PBR PHOTOREALISM EDITION)

- **Ngày kiểm thử:** 2026-12-13
- **Môi trường:** Windows 11, Intel(R) Iris(R) Xe Graphics (2 GB), Vite 5.4.21 + React 18 + Three.js / R3F + Chrome DevTools (`1440×900` Desktop & `390×844` Mobile)
- **Live Demo URL:** `https://thankdt.github.io/mo-mang-show-3d/`

---

## 1. Kiểm thử tự động (Unit Tests & TypeScript Build)

| Hạng mục | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `vitest run` (`tests/venue.test.ts`) | **PASS (7/7)** | Đủ 868 ghế duy nhất, 44 nhóm chính thức `2778.png`, tỷ lệ 1:1 chuẩn photogrammetric (`Ø7.20m` sân khấu, `0.58–0.62m` bước ghế, `1.05–1.16m` khoảng cách hàng), 5 loại ghế GLB, 5 show chính thức, 9 preset |
| `tsc --noEmit` | **PASS (0 lỗi)** | Toàn bộ TypeScript strict sạch lỗi |
| `export-seats-json.mjs` | **PASS** | Xuất đồng bộ `public/data/seats-868.json` & `public/data/venue-map-2d.svg` |
| `assets:textures` | **PASS (21 PNG)** | Nâng cấp 1024×1024 `stage-wood-*` (gỗ teak dầu trầm + normal 4.2), 1024×1024 `concrete-*` (đá phiến ẩm Tam Đảo), thêm `slatted-wood-*`, `contact-shadow.png`, `cafe-interior-albedo.png` |
| `vite build` | **PASS** | Bundle tối ưu, đường dẫn tương đối (`./`) tương thích GitHub Pages |

---

## 2. Kiểm thử đồ họa V5.0 trực tiếp trên trình duyệt Chrome (Live WebGL 2)

| Hạng mục kiểm tra | Kết quả | Bằng chứng / Ghi chú |
| :--- | :---: | :--- |
| Console Errors / Warnings | **0 / 0** | Sạch 100%, không có bất kỳ lỗi WebGL/JS hay cảnh báo nào |
| Network Requests | **233/233 HTTP 200/304** | Tải đầy đủ 21 texture PBR, 8 file GLB, 9 preset thumbnail mới, 5 poster show & 8 ảnh gallery |
| Lỗi NaN bóng tối (phát hiện & vá ngay trong QA) | **FIXED 100%** | Phát hiện `<BrightnessContrast>` tuyến tính gây âm màu RGB → NaN trắng trong vùng bóng tối trên D3D11 WebGL2; đã gỡ bỏ và cân bằng ánh sáng ACES Filmic trực tiếp — **0% điểm trắng sót** trên mọi góc Đêm/Chiều/Ngày |
| Toàn cảnh đêm (`Overview Night`) | **PASS** | `docs/screenshots/v50-01-overview-night.png` — Sân khấu gỗ dầu bắt ánh tím-xanh & vàng ấm 2700K, lối dạo đá phiến Tam Đảo, mặt tiền kính + lam gỗ `Mơ Màng Coffee` sáng nội thất, núi mây mượt |
| Sân khấu cận cảnh (`Stage`) | **PASS** | `docs/screenshots/v50-02-stage.png` — Đã xóa 100% hình nón đèn thô và khối cầu hoa nhựa; thay bằng dàn đèn PAR gọn trên thanh truss & cột hoa cẩm tú cầu nhiều tầng gắn đèn sao |
| Khu A1–A2 & bậc sóng vàng | **PASS** | `docs/screenshots/v50-03-zone-a12.png` — Ghế cam đất bóng mờ, bóng đổ tiếp xúc (Contact Shadow AO) dưới chân từng ghế & rãnh tối dưới bậc khán đài |
| Khu A3 & Lưới Võng (`Zone A3` & `Zone B`) | **PASS** | `docs/screenshots/v50-04-zone-a3.png`, `docs/screenshots/v50-06-zone-b.png` — Thay toàn bộ hình cầu neon bằng mô hình gối lười `beanbag-cushion.glb` bọc vải nhung lì trầm ấm; phản chiếu ánh vàng ấm giữa các hàng ghế sắt trắng ngà |
| Quầy Bar & `Mơ Màng Coffee` (`Zone A4-A5`, `Zone C`) | **PASS** | `docs/screenshots/v50-05-zone-a45.png`, `docs/screenshots/v50-07-zone-c.png` — Mặt quầy ốp lam gỗ dọc PBR + nội thất kệ rượu/đèn Edison phát sáng 2700K có chiều sâu |
| Khán đài cao & Ngồi thử hàng cuối (`Zone D`, `D10-12`, `Zone E`) | **PASS** | `docs/screenshots/v50-08-zone-d.png`, `docs/screenshots/v50-09-zone-e.png`, `docs/screenshots/v50-11-seat-d10-12.png` — Mọi ghế & bàn tròn đều có bóng tiếp xúc bám sàn; tầm nhìn hàng sau cùng D10-12 thấy trọn vẹn sân khấu phía dưới |
| Trên cao (`Top-Down`), Hoàng hôn & Ban ngày | **PASS** | `docs/screenshots/v50-10-top-down.png`, `docs/screenshots/v50-12-overview-sunset.png`, `docs/screenshots/v50-13-overview-day.png` — Không gian 100% mở không bị tán cây che, chuyển mượt 3 bầu không khí Đêm / Chiều / Ngày |

---

## 3. Đánh giá phần cứng & tính khả thi Photogrammetry / 3D Gaussian Splatting (Mục 22)

- **Phần cứng kiểm tra tại máy hiện tại:** `Intel(R) Iris(R) Xe Graphics` (GPU tích hợp 2 GB, không có NVIDIA CUDA, chưa cài `COLMAP`, `FFmpeg`, `Blender`).
- **Kết luận trung thực:** Không thể huấn luyện 3D Gaussian Splatting cục bộ trên máy này mà cần máy GPU NVIDIA RTX (hoặc dịch vụ cloud như **Jawset Postshot / Luma AI / Polycam**).
- **Khả năng mở rộng Hybrid:** Kiến trúc `MoMangCanvas.tsx` & `SeatingSystem.tsx` đã tách riêng hoàn toàn hệ tọa độ 868 ghế + Raycasting + Camera tầm mắt khỏi lớp hình học môi trường; khi khách hàng quay 1 video Flycam/Gimbal vòng quanh sân khấu không có khán giả và xuất file `.splat` / `.ksplat`, có thể nạp trực tiếp làm lớp nền ảnh thực 100% mà giữ nguyên toàn bộ hệ thống chọn ghế và đặt vé hiện có.
