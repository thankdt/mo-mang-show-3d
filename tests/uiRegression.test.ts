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
] as const;

const LEGACY_DARK_TOKENS = [
  'spatial-glass',
  'spatial-dock',
  'mobile-sheet-glass',
  'gold-cta',
  'text-pink-200',
  'bg-black/50',
  '#050912',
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
  tokens: readonly string[]
): Array<{ file: string; token: string }> {
  const hits: Array<{ file: string; token: string }> = [];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    for (const token of tokens) {
      const re = new RegExp(`(?<![\\w-])${escapeRegExp(token)}(?![\\w./-])`);
      if (re.test(content)) {
        hits.push({ file: rel, token });
      }
    }
  }
  return hits;
}

describe('Mơ Màng Show — Daylight UI & Responsive Layout Regression Guards', () => {
  it('contains zero invalid Tailwind v3.4 utility classes across all active src/ TS/TSX files', () => {
    const activeSrcFiles = collectTsFiles(SRC_DIR);
    expect(activeSrcFiles.length).toBeGreaterThan(0);

    const invalidHits = findTokenMatches(activeSrcFiles, INVALID_TAILWIND_V3_CLASSES);
    expect(invalidHits).toEqual([]);
  });

  it('contains zero dark-mode/legacy class regressions in reworked light-first UI files', () => {
    const reworkedUiDirs = [
      'src/features',
      'src/components/layout',
      'src/components/pages',
      'src/components/ui',
    ];
    const reworkedFiles = [
      'src/App.tsx',
      'src/scene/ZoneLabels3D.tsx',
      ...reworkedUiDirs.flatMap((dir) => collectTsFiles(path.join(ROOT_DIR, dir))),
    ];

    const legacyHits = findTokenMatches(reworkedFiles, LEGACY_DARK_TOKENS);
    expect(legacyHits).toEqual([]);
  });

  it('preserves responsive overflow/label guards in TopNavBar and InteractiveSeatMap2D', () => {
    const topNavSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/layout/TopNavBar.tsx'),
      'utf8'
    );
    expect(topNavSource).toMatch(/ref=\{dropdownRef\}[^>]*className="[^"]*\bmin-w-0\b[^"]*"/);
    expect(topNavSource).toMatch(
      /className="[^"]*\b2xl:inline\b[^"]*"[^>]*>\s*\{m\.label\}/
    );

    const map2dSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/features/seat-map/InteractiveSeatMap2D.tsx'),
      'utf8'
    );
    expect(map2dSource).toMatch(
      /className="[^"]*\bmin-w-0\b[^"]*\boverflow-hidden\b[^"]*"[\s\S]{0,260}className="[^"]*\btruncate\b[^"]*">SƠ ĐỒ SÂN KHẤU MƠ MÀNG/
    );
  });

  it('keeps light-first <html> root in index.html without class="dark"', () => {
    const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const htmlTagMatch = indexHtml.match(/<html\b[^>]*>/i);
    expect(htmlTagMatch).not.toBeNull();
    expect(htmlTagMatch![0]).not.toMatch(/\bclass\s*=\s*["'][^"']*\bdark\b[^"']*["']/i);
  });
});
