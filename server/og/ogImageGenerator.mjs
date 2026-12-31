/**
 * Automatic 1200x630 Open Graph Image Composer for Mơ Màng Show Tam Đảo
 * - Takes any show poster (portrait 3:4, square 1:1, or landscape 16:9) and produces a crisp 1200x630 JPEG:
 *   - Portrait/Square posters: 100% UNCROPPED poster dead-center over color-matched blurred ambient backdrop
 *     with soft vignette, drop shadow, and champagne-gold hairline frame (zero heads/text cut off on Zalo,
 *     Messenger, Facebook, Telegram, WhatsApp 1:1 crop, or iMessage!).
 *   - Landscape wide images (ratio >= 1.62): smart attention-cropped 1200x630 JPEG.
 * - Hardened against SSRF (strict host allowlist & local path traversal guard), download caps, and corrupt images.
 * - 2-tier cache: hot RAM LRU (64 images) + persistent disk cache (server/data/og-cache/, bounded to 200 files).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const POSTER_MAX_H = 602;
const POSTER_MAX_W = 1120;
const POSTER_CORNER_RADIUS = 14;
const LANDSCAPE_FULL_BLEED_RATIO = 1.62;
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024; // 15MB safety cap
const DEFAULT_FETCH_TIMEOUT_MS = 5000;
const MAX_RAM_CACHE_ENTRIES = 64;
const MAX_DISK_CACHE_FILES = 200;

const DEFAULT_ALLOWED_IMAGE_HOSTS = new Set([
  'momangshow.vn',
  'www.momangshow.vn',
  'api.momangshow.vn',
  'admin.momangshow.vn',
  've.momangshow.vn',
  'cdn.momangshow.vn',
  '127.0.0.1',
  'localhost',
]);

function buildAllowedHostSet(extraHosts = []) {
  const set = new Set(DEFAULT_ALLOWED_IMAGE_HOSTS);
  const envHosts = String(process.env.OG_ALLOWED_IMAGE_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  for (const h of [...envHosts, ...extraHosts]) {
    if (h) set.add(String(h).trim().toLowerCase());
  }
  return set;
}

function isUrlAllowed(urlStr, allowedHosts) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const hostname = parsed.hostname.toLowerCase();
    if (allowedHosts.has(hostname)) return true;
    // Allow any *.momangshow.vn subdomain automatically
    if (hostname.endsWith('.momangshow.vn')) return true;
    return false;
  } catch {
    return false;
  }
}

function sanitizeCacheFilename(rawKey) {
  const safe = String(rawKey || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return safe || 'og-card';
}

function buildRoundedMaskSvg(width, height, radius) {
  return Buffer.from(
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#ffffff"/>` +
      `</svg>`,
  );
}

function buildBackdropOverlaySvg(posterW, posterH, left, top, radius) {
  return Buffer.from(
    `<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">` +
      `<defs>` +
      `<radialGradient id="mm-vig" cx="50%" cy="50%" r="68%">` +
      `<stop offset="0%" stop-color="#060c1b" stop-opacity="0.06"/>` +
      `<stop offset="68%" stop-color="#060c1b" stop-opacity="0.34"/>` +
      `<stop offset="100%" stop-color="#060c1b" stop-opacity="0.68"/>` +
      `</radialGradient>` +
      `<filter id="mm-shadow" x="-15%" y="-15%" width="130%" height="130%">` +
      `<feGaussianBlur in="SourceAlpha" stdDeviation="18"/>` +
      `<feOffset dx="0" dy="10"/>` +
      `<feComponentTransfer><feFuncA type="linear" slope="0.68"/></feComponentTransfer>` +
      `</filter>` +
      `</defs>` +
      `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#mm-vig)"/>` +
      `<rect x="${left}" y="${top}" width="${posterW}" height="${posterH}" rx="${radius}" ry="${radius}" fill="#000000" filter="url(#mm-shadow)"/>` +
      `</svg>`,
  );
}

function buildGoldFrameSvg(posterW, posterH, left, top, radius) {
  return Buffer.from(
    `<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="${left + 0.75}" y="${top + 0.75}" width="${posterW - 1.5}" height="${posterH - 1.5}" rx="${radius}" ry="${radius}" fill="none" stroke="rgba(249,222,145,0.48)" stroke-width="1.5"/>` +
      `</svg>`,
  );
}

/**
 * Composes a 1200x630 baseline JPEG OG card from raw image bytes (JPEG/PNG/WebP/AVIF).
 * @param {Buffer} sourceBuffer
 * @returns {Promise<{ buffer: Buffer; width: number; height: number; mode: 'landscape-cover' | 'portrait-framed' }>}
 */
