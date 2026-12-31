import type { ShowEvent } from '@/types/venue';

export const LANDING_HOME_PATH = '/';
export const SCHEDULE_PAGE_PATH = '/lich-dien';
export const SCHEDULE_SPECIAL_PAGE_PATH = '/lich-dien/show-dac-biet';
export const SCHEDULE_REGULAR_PAGE_PATH = '/lich-dien/show-thuong-ngay';
export const POLICY_PAGE_PATH = '/chinh-sach';
export const RULES_PAGE_PATH = '/quy-dinh-tham-gia-show';
export const BLOG_PAGE_PATH = '/blog';
export const LANDING_PREVIEW_PATH = '/trang-chu-moi';
export const SCHEDULE_PREVIEW_PATH = '/lich-dien-moi';

export type ScheduleRouteCategory = 'all' | 'special' | 'regular';

export function getSchedulePathForCategory(category: ScheduleRouteCategory): string {
  if (category === 'special') return SCHEDULE_SPECIAL_PAGE_PATH;
  if (category === 'regular') return SCHEDULE_REGULAR_PAGE_PATH;
  return SCHEDULE_PAGE_PATH;
}

export function isLandingPreviewPath(
  pathname: string,
  search = '',
  hash = '',
): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (hash.trim().toLowerCase().startsWith('#admin')) return false;

  if (search) {
    try {
      const params = new URLSearchParams(search);
      const view = (params.get('view') || '').trim().toLowerCase();
      if (
        params.get('show') ||
        params.get('showId') ||
        params.get('order') ||
        params.get('ticketOrder') ||
        view === 'my-tickets' ||
        view === 'admin'
      ) {
        return false;
      }
    } catch {
      // ignore malformed query string
    }
  }

  return (
    clean === '/' ||
    clean === LANDING_PREVIEW_PATH ||
    clean === '/sale' ||
    clean === '/ctv' ||
    clean === '/theq'
  );
}

export function isSchedulePreviewPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return (
    clean === SCHEDULE_PAGE_PATH ||
    clean === SCHEDULE_PREVIEW_PATH ||
    clean === SCHEDULE_SPECIAL_PAGE_PATH ||
    clean === SCHEDULE_REGULAR_PAGE_PATH
  );
}

export function extractScheduleCategoryFromLocation(
  pathname: string,
  search = '',
): ScheduleRouteCategory {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === SCHEDULE_SPECIAL_PAGE_PATH) return 'special';
  if (clean === SCHEDULE_REGULAR_PAGE_PATH) return 'regular';
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const raw = (params.get('loai') || params.get('category') || '').trim().toLowerCase();
      if (raw === 'dac-biet' || raw === 'special' || raw === 'show-dac-biet') return 'special';
      if (raw === 'thuong-ngay' || raw === 'regular' || raw === 'show-thuong-ngay') return 'regular';
    } catch {
      // ignore malformed query strings
    }
  }
  return 'all';
}

export function isPolicyPreviewPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === POLICY_PAGE_PATH;
}

export function isRulesPreviewPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === RULES_PAGE_PATH;
}

export function isBlogPreviewPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === BLOG_PAGE_PATH || clean.startsWith(`${BLOG_PAGE_PATH}/`);
}

export function extractBlogSlugFromLocation(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '');
  const lower = clean.toLowerCase();
  if (!lower.startsWith(`${BLOG_PAGE_PATH}/`)) return null;
  const rawSlug = clean.slice(BLOG_PAGE_PATH.length + 1).split('/')[0] || '';
  if (!rawSlug) return null;
  try {
    return decodeURIComponent(rawSlug).trim().toLowerCase() || null;
  } catch {
    return rawSlug.trim().toLowerCase() || null;
  }
}

export const RESERVED_STOREFRONT_PATHS = new Set([
  '',
  '/',
  '/admin',
  '/sale',
  '/ctv',
  '/theq',
  SCHEDULE_PAGE_PATH,
  SCHEDULE_SPECIAL_PAGE_PATH,
  SCHEDULE_REGULAR_PAGE_PATH,
  POLICY_PAGE_PATH,
  RULES_PAGE_PATH,
  BLOG_PAGE_PATH,
  LANDING_PREVIEW_PATH,
  SCHEDULE_PREVIEW_PATH,
]);

const STATIC_ROOT_SEGMENTS = new Set([
  'api',
  'assets',
  'blog',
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
 * Strips one-shot `?show=`, `?showId=`, and `?view=` query params after canonicalizing the path
 * to `/`, `/lich-dien`, or `/<slug>`, while strictly preserving `?ref=`, `?agency=`, UTM params, etc.
 */
export function buildCleanShowSearch(search: string): string {
  if (!search) return '';
  try {
    const params = new URLSearchParams(search);
    params.delete('show');
    params.delete('showId');
    params.delete('view');
    params.delete('loai');
    params.delete('category');
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
  } catch {
    return search;
  }
}
