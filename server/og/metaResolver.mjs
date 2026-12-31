/**
 * Dynamic Open Graph Metadata Resolver for Mơ Màng Show Tam Đảo
 * - Mirrors storefront route parsing (src/utils/showUrl.ts) for Show, Blog & Editorial routes
 * - Fetches live show/blog metadata from Huy Backend API (/api/v1/shows/:slug, /api/v1/cms/pages/blog-posts-v1)
 *   with optional local SQLite fallback when running standalone server/index.mjs
 * - Bounded in-memory TTL cache + in-flight coalescing (anti-stampede) + hard timeout + fail-safe fallback
 */
import crypto from 'node:crypto';

export const DEFAULT_PUBLIC_ORIGIN = 'https://momangshow.vn';
export const DEFAULT_OG_COVER_PATH = '/landing-v30/og-cover.jpg?v=1';

export const SITE_DEFAULTS = Object.freeze({
  siteName: 'Mơ Màng Show · Tam Đảo',
  title: 'Mơ Màng Show · Tam Đảo — Đêm nhạc trên mây',
  description:
    'Một chút hoàng hôn, những giai điệu yêu thích và người mình thương — giữa thị trấn mây Tam Đảo. Xem lịch diễn, sơ đồ 2D/3D 869 ghế thật và nhận vé điện tử QR ngay.',
  ogImageAlt: 'Mơ Màng Show Tam Đảo — Đêm nhạc trên mây',
});

const RESERVED_STOREFRONT_PATHS = new Set([
  '',
  '/',
  '/admin',
  '/sale',
  '/ctv',
  '/theq',
  '/lich-dien',
  '/lich-dien/show-dac-biet',
  '/lich-dien/show-thuong-ngay',
  '/chinh-sach',
  '/quy-dinh-tham-gia-show',
  '/blog',
  '/trang-chu-moi',
  '/lich-dien-moi',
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
  'og',
  'ws',
  'landing-v30',
  'landing-v29',
  'robots.txt',
  'sitemap.xml',
  'favicon.ico',
  'favicon.png',
  'favicon.svg',
  'apple-touch-icon.png',
]);

const SHOW_PREFIX_SEGMENTS = new Set(['shows', 'show', 'dat-ve', 'suat-dien']);
const FILE_EXT_RE = /\.[a-z0-9]{2,6}$/i;

const STATIC_PAGE_META = Object.freeze({
  '/lich-dien': {
    title: 'Lịch diễn Mơ Màng Show · Tam Đảo — Đặt vé đêm nhạc trên mây',
    description:
      'Xem toàn bộ lịch diễn ca sĩ mới nhất tại Mơ Màng Show Tam Đảo. Chọn chỗ ngồi trực quan trên sơ đồ 2D/3D 869 ghế thật và nhận vé điện tử QR ngay.',
  },
  '/lich-dien/show-dac-biet': {
    title: 'Show Đặc Biệt — Mơ Màng Show · Tam Đảo',
    description:
      'Danh sách các đêm nhạc Show Đặc Biệt quy tụ nghệ sĩ khách mời tại Mơ Màng Show Tam Đảo. Xem sơ đồ 2D/3D 869 ghế thật và đặt vé điện tử QR ngay.',
  },
  '/lich-dien/show-thuong-ngay': {
    title: 'Show Thường Ngày — Mơ Màng Show · Tam Đảo',
    description:
      'Lịch diễn các đêm nhạc Show Thường Ngày giữa thị trấn sương mù Tam Đảo. Chọn ghế trực quan trên sơ đồ 2D/3D 869 ghế thật và nhận vé điện tử QR ngay.',
  },
  '/lich-dien-moi': {
    title: 'Lịch diễn Mơ Màng Show · Tam Đảo — Đặt vé đêm nhạc trên mây',
    description:
      'Xem toàn bộ lịch diễn ca sĩ mới nhất tại Mơ Màng Show Tam Đảo. Chọn chỗ ngồi trực quan trên sơ đồ 2D/3D 869 ghế thật và nhận vé điện tử QR ngay.',
  },
  '/blog': {
    title: 'Blog Mơ Màng Show · Tam Đảo — Tin tức đêm nhạc & kinh nghiệm săn mây',
    description:
      'Câu chuyện đêm nhạc trên mây, review sân khấu 869 ghế giữa rừng thông và kinh nghiệm đi Mơ Màng Show Tam Đảo trọn vẹn nhất.',
  },
  '/chinh-sach': {
    title: 'Điều khoản & Chính sách đặt vé — Mơ Màng Show Tam Đảo',
    description:
      'Chính sách đặt vé, thanh toán VietQR, đổi lịch trước 24h và hỗ trợ khách hàng tại Mơ Màng Coffee & Show Tam Đảo.',
  },
  '/quy-dinh-tham-gia-show': {
    title: 'Quy định tham gia show — Mơ Màng Show Tam Đảo',
    description:
      'Hướng dẫn giờ check-in, thời tiết Tam Đảo, quy định đồ uống & lưu ý quan trọng khi tham dự đêm nhạc tại Mơ Màng Show.',
  },
});

