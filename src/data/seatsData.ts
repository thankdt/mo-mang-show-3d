import { VENUE_CONFIG } from '@/config/venueConfig';
import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

const BEANBAG_COLORS = [
  '#E91E63', // magenta pink
  '#FF9800', // warm amber orange
  '#29B6F6', // sky turquoise
  '#EF4444', // coral red
  '#FACC15', // sunny yellow
  '#8B5CF6', // violet
  '#22C55E', // meadow green
  '#FB7185', // rose
];

interface ArcGroupSpec {
  groupCode: string;
  zoneLabel: string;
  section: 'A' | 'B' | 'C' | 'D' | 'E';
  count: number;
  tier: TicketTier;
  seatType: SeatModelType;
  radius: number;
  elevation: number;
  thetaStart: number;
  thetaEnd: number;
  shelter: 'covered' | 'semi-covered' | 'open-air';
  rowIndex?: number;
  /** 2D SVG map row layout */
  map2D: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

const S = VENUE_CONFIG.stageCenter;

/**
 * Exact 44 seat groups summing to 868 simulated seats (matching Master Spec Section 9).
 * Groups: A1–A9 (9), B1–B12 (12), C (1, split into 3 physical arcs), D1–D10 (10), E0–E5 (6), E7–E12 (6) => 44 groups.
 */
const ARC_GROUP_SPECS: ArcGroupSpec[] = [
  // ======================== KHU A (A1–A9: 166 seats) ========================
  {
    groupCode: 'A1',
    zoneLabel: 'A1 - A2',
    section: 'A',
    count: 22,
    tier: 'VVIP',
    seatType: 'orange-shell',
    radius: 6.3,
    elevation: 0.08,
    thetaStart: -0.36,
    thetaEnd: 0.64,
    shelter: 'open-air',
    map2D: { x0: 170, y0: 184, x1: 432, y1: 184 },
  },
  {
    groupCode: 'A2',
    zoneLabel: 'A1 - A2',
    section: 'A',
    count: 24,
    tier: 'VVIP',
    seatType: 'orange-shell',
    radius: 7.3,
    elevation: 0.24,
    thetaStart: -0.39,
    thetaEnd: 0.67,
    shelter: 'open-air',
    map2D: { x0: 164, y0: 198, x1: 438, y1: 198 },
  },
  {
    groupCode: 'A3',
    zoneLabel: 'A3 (Lưới)',
    section: 'A',
    count: 12,
    tier: 'VVIP',
    seatType: 'hammock-beanbag',
    radius: 8.85,
    elevation: 1.15,
    thetaStart: -0.98,
    thetaEnd: -0.53,
    shelter: 'open-air',
    map2D: { x0: 76, y0: 80, x1: 168, y1: 80 },
  },
  {
    groupCode: 'A4',
    zoneLabel: 'A4 - A5',
    section: 'A',
    count: 18,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 8.5,
    elevation: 0.64,
    thetaStart: -0.54,
    thetaEnd: -0.10,
    shelter: 'open-air',
    map2D: { x0: 76, y0: 108, x1: 184, y1: 108 },
  },
  {
    groupCode: 'A5',
    zoneLabel: 'A4 - A5',
    section: 'A',
    count: 18,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 9.45,
    elevation: 0.84,
    thetaStart: -0.56,
    thetaEnd: -0.10,
    shelter: 'open-air',
    map2D: { x0: 76, y0: 124, x1: 184, y1: 124 },
  },
  {
    groupCode: 'A6',
    zoneLabel: 'A6',
    section: 'A',
    count: 18,
    tier: 'Standard',
    seatType: 'orange-shell',
    radius: 11.75,
    elevation: 2.55,
    thetaStart: -1.04,
    thetaEnd: -0.56,
    shelter: 'open-air',
    map2D: { x0: 42, y0: 72, x1: 42, y1: 162 },
  },
  {
    groupCode: 'A7',
    zoneLabel: 'A7 - A9',
    section: 'A',
    count: 18,
    tier: 'VIP',
    seatType: 'director-fold',
    radius: 8.45,
    elevation: 0.42,
    thetaStart: -0.05,
    thetaEnd: 0.68,
    shelter: 'open-air',
    map2D: { x0: 416, y0: 68, x1: 416, y1: 144 },
  },
  {
    groupCode: 'A8',
    zoneLabel: 'A7 - A9',
    section: 'A',
    count: 18,
    tier: 'VIP',
    seatType: 'director-fold',
    radius: 9.45,
    elevation: 0.60,
    thetaStart: -0.06,
    thetaEnd: 0.70,
    shelter: 'open-air',
    map2D: { x0: 430, y0: 68, x1: 430, y1: 144 },
  },
  {
    groupCode: 'A9',
    zoneLabel: 'A7 - A9',
    section: 'A',
    count: 18,
    tier: 'VIP',
    seatType: 'director-fold',
    radius: 10.45,
    elevation: 0.78,
    thetaStart: -0.06,
    thetaEnd: 0.72,
    shelter: 'open-air',
    map2D: { x0: 444, y0: 68, x1: 444, y1: 144 },
  },

  // ======================== KHU B (B1–B12: 236 seats) ========================
  {
    groupCode: 'B1',
    zoneLabel: 'B1 - B4',
    section: 'B',
    count: 20,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 12.6,
    elevation: 1.56,
    thetaStart: 0.20,
    thetaEnd: 0.62,
    shelter: 'covered',
    map2D: { x0: 168, y0: 244, x1: 436, y1: 244 },
  },
  {
    groupCode: 'B2',
    zoneLabel: 'B1 - B4',
    section: 'B',
    count: 20,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 13.55,
    elevation: 1.74,
    thetaStart: 0.20,
    thetaEnd: 0.62,
    shelter: 'covered',
    map2D: { x0: 168, y0: 258, x1: 436, y1: 258 },
  },
  {
    groupCode: 'B3',
    zoneLabel: 'B1 - B4',
    section: 'B',
    count: 20,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 14.5,
    elevation: 1.92,
    thetaStart: 0.20,
    thetaEnd: 0.62,
    shelter: 'covered',
    map2D: { x0: 168, y0: 272, x1: 436, y1: 272 },
  },
  {
    groupCode: 'B4',
    zoneLabel: 'B1 - B4',
    section: 'B',
    count: 20,
    tier: 'VVIP',
    seatType: 'bench-cushion',
    radius: 15.6,
    elevation: 2.26,
    thetaStart: 0.19,
    thetaEnd: 0.63,
    shelter: 'covered',
    map2D: { x0: 168, y0: 292, x1: 436, y1: 292 },
  },
  {
    groupCode: 'B5',
    zoneLabel: 'B5 - B6',
    section: 'B',
    count: 16,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 12.6,
    elevation: 2.88,
    thetaStart: 0.64,
    thetaEnd: 0.87,
    shelter: 'covered',
    map2D: { x0: 112, y0: 202, x1: 112, y1: 274 },
  },
  {
    groupCode: 'B6',
    zoneLabel: 'B5 - B6',
    section: 'B',
    count: 16,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 13.55,
    elevation: 3.06,
    thetaStart: 0.64,
    thetaEnd: 0.87,
    shelter: 'covered',
    map2D: { x0: 126, y0: 202, x1: 126, y1: 274 },
  },
  {
    groupCode: 'B7',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 20,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 12.3,
    elevation: 2.15,
    thetaStart: -0.45,
    thetaEnd: 0.17,
    shelter: 'covered',
    map2D: { x0: 36, y0: 200, x1: 36, y1: 396 },
  },
  {
    groupCode: 'B8',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 20,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 13.2,
    elevation: 2.31,
    thetaStart: -0.45,
    thetaEnd: 0.17,
    shelter: 'covered',
    map2D: { x0: 48, y0: 200, x1: 48, y1: 396 },
  },
  {
    groupCode: 'B9',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 20,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 14.1,
    elevation: 2.47,
    thetaStart: -0.45,
    thetaEnd: 0.17,
    shelter: 'covered',
    map2D: { x0: 60, y0: 200, x1: 60, y1: 396 },
  },
  {
    groupCode: 'B10',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 22,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 15.0,
    elevation: 2.63,
    thetaStart: -0.46,
    thetaEnd: 0.18,
    shelter: 'covered',
    map2D: { x0: 72, y0: 200, x1: 72, y1: 396 },
  },
  {
    groupCode: 'B11',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 22,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 15.9,
    elevation: 2.79,
    thetaStart: -0.46,
    thetaEnd: 0.18,
    shelter: 'covered',
    map2D: { x0: 84, y0: 200, x1: 84, y1: 396 },
  },
  {
    groupCode: 'B12',
    zoneLabel: 'B7 - B12',
    section: 'B',
    count: 20,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 16.8,
    elevation: 2.95,
    thetaStart: -0.45,
    thetaEnd: 0.17,
    shelter: 'covered',
    map2D: { x0: 96, y0: 200, x1: 96, y1: 396 },
  },

  // ======================== KHU D (D1–D10: 200 seats — steep unobstructed rake!) ========================
  {
    groupCode: 'D1',
    zoneLabel: 'D1 - D2',
    section: 'D',
    count: 18,
    tier: 'VIP',
    seatType: 'orange-shell',
    radius: 17.7,
    elevation: 5.25,
    thetaStart: -0.60,
    thetaEnd: 0.02,
    shelter: 'semi-covered',
    map2D: { x0: 462, y0: 56, x1: 462, y1: 146 },
  },
  {
    groupCode: 'D2',
    zoneLabel: 'D1 - D2',
    section: 'D',
    count: 18,
    tier: 'VIP',
    seatType: 'orange-shell',
    radius: 18.5,
    elevation: 5.61,
    thetaStart: -0.60,
    thetaEnd: 0.02,
    shelter: 'semi-covered',
    map2D: { x0: 474, y0: 56, x1: 474, y1: 146 },
  },
  {
    groupCode: 'D3',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Standard',
    seatType: 'orange-shell',
    radius: 19.3,
    elevation: 5.97,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 486, y0: 56, x1: 486, y1: 146 },
  },
  {
    groupCode: 'D4',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Standard',
    seatType: 'orange-shell',
    radius: 20.1,
    elevation: 6.33,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 498, y0: 56, x1: 498, y1: 146 },
  },
  {
    groupCode: 'D5',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Standard',
    seatType: 'orange-shell',
    radius: 20.9,
    elevation: 6.69,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 510, y0: 56, x1: 510, y1: 146 },
  },
  {
    groupCode: 'D6',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Standard',
    seatType: 'orange-shell',
    radius: 21.7,
    elevation: 7.05,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 522, y0: 56, x1: 522, y1: 146 },
  },
  {
    groupCode: 'D7',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 22.5,
    elevation: 7.41,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 534, y0: 56, x1: 534, y1: 146 },
  },
  {
    groupCode: 'D8',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 20,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 23.3,
    elevation: 7.77,
    thetaStart: -0.61,
    thetaEnd: 0.03,
    shelter: 'semi-covered',
    map2D: { x0: 546, y0: 56, x1: 546, y1: 146 },
  },
  {
    groupCode: 'D9',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 22,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 24.1,
    elevation: 8.13,
    thetaStart: -0.62,
    thetaEnd: 0.04,
    shelter: 'semi-covered',
    map2D: { x0: 558, y0: 56, x1: 558, y1: 146 },
  },
  {
    groupCode: 'D10',
    zoneLabel: 'D3 - D10',
    section: 'D',
    count: 22,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 24.9,
    elevation: 8.49,
    thetaStart: -0.62,
    thetaEnd: 0.04,
    shelter: 'semi-covered',
    map2D: { x0: 570, y0: 56, x1: 570, y1: 146 },
  },

  // ======================== KHU E0–E5 (114 seats) ========================
  {
    groupCode: 'E0',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'VIP',
    seatType: 'orange-shell',
    radius: 16.5,
    elevation: 3.30,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'semi-covered',
    map2D: { x0: 168, y0: 320, x1: 436, y1: 320 },
  },
  {
    groupCode: 'E1',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'VIP',
    seatType: 'white-ornate',
    radius: 17.4,
    elevation: 3.55,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'covered',
    map2D: { x0: 168, y0: 334, x1: 436, y1: 334 },
  },
  {
    groupCode: 'E2',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 18.2,
    elevation: 3.75,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'covered',
    map2D: { x0: 168, y0: 348, x1: 436, y1: 348 },
  },
  {
    groupCode: 'E3',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 19.0,
    elevation: 3.95,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'covered',
    map2D: { x0: 168, y0: 362, x1: 436, y1: 362 },
  },
  {
    groupCode: 'E4',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 19.8,
    elevation: 4.15,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'covered',
    map2D: { x0: 168, y0: 376, x1: 436, y1: 376 },
  },
  {
    groupCode: 'E5',
    zoneLabel: 'E0 - E5',
    section: 'E',
    count: 19,
    tier: 'Standard',
    seatType: 'white-ornate',
    radius: 20.6,
    elevation: 4.35,
    thetaStart: 0.08,
    thetaEnd: 0.60,
    shelter: 'covered',
    map2D: { x0: 168, y0: 390, x1: 436, y1: 390 },
  },

  // ======================== KHU E7–E12 (110 seats) ========================
  {
    groupCode: 'E7',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 18,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 21.5,
    elevation: 5.05,
    thetaStart: 0.08,
    thetaEnd: 0.56,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 320, x1: 576, y1: 320 },
  },
  {
    groupCode: 'E8',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 18,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 22.3,
    elevation: 5.38,
    thetaStart: 0.08,
    thetaEnd: 0.56,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 334, x1: 576, y1: 334 },
  },
  {
    groupCode: 'E9',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 18,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 23.1,
    elevation: 5.71,
    thetaStart: 0.08,
    thetaEnd: 0.56,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 348, x1: 576, y1: 348 },
  },
  {
    groupCode: 'E10',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 18,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 23.9,
    elevation: 6.04,
    thetaStart: 0.08,
    thetaEnd: 0.56,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 362, x1: 576, y1: 362 },
  },
  {
    groupCode: 'E11',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 19,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 24.7,
    elevation: 6.37,
    thetaStart: 0.08,
    thetaEnd: 0.57,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 376, x1: 576, y1: 376 },
  },
  {
    groupCode: 'E12',
    zoneLabel: 'E7 - E12',
    section: 'E',
    count: 19,
    tier: 'Economy',
    seatType: 'orange-shell',
    radius: 25.5,
    elevation: 6.70,
    thetaStart: 0.08,
    thetaEnd: 0.57,
    shelter: 'semi-covered',
    map2D: { x0: 472, y0: 390, x1: 576, y1: 390 },
  },
];

