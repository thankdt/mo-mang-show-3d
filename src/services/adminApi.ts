/**
 * Authenticated API Client for Admin Portal V2 (Analytics, Shows/Pricing Phases, Seat Overrides,
 * Live Vouchers, Dynamic Commission Rules & Payouts, Paginated Orders & Post-Sale Ops, CRM, Check-in & Audit Logs)
 */
import type {
  AdminAuditLog,
  AdminUser,
  BeverageScanLogRecord,
  BookingOrder,
  CommissionPayoutRecord,
  CommissionRuleRecord,
  CustomerCareChannel,
  CustomerCareLog,
  CustomerCareStatus,
  CustomerCrmRecord,
  CustomerCrmSummary,
  IssuedTicket,
  NotificationLogRecord,
  PayOSPaymentInfo,
  ShowEvent,
  TicketTier,
  UserRole,
  VoucherRecord,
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

  // 05. Real-Time Analytics V2 (Show + Date Range + Daily Series + Net Revenue!)
  getAnalytics: (params: { showId?: string; fromDate?: string; toDate?: string } | string = 'ALL') => {
    const p = typeof params === 'string' ? { showId: params } : params;
    const qs = new URLSearchParams();
    qs.set('showId', p.showId || 'ALL');
    if (p.fromDate) qs.set('fromDate', p.fromDate);
    if (p.toDate) qs.set('toDate', p.toDate);
    return apiFetch<{
      ok: boolean;
      kpi: {
        grossSubtotal: number;
        totalVoucherDiscount: number;
        paidRevenue: number;
        pendingRevenue: number;
        paidOrders: number;
        pendingOrders: number;
        cancelledOrders: number;
        sellerCommission: number;
        agencyOverrideCommission: number;
        totalCommission: number;
        netRevenue: number;
        soldTickets: number;
        checkedInTickets: number;
        checkinRatePct: number;
        lockedSeats: number;
        availableSeats: number;
        capacity: number;
      };
      dailySeries: Array<{
        date: string;
        orders: number;
        tickets: number;
        revenue: number;
        discount: number;
        commission: number;
        netRevenue: number;
      }>;
      channelBreakdown: Array<{ channel: string; orders: number; tickets: number; revenue: number }>;
      showBreakdown: Array<{
        showId: string;
        title: string;
        artist: string;
        dateLabel: string;
        showDate?: string;
        status: string;
        revenue: number;
        discount: number;
        commission: number;
        netRevenue: number;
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
    }>(`/api/admin/analytics?${qs.toString()}`);
  },

  // Shows, Multi-Layer Pricing Phases, Poster Upload & Seat Overrides
  getShows: () => apiFetch<{ ok: boolean; shows: ShowEvent[] }>('/api/admin/shows'),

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

  duplicateShow: (showId: string) =>
    apiFetch<{ ok: boolean; show?: ShowEvent; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/duplicate`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  deleteShow: (showId: string) =>
    apiFetch<{ ok: boolean; error?: string }>(`/api/admin/shows/${encodeURIComponent(showId)}`, {
      method: 'DELETE',
    }),

  uploadShowPoster: (showId: string, dataUrl: string) =>
    apiFetch<{ ok: boolean; posterImage?: string; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/poster`,
      { method: 'POST', body: JSON.stringify({ dataUrl }) }
    ),

  createPricePhase: (
    showId: string,
    payload: {
      name: string;
      validFrom: string;
      validTo: string;
      tierPrices: Record<TicketTier, number>;
    }
  ) =>
    apiFetch<{ ok: boolean; id?: number; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/price-phases`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  deletePricePhase: (showId: string, phaseId: number) =>
    apiFetch<{ ok: boolean; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/price-phases/${phaseId}`,
      { method: 'DELETE' }
    ),

  updateSeatOverrides: (
    showId: string,
    payload: {
      seatIds: string[];
      status?: 'unavailable' | 'available';
      tierOverride?: TicketTier | null;
      priceOverride?: number | null;
      clearOverrides?: boolean;
      note?: string;
    }
  ) =>
    apiFetch<{ ok: boolean; count?: number; error?: string }>(
      `/api/admin/shows/${encodeURIComponent(showId)}/seat-overrides`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  // Vouchers CRUD (Per-Show / Per-Tier / Date Window / Affiliate!)
  getVouchers: () => apiFetch<{ ok: boolean; vouchers: VoucherRecord[]; error?: string }>('/api/admin/vouchers'),

  createVoucher: (payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; voucher?: VoucherRecord; error?: string }>('/api/admin/vouchers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVoucher: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; voucher?: VoucherRecord; error?: string }>(`/api/admin/vouchers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteVoucher: (id: number) =>
    apiFetch<{ ok: boolean; error?: string }>(`/api/admin/vouchers/${id}`, { method: 'DELETE' }),

  // Commission Rules & Simulator & Payouts Ledger
  getCommissionRules: () =>
    apiFetch<{ ok: boolean; rules: CommissionRuleRecord[]; error?: string }>('/api/admin/commission-rules'),

  createCommissionRule: (payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; id?: number; error?: string }>('/api/admin/commission-rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCommissionRule: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; error?: string }>(`/api/admin/commission-rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCommissionRule: (id: number) =>
    apiFetch<{ ok: boolean; error?: string }>(`/api/admin/commission-rules/${id}`, { method: 'DELETE' }),

  simulateCommission: (payload: {
    userId: number;
    showId: string;
    tier: TicketTier;
    date: string;
    ticketPrice: number;
  }) =>
    apiFetch<{
      ok: boolean;
      simulation?: {
        userName: string;
        userRole: UserRole;
        sellerRate: number;
        sellerRuleName: string;
        sellerAmount: number;
        agencyName: string | null;
        agencyTotalRate: number | null;
        agencyRuleName: string | null;
        agencyOverrideRate: number;
        agencyOverrideAmount: number;
        totalCommissionAmount: number;
      };
      error?: string;
    }>('/api/admin/commission-rules/simulate', { method: 'POST', body: JSON.stringify(payload) }),

  getPayouts: (params: { showId?: string; fromDate?: string; toDate?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.showId) qs.set('showId', params.showId);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    return apiFetch<{
      ok: boolean;
      ledger: AdminUser[];
      history: CommissionPayoutRecord[];
      error?: string;
    }>(`/api/admin/payouts?${qs.toString()}`);
  },

  createPayout: (payload: {
    userId: number;
    showId?: string;
    periodLabel?: string;
    amount: number;
    method?: string;
    referenceCode?: string;
    notes?: string;
  }) =>
    apiFetch<{ ok: boolean; id?: number; error?: string }>('/api/admin/payouts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Paginated Orders + Post-Sale Operations
  getOrders: (
    params: {
      showId?: string;
      status?: string;
      fromDate?: string;
      toDate?: string;
      sellerId?: string;
      q?: string;
      page?: number;
      pageSize?: number;
      exportAll?: boolean;
    } = {}
  ) => {
    const qs = new URLSearchParams();
    if (params.showId) qs.set('showId', params.showId);
    if (params.status) qs.set('status', params.status);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.sellerId) qs.set('sellerId', params.sellerId);
    if (params.q) qs.set('q', params.q);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    if (params.exportAll) qs.set('exportAll', 'true');
    return apiFetch<{
      ok: boolean;
      orders: BookingOrder[];
      totalCount: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>(`/api/admin/orders?${qs.toString()}`);
  },

  createManualOrder: (payload: {
    showId: string;
    seatIds: string[];
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    voucherCode?: string | null;
    markAsPaid?: boolean;
    paymentMethod?: 'cash_counter' | 'bank_transfer' | 'complimentary_vip' | 'payos';
    sellerUserId?: number | null;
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

  updateOrderCustomer: (
    orderCode: string,
    payload: { customerName: string; customerPhone: string; customerEmail?: string; notes?: string }
  ) =>
    apiFetch<{ ok: boolean; order?: BookingOrder; error?: string }>(
      `/api/admin/orders/${encodeURIComponent(orderCode)}/customer`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),

  changeOrderSeats: (orderCode: string, newSeatIds: string[]) =>
    apiFetch<{ ok: boolean; order?: BookingOrder; error?: string }>(
      `/api/admin/orders/${encodeURIComponent(orderCode)}/change-seats`,
      { method: 'POST', body: JSON.stringify({ newSeatIds }) }
    ),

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

  // CRM Customers V2 (Full purchase frequency, shows attended & CSKH care logs)
  getCustomers: (
    params:
      | {
          q?: string;
          showId?: string;
          segment?: string;
          careStatus?: string;
          tier?: string;
          sortBy?: string;
          page?: number;
          pageSize?: number;
          exportAll?: boolean;
        }
      | string = ''
  ) => {
    const p = typeof params === 'string' ? { q: params } : params;
    const qs = new URLSearchParams();
    if (p.q) qs.set('q', p.q);
    if (p.showId && p.showId !== 'ALL') qs.set('showId', p.showId);
    if (p.segment && p.segment !== 'ALL') qs.set('segment', p.segment);
    if (p.careStatus && p.careStatus !== 'ALL') qs.set('careStatus', p.careStatus);
    if (p.tier && p.tier !== 'ALL') qs.set('tier', p.tier);
    if (p.sortBy) qs.set('sortBy', p.sortBy);
    if (p.page) qs.set('page', String(p.page));
    if (p.pageSize) qs.set('pageSize', String(p.pageSize));
    if (p.exportAll) qs.set('exportAll', 'true');
    return apiFetch<{
      ok: boolean;
      customers: CustomerCrmRecord[];
      summary?: CustomerCrmSummary;
      staffOptions?: Array<{ id: number; fullName: string; role: UserRole }>;
      totalCount: number;
      page: number;
      pageSize: number;
      totalPages: number;
      error?: string;
    }>(`/api/admin/customers?${qs.toString()}`);
  },

  createCustomer: (payload: {
    fullName: string;
    phone: string;
    email?: string;
    careStatus?: CustomerCareStatus;
    tags?: string;
    careNotes?: string;
    assignedToUserId?: number | null;
    nextFollowUpAt?: string | null;
  }) =>
    apiFetch<{ ok: boolean; customer?: CustomerCrmRecord; error?: string }>('/api/admin/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCustomer: (
    customerId: number,
    payload: {
      fullName?: string;
      phone?: string;
      email?: string;
      careStatus?: CustomerCareStatus;
      tags?: string;
      careNotes?: string;
      assignedToUserId?: number | null;
      nextFollowUpAt?: string | null;
      markContacted?: boolean;
    }
  ) =>
    apiFetch<{ ok: boolean; customer?: CustomerCrmRecord; error?: string }>(`/api/admin/customers/${customerId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getCustomerOrders: (customerId: number) =>
    apiFetch<{
      ok: boolean;
      customer?: CustomerCrmRecord;
      orders: BookingOrder[];
      careLogs?: CustomerCareLog[];
      error?: string;
    }>(`/api/admin/customers/${customerId}/orders`),

  addCustomerCareLog: (
    customerId: number,
    payload: {
      channel: CustomerCareChannel;
      content: string;
      outcomeStatus?: CustomerCareStatus | '';
      nextFollowUpAt?: string | null;
    }
  ) =>
    apiFetch<{ ok: boolean; log?: CustomerCareLog; customer?: CustomerCrmRecord; error?: string }>(
      `/api/admin/customers/${customerId}/care-logs`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  // Agents V2 (Show + Date Range Scoped Metrics & Full Edit)
  getAgents: (params: { showId?: string; fromDate?: string; toDate?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.showId) qs.set('showId', params.showId);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ ok: boolean; agents: AdminUser[] }>(`/api/admin/agents${suffix}`);
  },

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
      refCode?: string;
      parentId?: number | null;
      commissionRate?: number;
      active?: boolean;
      password?: string;
    }
  ) =>
    apiFetch<{ ok: boolean; agent?: AdminUser; error?: string }>(`/api/admin/agents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Notifications, Settings & Audit Logs
  getNotifications: () =>
    apiFetch<{ ok: boolean; logs: NotificationLogRecord[] }>('/api/admin/notifications'),

  getAuditLogs: (params: { entityType?: string; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.entityType) qs.set('entityType', params.entityType);
    if (params.q) qs.set('q', params.q);
    return apiFetch<{ ok: boolean; logs: AdminAuditLog[] }>(`/api/admin/audit-logs?${qs.toString()}`);
  },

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

  // Beverage Voucher (Vé Nước) Barcode Scan, Undo, Stats & Audit Logs
  scanBeverage: (payload: {
    barcodeRaw?: string;
    ticketCode?: string;
    showId?: string;
    stationName?: string;
    quantity?: number;
    note?: string;
    commit?: boolean;
  }) =>
    apiFetch<{
      ok: boolean;
      code: string;
      message: string;
      ticket?: IssuedTicket;
      show?: ShowEvent;
      stats?: {
        showId: string;
        totalDrinks: number;
        redeemedDrinks: number;
        remainingDrinks: number;
        redeemRatePct: number;
      };
    }>('/api/checkin/beverage/scan', { method: 'POST', body: JSON.stringify(payload) }),

  undoBeverage: (ticketCode: string) =>
    apiFetch<{ ok: boolean; error?: string }>(
      `/api/checkin/beverage/undo/${encodeURIComponent(ticketCode)}`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  getBeverageStats: (showId = 'ALL') =>
    apiFetch<{
      ok: boolean;
      showId: string;
      totalDrinks: number;
      redeemedDrinks: number;
      remainingDrinks: number;
      redeemRatePct: number;
    }>(`/api/checkin/beverage/stats?showId=${encodeURIComponent(showId)}`),

  getBeverageLogs: (showId = 'ALL') =>
    apiFetch<{ ok: boolean; logs: BeverageScanLogRecord[] }>(
      `/api/checkin/beverage/logs?showId=${encodeURIComponent(showId)}`
    ),
};
