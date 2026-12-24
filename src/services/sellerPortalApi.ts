import { getHuyApiBaseUrl, isHuyBackendActive } from '@/services/huyApiClient';

export type SellerPartnerType = 'AGENCY' | 'SALES' | 'CTV';

export interface SellerKpiShowRow {
  showId: string;
  showTitle: string;
  showStartsAt: string;
  showEndsAt: string;
  effectiveRateBps: number;
  customRuleRateBps: number | null;
  ruleId: string | null;
  ordersCount: number;
  ticketsSoldCount: number;
  revenueVnd: number;
  commissionVnd: number;
}

export interface SellerOrderRow {
  id: string;
  orderNumber: string;
  showId: string;
  showTitle: string;
  showStartsAt: string;
  guestName: string;
  seatsCount: number;
  seatCodes: string[];
  totalVnd: number;
  appliedRateBps: number;
  commissionVnd: number;
  commissionStatus: string;
  isUpfrontDeducted?: boolean;
  settlementReference?: string | null;
  orderStatus: string;
  paidAt: string | null;
  createdAt: string;
}

export interface SellerMyKpiData {
  linked: boolean;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    roles: { code: string; name: string }[];
  };
  seller: {
    agencyId: string;
    code: string;
    name: string;
    agencyType: SellerPartnerType;
    isActive: boolean;
    defaultCommissionRateBps: number;
    referralUrl: string;
  } | null;
  summary: {
    paidOrdersCount: number;
    pendingOrdersCount: number;
    ticketsSoldCount: number;
    grossRevenueVnd: number;
    accruedCommissionVnd: number;
    settledCommissionVnd: number;
    bankSettledCommissionVnd?: number;
    upfrontDeductedCommissionVnd?: number;
    totalCommissionVnd: number;
  };
  byShow: SellerKpiShowRow[];
  recentOrders: SellerOrderRow[];
}

export interface SavedSellerSession {
  accessToken: string;
  fullName: string;
  email: string;
  sellerCode: string | null;
  agencyType: SellerPartnerType | null;
}

const SELLER_SESSION_STORAGE_KEY = 'momang_seller_session_v1';

