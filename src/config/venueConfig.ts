import type { TicketTier } from '@/types/venue';

/**
 * Mơ Màng Show Tam Đảo — True-Scale 1:1 Architectural Configuration (V4.1)
 * Photogrammetrically calibrated against human & chair physical scale (0.46m chair width, 1.70m person)
 * across 53 field-capture photos (`25`, `36`, `39`, `40`, `48`, `51`), `2778.png`, and momangshow.vn photos.
 *
 * True-Scale Proportions (1 Three.js unit = 1.00 meter):
 * - Circular Wooden Stage: Ø7.20m (R = 3.60m) cantilevered deep at (0, 0.82, -11.8)
 * - Open Fore-Stage Wooden Apron: 2.10m landing (z = -8.2 to -6.1) + 5 sweeping S-wave LED stairs (z = -6.1 to -3.7)
 * - Circular Clear Glass Canopy: Ø8.60m (R = 4.30m) at y = 5.65m
 * - Front Promenade Stepping Stones: 3.30m clear width (z = -3.70 to -0.38)
 * - Seat Pitch: 0.58m–0.62m lateral center-to-center; 1.05m–1.16m row-to-row depth!
 */
export const VENUE_CONFIG = {
  /** Center of the cantilevered ROUND Ø8.70m circular wooden stage (deck y=1.12m -> A7 safe, aligned side-on with Zone C!) */
  stageCenter: { x: 0.0, y: 0.82, z: -14.4 },
  stageRadius: 4.35,
  stageCanopyHeight: 5.02,
  stageCanopyRadius: 4.95,
  /** Stage faces straight South (+Z) toward center audience A1/A2/B/E */
  stageForwardYaw: Math.PI / 2,
  stageSteps: 5,

  /** Iconic Center Living Stage Pine (rising straight through circular glass canopy!) + Left Cliff Pine + Valley Pines */
  heroPines: [
    {
      id: 'pine-stage-hero',
      name: 'Cây thông cổ thụ cánh trái sân khấu',
      x: -2.65,
      y: 1.12,
      z: -13.05,
      trunkRadius: 0.21,
      height: 11.2,
      fairyWrapHeight: 2.45,
      canopySpread: 6.0,
      branchStartFrac: 0.42,
      isStageTree: true,
    },
    {
      id: 'pine-stage-left-arch',
      name: 'Cây thông vách núi cánh trái sân khấu',
      x: -6.95,
      y: -1.8,
      z: -16.85,
      trunkRadius: 0.25,
      height: 12.6,
      fairyWrapHeight: 4.4,
      canopySpread: 6.0,
      branchStartFrac: 0.31,
      isStageTree: true,
    },
    {
      id: 'pine-cliff-west-low',
      name: 'Thông vách núi tây (dưới thung lũng)',
      x: -18.5,
      y: -11.5,
      z: -22.8,
      trunkRadius: 0.3,
      height: 11.5,
      fairyWrapHeight: 4.2,
      canopySpread: 2.8,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-north-left',
      name: 'Thông sườn núi bắc trái',
      x: -9.8,
      y: -12.8,
      z: -28.0,
      trunkRadius: 0.32,
      height: 11.8,
      fairyWrapHeight: 4.5,
      canopySpread: 3.0,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-north-right',
      name: 'Thông sườn núi bắc phải',
      x: 10.2,
      y: -12.6,
      z: -28.0,
      trunkRadius: 0.3,
      height: 11.4,
      fairyWrapHeight: 4.2,
      canopySpread: 3.0,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-far-west',
      name: 'Thông thung lũng tây xa',
      x: -24.5,
      y: -9.5,
      z: -10.8,
      trunkRadius: 0.32,
      height: 11.2,
      fairyWrapHeight: 3.8,
      canopySpread: 2.8,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
  ],

  /** Slim load-bearing steel columns cleanly capped strictly beneath Floor 2 & Floor 3 decks */
  structuralColumns: [
    // Supporting Floor 2 E0-E5 deck above B1-B4 (outer flank columns -> 100% column-free stage view for B1-B4!)
    { id: 'col-b-left', x: -8.85, y: 0.0, z: 5.45, radius: 0.085, height: 4.82 },
    { id: 'col-b-right', x: 8.85, y: 0.0, z: 5.45, radius: 0.085, height: 4.82 },
    { id: 'col-b-back-l', x: -8.85, y: 0.0, z: 12.2, radius: 0.085, height: 4.82 },
    { id: 'col-b-back-r', x: 8.85, y: 0.0, z: 12.2, radius: 0.085, height: 4.82 },
    // Supporting Right Wing D3-D10 deck above A7-A9 / Mơ Màng Coffee (aligned cleanly at z = -13.80!)
    { id: 'col-d-front-n', x: 7.95, y: 0.0, z: -13.8, radius: 0.085, height: 3.92 },
    { id: 'col-d-front-s', x: 7.95, y: 0.0, z: 0.2, radius: 0.085, height: 3.92 },
    // Supporting Floor 2 B5-B6 & Left Wing Floor 3 E7-E12 decks (sightline-safe flank placement!)
    { id: 'col-w-bar-1', x: -12.8, y: 0.0, z: 0.15, radius: 0.085, height: 2.38 },
    { id: 'col-w-bar-2', x: -6.4, y: 0.0, z: 0.15, radius: 0.085, height: 2.38 },
    { id: 'col-w-b7-n', x: -17.2, y: 3.07, z: -2.95, radius: 0.085, height: 2.88 },
    { id: 'col-w-b7-s', x: -13.5, y: 3.07, z: 6.68, radius: 0.085, height: 2.88 },
  ],

  /** Navigation spatial clamping bounds for Free Explore / First Person */
  navigationBounds: {
    minX: -23.0,
    maxX: 23.0,
    minY: 1.0,
    maxY: 28.0,
    minZ: -24.0,
    maxZ: 22.0,
  },

  seatHoldDurationSeconds: 300,
  /** No limit per order (supports full-venue group orders) */
  maxSeatsPerOrder: 9999,
} as const;

export const TIER_META: Record<
  TicketTier,
  {
    label: string;
    shortLabel: string;
    color: string;
    glow: string;
    description: string;
    defaultPrice: number;
  }
> = {
  VVIP: {
    label: 'Ghế VVIP',
    shortLabel: 'VVIP',
    color: '#EC008C',
    glow: 'rgba(236, 0, 140, 0.45)',
    description: 'Khu A1 (tầng 1 ngoài trời giật cấp) & A2 (võng lưới tầng 2 có mái che) chính diện sân khấu',
    defaultPrice: 550000,
  },
  VIP: {
    label: 'Ghế VIP',
    shortLabel: 'VIP',
    color: '#E72D35',
    glow: 'rgba(231, 45, 53, 0.45)',
    description: 'Các hàng view thoáng đẹp: A4, A7–A9 (giao lưu ca sĩ), D1–D2 và hạng đỏ khu B, C, D, E',
    defaultPrice: 450000,
  },
  Standard: {
    label: 'Standard',
    shortLabel: 'Standard',
    color: '#244DFF',
    glow: 'rgba(36, 77, 255, 0.45)',
    description: 'Khu A3, A5–A6, B2–B3 và các hàng xanh dương thuộc khu B, C, D3–D10, tầng 3 khu E',
    defaultPrice: 350000,
  },
  Economy: {
    label: 'Economy',
    shortLabel: 'Economy',
    color: '#FFA51F',
    glow: 'rgba(255, 165, 31, 0.45)',
    description: 'Hàng ghế tiết kiệm B11–B12 (tầng 2 có mái che) & E5 (tầng 3 mái che linh hoạt)',
    defaultPrice: 250000,
  },
};

export const VOUCHERS: Record<
  string,
  { code: string; label: string; type: 'percent' | 'fixed'; value: number }
> = {
  MOMANG10: { code: 'MOMANG10', label: 'Giảm 10% vé đêm nhạc (Demo)', type: 'percent', value: 10 },
  TAMDAO50K: { code: 'TAMDAO50K', label: 'Giảm 50.000đ hóa đơn (Demo)', type: 'fixed', value: 50000 },
  VVIP2026: { code: 'VVIP2026', label: 'Ưu đãi hội viên Mơ Màng 15% (Demo)', type: 'percent', value: 15 },
};
