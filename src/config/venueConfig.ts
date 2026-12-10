import type { TicketTier } from '@/types/venue';

/**
 * Mơ Màng Show Tam Đảo — Centralized Spatial & Architectural Configuration
 * All dimensions and elevations are calibrated simulated estimates derived from
 * reference imagery & venue walkthrough footage (see docs/ASSUMPTIONS.md).
 * Adjust values here to recalibrate the Digital Twin without modifying scene logic.
 */
export const VENUE_CONFIG = {
  /** Primary focal center of the curved wooden stage */
  stageCenter: { x: -7.2, y: 0.92, z: -2.4 },
  /** Stage deck outer radius (meters) */
  stageRadius: 4.95,
  /** Stage front lip forward-facing direction vector (toward amphitheater center) */
  stageForwardYaw: 0.24, // faces roughly +X with slight +Z sweep
  /** Number of concentric curved wooden steps descending from stage */
  stageSteps: 5,
  stageStepDepth: 0.36,
  stageStepHeight: 0.184,

  /** Hero Tam Đảo Pine Trees (world coordinates, radius, height) */
  heroPines: [
    {
      id: 'pine-stage-hero',
      name: 'Cây thông trung tâm sân khấu',
      x: -5.35,
      y: 0.85,
      z: -1.45,
      trunkRadius: 0.34,
      height: 15.2,
      fairyWrapHeight: 5.8,
      canopySpread: 5.4,
      isStageTree: true,
    },
    {
      id: 'pine-mid-right',
      name: 'Cây thông lối đi giữa khán đài',
      x: 6.4,
      y: 0.4,
      z: 6.2,
      trunkRadius: 0.26,
      height: 13.6,
      fairyWrapHeight: 4.5,
      canopySpread: 4.4,
      isStageTree: false,
    },
    {
      id: 'pine-back-left',
      name: 'Cây thông sườn đồi trái',
      x: -7.6,
      y: 0.2,
      z: -11.4,
      trunkRadius: 0.32,
      height: 15.0,
      fairyWrapHeight: 4.0,
      canopySpread: 5.0,
      isStageTree: false,
    },
    {
      id: 'pine-upper-center',
      name: 'Cây thông tầng khán đài D-E',
      x: 3.4,
      y: 3.1,
      z: -13.2,
      trunkRadius: 0.30,
      height: 14.5,
      fairyWrapHeight: 4.2,
      canopySpread: 4.8,
      isStageTree: false,
    },
    {
      id: 'pine-stage-valley',
      name: 'Cây thông triền thung lũng',
      x: -16.4,
      y: -2.6,
      z: -1.8,
      trunkRadius: 0.34,
      height: 15.2,
      fairyWrapHeight: 3.2,
      canopySpread: 5.2,
      isStageTree: false,
    },
  ],

  /** Structural steel columns cleanly capped to their exact roof beams (zero uncapped spikes!) */
  structuralColumns: [
    { id: 'col-b-1', x: 5.1, y: 1.5, z: 3.6, radius: 0.11, height: 2.72 },
    { id: 'col-b-2', x: 6.4, y: 1.5, z: -0.6, radius: 0.11, height: 2.72 },
    { id: 'col-b-3', x: 5.2, y: 1.5, z: -4.8, radius: 0.11, height: 2.95 },
    { id: 'col-b-4', x: 2.3, y: 1.5, z: -8.3, radius: 0.11, height: 2.95 },
    { id: 'col-e-1', x: 10.6, y: 3.1, z: 5.8, radius: 0.11, height: 2.75 },
    { id: 'col-e-2', x: 11.8, y: 3.1, z: 0.5, radius: 0.11, height: 2.75 },
    { id: 'col-c-1', x: 16.4, y: 8.6, z: 4.5, radius: 0.12, height: 3.55 },
    { id: 'col-c-2', x: 17.5, y: 8.6, z: -1.8, radius: 0.12, height: 3.55 },
    { id: 'col-c-3', x: 15.5, y: 8.6, z: -8.2, radius: 0.12, height: 3.55 },
    { id: 'col-c-4', x: 11.2, y: 8.6, z: -13.6, radius: 0.12, height: 3.55 },
  ],

  /** Navigation spatial clamping bounds for Free Explore / First Person */
  navigationBounds: {
    minX: -14.5,
    maxX: 24.5,
    minY: 1.0,
    maxY: 20.0,
    minZ: -20.5,
    maxZ: 18.5,
  },

  /** Seat hold timeout in seconds (10 minutes, configurable) */
  seatHoldDurationSeconds: 600,
  /** Maximum seats allowed per single checkout order */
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
    description: 'Sát sân khấu chính diện, khu lưới võng & ghế băng B4',
    defaultPrice: 550000,
  },
  VIP: {
    label: 'Ghế VIP',
    shortLabel: 'VIP',
    color: '#E72D35',
    glow: 'rgba(231, 45, 53, 0.45)',
    description: 'Tầm nhìn trực diện cân bằng âm thanh L-Acoustics',
    defaultPrice: 450000,
  },
  Standard: {
    label: 'Standard',
    shortLabel: 'Standard',
    color: '#244DFF',
    glow: 'rgba(36, 77, 255, 0.45)',
    description: 'Tầng giữa thoáng rộng, bao quát toàn bộ sân khấu',
    defaultPrice: 350000,
  },
  Economy: {
    label: 'Economy',
    shortLabel: 'Economy',
    color: '#FFA51F',
    glow: 'rgba(255, 165, 31, 0.45)',
    description: 'Khán đài trên cao ngắm trọn không gian & mây núi Tam Đảo',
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
