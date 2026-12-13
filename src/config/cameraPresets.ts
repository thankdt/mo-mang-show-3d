import type { CameraPreset } from '@/types/venue';

/**
 * Calibrated V3.1 Open-Air Cinematic Camera Presets!
 * Zero tree canopy obstruction, zero foreground pillars/chair backs, panoramic 100% visibility of all tiers.
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    shortLabel: 'Toàn cảnh',
    description: 'Toàn cảnh điện ảnh 100% tràn viền bao quát sân khấu mái kính tròn, bậc sóng LED vàng, thung lũng Tam Đảo & 3 cánh khán đài mở thoáng',
    position: [-8.6, 7.2, 3.2],
    target: [1.5, 2.4, -5.2],
    fov: 52,
    thumbnailNote: 'Toàn cảnh điện ảnh V4.0',
  },
  {
    id: 'stage',
    label: 'Sân khấu',
    shortLabel: 'Sân khấu',
    description: 'Chính diện sân khấu gỗ tròn hướng thung lũng xanh coban, bậc sóng S phát sáng, cỏ đèn bồ công anh & biển Mơ Màng Show',
    position: [-0.8, 2.25, 0.8],
    target: [0.0, 2.35, -7.6],
    fov: 52,
    thumbnailNote: 'Chính diện sân khấu mở hướng thung lũng',
    accentZone: 'Sân khấu',
  },
  {
    id: 'zone-a1-a2',
    label: 'Khu A1 - A2',
    shortLabel: 'Khu A1 - A2',
    description: 'Hàng ghế cam VVIP A1–A2 sát lối đi chính diện sân khấu, nhìn bao quát cả cánh khán đài D',
    position: [-5.4, 2.3, 2.2],
    target: [1.4, 1.5, -3.4],
    fov: 50,
    thumbnailNote: 'Khu VVIP ghế cam A1–A2',
    accentZone: 'A1 - A2',
  },
  {
    id: 'zone-a3',
    label: 'Khu A3 (Lưới)',
    shortLabel: 'Khu A3 (Lưới)',
    description: 'Khu lưới võng gối lười vách thung lũng A3 nhìn trọn sân khấu & khán đài đối diện',
    position: [-12.2, 2.65, -3.4],
    target: [-1.8, 1.9, -7.0],
    fov: 52,
    thumbnailNote: 'Khu lưới võng & gối lười A3',
    accentZone: 'A3',
  },
  {
    id: 'zone-a4-a5',
    label: 'Khu A4 - A5',
    shortLabel: 'Khu A4 - A5',
    description: 'Hành lang ghế trắng & ghế đạo diễn A4–A5 dọc vách núi trái hướng thẳng bậc sóng sân khấu',
    position: [-10.8, 2.4, -3.1],
    target: [-0.6, 2.1, -6.4],
    fov: 52,
    thumbnailNote: 'Hành lang ghế trắng A4–A5',
    accentZone: 'A4 - A5',
  },
  {
    id: 'zone-b',
    label: 'Khu B',
    shortLabel: 'Khu B',
    description: 'Khán đài mái che B1–B4 cao thoáng dưới đèn lồng giấy, rèm đèn thác vàng & bàn mixer FOH nhìn trọn sân khấu',
    position: [2.6, 3.25, 7.6],
    target: [-0.2, 2.0, -5.6],
    fov: 54,
    thumbnailNote: 'Khu B đèn lồng & tầm nhìn thoáng',
    accentZone: 'B',
  },
  {
    id: 'zone-c',
    label: 'Khu C (Tầng trên)',
    shortLabel: 'Khu C',
    description: 'Tầng trên C mở thoáng không cột chắn nhìn trực diện xuống toàn bộ mặt sân khấu & thung lũng',
    position: [8.3, 5.85, -12.4],
    target: [-0.8, 1.85, -6.2],
    fov: 52,
    thumbnailNote: 'Tầng trên Khu C không vật cản',
    accentZone: 'C',
  },
  {
    id: 'zone-d',
    label: 'Khu D',
    shortLabel: 'Khu D',
    description: 'Khán đài bậc thang dốc đứng D3–D10 mở trời nhìn thấy trọn vẹn mặt sân khấu, ban nhạc & biển hiệu phía dưới',
    position: [13.2, 8.95, -4.4],
    target: [-1.0, 1.85, -6.4],
    fov: 54,
    thumbnailNote: 'Khán đài dốc Khu D thấy trọn sân khấu',
    accentZone: 'D',
  },
  {
    id: 'zone-e',
    label: 'Khu E',
    shortLabel: 'Khu E',
    description: 'Tầng 2–3 mở thoáng E0–E5 & E7–E12 độ dốc cao nhìn toàn vẹn sân khấu & toàn cảnh 3 cánh khán đài',
    position: [-6.6, 8.2, 7.2],
    target: [0.6, 2.0, -5.8],
    fov: 54,
    thumbnailNote: 'Tầng trên Khu E tầm nhìn toàn vẹn',
    accentZone: 'E',
  },
];

export const EXTRA_CAMERA_VIEWS: Record<
  'top-down' | 'from-stage' | 'bar-walkway',
  { position: [number, number, number]; target: [number, number, number]; fov: number; label: string }
> = {
  'top-down': {
    label: 'Nhìn từ trên cao',
    position: [0.0, 32.0, 12.5],
    target: [0.0, 1.8, -1.8],
    fov: 48,
  },
  'from-stage': {
    label: 'Góc nhìn từ sân khấu về khán giả',
    position: [0.0, 2.25, -4.6],
    target: [0.0, 3.6, 7.2],
    fov: 62,
  },
  'bar-walkway': {
    label: 'Khu quầy Bar & Lối đi',
    position: [-2.4, 2.2, 2.4],
    target: [-8.4, 1.5, 0.2],
    fov: 50,
  },
};

export const CINEMATIC_TOUR_STOPS: Array<{
  title: string;
  subtitle: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  {
    title: 'Toàn cảnh Mơ Màng Show Tam Đảo',
    subtitle: 'Không gian mở 360° lộng lẫy giữa mây núi Tam Đảo với sân khấu bậc sóng vàng & 3 cánh khán đài',
    position: [-10.2, 7.6, 5.6],
    target: [1.8, 2.5, -4.6],
  },
  {
    title: 'Sân khấu mở hướng thung lũng Tam Đảo',
    subtitle: 'Bậc gỗ uốn sóng LED vàng ấm, cỏ đèn bồ công anh, hoa sen phát sáng & mái kính trong suốt',
    position: [-0.8, 2.25, 0.8],
    target: [0.0, 2.35, -7.6],
  },
  {
    title: 'Hành lang vách núi A3 (Lưới võng) & A4–A5',
    subtitle: 'Sàn lưới võng gối lười & dãy ghế trắng dọc vách thung lũng mây',
    position: [-12.2, 2.65, -3.4],
    target: [-1.8, 1.9, -7.0],
  },
  {
    title: 'Khu B1–B4 Đèn Lồng & Rèm Đèn Thác Vàng',
    subtitle: 'Trần cao thoáng dưới rèm đèn thác vàng nhìn trọn sân khấu & ban nhạc',
    position: [2.6, 3.25, 7.6],
    target: [-0.2, 2.0, -5.6],
  },
  {
    title: 'Khán đài bậc thang D3–D10 Mở Trời',
    subtitle: 'Độ dốc bậc thang tiêu chuẩn nhà hát — mọi hàng ghế sau nhìn thấy trọn vẹn sân khấu phía dưới',
    position: [13.2, 8.95, -4.4],
    target: [-1.0, 1.85, -6.4],
  },
  {
    title: 'Tầng 2 & Tầng 3 Khu E0–E12 Mở Thoáng',
    subtitle: 'Bao quát toàn bộ không gian 868 ghế & bầu trời sao Tam Đảo',
    position: [-6.6, 8.2, 7.2],
    target: [0.6, 2.0, -5.8],
  },
];
