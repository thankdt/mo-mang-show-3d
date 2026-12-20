import type { BookingOrder, PayOSPaymentInfo, SeatOverrideRecord, SeatStatus, ShowEvent } from '@/types/venue';

const API_BASE = '/api';

/** Detect static-only demo hosts (GitHub Pages / Netlify / Vercel static) so we avoid 404/WS noise */
export function isStaticDemoHost(): boolean {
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
  heldSeats?: string[];
  expiresAt?: number;
  conflictSeats?: string[];
  error?: string;
  offlineFallback?: boolean;
}

export interface ServerShowState {
  showId: string;
  statuses: Record<string, SeatStatus>;
  overrides?: SeatOverrideRecord[];
  clientId?: string;
}

export interface VoucherValidationResult {
  ok: boolean;
  valid?: boolean;
  voucherCode?: string;
  voucherLabel?: string;
  subtotal?: number;
  discount?: number;
  total?: number;
  activePhaseName?: string | null;
  error?: string;
  offlineFallback?: boolean;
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
  if (isStaticDemoHost()) return null;
  try {
    const res = await fetch(`${API_BASE}/shows`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.ok && Array.isArray(data.shows) ? (data.shows as ShowEvent[]) : null;
  } catch {
    return null;
  }
}

export async function lookupReferralSeller(
  refCode: string
): Promise<{ fullName: string; role: string; refCode: string } | null> {
  if (isStaticDemoHost() || !refCode) return null;
  try {
    const res = await fetch(`${API_BASE}/ref/${encodeURIComponent(refCode)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.ok && data.seller ? data.seller : null;
  } catch {
    return null;
  }
}

export async function fetchShowSeatStates(showId: string): Promise<ServerShowState | null> {
  if (isStaticDemoHost()) return null;
  try {
    const res = await fetch(`${API_BASE}/shows/${encodeURIComponent(showId)}/seats`);
    if (!res.ok) return null;
    return (await res.json()) as ServerShowState;
  } catch {
    return null;
  }
}

export async function validateVoucherApi(payload: {
  showId: string;
  seatIds: string[];
  voucherCode: string;
  customerPhone?: string;
}): Promise<VoucherValidationResult> {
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

/** Create real order + PayOS automatic VietQR payment link (Requirement 06) */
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
  if (isStaticDemoHost()) return { ok: false };
  try {
    const qs = viewToken ? `?token=${encodeURIComponent(viewToken)}` : '';
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderCode)}${qs}`);
    return await res.json();
  } catch {
    return { ok: false };
  }
}

export async function cancelPendingOrderApi(
  orderCode: string,
  viewToken: string
): Promise<{ ok: boolean; error?: string }> {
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

/** Sandbox simulator mimicking an instant PayOS webhook callback on demo environments */
export async function simulatePayOSPaidApi(
  orderCode: string,
  viewToken?: string
): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  if (isStaticDemoHost()) return { ok: false, error: 'Cần máy chủ backend đang chạy.' };
  const res = await fetch(`${API_BASE}/payments/payos/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderCode, viewToken }),
  });
  return res.json();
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

/**
 * Subscribe to live broadcasts over WebSocket (seat_update, order_update, checkin_update, shows_update).
 */
export function connectSeatSyncSocket(
  onUpdate: (msg: {
    type: string;
    showId?: string;
    statuses?: Record<string, SeatStatus>;
    overrides?: SeatOverrideRecord[];
    [key: string]: unknown;
  }) => void,
  authToken?: string | null
): () => void {
  if (isStaticDemoHost()) {
    return () => {};
  }
  let ws: WebSocket | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let initTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tokenQs = authToken ? `?token=${encodeURIComponent(authToken)}` : '';
      ws = new WebSocket(`${proto}//${window.location.host}/ws${tokenQs}`);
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
  return () => {
    closed = true;
    if (initTimer) clearTimeout(initTimer);
    if (retryTimer) clearTimeout(retryTimer);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
  };
}