export const SOCIAL_BOT_UA_RE =
  /zalo|facebookexternalhit|facebookcatalog|facebot|messenger|telegrambot|twitterbot|linkedinbot|whatsapp|discordbot|slackbot|applebot|imessage|viber|line\/|kakaotalk|skypeuripreview|pinterest|googlebot|bingbot|duckduckbot|yandexbot|baiduspider|embedly|quora link preview|vkshare|redditbot|curl\/|og-preview/i;

export function isSocialOrSearchBot(userAgent) {
  return SOCIAL_BOT_UA_RE.test(String(userAgent || ''));
}

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment).trim().toLowerCase();
  } catch {
    return String(segment || '').trim().toLowerCase();
  }
}

/**
 * Classifies an incoming request path + query string into a route target for OG resolution.
 * @param {string} pathname
 * @param {string} [search='']
 * @returns {{ kind: 'show', slug: string } | { kind: 'blog', slug: string } | { kind: 'static', path: string } | { kind: 'skip' }}
 */
export function extractOgRouteTarget(pathname, search = '') {
  const rawPath = String(pathname || '/');
  const clean = rawPath.replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  // Check query deep-links (?show=<slug> or ?showId=<id>) even on `/`
  if (search) {
    try {
      const qs = search.startsWith('?') ? search : `?${search}`;
      const params = new URLSearchParams(qs);
      const view = (params.get('view') || '').trim().toLowerCase();
      if (view === 'admin' || view === 'my-tickets') {
        return { kind: 'static', path: '/' };
      }
      const qShow = (params.get('show') || params.get('showId') || '').trim();
      if (qShow) {
        return { kind: 'show', slug: safeDecode(qShow) };
      }
    } catch {
      // ignore malformed query strings
    }
  }

  // Blog article detail: /blog/:slug
  if (lower.startsWith('/blog/')) {
    const rest = clean.slice('/blog/'.length).split('/').filter(Boolean);
    if (rest.length === 1 && !FILE_EXT_RE.test(rest[0])) {
      const slug = safeDecode(rest[0]);
      if (slug) return { kind: 'blog', slug };
    }
    return { kind: 'skip' };
  }

  if (RESERVED_STOREFRONT_PATHS.has(lower)) {
    return { kind: 'static', path: lower };
  }

  const segments = clean.replace(/^\/+/, '').split('/').filter(Boolean);
  if (segments.length === 0) {
    return { kind: 'static', path: '/' };
  }

  const first = safeDecode(segments[0]);
  if (!first || STATIC_ROOT_SEGMENTS.has(first) || FILE_EXT_RE.test(segments[segments.length - 1])) {
    return { kind: 'skip' };
  }

  if (segments.length === 1) {
    return { kind: 'show', slug: first };
  }

  if (segments.length === 2 && SHOW_PREFIX_SEGMENTS.has(first)) {
    const slug = safeDecode(segments[1]);
    if (slug && !FILE_EXT_RE.test(slug)) {
      return { kind: 'show', slug };
    }
  }

  return { kind: 'skip' };
}

/**
 * Deterministic short version hash from an image URL so Zalo/FB automatically bust cache whenever a poster changes.
 */
export function computePosterVersionHash(imageUrl) {
  const input = String(imageUrl || '').trim();
  if (!input) return '1';
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 10);
}

export function normalizePublicOrigin(origin) {
  const raw = String(origin || DEFAULT_PUBLIC_ORIGIN).trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(raw) ? raw : DEFAULT_PUBLIC_ORIGIN;
}

/**
 * Resolves a relative or absolute media URL to a clean absolute URL.
 */
export function resolveMediaUrl(rawUrl, publicOrigin, mediaOrigin = publicOrigin) {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const base = normalizePublicOrigin(value.startsWith('/api/') ? mediaOrigin : publicOrigin);
  if (value.startsWith('/')) return `${base}${value}`;
  return `${base}/${value.replace(/^\/+/, '')}`;
}

