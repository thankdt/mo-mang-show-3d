# KIẾN TRÚC HỆ THỐNG — MƠ MÀNG SHOW DIGITAL TWIN 3D (V2.0)

## 1. Tổng quan kiến trúc

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Vite + Tailwind)"]
        UI["Luxury UI (Desktop / Mobile)<br/>TopNavBar • LeftToolbar • BottomPresetStrip • RightSidebar"]
        Map2D["Sơ đồ 2D SVG Tương tác<br/>(868 ghế • Zoom/Pan)"]
        Store["Zustand Store (Single Source of Truth)<br/>useVenueStore.ts"]
        Engine["3D Engine (Three.js + R3F + Drei + Postprocessing)"]
        Compare["Split-Viewport Seat Comparison<br/>(1 WebGL Context + gl.setScissor)"]
    end

    subgraph SceneModules["20 Nhóm Đối Tượng Digital Twin (/src/scene)"]
        Terrain["MountainTerrain & Sky Shader"]
        Stage["CurvedStage + 5 LED Steps + Band + Monitors"]
        Arch["AmphitheaterTiers + StructuralAndFacilities"]
        Veg["PineForestAndFoliage (Alpha Needles + 1100+ Fairy Bulbs)"]
        Seats["SeatingSystem (5 InstancedMesh GLB Groups)"]
        Light["CinematicLighting (Night / Sunset / Day + Lightformer IBL + Bloom)"]
        Cam["CameraRig (5 Modes: Overview, Free, FPS, Seat View, Tour)"]
    end

    subgraph Backend["Anti-Double-Booking Server (/server/index.mjs)"]
        REST["Express REST API<br/>/api/shows/:id/seats, /hold, /release, /orders/demo-confirm"]
        WS["WebSocket Broadcaster (/ws)<br/>Đồng bộ trạng thái ghế real-time"]
        Lock["Atomic Seat Lock Engine + TTL Expiry Sweep"]
    end

    UI <--> Store
    Map2D <--> Store
    Engine <--> Store
    Compare <--> Store
    Engine --> SceneModules
    Store <--> REST
    Store <--> WS
    REST --> Lock
    Lock --> WS
