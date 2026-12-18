/**
 * Authenticated API Client for Admin Portal (03, 04, 05, 08, 09) & Counter Check-in
 */
import type {
  AdminUser,
  BookingOrder,
  IssuedTicket,
  NotificationLogRecord,
  PayOSPaymentInfo,
  ShowEvent,
  UserRole,
} from '@/types/venue';

const TOKEN_KEY = 'momang_admin_jwt_v1';

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage failures
  }
}

async function apiFetch<T = Record<string, unknown>>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (res.status === 401) {
    setAdminToken(null);
  }
  return data as T;
}

export const adminApi = {
  getHealth: () =>
    apiFetch<{ ok: boolean; payosMode?: string; env?: string; timestamp?: number }>('/api/health'),

  login: (username: string, password: string) =>
    apiFetch<{ ok: boolean; token?: string; user?: AdminUser; error?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => apiFetch<{ ok: boolean; user?: AdminUser; error?: string }>('/api/auth/me'),

  // 05. Real-Time Analytics
  getAnalytics: (showId = 'ALL') =>
    apiFetch<{
      ok: boolean;
      kpi: {
        paidRevenue: number;
        pendingRevenue: number;
        paidOrders: number;
        pendingOrders: number;
        cancelledOrders: number;
        totalCommission: number;
        soldTickets: number;
        checkedInTickets: number;
        checkinRatePct: number;
        lockedSeats: number;
        availableSeats: number;
        capacity: number;
      };
      showBreakdown: Array<{
        showId: string;
        title: string;
        artist: string;
        dateLabel: string;
        status: string;
        revenue: number;
        paidOrders: number;
        soldTickets: number;
        checkedInTickets: number;
        lockedSeats: number;
        unavailableSeats: number;
        availableSeats: number;
        capacity: number;
      }>;
      tierBreakdown: Array<{ tier: string; soldTickets: number; revenue: number; checkedInTickets: number }>;
      agentPerformance: AdminUser[];
      recentCheckins: Array<{
        id: number;
        ticket_code: string;
        order_code: string;
        show_id: string;
        seat_id: string;
        result: string;
        message: string;
        staff_name: string;
        device_id: string;
        gate_name: string;
        scanned_at: string;
      }>;
      error?: string;
    }>(`/api/admin/analytics?showId=${encodeURIComponent(showId)}`),

  // 03. Shows & Prices & Seat Overrides
  getShows: () => apiFetch<{ ok: boolean; shows: Array<ShowEvent & { status?: string }> }>('/api/admin/shows'),

  createShow: (payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; show?: ShowEvent; error?: string }>('/api/admin/shows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateShow: (showId: string, payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; show?: ShowEvent; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  updateSeatOverrides: (
    showId: string,
    payload: { seatIds: string[]; status: 'unavailable' | 'available'; tierOverride?: string | null; note?: string }
  ) =>
    apiFetch<{ ok: boolean; count?: number; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/seat-overrides`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  // 03. Orders & Customers & Manual/Agent Booking
  getOrders: (params: { showId?: string; status?: string; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.showId) qs.set('showId', params.showId);
    if (params.status) qs.set('status', params.status);
    if (params.q) qs.set('q', params.q);
    return apiFetch<{ ok: boolean; orders: BookingOrder[] }>(`/api/admin/orders?${qs.toString()}`);
  },

  createManualOrder: (payload: {
    showId: string;
    seatIds: string[];
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    voucherCode?: string | null;
    markAsPaid?: boolean;
    notes?: string;
  }) =>
    apiFetch<{
      ok: boolean;
      order?: BookingOrder;
      pendingPaymentRequired?: boolean;
      payment?: PayOSPaymentInfo | null;
      error?: string;
    }>('/api/admin/orders/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markOrderPaid: (orderCode: string) =>
    apiFetch<{ ok: boolean; order?: BookingOrder; error?: string }>(
      `/api/admin/orders/${encodeURIComponent(orderCode)}/mark-paid`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  cancelOrder: (orderCode: string, reason = 'Admin hủy đơn') =>
    apiFetch<{ ok: boolean; order?: BookingOrder; error?: string }>(
      `/api/admin/orders/${encodeURIComponent(orderCode)}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),

  resendTickets: (orderCode: string, channel: 'gmail' | 'zalo_oa' | null = null) =>
    apiFetch<{ ok: boolean; results?: NotificationLogRecord[]; error?: string }>(
      `/api/admin/orders/${encodeURIComponent(orderCode)}/resend-tickets`,
      { method: 'POST', body: JSON.stringify({ channel }) }
    ),

  getCustomers: (q = '') =>
    apiFetch<{
      ok: boolean;
      customers: Array<{
        id: number;
        full_name: string;
        phone: string;
        email: string;
        total_orders: number;
        total_spent: number;
        last_order_at: string;
      }>;
    }>(`/api/admin/customers?q=${encodeURIComponent(q)}`),

  // 04. Agency / Sales / CTV Hierarchy
  getAgents: () => apiFetch<{ ok: boolean; agents: AdminUser[] }>('/api/admin/agents'),

  createAgent: (payload: {
    username: string;
    password: string;
    fullName: string;
    phone?: string;
    email?: string;
    role: UserRole;
    parentId?: number | null;
    refCode?: string;
    commissionRate?: number;
  }) =>
    apiFetch<{ ok: boolean; agent?: AdminUser; error?: string }>('/api/admin/agents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAgent: (
    id: number,
    payload: {
      fullName?: string;
      phone?: string;
      email?: string;
      commissionRate?: number;
      active?: boolean;
      password?: string;
    }
  ) =>
    apiFetch<{ ok: boolean; agent?: AdminUser; error?: string }>(`/api/admin/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // 08. Notifications & PayOS / Gmail / Zalo OA Settings
  getNotifications: () =>
    apiFetch<{ ok: boolean; logs: NotificationLogRecord[] }>('/api/admin/notifications'),

  getSettings: () =>
    apiFetch<{
      ok: boolean;
      settings: {
        payos: {
          isLive: boolean;
          clientId: string;
          hasApiKey: boolean;
          hasChecksumKey: boolean;
          bankBin: string;
          bankName: string;
          bankAccount: string;
          bankOwner: string;
          allowSimulation: boolean;
        };
        gmail: { configured: boolean; gmailUser: string; hasAppPassword: boolean; fromName: string };
        zaloOA: {
          configured: boolean;
          hasAccessToken: boolean;
          hasRefreshToken?: boolean;
          appId?: string;
          hasAppSecret?: boolean;
          templateId: string;
          mode: string;
        };
        publicBaseUrl: string;
      };
    }>('/api/admin/settings'),

  saveSettings: (payload: Record<string, string>) =>
    apiFetch<{ ok: boolean; message?: string; error?: string }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // 09. Counter Check-in + Shared with Huy's Mobile App
  searchTickets: (q = '', showId = 'ALL') =>
    apiFetch<{
      ok: boolean;
      tickets: Array<
        IssuedTicket & { paymentStatus?: string; showTitle?: string; showDateLabel?: string }
      >;
    }>(`/api/checkin/search?q=${encodeURIComponent(q)}&showId=${encodeURIComponent(showId)}`),

  scanTicket: (payload: {
    qrRaw?: string;
    ticketCode?: string;
    showId?: string;
    gateName?: string;
    commit?: boolean;
  }) =>
    apiFetch<{
      ok: boolean;
      code: string;
      message: string;
      ticket?: IssuedTicket;
      show?: ShowEvent;
      stats?: { soldTickets: number; checkedInTickets: number; pendingCheckin: number; checkinRatePct: number };
    }>('/api/checkin/scan', { method: 'POST', body: JSON.stringify(payload) }),

  undoCheckin: (ticketCode: string) =>
    apiFetch<{ ok: boolean; error?: string }>(
      `/api/checkin/undo/${encodeURIComponent(ticketCode)}`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  getCheckinLogs: (showId = 'ALL') =>
    apiFetch<{
      ok: boolean;
      logs: Array<{
        id: number;
        ticket_code: string;
        order_code: string;
        show_id: string;
        seat_id: string;
        result: string;
        message: string;
        staff_name: string;
        device_id: string;
        gate_name: string;
        scanned_at: string;
      }>;
    }>(`/api/checkin/logs?showId=${encodeURIComponent(showId)}`),
};