export function formatShowDateTimeVn(startsAtIso, fallbackDate, fallbackTime) {
  if (startsAtIso) {
    const d = new Date(startsAtIso);
    if (!Number.isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(d);
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      if (map.day && map.month && map.year && map.hour && map.minute) {
        return `${map.hour}:${map.minute} · ${map.day}/${map.month}/${map.year}`;
      }
    }
  }
  if (fallbackDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fallbackDate).trim());
    const dateStr = m ? `${m[3]}/${m[2]}/${m[1]}` : String(fallbackDate).trim();
    return fallbackTime ? `${fallbackTime} · ${dateStr}` : dateStr;
  }
  return '';
}

export function formatVndPrice(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `${Math.round(num).toLocaleString('vi-VN')}đ`;
}

export function extractMinShowPriceVnd(show) {
  if (!show || typeof show !== 'object') return 0;
  const prices = [];
  if (Array.isArray(show.tiers)) {
    for (const t of show.tiers) {
      const v = Number(t?.priceVnd ?? t?.price ?? 0);
      if (Number.isFinite(v) && v > 0) prices.push(v);
    }
  }
  if (show.tierPrices && typeof show.tierPrices === 'object') {
    for (const v of Object.values(show.tierPrices)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) prices.push(n);
    }
  }
  if (prices.length === 0) return 0;
  return Math.min(...prices);
}

export function buildDefaultMeta(publicOrigin = DEFAULT_PUBLIC_ORIGIN, staticPath = '/') {
  const origin = normalizePublicOrigin(publicOrigin);
  const override = STATIC_PAGE_META[staticPath];
  const urlPath = staticPath && staticPath !== '/' ? staticPath : '/';
  const ogUrl = `${origin}${urlPath}`;
  const ogImage = `${origin}${DEFAULT_OG_COVER_PATH}`;
  return {
    kind: 'static',
    title: override?.title || SITE_DEFAULTS.title,
    description: override?.description || SITE_DEFAULTS.description,
    ogType: 'website',
    ogSiteName: SITE_DEFAULTS.siteName,
    ogTitle: override?.title || SITE_DEFAULTS.title,
    ogDescription: override?.description || SITE_DEFAULTS.description,
    ogUrl,
    canonicalUrl: ogUrl,
    ogImage,
    ogImageType: 'image/jpeg',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: override?.title || SITE_DEFAULTS.ogImageAlt,
    twitterTitle: override?.title || SITE_DEFAULTS.title,
    twitterDescription: override?.description || SITE_DEFAULTS.description,
    twitterImage: ogImage,
    rawPosterUrl: null,
  };
}

export function buildShowMeta(show, { publicOrigin = DEFAULT_PUBLIC_ORIGIN, mediaOrigin, fallbackSlug = '' } = {}) {
  const origin = normalizePublicOrigin(publicOrigin);
  const canonicalSlug = String(show.slug || fallbackSlug || show.id || '').trim();
  const titleCore = String(show.title || 'Đêm nhạc Mơ Màng Show').trim();
  const pageTitle = `${titleCore} | Mơ Màng Show Tam Đảo`;

  const dateTimeStr = formatShowDateTimeVn(
    show.startsAt,
    show.date || show.showDate,
    show.startTime || show.timeLabel,
  );
  const minPrice = extractMinShowPriceVnd(show);
  const priceText = minPrice > 0 ? `Vé từ ${formatVndPrice(minPrice)} (gồm đồ uống)` : 'Đặt vé chính thức';
  const venueName =
    (typeof show.venue === 'string' ? show.venue.trim() : show.venue?.name) ||
    'Mơ Màng Coffee & Show Tam Đảo';

  const descParts = [];
  if (dateTimeStr) descParts.push(`Đêm nhạc ${dateTimeStr} tại ${venueName}.`);
  else descParts.push(`Đêm nhạc tại ${venueName}.`);
  descParts.push(`${priceText} — Xem sơ đồ 2D/3D 869 ghế thật và nhận vé điện tử QR ngay.`);
  const description = descParts.join(' ');

  const rawPoster = resolveMediaUrl(
    show.posterUrl || show.posterImage || show.poster_image || '',
    origin,
    mediaOrigin || origin,
  );
  const versionHash = rawPoster ? computePosterVersionHash(rawPoster) : '1';
  const ogImage =
    rawPoster && canonicalSlug
      ? `${origin}/og/show/${encodeURIComponent(canonicalSlug)}.jpg?v=${versionHash}`
      : `${origin}${DEFAULT_OG_COVER_PATH}`;
  const ogUrl = canonicalSlug ? `${origin}/${encodeURIComponent(canonicalSlug)}` : `${origin}/`;

  return {
    kind: 'show',
    slug: canonicalSlug,
    title: pageTitle,
    description,
    ogType: 'website',
    ogSiteName: SITE_DEFAULTS.siteName,
    ogTitle: pageTitle,
    ogDescription: description,
    ogUrl,
    canonicalUrl: ogUrl,
    ogImage,
    ogImageType: 'image/jpeg',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: `${titleCore} — Poster chính thức Mơ Màng Show Tam Đảo`,
    twitterTitle: pageTitle,
    twitterDescription: description,
    twitterImage: ogImage,
    rawPosterUrl: rawPoster,
    posterVersion: versionHash,
  };
}

