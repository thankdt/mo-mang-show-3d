import { VENUE_CONFIG } from '@/config/venueConfig';
import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

const BEANBAG_COLORS = [
  '#B87A2A', // warm matte ochre linen
  '#9E3446', // deep wine burgundy
  '#8C3B5E', // muted rosewood plum
  '#325E75', // alpine slate teal
  '#B5522F', // burnt terracotta velvet
  '#67436B', // deep velvet aubergine
];

const S = VENUE_CONFIG.stageCenter;

/**
 * Compute modeled sightline ray check against Hero Stage Pine & slim perimeter steel columns.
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
    if (checkCylinder(pine.x, pine.z, pine.y, pine.y + pine.height * 0.85, pine.trunkRadius + 0.3)) {
      return `Gần trục ${pine.name.toLowerCase()} (ước lượng mô phỏng)`;
    }
  }
  for (const col of VENUE_CONFIG.structuralColumns) {
    if (checkCylinder(col.x, col.z, col.y, col.y + col.height, col.radius + 0.18)) {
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
      ? 0.76
      : params.seatType === 'bench-cushion'
        ? 0.94
        : 1.12;
  const eyeY = params.y + eyeOffset;
  const distanceToStage = Math.round(Math.hypot(dx, eyeY - (S.y + 0.9), dz) * 10) / 10;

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
      y: S.y + 1.2,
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
 * Generates ALL 869 EXACT SEATS across ALL 44 OFFICIAL GROUPS synchronized 1:1 with the
 * 3 official NEW Mơ Màng Show Tam Đảo 2D seating plans (2-tier Mơ Màng, 3-tier Mộng Mơ, 4-tier Vương Vấn):
 * - Default tier matches 4-tier "Vương Vấn" (47 VVIP, 425 VIP, 339 Standard, 58 Economy)
 * - Exact 2D SVG coordinates in viewBox="2 6 624 446" matching official walkways, BỒN HOA, KHU LƯỚI, LƯỚI VÕNG, continuous D10
 * - True-to-life 1:1 3D proportions (0.58m–0.62m lateral pitch, 1.05m–1.16m row depth, A2 riser directly behind A1 and in front of LƯỚI VÕNG)
 */
