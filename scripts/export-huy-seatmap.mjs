/**
 * Exports our canonical 869-seat 3D/2D Tam Đảo dataset into the EXACT SeatMapDataFile JSON
 * schema consumed by Huy's `backend/database/src/import-seats.ts` (`pnpm import:seats`).
 *
 * Usage:
 *   node scripts/export-huy-seatmap.mjs
 *   -> writes docs/tam-dao-venue-seats-v15.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const { buildSync } = require('esbuild');

function loadTsModule(relEntry) {
  const res = buildSync({
    entryPoints: [path.join(projectRoot, relEntry)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    alias: { '@': path.join(projectRoot, 'src') },
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', res.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const { ALL_SEATS } = loadTsModule('src/data/seatsData.ts');
const { VENUE_CONFIG, TIER_META, VOUCHERS } = loadTsModule('src/config/venueConfig.ts');
const { CAMERA_PRESETS, EXTRA_CAMERA_VIEWS, CINEMATIC_TOUR_STOPS } = loadTsModule('src/config/cameraPresets.ts');
const { DEMO_SHOWS, OFFICIAL_BRAND_INFO } = loadTsModule('src/data/showsData.ts');

// Compute bi-directional same-group, same-row adjacent seat codes
const byGroupRow = new Map();
for (const s of ALL_SEATS) {
  const key = `${s.groupCode}::${s.rowIndex}`;
  const list = byGroupRow.get(key) ?? [];
  list.push(s);
  byGroupRow.set(key, list);
}
const adjacenciesBySeatId = new Map();
for (const seats of byGroupRow.values()) {
  // Sort by seatNumber so consecutive numbers in the same row are linked
  seats.sort((a, b) => a.seatNumber - b.seatNumber);
  for (let i = 0; i < seats.length; i += 1) {
    const cur = seats[i];
    const adj = [];
    if (i > 0 && Math.abs(seats[i - 1].seatNumber - cur.seatNumber) === 1) {
      adj.push(seats[i - 1].id);
    }
    if (i + 1 < seats.length && Math.abs(seats[i + 1].seatNumber - cur.seatNumber) === 1) {
      adj.push(seats[i + 1].id);
    }
    adjacenciesBySeatId.set(cur.id, adj);
  }
}

// Preserve deterministic 14-zone ordering (A1 [2 front rows, 35 seats], A2 [Lưới võng trung tâm, 12 seats])
const ZONE_ORDER = [
  'A1',
  'A2',
  'A3 (Lưới)',
  'A4 - A5',
  'A6',
  'A7 - A9',
  'B1 - B4',
  'B5 - B6',
  'B7 - B12',
  'C (Trong nhà)',
  'D1 - D2',
  'D3 - D10',
  'E0 - E5',
  'E7 - E12',
];

const zoneBuckets = new Map();
for (const s of ALL_SEATS) {
  const b = zoneBuckets.get(s.zoneLabel) ?? { section: s.section, count: 0 };
  b.count += 1;
  zoneBuckets.set(s.zoneLabel, b);
}

const orderedZoneNames = [
  ...ZONE_ORDER.filter((z) => zoneBuckets.has(z)),
  ...[...zoneBuckets.keys()].filter((z) => !ZONE_ORDER.includes(z)),
];

const zones = orderedZoneNames.map((label, idx) => ({
  code: label,
  label,
  section: zoneBuckets.get(label).section,
  seatCount: zoneBuckets.get(label).count,
  sortOrder: idx + 1,
}));

const countsByTier = {};
const countsBySeatType = {};
const countsByShelter = {};
const countsByAisle = {};
const groupCodes = new Set();
const sections = new Set();

const seats = ALL_SEATS.map((s) => {
  countsByTier[s.tier] = (countsByTier[s.tier] ?? 0) + 1;
  countsBySeatType[s.seatType] = (countsBySeatType[s.seatType] ?? 0) + 1;
  countsByShelter[s.shelter] = (countsByShelter[s.shelter] ?? 0) + 1;
  countsByAisle[s.aisleProximity] = (countsByAisle[s.aisleProximity] ?? 0) + 1;
  groupCodes.add(s.groupCode);
  sections.add(s.section);

  return {
    seatCode: s.id,
    groupCode: s.groupCode,
    zoneLabel: s.zoneLabel,
    section: s.section,
    rowIndex: s.rowIndex,
    seatNumber: s.seatNumber,
    seatType: s.seatType,
    defaultTier: s.tier,
    capacity: 1,
    position: { x: s.position.x, y: s.position.y, z: s.position.z },
    yaw: s.yaw,
    elevation: s.elevation,
    eyePosition: { x: s.eyePosition.x, y: s.eyePosition.y, z: s.eyePosition.z },
    lookTarget: { x: s.lookTarget.x, y: s.lookTarget.y, z: s.lookTarget.z },
    distanceToStage: s.distanceToStage,
    viewAngleOffsetDeg: s.viewAngleOffsetDeg,
    shelter: s.shelter,
    aisleProximity: s.aisleProximity,
    obstructionNote: s.obstructionNote ?? null,
    map2D: { x: s.map2D.x, y: s.map2D.y },
    realisticAccentHex: s.realisticAccentHex ?? null,
    adjacencies: adjacenciesBySeatId.get(s.id) ?? [],
  };
});

const dataset = {
  meta: {
    sourceUrl: 'https://thankdt.github.io/mo-mang-show-3d/?v=15',
    venueSlug: 'mo-mang-coffee-show-tam-dao',
    layoutSlug: 'tam-dao-main-stage-v14',
    layoutName: 'Mơ Màng Coffee & Show Tam Đảo — Sân khấu tròn v15 (A1 2 dãy đầu, A2 Lưới võng 12 ghế & Cây thông cánh trái)',
    svgViewBox: '0 0 640 460',
    exportedAt: new Date().toISOString(),
    counts: {
      totalSeats: seats.length,
      uniqueSeatCodes: new Set(seats.map((s) => s.seatCode)).size,
      groupCodes: groupCodes.size,
      zones: zones.length,
      sections: sections.size,
      byTier: countsByTier,
      bySeatType: countsBySeatType,
      byShelter: countsByShelter,
      byAisleProximity: countsByAisle,
    },
  },
  venueConfig: {
    name: OFFICIAL_BRAND_INFO.name,
    address: OFFICIAL_BRAND_INFO.address,
    hotline: OFFICIAL_BRAND_INFO.hotline,
    website: OFFICIAL_BRAND_INFO.website,
    policies: OFFICIAL_BRAND_INFO.policies,
  },
  stageConfig: {
    stageCenter: VENUE_CONFIG.stageCenter,
    stageRadius: VENUE_CONFIG.stageRadius,
    stageCanopyHeight: VENUE_CONFIG.stageCanopyHeight,
    stageCanopyRadius: VENUE_CONFIG.stageCanopyRadius,
    stageForwardYaw: VENUE_CONFIG.stageForwardYaw,
    navigationBounds: {
      minX: VENUE_CONFIG.navigationBounds.minX,
      maxX: VENUE_CONFIG.navigationBounds.maxX,
      maxY: VENUE_CONFIG.navigationBounds.maxY,
      minZ: VENUE_CONFIG.navigationBounds.minZ,
      maxZ: VENUE_CONFIG.navigationBounds.maxZ,
    },
    seatHoldDurationSeconds: VENUE_CONFIG.seatHoldDurationSeconds,
    maxSeatsPerOrder: VENUE_CONFIG.maxSeatsPerOrder,
  },
  heroPines: VENUE_CONFIG.heroPines,
  structuralColumns: VENUE_CONFIG.structuralColumns,
  cameraPresets: CAMERA_PRESETS,
  extraViews: EXTRA_CAMERA_VIEWS,
  tourStops: CINEMATIC_TOUR_STOPS,
  tiers: TIER_META,
  demoPromotions: VOUCHERS,
  zones,
  shows: DEMO_SHOWS,
  seats,
};

// Self-verify against Huy's import-seats.ts validation rules
const errors = [];
const seenCodes = new Set();
const zoneSet = new Set(zones.map((z) => z.code));
for (const s of seats) {
  if (seenCodes.has(s.seatCode)) errors.push(`Duplicate seatCode: ${s.seatCode}`);
  seenCodes.add(s.seatCode);
  if (!zoneSet.has(s.zoneLabel)) errors.push(`Unknown zoneLabel: ${s.zoneLabel} (${s.seatCode})`);
  if (!Number.isInteger(s.capacity) || s.capacity < 1) errors.push(`Invalid capacity: ${s.seatCode}`);
  if (!Number.isFinite(s.position.x) || !Number.isFinite(s.map2D.x)) errors.push(`Non-finite coords: ${s.seatCode}`);
}
let adjLinks = 0;
for (const s of seats) {
  for (const a of s.adjacencies) {
    if (a === s.seatCode || !seenCodes.has(a)) errors.push(`Invalid adjacency ${s.seatCode} -> ${a}`);
    else adjLinks += 1;
  }
}
if (seats.length !== 869) errors.push(`Expected 869 seats, got ${seats.length}`);
const a1Count = seats.filter((s) => s.groupCode === 'A1').length;
if (a1Count !== 35) errors.push(`Expected 35 A1 seats, got ${a1Count}`);
const a2Count = seats.filter((s) => s.groupCode === 'A2').length;
if (a2Count !== 12) errors.push(`Expected 12 A2 seats, got ${a2Count}`);
const a5Count = seats.filter((s) => s.groupCode === 'A5').length;
if (a5Count !== 18) errors.push(`Expected 18 A5 seats, got ${a5Count}`);
const e0Count = seats.filter((s) => s.groupCode === 'E0').length;
if (e0Count !== 28) errors.push(`Expected 28 E0 seats, got ${e0Count}`);
if (errors.length > 0) {
  console.error('Seat-map export validation FAILED:', errors.slice(0, 20));
  process.exit(1);
}

const outPath = path.join(projectRoot, 'docs', 'tam-dao-venue-seats-v15.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2) + '\n', 'utf8');

console.log(
  JSON.stringify(
    {
      status: 'PASSED',
      output: outPath,
      totalSeats: seats.length,
      zonesCount: zones.length,
      zones: zones.map((z) => `${z.code} (${z.seatCount})`),
      groupCodes: groupCodes.size,
      adjacencyLinksVerified: adjLinks,
      heroPineStagePos: dataset.heroPines[0],
    },
    null,
    2,
  ),
);
