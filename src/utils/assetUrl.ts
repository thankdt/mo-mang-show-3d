/**
 * Resolves static asset URLs cleanly across root domains (localhost, Vercel, Netlify)
 * AND subpath deployments (e.g. GitHub Pages /mo-mang-show-3d/).
 */
export function assetUrl(relativePath: string): string {
  const trimmed = relativePath.trim();
  if (
    /^(https?:|data:|blob:|\/\/)/i.test(trimmed) ||
    trimmed.startsWith('/api/')
  ) {
    return trimmed;
  }
  const base = import.meta.env.BASE_URL || './';
  const clean = trimmed.replace(/^\/+/, '');
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}