export async function composeOgCardBuffer(sourceBuffer) {
  if (!Buffer.isBuffer(sourceBuffer) || sourceBuffer.length === 0) {
    throw new Error('Empty image buffer');
  }

  // Auto-orient according to EXIF before measuring dimensions
  const orientedBuffer = await sharp(sourceBuffer, { failOn: 'none', limitInputPixels: 40_000_000 })
    .rotate()
    .toBuffer();

  const meta = await sharp(orientedBuffer, { failOn: 'none' }).metadata();
  const srcW = Number(meta.width || 0);
  const srcH = Number(meta.height || 0);
  if (!srcW || !srcH) {
    throw new Error('Unable to decode image dimensions');
  }

  const aspectRatio = srcW / srcH;

  // Already wide landscape (e.g. 16:9 or 1.91:1 banner / blog cover) -> clean full-bleed smart crop
  if (aspectRatio >= LANDSCAPE_FULL_BLEED_RATIO) {
    const buffer = await sharp(orientedBuffer)
      .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: 'attention', kernel: sharp.kernel.lanczos3 })
      .flatten({ background: '#0d1128' })
      .jpeg({ quality: 86, mozjpeg: true, progressive: false })
      .toBuffer();
    return { buffer, width: OG_WIDTH, height: OG_HEIGHT, mode: 'landscape-cover' };
  }

  // Portrait or square poster (e.g. 3:4 show posters) -> 100% uncropped poster centered on blurred backdrop
  const scale = Math.min(POSTER_MAX_W / srcW, POSTER_MAX_H / srcH);
  const posterW = Math.max(120, Math.min(POSTER_MAX_W, Math.round(srcW * scale)));
  const posterH = Math.max(120, Math.min(POSTER_MAX_H, Math.round(srcH * scale)));
  const left = Math.round((OG_WIDTH - posterW) / 2);
  const top = Math.round((OG_HEIGHT - posterH) / 2);

  const [backdropBuffer, roundedPosterBuffer] = await Promise.all([
    sharp(orientedBuffer)
      .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: 'centre' })
      .blur(26)
      .modulate({ brightness: 0.42, saturation: 1.18 })
      .flatten({ background: '#0d1128' })
      .toBuffer(),
    sharp(orientedBuffer)
      .resize(posterW, posterH, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
      .flatten({ background: '#0d1128' })
      .ensureAlpha()
      .composite([
        {
          input: buildRoundedMaskSvg(posterW, posterH, POSTER_CORNER_RADIUS),
          blend: 'dest-in',
        },
      ])
      .png()
      .toBuffer(),
  ]);

  const buffer = await sharp(backdropBuffer)
    .composite([
      { input: buildBackdropOverlaySvg(posterW, posterH, left, top, POSTER_CORNER_RADIUS), top: 0, left: 0 },
      { input: roundedPosterBuffer, top, left },
      { input: buildGoldFrameSvg(posterW, posterH, left, top, POSTER_CORNER_RADIUS), top: 0, left: 0 },
    ])
    .jpeg({ quality: 86, mozjpeg: true, progressive: false })
    .toBuffer();

  return { buffer, width: OG_WIDTH, height: OG_HEIGHT, mode: 'portrait-framed' };
}

class RamImageLru {
  constructor(maxEntries = MAX_RAM_CACHE_ENTRIES) {
    this.maxEntries = maxEntries;
    this.map = new Map();
  }

