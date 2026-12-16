/**
 * Exports standalone deliverable artifacts required by Master Spec Section 28:
 * - public/data/seats-868.json (Full 868-seat 44-group JSON dataset)
 * - public/data/venue-map-2d.svg (Standalone interactive vector SVG seat map)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.join(ROOT, 'public/data');
fs.mkdirSync(OUT_DIR, { recursive: true });

const server = await createServer({
  root: ROOT,
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const { ALL_SEATS, SEAT_GROUPS } = await server.ssrLoadModule('/src/data/seatsData.ts');
  const { TIER_META } = await server.ssrLoadModule('/src/config/venueConfig.ts');

  const jsonOut = {
    meta: {
      venue: 'Mơ Màng Coffee & Show Tam Đảo',
      version: '3.0.0',
      isSimulatedEstimate: true,
      note: '868 seat codes across 44 groups digitized directly from official floorplan 2778.png and calibrated in 3D from 53 field-capture photos. Physical meter dimensions remain simulated estimates until laser survey.',
      totalSeats: ALL_SEATS.length,
      totalGroups: SEAT_GROUPS.length,
      groups: SEAT_GROUPS,
      generatedAt: new Date().toISOString(),
    },
    seats: ALL_SEATS,
  };
  fs.writeFileSync(
    path.join(OUT_DIR, 'seats-868.json'),
    JSON.stringify(jsonOut, null, 2),
    'utf-8'
  );

  // Build standalone vector SVG matching InteractiveSeatMap2D.tsx (876 seats, zero overlap)
  const seatRects = ALL_SEATS.map((s) => {
    const color = TIER_META[s.tier].color;
    const isPillow = s.seatType === 'hammock-beanbag';
    const w = isPillow ? 8.2 : 4.9;
    const h = isPillow ? 5.4 : 4.7;
    const rx = isPillow ? 2.5 : 1.35;
    return `  <rect id="seat-${s.id}" data-seat-id="${s.id}" data-group="${s.groupCode}" data-tier="${s.tier}" x="${(s.map2D.x - w / 2).toFixed(2)}" y="${(s.map2D.y - h / 2).toFixed(2)}" width="${w}" height="${h}" rx="${rx}" fill="${color}" stroke="#ffffff44" stroke-width="0.45"><title>${s.id} (${s.zoneLabel} • ${s.tier})</title></rect>`;
  }).join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 18 652 436" width="1304" height="872">
  <rect x="-8" y="18" width="652" height="436" fill="#061022"/>
  <path d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z" fill="#4D311B" stroke="#E8B951" stroke-width="2.1"/>
  <text x="338" y="124" text-anchor="middle" fill="#FCE7A8" font-family="serif" font-size="18" font-weight="bold">Mơ Màng</text>
  <text x="338" y="148" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="8" font-weight="bold">SÂN KHẤU</text>
  <rect x="154" y="218" width="472" height="15" rx="3.5" fill="#1E3152" stroke="#6482B4" stroke-width="0.8"/>
  <text x="244" y="228" text-anchor="middle" fill="#CBD5E1" font-family="sans-serif" font-size="7.5" font-weight="bold">LỐI ĐI CHÍNH</text>
  <text x="466" y="228" text-anchor="middle" fill="#CBD5E1" font-family="sans-serif" font-size="7.5" font-weight="bold">LỐI ĐI CHÍNH</text>
${seatRects}
</svg>
`;
  fs.writeFileSync(path.join(OUT_DIR, 'venue-map-2d.svg'), svg, 'utf-8');
  console.log(`Exported public/data/seats-868.json (${ALL_SEATS.length} seats) & public/data/venue-map-2d.svg`);
} finally {
  await server.close();
}