```

## 2. Phân tách 20 nhóm đối tượng Digital Twin

| # | Nhóm đối tượng | Module đảm nhiệm | Kỹ thuật tối ưu |
|---|---|---|---|
| 1 | Địa hình & sườn núi | `src/scene/terrain/MountainTerrain.tsx` | Sloped procedural mesh + sky shader |
| 2 | Sân khấu | `src/scene/stage/CurvedStage.tsx` | Custom polar extruded curved deck + 5 bậc LED |
| 3 | Khán đài | `src/scene/architecture/AmphitheaterTiers.tsx` | Multi-tier polar slabs (`A`, `B`, `C`, `D`, `E`) |
| 4 | Hệ thống ghế | `src/scene/seating/SeatingSystem.tsx` | 5 `InstancedMesh` từ 5 file `.glb` thật + raycast |
| 5 | Kết cấu thép | `src/scene/architecture/StructuralAndFacilities.tsx` | H-beam columns + roof trusses + pergola |
| 6 | Cầu thang | `src/scene/architecture/StructuralAndFacilities.tsx` | `IlluminatedStaircase` có LED cổ bậc |
| 7 | Lan can | `src/scene/architecture/StructuralAndFacilities.tsx` | `CurvedRailing` dọc mọi tầng ban công |
| 8 | Mái che | `src/scene/architecture/AmphitheaterTiers.tsx` | Mái polycarbonate Khu C, bạt xếp cam Khu D, mái vòm trắng Khu E |
| 9 | Quầy bar | `src/scene/architecture/StructuralAndFacilities.tsx` | Quầy gỗ LED gầm, kệ rượu/ly phát sáng, máy espresso |
| 10 | Quầy vé | `src/scene/architecture/StructuralAndFacilities.tsx` | `TicketBooth` + cổng vòm gỗ trắng |
| 11 | Khu lưới võng | `src/scene/architecture/AmphitheaterTiers.tsx` | Texture lưới thừng alpha-masked + `beanbag-cushion.glb` |
| 12 | Cây cối (Thông Tam Đảo) | `src/scene/vegetation/PineForestAndFoliage.tsx` | Thân uốn lượn vỏ cây normal map + cành Tube + tán lá alpha `InstancedMesh` |
| 13 | Hoa trang trí | `CurvedStage.tsx` & `StructuralAndFacilities.tsx` | Trụ hoa cẩm tú cầu/hồng hai bên sân khấu + bồn hoa vách núi |
| 14 | Hệ thống đèn | `CinematicLighting.tsx` & `PineForestAndFoliage.tsx` | 1 `InstancedMesh` cho >1.100 bóng đèn dây + ≤4 dynamic PointLight |
| 15 | Hệ thống âm thanh | `src/scene/stage/CurvedStage.tsx` | 5 loa monitor `stage-monitor.glb` + 2 tháp loa PA L-Acoustics |
| 16 | Nội thất | `AmphitheaterTiers.tsx` | Bàn nước tròn `drink-table.glb` instanced, đèn lồng giấy `paper-lantern.glb`, ghế băng đệm B4 |
| 17 | Biển hiệu | `useVenueTextures.ts` & `CurvedStage.tsx` | CanvasTexture phát sáng độ phân giải cao ("Mơ Màng Show", "Mơ Màng Cafe & Bar", "QUẦY VÉ") |
| 18 | Không gian thung lũng | `src/scene/terrain/MountainTerrain.tsx` | 3 lớp dãy núi xa + 220 đốm đèn thị trấn `InstancedMesh` + exponential fog |
| 19 | Công trình dưới sân khấu | `src/scene/stage/CurvedStage.tsx` | Bệ móng kết cấu tối dưới vách sân khấu |
| 20 | Lối đi kết nối | `AmphitheaterTiers.tsx` & `StructuralAndFacilities.tsx` | Hành lang gỗ trung tâm, 5 cụm cầu thang nối thông 4 cao độ |

## 3. Chiến lược tối ưu WebGL & 3 mức đồ họa

- **Instancing triệt để:** 868 ghế chỉ tiêu tốn số ít draw call theo 5 loại `.glb`; 1.100+ bóng đèn dây dùng đúng **1 draw call**; toàn bộ tán thông alpha-masked dùng **1 draw call**; toàn bộ bàn nước tròn dùng **1 draw call**.
- **Giới hạn đèn động:** Toàn cảnh chỉ dùng 1 `DirectionalLight`, 1 `HemisphereLight`, 1 `AmbientLight`, 4 `PointLight` chiến lược và 1 procedural `<Environment><Lightformer /></Environment>` (không tải HDRI từ CDN ngoài gây lỗi).
- **3 cấu hình đồ họa:**
  - `ULTRA`: DPR `[1, 2]`, Shadow `2048px`, `EffectComposer` MSAA 4x + Bloom + Vignette, mật độ lá & đèn dây tối đa.
  - `HIGH`: DPR `[1, 1.5]`, Shadow `1024px`, Bloom mipmapBlur (MSAA 0), giữ trọn kiến trúc.
  - `MOBILE`: DPR `[0.85, 1.15]`, tắt shadow động & Bloom hậu kỳ, giảm mật độ bóng đèn/lá nền 50%, giữ nguyên 100% 868 ghế & toàn bộ tương tác.

## 4. Kiến trúc mở rộng Backend thương mại (PostgreSQL + Redis)

Phiên bản hiện tại chạy trực tiếp với `server/index.mjs` (Express + WebSocket atomic lock in-memory) để kiểm chứng đồng bộ nhiều tab và khóa chống trùng ghế. Khi triển khai thương mại:

1. **PostgreSQL:** Bảng `show_seats` với ràng buộc `UNIQUE(show_id, seat_id)`, cột `status`, `locked_by`, `locked_until`, `order_id`. Giao dịch khóa ghế dùng `SELECT ... FOR UPDATE SKIP LOCKED` hoặc `UPDATE ... WHERE status = 'available' OR locked_until < NOW()`.
2. **Redis:** Lưu TTL lock nhanh (`SET seat:{showId}:{seatId} {clientId} NX EX 600`) và Pub/Sub đồng bộ WebSocket giữa nhiều node backend.
3. **Thanh toán Idempotent:** Bảng `payment_webhooks` lưu khóa `provider_tx_id UNIQUE`, chỉ đánh dấu `sold` sau khi xác thực chữ ký HMAC của cổng thanh toán chính thức và kiểm tra lại số tiền phía server.
