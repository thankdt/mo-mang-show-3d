import type { ShowEvent } from '@/types/venue';

export const LANDING_PREVIEW_PATH = '/trang-chu-moi';

export function isLandingPreviewPath(pathname: string): boolean {
  if (!import.meta.env.DEV && import.meta.env.VITE_ENABLE_LANDING_PREVIEW !== '1') {
    return false;
  }
  return pathname.replace(/\/+$/, '').toLowerCase() === LANDING_PREVIEW_PATH;
}

export const RESERVED_STOREFRONT_PATHS = new Set([
  '',
  '/',
  '/admin',
  '/sale',
  '/ctv',
  '/theq',
  LANDING_PREVIEW_PATH,
]);

const STATIC_ROOT_SEGMENTS = new Set([
  'api',
  'assets',
  'images',
  'fonts',
  'models',
  'textures',
  'data',
  'socket.io',
  'mcp',
]);

const SHOW_PREFIX_SEGMENTS = new Set(['shows', 'show', 'dat-ve', 'suat-dien']);

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment).trim().toLowerCase();
  } catch {
    return segment.trim().toLowerCase();
  }
}

/**
 * Extracts a show slug or UUID from any supported storefront URL format:
 * - `/<slug>` or `/<slug>/`
 * - `/shows/<slug>`, `/show/<slug>`, `/dat-ve/<slug>`, `/suat-dien/<slug>`
 * - `/?show=<slug>` or `/?showId=<id>`
 */
export function extractShowSlugFromLocation(
  pathname: string,
  search = '',
): string | null {
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const q = (params.get('show') || params.get('showId') || '').trim();
      if (q) return q.toLowerCase();
    } catch {
      // ignore malformed query strings
    }
  }

  const clean = pathname.replace(/\/+$/, '');
  if (!clean || RESERVED_STOREFRONT_PATHS.has(clean.toLowerCase())) {
    return null;
  }

  const segments = clean
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean);

  if (segments.length === 1) {
    const first = safeDecode(segments[0]);
    if (!first || STATIC_ROOT_SEGMENTS.has(first)) return null;
    return first;
  }

  if (segments.length === 2 && SHOW_PREFIX_SEGMENTS.has(segments[0].toLowerCase())) {
    const slug = safeDecode(segments[1]);
    return slug || null;
  }

  return null;
}

export function findShowBySlugOrId(
  shows: ShowEvent[],
  slugOrId: string | null | undefined,
): ShowEvent | undefined {
  const needle = slugOrId?.trim().toLowerCase();
  if (!needle) return undefined;
  return shows.find(
    (sh) =>
      (sh.slug && sh.slug.trim().toLowerCase() === needle) ||
      sh.id.trim().toLowerCase() === needle,
  );
}

/**
 * Strips one-shot `?show=` / `?showId=` query params after canonicalizing the path
 * to `/<slug>`, while strictly preserving `?ref=`, `?agency=`, UTM params, etc.
 */
export function buildCleanShowSearch(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search);
    params.delete('show');
    params.delete('showId');
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
  } catch {
    return search;
  }
}
