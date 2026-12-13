import { VENUE_CONFIG } from '@/config/venueConfig';
import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

const BEANBAG_COLORS = [
  '#EAB308', // warm golden yellow (photo 17)
  '#EF4444', // crimson red
  '#EC4899', // magenta pink
  '#38BDF8', // turquoise cyan
  '#F97316', // sunset orange
  '#A855F7', // violet
];

const S = VENUE_CONFIG.stageCenter;

/**
 * Compute modeled sightline ray check against Hero Stage Pine & slim perimeter steel columns.
 * Never claims legally guaranteed unobstructed view; always surfaces modeled approximation transparently.
 */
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
    const py = sy + (S.y + 1.15 - sy) * t;
    const dist = Math.hypot(px - cx, pz - cz);
    return dist < rad && py >= minY && py <= maxY;
  };

  for (const pine of VENUE_CONFIG.heroPines) {
    if (checkCylinder(pine.x, pine.z, pine.y, pine.y + pine.height * 0.72, pine.trunkRadius + 0.34)) {
      return `Gần trục ${pine.name.toLowerCase()} (ước lượng mô phỏng)`;
    }
  }
  for (const col of VENUE_CONFIG.structuralColumns) {
    if (checkCylinder(col.x, col.z, col.y, col.y + col.height, col.radius + 0.20)) {
      return 'Gần trục cột kết cấu thép (ước lượng mô phỏng)';
    }
  }
  return null;
}

function makeSeat(params: {
  groupCode: string;
  seatNumber: number;
  zoneLabel: string;
  section: 'A' | 'B' | 'C' | 'D' | 'E';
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
}): SeatRecord {
  const padded = params.seatNumber < 10 ? `0${params.seatNumber}` : `${params.seatNumber}`;
  const dx = S.x - params.x;
  const dz = S.z - params.z;
  const yaw = Math.atan2(dx, dz);
  const eyeOffset =
    params.seatType === 'hammock-beanbag'
      ? 0.72
      : params.seatType === 'bench-cushion'
        ? 0.88
        : 1.06;
  const eyeY = params.y + eyeOffset;
  const distanceToStage = Math.round(Math.hypot(dx, eyeY - (S.y + 0.9), dz) * 10) / 10;

  // Angle from stage straight-ahead South axis (+Z)
  const seatAngle = Math.atan2(params.z - S.z, params.x - S.x);
  const offsetDeg = Math.round(Math.abs(((seatAngle - VENUE_CONFIG.stageForwardYaw) * 180) / Math.PI));

  return {
    id: `${params.groupCode}-${padded}`,
    groupCode: params.groupCode,
    zoneLabel: params.zoneLabel,
    section: params.section,
    seatNumber: params.seatNumber,
    rowIndex: params.rowIndex,
    seatType: params.seatType,
    tier: params.tier,
    position: {
      x: Math.round(params.x * 1000) / 1000,
      y: Math.round(params.y * 1000) / 1000,
      z: Math.round(params.z * 1000) / 1000,
    },
    yaw: Math.round(yaw * 1000) / 1000,
    elevation: Math.round(params.y * 100) / 100,
    eyePosition: {
      x: Math.round((params.x + Math.sin(yaw) * 0.08) * 1000) / 1000,
      y: Math.round(eyeY * 1000) / 1000,
      z: Math.round((params.z + Math.cos(yaw) * 0.08) * 1000) / 1000,
    },
    lookTarget: {
      x: S.x,
      y: S.y + 1.25,
      z: S.z,
    },
    distanceToStage,
    viewAngleOffsetDeg: Math.min(90, offsetDeg),
    shelter: params.shelter,
    aisleProximity: params.aisleProximity,
    obstructionNote: evaluateSightlineObstruction(params.x, eyeY, params.z),
    map2D: {
      x: Math.round(params.mapX * 10) / 10,
      y: Math.round(params.mapY * 10) / 10,
    },
    realisticAccentHex: params.realisticAccentHex,
  };
}

