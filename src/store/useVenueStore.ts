import { create } from 'zustand';
import { CAMERA_PRESETS, EXTRA_CAMERA_VIEWS } from '@/config/cameraPresets';
import { VENUE_CONFIG, VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  confirmDemoOrderApi,
  fetchLiveShows,
  fetchShowSeatStates,
  getHuyAdminUrl,
  isHuyBackendActive,
  lookupReferralSeller,
  recoverActiveSeatHold,
  releaseAllSeatHolds,
  releaseSeatHold,
  requestSeatHold,
  suggestAdjacentSeatsApi,
} from '@/services/bookingApi';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import { getOrderBeverageCode, getTicketBeverageCode } from '@/utils/code128';
import { EMPTY_UPCOMING_SHOW, filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
import { extractShowSlugFromLocation, findShowBySlugOrId } from '@/utils/showUrl';
import type {
  BookingOrder,
  CameraMode,
  GraphicsQuality,
  IssuedTicket,
  LightingMood,
  NavSection,
  PayOSPaymentInfo,
  RenderViewMode,
  SeatOverrideRecord,
  SeatStatus,
  ShowEvent,
  TicketTier,
} from '@/types/venue';

const ORDERS_STORAGE_KEY = 'momang_demo_orders_v2';
const PENDING_PAYOS_KEY = 'momang_pending_payos_v1';

export interface PendingCheckoutState {
  order: BookingOrder;
  payment: PayOSPaymentInfo;
}

function loadSavedOrders(): BookingOrder[] {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPendingCheckout(): PendingCheckoutState | null {
  try {
    const raw = sessionStorage.getItem(PENDING_PAYOS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckoutState;
    if (!parsed?.order?.orderCode || !parsed?.payment?.expiresAt) return null;
    if (parsed.payment.expiresAt <= Date.now()) {
      sessionStorage.removeItem(PENDING_PAYOS_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistPendingCheckout(val: PendingCheckoutState | null): void {
  try {
    if (!val) sessionStorage.removeItem(PENDING_PAYOS_KEY);
    else sessionStorage.setItem(PENDING_PAYOS_KEY, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

function detectInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'HIGH';
  const isMobileScreen = window.innerWidth < 820;
  if (isMobileScreen) return 'MOBILE';
  // Default Desktop to crisp HIGH (1x-1.5x DPR, 1024px baked shadows, 2x MSAA + SMAA HIGH)
  // for fast startup & 60 FPS on everyday laptops; dedicated-GPU users can enable ULTRA in 1 click.
  return 'HIGH';
}

export interface CameraRequest {
  seq: number;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
  instant?: boolean;
}

interface VenueState {
  // Navigation & UI panels
  activeNav: NavSection;
  sidebarTab: 'map' | 'list';
  isMapPanelOpen: boolean;
  isShowDropdownOpen: boolean;
  hasPickedShow: boolean;
  isMobileDrawerOpen: boolean;
  mobileViewMode: '2d' | '3d';
  isZenFullscreen: boolean;
  showZoneLabels: boolean;
  showPerformanceStats: boolean;
  toastMessage: string | null;

  // 3D Visual Settings
  lightingMood: LightingMood;
  renderViewMode: RenderViewMode;
  graphicsQuality: GraphicsQuality;
  webglFailed: boolean;
  sceneLoaded: boolean;
  wave2Ready: boolean;
  sceneLoadProgress: number;

  // Camera & Interaction
  cameraMode: CameraMode;
  activePresetId: string;
  cameraRequest: CameraRequest;
  zoomStepRequest: { seq: number; delta: number };
  tourStopIndex: number;

  // Show & Seat Data
  shows: ShowEvent[];
  selectedShowId: string;
  activeRefCode: string | null;
  activeRefSeller: { fullName: string; role: string; refCode: string } | null;
  seatStatusesByShow: Record<string, Record<string, SeatStatus>>;
  seatOverridesByShow: Record<string, Record<string, SeatOverrideRecord>>;
  activeSeatId: string | null;
  hoveredSeatId: string | null;
  hoveredZoneId: string | null;
  cartSeatIds: string[];
  holdExpiresAt: number | null;
  backendConnected: boolean;

  // Filters & Search
  filterZone: string;
  filterTier: TicketTier | 'ALL';
  onlyAvailable: boolean;
  searchQuery: string;

  // Seat Comparison
  isCompareOpen: boolean;
  compareSeatA: string;
  compareSeatB: string;

  // Booking & Orders
  isBookingModalOpen: boolean;
  isSellerPortalOpen: boolean;
  pendingCheckout: PendingCheckoutState | null;
  appliedVoucher: string | null;
  appliedVoucherInfo: {
    code: string;
    label: string;
    discount: number;
    total: number;
    vatVnd?: number;
    vatRatePercent?: number;
    autoApplied?: boolean;
  } | null;
  orders: BookingOrder[];

  // Actions
  setActiveNav: (nav: NavSection) => void;
  setSidebarTab: (tab: 'map' | 'list') => void;
  setMapPanelOpen: (open: boolean) => void;
  toggleMapPanel: () => void;
  setShowDropdownOpen: (open: boolean) => void;
  setHasPickedShow: (val: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setSellerPortalOpen: (open: boolean) => void;
  applySellerReferral: (code: string, fullName: string, roleLabel: string) => void;
  clearSellerReferral: () => void;
  setMobileViewMode: (mode: '2d' | '3d') => void;
  setZenFullscreen: (val: boolean) => void;
  toggleZoneLabels: () => void;
  setToast: (msg: string | null) => void;

  setLightingMood: (mood: LightingMood) => void;
  setRenderViewMode: (mode: RenderViewMode) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  setWebglFailed: (failed: boolean) => void;
  setSceneLoaded: (loaded: boolean) => void;
  setWave2Ready: (ready: boolean) => void;
  setSceneLoadProgress: (pct: number) => void;

  setCameraMode: (mode: CameraMode) => void;
  goToPreset: (presetId: string) => void;
  goToExtraView: (key: 'top-down' | 'from-stage' | 'bar-walkway') => void;
  resetCamera: () => void;
  nudgeZoom: (delta: number) => void;
  setTourStopIndex: (idx: number) => void;

  selectShow: (showId: string) => void;
  refreshShowsFromServer: (options?: { forceResyncSelectedShow?: boolean }) => Promise<void>;
  pruneEndedShows: (nowMs?: number) => void;
  captureReferralFromUrl: () => Promise<void>;
  recordPaidOrder: (order: BookingOrder) => void;
  mergeLookupOrder: (order: BookingOrder) => void;
  syncServerShowState: (showId: string, options?: { lightweightResync?: boolean }) => Promise<void>;
  applyRemoteStatusUpdate: (
    showId: string,
    statuses: Record<string, SeatStatus>,
    overrides?: SeatOverrideRecord[]
  ) => void;
  applySeatStatusDelta: (showId: string, delta: Record<string, SeatStatus>) => void;

  focusSeat: (seatId: string | null, moveCamera?: boolean) => void;
  enterSeatView: (seatId?: string) => void;
  exitSeatView: () => void;
  setHoveredSeat: (seatId: string | null) => void;
  setHoveredZoneId: (zoneId: string | null) => void;

  toggleSeatInCart: (seatId: string) => Promise<void>;
  removeSeatFromCart: (seatId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  findAdjacentSeats: (count: number) => void;
  expireHoldIfNeeded: () => void;

  setFilterZone: (zone: string) => void;
  setFilterTier: (tier: TicketTier | 'ALL') => void;
  setOnlyAvailable: (v: boolean) => void;
  setSearchQuery: (q: string) => void;

  openCompareModal: (seatA?: string, seatB?: string) => void;
  closeCompareModal: () => void;
  setCompareSeats: (seatA: string, seatB: string) => void;

  setBookingModalOpen: (open: boolean) => void;
  setPendingCheckout: (pending: PendingCheckoutState | null) => void;
  clearPendingCheckout: () => void;
  setAppliedVoucherInfo: (
    info: {
      code: string;
      label: string;
      discount: number;
      total: number;
      vatVnd?: number;
      vatRatePercent?: number;
      autoApplied?: boolean;
    } | null
  ) => void;
  applyVoucherCode: (code: string | null) => { ok: boolean; message: string };
  completeDemoCheckout: (customer: {
    name: string;
    phone: string;
    email: string;
  }) => Promise<{ ok: boolean; order?: BookingOrder; error?: string }>;
}

const INITIAL_PUBLIC_SHOWS = filterVisiblePublicShows(DEMO_SHOWS);
const INITIAL_SELECTED_SHOW_ID =
  INITIAL_PUBLIC_SHOWS.find((x) => getShowLifecycle(x).isBookable)?.id ??
  INITIAL_PUBLIC_SHOWS[0]?.id ??
  '';

const initialStatuses: Record<string, Record<string, SeatStatus>> = {};
for (const show of DEMO_SHOWS) {
  initialStatuses[show.id] = buildInitialShowStatuses(show.soldSeedOffset);
}

let showsRefreshSeq = 0;

const defaultPreset = CAMERA_PRESETS[0];

function isInitialAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/admin' || window.location.hash === '#admin';
}

// Serialize seat hold / release mutations sequentially so rapid taps (e.g. picking 60 seats quickly)
// never race each other on the same expectedTabVersion or drop clicks.
let cartMutationChain: Promise<void> = Promise.resolve();
function enqueueCartMutation(task: () => Promise<void>): Promise<void> {
  const next = cartMutationChain.then(task, task);
  cartMutationChain = next.catch(() => undefined);
  return next;
}

  export const useVenueStore = create<VenueState>((set, get) => ({
  activeNav: isInitialAdminRoute() ? 'admin' : 'seats',
  sidebarTab: 'map',
  isMapPanelOpen: false,
  isShowDropdownOpen: true,
  hasPickedShow: false,
  isMobileDrawerOpen: false,
  mobileViewMode: '2d',
  isZenFullscreen: false,
  showZoneLabels: false,
  showPerformanceStats: false,
  toastMessage: null,

  lightingMood: 'sunset',
  renderViewMode: 'realistic',
  graphicsQuality: detectInitialGraphicsQuality(),
  webglFailed: false,
  sceneLoaded: false,
  wave2Ready: false,
  sceneLoadProgress: 0,

  cameraMode: 'overview',
  activePresetId: 'overview',
  cameraRequest: {
    seq: 1,
    position: defaultPreset.position,
    target: defaultPreset.target,
    fov: defaultPreset.fov ?? 46,
    instant: true,
  },
  zoomStepRequest: { seq: 0, delta: 0 },
  tourStopIndex: 0,

  shows: INITIAL_PUBLIC_SHOWS,
  selectedShowId: INITIAL_SELECTED_SHOW_ID,
  activeRefCode: null,
  activeRefSeller: null,
  seatStatusesByShow: initialStatuses,
  seatOverridesByShow: {},
  activeSeatId: null,
  hoveredSeatId: null,
  hoveredZoneId: null,
  cartSeatIds: [],
  holdExpiresAt: null,
  backendConnected: false,

  filterZone: 'ALL',
  filterTier: 'ALL',
  onlyAvailable: false,
  searchQuery: '',

  isCompareOpen: false,
  compareSeatA: 'A1-10',
  compareSeatB: 'D5-10',

  isBookingModalOpen: false,
  isSellerPortalOpen: false,
  pendingCheckout: loadPendingCheckout(),
  appliedVoucher: null,
  appliedVoucherInfo: null,
  orders: loadSavedOrders(),

  setActiveNav: (nav) => {
    if (nav === 'admin' && isHuyBackendActive()) {
      const huyAdminUrl = getHuyAdminUrl();
      if (huyAdminUrl && typeof window !== 'undefined') {
        window.location.assign(huyAdminUrl);
        return;
      }
    }
    set((s) => {
      if (nav === 'seats') {
        return {
          activeNav: nav,
          isShowDropdownOpen: s.hasPickedShow ? s.isShowDropdownOpen : true,
        };
      }
      const overview = CAMERA_PRESETS[0];
      return {
        activeNav: nav,
        isShowDropdownOpen: false,
        hoveredSeatId: null,
        hoveredZoneId: null,
        cameraMode: 'overview',
        activePresetId: overview.id,
        cameraRequest: {
          seq: s.cameraRequest.seq + 1,
          position: overview.position,
          target: overview.target,
          fov: overview.fov ?? 56,
        },
      };
    });
  },
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  setMapPanelOpen: (open) => set({ isMapPanelOpen: open }),
  toggleMapPanel: () => set((s) => ({ isMapPanelOpen: !s.isMapPanelOpen })),
  setShowDropdownOpen: (open) => set({ isShowDropdownOpen: open }),
  setHasPickedShow: (val) => set({ hasPickedShow: val }),
  setMobileDrawerOpen: (open) => set({ isMobileDrawerOpen: open }),
  setSellerPortalOpen: (open) => set({ isSellerPortalOpen: open }),
  applySellerReferral: (code, fullName, roleLabel) => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return;
    try {
      sessionStorage.setItem('momang_ref_code', normalized);
    } catch {
      // ignore storage errors
    }
    set({
      activeRefCode: normalized,
      activeRefSeller: { fullName, role: roleLabel, refCode: normalized },
    });
  },
  clearSellerReferral: () => {
    try {
      sessionStorage.removeItem('momang_ref_code');
    } catch {
      // ignore
    }
    set({ activeRefCode: null, activeRefSeller: null });
  },
  setMobileViewMode: (mode) =>
    set((s) => ({
      mobileViewMode: mode,
      isMobileDrawerOpen: false,
      cameraMode: mode === '2d' && s.cameraMode !== 'overview' ? 'overview' : s.cameraMode,
    })),
  setZenFullscreen: (val) => set({ isZenFullscreen: val }),
  toggleZoneLabels: () => set((s) => ({ showZoneLabels: !s.showZoneLabels })),
  setToast: (msg) => set({ toastMessage: msg }),

  setLightingMood: (mood) => set({ lightingMood: mood }),
  setRenderViewMode: (mode) => set({ renderViewMode: mode }),
  setGraphicsQuality: (q) => set({ graphicsQuality: q }),
  setWebglFailed: (failed) => set({ webglFailed: failed }),
  setSceneLoaded: (loaded) => set({ sceneLoaded: loaded }),
  setWave2Ready: (ready) => set({ wave2Ready: ready }),
  setSceneLoadProgress: (pct) => set({ sceneLoadProgress: pct }),

  setCameraMode: (mode) => {
    if (mode === 'seat-view') {
      get().enterSeatView(get().activeSeatId ?? 'A1-10');
      return;
    }
    set({ cameraMode: mode });
  },

  goToPreset: (presetId) => {
    const extraZonePresets: Record<
      string,
      { id: string; position: [number, number, number]; target: [number, number, number]; fov: number }
    > = {
      'zone-a2': {
        id: 'zone-a2',
        position: [0.7, 3.95, -2.8],
        target: [0.7, 1.15, 4.12],
        fov: 54,
      },
      'zone-a7-a9': {
        id: 'zone-a7-a9',
        position: [-1.2, 3.35, -7.2],
        target: [6.2, 0.55, -9.2],
        fov: 53,
      },
    };
    const preset =
      CAMERA_PRESETS.find((p) => p.id === presetId) ??
      extraZonePresets[presetId] ??
      CAMERA_PRESETS[0];
    set((s) => ({
      cameraMode: 'overview',
      activePresetId: preset.id,
      activeSeatId: null,
      hoveredSeatId: null,
      hoveredZoneId: null,
      cameraRequest: {
        seq: s.cameraRequest.seq + 1,
        position: preset.position,
        target: preset.target,
        fov: preset.fov ?? 46,
      },
    }));
  },

  goToExtraView: (key) => {
    const view = EXTRA_CAMERA_VIEWS[key];
    set((s) => ({
      cameraMode: 'overview',
      activePresetId: key,
      cameraRequest: {
        seq: s.cameraRequest.seq + 1,
        position: view.position,
        target: view.target,
        fov: view.fov,
      },
    }));
  },

  resetCamera: () => {
    get().goToPreset('overview');
  },

  nudgeZoom: (delta) =>
    set((s) => ({
      zoomStepRequest: { seq: s.zoomStepRequest.seq + 1, delta },
    })),

  setTourStopIndex: (idx) => set({ tourStopIndex: idx }),

  selectShow: (showId) => {
    const prevShow = get().selectedShowId;
    const prevCart = get().cartSeatIds;
    if (prevCart.length > 0 && prevShow !== showId) {
      void releaseAllSeatHolds(prevShow, prevCart);
    }
    set({
      selectedShowId: showId,
      hasPickedShow: true,
      isShowDropdownOpen: false,
      mobileViewMode: '2d',
      sidebarTab: 'map',
      cartSeatIds: [],
      holdExpiresAt: null,
      appliedVoucher: null,
      appliedVoucherInfo: null,
    });
    void get().syncServerShowState(showId);
  },

  refreshShowsFromServer: async (options) => {
    const reqSeq = ++showsRefreshSeq;
    const liveShows = await fetchLiveShows();
    if (reqSeq !== showsRefreshSeq) return;
    if (!liveShows) {
      get().pruneEndedShows();
      return;
    }

    const visibleShows = filterVisiblePublicShows(liveShows);
    const prevState = get();
    const prevSelectedId = prevState.selectedShowId;
    const wasBackendConnected = prevState.backendConnected;

    if (visibleShows.length === 0) {
      if (prevState.cartSeatIds.length > 0 && prevSelectedId) {
        void releaseAllSeatHolds(prevSelectedId, prevState.cartSeatIds);
      }
      set((s) => ({
        shows: [],
        backendConnected: true,
        selectedShowId: '',
        cartSeatIds: [],
        holdExpiresAt: null,
        appliedVoucher: null,
        appliedVoucherInfo: null,
        ...(s.pendingCheckout ? {} : { isBookingModalOpen: false }),
        ...(wasBackendConnected && prevSelectedId
          ? { toastMessage: 'Suất diễn bạn đang xem đã kết thúc hoặc tạm gỡ khỏi lịch mở bán.' }
          : {}),
      }));
      return;
    }

    const initialUrlSlug =
      !wasBackendConnected && typeof window !== 'undefined'
        ? extractShowSlugFromLocation(window.location.pathname, window.location.search)
        : null;

    let nextSelectedId = prevSelectedId;
    let selectedShowWasRemoved = false;
    set((s) => {
      const nextStatuses = { ...s.seatStatusesByShow };
      for (const sh of visibleShows) {
        if (!nextStatuses[sh.id]) {
          nextStatuses[sh.id] =
            s.backendConnected || isHuyBackendActive()
              ? {}
              : buildInitialShowStatuses(sh.soldSeedOffset ?? 17);
        }
      }

      // 1. On initial live catalog load, resolve deep-linked `/<slug>` atomically so we
      // NEVER flash or wastefully fetch seat-map for shows[0] before jumping to the target show!
      const urlMatched = initialUrlSlug ? findShowBySlugOrId(visibleShows, initialUrlSlug) : undefined;

      // 2. Otherwise match current selection by ID, falling back to previous show's slug if
      // migrating from DEMO_SHOWS placeholder IDs to live PostgreSQL UUIDs.
      const prevSelectedObj = s.shows.find((x) => x.id === s.selectedShowId);
      const currentFound =
        visibleShows.find((x) => x.id === s.selectedShowId) ??
        (prevSelectedObj?.slug ? findShowBySlugOrId(visibleShows, prevSelectedObj.slug) : undefined);

      const bestOpenShow =
        visibleShows.find((x) => getShowLifecycle(x).isBookable) ?? visibleShows[0];
      selectedShowWasRemoved = Boolean(s.backendConnected && s.selectedShowId && !currentFound);

      if (urlMatched) {
        nextSelectedId = urlMatched.id;
      } else {
        // Before customer manually picks a show, always land on the nearest open/bookable show
        nextSelectedId =
          currentFound && (s.hasPickedShow || getShowLifecycle(currentFound).isBookable)
            ? currentFound.id
            : bestOpenShow.id;
      }

      return {
        shows: visibleShows,
        backendConnected: true,
        seatStatusesByShow: nextStatuses,
        selectedShowId: nextSelectedId,
        ...(urlMatched
          ? {
              hasPickedShow: true,
              isShowDropdownOpen: false,
              isMapPanelOpen: true,
              mobileViewMode: '2d' as const,
              sidebarTab: 'map' as const,
            }
          : {}),
        ...(selectedShowWasRemoved
          ? {
              cartSeatIds: [],
              holdExpiresAt: null,
              appliedVoucher: null,
              appliedVoucherInfo: null,
              ...(s.pendingCheckout ? {} : { isBookingModalOpen: false }),
              toastMessage: 'Suất diễn bạn đang xem đã kết thúc hoặc vừa được cập nhật khỏi lịch mở bán.',
            }
          : {}),
      };
    });
    if (selectedShowWasRemoved && prevState.cartSeatIds.length > 0 && prevSelectedId) {
      void releaseAllSeatHolds(prevSelectedId, prevState.cartSeatIds);
    }
    if (
      nextSelectedId &&
      (nextSelectedId !== prevSelectedId || !wasBackendConnected || options?.forceResyncSelectedShow)
    ) {
      void get().syncServerShowState(nextSelectedId);
    }
  },

  pruneEndedShows: (nowMs = Date.now()) => {
    const state = get();
    if (state.shows.length === 0) return;
    const visibleShows = filterVisiblePublicShows(state.shows, nowMs);
    if (visibleShows.length === state.shows.length) return;

    const prevSelectedId = state.selectedShowId;
    const currentStillVisible = visibleShows.some((x) => x.id === prevSelectedId);
    const nextSelectedId = currentStillVisible
      ? prevSelectedId
      : (visibleShows.find((x) => getShowLifecycle(x, undefined, nowMs).isBookable)?.id ??
        visibleShows[0]?.id ??
        '');

    if (!currentStillVisible && state.cartSeatIds.length > 0 && prevSelectedId) {
      void releaseAllSeatHolds(prevSelectedId, state.cartSeatIds);
    }

    set((s) => ({
      shows: visibleShows,
      selectedShowId: nextSelectedId,
      ...(!currentStillVisible
        ? {
            cartSeatIds: [],
            holdExpiresAt: null,
            appliedVoucher: null,
            appliedVoucherInfo: null,
            ...(s.pendingCheckout ? {} : { isBookingModalOpen: false }),
            toastMessage:
              visibleShows.length > 0
                ? 'Đêm diễn vừa kết thúc và đã tự động ẩn — chuyển sang suất diễn sắp tới.'
                : 'Đêm diễn vừa kết thúc và đã tự động ẩn khỏi lịch mở bán.',
          }
        : {}),
    }));

    if (!currentStillVisible && nextSelectedId) {
      void get().syncServerShowState(nextSelectedId);
    }
  },

  captureReferralFromUrl: async () => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = (params.get('ref') || params.get('agency'))?.trim().toUpperCase() || null;
    const sessionKey = 'momang_ref_code';
    const persistKey = 'momang_ref_attribution_v1';
    const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30-day Affiliate attribution window

    let refCode: string | null = fromUrl;
    if (fromUrl) {
      try {
        sessionStorage.setItem(sessionKey, fromUrl);
        localStorage.setItem(
          persistKey,
          JSON.stringify({ code: fromUrl, capturedAt: Date.now(), expiresAt: Date.now() + TTL_MS }),
        );
      } catch {
        // ignore storage restrictions
      }
    } else {
      refCode = sessionStorage.getItem(sessionKey) || null;
      if (!refCode) {
        try {
          const raw = localStorage.getItem(persistKey);
          if (raw) {
            const parsed = JSON.parse(raw) as { code?: string; expiresAt?: number };
            if (parsed?.code && (!parsed.expiresAt || parsed.expiresAt > Date.now())) {
              refCode = parsed.code.trim().toUpperCase();
              sessionStorage.setItem(sessionKey, refCode);
            } else {
              localStorage.removeItem(persistKey);
            }
          }
        } catch {
          // ignore malformed localStorage
        }
      }
    }

    if (!refCode) return;
    const seller = await lookupReferralSeller(refCode);
    if (seller) {
      set({ activeRefCode: seller.refCode || refCode, activeRefSeller: seller });
    } else {
      // Auto-purge stale/invalid referral code (e.g. TESTREF or deactivated CTV) so customers never see invalid badges or fail checkout
      try {
        sessionStorage.removeItem(sessionKey);
        localStorage.removeItem(persistKey);
      } catch {
        // ignore storage errors
      }
      set({ activeRefCode: null, activeRefSeller: null });
    }
  },

  mergeLookupOrder: (order) => {
    const state = get();
    const dedup = state.orders.filter((o) => o.orderCode !== order.orderCode);
    const nextOrders = [order, ...dedup];
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(nextOrders));
    } catch {
      // ignore storage quota
    }
    set({ orders: nextOrders });
  },

  recordPaidOrder: (order) => {
    const state = get();
    const dedup = state.orders.filter((o) => o.orderCode !== order.orderCode);
    const nextOrders = [order, ...dedup];
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(nextOrders));
    } catch {
      // ignore storage quota
    }
    const updatedShowStatuses = { ...(state.seatStatusesByShow[order.showId] ?? {}) };
    for (const id of order.seatIds) {
      updatedShowStatuses[id] = 'sold';
    }
    const shouldClearPending = state.pendingCheckout?.order.orderCode === order.orderCode;
    if (shouldClearPending) {
      persistPendingCheckout(null);
    }
    set({
      orders: nextOrders,
      pendingCheckout: shouldClearPending ? null : state.pendingCheckout,
      cartSeatIds: [],
      holdExpiresAt: null,
      appliedVoucher: null,
      appliedVoucherInfo: null,
      seatStatusesByShow: {
        ...state.seatStatusesByShow,
        [order.showId]: updatedShowStatuses,
      },
      toastMessage: `Đã phát hành ${order.tickets?.length || order.seatIds.length} vé QR! Mã đơn: ${order.orderCode}`,
    });
  },

  // L1 FIX: Server seat map is 100% authoritative (never merge stale/demo sold seats that hide cancellations!)
  syncServerShowState: async (showId, options) => {
    const serverState = await fetchShowSeatStates(showId, options);
    if (!serverState) return;
    const ovMap: Record<string, SeatOverrideRecord> = {};
    if (Array.isArray(serverState.overrides)) {
      for (const ov of serverState.overrides) {
        const key = ov.seat_id;
        if (key) ovMap[key] = ov;
      }
    }
    const cartSnapshotBeforeSync = get().selectedShowId === showId ? [...get().cartSeatIds] : [];
    set((s) => {
      const nextStatuses = { ...serverState.statuses };
      const isSelected = s.selectedShowId === showId;
      const evicted = isSelected
        ? s.cartSeatIds.filter((id) => {
            const st = nextStatuses[id];
            return st === 'sold' || st === 'unavailable';
          })
        : [];
      const nextCart =
        evicted.length > 0 ? s.cartSeatIds.filter((id) => !evicted.includes(id)) : s.cartSeatIds;
      const hasLiveTierPatch =
        (serverState.tierPrices && Object.keys(serverState.tierPrices).length > 0) ||
        (serverState.activeTiers && serverState.activeTiers.length > 0) ||
        (serverState.tierColors && Object.keys(serverState.tierColors).length > 0);
      const nextShows = hasLiveTierPatch
        ? s.shows.map((sh) => {
            if (sh.id !== showId) return sh;
            const mergedTierPrices = serverState.tierPrices
              ? { ...sh.tierPrices, ...serverState.tierPrices }
              : sh.tierPrices;
            const mergedTierColors = serverState.tierColors
              ? { ...(sh.tierColors ?? {}), ...serverState.tierColors }
              : sh.tierColors;
            return {
              ...sh,
              tierPrices: mergedTierPrices,
              baseTierPrices: { ...mergedTierPrices },
              ...(serverState.activeTiers && serverState.activeTiers.length > 0
                ? { activeTiers: serverState.activeTiers }
                : {}),
              ...(mergedTierColors ? { tierColors: mergedTierColors } : {}),
            };
          })
        : s.shows;
      return {
        backendConnected: true,
        shows: nextShows,
        seatStatusesByShow: {
          ...s.seatStatusesByShow,
          [showId]: nextStatuses,
        },
        seatOverridesByShow: {
          ...s.seatOverridesByShow,
          [showId]: ovMap,
        },
        ...(evicted.length > 0
          ? {
              cartSeatIds: nextCart,
              holdExpiresAt: nextCart.length > 0 ? s.holdExpiresAt : null,
              toastMessage: `Ghế ${evicted.join(', ')} vừa có khách đặt hoặc đã tạm khóa!`,
            }
          : {}),
      };
    });

    // Step 4 (Huy): Recover active hold + countdown + tabVersion on F5 or reconnect,
    // and clear ghost cart seats if the server hold already expired/released while tab slept
    if (isHuyBackendActive() && get().selectedShowId === showId) {
      const recovered = await recoverActiveSeatHold(showId);
      const latest = get();
      if (latest.selectedShowId !== showId) return;
      if (recovered) {
        set({
          cartSeatIds: recovered.seatCodes,
          holdExpiresAt: recovered.expiresAt,
        });
      } else if (
        !latest.pendingCheckout &&
        cartSnapshotBeforeSync.length > 0 &&
        latest.cartSeatIds.length === cartSnapshotBeforeSync.length &&
        latest.cartSeatIds.every((id, i) => id === cartSnapshotBeforeSync[i])
      ) {
        const hasAnyNonReserved = latest.cartSeatIds.some(
          (id) => (serverState.statuses[id] ?? 'available') !== 'reserved',
        );
        if (hasAnyNonReserved) {
          set({
            cartSeatIds: [],
            holdExpiresAt: null,
            toastMessage: 'Phiên giữ ghế đã hết hạn — vui lòng chọn lại ghế.',
          });
        }
      }
    }
  },

  applyRemoteStatusUpdate: (showId, statuses, overrides) => {
    set((s) => {
      let nextOverridesByShow = s.seatOverridesByShow;
      if (Array.isArray(overrides)) {
        const ovMap: Record<string, SeatOverrideRecord> = {};
        for (const ov of overrides) {
          if (ov.seat_id) ovMap[ov.seat_id] = ov;
        }
        nextOverridesByShow = {
          ...s.seatOverridesByShow,
          [showId]: ovMap,
        };
      }
      const isSelected = s.selectedShowId === showId;
      const evicted = isSelected
        ? s.cartSeatIds.filter((id) => {
            const st = statuses[id];
            return st === 'sold' || st === 'unavailable';
          })
        : [];
      const nextCart =
        evicted.length > 0 ? s.cartSeatIds.filter((id) => !evicted.includes(id)) : s.cartSeatIds;
      return {
        backendConnected: true,
        seatStatusesByShow: {
          ...s.seatStatusesByShow,
          [showId]: { ...statuses },
        },
        seatOverridesByShow: nextOverridesByShow,
        ...(evicted.length > 0
          ? {
              cartSeatIds: nextCart,
              holdExpiresAt: nextCart.length > 0 ? s.holdExpiresAt : null,
              toastMessage: `Ghế ${evicted.join(', ')} vừa có khách đặt hoặc đã tạm khóa!`,
            }
          : {}),
      };
    });
  },

  applySeatStatusDelta: (showId, delta) => {
    set((s) => {
      const prev = s.seatStatusesByShow[showId] ?? {};
      const nextShowStatuses = { ...prev, ...delta };
      const isSelected = s.selectedShowId === showId;
      const evicted = isSelected
        ? s.cartSeatIds.filter((id) => {
            const st = delta[id];
            return st === 'sold' || st === 'unavailable';
          })
        : [];
      const nextCart =
        evicted.length > 0 ? s.cartSeatIds.filter((id) => !evicted.includes(id)) : s.cartSeatIds;
      return {
        backendConnected: true,
        seatStatusesByShow: {
          ...s.seatStatusesByShow,
          [showId]: nextShowStatuses,
        },
        ...(evicted.length > 0
          ? {
              cartSeatIds: nextCart,
              holdExpiresAt: nextCart.length > 0 ? s.holdExpiresAt : null,
              toastMessage: `Ghế ${evicted.join(', ')} vừa có khách đặt hoặc đã tạm khóa!`,
            }
          : {}),
      };
    });
  },

  focusSeat: (seatId, moveCamera = false) => {
    if (!seatId) {
      set({ activeSeatId: null });
      return;
    }
    const seat = SEATS_BY_ID[seatId];
    if (!seat) return;
    if (moveCamera) {
      // Smoothly move camera near the seat (or right to eye-level if already in seat-view)
      const isSitting = get().cameraMode === 'seat-view';
      if (isSitting) {
        get().enterSeatView(seatId);
        return;
      }
      // Glide smoothly to an elevated showroom spotlight vantage on the open courtyard side of the seat
      // (NEVER behind steep stadium risers so camera never clips underneath back-row chairs!)
      const dx = seat.lookTarget.x - seat.position.x;
      const dz = seat.lookTarget.z - seat.position.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const distOut = seat.shelter === 'covered' ? 2.8 : 3.5;
      const heightUp = seat.shelter === 'covered' ? 1.55 : 2.35;
      const camPos: [number, number, number] = [
        seat.position.x + (dx / len) * distOut,
        seat.position.y + heightUp,
        seat.position.z + (dz / len) * distOut,
      ];
      set((s) => ({
        activeSeatId: seatId,
        cameraRequest: {
          seq: s.cameraRequest.seq + 1,
          position: camPos,
          target: [seat.position.x, seat.position.y + 0.52, seat.position.z],
          fov: 48,
        },
      }));
    } else {
      set({ activeSeatId: seatId });
    }
  },

  enterSeatView: (seatId) => {
    const targetId = seatId ?? get().activeSeatId ?? 'A1-10';
    const seat = SEATS_BY_ID[targetId];
    if (!seat) return;
    set((s) => ({
      activeSeatId: seat.id,
      cameraMode: 'seat-view',
      mobileViewMode: '3d',
      isMapPanelOpen: false,
      isMobileDrawerOpen: false,
      activePresetId: `seat:${seat.id}`,
      cameraRequest: {
        seq: s.cameraRequest.seq + 1,
        position: [seat.eyePosition.x, seat.eyePosition.y, seat.eyePosition.z],
        target: [seat.lookTarget.x, seat.lookTarget.y, seat.lookTarget.z],
        fov: 54,
      },
    }));
  },

  exitSeatView: () => {
    get().goToPreset('overview');
  },

  setHoveredSeat: (seatId) => set({ hoveredSeatId: seatId }),
  setHoveredZoneId: (zoneId) => set({ hoveredZoneId: zoneId }),

  toggleSeatInCart: (seatId) =>
    enqueueCartMutation(async () => {
      const state = get();
      const seat = SEATS_BY_ID[seatId];
      if (!seat) return;

      const showId = state.selectedShowId;
      const currentShow = state.shows.find((x) => x.id === showId);
      if (currentShow) {
        const lc = getShowLifecycle(currentShow);
        if (lc.isClosed) {
          set({ toastMessage: lc.noticeText || 'Suất diễn này hiện đã đóng mở bán.' });
          return;
        }
      }
      const statusMap = state.seatStatusesByShow[showId] ?? {};
      const isInCart = state.cartSeatIds.includes(seatId);

      if (isInCart) {
        const nextCart = state.cartSeatIds.filter((id) => id !== seatId);
        await releaseSeatHold(showId, [seatId]);
        set({
          cartSeatIds: nextCart,
          holdExpiresAt: nextCart.length > 0 ? get().holdExpiresAt : null,
          toastMessage: `Đã bỏ ghế ${seatId} khỏi giỏ vé.`,
        });
        return;
      }

      const currentStatus = statusMap[seatId] ?? 'available';
      if (currentStatus !== 'available') {
        set({
          toastMessage: `Ghế ${seatId} hiện không khả dụng (${
            currentStatus === 'sold'
              ? 'Đã bán'
              : currentStatus === 'reserved'
                ? 'Đang được giữ chỗ'
                : 'Tạm khóa'
          }).`,
        });
        return;
      }

      // Unlimited seats per order: customers can book as many available seats as desired
      const nextCart = [...state.cartSeatIds, seatId];
      const holdRes = await requestSeatHold(showId, nextCart);
      if (!holdRes.ok) {
        if (holdRes.tabVersionConflict && holdRes.syncedHold) {
          set({
            cartSeatIds: holdRes.syncedHold.seatCodes,
            holdExpiresAt: holdRes.syncedHold.expiresAt,
            toastMessage: holdRes.error || 'Giỏ ghế đã được đồng bộ từ tab khác.',
          });
          return;
        }
        if (holdRes.conflictSeats && holdRes.conflictSeats.length > 0) {
          void get().syncServerShowState(showId, { lightweightResync: true });
        }
        set({
          toastMessage:
            holdRes.error ||
            `Ghế ${holdRes.conflictSeats?.join(', ') || seatId} vừa được khách khác giữ chỗ.`,
        });
        return;
      }

      set({
        activeSeatId: seatId,
        cartSeatIds: holdRes.heldSeats && holdRes.heldSeats.length > 0 ? holdRes.heldSeats : nextCart,
        holdExpiresAt: holdRes.expiresAt ?? Date.now() + VENUE_CONFIG.seatHoldDurationSeconds * 1000,
        toastMessage: `Đã thêm ghế ${seatId} (${seat.tier}) vào giỏ vé.`,
      });
    }),

  removeSeatFromCart: (seatId) =>
    enqueueCartMutation(async () => {
      const state = get();
      if (!state.cartSeatIds.includes(seatId)) return;
      const nextCart = state.cartSeatIds.filter((id) => id !== seatId);
      await releaseSeatHold(state.selectedShowId, [seatId]);
      set({
        cartSeatIds: nextCart,
        holdExpiresAt: nextCart.length > 0 ? get().holdExpiresAt : null,
        toastMessage: `Đã bỏ ghế ${seatId} khỏi giỏ vé.`,
      });
    }),

  clearCart: () =>
    enqueueCartMutation(async () => {
      const state = get();
      if (state.cartSeatIds.length > 0) {
        await releaseAllSeatHolds(state.selectedShowId, state.cartSeatIds);
      }
      set({ cartSeatIds: [], holdExpiresAt: null, appliedVoucher: null, appliedVoucherInfo: null });
    }),

  findAdjacentSeats: (count) => {
    const state = get();
    const showId = state.selectedShowId;
    const statusMap = state.seatStatusesByShow[showId] ?? {};
    const overridesMap = state.seatOverridesByShow[showId] ?? {};
    const targetTier = state.filterTier;
    const targetZone = state.filterZone;

    const holdSuggested = (ids: string[]) => {
      void requestSeatHold(showId, ids).then((res) => {
        if (!res.ok) {
          set({
            toastMessage: res.error || 'Không thể giữ cụm ghế vừa gợi ý, vui lòng thử lại.',
          });
          return;
        }
        const held = res.heldSeats && res.heldSeats.length > 0 ? res.heldSeats : ids;
        set({
          activeSeatId: held[0],
          cartSeatIds: held,
          holdExpiresAt: res.expiresAt ?? Date.now() + VENUE_CONFIG.seatHoldDurationSeconds * 1000,
          toastMessage: `Đã chọn ${held.length} ghế liền nhau: ${held.join(', ')}`,
        });
        get().focusSeat(held[0], true);
      });
    };

    if (isHuyBackendActive()) {
      void suggestAdjacentSeatsApi(showId, {
        count,
        tier: targetTier !== 'ALL' ? targetTier : undefined,
        zoneLabel: targetZone !== 'ALL' ? targetZone : undefined,
      }).then((suggested) => {
        if (suggested && suggested.length > 0) {
          holdSuggested(suggested);
          return;
        }
        set({
          toastMessage: `Không tìm thấy ${count} ghế liền nhau còn trống theo bộ lọc hiện tại.`,
        });
      });
      return;
    }

    // Local / Demo mode: Group seats by groupCode in seatNumber order
    const currentShow = state.shows.find((x) => x.id === showId) ?? state.shows[0] ?? EMPTY_UPCOMING_SHOW;
    const byGroup = new Map<string, typeof ALL_SEATS>();
    for (const s of ALL_SEATS) {
      const effTier = getEffectiveSeatPricing(currentShow, s, overridesMap).tier;
      if (targetTier !== 'ALL' && effTier !== targetTier) continue;
      if (targetZone !== 'ALL' && s.zoneLabel !== targetZone) continue;
      const arr = byGroup.get(s.groupCode) ?? [];
      arr.push(s);
      byGroup.set(s.groupCode, arr);
    }

    for (const [, seats] of byGroup) {
      seats.sort((a, b) => a.seatNumber - b.seatNumber);
      for (let i = 0; i <= seats.length - count; i++) {
        const slice = seats.slice(i, i + count);
        const consecutive = slice.every(
          (s, idx) =>
            (idx === 0 || s.seatNumber === slice[idx - 1].seatNumber + 1) &&
            (statusMap[s.id] ?? 'available') === 'available'
        );
        if (consecutive) {
          holdSuggested(slice.map((s) => s.id));
          return;
        }
      }
    }
    set({ toastMessage: `Không tìm thấy ${count} ghế liền nhau còn trống theo bộ lọc hiện tại.` });
  },

  expireHoldIfNeeded: () => {
    const state = get();
    const now = Date.now();
    if (state.pendingCheckout && now >= state.pendingCheckout.payment.expiresAt) {
      persistPendingCheckout(null);
      set({
        pendingCheckout: null,
        cartSeatIds: [],
        holdExpiresAt: null,
        toastMessage: 'Phiên thanh toán PayOS đã hết hạn — ghế đã được giải phóng.',
      });
      return;
    }
    if (state.pendingCheckout && state.pendingCheckout.payment.expiresAt > now) {
      return;
    }
    if (state.holdExpiresAt && now >= state.holdExpiresAt && state.cartSeatIds.length > 0) {
      void releaseAllSeatHolds(state.selectedShowId, state.cartSeatIds);
      set({
        cartSeatIds: [],
        holdExpiresAt: null,
        isBookingModalOpen: false,
        toastMessage: 'Hết thời gian giữ chỗ — các ghế đã được tự động giải phóng.',
      });
    }
  },

  setFilterZone: (zone) => set({ filterZone: zone }),
  setFilterTier: (tier) => set({ filterTier: tier }),
  setOnlyAvailable: (v) => set({ onlyAvailable: v }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  openCompareModal: (seatA, seatB) =>
    set((s) => ({
      isCompareOpen: true,
      compareSeatA: seatA ?? s.activeSeatId ?? s.compareSeatA,
      compareSeatB: seatB ?? (s.activeSeatId === 'D5-10' ? 'A1-10' : s.compareSeatB),
    })),
  closeCompareModal: () => set({ isCompareOpen: false }),
  setCompareSeats: (seatA, seatB) => set({ compareSeatA: seatA, compareSeatB: seatB }),

  setBookingModalOpen: (open) => set({ isBookingModalOpen: open }),
  setPendingCheckout: (pending) => {
    persistPendingCheckout(pending);
    set({ pendingCheckout: pending });
  },
  clearPendingCheckout: () => {
    persistPendingCheckout(null);
    set({ pendingCheckout: null });
  },

  setAppliedVoucherInfo: (info) =>
    set({
      appliedVoucher: info ? info.code : null,
      appliedVoucherInfo: info,
    }),

  applyVoucherCode: (rawCode) => {
    if (!rawCode || !rawCode.trim()) {
      set({ appliedVoucher: null, appliedVoucherInfo: null });
      return { ok: true, message: 'Đã gỡ mã ưu đãi.' };
    }
    const norm = rawCode.trim().toUpperCase();
    const found = VOUCHERS[norm];
    if (!found) {
      return {
        ok: false,
        message: 'Mã không hợp lệ. Thử mã mẫu: MOMANG10, TAMDAO50K hoặc VVIP2026.',
      };
    }
    set({ appliedVoucher: found.code, appliedVoucherInfo: null });
    return { ok: true, message: `Áp dụng thành công: ${found.label}` };
  },

  completeDemoCheckout: async (customer) => {
    const state = get();
    const show = state.shows.find((x) => x.id === state.selectedShowId) ?? state.shows[0] ?? EMPTY_UPCOMING_SHOW;
    if (!show.id) {
      return { ok: false, error: 'Hiện chưa có suất diễn đang mở bán.' };
    }
    const overridesMap = state.seatOverridesByShow[show.id] ?? {};
    if (state.cartSeatIds.length === 0) {
      return { ok: false, error: 'Giỏ vé đang trống.' };
    }

    const subtotal = state.cartSeatIds.reduce((acc, id) => {
      const seat = SEATS_BY_ID[id];
      return acc + (seat ? getEffectiveSeatPricing(show, seat, overridesMap).price : 0);
    }, 0);

    let discount = 0;
    if (state.appliedVoucherInfo && state.appliedVoucherInfo.code === state.appliedVoucher) {
      discount = state.appliedVoucherInfo.discount;
    } else if (state.appliedVoucher && VOUCHERS[state.appliedVoucher]) {
      const v = VOUCHERS[state.appliedVoucher];
      discount = v.type === 'percent' ? Math.round((subtotal * v.value) / 100) : v.value;
    }
    const total = Math.max(0, subtotal - discount);

    const apiRes = await confirmDemoOrderApi({
      showId: show.id,
      seatIds: state.cartSeatIds,
      customerName: customer.name,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      voucherCode: state.appliedVoucher,
      refCode: state.activeRefCode,
    });

    if (!apiRes.ok && !apiRes.offlineFallback) {
      return { ok: false, error: apiRes.error || 'Không thể xác nhận giữ ghế từ máy chủ.' };
    }

    const orderCode =
      apiRes.order?.orderCode ??
      `MM${String(new Date().getFullYear()).slice(-2)}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    const nowIso = new Date().toISOString();
    const fallbackTickets: IssuedTicket[] = state.cartSeatIds.map((seatId) => {
      const seat = SEATS_BY_ID[seatId];
      const eff = seat ? getEffectiveSeatPricing(show, seat, overridesMap) : null;
      const ticketCode = `TKT-${orderCode}-${seatId.replace('-', '')}`;
      return {
        ticketCode,
        beverageCode: getTicketBeverageCode(ticketCode),
        orderCode,
        showId: show.id,
        seatId,
        zoneLabel: seat?.zoneLabel ?? seatId.split('-')[0],
        tier: eff?.tier ?? 'Standard',
        price: eff?.price ?? 350000,
        beverageTotal: 1,
        beverageRedeemed: 0,
        beverageRemaining: 1,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerEmail: customer.email,
        qrPayload: JSON.stringify({ v: 1, t: ticketCode, o: orderCode, s: show.id, st: seatId, sig: 'offline-demo' }),
        qrSignature: 'offline-demo',
        status: 'valid',
        checkedInAt: null,
        checkedInByName: null,
        checkedInDevice: null,
        gateName: null,
        createdAt: nowIso,
      };
    });

    const order: BookingOrder = apiRes.order ?? {
      orderCode,
      showId: show.id,
      showTitle: show.title,
      showDateLabel: show.dateLabel,
      showTimeLabel: show.timeLabel,
      seatIds: [...state.cartSeatIds],
      customerName: customer.name,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      voucherCode: state.appliedVoucher,
      subtotal,
      discount,
      total,
      paymentStatus: 'paid',
      refCode: state.activeRefCode,
      createdAt: nowIso,
      isDemoOrder: true,
      qrPayload: fallbackTickets[0]?.qrPayload || JSON.stringify({ code: orderCode, show: show.id, seats: state.cartSeatIds }),
      tickets: fallbackTickets,
      beverageVoucher: {
        orderNumber: orderCode,
        voucherCode: getOrderBeverageCode(orderCode),
        scanToken: null,
        totalQuantity: fallbackTickets.length,
        redeemedQuantity: 0,
        remainingQuantity: fallbackTickets.length,
        status: 'ACTIVE',
        redeemedAt: null,
        redeemedCounter: null,
        seatCount: fallbackTickets.length,
        seatCodes: [...state.cartSeatIds],
        pdfUrl: null,
        k80Url: null,
      },
    };

    get().recordPaidOrder(order);
    return { ok: true, order };
  },
}));
