import type { CameraPreset } from '@/types/venue';

/**
 * Calibrated V4.1 True-Scale 1:1 Camera Presets matching Ø7.20m Stage & True Row Spacing!
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    shortLabel: 'Toàn cảnh',
    description: 'Toàn cảnh điện ảnh chuẩn tỷ lệ thật 1:1 — sân khấu Ø7.2m, bậc sóng vàng, lối đi đá rộng 2.4m & 3 cánh khán đài',
    position: [-9.2, 7.6, 4.2],
    target: [1.6, 2.3, -6.4],
    fov: 50,
    thumbnailNote: 'Toàn cảnh tỷ lệ thật V4.1',
  },
  {
    id: 'stage',
    label: 'Sân khấu',
    shortLabel: 'Sân khấu',
    description: 'Chính diện sân khấu gỗ tròn Ø7.2m hướng thung lũng xanh coban, 5 bậc sóng LED & mái kính trong suốt',
    position: [-0.7, 2.25, -0.4],
    target: [0.0, 2.25, -9.0],
    fov: 50,
    thumbnailNote: 'Chính diện sân khấu tỷ lệ thật',
    accentZone: 'Sân khấu',
  },
  {
    id: 'zone-a1-a2',
    label: 'Khu A1 - A2',
    shortLabel: 'Khu A1 - A2',
    description: 'Hàng ghế cam VVIP A1–A2 bước hàng 1.05m nhìn qua lối đi lát đá vào sân khấu & khán đài D',
    position: [-5.6, 2.3, 3.0],
    target: [1.5, 1.4, -5.0],
    fov: 50,
    thumbnailNote: 'Khu VVIP ghế cam A1–A2',
    accentZone: 'A1 - A2',
  },
  {
    id: 'zone-a3',
    label: 'Khu A3 (Lưới)',
    shortLabel: 'Khu A3 (Lưới)',
    description: 'Khu lưới võng gối lười vách thung lũng A3 trải dài 9m nhìn trực diện sang sân khấu',
    position: [-13.8, 2.8, -3.4],
    target: [-1.4, 1.8, -8.6],
    fov: 52,
    thumbnailNote: 'Khu lưới võng & gối lười A3',
    accentZone: 'A3',
  },
  {
    id: 'zone-a4-a5',
    label: 'Khu A4 - A5',
    shortLabel: 'Khu A4 - A5',
    description: 'Hành lang ghế trắng & ghế đạo diễn A4–A5 dọc vách núi trái giãn chuẩn 0.58m/ghế',
    position: [-12.2, 2.45, -2.2],
    target: [-0.4, 2.0, -7.8],
    fov: 52,
    thumbnailNote: 'Hành lang ghế trắng A4–A5',
    accentZone: 'A4 - A5',
  },
  {
    id: 'zone-b',
    label: 'Khu B',
    shortLabel: 'Khu B',
    description: 'Khán đài mái che B1–B4 trần cao thoáng dưới đèn lồng giấy & rèm đèn thác vàng',
    position: [2.8, 3.3, 10.6],
    target: [0.0, 1.9, -7.2],
    fov: 54,
    thumbnailNote: 'Khu B đèn lồng & ghế trắng',
    accentZone: 'B',
  },
  {
    id: 'zone-c',
    label: 'Khu C (Tầng trên)',
    shortLabel: 'Khu C',
    description: 'Tầng trên C cánh Đông-Bắc mở thoáng nhìn trực diện xuống mặt sân khấu & thung lũng',
    position: [9.4, 5.8, -14.8],
    target: [-0.5, 1.8, -8.2],
    fov: 52,
    thumbnailNote: 'Tầng trên Khu C không vật cản',
    accentZone: 'C',
  },
  {
    id: 'zone-d',
    label: 'Khu D',
    shortLabel: 'Khu D',
    description: 'Khán đài D3–D10 rộng 14.2m (bước hàng 1.16m, lối đi giữa 1.15m) nhìn trọn sân khấu Ø7.2m phía dưới',
    position: [15.4, 8.2, -5.8],
    target: [-0.8, 1.8, -8.4],
    fov: 54,
    thumbnailNote: 'Khán đài D chuẩn tỷ lệ thật',
    accentZone: 'D',
  },
  {
    id: 'zone-e',
    label: 'Khu E',
    shortLabel: 'Khu E',
    description: 'Tầng 2–3 E0–E5 & E7–E12 bước hàng rộng 1.15m chuẩn ảnh thực tế 39 nhìn trọn toàn khu',
    position: [-7.4, 8.2, 10.2],
    target: [0.8, 2.0, -7.2],
    fov: 54,
    thumbnailNote: 'Tầng trên Khu E chuẩn bước hàng',
    accentZone: 'E',
  },
];

export const EXTRA_CAMERA_VIEWS: Record<
  'top-down' | 'from-stage' | 'bar-walkway',
  { position: [number, number, number]; target: [number, number, number]; fov: number; label: string }
> = {
  'top-down': {
    label: 'Nhìn từ trên cao',
    position: [0.0, 39.0, 14.0],
    target: [-0.4, 1.5, -1.8],
    fov: 48,
  },
  'from-stage': {
    label: 'Góc nhìn từ sân khấu về khán giả',
    position: [0.0, 2.2, -6.2],
    target: [0.0, 3.4, 8.5],
    fov: 62,
  },
  'bar-walkway': {
    label: 'Khu quầy Bar & Lối đi',
    position: [-2.8, 2.2, 2.8],
    target: [-9.6, 1.5, 0.4],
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
    title: 'Toàn cảnh Mơ Màng Show Tam Đảo (Tỷ lệ 1:1)',
    subtitle: 'Sân khấu gỗ tròn Ø7.2m, 5 bậc sóng vàng, lối đi lát đá & 3 cánh khán đài chuẩn thực tế',
    position: [-9.2, 7.6, 4.2],
    target: [1.6, 2.3, -6.4],
  },
  {
    title: 'Sân khấu mở hướng thung lũng Tam Đảo',
    subtitle: 'Mái kính tròn Ø8.6m treo đèn mây, cỏ đèn bồ công anh & biển Mơ Màng Show',
    position: [-0.7, 2.25, -0.4],
    target: [0.0, 2.25, -9.0],
  },
  {
    title: 'Hành lang vách núi A3 (Lưới võng) & A4–A5',
    subtitle: 'Khu gối lười vươn ra thung lũng mây & dãy ghế trắng thoáng rộng',
    position: [-13.8, 2.8, -3.4],
    target: [-1.4, 1.8, -8.6],
  },
  {
    title: 'Khu B1–B4 Đèn Lồng & Rèm Đèn Thác Vàng',
    subtitle: 'Trần cao thoáng dưới rèm đèn thác vàng & bàn mixer FOH',
    position: [2.8, 3.3, 10.6],
    target: [0.0, 1.9, -7.2],
  },
  {
    title: 'Khán đài D3–D10 chuẩn bước hàng 1.16m',
    subtitle: 'Bố trí bàn tròn & lối đi giữa đúng thực tế — mọi hàng ghế sau thấy trọn sân khấu',
    position: [15.4, 8.2, -5.8],
    target: [-0.8, 1.8, -8.4],
  },
  {
    title: 'Tầng 2 & Tầng 3 Khu E0–E12 Mở Thoáng',
    subtitle: 'Toàn cảnh 868 ghế dưới bầu trời sao & dây đèn Tam Đảo',
    position: [-7.4, 8.2, 10.2],
    target: [0.8, 2.0, -7.2],
  },
];