/**
 * Generates ALL 868 EXACT SEATS across ALL 44 OFFICIAL GROUPS matching `2778.png`
 * and calibrated to the real 3-Wing U-Shaped Mơ Màng Show Tam Đảo architecture (53 site photos).
 */
function generateAllSeats(): SeatRecord[] {
  const seats: SeatRecord[] = [];
  let beanIdx = 0;

  // =========================================================================
  // 1. CENTER FRONT: A1 (36: 1..18 front, 36..19 back) & A2 (12: 1..12) — VVIP Orange Shells
  // =========================================================================
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const x = -4.2 + t * 10.6;
    const mapX = 286 + t * 206;
    const prox = i === 0 || i === 17 ? 'aisle' : i <= 2 || i >= 15 ? 'near-aisle' : 'middle';
    // Row 1: A1-01..A1-18
    seats.push(
      makeSeat({
        groupCode: 'A1',
        seatNumber: i + 1,
        zoneLabel: 'A1 - A2',
        section: 'A',
        rowIndex: 0,
        seatType: 'orange-shell',
        tier: 'VVIP',
        x,
        y: 0.25,
        z: -0.15,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 244,
      })
    );
    // Row 2: A1-36 down to A1-19 left-to-right (exact numbering on 2778.png!)
    seats.push(
      makeSeat({
        groupCode: 'A1',
        seatNumber: 36 - i,
        zoneLabel: 'A1 - A2',
        section: 'A',
        rowIndex: 1,
        seatType: 'orange-shell',
        tier: 'VVIP',
        x,
        y: 0.48,
        z: 0.65,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 256,
      })
    );
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    seats.push(
      makeSeat({
        groupCode: 'A2',
        seatNumber: i + 1,
        zoneLabel: 'A1 - A2',
        section: 'A',
        rowIndex: 0,
        seatType: 'orange-shell',
        tier: 'VVIP',
        x: -4.2 + t * 7.2,
        y: 0.72,
        z: 1.42,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 11 ? 'aisle' : 'middle',
        mapX: 286 + t * 136,
        mapY: 268,
      })
    );
  }

  // =========================================================================
  // 2. LEFT CLIFF WING: A3 (10 Net Beanbags), A4 (40: 1..20, 21..40), A5 (12), A6 (17)
  // =========================================================================
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    seats.push(
      makeSeat({
        groupCode: 'A3',
        seatNumber: i + 1,
        zoneLabel: 'A3 (Lưới)',
        section: 'A',
        rowIndex: 0,
        seatType: 'hammock-beanbag',
        tier: 'VIP',
        x: -13.2 + t * 7.4,
        y: 0.36,
        z: -7.45,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 9 ? 'aisle' : 'middle',
        mapX: 112 + t * 106,
        mapY: 162,
        realisticAccentHex: BEANBAG_COLORS[beanIdx++ % BEANBAG_COLORS.length],
      })
    );
  }
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    const x = -13.8 + t * 8.4;
    const mapX = 108 + t * 144;
    const prox = i === 0 || i === 19 ? 'aisle' : i <= 2 || i >= 17 ? 'near-aisle' : 'middle';
    seats.push(
      makeSeat({
        groupCode: 'A4',
        seatNumber: i + 1,
        zoneLabel: 'A4 - A5',
        section: 'A',
        rowIndex: 0,
        seatType: 'white-ornate',
        tier: 'VIP',
        x,
        y: 0.36,
        z: -5.45,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 189,
      })
    );
    seats.push(
      makeSeat({
        groupCode: 'A4',
        seatNumber: 21 + i,
        zoneLabel: 'A4 - A5',
        section: 'A',
        rowIndex: 1,
        seatType: 'white-ornate',
        tier: 'VIP',
        x,
        y: 0.54,
        z: -4.45,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 200,
      })
    );
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    seats.push(
      makeSeat({
        groupCode: 'A5',
        seatNumber: i + 1,
        zoneLabel: 'A4 - A5',
        section: 'A',
        rowIndex: 0,
        seatType: 'director-fold',
        tier: 'Standard',
        x: -11.4 + t * 6.0,
        y: 0.66,
        z: -3.45,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 11 ? 'aisle' : 'middle',
        mapX: 156 + t * 96,
        mapY: 211,
      })
    );
  }
  // A6: 17 seats (right col 1..9 bottom-to-top, left col 10..17 bottom-to-top per 2778.png!)
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    seats.push(
      makeSeat({
        groupCode: 'A6',
        seatNumber: i + 1,
        zoneLabel: 'A6',
        section: 'A',
        rowIndex: 0,
        seatType: 'orange-shell',
        tier: 'Standard',
        x: -15.2,
        y: 1.48,
        z: -3.0 - t * 4.6,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 8 ? 'aisle' : 'middle',
        mapX: 92,
        mapY: 224 - t * 76,
      })
    );
  }
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    seats.push(
      makeSeat({
        groupCode: 'A6',
        seatNumber: 10 + i,
        zoneLabel: 'A6',
        section: 'A',
        rowIndex: 1,
        seatType: 'orange-shell',
        tier: 'Standard',
        x: -16.05,
        y: 1.72,
        z: -3.2 - t * 4.2,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 7 ? 'aisle' : 'middle',
        mapX: 82,
        mapY: 224 - t * 66,
      })
    );
  }

  // =========================================================================
  // 3. RIGHT GROUND DECK BESIDE STAGE: A7 (9), A8 (10), A9 (12) — VIP Director Chairs
  // =========================================================================
  const rightA = [
    { code: 'A7', count: 9, x: 5.5, y: 0.25, mapX: 432 },
    { code: 'A8', count: 10, x: 6.25, y: 0.42, mapX: 444 },
    { code: 'A9', count: 12, x: 7.0, y: 0.58, mapX: 456 },
  ];
  for (const spec of rightA) {
    for (let i = 0; i < spec.count; i++) {
      const t = i / (spec.count - 1);
      seats.push(
        makeSeat({
          groupCode: spec.code,
          seatNumber: i + 1,
          zoneLabel: 'A7 - A9',
          section: 'A',
          rowIndex: 0,
          seatType: 'director-fold',
          tier: 'VIP',
          x: spec.x,
          y: spec.y,
          z: -3.2 - t * 6.4,
          shelter: 'semi-covered',
          aisleProximity: i === 0 || i === spec.count - 1 ? 'aisle' : 'middle',
          mapX: spec.mapX + t * 14,
          mapY: 196 - t * (spec.count * 7.5),
        })
      );
    }
  }

  // =========================================================================
  // 4. CENTER GROUND COVERED GALLERY: B1–B3 (23 each: 1..4 left + 5..23 main) & B4 (41: 2 bench rows!)
  // =========================================================================
  const bRows = [
    { code: 'B1', z: 4.15, y: 1.32, mapY: 294, centerTier: 'VIP' as TicketTier },
    { code: 'B2', z: 5.10, y: 1.58, mapY: 304, centerTier: 'Standard' as TicketTier },
    { code: 'B3', z: 6.05, y: 1.84, mapY: 314, centerTier: 'Standard' as TicketTier },
  ];
  for (const br of bRows) {
    // Left sub-block 1..4
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      seats.push(
        makeSeat({
          groupCode: br.code,
          seatNumber: i + 1,
          zoneLabel: 'B1 - B4',
          section: 'B',
          rowIndex: 0,
          seatType: 'white-ornate',
          tier: 'Standard',
          x: -7.8 + t * 1.9,
          y: br.y,
          z: br.z,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 3 ? 'aisle' : 'middle',
          mapX: 215 + t * 34,
          mapY: br.mapY,
        })
      );
    }
    // Center main block 5..23 (19 seats!)
    for (let i = 0; i < 19; i++) {
      const t = i / 18;
      seats.push(
        makeSeat({
          groupCode: br.code,
          seatNumber: 5 + i,
          zoneLabel: 'B1 - B4',
          section: 'B',
          rowIndex: 0,
          seatType: 'white-ornate',
          tier: br.centerTier,
          x: -4.4 + t * 10.6,
          y: br.y,
          z: br.z,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 18 ? 'aisle' : 'middle',
          mapX: 280 + t * 238,
          mapY: br.mapY,
        })
      );
    }
  }
  // B4: Curved stepped wooden lounge bench (20 upper Standard + 21 lower VIP = 41 seats exact from 2778.png!)
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    seats.push(
      makeSeat({
        groupCode: 'B4',
        seatNumber: i + 1,
        zoneLabel: 'B1 - B4',
        section: 'B',
        rowIndex: 0,
        seatType: 'bench-cushion',
        tier: 'Standard',
        x: -4.6 + t * 11.0,
        y: 2.15,
        z: 7.45 + Math.sin(t * Math.PI * 2) * 0.16,
        shelter: 'covered',
        aisleProximity: i === 0 || i === 19 ? 'aisle' : 'middle',
        mapX: 286 + t * 234,
        mapY: 344,
      })
    );
  }
  for (let i = 0; i < 21; i++) {
    const t = i / 20;
    seats.push(
      makeSeat({
        groupCode: 'B4',
        seatNumber: 41 - i,
        zoneLabel: 'B1 - B4',
        section: 'B',
        rowIndex: 1,
        seatType: 'bench-cushion',
        tier: 'VIP',
        x: -4.7 + t * 11.2,
        y: 2.45,
        z: 8.35 + Math.sin(t * Math.PI * 2) * 0.16,
        shelter: 'covered',
        aisleProximity: i === 0 || i === 20 ? 'aisle' : 'middle',
        mapX: 286 + t * 244,
        mapY: 356,
      })
    );
  }

  // =========================================================================
  // 5. LEFT FLOOR-2 BALCONY ABOVE BAR: B5 (10), B6 (10) & LEFT GALLERY: B7–B12 (84 seats)
  // =========================================================================
  for (const [idx, code] of (['B5', 'B6'] as const).entries()) {
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      seats.push(
        makeSeat({
          groupCode: code,
          seatNumber: i + 1,
          zoneLabel: 'B5 - B6',
          section: 'B',
          rowIndex: idx,
          seatType: 'white-ornate',
          tier: i < 3 ? 'Standard' : 'VIP',
          x: -11.2 + t * 5.0,
          y: 2.95 + idx * 0.28,
          z: 0.75 + idx * 0.95,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 9 ? 'aisle' : 'middle',
          mapX: 180 + t * 72,
          mapY: 274 + idx * 10,
        })
      );
    }
  }
  const bLeftCols: Array<{ code: string; count: number; x: number; y: number; mapX: number }> = [
    { code: 'B7', count: 15, x: -12.2, y: 2.85, mapX: 60 },
    { code: 'B8', count: 15, x: -13.0, y: 3.07, mapX: 50 },
    { code: 'B9', count: 15, x: -13.8, y: 3.29, mapX: 40 },
    { code: 'B10', count: 13, x: -14.6, y: 3.51, mapX: 30 },
    { code: 'B11', count: 13, x: -15.4, y: 3.73, mapX: 20 },
    { code: 'B12', count: 13, x: -16.2, y: 3.95, mapX: 10 },
  ];
  for (const col of bLeftCols) {
    for (let i = 0; i < col.count; i++) {
      const t = i / (col.count - 1);
      const seatNum = i + 1;
      let tier: TicketTier = 'Standard';
      if (col.code === 'B7' || col.code === 'B8') {
        tier = seatNum >= 9 ? 'VIP' : 'Standard';
      } else if (col.code === 'B9') {
        tier = seatNum >= 11 ? 'VIP' : 'Standard';
      } else {
        // B10, B11, B12: Economy orange ends + Standard blue mid (exact 2778.png!)
        tier = seatNum >= 7 && seatNum <= 10 ? 'Standard' : 'Economy';
      }
      seats.push(
        makeSeat({
          groupCode: col.code,
          seatNumber: seatNum,
          zoneLabel: 'B7 - B12',
          section: 'B',
          rowIndex: 0,
          seatType: 'white-ornate',
          tier,
          x: col.x,
          y: col.y,
          z: 5.2 - t * 7.4,
          shelter: 'covered',
          aisleProximity: i === 0 || i === col.count - 1 ? 'aisle' : 'middle',
          mapX: col.mapX + 4,
          mapY: 266 - t * 116,
        })
      );
    }
  }

  // =========================================================================
  // 6. RIGHT WING UPPER TERRACE C (32 seats: 4 cols x 8 rows) + D1 (4), D2 (4) + D3–D10 (177 seats!)
  // =========================================================================
  for (let cCol = 0; cCol < 4; cCol++) {
    for (let cRow = 0; cRow < 8; cRow++) {
      const seatNum = cCol * 8 + cRow + 1;
      seats.push(
        makeSeat({
          groupCode: 'C',
          seatNumber: seatNum,
          zoneLabel: 'C (Tầng trên)',
          section: 'C',
          rowIndex: cCol,
          seatType: 'white-ornate',
          tier: cCol === 0 ? 'VIP' : 'Standard',
          x: 7.9 + cCol * 0.78,
          y: 4.35 + cCol * 0.28,
          z: -10.8 - (cRow / 7) * 3.2,
          shelter: 'open-air',
          aisleProximity: cRow === 0 || cRow === 7 ? 'aisle' : 'middle',
          mapX: 484 + cCol * 10,
          mapY: 162 - (cRow / 7) * 56,
        })
      );
    }
  }
  // D1 (1..4) & D2 (1..4) front right stairs terrace (VIP red)
  for (let r = 0; r < 2; r++) {
    const code = r === 0 ? 'D1' : 'D2';
    for (let i = 0; i < 4; i++) {
      seats.push(
        makeSeat({
          groupCode: code,
          seatNumber: i + 1,
          zoneLabel: 'D1 - D2',
          section: 'D',
          rowIndex: r,
          seatType: 'orange-shell',
          tier: 'VIP',
          x: 7.9 + i * 0.72,
          y: 4.22 + r * 0.34,
          z: 0.65 + r * 0.72,
          shelter: 'open-air',
          aisleProximity: i === 0 || i === 3 ? 'aisle' : 'middle',
          mapX: 486 + i * 11,
          mapY: 215 + r * 10,
        })
      );
    }
  }
  // D3–D9 (7 rows x 22 seats) & D10 (23 seats) — Steeply Stepped Orange Bleachers with Center Aisle!
  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    const code = `D${rowIdx + 3}`;
    const count = rowIdx === 7 ? 23 : 22;
    const x = 8.15 + rowIdx * 0.86;
    const y = 4.25 + rowIdx * 0.52;
    const mapX = 538 + rowIdx * 10;

    for (let i = 0; i < count; i++) {
      const seatNum = i + 1;
      // Exact center aisle gap between seat 12 and seat 13 (matching photo 40 & 2778.png!)
      const aisleGap = seatNum >= 13 ? 0.85 : 0;
      const z = -10.9 + i * 0.50 + aisleGap;
      const mapAisle = seatNum >= 13 ? 12 : 0;
      const mapY = 58 + i * 6.5 + mapAisle;

      let tier: TicketTier = 'VIP';
      if (code === 'D10') {
        tier = 'Standard';
      } else if (seatNum <= 4) {
        tier = 'Standard';
      } else {
        tier = 'VIP';
      }

      seats.push(
        makeSeat({
          groupCode: code,
          seatNumber: seatNum,
          zoneLabel: 'D3 - D10',
          section: 'D',
          rowIndex: rowIdx,
          seatType: 'orange-shell',
          tier,
          x,
          y,
          z,
          shelter: 'open-air',
          aisleProximity:
            seatNum === 1 || seatNum === 12 || seatNum === 13 || seatNum === count
              ? 'aisle'
              : 'middle',
          mapX,
          mapY,
        })
      );
    }
  }

  // =========================================================================
  // 7. FLOOR 2 CENTER GRANDSTAND ABOVE B1–B4: E0–E5 (6 rows x 32 seats = 192 seats!)
  // =========================================================================
  for (let rowIdx = 0; rowIdx < 6; rowIdx++) {
    const code = `E${rowIdx}`;
    const z = 4.12 + rowIdx * 0.86;
    const y = 5.05 + rowIdx * 0.48;
    const mapY = 380 + rowIdx * 11;
    const seatType: SeatModelType = rowIdx === 0 ? 'orange-shell' : 'white-ornate';

    for (let i = 0; i < 32; i++) {
      const seatNum = i + 1;
      const t = i / 31;
      const x = -8.4 + t * 17.6;
      const mapX = 198 + t * 336;

      let tier: TicketTier = 'VIP';
      if (rowIdx === 0) {
        tier = 'VIP';
      } else if (rowIdx <= 3) {
        tier = seatNum === 13 || seatNum === 14 || seatNum === 27 || seatNum === 28 ? 'Standard' : 'VIP';
      } else if (rowIdx === 4) {
        tier = seatNum <= 14 || seatNum === 27 || seatNum === 28 ? 'Standard' : 'VIP';
      } else {
        tier = seatNum === 13 || seatNum === 14 || seatNum === 27 || seatNum === 28 ? 'Standard' : 'Economy';
      }

      seats.push(
        makeSeat({
          groupCode: code,
          seatNumber: seatNum,
          zoneLabel: 'E0 - E5',
          section: 'E',
          rowIndex: rowIdx,
          seatType,
          tier,
          x,
          y,
          z,
          shelter: 'open-air',
          aisleProximity:
            seatNum === 1 || seatNum === 13 || seatNum === 14 || seatNum === 27 || seatNum === 28 || seatNum === 32
              ? 'aisle'
              : 'middle',
          mapX,
          mapY,
        })
      );
    }
  }

  // =========================================================================
  // 8. FLOOR 3 LEFT HIGH GRANDSTAND ABOVE B7–B12: E7–E12 (87 seats: 15,15,15,14,14,14)
  // =========================================================================
  const eLeftCols: Array<{ code: string; count: number; x: number; y: number; mapX: number }> = [
    { code: 'E7', count: 15, x: -12.3, y: 5.75, mapX: 146 },
    { code: 'E8', count: 15, x: -13.15, y: 6.25, mapX: 136 },
    { code: 'E9', count: 15, x: -14.0, y: 6.75, mapX: 126 },
    { code: 'E10', count: 14, x: -14.85, y: 7.25, mapX: 116 },
    { code: 'E11', count: 14, x: -15.7, y: 7.75, mapX: 106 },
    { code: 'E12', count: 14, x: -16.55, y: 8.25, mapX: 96 },
  ];
  for (const col of eLeftCols) {
    for (let i = 0; i < col.count; i++) {
      const seatNum = i + 1;
      const t = i / (col.count - 1);
      let tier: TicketTier = 'Standard';
      if (['E7', 'E8', 'E9', 'E10'].includes(col.code)) {
        tier = seatNum >= 5 ? 'VIP' : 'Standard';
      } else {
        tier = 'Standard';
      }
      seats.push(
        makeSeat({
          groupCode: col.code,
          seatNumber: seatNum,
          zoneLabel: 'E7 - E12',
          section: 'E',
          rowIndex: 0,
          seatType: 'orange-shell',
          tier,
          x: col.x,
          y: col.y,
          z: 7.4 - t * 8.2,
          shelter: 'semi-covered',
          aisleProximity: i === 0 || i === col.count - 1 ? 'aisle' : 'middle',
          mapX: col.mapX,
          mapY: 422 - t * 124,
        })
      );
    }
  }

  return seats;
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
  // Keep showcase reference seats available initially
  for (const id of ['A1-10', 'A1-11', 'A3-05', 'B4-10', 'D5-10', 'E0-15', 'C-04']) {
    if (map[id]) map[id] = 'available';
  }
  return map;
}