/** Compute modeled sightline intersection against Hero Pine & Structural Steel Columns */
function evaluateSightlineObstruction(sx: number, sy: number, sz: number): string | null {
  const tx = S.x;
  const tz = S.z;
  const dx = tx - sx;
  const dz = tz - sz;
  const segLenSq = dx * dx + dz * dz;
  if (segLenSq < 0.01) return null;

  const checkCylinder = (cx: number, cz: number, minY: number, maxY: number, rad: number) => {
    const t = Math.max(0.05, Math.min(0.95, ((cx - sx) * dx + (cz - sz) * dz) / segLenSq));
    const px = sx + dx * t;
    const pz = sz + dz * t;
    const py = sy + (S.y + 1.1 - sy) * t;
    const dist = Math.hypot(px - cx, pz - cz);
    return dist < rad && py >= minY && py <= maxY;
  };

  for (const pine of VENUE_CONFIG.heroPines) {
    if (checkCylinder(pine.x, pine.z, pine.y, pine.y + pine.height * 0.72, pine.trunkRadius + 0.56)) {
      return `Gần trục ${pine.name.toLowerCase()} (ước lượng mô phỏng)`;
    }
  }
  for (const col of VENUE_CONFIG.structuralColumns) {
    if (checkCylinder(col.x, col.z, col.y, col.y + col.height, col.radius + 0.24)) {
      return 'Gần trục cột kết cấu thép (ước lượng mô phỏng)';
    }
  }
  // Note front-row stage monitor proximity on center A1 seats
  const dist2D = Math.hypot(sx - S.x, sz - S.z);
  if (dist2D < 6.6 && sy < 1.35) {
    return 'Sát mép trước sân khấu & loa monitor (thông số mô phỏng)';
  }
  return null;
}