function generateAllSeats(): SeatRecord[] {
  const seats: SeatRecord[] = [];
  let beanIdx = 0;

  // =========================================================================
  // 1. CENTER FRONT: KHU A1 (35 seats: 1..18 front [18], 35..19 back [17])
  //    & KHU A2 (12 seats: 1..12 aligned left-flush directly behind A1, ABOVE LƯỚI VÕNG!)
  // =========================================================================
  for (let i = 0; i < 18; i++) {
    const x = -4.2 + i * 0.58; // exact 0.58m pitch
    const mapX = 285 + i * 12.2; // 285..492.4 inside unified A1–A2 box
    const prox = i === 0 || i === 17 ? 'aisle' : i <= 2 || i >= 15 ? 'near-aisle' : 'middle';
    seats.push(
      makeSeat({
        groupCode: 'A1',
        seatNumber: i + 1,
        zoneLabel: 'A1',
        section: 'A',
        rowIndex: 0,
        seatType: 'orange-shell',
        tier: 'VVIP',
        x,
        y: 0.22,
        z: 0.15,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 240.5,
      })
    );
    const backSeatNum = 36 - i;
    if (backSeatNum === 36) continue; // A1-36 removed per official venue layout (Row 2 is 35..19 aligned under 1..17)
    const backColIdx = i - 1; // 35 sits directly under 1, 34 under 2, ..., 19 under 17!
    const backMapX = 285 + backColIdx * 12.2;
    const backX = -4.2 + backColIdx * 0.58 + 0.16;
    const backProx =
      backSeatNum === 35 || backSeatNum === 19
        ? 'aisle'
        : backSeatNum >= 33 || backSeatNum <= 21
          ? 'near-aisle'
          : 'middle';
    seats.push(
      makeSeat({
        groupCode: 'A1',
        seatNumber: backSeatNum,
        zoneLabel: 'A1',
        section: 'A',
        rowIndex: 1,
        seatType: 'orange-shell',
        tier: 'VVIP',
        x: backX,
        y: 0.48,
        z: 1.15,
        shelter: 'open-air',
        aisleProximity: backProx,
        mapX: backMapX,
        mapY: 250.5,
      })
    );
  }

  // KHU A2 (A2-01..A2-12): 12 beanbag pillow seats resting directly ON TOP of Center LƯỚI VÕNG (6 equal bays x 2 pillows!)
  const a2BayWidth = 10.6 / 6; // Center Lưới Võng net spans x = -4.60 .. +6.00 (10.6m) divided into 6 equal 1.77m bays
  for (let i = 0; i < 12; i++) {
    const bayIdx = Math.floor(i / 2);
    const inBay = i % 2;
    const bayCenterX = -4.6 + (bayIdx + 0.5) * a2BayWidth;
    const x = bayCenterX + (inBay === 0 ? -0.37 : 0.37);
    const prox = i === 0 || i === 11 ? 'aisle' : i <= 1 || i >= 10 ? 'near-aisle' : 'middle';
    seats.push(
      makeSeat({
        groupCode: 'A2',
        seatNumber: i + 1,
        zoneLabel: 'A2',
        section: 'A',
        rowIndex: 0,
        seatType: 'hammock-beanbag',
        tier: 'VVIP',
        x,
        y: 1.04,
        z: 4.12,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX: 285 + i * 12.2,
        mapY: 260.5,
        realisticAccentHex: BEANBAG_COLORS[beanIdx++ % BEANBAG_COLORS.length],
      })
    );
  }

  // =========================================================================
  // 2. LEFT CLIFF WING: A3 (10 Net Beanbags in 5 pairs, Standard!), A4 (40 VIP), A5 (18 Standard), A6 (17 Standard)
  // =========================================================================
  const a3PairMapX = [113, 121.5, 136, 144.5, 159, 167.5, 182, 190.5, 205, 213.5];
  for (let i = 0; i < 10; i++) {
    const pairIdx = Math.floor(i / 2);
    const inPair = i % 2;
    seats.push(
      makeSeat({
        groupCode: 'A3',
        seatNumber: i + 1,
        zoneLabel: 'A3 (Lưới)',
        section: 'A',
        rowIndex: 0,
        seatType: 'hammock-beanbag',
        tier: 'Standard',
        x: -14.8 + pairIdx * 2.15 + inPair * 0.85,
        y: 0.34,
        z: -9.4,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 9 ? 'aisle' : 'middle',
        mapX: a3PairMapX[i],
        mapY: 165,
        realisticAccentHex: BEANBAG_COLORS[beanIdx++ % BEANBAG_COLORS.length],
      })
    );
  }
  for (let i = 0; i < 20; i++) {
    const x = -15.8 + i * 0.58; // exact 0.58m pitch
    const mapX = 110 + i * 7.4; // 110..250.6 cleanly inside A4–A5 frame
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
        y: 0.34,
        z: -6.5,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 186,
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
        x: x + 0.24,
        y: 0.58,
        z: -5.38,
        shelter: 'open-air',
        aisleProximity: prox,
        mapX,
        mapY: 195,
      })
    );
  }
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    seats.push(
      makeSeat({
        groupCode: 'A5',
        seatNumber: i + 1,
        zoneLabel: 'A4 - A5',
        section: 'A',
        rowIndex: 0,
        seatType: 'director-fold',
        tier: 'Standard',
        x: -15.56 + t * 10.8,
        y: 0.82,
        z: -4.26,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 17 ? 'aisle' : i <= 2 || i >= 15 ? 'near-aisle' : 'middle',
        mapX: 110 + t * 140.6,
        mapY: 205,
      })
    );
  }
  // A6: 17 seats (Right col 1..9 front, Left col 10..17 back, uniform vertical pitch aligned at bottom!)
  for (let i = 0; i < 9; i++) {
    seats.push(
      makeSeat({
        groupCode: 'A6',
        seatNumber: i + 1,
        zoneLabel: 'A6',
        section: 'A',
        rowIndex: 0,
        seatType: 'orange-shell',
        tier: 'Standard',
        x: -17.3,
        y: 1.45,
        z: -4.05 - i * 0.6,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 8 ? 'aisle' : 'middle',
        mapX: 93,
        mapY: 216 - i * 8.2,
      })
    );
  }
  for (let i = 0; i < 8; i++) {
    seats.push(
      makeSeat({
        groupCode: 'A6',
        seatNumber: 10 + i,
        zoneLabel: 'A6',
        section: 'A',
        rowIndex: 1,
        seatType: 'orange-shell',
        tier: 'Standard',
        x: -18.35,
        y: 1.84,
        z: -4.05 - i * 0.6,
        shelter: 'open-air',
        aisleProximity: i === 0 || i === 7 ? 'aisle' : 'middle',
        mapX: 83,
        mapY: 216 - i * 8.2,
      })
    );
  }

  // =========================================================================
  // 3. RIGHT GROUND DECK BESIDE STAGE: A7 (9), A8 (10), A9 (12) — All VIP, tapered curve beside cloud stage!
  // =========================================================================
  const rightA = [
    { code: 'A7', count: 9, x: 5.2, y: 0.22, zOff: 0.0, mapX: 431 },
    { code: 'A8', count: 10, x: 6.25, y: 0.48, zOff: -0.26, mapX: 442 },
    { code: 'A9', count: 12, x: 7.3, y: 0.74, zOff: 0.0, mapX: 453 },
  ];
  for (const spec of rightA) {
    for (let i = 0; i < spec.count; i++) {
      const seatNum = i + 1;
      // Match iconic official taper at top of A9 (11 & 12 step slightly left above A8-10/A9-10)
      let mx = spec.mapX + i * 0.85;
      if (spec.code === 'A9' && seatNum === 11) mx = 456.5;
      if (spec.code === 'A9' && seatNum === 12) mx = 452.5;
      seats.push(
        makeSeat({
          groupCode: spec.code,
          seatNumber: seatNum,
          zoneLabel: 'A7 - A9',
          section: 'A',
          rowIndex: 0,
          seatType: 'director-fold',
          tier: 'VIP',
          x: spec.x,
          y: spec.y,
          z: -6.0 + spec.zOff - i * 0.61,
          shelter: 'semi-covered',
          aisleProximity: i === 0 || i === spec.count - 1 ? 'aisle' : 'middle',
          mapX: mx,
          mapY: 198 - i * 8.4,
        })
      );
    }
  }

  // =========================================================================
  // 4. CENTER COVERED GALLERY: B1–B3 (23 each) + B4 (41 bench seats with Blue 26, 27, 36, 37!)
  // =========================================================================
  const bRows = [
    { code: 'B1', z: 5.95, y: 1.3, stagger: 0.0, mapY: 294, centerTier: 'VIP' as TicketTier },
    { code: 'B2', z: 7.07, y: 1.58, stagger: 0.26, mapY: 303.5, centerTier: 'Standard' as TicketTier },
    { code: 'B3', z: 8.19, y: 1.88, stagger: 0.0, mapY: 313, centerTier: 'Standard' as TicketTier },
  ];
  for (const br of bRows) {
    // Left sub-block 1..4 (Standard)
    for (let i = 0; i < 4; i++) {
      seats.push(
        makeSeat({
          groupCode: br.code,
          seatNumber: i + 1,
          zoneLabel: 'B1 - B4',
          section: 'B',
          rowIndex: 0,
          seatType: 'white-ornate',
          tier: 'Standard',
          x: -6.45 + i * 0.56 + br.stagger * 0.5,
          y: br.y,
          z: br.z,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 3 ? 'aisle' : 'middle',
          mapX: 216 + i * 11.2,
          mapY: br.mapY,
        })
      );
    }
    // Center main block 5..23 (19 seats)
    for (let i = 0; i < 19; i++) {
      seats.push(
        makeSeat({
          groupCode: br.code,
          seatNumber: 5 + i,
          zoneLabel: 'B1 - B4',
          section: 'B',
          rowIndex: 0,
          seatType: 'white-ornate',
          tier: br.centerTier,
          x: -4.05 + i * 0.57 + br.stagger,
          y: br.y,
          z: br.z,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 18 ? 'aisle' : 'middle',
          mapX: 282 + i * 12.8,
          mapY: br.mapY,
        })
      );
    }
  }
  // B4 Row 1: 1..20 (ALL Standard)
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
        x: -4.7 + i * 0.58,
        y: 2.26,
        z: 10.55 + Math.sin(t * Math.PI * 2) * 0.14,
        shelter: 'covered',
        aisleProximity: i === 0 || i === 19 ? 'aisle' : 'middle',
        mapX: 286 + i * 12.1,
        mapY: 343,
      })
    );
  }
  // B4 Row 2: 41..21 (VIP except 26, 27, 36, 37 which are Standard per official NEW floorplans!)
  for (let i = 0; i < 21; i++) {
    const t = i / 20;
    const seatNum = 41 - i;
    const isStandardB4 = seatNum === 26 || seatNum === 27 || seatNum === 36 || seatNum === 37;
    seats.push(
      makeSeat({
        groupCode: 'B4',
        seatNumber: seatNum,
        zoneLabel: 'B1 - B4',
        section: 'B',
        rowIndex: 1,
        seatType: 'bench-cushion',
        tier: isStandardB4 ? 'Standard' : 'VIP',
        x: -4.85 + i * 0.58,
        y: 2.64,
        z: 11.7 + Math.sin(t * Math.PI * 2) * 0.14,
        shelter: 'covered',
        aisleProximity: i === 0 || i === 20 || isStandardB4 ? 'aisle' : 'middle',
        mapX: 286 + i * 12.1,
        mapY: 354,
      })
    );
  }

  // =========================================================================
  // 5. LEFT FLOOR-2 BALCONY ABOVE BAR: B5 (10), B6 (10) & LEFT GALLERY: B7–B12 (84 seats)
  //    B10–B12 sit cleanly ABOVE BỒN HOA aligned flush at top with B7–B9 (rows 3..15)!
  // =========================================================================
  for (const [idx, code] of (['B5', 'B6'] as const).entries()) {
    for (let i = 0; i < 10; i++) {
      seats.push(
        makeSeat({
          groupCode: code,
          seatNumber: i + 1,
          zoneLabel: 'B5 - B6',
          section: 'B',
          rowIndex: idx,
          seatType: 'orange-shell',
          tier: i < 3 ? 'Standard' : 'VIP',
          x: -11.75 + i * 0.58 + idx * 0.24,
          y: 2.46 + idx * 0.22,
          z: 0.75 + idx * 1.1,
          shelter: 'covered',
          aisleProximity: i === 0 || i === 9 ? 'aisle' : 'middle',
          mapX: 179 + i * 8.1,
          mapY: 272 + idx * 9,
        })
      );
    }
  }
  const bLeftCols: Array<{
    code: string;
    count: number;
    rowStart: number;
    x: number;
    y: number;
    stagger: number;
    mapX: number;
  }> = [
    { code: 'B7', count: 15, rowStart: 0, x: -14.0, y: 3.18, stagger: 0.0, mapX: 62 },
    { code: 'B8', count: 15, rowStart: 0, x: -15.1, y: 3.44, stagger: 0.28, mapX: 52 },
    { code: 'B9', count: 15, rowStart: 0, x: -16.2, y: 3.71, stagger: 0.0, mapX: 42 },
    { code: 'B10', count: 13, rowStart: 2, x: -17.3, y: 3.99, stagger: 0.28, mapX: 32 },
    { code: 'B11', count: 13, rowStart: 2, x: -18.4, y: 4.28, stagger: 0.0, mapX: 22 },
    { code: 'B12', count: 13, rowStart: 2, x: -19.5, y: 4.58, stagger: 0.28, mapX: 12 },
  ];
  for (const col of bLeftCols) {
    for (let i = 0; i < col.count; i++) {
      const seatNum = i + 1;
      const gridRow = col.rowStart + i; // 0..14 for B7-B9; 2..14 for B10-B12 (leaving 0..1 cleanly for BỒN HOA!)
      let tier: TicketTier = 'Standard';
      if (col.code === 'B7' || col.code === 'B8') {
        tier = seatNum >= 6 ? 'VIP' : 'Standard';
      } else if (col.code === 'B9' || col.code === 'B10') {
        tier = 'Standard';
      } else {
        // B11, B12 = Economy on 3-tier & 4-tier (Standard on 2-tier)
        tier = 'Economy';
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
          z: 6.22 - gridRow * 0.61 - col.stagger,
          shelter: 'covered',
          aisleProximity: i === 0 || i === col.count - 1 ? 'aisle' : 'middle',
          mapX: col.mapX,
          mapY: 262 - gridRow * 8.0,
        })
      );
    }
  }

  // =========================================================================
  // 6. KHU C (32 chairs: 1..8 VIP, 9..32 Standard) + D1–D2 (8 VIP, cleanly ABOVE white LỐI ĐI!) + D3–D10 (177 seats)
  // =========================================================================
  const cColY = [1.02, 1.32, 1.63, 1.95];
  for (let cCol = 0; cCol < 4; cCol++) {
    const staggerZ = (cCol % 2) * 0.28;
    for (let cRow = 0; cRow < 8; cRow++) {
      const seatNum = cCol * 8 + cRow + 1;
      seats.push(
        makeSeat({
          groupCode: 'C',
          seatNumber: seatNum,
          zoneLabel: 'C (Trong nhà)',
          section: 'C',
          rowIndex: cCol,
          seatType: 'white-ornate',
          tier: cCol === 0 ? 'VIP' : 'Standard',
          x: 8.65 + cCol * 1.1,
          y: cColY[cCol],
          z: -6.75 - cRow * 0.78 - staggerZ,
          shelter: 'covered',
          aisleProximity: cRow === 0 || cRow === 7 ? 'aisle' : 'middle',
          mapX: 483 + cCol * 10.2,
          mapY: 163 - cRow * 8.4,
        })
      );
    }
  }
  // D1 (1..4) & D2 (1..4) VIP terrace — placed cleanly ABOVE white LỐI ĐI natively!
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
          x: 8.5 + i * 0.66 + r * 0.24,
          y: 4.55 + r * 0.53,
          z: 1.18 + r * 1.1,
          shelter: 'open-air',
          aisleProximity: i === 0 || i === 3 ? 'aisle' : 'middle',
          mapX: 484 + i * 9.5,
          mapY: 196 + r * 10,
        })
      );
    }
  }
  // D3–D10: Right Grandstand
  // - D3: 1..4 Standard, 5..22 VIP (11 & 12 ARE VIP!)
  // - D4..D8: 1..4 Standard, 5..10 VIP, 11..12 Standard, 13..22 VIP
  // - D9, D10: ALL Standard; D10 runs continuously 1..23 along right edge without aisle break!
  const dRowY = [3.96, 4.49, 5.04, 5.62, 6.22, 6.85, 7.5, 8.18];
  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    const code = `D${rowIdx + 3}`;
    const isD10 = code === 'D10';
    const count = isD10 ? 23 : 22;
    const x = 8.65 + rowIdx * 1.16;
    const y = dRowY[rowIdx];
    const staggerZ = (rowIdx % 2) * 0.27;
    const mapX = 539 + rowIdx * 9.8;

    for (let i = 0; i < count; i++) {
      const seatNum = i + 1;
      const aisleGap = !isD10 && seatNum >= 13 ? 1.05 : 0;
      const z = isD10
        ? -13.48 + i * ((21 * 0.57 + 1.05) / 22) + staggerZ
        : -13.48 + i * 0.57 + aisleGap + staggerZ;

      const mapY = isD10
        ? 51 + i * (160.9 / 22)
        : seatNum <= 12
          ? 51 + (seatNum - 1) * 7.1
          : 148 + (seatNum - 13) * 7.1;

      let tier: TicketTier = 'VIP';
      if (code === 'D9' || code === 'D10') {
        tier = 'Standard';
      } else if (code === 'D3') {
        tier = seatNum <= 4 ? 'Standard' : 'VIP';
      } else {
        // D4..D8: 1..4 & 11..12 Standard; 5..10 & 13..22 VIP
        tier = seatNum <= 4 || seatNum === 11 || seatNum === 12 ? 'Standard' : 'VIP';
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
          shelter: 'covered',
          aisleProximity:
            seatNum === 1 || (!isD10 && (seatNum === 12 || seatNum === 13)) || seatNum === count
              ? 'aisle'
              : 'middle',
          mapX,
          mapY,
        })
      );
    }
  }

  // =========================================================================
  // 7. FLOOR 2 CENTER GRANDSTAND ABOVE B1–B4: E0–E5 (188 seats — exact official colors!)
  // =========================================================================
  const eCenterY = [4.95, 5.4, 5.87, 6.36, 6.87, 7.4];
  for (let rowIdx = 0; rowIdx < 6; rowIdx++) {
    const code = `E${rowIdx}`;
    const z = 5.95 + rowIdx * 1.15;
    const y = eCenterY[rowIdx];
    const staggerX = (rowIdx % 2) * 0.26;
    const mapY = 379 + rowIdx * 11.2;
    const seatType: SeatModelType = rowIdx <= 1 ? 'orange-shell' : 'white-ornate';

    const rowSeatCount = rowIdx === 0 ? 28 : 32; // E0-29..E0-32 removed per official venue layout
    for (let i = 0; i < rowSeatCount; i++) {
      const seatNum = i + 1;
      const x = -8.78 + i * 0.575 + staggerX;
      const mapX = 198 + i * 10.85;

      let tier: TicketTier = 'VIP';
      if (rowIdx === 0) {
        tier = 'VIP';
      } else if (rowIdx === 1) {
        tier =
          seatNum === 13 || seatNum === 14 || seatNum === 27 || seatNum === 28 || seatNum === 29
            ? 'Standard'
            : 'VIP';
      } else if (rowIdx === 2 || rowIdx === 3) {
        tier =
          seatNum === 13 || seatNum === 14 || seatNum === 27 || seatNum === 28 ? 'Standard' : 'VIP';
      } else if (rowIdx === 4) {
        tier = 'Standard';
      } else {
        // E5: ALL 32 seats Economy on 3/4-tier (Standard on 2-tier)
        tier = 'Economy';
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
          shelter: 'covered',
          aisleProximity:
            seatNum === 1 ||
            seatNum === 13 ||
            seatNum === 14 ||
            seatNum === 27 ||
            seatNum === 28 ||
            seatNum === rowSeatCount
              ? 'aisle'
              : 'middle',
          mapX,
          mapY,
        })
      );
    }
  }

  // =========================================================================
  // 8. FLOOR 3 LEFT HIGH GRANDSTAND ABOVE B7–B12: E7–E12 (87 seats, uniform bottom-flush pitch!)
  //    E7–E10 = ALL VIP; E11 = ALL Standard; E12 = Standard (2t & 4t) / Economy (3t)!
  // =========================================================================
  const eLeftCols: Array<{ code: string; count: number; x: number; y: number; stagger: number; mapX: number }> = [
    { code: 'E7', count: 15, x: -14.2, y: 6.08, stagger: 0.0, mapX: 146.5 },
    { code: 'E8', count: 15, x: -15.32, y: 6.6, stagger: 0.28, mapX: 136 },
    { code: 'E9', count: 15, x: -16.44, y: 7.15, stagger: 0.0, mapX: 125.5 },
    { code: 'E10', count: 14, x: -17.56, y: 7.73, stagger: 0.28, mapX: 115 },
    { code: 'E11', count: 14, x: -18.68, y: 8.34, stagger: 0.0, mapX: 104.5 },
    { code: 'E12', count: 14, x: -19.8, y: 8.98, stagger: 0.28, mapX: 94 },
  ];
  for (const col of eLeftCols) {
    for (let i = 0; i < col.count; i++) {
      const seatNum = i + 1;
      const tier: TicketTier =
        col.code === 'E7' || col.code === 'E8' || col.code === 'E9' || col.code === 'E10'
          ? 'VIP'
          : 'Standard';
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
          z: 9.24 - i * 0.61 - col.stagger,
          shelter: 'covered',
          aisleProximity: i === 0 || i === col.count - 1 ? 'aisle' : 'middle',
          mapX: col.mapX,
          mapY: 426 - i * 8.6,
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
  for (const id of ['A1-10', 'A1-11', 'A2-05', 'A2-06', 'A3-05', 'B4-10', 'D5-10', 'E0-15', 'C-04']) {
    if (map[id]) map[id] = 'available';
  }
  return map;
}
