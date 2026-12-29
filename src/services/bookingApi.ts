import {
  activateAutoDetectedHuyApi,
  getHuyAdminUrl,
  huyAutoApplyPromotion,
  huyCancelOrder,
  huyCreateOrderAndPayosPayment,
  huyExpirePayosQr,
  huyGetCurrentHold,
  huyGetOrderStatus,
  huyGetSeatMap,
  huyGetSeatStatuses,
  huyGetShows,
  huyHoldSeats,
  huyLookupOrder,
  huyMockConfirmPayment,
  huyReleaseAllHold,
  huyReleaseSeats,
  huyResendOrderTickets,
  huySuggestSeats,
  huyValidatePromotion,
  isHuyBackendActive,
  isHuyExplicitlyDisabled,
  mapHuyShowToShowEvent,
  onHuyBackendActivated,
  setRuntimeHuyAdminUrl,
  type HuyPartnerDiscountSummary,
  type HuyPromotionAutoApplyResponse,
  type HuyShowSummary,
} from '@/services/huyApiClient';
import {
  connectHuyShowSocket,
  createHuyRealtimeChannel,
  type HuyOrderExpiredPayload,
  type HuyOrderPaidPayload,
} from '@/services/huyRealtime';
import { sellerPublicLookup } from '@/services/sellerPortalApi';
import type {
  BookingOrder,
  PayOSPaymentInfo,
  SeatOverrideRecord,
  SeatStatus,
  ShowEvent,
  TicketTier,
} from '@/types/venue';

const API_BASE = '/api';

export { getHuyAdminUrl, isHuyBackendActive, onHuyBackendActivated, setRuntimeHuyAdminUrl };

/** Detect static-only demo hosts (GitHub Pages / Netlify / Vercel static) when Huy API is NOT configured */
export function isStaticDemoHost(): boolean {
  if (isHuyBackendActive()) return false;
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname;
  return (
    h.endsWith('github.io') ||
    h.endsWith('netlify.app') ||
    h.endsWith('pages.dev') ||
    h.endsWith('vercel.app')
  );
}

export interface HoldResponse {
  ok: boolean;
  holdId?: string;
  heldSeats?: string[];
  expiresAt?: number;
  tabVersion?: number;
  conflictSeats?: string[];
  tabVersionConflict?: boolean;
  syncedHold?: { seatCodes: string[]; expiresAt: number | null; tabVersion: number };
  error?: string;
  offlineFallback?: boolean;
}

export interface ServerShowState {
  showId: string;
  statuses: Record<string, SeatStatus>;
  overrides?: SeatOverrideRecord[];
  tierPrices?: Partial<Record<TicketTier, number>>;
  activeTiers?: TicketTier[];
  tierColors?: Partial<Record<TicketTier, string>>;
  clientId?: string;
}

export type PartnerDiscountInfo = HuyPartnerDiscountSummary;

export interface VoucherValidationResult {
  ok: boolean;
  valid?: boolean;
  voucherCode?: string;
  voucherLabel?: string;
  subtotal?: number;
  promoDiscount?: number;
  partnerDiscount?: PartnerDiscountInfo | null;
  discount?: number;
  vatVnd?: number;
  vatRatePercent?: number;
  total?: number;
  activePhaseName?: string | null;
  error?: string;
  offlineFallback?: boolean;
}

export interface AutoApplyVoucherResult {
  ok: boolean;
  matched: boolean;
  voucherCode?: string;
  voucherLabel?: string;
  minSeats?: number | null;
  subtotal?: number;
  promoDiscount?: number;
  partnerDiscount?: PartnerDiscountInfo | null;
  discount?: number;
  vatVnd?: number;
  vatRatePercent?: number;
  total?: number;
  message?: string;
  upcomingHint?: {
    code: string;
    name: string;
    minSeats: number;
    remainingSeats: number;
    discountType: 'PERCENT' | 'FIXED';
    discountValue: number;
    message: string;
  } | null;
}

/** Generate a persistent browser tab/session client ID for seat-lock ownership */
export function getClientId(): string {
  const key = 'momang_client_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

export async function fetchLiveShows(): Promise<ShowEvent[] | null> {
  if (isHuyBackendActive()) {
    try {
      return await huyGetShows();
    } catch {
      return null;
    }
  }
  if (isStaticDemoHost()) return null;
  try {
    const res = await fetch(`${API_BASE}/shows`, { cache: 'no-store' });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      if (data?.ok && Array.isArray(data.shows)) {
        return data.shows as ShowEvent[];
      }
    }
  } catch {
    // fall through to optional /api/v1 auto-discovery
  }

  // Auto-discover Huy's NestJS `/api/v1` proxy on custom/staging domains when built without VITE_API_URL
  if (!isHuyExplicitlyDisabled()) {
    try {
      const v1Res = await fetch('/api/v1/shows', { cache: 'no-store', credentials: 'include' });
      if (v1Res.ok && (v1Res.headers.get('content-type') || '').includes('application/json')) {
        const payload = await v1Res.json();
        if (payload?.success === true && Array.isArray(payload.data)) {
          activateAutoDetectedHuyApi('/api/v1');
          return (payload.data as HuyShowSummary[]).map((raw) => mapHuyShowToShowEvent(raw));
        }
      }
    } catch {
      // Backend unavailable -> offline demo fallback
    }
  }
  return null;
}

