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

  // Build standalone vector SVG matching InteractiveSeatMap2D.tsx (exact 2778.png layout)
  const seatCircles = ALL_SEATS.map((s) => {
    const color = TIER_META[s.tier].color;
    return `  <circle id="seat-${s.id}" data-seat-id="${s.id}" data-group="${s.groupCode}" data-tier="${s.tier}" cx="${s.map2D.x}" cy="${s.map2D.y}" r="3.4" fill="${color}" stroke="#ffffff44" stroke-width="0.5"><title>${s.id} (${s.zoneLabel} • ${s.tier})</title></circle>`;
  }).join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 460" width="1280" height="920">
  <rect width="640" height="460" fill="#07142F"/>
  <text x="320" y="22" text-anchor="middle" fill="#F9DE91" font-family="sans-serif" font-size="12" font-weight="bold">SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW TAM ĐẢO (868 GHẾ • 44 NHÓM — CHÍNH THỨC 2778.PNG)</text>
  <circle cx="315" cy="96" r="52" fill="#3F3223" stroke="#E8B951" stroke-width="2.2"/>
  <text x="315" y="99" text-anchor="middle" fill="#F9DE91" font-family="serif" font-size="14" font-weight="bold">SÂN KHẤU</text>
  <rect x="200" y="218" width="218" height="17" rx="4" fill="#D4A617"/>
  <text x="309" y="230" text-anchor="middle" fill="#171206" font-family="sans-serif" font-size="9" font-weight="bold">LƯỚI VÕNG</text>
${seatCircles}
</svg>
`;
  fs.writeFileSync(path.join(OUT_DIR, 'venue-map-2d.svg'), svg, 'utf-8');
  console.log(`Exported public/data/seats-868.json (${ALL_SEATS.length} seats) & public/data/venue-map-2d.svg`);
} finally {
  await server.close();
}
