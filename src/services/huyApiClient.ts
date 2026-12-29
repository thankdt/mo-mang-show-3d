import { DEMO_SHOWS } from '@/data/showsData';
import { SEATS_BY_ID } from '@/data/seatsData';
import { getFreshSellerAccessToken } from '@/services/sellerPortalApi';
import { getOrderBeverageCode, getTicketBeverageCode } from '@/utils/code128';
import { ALL_TICKET_TIERS, resolveOfficialTamDaoTier } from '@/utils/seatPricing';
import type {
  BookingOrder,
  IssuedTicket,
  OrderBeverageVoucher,
  PayOSPaymentInfo,
  SeatOverrideRecord,
  SeatStatus,
  ShowEvent,
  TicketTier,
} from '@/types/venue';

// =============================================================================
// Types aligned 1:1 with Huy's @momang/shared-types & docs/api/FRONTEND-INTEGRATION.md
// =============================================================================

export type HuyShowSeatStatus = 'AVAILABLE' | 'HELD' | 'SOLD' | 'BLOCKED' | 'COMP';
export type HuyShowStatus = 'DRAFT' | 'PUBLISHED' | 'ON_SALE' | 'SOLD_OUT' | 'COMPLETED' | 'CANCELLED';
export type HuyOrderStatus =
  | 'PENDING'
  | 'PAID'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'REVIEW'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export interface HuyApiEnvelope<T> {
  success: true;
  data: T;
  timestamp?: string;
  requestId?: string;
}

export interface HuyApiErrorEnvelope {
  success: false;
  error?: {
    code?: string;
    message?: string;
    statusCode?: number;
    details?: Record<string, unknown>;
  };
  code?: string;
  conflictSeats?: string[];
  currentTabVersion?: number;
  timestamp?: string;
  requestId?: string;
}

export class HuyApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly conflictSeats?: string[];
  readonly currentTabVersion?: number;
  readonly details?: Record<string, unknown>;

  constructor(params: {
    message: string;
    code: string;
    statusCode: number;
    conflictSeats?: string[];
    currentTabVersion?: number;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = 'HuyApiError';
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.conflictSeats = params.conflictSeats;
    this.currentTabVersion = params.currentTabVersion;
    this.details = params.details;
  }
}

export interface HuyShowSummary {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  eventId: string;
  eventTitle: string;
  venue: {
    id: string;
    slug: string;
    name: string;
    address: string;
    hotline?: string;
    website?: string;
    timezone: string;
  };
  artists: { id: string; slug: string; name: string; avatarUrl?: string | null; bio?: string | null }[];
  startsAt: string;
  endsAt: string;
  checkinOpensAt: string;
  status: HuyShowStatus;
  showType?: 'REGULAR' | 'SPECIAL';
  holdDurationSeconds: number;
  maxSeatsPerOrder: number;
  isDemo: boolean;
  posterUrl?: string | null;
  tiers: {
    id: string;
    code: TicketTier;
    name: string;
    colorHex: string;
    priceVnd: number;
    beverageQuantity: number;
    description?: string;
  }[];
  availability: {
    totalSeats: number;
    availableSeats: number;
    heldSeats: number;
    soldSeats: number;
  };
}

export interface HuySeatRecord {
  id: string;
  seatCode: string;
  groupCode: string;
  zoneId?: string;
  zoneLabel: string;
  section: 'A' | 'B' | 'C' | 'D' | 'E';
  rowIndex: number;
  seatNumber: number;
  defaultTier: TicketTier;
  capacity: number;
  showSeatId?: string;
  tierCode?: TicketTier;
  priceVnd?: number;
  status?: HuyShowSeatStatus;
  holdExpiresAt?: string | null;
}

export interface HuySeatMapPayload {
  show: HuyShowSummary & { description?: string | null };
  zones: { id: string; code: string; label: string; section: string; sortOrder: number; seatCount?: number }[];
  tiers: HuyShowSummary['tiers'];
  seats: HuySeatRecord[];
  serverTime: string;
}

export interface HuySeatStatusEntry {
  seatId: string;
  showSeatId: string;
  seatCode: string;
  status: HuyShowSeatStatus;
  priceVnd: number;
  tierCode: TicketTier;
  holdExpiresAt?: string | null;
  version: number;
}

export interface HuySeatStatusesPayload {
  showId: string;
  version: number;
  serverTime: string;
  statuses: Record<string, HuySeatStatusEntry>;
}

export interface HuySuggestSeatsResponse {
  showId: string;
  requestedCount: number;
  tierFilter: TicketTier | null;
  zoneFilter: string | null;
  suggestions: {
    seatIds: string[];
    showSeatIds: string[];
    seatCodes: string[];
    zoneId: string;
    zoneLabel: string;
    groupCode: string;
    tierCode: TicketTier;
    totalPriceVnd: number;
    avgDistanceToStage: number;
    avgViewAngleDeg: number;
  }[];
  serverTime: string;
}

export interface HuyHoldResponse {
  holdId: string;
  showId: string;
  sessionId: string;
  status: 'ACTIVE' | 'CONVERTED' | 'RELEASED' | 'EXPIRED';
  seatIds: string[];
  seats: {
    seatId: string;
    showSeatId: string;
    seatCode: string;
    zoneLabel: string;
    tierCode: TicketTier;
    capacity: number;
    priceVnd: number;
  }[];
  subtotalVnd: number;
  expiresAt: string;
  remainingSeconds: number;
  tabVersion: number;
  serverTime: string;
}

export interface HuyPartnerDiscountSummary {
  agencyId: string;
  agencyCode: string;
  agencyName: string;
  agencyType: 'CTV' | 'AGENCY';
  rateBps: number;
  discountVnd: number;
  label: string;
  snapshotTag: string;
}

export interface HuyPromotionValidateResponse {
  valid: boolean;
  code: string;
  name?: string;
  promotionId?: string;
  discountType?: 'PERCENT' | 'FIXED';
  discountValue?: number;
  minSeats?: number | null;
  autoApply?: boolean;
  subtotalVnd: number;
  promoDiscountVnd?: number;
  partnerDiscountVnd?: number;
  partnerDiscount?: HuyPartnerDiscountSummary | null;
  discountVnd: number;
  taxableSubtotalVnd?: number;
  vatVnd?: number;
  vatRatePercent?: number;
  totalVnd: number;
  message: string;
}

export interface HuyPromotionAutoApplyResponse {
  matched: boolean;
  promotion: HuyPromotionValidateResponse | null;
  partnerDiscount?: HuyPartnerDiscountSummary | null;
  subtotalVnd?: number;
  promoDiscountVnd?: number;
  partnerDiscountVnd?: number;
  discountVnd?: number;
  taxableSubtotalVnd?: number;
  vatRatePercent?: number;
  vatVnd?: number;
  totalVnd?: number;
  upcomingHint?: {
    code: string;
    name: string;
    minSeats: number;
    remainingSeats: number;
    discountType: 'PERCENT' | 'FIXED';
    discountValue: number;
  } | null;
}

export interface HuyOrderBeverageVoucher {
  orderId: string;
  orderNumber: string;
  voucherCode: string;
  scanToken?: string | null;
  totalQuantity: number;
  redeemedQuantity: number;
  remainingQuantity: number;
  status: 'ACTIVE' | 'REDEEMED' | 'CANCELLED' | 'REFUNDED' | 'VOID' | 'NONE';
  redeemedAt: string | null;
  redeemedCounter: string | null;
  redeemedByName?: string | null;
  seatCount?: number;
  seatCodes: string[];
  pdfUrl?: string | null;
  k80Url?: string | null;
}

export interface HuyOrderSummary {
  id: string;
  orderNumber: string;
  showId: string;
  showTitle: string;
  showStartsAt: string;
  channel: 'ONLINE' | 'POS' | 'COMP' | 'AGENCY';
  status: HuyOrderStatus;
  reviewReason?: string | null;
  guestName: string;
  guestPhoneMasked?: string;
  guestEmailMasked?: string;
  subtotalVnd: number;
  discountVnd: number;
  vatVnd?: number;
  totalVnd: number;
  paidVnd: number;
  refundedVnd: number;
  promotionCodeSnapshot?: string | null;
  expiresAt?: string | null;
  paidAt?: string | null;
  createdAt: string;
  itemCount: number;
}

export interface HuyOrderItemSnapshot {
  id: string;
  showSeatId: string;
  seatId: string;
  seatCodeSnapshot: string;
  zoneLabelSnapshot: string;
  tierNameSnapshot: string;
  seatCapacitySnapshot: number;
  beverageAllowanceSnapshot: number;
  unitPriceVnd: number;
  discountAllocatedVnd: number;
  netPriceVnd: number;
  status: 'ACTIVE' | 'EXCHANGED' | 'CANCELLED' | 'REFUNDED';
}

export interface HuyTicketDownloadLink {
  ticketId: string;
  ticketCode: string;
  seatCode: string;
  zoneLabel: string;
  tierName: string;
  admitCount: number;
  beverageTotal: number;
  beverageRemaining: number;
  status: string;
  pdfUrl: string;
  pngUrl: string;
  k80Url?: string;
}

export interface HuyCreateOrderResponse {
  order: HuyOrderSummary;
  items: HuyOrderItemSnapshot[];
  lookupToken: string;
}

export interface HuyPayosPaymentResponse {
  paymentId: string;
  orderNumber: string;
  provider: 'PAYOS' | 'CASH' | 'BANK_TRANSFER_POS' | 'MOCK_DEV';
  orderCode: number;
  paymentLinkId: string | null;
  checkoutUrl: string;
  qrCode: string;
  bin: string | null;
  accountNumber: string | null;
  accountName: string | null;
  amountVnd: number;
  description: string;
  status: string;
  expiredAt: string;
  isMock: boolean;
}