function buildSeatRecord(
  spec: {
    id: string;
    groupCode: string;
    zoneLabel: string;
    section: 'A' | 'B' | 'C' | 'D' | 'E';
    seatNumber: number;
    rowIndex: number;
    seatType: SeatModelType;
    tier: TicketTier;
    x: number;
    y: number;
    z: number;
    shelter: 'covered' | 'semi-covered' | 'open-air';
    aisleProximity: 'aisle' | 'near-aisle' | 'middle';
    mapX: number;
    mapY: number;
    realisticAccentHex?: string;
  }
): SeatRecord {
  const dx = S.x - spec.x;
  const dz = S.z - spec.z;
  const yaw = Math.atan2(dx, dz);
  const eyeOffset =
    spec.seatType === 'hammock-beanbag'
      ? 0.74
      : spec.seatType === 'bench-cushion'
        ? 0.88
        : 1.08;
  const eyeY = spec.y + eyeOffset;
  const distanceToStage = Math.round(Math.hypot(dx, eyeY - (S.y + 0.8), dz) * 10) / 10;

  // Compute angle relative to stage forward axis (+X rotated by stageForwardYaw)
  const seatAngle = Math.atan2(spec.z - S.z, spec.x - S.x);
  const offsetDeg = Math.round(Math.abs(((seatAngle - VENUE_CONFIG.stageForwardYaw) * 180) / Math.PI));

  return {
    id: spec.id,
    groupCode: spec.groupCode,
    zoneLabel: spec.zoneLabel,
    section: spec.section,
    seatNumber: spec.seatNumber,
    rowIndex: spec.rowIndex,
    seatType: spec.seatType,
    tier: spec.tier,
    position: {
      x: Math.round(spec.x * 1000) / 1000,
      y: Math.round(spec.y * 1000) / 1000,
      z: Math.round(spec.z * 1000) / 1000,
    },
    yaw: Math.round(yaw * 1000) / 1000,
    elevation: Math.round(spec.y * 100) / 100,
    eyePosition: {
      x: Math.round((spec.x + Math.sin(yaw) * 0.08) * 1000) / 1000,
      y: Math.round(eyeY * 1000) / 1000,
      z: Math.round((spec.z + Math.cos(yaw) * 0.08) * 1000) / 1000,
    },
    lookTarget: {
      x: S.x + 0.5,
      y: S.y + 1.15,
      z: S.z + 0.1,
    },
    distanceToStage,
    viewAngleOffsetDeg: offsetDeg,
    shelter: spec.shelter,
    aisleProximity: spec.aisleProximity,
    obstructionNote: evaluateSightlineObstruction(spec.x, eyeY, spec.z),
    map2D: {
      x: Math.round(spec.mapX * 10) / 10,
      y: Math.round(spec.mapY * 10) / 10,
    },
    realisticAccentHex: spec.realisticAccentHex,
  };
}