export async function lookupReferralSeller(
  refCode: string
): Promise<{ fullName: string; role: string; refCode: string } | null> {
  if (!refCode) return null;
  if (isHuyBackendActive()) {
    const found = await sellerPublicLookup(refCode);
    if (found) {
      const roleLabel =
        found.agencyType === 'SALES'
          ? 'Sales nhà'
          : found.agencyType === 'CTV'
            ? 'CTV ngoài (CTV)'
            : 'Đại Lý The Q';
      return { fullName: found.name, role: roleLabel, refCode: found.code };
    }
    return null;
  }
  if (isStaticDemoHost()) return null;
  try {
    const res = await fetch(`${API_BASE}/ref/${encodeURIComponent(refCode)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.ok && data.seller ? data.seller : null;
  } catch {
    return null;
  }
}

export async function fetchShowSeatStates(
  showId: string,
  options?: { lightweightResync?: boolean }
): Promise<ServerShowState | null> {
  if (isHuyBackendActive()) {
    try {
      return options?.lightweightResync
        ? await huyGetSeatStatuses(showId)
        : await huyGetSeatMap(showId);
    } catch {
      return null;
    }
  }
  if (isStaticDemoHost()) return null;
  try {
    const res = await fetch(`${API_BASE}/shows/${encodeURIComponent(showId)}/seats`);
    if (!res.ok) return null;
    return (await res.json()) as ServerShowState;
  } catch {
    return null;
  }
}

/** Step 4 (Huy): Recover active seat hold on page load / F5 */
export async function recoverActiveSeatHold(showId: string): Promise<{
  holdId: string;
  seatCodes: string[];
  expiresAt: number;
  tabVersion: number;
} | null> {
  if (!isHuyBackendActive()) return null;
  try {
    return await huyGetCurrentHold(showId);
  } catch {
    return null;
  }
}

/** Step 2c (Huy): Server-side best adjacent seats suggestion */
export async function suggestAdjacentSeatsApi(
  showId: string,
  params: { count: number; tier?: TicketTier; zoneLabel?: string }
): Promise<string[] | null> {
  if (!isHuyBackendActive()) return null;
  try {
    return await huySuggestSeats(showId, params);
  } catch {
    return null;
  }
}

export async function autoApplyVoucherApi(payload: {
  showId: string;
  seatIds: string[];
}): Promise<AutoApplyVoucherResult> {
  if (payload.seatIds.length === 0) {
    return { ok: true, matched: false };
  }
  if (isHuyBackendActive()) {
    return huyAutoApplyPromotion({
      showId: payload.showId,
      seatCodes: payload.seatIds,
    });
  }
  return { ok: false, matched: false };
}

export async function validateVoucherApi(payload: {
  showId: string;
  seatIds: string[];
  voucherCode: string;
  customerPhone?: string;
}): Promise<VoucherValidationResult> {
  if (isHuyBackendActive()) {
    return huyValidatePromotion({
      showId: payload.showId,
      seatCodes: payload.seatIds,
      code: payload.voucherCode,
    });
  }
  if (isStaticDemoHost()) {
    return { ok: false, offlineFallback: true };
  }
  try {
    const res = await fetch(`${API_BASE}/vouchers/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as VoucherValidationResult;
    return data;
  } catch {
    return { ok: false, offlineFallback: true };
  }
}

export async function requestSeatHold(showId: string, seatIds: string[]): Promise<HoldResponse> {
  if (isHuyBackendActive()) {
    return huyHoldSeats(showId, seatIds);
  }
  if (isStaticDemoHost()) {
    return {
      ok: true,
      heldSeats: seatIds,
      expiresAt: Date.now() + 600_000,
      offlineFallback: true,
    };
  }
  try {
    const res = await fetch(`${API_BASE}/shows/${encodeURIComponent(showId)}/hold`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: getClientId(), seatIds }),
    });
    const data = (await res.json()) as HoldResponse;
    return data;
  } catch {
    return {
      ok: true,
      heldSeats: seatIds,
      expiresAt: Date.now() + 600_000,
      offlineFallback: true,
    };
  }
}