export interface HuyOrderStatusResponse {
  orderNumber: string;
  status: HuyOrderStatus;
  totalVnd: number;
  paidVnd: number;
  expiresAt: string | null;
  paidAt: string | null;
  reviewReason?: string | null;
  ticketsReady: boolean;
  serverTime: string;
}

export interface HuyOrderLookupResponse {
  order: HuyOrderSummary;
  items: HuyOrderItemSnapshot[];
  tickets: HuyTicketDownloadLink[];
  beverageVoucher?: HuyOrderBeverageVoucher | null;
  orderA4DownloadUrl: string | null;
}

export interface HuyGuestResendResponse {
  orderNumber: string;
  queued: boolean;
  ticketCount: number;
  recipientEmailMasked: string;
}

// =============================================================================
// Runtime Configuration & Session Persistence
// =============================================================================

const SESSION_ID_KEY = 'mm_session_id';
const RUNTIME_API_URL_KEY = 'mm_huy_api_url';
const RUNTIME_SOCKET_URL_KEY = 'mm_huy_socket_url';
const RUNTIME_ADMIN_URL_KEY = 'mm_huy_admin_url';
const RUNTIME_API_DISABLED_SENTINEL = '__LOCAL_OFF__';
const ORDER_TOKENS_KEY = 'mm_huy_order_tokens_v1';
const OFFICIAL_HUY_STOREFRONT_HOSTS = new Set(['momangshow.vn', 'www.momangshow.vn']);
const OFFICIAL_HUY_ADMIN_URL = 'https://admin.momangshow.vn';

interface StoredOrderToken {
  orderNumber: string;
  lookupToken: string;
  showId: string;
  customerPhone?: string;
  customerEmail?: string;
  createdAt: string;
}

let runtimeConfigOverride: { apiUrl?: string | null; socketUrl?: string | null; adminUrl?: string | null } | null = null;
let autoDetectedHuyApiUrl: string | null = null;
const huyActivationListeners = new Set<() => void>();

/** Programmatic configuration hook (useful for tests or runtime switching) */
export function configureHuyApi(
  cfg: { apiUrl?: string | null; socketUrl?: string | null; adminUrl?: string | null } | null,
): void {
  runtimeConfigOverride = cfg;
  if (cfg === null || !cfg.apiUrl) {
    autoDetectedHuyApiUrl = null;
  }
}

export function onHuyBackendActivated(listener: () => void): () => void {
  huyActivationListeners.add(listener);
  return () => {
    huyActivationListeners.delete(listener);
  };
}

export function isHuyExplicitlyDisabled(): boolean {
  if (runtimeConfigOverride !== null) {
    return !runtimeConfigOverride.apiUrl;
  }
  const mode = import.meta.env.VITE_API_MODE?.trim().toLowerCase();
  if (mode === 'local') return true;
  if (typeof window !== 'undefined') {
    try {
      if (sessionStorage.getItem(RUNTIME_API_URL_KEY) === RUNTIME_API_DISABLED_SENTINEL) {
        return true;
      }
    } catch {
      // ignore storage errors
    }
  }
  return false;
}

export function activateAutoDetectedHuyApi(apiUrl = '/api/v1'): void {
  if (runtimeConfigOverride !== null || isHuyExplicitlyDisabled()) return;
  const normalized = apiUrl.trim().replace(/\/+$/, '');
  if (!normalized || autoDetectedHuyApiUrl === normalized) return;
  autoDetectedHuyApiUrl = normalized;
  for (const listener of huyActivationListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function setRuntimeHuyAdminUrl(url: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!url || !url.trim()) sessionStorage.removeItem(RUNTIME_ADMIN_URL_KEY);
    else sessionStorage.setItem(RUNTIME_ADMIN_URL_KEY, url.trim().replace(/\/+$/, ''));
  } catch {
    // ignore storage errors
  }
}

function captureRuntimeApiFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const paramApi = (params.get('huyApi') || params.get('apiUrl') || '').trim();
    const paramSocket = (params.get('huySocket') || params.get('socketUrl') || '').trim();
    const paramAdmin = (params.get('huyAdmin') || params.get('adminUrl') || '').trim();
    if (paramApi) {
      const lower = paramApi.toLowerCase();
      if (lower === 'off' || lower === 'local') {
        sessionStorage.setItem(RUNTIME_API_URL_KEY, RUNTIME_API_DISABLED_SENTINEL);
        sessionStorage.removeItem(RUNTIME_SOCKET_URL_KEY);
        sessionStorage.removeItem(RUNTIME_ADMIN_URL_KEY);
        autoDetectedHuyApiUrl = null;
      } else if (lower === 'auto' || lower === 'reset') {
        sessionStorage.removeItem(RUNTIME_API_URL_KEY);
      } else {
        sessionStorage.setItem(RUNTIME_API_URL_KEY, paramApi.replace(/\/+$/, ''));
      }
    }
    if (paramSocket) {
      if (paramSocket.toLowerCase() === 'off') {
        sessionStorage.removeItem(RUNTIME_SOCKET_URL_KEY);
      } else {
        sessionStorage.setItem(RUNTIME_SOCKET_URL_KEY, paramSocket.replace(/\/+$/, ''));
      }
    }
    if (paramAdmin) {
      if (paramAdmin.toLowerCase() === 'off') {
        sessionStorage.removeItem(RUNTIME_ADMIN_URL_KEY);
      } else {
        sessionStorage.setItem(RUNTIME_ADMIN_URL_KEY, paramAdmin.replace(/\/+$/, ''));
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function getHuyApiBaseUrl(): string | null {
  if (runtimeConfigOverride !== null) {
    return runtimeConfigOverride.apiUrl ? runtimeConfigOverride.apiUrl.replace(/\/+$/, '') : null;
  }
  captureRuntimeApiFromUrl();
  if (typeof window !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(RUNTIME_API_URL_KEY);
      if (stored === RUNTIME_API_DISABLED_SENTINEL) return null;
      if (stored) return stored.replace(/\/+$/, '');
    } catch {
      // ignore
    }
  }
  const envUrl = import.meta.env.VITE_API_URL?.trim();
  const mode = import.meta.env.VITE_API_MODE?.trim().toLowerCase();
  if (mode === 'local') return null;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (mode === 'huy') return 'http://localhost:4000/api/v1';
  if (autoDetectedHuyApiUrl) return autoDetectedHuyApiUrl;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (OFFICIAL_HUY_STOREFRONT_HOSTS.has(host)) {
      return '/api/v1';
    }
  }
  return null;
}

export function getHuySocketBaseUrl(): string {
  if (runtimeConfigOverride?.socketUrl) {
    return runtimeConfigOverride.socketUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(RUNTIME_SOCKET_URL_KEY);
      if (stored) return stored.replace(/\/+$/, '');
    } catch {
      // ignore
    }
  }
  const envSocket = import.meta.env.VITE_SOCKET_URL?.trim();
  if (envSocket) return envSocket.replace(/\/+$/, '');

  const apiBase = getHuyApiBaseUrl();
  if (apiBase) {
    try {
      const u = new URL(apiBase, typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');
      return u.origin;
    } catch {
      // fall through
    }
  }
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000';
}

export function isHuyBackendActive(): boolean {
  return Boolean(getHuyApiBaseUrl());
}

/**
 * Resolves Huy's official unified Admin + POS + Check-in PWA URL (Option 1 — Single Admin Portal).
 * Priority: programmatic override -> ?huyAdmin= / sessionStorage -> VITE_HUY_ADMIN_URL -> official domain / localhost:3001.
 */
