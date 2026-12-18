# NGUỒN GỐC & GIẤY PHÉP TÀI SẢN (ASSET_LICENSES.md)

Toàn bộ tài sản 3D (`.glb`), bản đồ vật liệu PBR (`.png`), môi trường phản xạ IBL và biểu tượng trong phiên bản này đều **được sinh tự động 100% trong dự án (procedural / original)** hoặc sử dụng thư viện mã nguồn mở giấy phép thương mại an toàn — **không sử dụng bất kỳ texture hay mô hình 3D không rõ bản quyền nào từ bên ngoài.**

---

## 1. Mô hình 3D (.glb) trong `/public/models/`

| Tệp | Nguồn tạo | Giấy phép |
|---|---|---|
| `chair-orange-shell.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `chair-white-ornate.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `chair-director-fold.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `beanbag-cushion.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `bench-cushion-unit.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `stage-monitor.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `drink-table.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |
| `paper-lantern.glb` | Sinh tự động bởi `scripts/assets/build-glb-assets.mjs` | Original Project Asset (Commercial OK) |

## 2. Texture PBR (.png) trong `/public/textures/`

Tất cả 14 bản đồ Albedo / Normal / Roughness / Alpha (`stage-wood-*`, `pine-bark-*`, `pine-foliage-albedo.png`, `b4-cushion-*`, `hammock-net-albedo.png`, `concrete-*`, `tropical-mural-albedo.png`) được tạo thuật toán bởi `scripts/assets/generate-textures.mjs` — **100% Original Project Assets, không vướng bản quyền bên thứ ba**.

## 3. Tài liệu tham chiếu do chủ dự án cung cấp trong `/references/`

- `references/target-ui-night.png` — Ảnh thiết kế giao diện 3D mục tiêu (chỉ dùng làm tài liệu đối chiếu nội bộ, **không** dùng làm ảnh nền 3D giả trong ứng dụng).
- `references/momang-venue-tour.mp4` — Video tham quan địa điểm thực tế do người dùng cung cấp (chỉ dùng phân tích kiến trúc & đánh giá Photogrammetry).

## 4. Phông chữ & Thư viện mã nguồn mở

| Thành phần | Giấy phép |
|---|---|
| Google Fonts (`Be Vietnam Pro`, `Cormorant Garamond`, `Playfair Display`, `Dancing Script` + bản cục bộ `/public/fonts/*.ttf` dùng cho Troika GPU SDF 3D) | SIL Open Font License 1.1 (OFL) |
| `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing` | MIT License |
| `react`, `react-dom`, `zustand`, `tailwindcss`, `vite`, `vitest`, `express`, `ws`, `qrcode` | MIT License |
| `lucide-react` | ISC License |
