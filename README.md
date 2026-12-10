# MƠ MÀNG SHOW TAM ĐẢO — DIGITAL TWIN 3D EXPERIENCE (V2.0)

Nền tảng trải nghiệm không gian sân khấu kỹ thuật số 3D tương tác **360°** kết hợp **Virtual Tour, Digital Twin, Chọn ghế trực quan, Ngồi thử tại tầm mắt, So sánh góc nhìn 2 ghế** và **Đặt vé QR** cho **Mơ Màng Show — Tam Đảo, Vĩnh Phúc**.

---

## 1. Tính năng nổi bật

- **Môi trường 3D WebGL 2 thực thụ** (Three.js + React Three Fiber + PBR + GLB):
  - Địa hình triền núi & thung lũng Tam Đảo kèm ánh đèn thị trấn xa và lớp sương mù độ sâu.
  - Sân khấu gỗ cong 5 bậc thang LED vàng ấm, cây thông lớn mọc xuyên sân khấu quấn đèn dây xoắn, biển hiệu phát sáng **Mơ Màng Show**, dàn nhạc cụ sống động (trống acoustic, piano/keyboard, guitar, micro, giá nhạc, 5 loa monitor L-Acoustics `.glb`, dàn hoa trang trí).
  - Kiến trúc khán đài nhiều tầng bám theo địa hình: **A1–A9** (ghế nhựa cam cong, khu lưới võng gối lười A3, ghế sắt trắng hoa văn A4–A5, ghế xếp A7–A9), **B1–B12** (mái che đèn lồng giấy, tranh tường nhiệt đới, **ghế băng gỗ cong đệm hoa văn chàm B4**), **E0–E5** (hàng E0 ghế cam + mái vòm trắng), **D1–D10** & **E7–E12** (khán đài bậc thang LED kèm bàn nước tròn & mái bạt xếp cam), **C (Tầng trên)** mái vòm polycarbonate, Quầy Bar & Quầy Vé ánh vàng, hệ thống cầu thang LED và lan can phủ dây leo xanh.
- **Số hóa toàn bộ 868 ghế mô phỏng thuộc 44 nhóm** (`A1–A9`, `B1–B12`, `C`, `D1–D10`, `E0–E5`, `E7–E12`), đồng bộ **hai chiều** giữa 3D `InstancedMesh` (5 mẫu ghế `.glb` riêng biệt) và **Sơ đồ 2D SVG tương tác** zoom/pan.
- **2 chế độ hiển thị ghế:** `Chân thực (Realistic View)` giữ nguyên màu vật liệu ghế thật và `Hạng vé (Ticket View)` phủ màu phân hạng VVIP / VIP / Standard / Economy; trạng thái ghế được phân biệt thêm bằng vòng sáng 3D & dấu chéo (không chỉ dựa vào màu sắc).
- **5 chế độ Camera 360°:** `Overview 360°`, `Free Explore (WASD)`, `First Person (Đi bộ)`, `Seat View (Tầm mắt ghế xoay đầu 360°)` và `Cinematic Tour` tự động.
- **So sánh góc nhìn 2 ghế song song** bằng 1 WebGL context (scissor split-screen), cho phép xoay đầu từng ghế và chọn mua ngay.
- **3 môi trường ánh sáng chuyển mượt:** `Ban đêm` (mặc định), `Hoàng hôn`, `Ban ngày`.
- **3 mức đồ họa tối ưu:** `ULTRA` / `HIGH` / `MOBILE` tự nhận diện thiết bị + tùy chỉnh thủ công + dự phòng Sơ đồ 2D khi thiết bị không hỗ trợ WebGL.
- **Quy trình đặt vé & Backend chống trùng ghế:** Chọn nhiều ghế, tìm 2 ghế liền nhau, giữ chỗ atomic qua API + đồng bộ trạng thái real-time WebSocket + đồng hồ đếm ngược 10 phút + áp dụng mã ưu đãi mẫu (`MOMANG10`, `TAMDAO50K`, `VVIP2026`) + xuất **vé điện tử QR Code**.

---

## 2. Cấu trúc thư mục

