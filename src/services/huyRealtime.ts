import type { Socket } from 'socket.io-client';
import {
  getHuySessionId,
  getHuySocketBaseUrl,
  getSavedHuyOrderToken,
  mapHuySeatStatus,
  resolveSeatCodeFromUuid,
  type HuyShowSeatStatus,
} from '@/services/huyApiClient';
import type { SeatStatus } from '@/types/venue';

export interface HuySeatStatusChangedPayload {
  showId: string;
  version?: number;
  updates: {
    seatId: string;
    showSeatId: string;
    seatCode?: string;
    status: HuyShowSeatStatus;
    holdExpiresAt?: string | null;
  }[];
  serverTime: string;
}

export interface HuyOrderPaidPayload {
  orderNumber: string;
  showId: string;
  status: string;
  paidAt: string;
}

export interface HuyOrderExpiredPayload {
  orderNumber: string;
  showId: string;
  expiredAt: string;
}

export type HuyShowCatalogChangeAction =
  | 'CREATED'
  | 'UPDATED'
  | 'DELETED'
  | 'STATUS_CHANGED'
  | 'POSTER_UPDATED'
  | 'TIERS_UPDATED';

export interface HuyShowsUpdatedPayload {
  action: HuyShowCatalogChangeAction;
  showId: string;
  serverTime: string;
}

export interface HuyShowSocketHandlers {
  showId?: string;
  orderNumber?: string;
  lookupToken?: string;
  onSeatDelta?: (showId: string, delta: Record<string, SeatStatus>) => void;
  onOrderPaid?: (payload: HuyOrderPaidPayload) => void;
  onOrderExpired?: (payload: HuyOrderExpiredPayload) => void;
  onShowsUpdated?: (payload: HuyShowsUpdatedPayload) => void;
  /** Mandatory reconnect resync per WEBSOCKET-EVENTS.md §4.2 */
  onReconnectResync?: () => void;
}

export interface HuyRealtimeChannel {
  setShowId: (nextShowId?: string) => void;
  disconnect: () => void;
}

/**
 * Opens a persistent Socket.IO channel to Huy's NestJS RealtimeGateway (`/socket.io`).
 * Dynamically imports `socket.io-client` so static/local modes pay ZERO initial bundle cost.
 * Switching active shows only emits `show:leave`/`show:join` without tearing down the socket,
 * ensuring zero missed `shows:updated` broadcasts during navigation or show switches.
 */
export function createHuyRealtimeChannel(handlers: HuyShowSocketHandlers): HuyRealtimeChannel {
  const socketBaseUrl = getHuySocketBaseUrl();
  let hasConnectedOnce = false;
  let disposed = false;
  let socket: Socket | null = null;
  let currentShowId: string | undefined = handlers.showId;
  let joinedShowId: string | undefined = undefined;

  const syncShowRoom = (s: Socket) => {
    if (!s.connected) return;
    if (joinedShowId && joinedShowId !== currentShowId) {
      s.emit('show:leave', { showId: joinedShowId });
      joinedShowId = undefined;
    }
    if (currentShowId && joinedShowId !== currentShowId) {
      s.emit('show:join', { showId: currentShowId });
      joinedShowId = currentShowId;
    }
  };

  void import('socket.io-client').then(({ io }) => {
    if (disposed) return;

    const s: Socket = io(socketBaseUrl, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
    });
    socket = s;

    const joinRooms = () => {
      joinedShowId = undefined;
      syncShowRoom(s);
      if (handlers.orderNumber) {
        const token = handlers.lookupToken || getSavedHuyOrderToken(handlers.orderNumber);
        s.emit('order:subscribe', {
          orderNumber: handlers.orderNumber,
          sessionId: getHuySessionId(),
          ...(token ? { lookupToken: token } : {}),
        });
      }
    };

    s.on('connect', () => {
      joinRooms();
      if (hasConnectedOnce) {
        handlers.onReconnectResync?.();
      }
      hasConnectedOnce = true;
    });

    if (handlers.onSeatDelta) {
      s.on('seat:status-changed', (payload: HuySeatStatusChangedPayload) => {
        if (!payload?.showId || !Array.isArray(payload.updates)) return;
        const delta: Record<string, SeatStatus> = {};
        let hasUnmappedUuid = false;
        for (const item of payload.updates) {
          const seatCode =
            item.seatCode || resolveSeatCodeFromUuid(payload.showId, item.seatId);
          if (seatCode) {
            delta[seatCode] = mapHuySeatStatus(item.status);
          } else {
            hasUnmappedUuid = true;
          }
        }
        if (Object.keys(delta).length > 0) {
          handlers.onSeatDelta?.(payload.showId, delta);
        }
        if (hasUnmappedUuid) {
          handlers.onReconnectResync?.();
        }
      });
    }

    if (handlers.onOrderPaid) {
      s.on('order:paid', (payload: HuyOrderPaidPayload) => {
        if (handlers.orderNumber && payload.orderNumber !== handlers.orderNumber) return;
        handlers.onOrderPaid?.(payload);
      });
    }

    if (handlers.onOrderExpired) {
      s.on('order:expired', (payload: HuyOrderExpiredPayload) => {
        if (handlers.orderNumber && payload.orderNumber !== handlers.orderNumber) return;
        handlers.onOrderExpired?.(payload);
      });
    }

    if (handlers.onShowsUpdated) {
      s.on('shows:updated', (payload: HuyShowsUpdatedPayload) => {
        handlers.onShowsUpdated?.(payload);
      });
    }
  });

  return {
    setShowId: (nextShowId?: string) => {
      currentShowId = nextShowId || undefined;
      if (socket) {
        syncShowRoom(socket);
      }
    },
    disconnect: () => {
      disposed = true;
      if (socket) {
        if (socket.connected && joinedShowId) {
          socket.emit('show:leave', { showId: joinedShowId });
        }
        socket.removeAllListeners();
        socket.disconnect();
        socket = null;
      }
      joinedShowId = undefined;
    },
  };
}

/**
 * Connects to Huy's NestJS Socket.IO RealtimeGateway (`/socket.io`).
 * Dynamically imports `socket.io-client` so static/local modes pay ZERO initial bundle cost.
 * Properly supplies `{ orderNumber, sessionId, lookupToken }` on `order:subscribe`
 * and triggers authoritative REST resync on every reconnect.
 */
export function connectHuyShowSocket(handlers: HuyShowSocketHandlers): () => void {
  return createHuyRealtimeChannel(handlers).disconnect;
}
