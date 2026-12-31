/**
 * Safe HTML Meta-Tag Injector for Server-Side Dynamic Open Graph / Twitter Cards
 * - Rewrites <title>, <meta name="description">, og:*, twitter:*, link[rel="image_src"], and canonical
 * - Strictly escapes HTML attributes (prevents XSS even with quotes/special chars in show titles)
 * - Auto-reloads dist/index.html when mtime changes after `npm run build` (zero-downtime builds)
 */
import fs from 'node:fs';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '"': '&quot;',
  "'": '&#39;',
  '<': '&lt;',
  '>': '&gt;',
};

export function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/[&"'<>]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/[&<>]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function replaceOrInsertMeta(html, attrName, attrValue, content) {
  const escapedContent = escapeHtmlAttr(content);
  const tag = `<meta ${attrName}="${attrValue}" content="${escapedContent}" />`;
  const escapedAttrValue = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match single-line or multi-line <meta ... attrName="attrValue" ... />
  const re = new RegExp(
    `<meta\\b(?=[^>]*\\b${attrName}\\s*=\\s*["']${escapedAttrValue}["'])[^>]*>`,
    'i',
  );
  if (re.test(html)) {
    return html.replace(re, () => tag);
  }
  return html.replace(/<\/head>/i, () => `    ${tag}\n  </head>`);
}

function replaceOrInsertLink(html, relValue, href) {
  const escapedHref = escapeHtmlAttr(href);
  const tag = `<link rel="${relValue}" href="${escapedHref}" />`;
  const escapedRel = relValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `<link\\b(?=[^>]*\\brel\\s*=\\s*["']${escapedRel}["'])[^>]*>`,
    'i',
  );
  if (re.test(html)) {
    return html.replace(re, () => tag);
  }
  return html.replace(/<\/head>/i, () => `    ${tag}\n  </head>`);
}

/**
 * Injects dynamic SEO / Open Graph / Twitter Card metadata into an HTML shell.
 * @param {string} html
 * @param {{
 *   title: string;
 *   description: string;
 *   ogType?: string;
 *   ogSiteName?: string;
 *   ogTitle?: string;
 *   ogDescription?: string;
 *   ogUrl: string;
 *   ogImage: string;
 *   ogImageType?: string;
 *   ogImageWidth?: number;
 *   ogImageHeight?: number;
 *   ogImageAlt?: string;
 *   twitterTitle?: string;
 *   twitterDescription?: string;
 *   twitterImage?: string;
 *   canonicalUrl?: string;
 * }} meta
 */
export function injectOgMetaIntoHtml(html, meta) {
  if (!html || typeof html !== 'string' || !meta) return html;

  const title = meta.title || 'Mơ Màng Show · Tam Đảo — Đêm nhạc trên mây';
  const description = meta.description || '';
  const ogType = meta.ogType || 'website';
  const ogTitle = meta.ogTitle || title;
  const ogDescription = meta.ogDescription || description;
  const ogUrl = meta.ogUrl || 'https://momangshow.vn/';
  const ogImage = meta.ogImage || 'https://momangshow.vn/landing-v30/og-cover.jpg?v=1';
  const ogImageType = meta.ogImageType || 'image/jpeg';
  const ogImageWidth = String(meta.ogImageWidth || 1200);
  const ogImageHeight = String(meta.ogImageHeight || 630);
  const ogImageAlt = meta.ogImageAlt || ogTitle;
  const twitterTitle = meta.twitterTitle || ogTitle;
  const twitterDescription = meta.twitterDescription || ogDescription;
  const twitterImage = meta.twitterImage || ogImage;
  const canonicalUrl = meta.canonicalUrl || ogUrl;

  let out = html;

  // Replace <title>...</title>
  const safeTitleTag = `<title>${escapeHtmlText(title)}</title>`;
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => safeTitleTag);
  } else {
    out = out.replace(/<\/head>/i, () => `    ${safeTitleTag}\n  </head>`);
  }

  out = replaceOrInsertMeta(out, 'name', 'description', description);
  out = replaceOrInsertMeta(out, 'property', 'og:type', ogType);
  if (meta.ogSiteName) {
    out = replaceOrInsertMeta(out, 'property', 'og:site_name', meta.ogSiteName);
  }
  out = replaceOrInsertMeta(out, 'property', 'og:title', ogTitle);
  out = replaceOrInsertMeta(out, 'property', 'og:description', ogDescription);
  out = replaceOrInsertMeta(out, 'property', 'og:url', ogUrl);
  out = replaceOrInsertMeta(out, 'property', 'og:image', ogImage);
  out = replaceOrInsertMeta(out, 'property', 'og:image:secure_url', ogImage);
  out = replaceOrInsertMeta(out, 'property', 'og:image:type', ogImageType);
  out = replaceOrInsertMeta(out, 'property', 'og:image:width', ogImageWidth);
  out = replaceOrInsertMeta(out, 'property', 'og:image:height', ogImageHeight);
  out = replaceOrInsertMeta(out, 'property', 'og:image:alt', ogImageAlt);

  out = replaceOrInsertMeta(out, 'name', 'twitter:card', 'summary_large_image');
  out = replaceOrInsertMeta(out, 'name', 'twitter:title', twitterTitle);
  out = replaceOrInsertMeta(out, 'name', 'twitter:description', twitterDescription);
  out = replaceOrInsertMeta(out, 'name', 'twitter:image', twitterImage);

  out = replaceOrInsertLink(out, 'image_src', ogImage);
  out = replaceOrInsertLink(out, 'canonical', canonicalUrl);

  return out;
}

/**
 * Loads index.html from disk with lightweight stat-based invalidation (picks up new Vite builds automatically).
 * @param {string[]} candidatePaths
 * @param {number} [statCheckIntervalMs=3000]
 */
export function createHtmlTemplateLoader(candidatePaths, statCheckIntervalMs = 3000) {
  let cachedPath = null;
  let cachedMtimeMs = 0;
  let cachedHtml = null;
  let lastCheckedAt = 0;

  return function loadHtmlTemplate() {
    const now = Date.now();
    if (cachedHtml && now - lastCheckedAt < statCheckIntervalMs) {
      return cachedHtml;
    }
    lastCheckedAt = now;

    for (const filePath of candidatePaths) {
      try {
        const stat = fs.statSync(filePath);
        if (!stat.isFile()) continue;
        if (cachedPath === filePath && cachedMtimeMs === stat.mtimeMs && cachedHtml) {
          return cachedHtml;
        }
        cachedHtml = fs.readFileSync(filePath, 'utf-8');
        cachedPath = filePath;
        cachedMtimeMs = stat.mtimeMs;
        return cachedHtml;
      } catch {
        // try next candidate path
      }
    }
    return cachedHtml;
  };
}
