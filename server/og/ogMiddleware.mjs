/**
 * Express Router & SPA HTML Middleware for Dynamic Open Graph Previews
 * - Mounts `/og/show/:slug.jpg`, `/og/blog/:slug.jpg`, `/og/health`, and `/og/inspect`
 * - Wraps SPA HTML fallback so any Show, Blog, or Editorial URL receives exact dynamic OG/Twitter meta tags
 *   in the initial HTML response (works 100% for Zalo, Messenger, Facebook, Telegram, iMessage, Googlebot!)
 */
import express from 'express';
import path from 'node:path';
import { createHtmlTemplateLoader, injectOgMetaIntoHtml } from './htmlInjector.mjs';
import { createMetaResolver, isSocialOrSearchBot } from './metaResolver.mjs';
import { createOgImageService } from './ogImageGenerator.mjs';

function stripImageExtension(slugParam) {
  return String(slugParam || '')
    .trim()
    .replace(/\.(jpe?g|png|webp)$/i, '');
}

function sendOgImageResponse(res, result, hasVersionQuery) {
  if (!result?.buffer) {
    return res.status(404).type('text/plain').send('OG image unavailable');
  }
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-OG-Cache', result.cacheHit || 'miss');
  if (result.isFallback) {
    res.setHeader('Cache-Control', 'public, max-age=60');
  } else if (hasVersionQuery) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
  }
  res.setHeader('Content-Length', String(result.buffer.length));
  return res.status(200).send(result.buffer);
}

/**
 * Creates the full OG preview subsystem (router + SPA HTML handler).
 */
export function createOgPreviewSystem(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const resolver = options.resolver || createMetaResolver(options);
  const imageService =
    options.imageService ||
    createOgImageService({
      rootDir,
      cacheDir: options.cacheDir,
      publicOrigin: resolver.publicOrigin,
      apiBaseUrl: resolver.apiBaseUrl,
      internalMediaOrigin: options.internalMediaOrigin,
      fetchImpl: options.fetchImpl,
      allowedHosts: options.allowedHosts,
    });

  const htmlCandidatePaths = options.htmlPaths || [
    path.join(rootDir, 'dist', 'index.html'),
    path.join(rootDir, 'index.html'),
  ];
  const loadHtmlTemplate = createHtmlTemplateLoader(htmlCandidatePaths);

  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'momang-og-preview',
      publicOrigin: resolver.publicOrigin,
      apiBaseUrl: resolver.apiBaseUrl,
      resolver: resolver.getStats(),
      images: imageService.getStats(),
      timestamp: Date.now(),
    });
  });

  // Auto-composed 1200x630 JPEG card for Show links
  router.get('/show/:slugParam', async (req, res) => {
    try {
      const slug = stripImageExtension(req.params.slugParam);
      if (!slug) {
        return sendOgImageResponse(
          res,
          { buffer: imageService.loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' },
          false,
        );
      }
      const meta = await resolver.resolveShowMetaBySlug(slug);
      const result = await imageService.getOrCreateOgCard({
        cacheId: `show-${meta?.slug || slug}`,
        sourceUrl: meta?.rawPosterUrl || null,
      });
      return sendOgImageResponse(res, result, Boolean(req.query.v));
    } catch (err) {
      console.error('[OG /og/show] Unexpected error:', err?.message || err);
      return sendOgImageResponse(
        res,
        { buffer: imageService.loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' },
        false,
      );
    }
  });

  // Auto-composed 1200x630 JPEG card for Blog article links
  router.get('/blog/:slugParam', async (req, res) => {
    try {
      const slug = stripImageExtension(req.params.slugParam);
      if (!slug) {
        return sendOgImageResponse(
          res,
          { buffer: imageService.loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' },
          false,
        );
      }
      const meta = await resolver.resolveBlogMetaBySlug(slug);
      const result = await imageService.getOrCreateOgCard({
        cacheId: `blog-${meta?.slug || slug}`,
        sourceUrl: meta?.rawPosterUrl || null,
      });
      return sendOgImageResponse(res, result, Boolean(req.query.v));
    } catch (err) {
      console.error('[OG /og/blog] Unexpected error:', err?.message || err);
      return sendOgImageResponse(
        res,
        { buffer: imageService.loadFallbackCoverBuffer(), isFallback: true, cacheHit: 'fallback' },
        false,
      );
    }
  });

  // Lightweight inspection endpoint for QA verification (returns public OG fields only)
  router.get('/inspect', async (req, res) => {
    const rawPath = String(req.query.path || '/');
    const urlObj = new URL(rawPath.startsWith('/') ? rawPath : `/${rawPath}`, resolver.publicOrigin);
    const meta = await resolver.resolvePageMeta(urlObj.pathname, urlObj.search);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      path: urlObj.pathname + urlObj.search,
      meta,
    });
  });

  /**
   * Express catch-all handler for SPA HTML routes with dynamic OG injection.
   * Fail-safe: if anything fails, still serves the raw index.html so the storefront never breaks.
   */
  async function handleSpaHtmlRequest(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/ws') || req.path.startsWith('/og')) {
      return next();
    }

    const template = loadHtmlTemplate();
    if (!template) {
      return next();
    }

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Vary', 'Accept-Encoding, User-Agent');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    try {
      const parsed = new URL(req.originalUrl || req.url || '/', resolver.publicOrigin);
      const meta = await resolver.resolvePageMeta(parsed.pathname, parsed.search);
      if (!meta) {
        return res.status(200).send(template);
      }
      const html = injectOgMetaIntoHtml(template, meta);
      res.setHeader('X-OG-Resolved', meta.kind || 'static');
      res.setHeader('X-OG-Bot', isSocialOrSearchBot(req.headers['user-agent']) ? '1' : '0');
      return res.status(200).send(html);
    } catch (err) {
      console.warn('[OG HTML] Falling back to static index.html:', err?.message || err);
      return res.status(200).send(template);
    }
  }

  return {
    router,
    handleSpaHtmlRequest,
    resolver,
    imageService,
  };
}