export async function releaseSeatHold(showId: string, seatIds: string[]): Promise<void> {
  if (isHuyBackendActive()) {
    await huyReleaseSeats(showId, seatIds);
    return;
  }
  if (isStaticDemoHost()) return;
  try {
    await fetch(`${API_BASE}/shows/${encodeURIComponent(showId)}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: getClientId(), seatIds }),
    });
  } catch {
    // Ignore when offline
  }
}

export async function releaseAllSeatHolds(showId: string, seatIds: string[]): Promise<void> {
  if (isHuyBackendActive()) {
    await huyReleaseAllHold(showId);
    return;
  }
  if (seatIds.length > 0) {
    await releaseSeatHold(showId, seatIds);
  }
}

/** Create real order + PayOS automatic VietQR payment link */
export async function createPayOSOrderApi(payload: {
  showId: string;
  seatIds: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  voucherCode: string | null;
  refCode?: string | null;
}): Promise<{
  ok: boolean;
  instantPaid?: boolean;
  order?: BookingOrder;
  payment?: PayOSPaymentInfo | null;
  error?: string;
  offlineFallback?: boolean;
}> {
  if (isHuyBackendActive()) {
    return huyCreateOrderAndPayosPayment(payload);
  }
  if (isStaticDemoHost()) {
    return { ok: false, offlineFallback: true };
  }
  try {
    const res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, clientId: getClientId() }),
    });
    return await res.json();
  } catch {
    return { ok: false, offlineFallback: true };
  }
}

export async function fetchOrderStatusApi(
  orderCode: string,
  viewToken?: string
): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  if (isHuyBackendActive()) {
    return huyGetOrderStatus(orderCode, viewToken);
  }
  if (isStaticDemoHost()) return { ok: false };
  try {
    const qs = viewToken ? `?token=${encodeURIComponent(viewToken)}` : '';
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderCode)}${qs}`);
    return await res.json();
  } catch {
    return { ok: false };
  }
}

export async function expirePayosQrApi(
  orderCode: string,
  viewToken?: string
): Promise<{ ok: boolean; status?: 'PAID' | 'QR_EXPIRED' | 'STILL_ACTIVE' | 'CLOSED' }> {
  if (isHuyBackendActive()) {
    return huyExpirePayosQr(orderCode, viewToken);
  }
  return { ok: true, status: 'QR_EXPIRED' };
}

export async function cancelPendingOrderApi(
  orderCode: string,
  viewToken: string
): Promise<{ ok: boolean; error?: string }> {
  if (isHuyBackendActive()) {
    return huyCancelOrder(orderCode, viewToken, 'USER_CANCELLED_ON_WEB');
  }
  if (isStaticDemoHost()) return { ok: true };
  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderCode)}/cancel-pending`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewToken }),
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Không kết nối được máy chủ để hủy giữ chỗ.' };
  }
}

/** Sandbox simulator mimicking an instant PayOS webhook callback on dev/sandbox environments */
export async function simulatePayOSPaidApi(
  orderCode: string,
  viewToken?: string
): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  if (isHuyBackendActive()) {
    return huyMockConfirmPayment(orderCode, viewToken);
  }
  if (isStaticDemoHost()) return { ok: false, error: 'Cần máy chủ backend đang chạy.' };
  const res = await fetch(`${API_BASE}/payments/payos/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderCode, viewToken }),
  });
  return res.json();
}

/** Step 11a: Guest ticket lookup (orderNumber + phoneOrEmail or lookupToken) */
export async function lookupOrderApi(params: {
  orderNumber: string;
  phoneOrEmail?: string;
  lookupToken?: string;
}): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  if (isHuyBackendActive()) {
    return huyLookupOrder(params);
  }
  if (isStaticDemoHost()) {
    return {
      ok: false,
      error: 'Chế độ demo tĩnh chưa kết nối máy chủ tra cứu đơn hàng.',
    };
  }
  return fetchOrderStatusApi(params.orderNumber, params.lookupToken);
}

/** Step 11b: Resend e-ticket email (rate-limited 5x/min on Huy backend) */
export async function resendOrderTicketsApi(
  orderNumber: string,
  auth: { phoneOrEmail?: string; lookupToken?: string }
): Promise<{ ok: boolean; message?: string; error?: string }> {
  if (isHuyBackendActive()) {
    const res = await huyResendOrderTickets(orderNumber, auth);
    if (!res.ok) return { ok: false, error: res.error };
    return {
      ok: true,
      message: `Đã xếp hàng gửi lại ${res.data?.ticketCount ?? 1} vé tới email ${res.data?.recipientEmailMasked ?? ''}.`,
    };
  }
  return {
    ok: false,
    error: 'Tính năng gửi lại email vé điện tử yêu cầu kết nối Backend API.',
  };
}

