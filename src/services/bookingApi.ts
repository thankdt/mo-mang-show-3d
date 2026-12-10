import type { BookingOrder, SeatStatus } from '@/types/venue';

const API_BASE = '/api';

/** Detect static-only demo hosts (GitHub Pages / Netlify / Vercel static) so we avoid 404/WS noise */
function isStaticDemoHost(): boolean {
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
  clientId?: string;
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

export async function requestSeatHold(
  showId: string,
  seatIds: string[]
): Promise<HoldResponse> {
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
    // Graceful static/offline fallback when backend server is not running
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

export async function confirmDemoOrderApi(payload: {
  showId: string;
  seatIds: string[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  voucherCode: string | null;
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
    const data = await res.json();
    return data;
  } catch {
    return { ok: false, offlineFallback: true };
  }
}

/**
 * Subscribe to live seat-status broadcasts over WebSocket (anti-double-booking sync across clients).
 */
export function connectSeatSyncSocket(
  onUpdate: (msg: { type: string; showId: string; statuses?: Record<string, SeatStatus> }) => void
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
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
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

  // Defer connection slightly so React StrictMode unmount does not abort an in-flight handshake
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