```text
├── references/                 # Tài liệu gốc (ảnh giao diện mục tiêu, video thực tế)
├── public/
│   ├── models/                 # 8 mô hình binary .glb (5 loại ghế, loa monitor, bàn nước, đèn lồng)
│   ├── textures/               # 14 bản đồ PBR (gỗ, vỏ thông, lá thông alpha, đệm B4, lưới võng, bê tông, mural)
│   ├── data/                   # File xuất seats-868.json và sơ đồ tĩnh venue-map-2d.svg
│   └── images/presets/         # Ảnh chụp trực tiếp góc máy từ renderer 3D
├── scripts/
│   ├── assets/                 # Generator tạo texture PBR, biên dịch .glb & xuất JSON/SVG
│   ├── blender/                # Script Blender Python tự động hóa bake/export GLB
│   └── reconstruction/         # Script phân tích khung hình video cho Photogrammetry/3DGS
├── server/                     # Node.js Express + WebSocket server giữ chỗ chống trùng ghế
├── src/
│   ├── config/                 # venueConfig.ts, lightingConfig.ts, cameraPresets.ts
│   ├── data/                   # seatsData.ts (868 ghế / 44 nhóm), showsData.ts (lịch diễn mẫu)
│   ├── scene/                  # 3D Digital Twin: terrain, stage, architecture, seating, vegetation, lighting, cameras
│   ├── features/               # seat-map (2D SVG), seat-view (HUD), comparison, booking (QR)
│   ├── components/             # Desktop/Mobile UI & trang phụ
│   ├── store/                  # Zustand state manager
│   └── services/               # REST & WebSocket client
├── tests/                      # Vitest automated test suite
└── docs/                       # ARCHITECTURE.md, ASSUMPTIONS.md, ASSET_LICENSES.md, TEST_REPORT.md
```

---

## 3. Hướng dẫn cài đặt & chạy dự án

### Yêu cầu môi trường
- Node.js `>= 20.x` (đã kiểm thử trên Node `v24.19.0`)

### Cài đặt & Khởi chạy phát triển
```bash
npm install

# (Tùy chọn) Tạo lại toàn bộ texture PBR và mô hình binary .glb
npm run assets:all

# Terminal 1: Chạy server giữ chỗ & đồng bộ WebSocket chống trùng ghế (cổng 4001)
npm run dev:server

# Terminal 2: Chạy giao diện 3D Vite (cổng 5173)
npm run dev
```

Mở trình duyệt tại: `http://127.0.0.1:5173`

### Kiểm thử & Build sản xuất
```bash
npm run typecheck
npm test
npm run build
```

---

## 4. Hướng dẫn vận hành & tùy biến

### A. Thay đổi vị trí ghế, cao độ hoặc kích thước kiến trúc
- Mở [src/config/venueConfig.ts](src/config/venueConfig.ts) để điều chỉnh tâm sân khấu (`stageCenter`), bán kính (`stageRadius`), vị trí cây thông (`heroPines`), cột thép (`structuralColumns`) và thời gian giữ ghế (`seatHoldDurationSeconds`).
- Mở [src/data/seatsData.ts](src/data/seatsData.ts) và chỉnh thông số trong mảng `ARC_GROUP_SPECS` (`radius`, `elevation`, `thetaStart`, `thetaEnd`, `count`, `seatType`, `tier`, `map2D`). Toàn bộ 3D, tầm mắt camera, kiểm tra vật cản và sơ đồ 2D sẽ tự động cập nhật đồng bộ.

### B. Cập nhật lịch diễn & giá vé
- Frontend: chỉnh `DEMO_SHOWS` trong [src/data/showsData.ts](src/data/showsData.ts).
- Backend: đồng bộ `SHOW_CATALOG` trong [server/index.mjs](server/index.mjs) (máy chủ luôn tự tính giá vé, không tin giá gửi từ client).

### C. Nâng cấp mô hình 3D (.glb) & Texture PBR
- Thay trực tiếp bất kỳ tệp `.glb` nào trong `public/models/` (giữ nguyên tên tệp & định hướng mặt trước `+Z`, đáy chân ghế đặt tại `y = 0`).
- Hoặc chạy pipeline Blender Python khi có Blender 4.x:
  ```bash
  blender --background --python scripts/blender/generate_momang_assets.py
  ```
- Nâng cấp texture PBR tại `public/textures/` (giữ chuẩn sRGB cho Albedo, Linear cho Normal/Roughness).

---

## 5. Tài liệu kỹ thuật đi kèm

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Kiến trúc hệ thống 3D, hiệu năng & backend chống trùng ghế.
- [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) — Phân tách rõ dữ liệu đã xác minh và thông số mô phỏng.
- [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md) — Nguồn gốc và giấy phép toàn bộ tài sản 3D/texture.
- [docs/PHOTOGRAMMETRY_EVALUATION.md](docs/PHOTOGRAMMETRY_EVALUATION.md) — Đánh giá khả năng Photogrammetry & Gaussian Splatting từ video thực tế.
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — Báo cáo kiểm thử chức năng, kiểm thử hình ảnh 10 góc và hiệu năng.
