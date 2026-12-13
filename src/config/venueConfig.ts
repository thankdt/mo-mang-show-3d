import type { TicketTier } from '@/types/venue';

/**
 * Mơ Màng Show Tam Đảo — Real-Venue U-Shaped 3-Wing Open-Air Architectural Configuration (V3.1)
 * Calibrated directly against 53 site photos + 28 official momangshow.vn master venue photos + 2778.png.
 * Coordinate system matches official floorplan 2778.png:
 *   -Z (North)  = Stage & Open Tam Đảo Twilight Mountain Valley Drop
 *   +Z (South)  = Center Main Audience (A1/A2 -> Lưới Võng -> B1-B4 Ground, High-Rake E0-E5 Floor 2)
 *   +X (East)   = Right Wing (A7-A9/Mơ Màng Coffee Ground, Steep Open-Air D3-D10 + C Floor 2-3 facing West -X)
 *   -X (West)   = Left Cliff Wing (A3 Net/A4-A5/Bar Ground, B5-B12 Floor 2, Steep Open-Air E7-E12 Floor 3)
 */
export const VENUE_CONFIG = {
  /** Center of the circular wooden stage beneath the ultra-clear LED-rimmed circular glass canopy */
  stageCenter: { x: 0.0, y: 0.85, z: -7.2 },
  stageRadius: 4.35,
  /** Raised ultra-clear canopy height (6.20m) so ALL back-row upper seats (D10, E5, E12, C) see 100% of stage below! */
  stageCanopyHeight: 6.2,
  stageCanopyRadius: 4.75,
  /** Stage faces straight South (+Z) toward center audience A1/A2/B/E */
  stageForwardYaw: Math.PI / 2,
  stageSteps: 5,

  /**
   * Iconic Living Stage Pine Trunk + Deep Cliffside Valley Pines (below venue rim)
   * Upper leaf canopies intentionally omitted overhead so 360° & top-down views reveal 100% of the venue!
   */
  heroPines: [
    {
      id: 'pine-stage-hero',
      name: 'Cây thông trung tâm sân khấu',
      x: 0.1,
      y: 0.85,
      z: -6.35,
      trunkRadius: 0.25,
      height: 6.1, // gracefully rises through the 6.2m circular canopy without obstructing upper views
      fairyWrapHeight: 3.9,
      canopySpread: 0.0,
      branchStartFrac: 0.95,
      isStageTree: true,
    },
    {
      id: 'pine-cliff-west-low',
      name: 'Thông vách núi tây (dưới thung lũng)',
      x: -11.5,
      y: -9.5,
      z: -15.5,
      trunkRadius: 0.3,
      height: 9.8,
      fairyWrapHeight: 4.2,
      canopySpread: 2.6,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-north-left',
      name: 'Thông sườn núi bắc trái',
      x: -6.8,
      y: -11.2,
      z: -18.5,
      trunkRadius: 0.32,
      height: 11.2,
      fairyWrapHeight: 4.5,
      canopySpread: 2.8,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-north-right',
      name: 'Thông sườn núi bắc phải',
      x: 7.4,
      y: -10.8,
      z: -18.2,
      trunkRadius: 0.3,
      height: 10.6,
      fairyWrapHeight: 4.2,
      canopySpread: 2.8,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
    {
      id: 'pine-cliff-far-west',
      name: 'Thông thung lũng tây xa',
      x: -21.0,
      y: -10.5,
      z: -8.5,
      trunkRadius: 0.32,
      height: 10.8,
      fairyWrapHeight: 3.8,
      canopySpread: 2.8,
      branchStartFrac: 0.65,
      isStageTree: false,
    },
  ],

  /** Slim structural steel columns cleanly capped strictly beneath Floor 2/3 decks (ZERO upper visual obstruction!) */
  structuralColumns: [
    // Supporting lofty Floor 2 E0-E5 deck above B1-B4 (capped cleanly at y = 4.90m!)
    { id: 'col-b-left', x: -5.4, y: 0.0, z: 3.7, radius: 0.085, height: 4.9 },
    { id: 'col-b-right', x: 5.9, y: 0.0, z: 3.7, radius: 0.085, height: 4.9 },
    { id: 'col-b-back-l', x: -5.4, y: 0.0, z: 9.2, radius: 0.085, height: 4.9 },
    { id: 'col-b-back-r', x: 5.9, y: 0.0, z: 9.2, radius: 0.085, height: 4.9 },
    // Supporting Right Wing D3-D10 deck above A7-A9 / Mơ Màng Coffee (capped cleanly at y = 4.08m!)
    { id: 'col-d-front-n', x: 7.42, y: 0.0, z: -10.6, radius: 0.085, height: 4.08 },
    { id: 'col-d-front-s', x: 7.42, y: 0.0, z: 0.2, radius: 0.085, height: 4.08 },
    // Supporting Left Wing B5-B6 & Floor 3 E7-E12 decks (capped strictly below each deck!)
    { id: 'col-w-bar-1', x: -11.4, y: 0.0, z: 0.2, radius: 0.085, height: 2.85 },
    { id: 'col-w-bar-2', x: -6.2, y: 0.0, z: 0.2, radius: 0.085, height: 2.85 },
    { id: 'col-w-b7-n', x: -11.75, y: 2.75, z: -2.4, radius: 0.085, height: 2.88 },
    { id: 'col-w-b7-s', x: -11.75, y: 2.75, z: 5.4, radius: 0.085, height: 2.88 },
  ],

  /** Navigation spatial clamping bounds for Free Explore / First Person */
  navigationBounds: {
    minX: -20.0,
    maxX: 20.5,
    minY: 1.0,
    maxY: 26.0,
    minZ: -16.5,
    maxZ: 19.5,
  },

  seatHoldDurationSeconds: 600,
  maxSeatsPerOrder: 8,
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
    description: 'Dãy ghế hồng A1–A2 thẳng sân khấu, gần nghệ sĩ nhất (gồm 01 đồ uống)',
    defaultPrice: 550000,
  },
  VIP: {
    label: 'Ghế VIP',
    shortLabel: 'VIP',
    color: '#E72D35',
    glow: 'rgba(231, 45, 53, 0.45)',
    description: 'Khu trung tâm, lưới A3, hàng đầu D/E/B tầm nhìn thuận lợi (gồm 01 đồ uống)',
    defaultPrice: 450000,
  },
  Standard: {
    label: 'Standard',
    shortLabel: 'Standard',
    color: '#244DFF',
    glow: 'rgba(36, 77, 255, 0.45)',
    description: 'Tầng giữa & khán đài thoáng rộng bao quát toàn bộ sân khấu (gồm 01 đồ uống)',
    defaultPrice: 350000,
  },
  Economy: {
    label: 'Economy',
    shortLabel: 'Economy',
    color: '#FFA51F',
    glow: 'rgba(255, 165, 31, 0.45)',
    description: 'Hàng ghế tiết kiệm ngắm trọn không gian & mây núi Tam Đảo (gồm 01 đồ uống)',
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
