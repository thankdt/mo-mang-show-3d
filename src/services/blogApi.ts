import { getHuyApiBaseUrl } from '@/services/huyApiClient';
import {
  BLOG_CATEGORIES,
  DEFAULT_BLOG_POSTS,
  estimateReadingMinutes,
  slugifyVietnamese,
  type BlogCategory,
  type BlogPost,
} from '@/features/momang-landing-v30/blogSeedData';

const BLOG_CMS_SLUG = 'blog-posts-v1';
const BLOG_STUDIO_SESSION_KEY = 'momang_blog_studio_session_v1';

export interface BlogStudioSession {
  accessToken: string;
  fullName: string;
  email: string;
}

interface BlogRegistryPayload {
  version: number;
  updatedAt: string;
  posts: BlogPost[];
}

let cachedPosts: BlogPost[] | null = null;
let cachedAtMs = 0;

function isValidCategory(val: unknown): val is BlogCategory {
  return typeof val === 'string' && (BLOG_CATEGORIES as readonly string[]).includes(val);
}

function normalizeBlogPost(raw: unknown): BlogPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  const content = typeof r.content === 'string' ? r.content : '';
  if (!title) return null;

  const slug =
    typeof r.slug === 'string' && r.slug.trim()
      ? slugifyVietnamese(r.slug)
      : slugifyVietnamese(title);
  if (!slug) return null;

  const tags = Array.isArray(r.tags)
    ? r.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
    : [];

  const seoKeywords = Array.isArray(r.seoKeywords)
    ? r.seoKeywords
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    : undefined;

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `post-${slug}`,
    slug,
    title,
    excerpt:
      typeof r.excerpt === 'string' && r.excerpt.trim()
        ? r.excerpt.trim()
        : content.replace(/[#>*_`[\]()!-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 210),
    category: isValidCategory(r.category) ? r.category : 'Giới thiệu Show',
    tags,
    coverImage:
      typeof r.coverImage === 'string' && r.coverImage.trim()
        ? r.coverImage.trim()
        : '/landing-v30/blog/cover-khac-viet-show.webp',
    coverCaption: typeof r.coverCaption === 'string' ? r.coverCaption.trim() : undefined,
    authorName:
      typeof r.authorName === 'string' && r.authorName.trim()
        ? r.authorName.trim()
        : 'Ban Biên Tập Mơ Màng',
    authorRole: typeof r.authorRole === 'string' ? r.authorRole.trim() : undefined,
    publishedAt:
      typeof r.publishedAt === 'string' && r.publishedAt.trim()
        ? r.publishedAt.trim()
        : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
    readingMinutes:
      typeof r.readingMinutes === 'number' && r.readingMinutes > 0
        ? Math.round(r.readingMinutes)
        : estimateReadingMinutes(content),
    featured: Boolean(r.featured),
    status: r.status === 'draft' ? 'draft' : 'published',
    linkedShowSlug:
      typeof r.linkedShowSlug === 'string' && r.linkedShowSlug.trim()
        ? r.linkedShowSlug.trim()
        : undefined,
    seoTitle: typeof r.seoTitle === 'string' && r.seoTitle.trim() ? r.seoTitle.trim() : undefined,
    seoDescription:
      typeof r.seoDescription === 'string' && r.seoDescription.trim()
        ? r.seoDescription.trim()
        : undefined,
    seoKeywords,
    content,
  };
}

function sortPostsNewestFirst(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((a, b) => {
    const ta = new Date(a.publishedAt).getTime() || 0;
    const tb = new Date(b.publishedAt).getTime() || 0;
    return tb - ta;
  });
}