export function getHuyAdminUrl(): string | null {
  if (!isHuyBackendActive()) return null;
  if (runtimeConfigOverride?.adminUrl !== undefined) {
    return runtimeConfigOverride.adminUrl ? runtimeConfigOverride.adminUrl.replace(/\/+$/, '') : null;
  }
  captureRuntimeApiFromUrl();
  if (typeof window !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(RUNTIME_ADMIN_URL_KEY);
      if (stored) return stored.replace(/\/+$/, '');
    } catch {
      // ignore
    }
  }
  const envAdmin = import.meta.env.VITE_HUY_ADMIN_URL?.trim();
  if (envAdmin) return envAdmin.replace(/\/+$/, '');

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (OFFICIAL_HUY_STOREFRONT_HOSTS.has(host)) {
      return OFFICIAL_HUY_ADMIN_URL;
    }
  }

  const apiBase = getHuyApiBaseUrl();
  if (apiBase) {
    try {
      const u = new URL(apiBase, typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');
      if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.port === '4000') {
        return `${u.protocol}//${u.hostname}:3001`;
      }
      if (OFFICIAL_HUY_STOREFRONT_HOSTS.has(u.hostname.toLowerCase()) || u.hostname.toLowerCase() === 'api.momangshow.vn') {
        return OFFICIAL_HUY_ADMIN_URL;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return null;
}

/** Per-tab browser session ID per FRONTEND-INTEGRATION.md §1.5 */
export function getHuySessionId(): string {
  if (typeof window === 'undefined') {
    return 'ssr-session';
  }
  try {
    let id = sessionStorage.getItem(SESSION_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `mm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
  } catch {
    return `mm_mem_${Date.now().toString(36)}`;
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

// =============================================================================
// Order Lookup Token Store (lookupToken is returned ONLY ONCE at POST /orders!)
// =============================================================================

function readStoredOrderTokens(): Record<string, StoredOrderToken> {
  if (typeof window === 'undefined') return {};
  const merged: Record<string, StoredOrderToken> = {};
  for (const store of [localStorage, sessionStorage]) {
    try {
      const raw = store.getItem(ORDER_TOKENS_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, StoredOrderToken>;
      if (parsed && typeof parsed === 'object') {
        Object.assign(merged, parsed);
      }
    } catch {
      // ignore corrupted storage
    }
  }
  return merged;
}

export function saveHuyOrderToken(entry: StoredOrderToken): void {
  if (typeof window === 'undefined' || !entry.orderNumber || !entry.lookupToken) return;
  const all = readStoredOrderTokens();
  all[entry.orderNumber] = entry;
  // Keep latest 50 tokens to stay well within storage limits
  const entries = Object.values(all)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 50);
  const trimmed: Record<string, StoredOrderToken> = {};
  for (const item of entries) trimmed[item.orderNumber] = item;
  const serialized = JSON.stringify(trimmed);
  try {
    sessionStorage.setItem(ORDER_TOKENS_KEY, serialized);
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(ORDER_TOKENS_KEY, serialized);
  } catch {
    // ignore
  }
}

export function getSavedHuyOrderToken(orderNumber: string): string | undefined {
  return readStoredOrderTokens()[orderNumber]?.lookupToken;
}

export function getSavedHuyOrderMeta(orderNumber: string): StoredOrderToken | undefined {
  return readStoredOrderTokens()[orderNumber];
}

// =============================================================================
// Per-Show Seat UUID ↔ SeatCode Registry & Hold TabVersion Tracker
// =============================================================================

interface ShowSeatMeta {
  seatId: string; // Huy UUIDv7
  showSeatId: string;
  seatCode: string; // e.g. "A1-01"
  tierCode: TicketTier;
  priceVnd: number;
  capacity: number;
}

interface ShowSeatRegistry {
  seatCodeToUuid: Map<string, string>;
  uuidToSeatCode: Map<string, string>;
  metaBySeatCode: Map<string, ShowSeatMeta>;
  zoneIdByLabel: Map<string, string>;
  baseTierPrices: Record<TicketTier, number>;
  activeTiers: TicketTier[];
}

interface ActiveHoldTracker {
  holdId: string | null;
  tabVersion: number;
  expiresAt: number | null;
  seatCodes: string[];
}

const seatRegistryByShow = new Map<string, ShowSeatRegistry>();
const holdTrackerByShow = new Map<string, ActiveHoldTracker>();

export function resetHuyClientCaches(): void {
  seatRegistryByShow.clear();
  holdTrackerByShow.clear();
}

function getOrCreateRegistry(showId: string): ShowSeatRegistry {
  let reg = seatRegistryByShow.get(showId);
  if (!reg) {
    reg = {
      seatCodeToUuid: new Map(),
      uuidToSeatCode: new Map(),
      metaBySeatCode: new Map(),
      zoneIdByLabel: new Map(),
      baseTierPrices: { VVIP: 550000, VIP: 450000, Standard: 350000, Economy: 250000 },
      activeTiers: [],
    };
    seatRegistryByShow.set(showId, reg);
  }
  return reg;
}

export function resolveSeatCodeFromUuid(showId: string, uuidOrCode: string): string | null {
  if (SEATS_BY_ID[uuidOrCode]) return uuidOrCode;
  const reg = seatRegistryByShow.get(showId);
  return reg?.uuidToSeatCode.get(uuidOrCode) ?? null;
}

export function resolveUuidFromSeatCode(showId: string, seatCode: string): string | null {
  const reg = seatRegistryByShow.get(showId);
  return reg?.seatCodeToUuid.get(seatCode) ?? null;
}

export function getTrackedHold(showId: string): ActiveHoldTracker {
  return (
    holdTrackerByShow.get(showId) ?? {
      holdId: null,
      tabVersion: 0,
      expiresAt: null,
      seatCodes: [],
    }
  );
}

function updateTrackedHoldFromResponse(showId: string, hold: HuyHoldResponse | null): void {
  if (!hold || hold.status !== 'ACTIVE' || hold.seats.length === 0) {
    const prev = holdTrackerByShow.get(showId);
    holdTrackerByShow.set(showId, {
      holdId: null,
      tabVersion: hold?.tabVersion ?? prev?.tabVersion ?? 0,
      expiresAt: null,
      seatCodes: [],
    });
    return;
  }
  const reg = getOrCreateRegistry(showId);
  const seatCodes: string[] = [];
  for (const s of hold.seats) {
    seatCodes.push(s.seatCode);
    reg.seatCodeToUuid.set(s.seatCode, s.seatId);
    reg.uuidToSeatCode.set(s.seatId, s.seatCode);
    reg.metaBySeatCode.set(s.seatCode, {
      seatId: s.seatId,
      showSeatId: s.showSeatId,
      seatCode: s.seatCode,
      tierCode: s.tierCode,
      priceVnd: s.priceVnd,
      capacity: s.capacity,
    });
  }
  holdTrackerByShow.set(showId, {
    holdId: hold.holdId,
    tabVersion: hold.tabVersion,
    expiresAt: Date.parse(hold.expiresAt) || Date.now() + hold.remainingSeconds * 1000,
    seatCodes,
  });
}

// =============================================================================
// Core HTTP Transport (Envelope Unwrap + HuyApiError)
// =============================================================================

async function huyRequest<T>(
  path: string,
  init: RequestInit & { attachSellerAuth?: boolean } = {},
): Promise<T> {
  const baseUrl = getHuyApiBaseUrl();
  if (!baseUrl) {
    throw new HuyApiError({
      message: 'Chưa cấu hình địa chỉ Backend API của Huy (VITE_API_URL).',
      code: 'HUY_API_NOT_CONFIGURED',
      statusCode: 0,
    });
  }

  const { attachSellerAuth, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers);
  if (!headers.has('Content-Type') && typeof fetchInit.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (attachSellerAuth && !headers.has('Authorization')) {
    const sellerToken = await getFreshSellerAccessToken();
    if (sellerToken) {
      headers.set('Authorization', `Bearer ${sellerToken}`);
    }
  }

  const method = (fetchInit.method || 'GET').toUpperCase();
  const res = await fetch(`${baseUrl}${path}`, {
    ...fetchInit,
    headers,
    credentials: 'include',
    ...(method === 'GET' && !fetchInit.cache ? { cache: 'no-store' as RequestCache } : {}),
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const errEnv = (parsed && typeof parsed === 'object' ? parsed : null) as HuyApiErrorEnvelope | null;
    const details =
      errEnv?.error?.details && typeof errEnv.error.details === 'object'
        ? errEnv.error.details
        : undefined;
    const conflictSeats = Array.isArray(errEnv?.conflictSeats)
      ? errEnv.conflictSeats
      : Array.isArray(details?.conflictSeats)
        ? (details.conflictSeats as string[])
        : undefined;
    const currentTabVersion =
      typeof errEnv?.currentTabVersion === 'number'
        ? errEnv.currentTabVersion
        : typeof details?.currentTabVersion === 'number'
          ? (details.currentTabVersion as number)
          : undefined;

    throw new HuyApiError({
      message: errEnv?.error?.message || `Yêu cầu thất bại (HTTP ${res.status})`,
      code: errEnv?.error?.code || errEnv?.code || `HTTP_${res.status}`,
      statusCode: errEnv?.error?.statusCode ?? res.status,
      conflictSeats,
      currentTabVersion,
      details,
    });
  }

  if (
    parsed &&
    typeof parsed === 'object' &&
    'success' in (parsed as Record<string, unknown>) &&
    (parsed as HuyApiEnvelope<T>).success === true
  ) {
    return (parsed as HuyApiEnvelope<T>).data;
  }

  return parsed as T;
}

// =============================================================================
// Data Mappers (Huy DTOs -> Our 3D Digital Twin Types)
// =============================================================================

export function mapHuySeatStatus(status?: HuyShowSeatStatus): SeatStatus {
  switch (status) {
    case 'AVAILABLE':
      return 'available';
    case 'HELD':
      return 'reserved';
    case 'SOLD':
    case 'COMP':
      return 'sold';
    case 'BLOCKED':
      return 'unavailable';
    default:
      return 'available';
  }
}

const VIETNAMESE_BANK_NAMES: Record<string, string> = {
  '970422': 'MB Bank (Ngân hàng Quân Đội)',
  '970436': 'Vietcombank',
  '970407': 'Techcombank',
  '970418': 'BIDV',
  '970415': 'VietinBank',
  '970416': 'ACB',
  '970432': 'VPBank',
  '970423': 'TPBank',
  '970403': 'Sacombank',
  '970405': 'Agribank',
  '970448': 'OCB',
  '970437': 'HDBank',
  '970441': 'VIB',
  '970443': 'SHB',
  '970426': 'MSB',
  '970431': 'Eximbank',
  '970428': 'Nam A Bank',
  '970454': 'BVBank (Timo)',
};

export function resolveBankNameFromBin(bin?: string | null): string {
  if (!bin) return 'Ngân hàng thụ hưởng VietQR';
  return VIETNAMESE_BANK_NAMES[bin.trim()] ?? `Ngân hàng (BIN ${bin})`;
}

function formatViDateLabel(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatViTimeRange(startIso: string, endIso: string): string {
  try {
    const fmt = new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    });
    return `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(endIso))}`;
  } catch {
    return '20:00 – 22:30';
  }
}

function resolveHuyMediaUrl(rawUrl?: string | null): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return undefined;
  const apiBase = getHuyApiBaseUrl();
  if (apiBase && apiBase.startsWith('/')) {
    // Rewrite absolute API media URLs (e.g. https://momangshow.vn/api/v1/media/posters/...)
    // to same-origin relative paths (/api/v1/media/posters/...) when using a same-origin API base,
    // preventing Helmet's Cross-Origin-Resource-Policy: same-origin from blocking images on
    // localhost dev proxy, LAN IPs, or www.momangshow.vn.
    try {
      if (/^https?:\/\//i.test(trimmed)) {
        const parsed = new URL(trimmed);
        if (parsed.pathname.startsWith('/api/v1/') || parsed.pathname.startsWith('/api/')) {
          return `${parsed.pathname}${parsed.search}`;
        }
      }
    } catch {
      // ignore invalid URL and fall through
    }
  }
  return trimmed;
}

export function mapHuyShowToShowEvent(raw: HuyShowSummary & { description?: string | null }): ShowEvent {
  const matchedDemo =
    DEMO_SHOWS.find((d) => d.slug === raw.slug) ??
    DEMO_SHOWS.find((d) => d.title.toLowerCase() === raw.title.toLowerCase());

  const tierPrices: Record<TicketTier, number> = {
    VVIP: matchedDemo?.tierPrices.VVIP ?? 550000,
    VIP: matchedDemo?.tierPrices.VIP ?? 450000,
    Standard: matchedDemo?.tierPrices.Standard ?? 350000,
    Economy: matchedDemo?.tierPrices.Economy ?? 250000,
  };
  const configuredTierSet = new Set<TicketTier>();
  const tierColors: Partial<Record<TicketTier, string>> = {};
  for (const t of raw.tiers ?? []) {
    if (t.code in tierPrices) {
      tierPrices[t.code] = Number(t.priceVnd);
      configuredTierSet.add(t.code);
      if (typeof t.colorHex === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(t.colorHex.trim())) {
        tierColors[t.code] = t.colorHex.trim();
      }
    }
  }
  const canonicalOrder: TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'];
  const activeTiers =
    configuredTierSet.size > 0
      ? canonicalOrder.filter((code) => configuredTierSet.has(code))
      : undefined;

  const artistLabel =
    raw.artists && raw.artists.length > 0
      ? raw.artists.map((a) => a.name).join(' • ')
      : matchedDemo?.artist ?? raw.title ?? raw.eventTitle ?? 'Mơ Màng Show';

  const initials = artistLabel
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const available = raw.availability?.availableSeats ?? 0;
  const held = raw.availability?.heldSeats ?? 0;
  const sold = raw.availability?.soldSeats ?? 0;

  let status: ShowEvent['status'] = 'open';
  let effectiveStatus: ShowEvent['effectiveStatus'] = 'open';
  if (raw.status === 'COMPLETED' || raw.status === 'CANCELLED') {
    status = 'ended';
    effectiveStatus = 'ended';
  } else if (raw.status === 'DRAFT') {
    status = 'paused';
    effectiveStatus = 'paused';
  } else if (raw.status === 'SOLD_OUT' || (raw.availability && available === 0 && held === 0 && sold > 0)) {
    status = 'open';
    effectiveStatus = 'sold_out';
  } else if (raw.availability && available === 0 && held > 0) {
    status = 'open';
    effectiveStatus = 'all_held';
  }

  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    artist: artistLabel,
    subtitle: raw.subtitle || matchedDemo?.subtitle || `${formatViDateLabel(raw.startsAt)} • Tam Đảo`,
    dateLabel: matchedDemo?.dateLabel || formatViDateLabel(raw.startsAt),
    showDate: raw.startsAt.slice(0, 10),
    timeLabel: formatViTimeRange(raw.startsAt, raw.endsAt),
    checkInLabel: raw.checkinOpensAt
      ? `${formatViTimeRange(raw.checkinOpensAt, raw.startsAt)} (Soát vé & Đổi đồ uống)`
      : matchedDemo?.checkInLabel ?? '18:00 – 20:00 (Soát vé & An ninh)',
    venue: raw.venue ? `${raw.venue.name} — ${raw.venue.address}` : matchedDemo?.venue ?? 'Mơ Màng Coffee & Show Tam Đảo',
    hotline: raw.venue?.hotline || matchedDemo?.hotline || '092 900 9999 - 096 331 0889',
    isDemoData: Boolean(raw.isDemo),
    showType: raw.showType === 'SPECIAL' ? 'SPECIAL' : 'REGULAR',
    posterImage: resolveHuyMediaUrl(raw.posterUrl) || matchedDemo?.posterImage || 'images/official/gallery-05-twilight-wide.webp',
    tierPrices,
    ...(Object.keys(tierColors).length > 0 ? { tierColors } : {}),
    ...(activeTiers ? { activeTiers } : {}),
    baseTierPrices: { ...tierPrices },
    soldCount: sold,
    lockedCount: held,
    availableCount: available,
    status,
    effectiveStatus,
    isSoldOut: effectiveStatus === 'sold_out',
    isAllHeld: effectiveStatus === 'all_held',
    isBookable: effectiveStatus === 'open',
    endAtIso: raw.endsAt,
    holdDurationSeconds: raw.holdDurationSeconds,
    maxSeatsPerOrder: raw.maxSeatsPerOrder,
    backendSource: 'huy',
    soldSeedOffset: matchedDemo?.soldSeedOffset ?? 0,
    accentColor: matchedDemo?.accentColor ?? '#E8B951',
    artistInitials: matchedDemo?.artistInitials || initials || 'MM',
    genre: matchedDemo?.genre ?? 'Live Music Tam Đảo',
    description:
      raw.description ||
      matchedDemo?.description ||
      'Đêm nhạc ngoài trời tại Mơ Màng Coffee & Show Tam Đảo. Giá vé đã bao gồm 01 đồ uống.',
  };
}

function mapHuyOrderStatusToPaymentStatus(status: HuyOrderStatus): BookingOrder['paymentStatus'] {
  switch (status) {
    case 'PAID':
    case 'REFUND_PENDING':
    case 'PARTIALLY_REFUNDED':
    case 'REFUNDED':
      return 'paid';
    case 'CANCELLED':
      return 'cancelled';
    case 'EXPIRED':
      return 'expired';
    default:
      return 'pending';
  }
}

function mapHuyTicketStatus(status: string): IssuedTicket['status'] {
  const norm = status.toUpperCase();
  if (norm === 'CHECKED_IN') return 'checked_in';
  if (norm === 'CANCELLED' || norm === 'REFUNDED' || norm === 'VOID' || norm === 'EXCHANGED') {
    return 'cancelled';
  }
  return 'valid';
}

function normalizeTier(tierName: string, seatCode: string): TicketTier {
  const upper = tierName.toUpperCase();
  if (upper.includes('VVIP')) return 'VVIP';
  if (upper.includes('VIP')) return 'VIP';
  if (upper.includes('ECONOMY')) return 'Economy';
  if (upper.includes('STANDARD')) return 'Standard';
  return SEATS_BY_ID[seatCode]?.tier ?? 'Standard';
}

export function mapHuyOrderToBookingOrder(
  order: HuyOrderSummary,
  items: HuyOrderItemSnapshot[],
  tickets?: HuyTicketDownloadLink[],
  extras?: {
    lookupToken?: string;
    orderA4DownloadUrl?: string | null;
    beverageVoucher?: HuyOrderBeverageVoucher | null;
    customerPhone?: string;
    customerEmail?: string;
  },
): BookingOrder {
  const itemBySeatCode = new Map(items.map((it) => [it.seatCodeSnapshot, it]));
  const seatIds = items.map((it) => it.seatCodeSnapshot);
  const savedMeta = getSavedHuyOrderMeta(order.orderNumber);

  const mappedTickets: IssuedTicket[] | undefined =
    tickets && tickets.length > 0
      ? tickets.map((t) => {
          const item = itemBySeatCode.get(t.seatCode);
          return {
            ticketId: t.ticketId,
            ticketCode: t.ticketCode,
            beverageCode: getTicketBeverageCode(t.ticketCode),
            orderCode: order.orderNumber,
            showId: order.showId,
            seatId: t.seatCode,
            zoneLabel: t.zoneLabel,
            tier: normalizeTier(t.tierName, t.seatCode),
            price: item?.netPriceVnd ?? 0,
            admitCount: t.admitCount,
            beverageTotal: typeof t.beverageTotal === 'number' ? t.beverageTotal : 1,
            beverageRemaining:
              typeof t.beverageRemaining === 'number'
                ? t.beverageRemaining
                : typeof t.beverageTotal === 'number'
                  ? t.beverageTotal
                  : 1,
            beverageRedeemed:
              typeof t.beverageTotal === 'number' && typeof t.beverageRemaining === 'number'
                ? Math.max(0, t.beverageTotal - t.beverageRemaining)
                : 0,
            pdfUrl: t.pdfUrl,
            pngUrl: t.pngUrl,
            k80Url: t.k80Url,
            customerName: order.guestName,
            customerPhone: extras?.customerPhone || savedMeta?.customerPhone || order.guestPhoneMasked || '',
            customerEmail: extras?.customerEmail || savedMeta?.customerEmail || order.guestEmailMasked || '',
            qrPayload: t.ticketCode,
            qrSignature: 'huy-hmac',
            status: mapHuyTicketStatus(t.status),
            rawStatus: t.status,
            checkedInAt: null,
            checkedInByName: null,
            checkedInDevice: null,
            gateName: null,
            createdAt: order.createdAt,
          };
        })
      : undefined;

  const lookupToken = extras?.lookupToken || savedMeta?.lookupToken;

  let beverageVoucher: OrderBeverageVoucher | null = extras?.beverageVoucher
    ? {
        orderId: extras.beverageVoucher.orderId,
        orderNumber: extras.beverageVoucher.orderNumber,
        voucherCode: extras.beverageVoucher.voucherCode,
        scanToken: extras.beverageVoucher.scanToken ?? null,
        totalQuantity: extras.beverageVoucher.totalQuantity,
        redeemedQuantity: extras.beverageVoucher.redeemedQuantity,
        remainingQuantity: extras.beverageVoucher.remainingQuantity,
        status: extras.beverageVoucher.status,
        redeemedAt: extras.beverageVoucher.redeemedAt,
        redeemedCounter: extras.beverageVoucher.redeemedCounter,
        seatCount:
          extras.beverageVoucher.seatCount ??
          extras.beverageVoucher.seatCodes?.length ??
          mappedTickets?.filter((t) => t.status !== 'cancelled').length ??
          seatIds.length,
        seatCodes: extras.beverageVoucher.seatCodes ?? seatIds,
        pdfUrl: extras.beverageVoucher.pdfUrl ?? null,
        k80Url: extras.beverageVoucher.k80Url ?? null,
      }
    : null;

  // Backward-compatibility synthesis when paid tickets exist on a pre-upgrade API response
  if (!beverageVoucher && mappedTickets && mappedTickets.length > 0) {
    const activeTickets = mappedTickets.filter((t) => t.status !== 'cancelled');
    const totalDrinks = activeTickets.reduce((sum, t) => sum + (t.beverageTotal ?? 1), 0);
    const remainingDrinks = activeTickets.reduce((sum, t) => sum + (t.beverageRemaining ?? 1), 0);
    const redeemedDrinks = Math.max(0, totalDrinks - remainingDrinks);
    if (totalDrinks > 0) {
      beverageVoucher = {
        orderId: order.id,
        orderNumber: order.orderNumber,
        voucherCode: getOrderBeverageCode(order.orderNumber),
        scanToken: null,
        totalQuantity: totalDrinks,
        redeemedQuantity: redeemedDrinks,
        remainingQuantity: remainingDrinks,
        status:
          order.status === 'CANCELLED'
            ? 'CANCELLED'
            : order.status === 'REFUNDED'
              ? 'REFUNDED'
              : remainingDrinks <= 0
                ? 'REDEEMED'
                : 'ACTIVE',
        redeemedAt: null,
        redeemedCounter: null,
        seatCount: activeTickets.length,
        seatCodes: activeTickets.map((t) => t.seatId),
        pdfUrl: null,
        k80Url: null,
      };
    }
  }

  return {
    orderCode: order.orderNumber,
    viewToken: lookupToken,
    lookupToken,
    orderA4DownloadUrl: extras?.orderA4DownloadUrl ?? null,
    backendSource: 'huy',
    showId: order.showId,
    showTitle: order.showTitle,
    showDateLabel: formatViDateLabel(order.showStartsAt),
    showTimeLabel: '20:00 – 22:30',
    seatIds,
    customerName: order.guestName,
    customerPhone: extras?.customerPhone || savedMeta?.customerPhone || order.guestPhoneMasked || '',
    customerEmail: extras?.customerEmail || savedMeta?.customerEmail || order.guestEmailMasked || '',
    voucherCode: order.promotionCodeSnapshot ?? null,
    subtotal: order.subtotalVnd,
    discount: order.discountVnd,
    vatVnd: order.vatVnd ?? 0,
    total: order.totalVnd,
    paymentStatus: mapHuyOrderStatusToPaymentStatus(order.status),
    paymentMethod: 'payos',
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt,
    isDemoOrder: false,
    qrPayload: mappedTickets?.[0]?.ticketCode || order.orderNumber,
    tickets: mappedTickets,
    beverageVoucher,
  };
}

// =============================================================================
// Step 1–11 API Operations
// =============================================================================

/** Step 1: GET /api/v1/shows */
export async function huyGetShows(): Promise<ShowEvent[]> {
  const rawShows = await huyRequest<HuyShowSummary[]>('/shows');
  return rawShows.map((s) => mapHuyShowToShowEvent(s));
}

/** Step 2a: GET /api/v1/shows/:showId/seat-map — populates UUID <-> seatCode registry */
export async function huyGetSeatMap(showId: string): Promise<{
  showId: string;
  statuses: Record<string, SeatStatus>;
  overrides: SeatOverrideRecord[];
  tierPrices?: Partial<Record<TicketTier, number>>;
  activeTiers?: TicketTier[];
  tierColors?: Partial<Record<TicketTier, string>>;
}> {
  const payload = await huyRequest<HuySeatMapPayload>(`/shows/${encodeURIComponent(showId)}/seat-map`);
  const reg = getOrCreateRegistry(showId);

  const configuredTiers: TicketTier[] = [];
  const liveTierPrices: Partial<Record<TicketTier, number>> = {};
  const liveTierColors: Partial<Record<TicketTier, string>> = {};
  for (const t of payload.tiers ?? []) {
    const p = Number(t.priceVnd);
    reg.baseTierPrices[t.code] = p;
    liveTierPrices[t.code] = p;
    if (typeof t.colorHex === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(t.colorHex.trim())) {
      liveTierColors[t.code] = t.colorHex.trim();
    }
    if (!configuredTiers.includes(t.code)) {
      configuredTiers.push(t.code);
    }
  }
  reg.activeTiers =
    configuredTiers.length > 0
      ? ALL_TICKET_TIERS.filter((code) => configuredTiers.includes(code))
      : ALL_TICKET_TIERS;
  for (const z of payload.zones ?? []) {
    reg.zoneIdByLabel.set(z.label, z.id);
    reg.zoneIdByLabel.set(z.code, z.id);
  }

  const statuses: Record<string, SeatStatus> = {};
  const overrides: SeatOverrideRecord[] = [];
  const activeTierKeys = reg.activeTiers.length > 0 ? reg.activeTiers : ALL_TICKET_TIERS;

  for (const s of payload.seats ?? []) {
    const tierCode = s.tierCode ?? s.defaultTier;
    const basePrice = reg.baseTierPrices[tierCode] ?? 0;
    const priceVnd = typeof s.priceVnd === 'number' ? s.priceVnd : basePrice;

    reg.seatCodeToUuid.set(s.seatCode, s.id);
    reg.uuidToSeatCode.set(s.id, s.seatCode);
    reg.metaBySeatCode.set(s.seatCode, {
      seatId: s.id,
      showSeatId: s.showSeatId ?? s.id,
      seatCode: s.seatCode,
      tierCode,
      priceVnd,
      capacity: s.capacity ?? 1,
    });

    statuses[s.seatCode] = mapHuySeatStatus(s.status);

    const localSeat = SEATS_BY_ID[s.seatCode];
    const expectedPresetTier = localSeat
      ? resolveOfficialTamDaoTier(localSeat, activeTierKeys)
      : s.defaultTier;
    const hasTierOverride = tierCode !== expectedPresetTier;
    const hasPriceOverride = priceVnd > 0 && basePrice > 0 && priceVnd !== basePrice;
    if (s.status === 'BLOCKED' || hasTierOverride || hasPriceOverride) {
      overrides.push({
        seat_id: s.seatCode,
        status: s.status === 'BLOCKED' ? 'unavailable' : 'available',
        tier_override: hasTierOverride ? tierCode : null,
        price_override: hasPriceOverride ? priceVnd : null,
      });
    }
  }

  return {
    showId,
    statuses,
    overrides,
    ...(Object.keys(liveTierPrices).length > 0 ? { tierPrices: liveTierPrices } : {}),
    ...(configuredTiers.length > 0 ? { activeTiers: reg.activeTiers } : {}),
    ...(Object.keys(liveTierColors).length > 0 ? { tierColors: liveTierColors } : {}),
  };
}

/** Step 2b: GET /api/v1/shows/:showId/seats — lightweight resync after reconnect */
export async function huyGetSeatStatuses(showId: string): Promise<{
  showId: string;
  statuses: Record<string, SeatStatus>;
  overrides: SeatOverrideRecord[];
}> {
  const reg = seatRegistryByShow.get(showId);
  if (!reg || reg.seatCodeToUuid.size === 0) {
    return huyGetSeatMap(showId);
  }

  const payload = await huyRequest<HuySeatStatusesPayload>(`/shows/${encodeURIComponent(showId)}/seats`);
  const statuses: Record<string, SeatStatus> = {};
  const overrides: SeatOverrideRecord[] = [];
  const activeTierKeys = reg.activeTiers.length > 0 ? reg.activeTiers : ALL_TICKET_TIERS;

  for (const entry of Object.values(payload.statuses ?? {})) {
    reg.seatCodeToUuid.set(entry.seatCode, entry.seatId);
    reg.uuidToSeatCode.set(entry.seatId, entry.seatCode);
    const prevMeta = reg.metaBySeatCode.get(entry.seatCode);
    reg.metaBySeatCode.set(entry.seatCode, {
      seatId: entry.seatId,
      showSeatId: entry.showSeatId,
      seatCode: entry.seatCode,
      tierCode: entry.tierCode,
      priceVnd: entry.priceVnd,
      capacity: prevMeta?.capacity ?? 1,
    });
    statuses[entry.seatCode] = mapHuySeatStatus(entry.status);

    const localSeat = SEATS_BY_ID[entry.seatCode];
    const expectedPresetTier = localSeat
      ? resolveOfficialTamDaoTier(localSeat, activeTierKeys)
      : entry.tierCode;
    const basePrice = reg.baseTierPrices[entry.tierCode] ?? 0;
    const hasTierOverride = entry.tierCode !== expectedPresetTier;
    const hasPriceOverride = entry.priceVnd > 0 && basePrice > 0 && entry.priceVnd !== basePrice;
    if (entry.status === 'BLOCKED' || hasTierOverride || hasPriceOverride) {
      overrides.push({
        seat_id: entry.seatCode,
        status: entry.status === 'BLOCKED' ? 'unavailable' : 'available',
        tier_override: hasTierOverride ? entry.tierCode : null,
        price_override: hasPriceOverride ? entry.priceVnd : null,
      });
    }
  }

  return { showId, statuses, overrides };
}

/** Step 2c: GET /api/v1/shows/:showId/suggest-seats */
export async function huySuggestSeats(
  showId: string,
  params: { count: number; tier?: TicketTier; zoneLabel?: string },
): Promise<string[] | null> {
  const reg = seatRegistryByShow.get(showId);
  const qs = new URLSearchParams({ count: String(params.count) });
  if (params.tier) qs.set('tier', params.tier);
  if (params.zoneLabel && reg?.zoneIdByLabel.has(params.zoneLabel)) {
    qs.set('zoneId', reg.zoneIdByLabel.get(params.zoneLabel)!);
  }
  const res = await huyRequest<HuySuggestSeatsResponse>(
    `/shows/${encodeURIComponent(showId)}/suggest-seats?${qs.toString()}`,
  );
  const best = res.suggestions?.[0];
  return best && best.seatCodes.length > 0 ? best.seatCodes : null;
}

/** Step 4: GET /api/v1/shows/:showId/holds/current */
export async function huyGetCurrentHold(showId: string): Promise<{
  holdId: string;
  seatCodes: string[];
  expiresAt: number;
  tabVersion: number;
} | null> {
  const sessionId = getHuySessionId();
  const hold = await huyRequest<HuyHoldResponse | null>(
    `/shows/${encodeURIComponent(showId)}/holds/current?sessionId=${encodeURIComponent(sessionId)}`,
  );
  updateTrackedHoldFromResponse(showId, hold);
  if (!hold || hold.status !== 'ACTIVE' || hold.seats.length === 0) return null;
  return {
    holdId: hold.holdId,
    seatCodes: hold.seats.map((s) => s.seatCode),
    expiresAt: Date.parse(hold.expiresAt) || Date.now() + hold.remainingSeconds * 1000,
    tabVersion: hold.tabVersion,
  };
}

async function ensureSeatRegistryLoaded(showId: string): Promise<ShowSeatRegistry> {
  const existing = seatRegistryByShow.get(showId);
  if (existing && existing.seatCodeToUuid.size > 0) return existing;
  await huyGetSeatMap(showId);
  return getOrCreateRegistry(showId);
}

/** Step 5a: POST /api/v1/shows/:showId/holds with expectedTabVersion & conflict translation */
export async function huyHoldSeats(
  showId: string,
  seatCodes: string[],
  retryCount = 0,
): Promise<{
  ok: boolean;
  holdId?: string;
  heldSeats?: string[];
  expiresAt?: number;
  tabVersion?: number;
  conflictSeats?: string[];
  tabVersionConflict?: boolean;
  syncedHold?: { seatCodes: string[]; expiresAt: number | null; tabVersion: number };
  error?: string;
}> {
  const reg = await ensureSeatRegistryLoaded(showId);
  const seatIds: string[] = [];
  for (const code of seatCodes) {
    const uuid = reg.seatCodeToUuid.get(code);
    if (!uuid) {
      return { ok: false, error: `Không tìm thấy mã ghế ${code} trên máy chủ suất diễn.` };
    }
    seatIds.push(uuid);
  }

  const sessionId = getHuySessionId();
  const tracked = getTrackedHold(showId);

  try {
    const res = await huyRequest<HuyHoldResponse>(`/shows/${encodeURIComponent(showId)}/holds`, {
      method: 'POST',
      body: JSON.stringify({
        seatIds,
        sessionId,
        expectedTabVersion: tracked.tabVersion,
      }),
    });
    updateTrackedHoldFromResponse(showId, res);
    return {
      ok: true,
      holdId: res.holdId,
      heldSeats: res.seats.map((s) => s.seatCode),
      expiresAt: Date.parse(res.expiresAt) || Date.now() + res.remainingSeconds * 1000,
      tabVersion: res.tabVersion,
    };
  } catch (err) {
    if (err instanceof HuyApiError) {
      if (err.code === 'SEAT_CONFLICT') {
        const conflictCodes = (err.conflictSeats ?? []).map(
          (id) => reg.uuidToSeatCode.get(id) ?? id,
        );
        return {
          ok: false,
          conflictSeats: conflictCodes,
          error:
            conflictCodes.length > 0
              ? `Ghế vừa có khách khác giữ/mua: ${conflictCodes.join(', ')}`
              : err.message,
        };
      }
      if (err.code === 'TAB_VERSION_CONFLICT') {
        const synced = await huyGetCurrentHold(showId).catch(() => null);
        if (retryCount < 1 && synced === null && err.currentTabVersion === 0) {
          holdTrackerByShow.set(showId, {
            holdId: null,
            tabVersion: 0,
            expiresAt: null,
            seatCodes: [],
          });
          return huyHoldSeats(showId, seatCodes, retryCount + 1);
        }
        return {
          ok: false,
          tabVersionConflict: true,
          syncedHold: synced
            ? { seatCodes: synced.seatCodes, expiresAt: synced.expiresAt, tabVersion: synced.tabVersion }
            : { seatCodes: [], expiresAt: null, tabVersion: err.currentTabVersion ?? 0 },
          error: 'Giỏ ghế vừa thay đổi ở một tab khác — đã tự động đồng bộ lại.',
        };
      }
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'Không thể kết nối máy chủ để giữ ghế.' };
  }
}

/** Step 5b: DELETE /api/v1/shows/:showId/holds/seats */
export async function huyReleaseSeats(showId: string, seatCodes: string[]): Promise<void> {
  if (seatCodes.length === 0) return;
  const tracked = getTrackedHold(showId);
  if (!tracked.holdId) return;
  const reg = seatRegistryByShow.get(showId);
  const seatIds = seatCodes
    .map((code) => reg?.seatCodeToUuid.get(code))
    .filter((id): id is string => Boolean(id));
  if (seatIds.length === 0) return;

  try {
    const res = await huyRequest<HuyHoldResponse | { releasedAll: true; tabVersion: number }>(
      `/shows/${encodeURIComponent(showId)}/holds/seats`,
      {
        method: 'DELETE',
        body: JSON.stringify({
          seatIds,
          sessionId: getHuySessionId(),
          expectedTabVersion: tracked.tabVersion,
        }),
      },
    );
    if ('releasedAll' in res && res.releasedAll) {
      holdTrackerByShow.set(showId, {
        holdId: null,
        tabVersion: 0,
        expiresAt: null,
        seatCodes: [],
      });
    } else {
      updateTrackedHoldFromResponse(showId, res as HuyHoldResponse);
    }
  } catch (err) {
    if (err instanceof HuyApiError && err.code === 'TAB_VERSION_CONFLICT') {
      await huyGetCurrentHold(showId).catch(() => null);
    }
  }
}

/** Step 5c: DELETE /api/v1/shows/:showId/holds */
export async function huyReleaseAllHold(showId: string): Promise<void> {
  const tracked = getTrackedHold(showId);
  if (!tracked.holdId) return;
  try {
    await huyRequest<{ releasedAll: true; tabVersion: number }>(
      `/shows/${encodeURIComponent(showId)}/holds`,
      {
        method: 'DELETE',
        body: JSON.stringify({
          sessionId: getHuySessionId(),
          expectedTabVersion: tracked.tabVersion,
        }),
      },
    );
  } catch {
    // ignore if already expired/released
  } finally {
    holdTrackerByShow.set(showId, {
      holdId: null,
      tabVersion: 0,
      expiresAt: null,
      seatCodes: [],
    });
  }
}

/** Step 6: POST /api/v1/promotions/validate */
export async function huyValidatePromotion(params: {
  showId: string;
  seatCodes: string[];
  code: string;
}): Promise<{
  ok: boolean;
  valid?: boolean;
  voucherCode?: string;
  voucherLabel?: string;
  subtotal?: number;
  promoDiscount?: number;
  partnerDiscount?: HuyPartnerDiscountSummary | null;
  discount?: number;
  vatVnd?: number;
  vatRatePercent?: number;
  total?: number;
  error?: string;
}> {
  const reg = await ensureSeatRegistryLoaded(params.showId);
  const seats = params.seatCodes
    .map((code) => {
      const meta = reg.metaBySeatCode.get(code);
      if (!meta) return null;
      return {
        seatId: meta.seatId,
        tierCode: meta.tierCode,
        priceVnd: meta.priceVnd,
      };
    })
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  if (seats.length === 0) {
    return { ok: false, error: 'Chưa có ghế hợp lệ để áp mã ưu đãi.' };
  }

  try {
    const res = await huyRequest<HuyPromotionValidateResponse>('/promotions/validate', {
      method: 'POST',
      attachSellerAuth: true,
      body: JSON.stringify({
        showId: params.showId,
        code: params.code.trim().toUpperCase(),
        seats,
      }),
    });
    if (!res.valid) {
      return {
        ok: true,
        valid: false,
        subtotal: res.subtotalVnd,
        promoDiscount: 0,
        partnerDiscount: res.partnerDiscount ?? null,
        discount: res.discountVnd,
        vatVnd: res.vatVnd ?? 0,
        vatRatePercent: res.vatRatePercent ?? 0,
        total: res.totalVnd,
        error: res.message,
      };
    }
    const partnerDiscountAmt = res.partnerDiscount?.discountVnd ?? res.partnerDiscountVnd ?? 0;
    const promoDiscountAmt =
      res.promoDiscountVnd ?? Math.max(0, res.discountVnd - partnerDiscountAmt);
    return {
      ok: true,
      valid: true,
      voucherCode: res.code,
      voucherLabel:
        res.discountType === 'PERCENT' && res.discountValue
          ? `Giảm ${res.discountValue}%`
          : res.discountValue
            ? `Giảm ${res.discountValue.toLocaleString('vi-VN')}đ`
            : res.message,
      subtotal: res.subtotalVnd,
      promoDiscount: promoDiscountAmt,
      partnerDiscount: res.partnerDiscount ?? null,
      discount: res.discountVnd,
      vatVnd: res.vatVnd ?? 0,
      vatRatePercent: res.vatRatePercent ?? 0,
      total: res.totalVnd,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không kiểm tra được mã khuyến mãi.',
    };
  }
}

/** Step 6b: POST /api/v1/promotions/auto-apply — automatically selects best eligible bulk/group promo & logged-in CTV/The Q chiết khấu */
export async function huyAutoApplyPromotion(params: {
  showId: string;
  seatCodes: string[];
}): Promise<{
  ok: boolean;
  matched: boolean;
  voucherCode?: string;
  voucherLabel?: string;
  minSeats?: number | null;
  subtotal?: number;
  promoDiscount?: number;
  partnerDiscount?: HuyPartnerDiscountSummary | null;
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
}> {
  const reg = await ensureSeatRegistryLoaded(params.showId);
  const seats = params.seatCodes
    .map((code) => {
      const meta = reg.metaBySeatCode.get(code);
      if (!meta) return null;
      return {
        seatId: meta.seatId,
        tierCode: meta.tierCode,
        priceVnd: meta.priceVnd,
      };
    })
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  if (seats.length === 0) {
    return { ok: true, matched: false };
  }

  try {
    const res = await huyRequest<HuyPromotionAutoApplyResponse>('/promotions/auto-apply', {
      method: 'POST',
      attachSellerAuth: true,
      body: JSON.stringify({
        showId: params.showId,
        seats,
      }),
    });
    if (!res.matched || !res.promotion) {
      const hint = res.upcomingHint;
      const hintDiscountText = hint
        ? hint.discountType === 'PERCENT'
          ? `giảm ${hint.discountValue}%`
          : `giảm ${hint.discountValue.toLocaleString('vi-VN')}đ`
        : '';
      return {
        ok: true,
        matched: false,
        partnerDiscount: res.partnerDiscount ?? null,
        subtotal: res.subtotalVnd,
        promoDiscount: res.promoDiscountVnd ?? 0,
        discount: res.discountVnd ?? res.partnerDiscount?.discountVnd ?? 0,
        vatVnd: res.vatVnd ?? 0,
        vatRatePercent: res.vatRatePercent ?? 0,
        total: res.totalVnd,
        upcomingHint: hint
          ? {
              ...hint,
              message: `Chọn thêm ${hint.remainingSeats} vé nữa (đủ ${hint.minSeats} vé) để tự động ${hintDiscountText} (${hint.code})!`,
            }
          : null,
      };
    }
    const promo = res.promotion;
    const defaultLabel =
      promo.discountType === 'PERCENT' && promo.discountValue
        ? `Giảm ${promo.discountValue}%${promo.minSeats ? ` (từ ${promo.minSeats} vé)` : ''}`
        : promo.discountValue
          ? `Giảm ${promo.discountValue.toLocaleString('vi-VN')}đ${promo.minSeats ? ` (từ ${promo.minSeats} vé)` : ''}`
          : promo.message;
    const partnerDiscount = res.partnerDiscount ?? promo.partnerDiscount ?? null;
    const partnerDiscountAmt = partnerDiscount?.discountVnd ?? promo.partnerDiscountVnd ?? 0;
    const promoDiscountAmt =
      promo.promoDiscountVnd ?? Math.max(0, promo.discountVnd - partnerDiscountAmt);
    return {
      ok: true,
      matched: true,
      voucherCode: promo.code,
      voucherLabel: promo.name?.trim() || defaultLabel,
      minSeats: promo.minSeats ?? null,
      subtotal: promo.subtotalVnd,
      promoDiscount: promoDiscountAmt,
      partnerDiscount,
      discount: promo.discountVnd,
      vatVnd: promo.vatVnd ?? 0,
      vatRatePercent: promo.vatRatePercent ?? 0,
      total: promo.totalVnd,
      message: promo.message,
      upcomingHint: null,
    };
  } catch {
    return { ok: false, matched: false };
  }
}

/** Step 7 + Step 8: POST /api/v1/orders -> POST /api/v1/orders/:orderNumber/payments/payos */
export async function huyCreateOrderAndPayosPayment(payload: {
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
}> {
  try {
    // Ensure our hold on server matches selected seats cleanly
    let tracked = getTrackedHold(payload.showId);
    const sameSet =
      tracked.holdId &&
      tracked.seatCodes.length === payload.seatIds.length &&
      payload.seatIds.every((c) => tracked.seatCodes.includes(c));

    if (!sameSet) {
      const holdRes = await huyHoldSeats(payload.showId, payload.seatIds);
      if (!holdRes.ok || !holdRes.holdId) {
        return { ok: false, error: holdRes.error || 'Không thể giữ ghế trước khi tạo đơn hàng.' };
      }
      tracked = getTrackedHold(payload.showId);
    }

    if (!tracked.holdId) {
      return { ok: false, error: 'Phiên giữ ghế đã hết hạn, vui lòng chọn lại ghế.' };
    }

    const sessionId = getHuySessionId();
    const idempotencyKey = generateIdempotencyKey();

    // Step 7: Create Guest Checkout Order (attach logged-in CTV / Đại Lý The Q JWT automatically so chiết khấu is auto-deducted!)
    const created = await huyRequest<HuyCreateOrderResponse>('/orders', {
      method: 'POST',
      attachSellerAuth: true,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        showId: payload.showId,
        holdId: tracked.holdId,
        sessionId,
        customer: {
          name: payload.customerName,
          phone: payload.customerPhone,
          email: payload.customerEmail,
        },
        ...(payload.voucherCode ? { promotionCode: payload.voucherCode } : {}),
        ...(payload.refCode ? { agencyCode: payload.refCode } : {}),
        idempotencyKey,
      }),
    });

    // Save one-time lookupToken immediately (FRONTEND-INTEGRATION.md §2 Step 7!)
    if (created.lookupToken) {
      saveHuyOrderToken({
        orderNumber: created.order.orderNumber,
        lookupToken: created.lookupToken,
        showId: created.order.showId,
        customerPhone: payload.customerPhone,
        customerEmail: payload.customerEmail,
        createdAt: created.order.createdAt,
      });
    }

    // Hold is now CONVERTED into the Order on server -> clear local hold tracker
    holdTrackerByShow.set(payload.showId, {
      holdId: null,
      tabVersion: 0,
      expiresAt: null,
      seatCodes: [],
    });

    const mappedOrder = mapHuyOrderToBookingOrder(created.order, created.items, undefined, {
      lookupToken: created.lookupToken,
      customerPhone: payload.customerPhone,
      customerEmail: payload.customerEmail,
    });

    // 0-VND or already-paid order: fetch tickets directly
    if (created.order.status === 'PAID' || created.order.totalVnd === 0) {
      const full = await huyLookupOrder({
        orderNumber: created.order.orderNumber,
        lookupToken: created.lookupToken,
      }).catch(() => null);
      return {
        ok: true,
        instantPaid: true,
        order: full?.order ?? mappedOrder,
        payment: null,
      };
    }

    // Step 8: Initialize PayOS VietQR payment link
    const origin =
      typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://momangshow.vn/';
    const returnUrl = `${origin}?order=${encodeURIComponent(created.order.orderNumber)}&return=1`;
    const cancelUrl = `${origin}?order=${encodeURIComponent(created.order.orderNumber)}&cancel=1`;

    const payos = await huyRequest<HuyPayosPaymentResponse>(
      `/orders/${encodeURIComponent(created.order.orderNumber)}/payments/payos`,
      {
        method: 'POST',
        body: JSON.stringify({
          sessionId,
          lookupToken: created.lookupToken,
          returnUrl,
          cancelUrl,
        }),
      },
    );

    // Render PayOS raw EMVCo QR string into a scannable high-contrast PNG data URL
    let qrImageUrl = '';
    if (payos.qrCode) {
      if (/^https?:\/\//i.test(payos.qrCode) || payos.qrCode.startsWith('data:image/')) {
        qrImageUrl = payos.qrCode;
      } else {
        try {
          const { default: QRCode } = await import('qrcode');
          qrImageUrl = await QRCode.toDataURL(payos.qrCode, {
            width: 520,
            margin: 1,
            errorCorrectionLevel: 'H',
            color: { dark: '#000000', light: '#FFFFFF' },
          });
        } catch {
          qrImageUrl = '';
        }
      }
    }

    const paymentInfo: PayOSPaymentInfo = {
      provider: 'payos',
      mode: payos.isMock ? 'sandbox' : 'live',
      allowSimulation: Boolean(payos.isMock),
      checkoutUrl: payos.checkoutUrl || '',
      qrCode: payos.qrCode || '',
      qrImageUrl,
      expiresAt: Date.parse(payos.expiredAt) || Date.now() + 600_000,
      bankInfo: {
        bin: payos.bin || '970422',
        bankName: resolveBankNameFromBin(payos.bin),
        accountNumber: payos.accountNumber || '',
        accountName: payos.accountName || 'MO MANG SHOW TAM DAO',
        transferContent: payos.description || `MM ${created.order.orderNumber}`,
        amount: payos.amountVnd,
      },
    };

    mappedOrder.payosOrderCode = payos.orderCode;

    return {
      ok: true,
      instantPaid: false,
      order: mappedOrder,
      payment: paymentInfo,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không thể tạo đơn đặt vé trên máy chủ.',
    };
  }
}

/** Step 9: GET /api/v1/orders/:orderNumber/status (+ auto-lookup full tickets when PAID!) */
export async function huyExpirePayosQr(
  orderNumber: string,
  lookupToken?: string,
): Promise<{
  ok: boolean;
  status?: 'PAID' | 'QR_EXPIRED' | 'STILL_ACTIVE' | 'CLOSED';
  seatReleaseAt?: string | null;
}> {
  try {
    const token = lookupToken || getSavedHuyOrderToken(orderNumber);
    const sessionId = getHuySessionId();
    const res = await huyRequest<{
      status: 'PAID' | 'QR_EXPIRED' | 'STILL_ACTIVE' | 'CLOSED';
      seatReleaseAt: string | null;
    }>(`/orders/${encodeURIComponent(orderNumber)}/payments/payos/expire-qr`, {
      method: 'POST',
      body: JSON.stringify({
        ...(token ? { lookupToken: token } : {}),
        ...(sessionId ? { sessionId } : {}),
      }),
    });
    return { ok: true, status: res.status, seatReleaseAt: res.seatReleaseAt };
  } catch {
    return { ok: false };
  }
}

export async function huyGetOrderStatus(
  orderNumber: string,
  lookupToken?: string,
): Promise<{
  ok: boolean;
  rawStatus?: HuyOrderStatus;
  ticketsReady?: boolean;
  order?: BookingOrder;
  error?: string;
}> {
  try {
    const token = lookupToken || getSavedHuyOrderToken(orderNumber);
    const sessionId = getHuySessionId();
    const qs = new URLSearchParams();
    if (token) qs.set('lookupToken', token);
    if (sessionId) qs.set('sessionId', sessionId);

    const st = await huyRequest<HuyOrderStatusResponse>(
      `/orders/${encodeURIComponent(orderNumber)}/status?${qs.toString()}`,
    );

    if (st.status === 'PAID') {
      const full = await huyLookupOrder({
        orderNumber,
        lookupToken: token,
      }).catch(() => null);
      if (full?.ok && full.order) {
        return {
          ok: true,
          rawStatus: st.status,
          ticketsReady: st.ticketsReady,
          order: full.order,
        };
      }
    }

    return {
      ok: true,
      rawStatus: st.status,
      ticketsReady: st.ticketsReady,
      order: {
        orderCode: st.orderNumber,
        viewToken: token,
        lookupToken: token,
        backendSource: 'huy',
        showId: getSavedHuyOrderMeta(orderNumber)?.showId ?? '',
        showTitle: '',
        showDateLabel: '',
        showTimeLabel: '',
        seatIds: [],
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        voucherCode: null,
        subtotal: st.totalVnd,
        discount: 0,
        total: st.totalVnd,
        paymentStatus: mapHuyOrderStatusToPaymentStatus(st.status),
        paidAt: st.paidAt,
        createdAt: st.serverTime,
        isDemoOrder: false,
        qrPayload: st.orderNumber,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không kiểm tra được trạng thái đơn hàng.',
    };
  }
}

/** Dev-only Mock Confirm (strictly rejected with 403 by Huy backend in production) */
export async function huyMockConfirmPayment(
  orderNumber: string,
  lookupToken?: string,
): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  try {
    await huyRequest<unknown>('/payments/mock-confirm', {
      method: 'POST',
      body: JSON.stringify({ orderNumber }),
    });
    const full = await huyLookupOrder({
      orderNumber,
      lookupToken: lookupToken || getSavedHuyOrderToken(orderNumber),
    });
    return full;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không thể xác nhận thanh toán sandbox.',
    };
  }
}

/** Step 10: POST /api/v1/orders/:orderNumber/cancel */
export async function huyCancelOrder(
  orderNumber: string,
  lookupToken?: string,
  reason = 'USER_CANCELLED_ON_WEB',
): Promise<{ ok: boolean; error?: string }> {
  try {
    const token = lookupToken || getSavedHuyOrderToken(orderNumber);
    await huyRequest<{ orderNumber: string; status: string }>(
      `/orders/${encodeURIComponent(orderNumber)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({
          sessionId: getHuySessionId(),
          ...(token ? { lookupToken: token } : {}),
          reason,
        }),
      },
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không thể hủy đơn hàng.',
    };
  }
}