function generateAllSeats(): SeatRecord[] {
  const result: SeatRecord[] = [];
  let beanIdx = 0;

  // 1. All single-arc groups (43 groups: A1..A9, B1..B12, D1..D10, E0..E5, E7..E12)
  for (const spec of ARC_GROUP_SPECS) {
    for (let i = 0; i < spec.count; i++) {
      const t = spec.count > 1 ? i / (spec.count - 1) : 0.5;
      const theta = spec.thetaStart + (spec.thetaEnd - spec.thetaStart) * t;

      // Subtle organic curvature wave on B4 curved lounge bench!
      const radiusOffset =
        spec.groupCode === 'B4' ? Math.sin(t * Math.PI * 2.5) * 0.24 : 0;
      const r = spec.radius + radiusOffset;
      const x = S.x + Math.cos(theta) * r;
      const z = S.z + Math.sin(theta) * r;

      const mapX = spec.map2D.x0 + (spec.map2D.x1 - spec.map2D.x0) * t;
      const mapY = spec.map2D.y0 + (spec.map2D.y1 - spec.map2D.y0) * t;

      const seatNum = i + 1;
      const padded = seatNum < 10 ? `0${seatNum}` : `${seatNum}`;
      const aisleProximity: 'aisle' | 'near-aisle' | 'middle' =
        i === 0 || i === spec.count - 1
          ? 'aisle'
          : i <= 2 || i >= spec.count - 3
            ? 'near-aisle'
            : 'middle';

      result.push(
        buildSeatRecord({
          id: `${spec.groupCode}-${padded}`,
          groupCode: spec.groupCode,
          zoneLabel: spec.zoneLabel,
          section: spec.section,
          seatNumber: seatNum,
          rowIndex: spec.rowIndex ?? 0,
          seatType: spec.seatType,
          tier: spec.tier,
          x,
          y: spec.elevation,
          z,
          shelter: spec.shelter,
          aisleProximity,
          mapX,
          mapY,
          realisticAccentHex:
            spec.seatType === 'hammock-beanbag'
              ? BEANBAG_COLORS[beanIdx++ % BEANBAG_COLORS.length]
              : undefined,
        })
      );
    }
  }

  // 2. Group C (Top Roofed Grandstand — 42 seats arranged in 3 dramatic elevated rows of 14 each)
  const cRows = [
    { rowIndex: 0, radius: 25.8, elevation: 8.90, count: 14, mapY: 204 },
    { rowIndex: 1, radius: 26.75, elevation: 9.35, count: 14, mapY: 218 },
    { rowIndex: 2, radius: 27.7, elevation: 9.80, count: 14, mapY: 232 },
  ];
  let cNum = 1;
  for (const row of cRows) {
    for (let i = 0; i < row.count; i++) {
      const t = i / (row.count - 1);
      const theta = -0.44 + (0.34 - -0.44) * t;
      const x = S.x + Math.cos(theta) * row.radius;
      const z = S.z + Math.sin(theta) * row.radius;
      const padded = cNum < 10 ? `0${cNum}` : `${cNum}`;
      const aisleProximity: 'aisle' | 'near-aisle' | 'middle' =
        i === 0 || i === row.count - 1
          ? 'aisle'
          : i <= 1 || i >= row.count - 2
            ? 'near-aisle'
            : 'middle';
      result.push(
        buildSeatRecord({
          id: `C-${padded}`,
          groupCode: 'C',
          zoneLabel: 'C (Tầng trên)',
          section: 'C',
          seatNumber: cNum,
          rowIndex: row.rowIndex,
          seatType: 'orange-shell',
          tier: row.rowIndex === 0 ? 'Standard' : 'Economy',
          x,
          y: row.elevation,
          z,
          shelter: 'covered',
          aisleProximity,
          mapX: 470 + t * 104,
          mapY: row.mapY,
        })
      );
      cNum++;
    }
  }

  return result;
}

