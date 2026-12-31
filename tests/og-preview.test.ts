import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  extractScheduleCategoryFromLocation,
  extractShowSlugFromLocation,
  getSchedulePathForCategory,
  isSchedulePreviewPath,
} from '@/utils/showUrl';
import { adaptLiveShowsForV30 } from '@/features/momang-landing-v30/v30Adapter';
import type { ShowEvent } from '@/types/venue';

// @ts-expect-error ESM server modules are plain JS
import { injectOgMetaIntoHtml } from '../server/og/htmlInjector.mjs';
// @ts-expect-error ESM server modules are plain JS
import { buildShowMeta, computePosterVersionHash, createMetaResolver, extractOgRouteTarget, formatShowDateTimeVn, isSocialOrSearchBot } from '../server/og/metaResolver.mjs';
// @ts-expect-error ESM server modules are plain JS
import { composeOgCardBuffer, createOgImageService, OG_HEIGHT, OG_WIDTH } from '../server/og/ogImageGenerator.mjs';
// @ts-expect-error ESM server modules are plain JS
import { createStandaloneOgApp } from '../server/ogServer.mjs';

const ROOT_DIR = path.resolve(process.cwd());
const REAL_INDEX_HTML = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf-8');

const SAMPLE_THANH_VA_SHOW = {
  id: '01a2cb40-8463-72d8-bad5-bee806ea1e83',
  slug: '09-02-2027-thanh-va-minishow-loving-you-b42m',
  title: '09.02.2027: THÀNH VÁ - MINISHOW "LOVING YOU"',
  subtitle: '01.01.2027 • Đêm nhạc Chào Năm Mới 2027',
  startsAt: '2027-02-09T13:00:00.000Z',
  venue: { name: 'Mơ Màng Coffee & Show' },
  posterUrl: 'https://momangshow.vn/api/v1/media/posters/01a2cb3f-84c4-7c79-b59e-5c7b1f06660f.jpg',
  tiers: [
    { code: 'VIP', priceVnd: 750000 },
    { code: 'Standard', priceVnd: 550000 },
  ],
};