/** Step 11a: POST /api/v1/orders/lookup */
export async function huyLookupOrder(params: {
  orderNumber: string;
  phoneOrEmail?: string;
  lookupToken?: string;
}): Promise<{ ok: boolean; order?: BookingOrder; error?: string }> {
  try {
    const token = params.lookupToken || (!params.phoneOrEmail ? getSavedHuyOrderToken(params.orderNumber) : undefined);
    const data = await huyRequest<HuyOrderLookupResponse>('/orders/lookup', {
      method: 'POST',
      body: JSON.stringify({
        orderNumber: params.orderNumber.trim().toUpperCase(),
        ...(params.phoneOrEmail ? { phoneOrEmail: params.phoneOrEmail.trim() } : {}),
        ...(token ? { lookupToken: token } : {}),
      }),
    });

    const mapped = mapHuyOrderToBookingOrder(data.order, data.items, data.tickets, {
      lookupToken: token,
      orderA4DownloadUrl: data.orderA4DownloadUrl,
      beverageVoucher: data.beverageVoucher ?? null,
      customerPhone: params.phoneOrEmail && !params.phoneOrEmail.includes('@') ? params.phoneOrEmail : undefined,
      customerEmail: params.phoneOrEmail && params.phoneOrEmail.includes('@') ? params.phoneOrEmail : undefined,
    });

    return { ok: true, order: mapped };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không tìm thấy đơn hàng hoặc thông tin xác thực không khớp.',
    };
  }
}