export function buildBlogMeta(post, { publicOrigin = DEFAULT_PUBLIC_ORIGIN, mediaOrigin } = {}) {
  const origin = normalizePublicOrigin(publicOrigin);
  const slug = String(post.slug || '').trim();
  const rawTitle = String(post.seoTitle || post.title || 'Blog Mơ Màng Show').trim();
  const pageTitle = /mơ màng/i.test(rawTitle) ? rawTitle : `${rawTitle} | Mơ Màng Show Tam Đảo`;
  const description = String(post.seoDescription || post.excerpt || SITE_DEFAULTS.description).trim().slice(0, 260);
  const rawCover = resolveMediaUrl(post.coverImage || '', origin, mediaOrigin || origin);
  const versionHash = rawCover ? computePosterVersionHash(rawCover) : '1';
  const ogImage =
    rawCover && slug
      ? `${origin}/og/blog/${encodeURIComponent(slug)}.jpg?v=${versionHash}`
      : `${origin}${DEFAULT_OG_COVER_PATH}`;
  const ogUrl = slug ? `${origin}/blog/${encodeURIComponent(slug)}` : `${origin}/blog`;

  return {
    kind: 'blog',
    slug,
    title: pageTitle,
    description,
    ogType: 'article',
    ogSiteName: SITE_DEFAULTS.siteName,
    ogTitle: pageTitle,
    ogDescription: description,
    ogUrl,
    canonicalUrl: ogUrl,
    ogImage,
    ogImageType: 'image/jpeg',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: rawTitle,
    twitterTitle: pageTitle,
    twitterDescription: description,
    twitterImage: ogImage,
    rawPosterUrl: rawCover,
    posterVersion: versionHash,
  };
}

class BoundedTtlCache {
  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
    this.map = new Map();
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      return { value: entry.value, stale: true };
    }
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, entry);
    return { value: entry.value, stale: false };
  }

  set(key, value, ttlMs) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  size() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }
}

/**
 * Creates a production-hardened OG metadata resolver with TTL cache, request coalescing, and fail-safe fallbacks.
 */
