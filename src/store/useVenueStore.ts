import { create } from 'zustand';
import { CAMERA_PRESETS, EXTRA_CAMERA_VIEWS } from '@/config/cameraPresets';
import { VENUE_CONFIG, VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  confirmDemoOrderApi,
  fetchShowSeatStates,
  releaseSeatHold,
  requestSeatHold,
} from '@/services/bookingApi';
import type {
  BookingOrder,
  CameraMode,
  CheckoutCustomer,
  ExperienceMode,
  GraphicsQuality,
  LightingMood,
  Map2DFocusRequest,
  Map2DViewportState,
  NavSection,
  RenderViewMode,
  SeatShelterFilter,
  SeatStatus,
  SeatStatusFilter,
  TicketTier,
  UiTheme2D,
} from '@/types/venue';

const ORDERS_STORAGE_KEY = 'momang_demo_orders_v2';
const ACTIVE_HOLD_STORAGE_KEY = 'momang_active_hold_v1';
const UI_THEME_2D_STORAGE_KEY = 'momang_ui_theme_2d_v1';

function loadInitialUiTheme2D(): UiTheme2D {
  if (typeof localStorage === 'undefined') return 'dark';
  try {
    return localStorage.getItem(UI_THEME_2D_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function persistUiTheme2D(theme: UiTheme2D): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(UI_THEME_2D_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

interface PersistedActiveHold {
  showId: string;
  cartSeatIds: string[];
  holdExpiresAt: number;
  appliedVoucher: string | null;
}

function loadActiveHold(): PersistedActiveHold | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ACTIVE_HOLD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedActiveHold>;
    if (
      typeof parsed?.showId !== 'string' ||
      !DEMO_SHOWS.some((s) => s.id === parsed.showId) ||
      !Array.isArray(parsed.cartSeatIds) ||
      typeof parsed.holdExpiresAt !== 'number' ||
      parsed.holdExpiresAt <= Date.now()
    ) {
      sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
      return null;
    }
    const validSeatIds = parsed.cartSeatIds.filter(
      (id): id is string => typeof id === 'string' && Boolean(SEATS_BY_ID[id])
    );
    if (validSeatIds.length === 0) {
      sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
      return null;
    }
    const validVoucher =
      typeof parsed.appliedVoucher === 'string' && VOUCHERS[parsed.appliedVoucher]
        ? parsed.appliedVoucher
        : null;
    return {
      showId: parsed.showId,
      cartSeatIds: validSeatIds,
      holdExpiresAt: parsed.holdExpiresAt,
      appliedVoucher: validVoucher,
    };
  } catch {
    return null;
  }
}

function persistActiveHold(
  showId: string,
  cartSeatIds: string[],
  holdExpiresAt: number | null,
  appliedVoucher: string | null
): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (cartSeatIds.length > 0 && holdExpiresAt && holdExpiresAt > Date.now()) {
      const payload: PersistedActiveHold = {
        showId,
        cartSeatIds,
        holdExpiresAt,
        appliedVoucher,
      };
      sessionStorage.setItem(ACTIVE_HOLD_STORAGE_KEY, JSON.stringify(payload));
    } else {
      sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function clearPersistedActiveHold(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(ACTIVE_HOLD_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

let cartMutationQueue: Promise<void> = Promise.resolve();

function enqueueCartMutation<T>(task: () => Promise<T>): Promise<T> {
  const run = cartMutationQueue.then(task, task);
  cartMutationQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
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

function detectInitialGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'HIGH';
  const isMobileScreen = window.innerWidth < 820;
  if (isMobileScreen) return 'MOBILE';
  const cores = navigator.hardwareConcurrency || 4;
  return cores >= 8 ? 'ULTRA' : 'HIGH';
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
  experienceMode: ExperienceMode;
  uiTheme2D: UiTheme2D;
  hasActivated3D: boolean;
  seatViewOriginMode: ExperienceMode;
  sidebarTab: 'map' | 'list';
  isMapPanelOpen: boolean;
  isShowDropdownOpen: boolean;
  hasPickedShow: boolean;
  isMobileDrawerOpen: boolean;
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
  sceneLoadProgress: number;

  // Camera & Interaction
  cameraMode: CameraMode;
  activePresetId: string;
  cameraRequest: CameraRequest;
  zoomStepRequest: { seq: number; delta: number };
  tourStopIndex: number;
  map2DFocusRequest: Map2DFocusRequest;
  map2DViewport: Map2DViewportState;

  // Show & Seat Data
  selectedShowId: string;
  seatStatusesByShow: Record<string, Record<string, SeatStatus>>;
  activeSeatId: string | null;
  hoveredSeatId: string | null;
  hoveredZoneId: string | null;
  cartSeatIds: string[];
  holdExpiresAt: number | null;
  backendConnected: boolean;

  // Filters & Search
  filterZone: string;
  filterTier: TicketTier | 'ALL';
  filterStatus: SeatStatusFilter;
  filterShelter: SeatShelterFilter;
  filterMaxPrice: number | null;
  onlyAvailable: boolean;
  searchQuery: string;

  // Seat Comparison
  isCompareOpen: boolean;
  compareSeatA: string;
  compareSeatB: string;

  // Booking & Orders
  isBookingModalOpen: boolean;
  appliedVoucher: string | null;
  checkoutCustomer: CheckoutCustomer | null;
  lastCompletedOrder: BookingOrder | null;
  orders: BookingOrder[];

  // Actions
  setActiveNav: (nav: NavSection) => void;
  setExperienceMode: (mode: ExperienceMode) => void;
  setUiTheme2D: (theme: UiTheme2D) => void;
  toggleUiTheme2D: () => void;
  setSidebarTab: (tab: 'map' | 'list') => void;
  setMapPanelOpen: (open: boolean) => void;
  toggleMapPanel: () => void;
  setShowDropdownOpen: (open: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setZenFullscreen: (val: boolean) => void;
  toggleZoneLabels: () => void;
  setToast: (msg: string | null) => void;

  setLightingMood: (mood: LightingMood) => void;
  setRenderViewMode: (mode: RenderViewMode) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  setWebglFailed: (failed: boolean) => void;
  setSceneLoaded: (loaded: boolean) => void;
  setSceneLoadProgress: (pct: number) => void;

  setCameraMode: (mode: CameraMode) => void;
  goToPreset: (presetId: string) => void;
  goToExtraView: (key: 'top-down' | 'from-stage' | 'bar-walkway') => void;
  resetCamera: () => void;
  nudgeZoom: (delta: number) => void;
  setTourStopIndex: (idx: number) => void;
  focusMap2D: (seatId: string | null, zoneLabel?: string | null) => void;
  setMap2DViewport: (partial: Partial<Map2DViewportState>) => void;

  selectShow: (showId: string) => void;
  syncServerShowState: (showId: string) => Promise<void>;
  applyRemoteStatusUpdate: (showId: string, statuses: Record<string, SeatStatus>) => void;

  focusSeat: (seatId: string | null, moveCamera?: boolean) => void;
  enterSeatView: (seatId?: string) => void;
  exitSeatView: () => void;
  enter3DOverview: () => void;
  setHoveredSeat: (seatId: string | null) => void;
  setHoveredZoneId: (zoneId: string | null) => void;

  toggleSeatInCart: (seatId: string) => Promise<void>;
  removeSeatFromCart: (seatId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  findAdjacentSeats: (count: number) => Promise<void>;
  expireHoldIfNeeded: () => void;

  setFilterZone: (zone: string) => void;
  setFilterTier: (tier: TicketTier | 'ALL') => void;
  setFilterStatus: (status: SeatStatusFilter) => void;
  setFilterShelter: (shelter: SeatShelterFilter) => void;
  setFilterMaxPrice: (maxPrice: number | null) => void;
  setOnlyAvailable: (v: boolean) => void;
  setSearchQuery: (q: string) => void;

  openCompareModal: (seatA?: string, seatB?: string) => void;
  closeCompareModal: () => void;
  setCompareSeats: (seatA: string, seatB: string) => void;

  setBookingModalOpen: (open: boolean) => void;
  setCheckoutCustomer: (customer: CheckoutCustomer | null) => void;
  applyVoucherCode: (code: string | null) => { ok: boolean; message: string };
  completeDemoCheckout: (customer: {
    name: string;
    phone: string;
    email: string;
  }) => Promise<{ ok: boolean; order?: BookingOrder; error?: string }>;
}

const initialStatuses: Record<string, Record<string, SeatStatus>> = {};
for (const show of DEMO_SHOWS) {
  initialStatuses[show.id] = buildInitialShowStatuses(show.soldSeedOffset);
}

function mergeServerSeatStatuses(
  showId: string,
  currentShowMap: Record<string, SeatStatus> | undefined,
  serverStatuses: Record<string, SeatStatus>
): Record<string, SeatStatus> {
  const next: Record<string, SeatStatus> = { ...(initialStatuses[showId] ?? {}) };
  if (currentShowMap) {
    for (const [id, st] of Object.entries(currentShowMap)) {
      if (st === 'sold') {
        next[id] = 'sold';
      }
    }
  }
  Object.assign(next, serverStatuses);
  return next;
}

function releaseLocalReservedStatuses(
  currentShowMap: Record<string, SeatStatus> | undefined,
  showId: string,
  seatIds: readonly string[]
): Record<string, SeatStatus> {
  const next: Record<string, SeatStatus> = { ...(currentShowMap ?? {}) };
  const baseMap = initialStatuses[showId] ?? {};
  for (const id of seatIds) {
    if (next[id] === 'reserved') {
      next[id] = baseMap[id] ?? 'available';
    }
  }
  return next;
}

const defaultPreset = CAMERA_PRESETS[0];
const initialActiveHold = loadActiveHold();

export const useVenueStore = create<VenueState>((set, get) => {
  const executeRemoveSeatFromCart = async (seatId: string): Promise<void> => {
    const state = get();
    const showId = state.selectedShowId;
    await releaseSeatHold(showId, [seatId]);
    const latest = get();
    if (latest.selectedShowId !== showId) return;
    const nextCart = latest.cartSeatIds.filter((id) => id !== seatId);
    const nextHoldExpiresAt = nextCart.length > 0 ? latest.holdExpiresAt : null;
    set((s) => ({
      cartSeatIds: nextCart,
      holdExpiresAt: nextHoldExpiresAt,
      seatStatusesByShow: {
        ...s.seatStatusesByShow,
        [showId]: releaseLocalReservedStatuses(s.seatStatusesByShow[showId], showId, [seatId]),
      },
      toastMessage: `Đã bỏ ghế ${seatId} khỏi giỏ vé.`,
    }));
    persistActiveHold(showId, nextCart, nextHoldExpiresAt, latest.appliedVoucher);
  };

  return {
  activeNav: 'seats',
  experienceMode: '2d',
  uiTheme2D: loadInitialUiTheme2D(),
  hasActivated3D: false,
  seatViewOriginMode: '2d',
  sidebarTab: 'map',
  isMapPanelOpen: false,
  isShowDropdownOpen: false,
  hasPickedShow: false,
  isMobileDrawerOpen: false,
  isZenFullscreen: false,
  showZoneLabels: false,
  showPerformanceStats: false,
  toastMessage: null,

  lightingMood: 'sunset',
  renderViewMode: 'realistic',
  graphicsQuality: detectInitialGraphicsQuality(),
  webglFailed: false,
  sceneLoaded: false,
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
  map2DFocusRequest: { seq: 0, seatId: null, zoneLabel: null },
  map2DViewport: { zoom: 1, pan: { x: 0, y: 0 }, activeQuickPreset: 'all' },

  selectedShowId: initialActiveHold ? initialActiveHold.showId : DEMO_SHOWS[0].id,
  seatStatusesByShow: initialStatuses,
  activeSeatId: null,
  hoveredSeatId: null,
  hoveredZoneId: null,
  cartSeatIds: initialActiveHold ? initialActiveHold.cartSeatIds : [],
  holdExpiresAt: initialActiveHold ? initialActiveHold.holdExpiresAt : null,
  backendConnected: false,

  filterZone: 'ALL',
  filterTier: 'ALL',
  filterStatus: 'ALL',
  filterShelter: 'ALL',
  filterMaxPrice: null,
  onlyAvailable: false,
  searchQuery: '',

  isCompareOpen: false,
  compareSeatA: 'A1-10',
  compareSeatB: 'D5-10',

  isBookingModalOpen: false,
  appliedVoucher: initialActiveHold ? initialActiveHold.appliedVoucher : null,
  checkoutCustomer: null,
  lastCompletedOrder: null,
  orders: loadSavedOrders(),

  setActiveNav: (nav) =>
    set((s) => {
      if (nav === 'seats') {
        return {
          activeNav: nav,
          isShowDropdownOpen: false,
        };
      }
      const overview = CAMERA_PRESETS[0];
      const shouldResetCam = s.experienceMode === '3d';
      return {
        activeNav: nav,
        isShowDropdownOpen: false,
        hoveredSeatId: null,
        hoveredZoneId: null,
        ...(shouldResetCam
          ? {
              cameraMode: 'overview' as const,
              activePresetId: overview.id,
              cameraRequest: {
                seq: s.cameraRequest.seq + 1,
                position: overview.position,
                target: overview.target,
                fov: overview.fov ?? 56,
              },
            }
          : {}),
      };
    }),
  setExperienceMode: (mode) => {
    if (mode === '3d') {
      set({
        experienceMode: '3d',
        hasActivated3D: true,
        seatViewOriginMode: '3d',
        activeNav: 'seats',
        isMapPanelOpen: false,
        isMobileDrawerOpen: false,
      });
      return;
    }
    set((s) => {
      const overview = CAMERA_PRESETS[0];
      const shouldResetCam = s.cameraMode !== 'overview';
      return {
        experienceMode: '2d',
        cameraMode: 'overview',
        activeNav: 'seats',
        isZenFullscreen: false,
        ...(shouldResetCam
          ? {
              activePresetId: 'overview',
              cameraRequest: {
                seq: s.cameraRequest.seq + 1,
                position: overview.position,
                target: overview.target,
                fov: overview.fov ?? 56,
              },
            }
          : {}),
      };
    });
  },
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  setMapPanelOpen: (open) => set({ isMapPanelOpen: open }),
  toggleMapPanel: () => set((s) => ({ isMapPanelOpen: !s.isMapPanelOpen })),
  setShowDropdownOpen: (open) => set({ isShowDropdownOpen: open }),
  setMobileDrawerOpen: (open) => set({ isMobileDrawerOpen: open }),
  setZenFullscreen: (val) => set({ isZenFullscreen: val }),
  setUiTheme2D: (theme) => {
    persistUiTheme2D(theme);
    set({ uiTheme2D: theme });
  },
  toggleUiTheme2D: () => {
    const next: UiTheme2D = get().uiTheme2D === 'dark' ? 'light' : 'dark';
    persistUiTheme2D(next);
    set({ uiTheme2D: next });
  },
  toggleZoneLabels: () => set((s) => ({ showZoneLabels: !s.showZoneLabels })),
  setToast: (msg) => set({ toastMessage: msg }),

  setLightingMood: (mood) => set({ lightingMood: mood }),
  setRenderViewMode: (mode) => set({ renderViewMode: mode }),
  setGraphicsQuality: (q) => set({ graphicsQuality: q }),
  setWebglFailed: (failed) => set({ webglFailed: failed }),
  setSceneLoaded: (loaded) => set({ sceneLoaded: loaded }),
  setSceneLoadProgress: (pct) => set({ sceneLoadProgress: pct }),

  setCameraMode: (mode) => {
    if (mode === 'seat-view') {
      get().enterSeatView(get().activeSeatId ?? 'A1-10');
      return;
    }
    if (mode === 'overview') {
      set({ cameraMode: 'overview' });
      return;
    }
    set({
      cameraMode: mode,
      experienceMode: '3d',
      hasActivated3D: true,
      seatViewOriginMode: '3d',
      activeNav: 'seats',
      isMapPanelOpen: false,
      isMobileDrawerOpen: false,
    });
  },

  goToPreset: (presetId) => {
    const extraZonePresets: Record<
      string,
      { id: string; position: [number, number, number]; target: [number, number, number]; fov: number }
    > = {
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

  focusMap2D: (seatId, zoneLabel) =>
    set((s) => ({
      map2DFocusRequest: {
        seq: s.map2DFocusRequest.seq + 1,
        seatId,
        zoneLabel: zoneLabel ?? null,
      },
    })),

  setMap2DViewport: (partial) =>
    set((s) => ({
      map2DViewport: {
        ...s.map2DViewport,
        ...partial,
      },
    })),

  selectShow: (showId) => {
    const prevShow = get().selectedShowId;
    const prevCart = get().cartSeatIds;
    if (prevCart.length > 0) {
      void releaseSeatHold(prevShow, prevCart);
    }
    clearPersistedActiveHold();
    set({
      selectedShowId: showId,
      hasPickedShow: true,
      isShowDropdownOpen: false,
      activeSeatId: null,
      hoveredSeatId: null,
      cartSeatIds: [],
      holdExpiresAt: null,
      appliedVoucher: null,
    });
    void get().syncServerShowState(showId);
  },

  syncServerShowState: async (showId) => {
    const serverState = await fetchShowSeatStates(showId);
    if (!serverState) return;
    set((s) => {
      const nextShowStatuses = mergeServerSeatStatuses(
        showId,
        s.seatStatusesByShow[showId],
        serverState.statuses
      );
      let nextCart = s.cartSeatIds;
      let nextHoldExpiresAt = s.holdExpiresAt;
      let nextVoucher = s.appliedVoucher;
      let pruned = false;

      if (s.selectedShowId === showId && s.cartSeatIds.length > 0) {
        const filtered = s.cartSeatIds.filter((id) => nextShowStatuses[id] !== 'sold');
        if (filtered.length !== s.cartSeatIds.length) {
          pruned = true;
          nextCart = filtered;
          if (filtered.length === 0) {
            nextHoldExpiresAt = null;
            nextVoucher = null;
          }
        }
      }

      if (pruned) {
        persistActiveHold(showId, nextCart, nextHoldExpiresAt, nextVoucher);
      }

      return {
        backendConnected: true,
        seatStatusesByShow: {
          ...s.seatStatusesByShow,
          [showId]: nextShowStatuses,
        },
        ...(pruned
          ? {
              cartSeatIds: nextCart,
              holdExpiresAt: nextHoldExpiresAt,
              appliedVoucher: nextVoucher,
            }
          : {}),
      };
    });
  },

  applyRemoteStatusUpdate: (showId, statuses) => {
    set((s) => ({
      backendConnected: true,
      seatStatusesByShow: {
        ...s.seatStatusesByShow,
        [showId]: mergeServerSeatStatuses(showId, s.seatStatusesByShow[showId], statuses),
      },
    }));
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
      seatViewOriginMode: s.cameraMode === 'seat-view' ? s.seatViewOriginMode : s.experienceMode,
      experienceMode: '3d',
      hasActivated3D: true,
      activeNav: 'seats',
      activeSeatId: seat.id,
      cameraMode: 'seat-view',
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
    if (get().seatViewOriginMode === '2d') {
      const overview = CAMERA_PRESETS[0];
      set((s) => ({
        experienceMode: '2d',
        cameraMode: 'overview',
        activePresetId: 'overview',
        cameraRequest: {
          seq: s.cameraRequest.seq + 1,
          position: overview.position,
          target: overview.target,
          fov: overview.fov ?? 56,
        },
      }));
      return;
    }
    get().goToPreset('overview');
  },

  enter3DOverview: () => {
    set({
      experienceMode: '3d',
      hasActivated3D: true,
      seatViewOriginMode: '3d',
      activeNav: 'seats',
    });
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
      const statusMap = state.seatStatusesByShow[showId] ?? {};
      const isInCart = state.cartSeatIds.includes(seatId);

      if (isInCart) {
        await executeRemoveSeatFromCart(seatId);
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

      if (state.cartSeatIds.length >= VENUE_CONFIG.maxSeatsPerOrder) {
        set({
          toastMessage: `Mỗi đơn hàng chọn tối đa ${VENUE_CONFIG.maxSeatsPerOrder} ghế.`,
        });
        return;
      }

      const nextCart = [...state.cartSeatIds, seatId];
      const holdRes = await requestSeatHold(showId, nextCart);
      const latest = get();
      if (latest.selectedShowId !== showId) {
        if (holdRes.ok) {
          void releaseSeatHold(showId, [seatId]);
        }
        return;
      }
      if (!holdRes.ok) {
        const conflictSeats = holdRes.conflictSeats ?? [];
        if (conflictSeats.length > 0) {
          set((s) => {
            const currentMap = s.seatStatusesByShow[showId] ?? {};
            const nextMap = { ...currentMap };
            for (const cid of conflictSeats) {
              if (nextMap[cid] !== 'sold') {
                nextMap[cid] = 'reserved';
              }
            }
            return {
              seatStatusesByShow: {
                ...s.seatStatusesByShow,
                [showId]: nextMap,
              },
              toastMessage:
                holdRes.error ||
                `Ghế ${conflictSeats.join(', ') || seatId} vừa được khách khác giữ chỗ.`,
            };
          });
          void get().syncServerShowState(showId);
        } else {
          set({
            toastMessage:
              holdRes.error ||
              `Ghế ${seatId} vừa được khách khác giữ chỗ.`,
          });
        }
        return;
      }

      if (
        !latest.cartSeatIds.includes(seatId) &&
        latest.cartSeatIds.length >= VENUE_CONFIG.maxSeatsPerOrder
      ) {
        void releaseSeatHold(showId, [seatId]);
        set({
          toastMessage: `Mỗi đơn hàng chọn tối đa ${VENUE_CONFIG.maxSeatsPerOrder} ghế.`,
        });
        return;
      }

      const updatedCart = latest.cartSeatIds.includes(seatId)
        ? latest.cartSeatIds
        : [...latest.cartSeatIds, seatId];
      const nextHoldExpiresAt =
        holdRes.expiresAt ?? Date.now() + VENUE_CONFIG.seatHoldDurationSeconds * 1000;

      set({
        activeSeatId: seatId,
        cartSeatIds: updatedCart,
        holdExpiresAt: nextHoldExpiresAt,
        toastMessage: `Đã thêm ghế ${seatId} (${seat.tier}) vào giỏ vé.`,
      });
      persistActiveHold(showId, updatedCart, nextHoldExpiresAt, latest.appliedVoucher);
    }),

  removeSeatFromCart: (seatId) =>
    enqueueCartMutation(() => executeRemoveSeatFromCart(seatId)),

  clearCart: () =>
    enqueueCartMutation(async () => {
      const state = get();
      const showId = state.selectedShowId;
      const releasedIds = [...state.cartSeatIds];
      if (releasedIds.length > 0) {
        await releaseSeatHold(showId, releasedIds);
      }
      clearPersistedActiveHold();
      set((s) => ({
        cartSeatIds: [],
        holdExpiresAt: null,
        appliedVoucher: null,
        ...(releasedIds.length > 0 && s.selectedShowId === showId
          ? {
              seatStatusesByShow: {
                ...s.seatStatusesByShow,
                [showId]: releaseLocalReservedStatuses(
                  s.seatStatusesByShow[showId],
                  showId,
                  releasedIds
                ),
              },
            }
          : {}),
      }));
    }),

  findAdjacentSeats: (count) =>
    enqueueCartMutation(async () => {
      const safeCount = Math.max(
        1,
        Math.min(VENUE_CONFIG.maxSeatsPerOrder, Number.isFinite(count) ? Math.floor(count) : 1)
      );
      const state = get();
      const showId = state.selectedShowId;
      const statusMap = state.seatStatusesByShow[showId] ?? {};
      const targetTier = state.filterTier;
      const targetZone = state.filterZone;
      const targetShelter = state.filterShelter;
      const targetMaxPrice = state.filterMaxPrice;
      const activeShow = DEMO_SHOWS.find((x) => x.id === showId) ?? DEMO_SHOWS[0];

      // Group seats by groupCode in seatNumber order
      const byGroup = new Map<string, typeof ALL_SEATS>();
      for (const s of ALL_SEATS) {
        if (targetTier !== 'ALL' && s.tier !== targetTier) continue;
        if (targetZone !== 'ALL' && s.zoneLabel !== targetZone) continue;
        if (targetShelter !== 'ALL' && s.shelter !== targetShelter) continue;
        if (targetMaxPrice !== null && activeShow.tierPrices[s.tier] > targetMaxPrice) continue;
        const arr = byGroup.get(s.groupCode) ?? [];
        arr.push(s);
        byGroup.set(s.groupCode, arr);
      }

      for (const [, seats] of byGroup) {
        seats.sort((a, b) => a.seatNumber - b.seatNumber);
        for (let i = 0; i <= seats.length - safeCount; i++) {
          const slice = seats.slice(i, i + safeCount);
          const consecutive = slice.every(
            (s, idx) =>
              (idx === 0 || s.seatNumber === slice[idx - 1].seatNumber + 1) &&
              (statusMap[s.id] ?? 'available') === 'available'
          );
          if (consecutive) {
            const ids = slice.map((s) => s.id);
            const res = await requestSeatHold(showId, ids);
            if (!res.ok) {
              const conflictSeats = res.conflictSeats ?? [];
              if (conflictSeats.length > 0) {
                set((s) => {
                  const currentMap = s.seatStatusesByShow[showId] ?? {};
                  const nextMap = { ...currentMap };
                  for (const cid of conflictSeats) {
                    if (nextMap[cid] !== 'sold') {
                      nextMap[cid] = 'reserved';
                    }
                  }
                  return {
                    seatStatusesByShow: {
                      ...s.seatStatusesByShow,
                      [showId]: nextMap,
                    },
                    toastMessage:
                      res.error ||
                      `Không thể giữ ${safeCount} ghế liền nhau (${conflictSeats.join(', ') || ids.join(', ')}).`,
                  };
                });
                void get().syncServerShowState(showId);
              } else {
                set({
                  toastMessage:
                    res.error ||
                    `Không thể giữ ${safeCount} ghế liền nhau (${ids.join(', ')}).`,
                });
              }
              return;
            }
            const latest = get();
            if (latest.selectedShowId !== showId) {
              void releaseSeatHold(showId, ids);
              return;
            }
            const prevCart = latest.cartSeatIds;
            const toRelease = prevCart.filter((id) => !ids.includes(id));
            if (toRelease.length > 0) {
              void releaseSeatHold(showId, toRelease);
            }
            const nextHoldExpiresAt =
              res.expiresAt ?? Date.now() + VENUE_CONFIG.seatHoldDurationSeconds * 1000;
            set((s) => ({
              activeSeatId: ids[0],
              cartSeatIds: ids,
              holdExpiresAt: nextHoldExpiresAt,
              ...(toRelease.length > 0
                ? {
                    seatStatusesByShow: {
                      ...s.seatStatusesByShow,
                      [showId]: releaseLocalReservedStatuses(
                        s.seatStatusesByShow[showId],
                        showId,
                        toRelease
                      ),
                    },
                  }
                : {}),
              toastMessage: `Đã chọn ${safeCount} ghế liền nhau: ${ids.join(', ')}`,
            }));
            persistActiveHold(showId, ids, nextHoldExpiresAt, latest.appliedVoucher);
            get().focusMap2D(ids[0]);
            if (get().experienceMode === '3d') {
              get().focusSeat(ids[0], true);
            }
            return;
          }
        }
      }
      set({
        toastMessage: `Không tìm thấy ${safeCount} ghế liền nhau còn trống theo bộ lọc hiện tại.`,
      });
    }),

  expireHoldIfNeeded: () => {
    const state = get();
    if (state.holdExpiresAt && Date.now() >= state.holdExpiresAt && state.cartSeatIds.length > 0) {
      const showId = state.selectedShowId;
      const releasedIds = [...state.cartSeatIds];
      void releaseSeatHold(showId, releasedIds);
      clearPersistedActiveHold();
      set((s) => ({
        cartSeatIds: [],
        holdExpiresAt: null,
        isBookingModalOpen: false,
        seatStatusesByShow: {
          ...s.seatStatusesByShow,
          [showId]: releaseLocalReservedStatuses(
            s.seatStatusesByShow[showId],
            showId,
            releasedIds
          ),
        },
        toastMessage: 'Hết thời gian giữ chỗ — các ghế đã được tự động giải phóng.',
      }));
    }
  },

  setFilterZone: (zone) => set({ filterZone: zone }),
  setFilterTier: (tier) => set({ filterTier: tier }),
  setFilterStatus: (status) => set({ filterStatus: status, onlyAvailable: status === 'available' }),
  setFilterShelter: (shelter) => set({ filterShelter: shelter }),
  setFilterMaxPrice: (maxPrice) => set({ filterMaxPrice: maxPrice }),
  setOnlyAvailable: (v) => set({ onlyAvailable: v, filterStatus: v ? 'available' : 'ALL' }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  openCompareModal: (seatA, seatB) =>
    set((s) => {
      const resolvedA = seatA ?? s.activeSeatId ?? s.compareSeatA;
      let resolvedB = seatB ?? (resolvedA === s.compareSeatB ? undefined : s.compareSeatB);
      if (!resolvedB || resolvedB === resolvedA) {
        const candidatePool = [
          ...s.cartSeatIds,
          'D5-10',
          'A1-10',
          'LV-04',
          'C-01',
          'B4-05',
          'E0-01',
        ];
        resolvedB =
          candidatePool.find((id) => id !== resolvedA && Boolean(SEATS_BY_ID[id])) ??
          (resolvedA === 'D5-10' ? 'A1-10' : 'D5-10');
      }
      return {
        isCompareOpen: true,
        compareSeatA: resolvedA,
        compareSeatB: resolvedB,
      };
    }),
  closeCompareModal: () => set({ isCompareOpen: false }),
  setCompareSeats: (seatA, seatB) => set({ compareSeatA: seatA, compareSeatB: seatB }),

  setBookingModalOpen: (open) => set({ isBookingModalOpen: open }),

  setCheckoutCustomer: (customer) => set({ checkoutCustomer: customer }),

  applyVoucherCode: (rawCode) => {
    if (!rawCode || !rawCode.trim()) {
      set({ appliedVoucher: null });
      const latest = get();
      persistActiveHold(latest.selectedShowId, latest.cartSeatIds, latest.holdExpiresAt, null);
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
    set({ appliedVoucher: found.code });
    const latest = get();
    persistActiveHold(latest.selectedShowId, latest.cartSeatIds, latest.holdExpiresAt, found.code);
    return { ok: true, message: `Áp dụng thành công: ${found.label}` };
  },

  completeDemoCheckout: async (customer) => {
    const state = get();
    const show = DEMO_SHOWS.find((x) => x.id === state.selectedShowId) ?? DEMO_SHOWS[0];
    if (state.cartSeatIds.length === 0) {
      return { ok: false, error: 'Giỏ vé đang trống.' };
    }

    const subtotal = state.cartSeatIds.reduce((acc, id) => {
      const seat = SEATS_BY_ID[id];
      return acc + (seat ? show.tierPrices[seat.tier] : 0);
    }, 0);

    let discount = 0;
    if (state.appliedVoucher && VOUCHERS[state.appliedVoucher]) {
      const v = VOUCHERS[state.appliedVoucher];
      discount =
        v.type === 'percent'
          ? Math.round((subtotal * v.value) / 100)
          : Math.min(subtotal, v.value);
    }
    const total = Math.max(0, subtotal - discount);

    const apiRes = await confirmDemoOrderApi({
      showId: show.id,
      seatIds: state.cartSeatIds,
      customerName: customer.name,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      voucherCode: state.appliedVoucher,
    });

    if (!apiRes.ok && !apiRes.offlineFallback) {
      return { ok: false, error: apiRes.error || 'Không thể xác nhận giữ ghế từ máy chủ.' };
    }

    const orderCode =
      apiRes.order?.orderCode ??
      `MM-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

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
      createdAt: new Date().toISOString(),
      isDemoOrder: true,
      qrPayload: JSON.stringify({
        code: orderCode,
        show: show.id,
        seats: state.cartSeatIds,
        venue: 'MO-MANG-SHOW-TAM-DAO',
        demo: true,
      }),
    };

    const nextOrders = [order, ...state.orders];
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(nextOrders));
    } catch {
      // ignore storage quota errors
    }

    const updatedShowStatuses = { ...(state.seatStatusesByShow[show.id] ?? {}) };
    for (const id of state.cartSeatIds) {
      updatedShowStatuses[id] = 'sold';
    }

    clearPersistedActiveHold();
    set({
      orders: nextOrders,
      lastCompletedOrder: order,
      cartSeatIds: [],
      holdExpiresAt: null,
      appliedVoucher: null,
      seatStatusesByShow: {
        ...state.seatStatusesByShow,
        [show.id]: updatedShowStatuses,
      },
      toastMessage: `Đặt vé mẫu thành công! Mã đơn: ${order.orderCode}`,
    });

    return { ok: true, order };
  },
  };
});
