import type { CameraPreset } from '@/types/venue';

/**
 * Calibrated Camera Presets matching the 9 Bottom Thumbnail Cards & 10 QA Reference Angles.
 * Every preset clearly frames its target seating/zone without foliage or column obstruction.
 */
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Toàn cảnh',
    shortLabel: 'Toàn cảnh',
    description: 'Góc nhìn toàn cảnh biểu tượng bên cạnh sân khấu & khán đài nhiều tầng',
    position: [-11.4, 4.7, 13.6],
    target: [2.2, 2.7, -1.6],
    fov: 46,
    thumbnailNote: 'Góc máy mô phỏng 3D tiêu chuẩn',
  },
  {
    id: 'stage',
    label: 'Sân khấu',
    shortLabel: 'Sân khấu',
    description: 'Cận cảnh sân khấu gỗ cong, cây thông đèn vàng, nhạc cụ & biển Mơ Màng Show',
    position: [1.4, 2.6, 3.8],
    target: [-7.5, 2.1, -2.5],
    fov: 45,
    thumbnailNote: 'Cận cảnh sân khấu 3D',
    accentZone: 'Sân khấu',
  },
  {
    id: 'zone-a1-a2',
    label: 'Khu A1 - A2',
    shortLabel: 'Khu A1 - A2',
    description: 'Hàng ghế nhựa cam VVIP uốn cong trực diện sát bậc sân khấu',
    position: [-4.2, 2.55, 5.6],
    target: [-0.2, 0.75, -0.3],
    fov: 48,
    thumbnailNote: 'Khu VVIP ghế cam sát sân khấu',
    accentZone: 'A1 - A2',
  },
  {
    id: 'zone-a3',
    label: 'Khu A3 (Lưới)',
    shortLabel: 'Khu A3 (Lưới)',
    description: 'Khu lưới võng thư giãn cùng gối lười nhiều màu nhìn xuống sân khấu',
    position: [-3.4, 3.1, -4.3],
    target: [-1.1, 1.35, -9.4],
    fov: 50,
    thumbnailNote: 'Khu lưới võng & gối lười',
    accentZone: 'A3',
  },
  {
    id: 'zone-a4-a5',
    label: 'Khu A4 - A5',
    shortLabel: 'Khu A4 - A5',
    description: 'Khu ghế sắt trắng hoa văn cạnh sân khấu & lối lên khu lưới',
    position: [-2.6, 2.85, -1.1],
    target: [1.2, 1.05, -5.8],
    fov: 48,
    thumbnailNote: 'Khu ghế sắt trắng A4-A5',
    accentZone: 'A4 - A5',
  },
  {
    id: 'zone-b',
    label: 'Khu B',
    shortLabel: 'Khu B',
    description: 'Khán đài có mái che B1–B12, đèn lồng giấy, ghế trắng & ghế băng đệm B4',
    position: [-0.8, 3.25, 6.2],
    target: [6.8, 2.35, 2.0],
    fov: 50,
    thumbnailNote: 'Khu B mái che & ghế băng B4',
    accentZone: 'B',
  },
  {
    id: 'zone-c',
    label: 'Khu C (Tầng trên)',
    shortLabel: 'Khu C',
    description: 'Tầng khán đài mái vòm trên cùng nhìn bao quát toàn bộ Mơ Màng Show & thung lũng',
    position: [18.8, 10.9, 2.8],
    target: [-5.8, 2.0, -2.2],
    fov: 50,
    thumbnailNote: 'Khán đài mái che tầng cao nhất',
    accentZone: 'C',
  },
  {
    id: 'zone-d',
    label: 'Khu D',
    shortLabel: 'Khu D',
    description: 'Khán đài bậc thang ngoài trời D1–D10 ghế cam kèm bàn nước & mái bạt xếp cam',
    position: [12.4, 7.85, -9.8],
    target: [-6.6, 1.85, -2.3],
    fov: 52,
    thumbnailNote: 'Góc nhìn từ khán đài bậc thang D',
    accentZone: 'D',
  },
  {
    id: 'zone-e',
    label: 'Khu E',
    shortLabel: 'Khu E',
    description: 'Hành lang tầng giữa E0–E5 & tầng cao E7–E12 với mái vòm trắng & ghế cam',
    position: [2.4, 5.8, 12.6],
    target: [10.4, 4.4, 2.2],
    fov: 48,
    thumbnailNote: 'Hành lang khán đài khu E',
    accentZone: 'E',
  },
];

/** Additional dedicated utility camera views */
export const EXTRA_CAMERA_VIEWS: Record<
  'top-down' | 'from-stage' | 'bar-walkway',
  { position: [number, number, number]; target: [number, number, number]; fov: number; label: string }
> = {
  'top-down': {
    label: 'Nhìn từ trên cao',
    position: [4.5, 34.5, 11.5],
    target: [3.2, 1.8, -1.6],
    fov: 46,
  },
  'from-stage': {
    label: 'Góc nhìn từ sân khấu về khán giả',
    position: [-3.9, 2.35, -0.8],
    target: [9.5, 4.2, -0.4],
    fov: 56,
  },
  'bar-walkway': {
    label: 'Khu quầy Bar & Lối đi',
    position: [-1.5, 2.4, 11.4],
    target: [5.2, 1.8, 7.6],
    fov: 48,
  },
};

/** Smooth Cinematic Tour keyframes */
export const CINEMATIC_TOUR_STOPS: Array<{
  title: string;
  subtitle: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  {
    title: 'Toàn cảnh Mơ Màng Show Tam Đảo',
    subtitle: 'Không gian âm nhạc nhiều tầng ôm trọn triền núi & rừng thông',
    position: [-11.8, 5.0, 14.0],
    target: [2.2, 2.7, -1.6],
  },
  {
    title: 'Sân khấu gỗ cong & Cây thông đèn vàng',
    subtitle: 'Trái tim không gian biểu diễn cùng hệ thống loa L-Acoustics',
    position: [1.2, 2.5, 4.0],
    target: [-7.5, 2.1, -2.5],
  },
  {
    title: 'Khu A1–A2 (VVIP) & Khu Lưới Võng A3',
    subtitle: 'Ghế cam sát sân khấu & góc thư giãn gối lười nhiều sắc màu',
    position: [-3.4, 3.1, -4.3],
    target: [-1.1, 1.35, -9.4],
  },
  {
    title: 'Khu B1–B4 & Quầy Bar ánh vàng',
    subtitle: 'Khán đài mái che đèn lồng giấy, ghế sắt trắng & ghế băng đệm B4',
    position: [1.8, 3.6, 9.8],
    target: [7.2, 2.5, 1.6],
  },
  {
    title: 'Khán đài bậc thang D1–D10',
    subtitle: 'Tầm nhìn điện ảnh từ tầng cao hướng thẳng xuống sân khấu & thung lũng',
    position: [14.2, 9.8, -11.4],
    target: [-6.6, 1.8, -2.3],
  },
  {
    title: 'Tầng mái vòm Khu C & Khu E',
    subtitle: 'Góc nhìn bao quát toàn bộ khán đài lung linh giữa màn sương Tam Đảo',
    position: [18.8, 10.9, 2.8],
    target: [-5.8, 2.0, -2.2],
  },
];