function getApiBase(): string {
  const base = getHuyApiBaseUrl();
  if (base) return base;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/api/v1`;
  }
  return '/api/v1';
}

export function getSavedBlogStudioSession(): BlogStudioSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BLOG_STUDIO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BlogStudioSession;
    if (parsed && typeof parsed.accessToken === 'string' && parsed.accessToken.length > 10) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

export function saveBlogStudioSession(session: BlogStudioSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      localStorage.setItem(BLOG_STUDIO_SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(BLOG_STUDIO_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  accessToken?: string,
): Promise<{ ok: boolean; status: number; data?: T; message?: string }> {
  const base = getApiBase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const errObj = parsed?.error as { message?: string } | undefined;
      const msg =
        errObj?.message ||
        (typeof parsed?.message === 'string' ? parsed.message : undefined) ||
        `Lỗi máy chủ (${res.status})`;
      return { ok: false, status: res.status, message: msg };
    }
    const data = (parsed && 'data' in parsed ? parsed.data : parsed) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, message: 'Không kết nối được tới máy chủ. Vui lòng thử lại.' };
  }
}

/**
 * Fetches all blog posts from the production PostgreSQL CMS (`GET /api/v1/cms/pages/blog-posts-v1`).
 * Seamlessly falls back to the 4 curated flagship SEO articles if the CMS record hasn't been initialized yet.
 */
export async function fetchAllBlogPosts(options?: { force?: boolean }): Promise<{
  posts: BlogPost[];
  source: 'cms' | 'seed';
}> {
  if (!options?.force && cachedPosts && Date.now() - cachedAtMs < 60_000) {
    return { posts: cachedPosts, source: 'cms' };
  }

  const res = await apiRequest<{ contentJson?: BlogRegistryPayload }>(`/cms/pages/${BLOG_CMS_SLUG}`);
  if (res.ok && res.data?.contentJson && Array.isArray(res.data.contentJson.posts)) {
    const normalized = res.data.contentJson.posts
      .map(normalizeBlogPost)
      .filter((p): p is BlogPost => Boolean(p));
    if (normalized.length > 0) {
      const sorted = sortPostsNewestFirst(normalized);
      cachedPosts = sorted;
      cachedAtMs = Date.now();
      return { posts: sorted, source: 'cms' };
    }
  }

  return { posts: sortPostsNewestFirst(DEFAULT_BLOG_POSTS), source: 'seed' };
}

export async function blogStudioLogin(
  email: string,
  password: string,
): Promise<{ ok: boolean; session?: BlogStudioSession; message?: string }> {
  const res = await apiRequest<{
    accessToken?: string;
    mfaRequired?: boolean;
    user?: { fullName?: string; email?: string };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim(),
      password,
      deviceLabel: 'Momang Blog Studio',
    }),
  });

  if (!res.ok) {
    return { ok: false, message: res.message || 'Đăng nhập thất bại. Vui lòng kiểm tra email và mật khẩu.' };
  }
  if (res.data?.mfaRequired) {
    return {
      ok: false,
      message: 'Tài khoản này đang bật xác thực 2 bước (MFA). Vui lòng dùng tài khoản Biên tập viên / Admin tiêu chuẩn.',
    };
  }
  if (!res.data?.accessToken) {
    return { ok: false, message: 'Không nhận được phiên đăng nhập hợp lệ từ hệ thống.' };
  }

  const session: BlogStudioSession = {
    accessToken: res.data.accessToken,
    fullName: res.data.user?.fullName || email.trim(),
    email: res.data.user?.email || email.trim(),
  };
  saveBlogStudioSession(session);
  return { ok: true, session };
}

async function refreshAccessTokenIfNeeded(currentToken: string): Promise<string> {
  try {
    const parts = currentToken.split('.');
    if (parts.length === 3 && parts[1]) {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded)) as { exp?: number };
      if (typeof payload.exp === 'number' && payload.exp * 1000 > Date.now() + 45_000) {
        return currentToken;
      }
    }
  } catch {
    // try refresh below
  }

  const ref = await apiRequest<{ accessToken?: string }>('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  if (ref.ok && ref.data?.accessToken) {
    const prev = getSavedBlogStudioSession();
    if (prev) {
      saveBlogStudioSession({ ...prev, accessToken: ref.data.accessToken });
    }
    return ref.data.accessToken;
  }
  return currentToken;
}

/**
 * Persists the complete blog registry permanently into PostgreSQL via `PUT /api/v1/admin/cms/pages`.
 */
export async function saveBlogPostsToCms(
  accessToken: string,
  posts: BlogPost[],
): Promise<{ ok: boolean; posts?: BlogPost[]; message?: string }> {
  const token = await refreshAccessTokenIfNeeded(accessToken);
  const sorted = sortPostsNewestFirst(posts);
  const payload: BlogRegistryPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    posts: sorted,
  };

  const res = await apiRequest(
    '/admin/cms/pages',
    {
      method: 'PUT',
      body: JSON.stringify({
        slug: BLOG_CMS_SLUG,
        title: 'Tạp chí & Blog Mơ Màng Show Tam Đảo',
        isPublished: true,
        contentJson: payload,
      }),
    },
    token,
  );

  if (!res.ok) {
    if (res.status === 401) {
      saveBlogStudioSession(null);
      return { ok: false, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    }
    if (res.status === 403) {
      return {
        ok: false,
        message: 'Tài khoản của bạn chưa được cấp quyền quản lý nội dung (cms.manage).',
      };
    }
    return { ok: false, message: res.message || 'Lưu bài viết thất bại.' };
  }

  cachedPosts = sorted;
  cachedAtMs = Date.now();
  return { ok: true, posts: sorted };
}

/**
 * Client-side resizes large photos smoothly (< 1600px, quality 0.86) and uploads directly
 * to Mơ Màng Show's MinIO media bucket (`POST /api/v1/admin/uploads/poster`).
 */
function compressImageFileToDataUrl(file: File): Promise<{ dataUrl: string; filename: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh đã chọn.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: rawDataUrl, filename: file.name });
      img.onload = () => {
        const maxW = 1600;
        const maxH = 1200;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w <= maxW && h <= maxH && file.size <= 1_800_000) {
          resolve({ dataUrl: rawDataUrl, filename: file.name });
          return;
        }
        const scale = Math.min(maxW / w, maxH / h, 1);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, filename: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const outUrl = canvas.toDataURL('image/jpeg', 0.86);
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'blog-photo';
        resolve({ dataUrl: outUrl, filename: `${baseName}.jpg` });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadBlogImageToCms(
  accessToken: string,
  file: File,
): Promise<{ ok: boolean; url?: string; message?: string }> {
  try {
    const token = await refreshAccessTokenIfNeeded(accessToken);
    const { dataUrl, filename } = await compressImageFileToDataUrl(file);
    const res = await apiRequest<{ posterUrl?: string }>(
      '/admin/uploads/poster',
      {
        method: 'POST',
        body: JSON.stringify({
          filename,
          dataBase64: dataUrl,
        }),
      },
      token,
    );
    if (!res.ok || !res.data?.posterUrl) {
      if (res.status === 403) {
        return {
          ok: false,
          message:
            'Tài khoản chưa có quyền tải ảnh lên máy chủ (events.create). Bạn vẫn có thể dán link ảnh trực tiếp.',
        };
      }
      return { ok: false, message: res.message || 'Tải ảnh lên thất bại.' };
    }
    return { ok: true, url: res.data.posterUrl };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không xử lý được tệp ảnh.',
    };
  }
}