/** Step 11b: POST /api/v1/orders/:orderNumber/resend */
export async function huyResendOrderTickets(
  orderNumber: string,
  auth: { phoneOrEmail?: string; lookupToken?: string },
): Promise<{ ok: boolean; data?: HuyGuestResendResponse; error?: string }> {
  try {
    const token = auth.lookupToken || (!auth.phoneOrEmail ? getSavedHuyOrderToken(orderNumber) : undefined);
    const data = await huyRequest<HuyGuestResendResponse>(
      `/orders/${encodeURIComponent(orderNumber)}/resend`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...(auth.phoneOrEmail ? { phoneOrEmail: auth.phoneOrEmail.trim() } : {}),
          ...(token ? { lookupToken: token } : {}),
        }),
      },
    );
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Không thể gửi lại email vé điện tử.',
    };
  }
}

/** Section 3: POST /api/v1/consent */
export async function huySubmitConsent(input: {
  analyticsConsent: boolean;
  marketingConsent: boolean;
}): Promise<void> {
  if (!isHuyBackendActive()) return;
  try {
    await huyRequest('/consent', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: getHuySessionId(),
        analyticsConsent: input.analyticsConsent,
        marketingConsent: input.marketingConsent,
      }),
    });
  } catch {
    // non-blocking analytics consent
  }
}