export function createMetaResolver(options = {}) {
  const publicOrigin = normalizePublicOrigin(options.publicOrigin || process.env.PUBLIC_BASE_URL || DEFAULT_PUBLIC_ORIGIN);
  const apiBaseUrl = String(
    options.apiBaseUrl ?? process.env.OG_API_BASE_URL ?? process.env.VITE_API_URL ?? `${publicOrigin}/api/v1`,
  )
    .trim()
    .replace(/\/+$/, '');
  const mediaOrigin = (() => {
    try {
      return new URL(apiBaseUrl).origin;
    } catch {
      return publicOrigin;
    }
  })();

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const localShowLookup = typeof options.localShowLookup === 'function' ? options.localShowLookup : null;
  const timeoutMs = Number(options.timeoutMs || process.env.OG_FETCH_TIMEOUT_MS || 1800);
  const showTtlMs = Number(options.showTtlMs || 60_000);
  const negativeTtlMs = Number(options.negativeTtlMs || 30_000);
  const blogTtlMs = Number(options.blogTtlMs || 120_000);

  const showCache = new BoundedTtlCache(500);
  const blogCache = new BoundedTtlCache(4);
  const inflight = new Map();

  async function fetchJsonWithTimeout(url) {
    if (typeof fetchImpl !== 'function') return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': 'MoMang-OG-Resolver/1.0' },
        signal: controller.signal,
      });
      if (!res.ok) return { status: res.status, json: null };
      const json = await res.json();
      return { status: res.status, json };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const fallbackPublicApiBase = `${publicOrigin}/api/v1`;

  async function fetchApiJson(subPath) {
    if (!apiBaseUrl || !/^https?:\/\//i.test(apiBaseUrl)) return null;
    const primary = await fetchJsonWithTimeout(`${apiBaseUrl}${subPath}`);
    if (primary !== null) return primary;
    // If local/custom upstream (e.g. 127.0.0.1:4000) is unreachable, fall back to public origin API
    if (apiBaseUrl !== fallbackPublicApiBase) {
      return fetchJsonWithTimeout(`${fallbackPublicApiBase}${subPath}`);
    }
    return null;
  }

  async function lookupShow(slug) {
    const key = `show:${slug.toLowerCase()}`;
    const cached = showCache.get(key);
    if (cached && !cached.stale) return cached.value;

    if (inflight.has(key)) return inflight.get(key);

    const promise = (async () => {
      try {
        let found = null;
        if (apiBaseUrl && /^https?:\/\//i.test(apiBaseUrl)) {
          const res = await fetchApiJson(`/shows/${encodeURIComponent(slug)}`);
          if (res?.status === 200 && res.json) {
            found = res.json.data || (res.json.id ? res.json : null);
          } else if (res === null && cached?.value) {
            // Upstream temporarily unreachable -> return stale cached show!
            return cached.value;
          }
        }

        if (!found && localShowLookup) {
          try {
            found = await localShowLookup(slug);
          } catch {
            found = null;
          }
        }

        showCache.set(key, found, found ? showTtlMs : negativeTtlMs);
        return found;
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, promise);
    return promise;
  }

  async function lookupBlogPost(slug) {
    const key = 'blog:all';
    const cached = blogCache.get(key);
    let posts = cached && !cached.stale ? cached.value : null;

    if (!posts) {
      if (inflight.has(key)) {
        posts = await inflight.get(key);
      } else {
        const promise = (async () => {
          try {
            if (!apiBaseUrl || !/^https?:\/\//i.test(apiBaseUrl)) return [];
            const res = await fetchApiJson('/cms/pages/blog-posts-v1');
            if (res?.status === 200 && res.json) {
              const list = res.json?.data?.contentJson?.posts || res.json?.contentJson?.posts || [];
              if (Array.isArray(list)) {
                blogCache.set(key, list, blogTtlMs);
                return list;
              }
            }
            if (res === null && cached?.value) return cached.value;
            blogCache.set(key, [], negativeTtlMs);
            return [];
          } finally {
            inflight.delete(key);
          }
        })();
        inflight.set(key, promise);
        posts = await promise;
      }
    }

    const needle = slug.toLowerCase();
    return (posts || []).find((p) => String(p?.slug || '').trim().toLowerCase() === needle) || null;
  }

  async function resolveShowMetaBySlug(slug) {
    const cleanSlug = safeDecode(slug);
    if (!cleanSlug) return null;
    const show = await lookupShow(cleanSlug);
    if (!show) return null;
    return buildShowMeta(show, { publicOrigin, mediaOrigin, fallbackSlug: cleanSlug });
  }

  async function resolveBlogMetaBySlug(slug) {
    const cleanSlug = safeDecode(slug);
    if (!cleanSlug) return null;
    const post = await lookupBlogPost(cleanSlug);
    if (!post) return null;
    return buildBlogMeta(post, { publicOrigin, mediaOrigin });
  }

  async function resolvePageMeta(pathname, search = '') {
    const target = extractOgRouteTarget(pathname, search);
    if (target.kind === 'skip') {
      return null;
    }
    if (target.kind === 'show') {
      const showMeta = await resolveShowMetaBySlug(target.slug);
      if (showMeta) return showMeta;
      return buildDefaultMeta(publicOrigin, '/');
    }
    if (target.kind === 'blog') {
      const blogMeta = await resolveBlogMetaBySlug(target.slug);
      if (blogMeta) return blogMeta;
      return buildDefaultMeta(publicOrigin, '/blog');
    }
    return buildDefaultMeta(publicOrigin, target.path);
  }

  return {
    publicOrigin,
    apiBaseUrl,
    resolvePageMeta,
    resolveShowMetaBySlug,
    resolveBlogMetaBySlug,
    getStats() {
      return {
        showCacheSize: showCache.size(),
        blogCacheSize: blogCache.size(),
        inflightCount: inflight.size,
      };
    },
    clearCache() {
      showCache.clear();
      blogCache.clear();
    },
  };
}
