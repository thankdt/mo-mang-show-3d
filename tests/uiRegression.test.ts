import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

const LEGACY_UNUSED_FILES = new Set([
  path.normalize('src/components/layout/LeftToolbar.tsx'),
]);

const INVALID_TAILWIND_V3_CLASSES = [
  'bg-white/92',
  'bg-white/88',
  'shadow-xs',
  'h-8.5',
  'py-0.2',
  'backdrop-blur-xs',
  'w-5.5',
  'h-5.5',
  '/12',
] as const;

const LEGACY_2D_FORBIDDEN_TOKENS = [
  '#F7F7F4',
  '#F4F5F1',
  '#F2F4F0',
  '#153D33',
  '#B58A4A',
  'Playfair',
  'Dancing',
  'backdrop-blur',
  'spatial-glass',
  'spatial-dock',
  'mobile-sheet-glass',
  'gold-cta',
] as const;

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      const rel = path.normalize(path.relative(ROOT_DIR, fullPath));
      if (!LEGACY_UNUSED_FILES.has(rel)) {
        out.push(rel);
      }
    }
  }
  return out.sort();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findTokenMatches(
  files: string[],
  tokens: readonly string[],
  substringFallback = false
): Array<{ file: string; token: string }> {
  const hits: Array<{ file: string; token: string }> = [];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    for (const token of tokens) {
      if (substringFallback) {
        if (content.toLowerCase().includes(token.toLowerCase())) {
          hits.push({ file: rel, token });
        }
        continue;
      }
      const re = new RegExp(`(?<![\\w-])${escapeRegExp(token)}(?![\\w./-])`);
      if (re.test(content)) {
        hits.push({ file: rel, token });
      }
    }
  }
  return hits;
}

describe('Mơ Màng Show — Ticketbox Dark 2D UI & Architecture Regression Guards', () => {
  it('contains zero invalid Tailwind v3.4 utility classes across all active src/ TS/TSX files', () => {
    const activeSrcFiles = collectTsFiles(SRC_DIR);
    expect(activeSrcFiles.length).toBeGreaterThan(0);

    const invalidHits = findTokenMatches(activeSrcFiles, INVALID_TAILWIND_V3_CLASSES);
    expect(invalidHits).toEqual([]);
  });

  it('enforces Ticketbox dark 2D system tokens (#27272A, #18181B, #38383D, #2DC275, Be Vietnam Pro) in root & design tokens', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    expect(indexHtml).toContain('Be+Vietnam+Pro');
    expect(indexHtml).toContain('#27272A');
    expect(indexHtml).toContain('content="#2DC275"');
    expect(indexHtml).not.toContain('overflow-hidden');

    const tailwindCfg = fs.readFileSync(path.join(ROOT_DIR, 'tailwind.config.js'), 'utf8');
    expect(tailwindCfg).toContain('Be Vietnam Pro');
    expect(tailwindCfg).toContain('#27272A');
    expect(tailwindCfg).toContain('#18181B');
    expect(tailwindCfg).toContain('#38383D');
    expect(tailwindCfg).toContain('#2DC275');

    const tokens2D = fs.readFileSync(
      path.join(ROOT_DIR, 'src/features/booking-2d/designTokens2D.ts'),
      'utf8'
    );
    expect(tokens2D).toContain('#27272A');
    expect(tokens2D).toContain('#18181B');
    expect(tokens2D).toContain('#38383D');
    expect(tokens2D).toContain('#2DC275');

    const indexCss = fs.readFileSync(path.join(ROOT_DIR, 'src/index.css'), 'utf8');
    expect(indexCss).toContain('Be Vietnam Pro');
    expect(indexCss).toMatch(/#27272A/i);
    expect(indexCss).toMatch(/#18181B/i);
    expect(indexCss).toMatch(/#38383D/i);
    expect(indexCss).toMatch(/#2DC275/i);
    expect(indexCss).toContain('prefers-reduced-motion: reduce');
  });

  it('contains zero legacy cream/forest-green/editorial/glassmorphism regressions in 2D components', () => {
    const dark2DDirs = [
      'src/features/home',
      'src/features/event-detail',
      'src/features/booking-2d',
      'src/features/seat-map',
      'src/features/checkout',
      'src/features/my-tickets',
      'src/features/comparison',
      'src/features/booking',
    ];
    const files2D = [
      'src/App.tsx',
      'src/components/layout/SiteHeader.tsx',
      'src/components/layout/SiteFooter.tsx',
      'src/components/pages/SecondaryViews.tsx',
      ...dark2DDirs.flatMap((dir) => collectTsFiles(path.join(ROOT_DIR, dir))),
    ];

    const legacyHits = findTokenMatches(files2D, LEGACY_2D_FORBIDDEN_TOKENS, true);
    expect(legacyHits).toEqual([]);
  });

  it('gates SecondaryViews strictly to 3D mode and lazy-loads MoMangCanvas in App.tsx', () => {
    const appSource = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(appSource).toMatch(/const MoMangCanvas\s*=\s*lazy\(/);
    expect(appSource).toMatch(/import\('@\/scene\/MoMangCanvas'\)/);
    expect(appSource).toMatch(/is3DMode\s*&&\s*activeNav\s*!==\s*'seats'[\s\S]*?<SecondaryViews/);
  });

  it('isolates InteractiveSeatMap2D compact mode from map2DViewport and removes legacy LAYER 0 pine/contour SVG paths', () => {
    const map2dSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/features/seat-map/InteractiveSeatMap2D.tsx'),
      'utf8'
    );
    expect(map2dSource).toContain('const SeatGlyph2D = memo(');
    expect(map2dSource).toContain('Quay lại toàn cảnh');
    expect(map2dSource).toContain('SÂN KHẤU');

    // Compact mode (3D drawer) must stay isolated from persisted 2D map2DViewport
    expect(map2dSource).toMatch(/if\s*\(isCompact\)[\s\S]*?return\s*\{\s*zoom:\s*1/);
    expect(map2dSource).toMatch(/if\s*\(isCompact\)\s*return;[\s\S]*?setMap2DViewport/);

    // Zero legacy LAYER 0 topographic contour / pine tree paths
    expect(map2dSource).not.toContain('LAYER 0');
    expect(map2dSource).not.toMatch(/pine|contour|topographic/i);

    const mapGeometrySource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/features/seat-map/mapGeometry.ts'),
      'utf8'
    );
    expect(mapGeometrySource).not.toContain('LAYER 0');
    expect(mapGeometrySource).not.toMatch(/pine|contour/i);
  });

  it('preserves responsive overflow/label guards in 3D TopNavBar', () => {
    const topNavSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/layout/TopNavBar.tsx'),
      'utf8'
    );
    expect(topNavSource).toMatch(/ref=\{dropdownRef\}[^>]*className="[^"]*\bmin-w-0\b[^"]*"/);
    expect(topNavSource).toMatch(
      /className="[^"]*\b2xl:inline\b[^"]*"[^>]*>\s*\{m\.label\}/
    );
  });
});