  get(key) {
    const val = this.map.get(key);
    if (!val) return null;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key, buffer) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, buffer);
  }

  size() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }
}

/**
 * Creates a cached, SSRF-hardened OG image service that downloads/reads source posters
 * and outputs 1200x630 JPEG cards with RAM + disk caching and graceful fallback.
 */
export function createOgImageService(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const cacheDir = options.cacheDir || path.join(rootDir, 'server', 'data', 'og-cache');
  const publicOrigin = String(options.publicOrigin || process.env.PUBLIC_BASE_URL || 'https://momangshow.vn')
    .trim()
    .replace(/\/+$/, '');
  const internalMediaOrigin = String(
    options.internalMediaOrigin ?? process.env.OG_INTERNAL_MEDIA_ORIGIN ?? '',
  )
    .trim()
    .replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const fetchTimeoutMs = Number(options.fetchTimeoutMs || DEFAULT_FETCH_TIMEOUT_MS);

  const extraHosts = [];
  for (const candidate of [publicOrigin, internalMediaOrigin, options.apiBaseUrl]) {
    if (!candidate) continue;
    try {
      extraHosts.push(new URL(candidate).hostname);
    } catch {
      // ignore invalid URL
    }
  }
  const allowedHosts = buildAllowedHostSet([...extraHosts, ...(options.allowedHosts || [])]);

  const staticDirs = [
    path.resolve(rootDir, 'dist'),
    path.resolve(rootDir, 'public'),
  ];
  const fallbackCoverCandidates = [
    path.resolve(rootDir, 'dist', 'landing-v30', 'og-cover.jpg'),
    path.resolve(rootDir, 'public', 'landing-v30', 'og-cover.jpg'),
  ];

  fs.mkdirSync(cacheDir, { recursive: true });
  const ramCache = new RamImageLru(options.maxRamEntries || MAX_RAM_CACHE_ENTRIES);
  const inflight = new Map();
  let fallbackBufferCache = null;

  function loadFallbackCoverBuffer() {
    if (fallbackBufferCache) return fallbackBufferCache;
    for (const p of fallbackCoverCandidates) {
      try {
        if (fs.existsSync(p)) {
          fallbackBufferCache = fs.readFileSync(p);
          return fallbackBufferCache;
        }
      } catch {
        // try next
      }
    }
    return null;
  }

  function tryReadLocalStaticAsset(urlStr) {
    let pathname = '';
    try {
      if (/^https?:\/\//i.test(urlStr)) {
        const parsed = new URL(urlStr);
        const pubHost = new URL(publicOrigin).hostname.toLowerCase();
        if (parsed.hostname.toLowerCase() !== pubHost) return null;
        pathname = parsed.pathname;
      } else {
        pathname = urlStr.split('?')[0];
      }
    } catch {
      return null;
    }

    if (!pathname || pathname.startsWith('/api/')) return null;
    const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return null;

    for (const dir of staticDirs) {
      const candidate = path.resolve(dir, rel);
      if (!candidate.startsWith(dir + path.sep)) continue;
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size > 0 && stat.size <= MAX_DOWNLOAD_BYTES) {
          return fs.readFileSync(candidate);
        }
      } catch {
        // continue
      }
    }
    return null;
  }

  function maybeRewriteToInternalOrigin(urlStr) {
    if (!internalMediaOrigin) return urlStr;
    try {
      const parsed = new URL(urlStr);
      if (parsed.pathname.startsWith('/api/')) {
        return `${internalMediaOrigin}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // ignore
    }
    return urlStr;
  }

  async function fetchImageBytes(targetUrl) {
    if (!isUrlAllowed(targetUrl, allowedHosts)) {
      throw new Error(`Disallowed OG source image host: ${targetUrl}`);
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('No fetch implementation available');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), fetchTimeoutMs);
    try {
      const res = await fetchImpl(targetUrl, {
        method: 'GET',
        headers: { Accept: 'image/*', 'User-Agent': 'MoMang-OG-ImageComposer/1.0' },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Poster download failed with HTTP ${res.status}`);
      }
      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > MAX_DOWNLOAD_BYTES) {
        throw new Error('Poster exceeds maximum allowed size');
      }
      const arrayBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      if (buf.length === 0 || buf.length > MAX_DOWNLOAD_BYTES) {
        throw new Error('Poster payload empty or exceeds size limit');
      }
      return buf;
    } finally {
      clearTimeout(timer);
    }
  }

  async function downloadSourceImage(urlStr) {
    const localBuf = tryReadLocalStaticAsset(urlStr);
    if (localBuf) return localBuf;

    const internalUrl = maybeRewriteToInternalOrigin(urlStr);
    if (internalUrl !== urlStr) {
      try {
        return await fetchImageBytes(internalUrl);
      } catch {
        // Internal localhost origin unreachable -> transparently retry canonical public URL
      }
    }
    return fetchImageBytes(urlStr);
  }

  function pruneDiskCacheIfNeeded() {
    try {
      const files = fs
        .readdirSync(cacheDir)
        .filter((f) => f.endsWith('.jpg'))
        .map((f) => {
          const full = path.join(cacheDir, f);
          const stat = fs.statSync(full);
          return { full, mtimeMs: stat.mtimeMs };
        });
      if (files.length <= MAX_DISK_CACHE_FILES) return;
      files.sort((a, b) => a.mtimeMs - b.mtimeMs);
      const toDelete = files.slice(0, files.length - MAX_DISK_CACHE_FILES);
      for (const item of toDelete) {
        try {
          fs.unlinkSync(item.full);
        } catch {
          // ignore race
        }
      }
    } catch {
      // ignore disk prune error
    }
  }

  /**
   * Returns a rendered 1200x630 JPEG buffer for the given source poster URL (RAM -> Disk -> Compose).
   * Falls back cleanly to og-cover.jpg if anything fails.
   */
  async function getOrCreateOgCard({ cacheId, sourceUrl }) {
    if (!sourceUrl) {
      return { buffer: loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' };
    }

    const urlHash = crypto.createHash('sha256').update(String(sourceUrl)).digest('hex').slice(0, 12);
    const key = `${sanitizeCacheFilename(cacheId)}-${urlHash}`;

    const ramHit = ramCache.get(key);
    if (ramHit) {
      return { buffer: ramHit, isFallback: false, cacheHit: 'ram' };
    }

    const diskPath = path.join(cacheDir, `${key}.jpg`);
    try {
      if (fs.existsSync(diskPath)) {
        const diskBuf = fs.readFileSync(diskPath);
        if (diskBuf.length > 0) {
          ramCache.set(key, diskBuf);
          return { buffer: diskBuf, isFallback: false, cacheHit: 'disk' };
        }
      }
    } catch {
      // fall through to regenerate
    }

    if (inflight.has(key)) {
      return inflight.get(key);
    }

    const job = (async () => {
      try {
        const rawBuf = await downloadSourceImage(sourceUrl);
        const { buffer } = await composeOgCardBuffer(rawBuf);
        ramCache.set(key, buffer);
        try {
          const tmpPath = `${diskPath}.${process.pid}.${Date.now()}.tmp`;
          fs.writeFileSync(tmpPath, buffer);
          fs.renameSync(tmpPath, diskPath);
          pruneDiskCacheIfNeeded();
        } catch {
          // disk cache is best-effort
        }
        return { buffer, isFallback: false, cacheHit: 'miss' };
      } catch (err) {
        console.warn(`[OG Image] Falling back to default cover for ${cacheId}:`, err?.message || err);
        return { buffer: loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' };
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, job);
    return job;
  }

  return {
    getOrCreateOgCard,
    loadFallbackCoverBuffer,
    getStats() {
      let diskCount = 0;
      try {
        diskCount = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.jpg')).length;
      } catch {
        diskCount = 0;
      }
      return {
        ramCacheSize: ramCache.size(),
        diskCacheSize: diskCount,
        inflightCount: inflight.size,
      };
    },
    clearRamCache() {
      ramCache.clear();
    },
  };
}