export interface SupportWidgetConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  hotlines: string[];
  messengerUrl: string;
  messengerLabel: string;
  zalo1Url: string;
  zalo1Label: string;
  zalo2Url: string;
  zalo2Label: string;
  updatedAt?: string | null;
}

export const DEFAULT_SUPPORT_WIDGET_CONFIG: SupportWidgetConfig = {
  enabled: true,
  title: 'Cần hỗ trợ? Liên hệ với chúng tôi!',
  subtitle: 'Mơ Màng Show luôn sẵn sàng hỗ trợ!',
  hotlines: ['092 900 9999', '096 331 0889'],
  messengerUrl: 'https://m.me/momangshowtamdao',
  messengerLabel: 'Hỗ trợ nhanh qua Messenger',
  zalo1Url: 'https://zalo.me/0929009999',
  zalo1Label: 'Hỗ trợ nhanh qua Zalo 1',
  zalo2Url: '',
  zalo2Label: 'Hỗ trợ nhanh qua Zalo 2',
  updatedAt: null,
};

/** Public GET /api/v1/settings/support-widget/public — live Admin-configurable CSKH floating widget */
export async function huyFetchSupportWidgetConfig(): Promise<SupportWidgetConfig | null> {
  if (!isHuyBackendActive()) return null;
  try {
    const data = await huyRequest<Partial<SupportWidgetConfig>>('/settings/support-widget/public', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!data || typeof data !== 'object') return null;
    return {
      enabled: typeof data.enabled === 'boolean' ? data.enabled : DEFAULT_SUPPORT_WIDGET_CONFIG.enabled,
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : DEFAULT_SUPPORT_WIDGET_CONFIG.title,
      subtitle:
        typeof data.subtitle === 'string' && data.subtitle.trim()
          ? data.subtitle.trim()
          : DEFAULT_SUPPORT_WIDGET_CONFIG.subtitle,
      hotlines: Array.isArray(data.hotlines)
        ? data.hotlines.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : DEFAULT_SUPPORT_WIDGET_CONFIG.hotlines,
      messengerUrl: typeof data.messengerUrl === 'string' ? data.messengerUrl.trim() : '',
      messengerLabel:
        typeof data.messengerLabel === 'string' && data.messengerLabel.trim()
          ? data.messengerLabel.trim()
          : DEFAULT_SUPPORT_WIDGET_CONFIG.messengerLabel,
      zalo1Url: typeof data.zalo1Url === 'string' ? data.zalo1Url.trim() : '',
      zalo1Label:
        typeof data.zalo1Label === 'string' && data.zalo1Label.trim()
          ? data.zalo1Label.trim()
          : DEFAULT_SUPPORT_WIDGET_CONFIG.zalo1Label,
      zalo2Url: typeof data.zalo2Url === 'string' ? data.zalo2Url.trim() : '',
      zalo2Label:
        typeof data.zalo2Label === 'string' && data.zalo2Label.trim()
          ? data.zalo2Label.trim()
          : DEFAULT_SUPPORT_WIDGET_CONFIG.zalo2Label,
      updatedAt: data.updatedAt ?? null,
    };
  } catch {
    return null;
  }
}