export function getSavedSellerSession(): SavedSellerSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SELLER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSellerSession;
    if (parsed && typeof parsed.accessToken === 'string' && parsed.accessToken.length > 10) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function saveSellerSession(session: SavedSellerSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      localStorage.setItem(SELLER_SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SELLER_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiJson<T>(
  path: string,
  init: RequestInit = {},
  accessToken?: string,
): Promise<{ ok: boolean; status: number; data?: T; message?: string }> {
  const baseUrl = getHuyApiBaseUrl();
  if (!baseUrl) {
    return { ok: false, status: 0, message: 'Chưa kết nối tới máy chủ Mơ Màng Show.' };
  }
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  try {
    const res = await fetch(`${baseUrl}${path}`, {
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

async function tryRefreshSellerToken(): Promise<string | null> {
  const res = await apiJson<{ accessToken?: string }>('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  if (res.ok && res.data?.accessToken) {
    const prev = getSavedSellerSession();
    if (prev) {
      saveSellerSession({ ...prev, accessToken: res.data.accessToken });
    }
    return res.data.accessToken;
  }
  return null;
}

function getJwtExpiryMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Returns a fresh, non-expired JWT access token for the currently logged-in CTV / Đại Lý The Q / Sales nhà.
 * Automatically calls `/auth/refresh` when the cached JWT is expired or within 60 seconds of expiring,
 * ensuring optional-auth endpoints (`POST /promotions/auto-apply`, `POST /orders`) never silently lose
 * the partner's authenticated identity & auto-discount.
 */
export async function getFreshSellerAccessToken(): Promise<string | null> {
  const session = getSavedSellerSession();
  if (!session?.accessToken) return null;
  const expMs = getJwtExpiryMs(session.accessToken);
  if (expMs !== null && expMs - Date.now() < 60_000) {
    const refreshed = await tryRefreshSellerToken();
    if (refreshed) return refreshed;
    // If already strictly expired and refresh failed, avoid sending stale token
    if (expMs <= Date.now()) {
      return null;
    }
  }
  return session.accessToken;
}

export async function sellerLogin(
  emailOrUsername: string,
  password: string,
): Promise<{ ok: boolean; kpi?: SellerMyKpiData; error?: string }> {
  if (!isHuyBackendActive()) {
    return {
      ok: false,
      error: 'Cổng đăng nhập Sale / CTV chỉ hoạt động khi kết nối máy chủ chính thức.',
    };
  }
  const res = await apiJson<{
    accessToken?: string;
    mfaRequired?: boolean;
    user?: { fullName: string; email: string };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: emailOrUsername.trim(),
      password,
    }),
  });

  if (!res.ok || !res.data) {
    return { ok: false, error: res.message || 'Tài khoản hoặc mật khẩu không đúng.' };
  }
  if (res.data.mfaRequired || !res.data.accessToken) {
    return {
      ok: false,
      error:
        'Tài khoản này yêu cầu xác thực 2 bước (2FA). Vui lòng đăng nhập tại trang quản trị admin.momangshow.vn.',
    };
  }

  const token = res.data.accessToken;
  const kpiRes = await apiJson<SellerMyKpiData>('/agencies/me/kpi', { method: 'GET' }, token);
  if (!kpiRes.ok || !kpiRes.data) {
    return {
      ok: false,
      error: kpiRes.message || 'Không tải được dữ liệu KPI Sale / CTV.',
    };
  }

  saveSellerSession({
    accessToken: token,
    fullName: kpiRes.data.user.fullName,
    email: kpiRes.data.user.email,
    sellerCode: kpiRes.data.seller?.code ?? null,
    agencyType: kpiRes.data.seller?.agencyType ?? null,
  });

  return { ok: true, kpi: kpiRes.data };
}

export async function sellerFetchMyKpi(
  showId?: string,
): Promise<{ ok: boolean; unauthorized?: boolean; kpi?: SellerMyKpiData; error?: string }> {
  const session = getSavedSellerSession();
  if (!session) return { ok: false, unauthorized: true };

  const suffix = showId ? `?showId=${encodeURIComponent(showId)}` : '';
  let res = await apiJson<SellerMyKpiData>(
    `/agencies/me/kpi${suffix}`,
    { method: 'GET' },
    session.accessToken,
  );

  if (res.status === 401) {
    const freshToken = await tryRefreshSellerToken();
    if (!freshToken) {
      saveSellerSession(null);
      return { ok: false, unauthorized: true, error: 'Phiên đăng nhập đã hết hạn.' };
    }
    res = await apiJson<SellerMyKpiData>(
      `/agencies/me/kpi${suffix}`,
      { method: 'GET' },
      freshToken,
    );
  }

  if (!res.ok || !res.data) {
    if (res.status === 401) {
      saveSellerSession(null);
      return { ok: false, unauthorized: true };
    }
    return { ok: false, error: res.message || 'Không tải được thống kê KPI.' };
  }

  saveSellerSession({
    accessToken: getSavedSellerSession()?.accessToken ?? session.accessToken,
    fullName: res.data.user.fullName,
    email: res.data.user.email,
    sellerCode: res.data.seller?.code ?? null,
    agencyType: res.data.seller?.agencyType ?? null,
  });

  return { ok: true, kpi: res.data };
}

export async function sellerLogout(): Promise<void> {
  const session = getSavedSellerSession();
  if (session?.accessToken) {
    await apiJson('/auth/logout', { method: 'POST', body: JSON.stringify({}) }, session.accessToken);
  }
  saveSellerSession(null);
}

export async function sellerPublicLookup(
  code: string,
): Promise<{ valid: boolean; code: string; name: string; agencyType: SellerPartnerType } | null> {
  if (!isHuyBackendActive() || !code.trim()) return null;
  const res = await apiJson<{
    valid: boolean;
    code: string;
    name: string;
    agencyType: SellerPartnerType;
  } | null>(`/agencies/public-lookup/${encodeURIComponent(code.trim().toUpperCase())}`, {
    method: 'GET',
  });
  if (!res.ok || !res.data || !res.data.valid) return null;
  return res.data;
}
