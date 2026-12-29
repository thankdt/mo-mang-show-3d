import type { CameraPreset } from '@/types/venue';

/**
 * V7.4 Cinematic Immersive Camera Presets aligned to the True Cantilevered ROUND Stage (Ø8.7m, y = 1.12m, z = -14.4):
 * - A7–A9 unobstructed ground terrace beside the curved crescent apron!
 * - Zone C (y = 3.15..3.99m) looking horizontally side-on (`nhìn ngang`) straight across the ROUND circular stage!
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    shortLabel: 'Toàn cảnh',
    description: 'Phối cảnh điện ảnh từ cánh tây ôm trọn sân khấu tròn, cây thông phát sáng, lưới võng A3, Mơ Màng Coffee, vườn cẩm tú cầu & toàn bộ 3 cánh khán đài mái che D – E0–E5 – E7–E12',
    position: [-19.91, 6.96, -12.95],
    target: [1.1, 2.3, -3.9],
    fov: 56,
    thumbnailNote: 'Toàn cảnh toàn khu sân khấu & khán đài',
  },
  {
    id: 'stage',
    label: 'Sân khấu',
    shortLabel: 'Sân khấu',
    description: 'Góc nhìn chính diện điện ảnh từ hành lang đèn lồng nhìn thẳng xuyên qua lối đá bước về sân khấu tròn Ø8.7m, cây thông cổ thụ & rặng núi Tam Đảo',
    position: [-1.73, 3.68, 7.16],
    target: [0.0, 2.45, -14.0],
    fov: 56,
    thumbnailNote: 'Chính diện sân khấu tròn',
    accentZone: 'Sân khấu',
  },
  {
    id: 'zone-a1',
    label: 'Khu A1',
    shortLabel: 'Khu A1',
    description: 'Tầng 1 chính diện · 2 hàng ghế giật cấp (sau cao hơn), view thoáng dễ quan sát · Ngoài trời',
    position: [0.6, 3.85, -7.8],
    target: [0.7, 0.52, 0.65],
    fov: 52,
    thumbnailNote: 'Tầng 1 chính diện · Ngoài trời',
    accentZone: 'A1',
  },
  {
    id: 'zone-a2',
    label: 'Khu A2 (Võng lưới)',
    shortLabel: 'Khu A2',
    description: 'Tầng 2 chính diện · Hàng võng lưới đối diện sân khấu, view thoáng dễ quan sát · Có mái che',
    position: [0.7, 3.95, -2.8],
    target: [0.7, 1.15, 4.12],
    fov: 54,
    thumbnailNote: 'Tầng 2 võng lưới · Có mái che',
    accentZone: 'A2',
  },
  {
    id: 'zone-a3',
    label: 'Khu A3 (Võng lưới)',
    shortLabel: 'Khu A3 (Lưới)',
    description: 'Cánh phải ca sĩ · Hàng võng lưới thấp nên tầm nhìn hơi hạn chế · Ngoài trời',
    position: [-3.4, 3.85, -11.4],
    target: [-10.3, 0.5, -9.4],
    fov: 55,
    thumbnailNote: 'Cánh phải ca sĩ · Võng lưới ngoài trời',
    accentZone: 'A3',
  },
  {
    id: 'zone-a4-a5',
    label: 'Khu A4 - A5',
    shortLabel: 'Khu A4 - A5',
    description: 'Cánh phải ca sĩ · A4 ghế nhựa trắng gần dễ quan sát, A5 hàng ghế đen phía sau · Ngoài trời',
    position: [-4.6, 4.35, -11.2],
    target: [-10.2, 0.65, -5.6],
    fov: 55,
    thumbnailNote: 'Cánh phải ca sĩ · Ngoài trời',
    accentZone: 'A4 - A5',
  },
  {
    id: 'zone-b',
    label: 'Khu B',
    shortLabel: 'Khu B',
    description: 'Tầng 2 có mái che · B1–B4 chính diện, B5–B6 chếch phải, B7–B12 cánh phải ca sĩ (ghế đỏ view thoáng)',
    position: [2.5, 7.26, -3.43],
    target: [-3.2, 2.0, 6.8],
    fov: 58,
    thumbnailNote: 'Tầng 2 · Có mái che',
    accentZone: 'B',
  },
  {
    id: 'zone-c',
    label: 'Khu C',
    shortLabel: 'Khu C',
    description: 'Cánh trái sân khấu · Có mái che · Ghế màu đỏ view thoáng đẹp, tầm nhìn tốt hơn hạng xanh dương',
    position: [3.1, 3.12, -9.65],
    target: [10.35, 1.52, -9.65],
    fov: 54,
    thumbnailNote: 'Cánh trái sân khấu · Có mái che',
    accentZone: 'C',
  },
  {
    id: 'zone-d',
    label: 'Khu D',
    shortLabel: 'Khu D',
    description: 'D1–D2 chính diện ngoài trời view thoáng đẹp; D3–D10 cánh trái ngoài trời & mái che linh hoạt (ghế đỏ thoáng hơn xanh)',
    position: [-1.0, 6.25, -4.95],
    target: [12.4, 5.2, -6.2],
    fov: 53,
    thumbnailNote: 'D1–D2 ngoài trời · D3–D10 mái che linh hoạt',
    accentZone: 'D',
  },
  {
    id: 'zone-e',
    label: 'Khu E',
    shortLabel: 'Khu E',
    description: 'Tầng 3 mái che linh hoạt · E0–E5 chính diện giật cấp & E7–E12 cánh phải ca sĩ (hạng đỏ view thoáng hơn xanh)',
    position: [4.2, 7.85, -5.8],
    target: [-3.8, 5.9, 7.6],
    fov: 58,
    thumbnailNote: 'Tầng 3 · Mái che linh hoạt',
    accentZone: 'E',
  },
];

export const EXTRA_CAMERA_VIEWS: Record<
  'top-down' | 'from-stage' | 'bar-walkway',
  { position: [number, number, number]; target: [number, number, number]; fov: number; label: string }
> = {
  'top-down': {
    label: 'Nhìn từ trên cao',
    position: [0.0, 42.0, 14.0],
    target: [-0.4, 1.5, -5.0],
    fov: 48,
  },
  'from-stage': {
    label: 'Góc nhìn từ sân khấu về khán giả',
    position: [0.0, 2.5, -11.4],
    target: [0.0, 3.2, 8.0],
    fov: 62,
  },
  'bar-walkway': {
    label: 'Khu quầy Bar & Lối đi',
    position: [-2.8, 2.1, 2.8],
    target: [-9.6, 1.6, 0.2],
    fov: 54,
  },
};

export const CINEMATIC_TOUR_STOPS: Array<{
  title: string;
  subtitle: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  {
    title: 'Toàn cảnh Mơ Màng Show Tam Đảo — Live in the Mist',
    subtitle: 'Sân khấu gỗ tròn Ø8.7m vươn vách núi, bậc thang cung tròn vàng, cây thông đèn sao & khán đài C–D mái cam',
    position: [-8.3, 4.15, -1.35],
    target: [0.45, 2.15, -13.0],
  },
  {
    title: 'Sân khấu gỗ tròn mở giữa sương mù Tam Đảo',
    subtitle: 'Mái kính tròn ô vuông treo đèn mây, 17 chậu đèn quang học, cọc dây thừng & tia đèn xanh coban',
    position: [-0.85, 2.25, -3.45],
    target: [0.0, 2.45, -14.0],
  },
  {
    title: 'Hành lang ghế trắng A4–A5 & Lưới võng vách núi A3',
    subtitle: 'Quầy bar mái gỗ ấm, biển tròn Mơ Màng Coffee & tầm nhìn xuống thung lũng phố đèn Tam Đảo',
    position: [-11.35, 2.08, -2.75],
    target: [-0.4, 2.1, -13.4],
  },
  {
    title: 'Khu B1–B4 — 42 Đèn Lồng Tua Rua & Rèm Thác Vàng',
    subtitle: 'Không gian ấm cúng dưới trần đèn lồng cam–xanh–trắng nhìn xuyên qua bàn FOH tới sân khấu tròn',
    position: [1.5, 2.75, 8.85],
    target: [0.0, 2.1, -13.0],
  },
  {
    title: 'Khu C — Cánh Trái Sân Khấu Có Mái Che',
    subtitle: '4 hàng ghế trắng có mái che dưới trần đèn sao ấm áp nhìn ngang trọn mặt sân khấu gỗ tròn Ø8.7m',
    position: [9.2, 2.35, -9.6],
    target: [0.0, 2.05, -13.8],
  },
  {
    title: 'Khán đài D3–D10 dưới mái bạt xếp cam',
    subtitle: 'Hàng ghế cam bậc thang LED đối diện trực tiếp sân khấu tròn & rừng thông Tam Đảo bạt ngàn',
    position: [15.0, 7.6, -7.2],
    target: [-0.6, 2.15, -13.6],
  },
];