export async function confirmDemoOrderApi(payload: {
  showId: string;
  seatIds: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  voucherCode: string | null;
  refCode?: string | null;
}): Promise<{ ok: boolean; order?: BookingOrder; error?: string; offlineFallback?: boolean }> {
  if (isHuyBackendActive()) {
    return { ok: false, error: 'Đang kết nối Backend thương mại — vui lòng thanh toán qua PayOS.' };
  }
  if (isStaticDemoHost()) {
    return { ok: false, offlineFallback: true };
  }
  try {
    const res = await fetch(`${API_BASE}/orders/demo-confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, clientId: getClientId() }),
    });
    return await res.json();
  } catch {
    return { ok: false, offlineFallback: true };
  }
}

export interface SeatSyncChannel {
  setShowId: (showId?: string) => void;
  disconnect: () => void;
}

/**
 * Creates a persistent live seat + show catalog sync channel
 * (Socket.IO in Huy mode, raw WebSocket `/ws` in local Express mode).
 * Calling `setShowId` updates the active show room without tearing down the connection.
 */
export function createSeatSyncChannel(
  onUpdate: (msg: {
    type: string;
    showId?: string;
    statuses?: Record<string, SeatStatus>;
    delta?: Record<string, SeatStatus>;
    overrides?: SeatOverrideRecord[];
    [key: string]: unknown;
  }) => void,
  options?: string | null | { showId?: string; authToken?: string | null; onReconnectResync?: () => void }
): SeatSyncChannel {
  const showId = typeof options === 'object' && options ? options.showId : undefined;
  const authToken = typeof options === 'string' ? options : options?.authToken;
  const onReconnectResync = typeof options === 'object' && options ? options.onReconnectResync : undefined;

  if (isHuyBackendActive()) {
    return createHuyRealtimeChannel({
      showId,
      onSeatDelta: (sid, delta) => {
        onUpdate({ type: 'seat_delta', showId: sid, delta });
      },
      onShowsUpdated: (payload) => {
        onUpdate({
          type: 'shows_update',
          showId: payload.showId,
          action: payload.action,
          serverTime: payload.serverTime,
        });
      },
      onReconnectResync,
    });
  }

  if (isStaticDemoHost()) {
    return { setShowId: () => {}, disconnect: () => {} };
  }
  let ws: WebSocket | null = null;
  let closed = false;
  let hasOpenedOnce = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let initTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tokenQs = authToken ? `?token=${encodeURIComponent(authToken)}` : '';
      ws = new WebSocket(`${proto}//${window.location.host}/ws${tokenQs}`);
      ws.onopen = () => {
        if (hasOpenedOnce) {
          onReconnectResync?.();
        }
        hasOpenedOnce = true;
      };
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          onUpdate(parsed);
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (!closed) {
          retryTimer = setTimeout(connect, 5000);
        }
      };
      ws.onerror = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    } catch {
      // Backend optional in static build
    }
  };

  initTimer = setTimeout(connect, 180);
  return {
    setShowId: () => {},
    disconnect: () => {
      closed = true;
      if (initTimer) clearTimeout(initTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    },
  };
}

/**
 * Subscribe to live seat-map broadcasts (Socket.IO in Huy mode, raw WebSocket `/ws` in local mode).
 */
export function connectSeatSyncSocket(
  onUpdate: (msg: {
    type: string;
    showId?: string;
    statuses?: Record<string, SeatStatus>;
    delta?: Record<string, SeatStatus>;
    overrides?: SeatOverrideRecord[];
    [key: string]: unknown;
  }) => void,
  options?: string | null | { showId?: string; authToken?: string | null; onReconnectResync?: () => void }
): () => void {
  return createSeatSyncChannel(onUpdate, options).disconnect;
}

/** Step 9 (Huy): Subscribe to real-time order:paid and order:expired events over Socket.IO */
export function connectOrderPaymentSocket(params: {
  showId: string;
  orderNumber: string;
  lookupToken?: string;
  onOrderPaid: (payload: HuyOrderPaidPayload) => void;
  onOrderExpired: (payload: HuyOrderExpiredPayload) => void;
  onReconnectResync?: () => void;
}): () => void {
  if (!isHuyBackendActive()) return () => {};
  return connectHuyShowSocket({
    showId: params.showId,
    orderNumber: params.orderNumber,
    lookupToken: params.lookupToken,
    onOrderPaid: params.onOrderPaid,
    onOrderExpired: params.onOrderExpired,
    onReconnectResync: params.onReconnectResync,
  });
}