export const ALL_SEATS: SeatRecord[] = generateAllSeats();

export const SEATS_BY_ID: Record<string, SeatRecord> = Object.fromEntries(
  ALL_SEATS.map((s) => [s.id, s])
);

export const SEAT_GROUPS: string[] = Array.from(new Set(ALL_SEATS.map((s) => s.groupCode)));

export const MACRO_ZONES: Array<{ label: string; section: SeatRecord['section']; count: number }> = (() => {
  const map = new Map<string, { section: SeatRecord['section']; count: number }>();
  for (const s of ALL_SEATS) {
    const existing = map.get(s.zoneLabel);
    if (existing) {
      existing.count++;
    } else {
      map.set(s.zoneLabel, { section: s.section, count: 1 });
    }
  }
  return Array.from(map.entries()).map(([label, v]) => ({ label, ...v }));
})();

/**
 * Generate deterministic per-show demo availability map (available / sold / reserved / unavailable)
 * so every concert displays realistic lively booking state without randomness flicker.
 */
export function buildInitialShowStatuses(seedOffset: number): Record<string, SeatStatus> {
  const map: Record<string, SeatStatus> = {};
  for (let i = 0; i < ALL_SEATS.length; i++) {
    const seat = ALL_SEATS[i];
    const h = ((i * 2654435761 + seedOffset * 97531) >>> 0) % 100;
    if (h < 14) {
      map[seat.id] = 'sold';
    } else if (h < 18) {
      map[seat.id] = 'reserved';
    } else if (h === 99 && seat.section !== 'A') {
      map[seat.id] = 'unavailable';
    } else {
      map[seat.id] = 'available';
    }
  }
  // Ensure showcase highlight seat A1-10 (from reference screenshot!) is always initially available
  map['A1-10'] = 'available';
  map['A1-11'] = 'available';
  map['A3-05'] = 'available';
  map['B4-10'] = 'available';
  map['D5-10'] = 'available';
  map['C-07'] = 'available';
  return map;
}