describe('OG Route & Bot Classification', () => {
  it('classifies show, blog, static, and skip routes identically to storefront showUrl.ts', () => {
    expect(extractOgRouteTarget('/09-02-2027-thanh-va-minishow-loving-you-b42m')).toEqual({
      kind: 'show',
      slug: '09-02-2027-thanh-va-minishow-loving-you-b42m',
    });
    expect(extractOgRouteTarget('/shows/thanh-va-loving-you/')).toEqual({
      kind: 'show',
      slug: 'thanh-va-loving-you',
    });
    expect(extractOgRouteTarget('/dat-ve/show-31-12')).toEqual({
      kind: 'show',
      slug: 'show-31-12',
    });
    expect(extractOgRouteTarget('/', '?show=09-02-2027-thanh-va-minishow-loving-you-b42m&ref=CTV01')).toEqual({
      kind: 'show',
      slug: '09-02-2027-thanh-va-minishow-loving-you-b42m',
    });
    expect(extractOgRouteTarget('/blog/kinh-nghiem-di-mo-mang-show-tam-dao')).toEqual({
      kind: 'blog',
      slug: 'kinh-nghiem-di-mo-mang-show-tam-dao',
    });
    expect(extractOgRouteTarget('/lich-dien')).toEqual({ kind: 'static', path: '/lich-dien' });
    expect(extractOgRouteTarget('/lich-dien/show-dac-biet')).toEqual({
      kind: 'static',
      path: '/lich-dien/show-dac-biet',
    });
    expect(extractOgRouteTarget('/lich-dien/show-thuong-ngay')).toEqual({
      kind: 'static',
      path: '/lich-dien/show-thuong-ngay',
    });
    expect(extractOgRouteTarget('/')).toEqual({ kind: 'static', path: '/' });
    expect(extractOgRouteTarget('/assets/index-abc123.js')).toEqual({ kind: 'skip' });
    expect(extractOgRouteTarget('/api/v1/shows')).toEqual({ kind: 'skip' });
    expect(extractOgRouteTarget('/og/show/abc.jpg')).toEqual({ kind: 'skip' });
    expect(extractOgRouteTarget('/favicon.png')).toEqual({ kind: 'skip' });
  });

  it('maps storefront schedule category sub-routes cleanly without treating them as show slugs', () => {
    expect(isSchedulePreviewPath('/lich-dien')).toBe(true);
    expect(isSchedulePreviewPath('/lich-dien/show-dac-biet')).toBe(true);
    expect(isSchedulePreviewPath('/lich-dien/show-thuong-ngay/')).toBe(true);
    expect(extractScheduleCategoryFromLocation('/lich-dien')).toBe('all');
    expect(extractScheduleCategoryFromLocation('/lich-dien/show-dac-biet')).toBe('special');
    expect(extractScheduleCategoryFromLocation('/lich-dien/show-thuong-ngay')).toBe('regular');
    expect(extractScheduleCategoryFromLocation('/lich-dien', '?loai=dac-biet')).toBe('special');
    expect(extractScheduleCategoryFromLocation('/lich-dien', '?loai=thuong-ngay')).toBe('regular');
    expect(getSchedulePathForCategory('all')).toBe('/lich-dien');
    expect(getSchedulePathForCategory('special')).toBe('/lich-dien/show-dac-biet');
    expect(getSchedulePathForCategory('regular')).toBe('/lich-dien/show-thuong-ngay');
    expect(extractShowSlugFromLocation('/lich-dien/show-dac-biet')).toBeNull();
    expect(extractShowSlugFromLocation('/lich-dien/show-thuong-ngay')).toBeNull();
  });

  it('cleans special show titles cleanly even when backend artists[] is empty (Thanh Va case)', () => {
    const mockShow: ShowEvent = {
      id: 'thanh-va-id',
      slug: '09-02-2027-thanh-va-minishow-loving-you-b42m',
      title: '09.02.2027: THÀNH VÁ - MINISHOW "LOVING YOU"',
      artist: '09.02.2027: THÀNH VÁ - MINISHOW "LOVING YOU"',
      subtitle: '01.01.2027 • Đêm nhạc Chào Năm Mới 2027',
      dateLabel: '09/02/2027',
      showDate: '2027-02-09',
      timeLabel: '20:00 - 22:30',
      checkInLabel: '18:00',
      venue: 'Mơ Màng Coffee & Show',
      hotline: '0963 310 889',
      posterImage: 'https://momangshow.vn/api/v1/media/posters/01a2cb3f-84c4-7c79-b59e-5c7b1f06660f.jpg',
      tierPrices: { VVIP: 750000, VIP: 750000, Standard: 550000, Economy: 550000 },
      activeTiers: ['VIP', 'Standard'],
      showType: 'SPECIAL',
      status: 'open',
      isDemoData: false,
      genre: 'Acoustic / Pop',
      description: 'Đêm nhạc đặc biệt tại Tam Đảo.',
      soldSeedOffset: 0,
      accentColor: '#E8B951',
      artistInitials: 'TV',
    };
    const adapted = adaptLiveShowsForV30([mockShow]);
    expect(adapted.specialShows).toHaveLength(1);
    expect(adapted.specialShows[0].titleClean).toBe('Thành Vá');
    expect(adapted.specialShows[0].subtitleClean).toBe('Minishow “Loving You”');
  });

  it('recognizes major social and search crawler User-Agents', () => {
    expect(isSocialOrSearchBot('Zalo/2026')).toBe(true);
    expect(isSocialOrSearchBot('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)')).toBe(true);
    expect(isSocialOrSearchBot('TelegramBot (like TwitterBot)')).toBe(true);
    expect(isSocialOrSearchBot('WhatsApp/2.24')).toBe(true);
    expect(isSocialOrSearchBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe(false);
  });
});

describe('HTML OG Meta Tag Injector', () => {
  it('rewrites multiline tags in real index.html and safely escapes quotes & special replace tokens', () => {
    const showMeta = buildShowMeta(SAMPLE_THANH_VA_SHOW, { publicOrigin: 'https://momangshow.vn' });
    const injected = injectOgMetaIntoHtml(REAL_INDEX_HTML, showMeta);

    expect(injected).toContain(
      '<title>09.02.2027: THÀNH VÁ - MINISHOW "LOVING YOU" | Mơ Màng Show Tam Đảo</title>',
    );
    expect(injected).toContain(
      '<meta property="og:title" content="09.02.2027: THÀNH VÁ - MINISHOW &quot;LOVING YOU&quot; | Mơ Màng Show Tam Đảo" />',
    );
    expect(injected).toContain(
      `<meta property="og:image" content="https://momangshow.vn/og/show/09-02-2027-thanh-va-minishow-loving-you-b42m.jpg?v=${showMeta.posterVersion}" />`,
    );
    expect(injected).toContain(
      `<meta property="og:image:secure_url" content="https://momangshow.vn/og/show/09-02-2027-thanh-va-minishow-loving-you-b42m.jpg?v=${showMeta.posterVersion}" />`,
    );
    expect(injected).toContain('<meta property="og:image:width" content="1200" />');
    expect(injected).toContain('<meta property="og:image:height" content="630" />');
    expect(injected).toContain('<meta name="twitter:image" content="https://momangshow.vn/og/show/09-02-2027-thanh-va-minishow-loving-you-b42m.jpg?v=');
    expect(injected).toContain('<link rel="canonical" href="https://momangshow.vn/09-02-2027-thanh-va-minishow-loving-you-b42m" />');
    expect(injected).not.toContain('og-cover.jpg?v=1');

    // Verify XSS & JS String.replace($&) safety
    const hostile = injectOgMetaIntoHtml(REAL_INDEX_HTML, {
      ...showMeta,
      title: 'Show $& <script>alert("xss")</script>',
      ogTitle: 'Show $& <script>alert("xss")</script>',
      description: 'Giá $1 "hot" <img onerror=1>',
      ogDescription: 'Giá $1 "hot" <img onerror=1>',
    });
    expect(hostile).not.toContain('<script>alert');
    expect(hostile).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(hostile).toContain('Show $&amp;');
    expect(hostile).toContain('Giá $1 &quot;hot&quot;');
  });

  it('formats Vietnam UTC+7 datetime cleanly and updates poster version hash on poster change', () => {
    expect(formatShowDateTimeVn('2027-02-09T13:00:00.000Z')).toBe('20:00 · 09/02/2027');
    const v1 = computePosterVersionHash('https://momangshow.vn/api/v1/media/posters/aaa.jpg');
    const v2 = computePosterVersionHash('https://momangshow.vn/api/v1/media/posters/bbb.jpg');
    expect(v1).not.toBe(v2);
    expect(v1).toMatch(/^[a-f0-9]{10}$/);
  });
});

describe('Meta Resolver (Caching, Coalescing, Blog & Fallback)', () => {
  it('fetches show once for concurrent requests, resolves blog posts, and falls back safely on error', async () => {
    let showCalls = 0;
    const mockFetch = async (url: string) => {
      if (url.includes('/shows/09-02-2027-thanh-va-minishow-loving-you-b42m')) {
        showCalls += 1;
        return new Response(JSON.stringify({ success: true, data: SAMPLE_THANH_VA_SHOW }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/cms/pages/blog-posts-v1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              contentJson: {
                posts: [
                  {
                    slug: 'san-may-tam-dao',
                    title: 'Kinh nghiệm săn mây Mơ Màng Show',
                    excerpt: 'Đi Tam Đảo nghe nhạc giữa rừng thông.',
                    coverImage: '/images/official/gallery-08-glass-canopy.webp',
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    };

    const resolver = createMetaResolver({
      publicOrigin: 'https://momangshow.vn',
      apiBaseUrl: 'https://momangshow.vn/api/v1',
      fetchImpl: mockFetch,
    });

    // Stampede protection: 5 parallel lookups trigger only 1 fetch
    const results = await Promise.all(
      Array.from({ length: 5 }, () => resolver.resolvePageMeta('/09-02-2027-thanh-va-minishow-loving-you-b42m')),
    );
    expect(showCalls).toBe(1);
    expect(results[0].kind).toBe('show');
    expect(results[0].description).toContain('20:00 · 09/02/2027');
    expect(results[0].description).toContain('550.000đ');

    // Blog post resolution
    const blogMeta = await resolver.resolvePageMeta('/blog/san-may-tam-dao');
    expect(blogMeta.kind).toBe('blog');
    expect(blogMeta.ogType).toBe('article');
    expect(blogMeta.ogImage).toMatch(/^https:\/\/momangshow\.vn\/og\/blog\/san-may-tam-dao\.jpg\?v=[a-f0-9]{10}$/);

    // Unknown slug falls back cleanly to default homepage OG
    const missingMeta = await resolver.resolvePageMeta('/khong-ton-tai-12345');
    expect(missingMeta.kind).toBe('static');
    expect(missingMeta.ogImage).toBe('https://momangshow.vn/landing-v30/og-cover.jpg?v=1');

    // Dedicated schedule category sub-pages receive specific Vietnamese titles & URLs
    const specialSchedMeta = await resolver.resolvePageMeta('/lich-dien/show-dac-biet');
    expect(specialSchedMeta.title).toContain('Show Đặc Biệt');
    expect(specialSchedMeta.ogUrl).toBe('https://momangshow.vn/lich-dien/show-dac-biet');

    const regularSchedMeta = await resolver.resolvePageMeta('/lich-dien/show-thuong-ngay');
    expect(regularSchedMeta.title).toContain('Show Thường Ngày');
    expect(regularSchedMeta.ogUrl).toBe('https://momangshow.vn/lich-dien/show-thuong-ngay');
  });
});

describe('1200x630 OG Image Composer & SSRF Guard', () => {
  let tmpCacheDir: string;

  beforeAll(() => {
    tmpCacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momang-og-test-'));
  });

  afterAll(() => {
    fs.rmSync(tmpCacheDir, { recursive: true, force: true });
  });

  it('composes portrait 3:4 posters into uncropped framed 1200x630 JPEGs and landscape images into full-bleed cover', async () => {
    const portraitBuf = await sharp({
      create: { width: 900, height: 1200, channels: 3, background: { r: 160, g: 24, b: 36 } },
    })
      .jpeg()
      .toBuffer();

    const portraitResult = await composeOgCardBuffer(portraitBuf);
    expect(portraitResult.mode).toBe('portrait-framed');
    expect(portraitResult.width).toBe(OG_WIDTH);
    expect(portraitResult.height).toBe(OG_HEIGHT);
    const pMeta = await sharp(portraitResult.buffer).metadata();
    expect(pMeta.format).toBe('jpeg');
    expect(pMeta.width).toBe(1200);
    expect(pMeta.height).toBe(630);

    const landscapeBuf = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: { r: 22, g: 48, b: 96 } },
    })
      .png()
      .toBuffer();

    const landscapeResult = await composeOgCardBuffer(landscapeBuf);
    expect(landscapeResult.mode).toBe('landscape-cover');
    const lMeta = await sharp(landscapeResult.buffer).metadata();
    expect(lMeta.format).toBe('jpeg');
    expect(lMeta.width).toBe(1200);
    expect(lMeta.height).toBe(630);
  });

  it('blocks disallowed external hosts (SSRF protection) and caches valid renders in RAM & disk', async () => {
    const sampleJpeg = await sharp({
      create: { width: 600, height: 800, channels: 3, background: { r: 120, g: 30, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    let downloads = 0;
    const service = createOgImageService({
      rootDir: ROOT_DIR,
      cacheDir: tmpCacheDir,
      publicOrigin: 'https://momangshow.vn',
      fetchImpl: async () => {
        downloads += 1;
        return new Response(new Uint8Array(sampleJpeg), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      },
    });

    // Disallowed metadata IP / random host -> never fetched, safely falls back to og-cover.jpg
    const ssrfAttempt = await service.getOrCreateOgCard({
      cacheId: 'ssrf-test',
      sourceUrl: 'http://169.254.169.254/latest/meta-data/',
    });
    expect(ssrfAttempt.isFallback).toBe(true);
    expect(downloads).toBe(0);

    // Allowed host -> miss -> RAM hit -> disk hit after clearing RAM
    const validUrl = 'https://momangshow.vn/api/v1/media/posters/test-poster.jpg';
    const first = await service.getOrCreateOgCard({ cacheId: 'show-test', sourceUrl: validUrl });
    expect(first.isFallback).toBe(false);
    expect(first.cacheHit).toBe('miss');
    expect(downloads).toBe(1);

    const second = await service.getOrCreateOgCard({ cacheId: 'show-test', sourceUrl: validUrl });
    expect(second.cacheHit).toBe('ram');
    expect(downloads).toBe(1);

    service.clearRamCache();
    const third = await service.getOrCreateOgCard({ cacheId: 'show-test', sourceUrl: validUrl });
    expect(third.cacheHit).toBe('disk');
    expect(downloads).toBe(1);
  });
});

describe('Standalone OG Server HTTP Integration', () => {
  let server: http.Server;
  let baseUrl: string;
  let tmpCacheDir: string;

  beforeAll(async () => {
    tmpCacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momang-og-http-'));
    const posterBytes = await sharp({
      create: { width: 900, height: 1200, channels: 3, background: { r: 145, g: 18, b: 32 } },
    })
      .jpeg()
      .toBuffer();

    const mockFetch = async (url: string) => {
      if (url.includes('/shows/09-02-2027-thanh-va-minishow-loving-you-b42m')) {
        return new Response(JSON.stringify({ success: true, data: SAMPLE_THANH_VA_SHOW }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/media/posters/')) {
        return new Response(new Uint8Array(posterBytes), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    const { app } = createStandaloneOgApp({
      publicOrigin: 'https://momangshow.vn',
      apiBaseUrl: 'https://momangshow.vn/api/v1',
      htmlPaths: [path.join(ROOT_DIR, 'index.html')],
      cacheDir: tmpCacheDir,
      fetchImpl: mockFetch,
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpCacheDir, { recursive: true, force: true });
  });

  it('serves dynamic OG HTML to Zalo crawler and 1200x630 immutable JPEG at /og/show/:slug.jpg', async () => {
    const htmlRes = await fetch(`${baseUrl}/09-02-2027-thanh-va-minishow-loving-you-b42m`, {
      headers: { 'User-Agent': 'Zalo/2026' },
    });
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('x-og-resolved')).toBe('show');
    expect(htmlRes.headers.get('x-og-bot')).toBe('1');
    const html = await htmlRes.text();
    expect(html).toContain('THÀNH VÁ - MINISHOW');

    const imgMatch = /property="og:image"\s+content="https:\/\/momangshow\.vn(\/og\/show\/[^"]+)"/.exec(html);
    expect(imgMatch).not.toBeNull();

    const imgRes = await fetch(`${baseUrl}${imgMatch![1]}`);
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get('content-type')).toBe('image/jpeg');
    expect(imgRes.headers.get('cache-control')).toContain('immutable');
    const imgBuf = Buffer.from(await imgRes.arrayBuffer());
    const meta = await sharp(imgBuf).metadata();
    expect(meta.width).toBe(1200);
    expect(meta.height).toBe(630);

    const healthRes = await fetch(`${baseUrl}/og/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; service: string };
    expect(health.ok).toBe(true);
    expect(health.service).toBe('momang-og-preview');
  });
});
