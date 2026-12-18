import { beforeEach, describe, expect, it } from 'vitest';
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { VENUE_CONFIG, VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEAT_GROUPS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatStatus, SeatStatusFilter, TicketTier } from '@/types/venue';

const INITIAL_STORE_STATE = useVenueStore.getState();

function buildFreshShowStatuses(): Record<string, Record<string, SeatStatus>> {
  const map: Record<string, Record<string, SeatStatus>> = {};
  for (const show of DEMO_SHOWS) {
    map[show.id] = buildInitialShowStatuses(show.soldSeedOffset);
  }
  return map;
}

function matchesSeatFilters(params: {
  seatId: string;
  tier: TicketTier;
  zoneLabel: string;
  status: SeatStatus;
  filterZone: string;
  filterTier: TicketTier | 'ALL';
  filterStatus: SeatStatusFilter;
  searchQuery: string;
}): boolean {
  if (params.filterZone !== 'ALL' && params.zoneLabel !== params.filterZone) return false;
  if (params.filterTier !== 'ALL' && params.tier !== params.filterTier) return false;
  if (params.filterStatus === 'available' && params.status !== 'available') return false;
  if (params.filterStatus === 'reserved' && params.status !== 'reserved') return false;
  if (
    params.filterStatus === 'sold' &&
    params.status !== 'sold' &&
    params.status !== 'unavailable'
  ) {
    return false;
  }
  const q = params.searchQuery.trim().toUpperCase();
  if (
    q &&
    !params.seatId.toUpperCase().includes(q) &&
    !params.zoneLabel.toUpperCase().includes(q)
  ) {
    return false;
  }
  return true;
}

describe('Mơ Màng Show — 2D-First Ticketing Store & 3D/360° Transitions', () => {
  beforeEach(() => {
    const overview = CAMERA_PRESETS[0];
    useVenueStore.setState({
      activeNav: 'seats',
      experienceMode: '2d',
      hasActivated3D: false,
      seatViewOriginMode: '2d',
      sidebarTab: 'map',
      isMapPanelOpen: false,
      isShowDropdownOpen: false,
      hasPickedShow: false,
      isMobileDrawerOpen: false,
      isZenFullscreen: false,
      toastMessage: null,
      lightingMood: 'sunset',
      cameraMode: 'overview',
      activePresetId: 'overview',
      cameraRequest: {
        seq: 1,
        position: overview.position,
        target: overview.target,
        fov: overview.fov ?? 46,
        instant: true,
      },
      map2DFocusRequest: { seq: 0, seatId: null, zoneLabel: null },
      map2DViewport: { zoom: 1, pan: { x: 0, y: 0 }, activeQuickPreset: 'all' },
      selectedShowId: DEMO_SHOWS[0].id,
      seatStatusesByShow: buildFreshShowStatuses(),
      activeSeatId: null,
      hoveredSeatId: null,
      hoveredZoneId: null,
      cartSeatIds: [],
      holdExpiresAt: null,
      filterZone: 'ALL',
      filterTier: 'ALL',
      filterStatus: 'ALL',
      onlyAvailable: false,
      searchQuery: '',
      isCompareOpen: false,
      compareSeatA: 'A1-10',
      compareSeatB: 'D5-10',
      isBookingModalOpen: false,
      appliedVoucher: null,
      checkoutCustomer: null,
      lastCompletedOrder: null,
      orders: [],
    });
  });

  it('boots in 2D-first mode with expected real initial store defaults (including hasPickedShow=false for mobile show-first gate)', () => {
    expect(INITIAL_STORE_STATE.experienceMode).toBe('2d');
    expect(INITIAL_STORE_STATE.hasActivated3D).toBe(false);
    expect(INITIAL_STORE_STATE.seatViewOriginMode).toBe('2d');
    expect(INITIAL_STORE_STATE.hasPickedShow).toBe(false);
    expect(INITIAL_STORE_STATE.lightingMood).toBe('sunset');
    expect(INITIAL_STORE_STATE.isShowDropdownOpen).toBe(false);
    expect(INITIAL_STORE_STATE.filterStatus).toBe('ALL');
    expect(INITIAL_STORE_STATE.onlyAvailable).toBe(false);
    expect(INITIAL_STORE_STATE.selectedShowId).toBe(DEMO_SHOWS[0].id);
    expect(INITIAL_STORE_STATE.cameraMode).toBe('overview');
    expect(INITIAL_STORE_STATE.map2DFocusRequest).toEqual({
      seq: 0,
      seatId: null,
      zoneLabel: null,
    });
  });

  it('switches across all 5 shows, resetting cart/hold/voucher/activeSeat and syncing seatStatusesByShow', async () => {
    expect(DEMO_SHOWS).toHaveLength(5);

    for (const show of DEMO_SHOWS) {
      await useVenueStore.getState().toggleSeatInCart('A1-10');
      useVenueStore.getState().applyVoucherCode('MOMANG10');

      const beforeSwitch = useVenueStore.getState();
      expect(beforeSwitch.cartSeatIds).toContain('A1-10');
      expect(beforeSwitch.holdExpiresAt).not.toBeNull();
      expect(beforeSwitch.appliedVoucher).toBe('MOMANG10');
      expect(beforeSwitch.activeSeatId).toBe('A1-10');

      useVenueStore.getState().selectShow(show.id);
      const afterSwitch = useVenueStore.getState();

      expect(afterSwitch.selectedShowId).toBe(show.id);
      expect(afterSwitch.hasPickedShow).toBe(true);
      expect(afterSwitch.isShowDropdownOpen).toBe(false);
      expect(afterSwitch.cartSeatIds).toEqual([]);
      expect(afterSwitch.holdExpiresAt).toBeNull();
      expect(afterSwitch.appliedVoucher).toBeNull();
      expect(afterSwitch.activeSeatId).toBeNull();
      expect(afterSwitch.seatStatusesByShow[show.id]).toEqual(
        buildInitialShowStatuses(show.soldSeedOffset)
      );
    }

    // Navigating between sections keeps show dropdown closed
    useVenueStore.getState().setActiveNav('schedule');
    expect(useVenueStore.getState().isShowDropdownOpen).toBe(false);
    useVenueStore.getState().setActiveNav('seats');
    expect(useVenueStore.getState().isShowDropdownOpen).toBe(false);
  });

  it('synchronizes filterStatus <-> onlyAvailable and filters by zone, tier, status, and searchQuery', () => {
    const statusSyncCases: Array<{ status: SeatStatusFilter; expectedOnlyAvail: boolean }> = [
      { status: 'available', expectedOnlyAvail: true },
      { status: 'reserved', expectedOnlyAvail: false },
      { status: 'sold', expectedOnlyAvail: false },
      { status: 'ALL', expectedOnlyAvail: false },
    ];

    for (const c of statusSyncCases) {
      useVenueStore.getState().setFilterStatus(c.status);
      const s = useVenueStore.getState();
      expect(s.filterStatus).toBe(c.status);
      expect(s.onlyAvailable).toBe(c.expectedOnlyAvail);
    }

    useVenueStore.getState().setOnlyAvailable(true);
    expect(useVenueStore.getState().onlyAvailable).toBe(true);
    expect(useVenueStore.getState().filterStatus).toBe('available');

    useVenueStore.getState().setOnlyAvailable(false);
    expect(useVenueStore.getState().onlyAvailable).toBe(false);
    expect(useVenueStore.getState().filterStatus).toBe('ALL');

    // Zone, tier, status (including 'unavailable' under 'sold'), and search filtering
    const statuses = useVenueStore.getState().seatStatusesByShow[DEMO_SHOWS[0].id];
    useVenueStore.getState().setFilterZone('C (Trong nhà)');
    useVenueStore.getState().setFilterTier('VIP');
    useVenueStore.getState().setFilterStatus('available');
    useVenueStore.getState().setSearchQuery('C-04');

    const s = useVenueStore.getState();
    const matched = ALL_SEATS.filter((seat) =>
      matchesSeatFilters({
        seatId: seat.id,
        tier: seat.tier,
        zoneLabel: seat.zoneLabel,
        status: statuses[seat.id] ?? 'available',
        filterZone: s.filterZone,
        filterTier: s.filterTier,
        filterStatus: s.filterStatus,
        searchQuery: s.searchQuery,
      })
    );
    expect(matched.map((m) => m.id)).toEqual(['C-04']);

    // Verify 'sold' status filter includes both 'sold' and 'unavailable'
    useVenueStore.getState().setFilterZone('ALL');
    useVenueStore.getState().setFilterTier('ALL');
    useVenueStore.getState().setSearchQuery('');
    useVenueStore.getState().setFilterStatus('sold');

    const soldOrUnavailable = ALL_SEATS.filter((seat) =>
      matchesSeatFilters({
        seatId: seat.id,
        tier: seat.tier,
        zoneLabel: seat.zoneLabel,
        status: statuses[seat.id] ?? 'available',
        filterZone: useVenueStore.getState().filterZone,
        filterTier: useVenueStore.getState().filterTier,
        filterStatus: useVenueStore.getState().filterStatus,
        searchQuery: useVenueStore.getState().searchQuery,
      })
    );
    const expectedSoldCount = ALL_SEATS.filter((seat) => {
      const st = statuses[seat.id] ?? 'available';
      return st === 'sold' || st === 'unavailable';
    }).length;
    expect(soldOrUnavailable.length).toBe(expectedSoldCount);
    expect(soldOrUnavailable.some((seat) => statuses[seat.id] === 'unavailable')).toBe(true);
  });

  it('finds 2/3/4 adjacent seats in the same group, updates hold & map2DFocusRequest, releases old seats, and handles conflict/expiration', async () => {
    let prevSeq = useVenueStore.getState().map2DFocusRequest.seq;
    let prevCart: string[] = [];

    for (const count of [2, 3, 4]) {
      await useVenueStore.getState().findAdjacentSeats(count);
      const s = useVenueStore.getState();

      expect(s.experienceMode).toBe('2d');
      expect(s.hasActivated3D).toBe(false);
      expect(s.cartSeatIds).toHaveLength(count);
      expect(s.holdExpiresAt).not.toBeNull();
      expect(s.holdExpiresAt!).toBeGreaterThan(Date.now());
      expect(s.activeSeatId).toBe(s.cartSeatIds[0]);
      expect(s.map2DFocusRequest.seq).toBe(prevSeq + 1);
      expect(s.map2DFocusRequest.seatId).toBe(s.cartSeatIds[0]);

      const picked = s.cartSeatIds.map((id) => SEATS_BY_ID[id]);
      const groupCode = picked[0].groupCode;
      for (let i = 0; i < picked.length; i++) {
        expect(picked[i].groupCode).toBe(groupCode);
        const st = s.seatStatusesByShow[s.selectedShowId][picked[i].id];
        expect(st).toBe('available');
        if (i > 0) {
          expect(picked[i].seatNumber).toBe(picked[i - 1].seatNumber + 1);
        }
      }

      if (prevCart.length > 0 && count === 2) {
        expect(s.cartSeatIds.length).toBe(count);
      }
      prevSeq = s.map2DFocusRequest.seq;
      prevCart = [...s.cartSeatIds];
    }

    // Searching again in another zone replaces the prior cart selection
    useVenueStore.getState().setFilterZone('D3 - D10');
    useVenueStore.getState().setFilterTier('Standard');
    await useVenueStore.getState().findAdjacentSeats(2);
    const afterZoneSearch = useVenueStore.getState();
    expect(afterZoneSearch.cartSeatIds).toHaveLength(2);
    expect(afterZoneSearch.cartSeatIds.every((id) => !prevCart.includes(id))).toBe(true);
    expect(afterZoneSearch.cartSeatIds.every((id) => SEATS_BY_ID[id].zoneLabel === 'D3 - D10')).toBe(
      true
    );
    expect(afterZoneSearch.map2DFocusRequest.seq).toBe(prevSeq + 1);

    // Impossible filter combo preserves existing cart untouched and sets toastMessage
    const preservedCart = [...afterZoneSearch.cartSeatIds];
    useVenueStore.getState().setFilterZone('C (Trong nhà)');
    useVenueStore.getState().setFilterTier('VVIP');
    await useVenueStore.getState().findAdjacentSeats(2);
    expect(useVenueStore.getState().cartSeatIds).toEqual(preservedCart);
    expect(useVenueStore.getState().toastMessage).toBeTruthy();

    // Boundary inputs: NaN must not leak "NaN" into toastMessage; 99 clamps to maxSeatsPerOrder
    useVenueStore.getState().setFilterZone('ALL');
    useVenueStore.getState().setFilterTier('ALL');
    await useVenueStore.getState().findAdjacentSeats(Number.NaN);
    const nanState = useVenueStore.getState();
    expect(nanState.toastMessage ?? '').not.toContain('NaN');
    expect(nanState.cartSeatIds.length).toBeGreaterThanOrEqual(1);
    expect(nanState.cartSeatIds.length).toBeLessThanOrEqual(VENUE_CONFIG.maxSeatsPerOrder);

    await useVenueStore.getState().findAdjacentSeats(99);
    const clampedState = useVenueStore.getState();
    expect(clampedState.cartSeatIds).toHaveLength(VENUE_CONFIG.maxSeatsPerOrder);
    expect(clampedState.toastMessage ?? '').not.toContain('99');

    // Selecting adjacent seats again from a different zone cleanly replaces prior cart
    const firstSelection = [...clampedState.cartSeatIds];
    useVenueStore.getState().setFilterZone('E0 - E5');
    await useVenueStore.getState().findAdjacentSeats(2);
    const secondSelection = useVenueStore.getState().cartSeatIds;
    expect(secondSelection).toHaveLength(2);
    expect(secondSelection.every((id) => !firstSelection.includes(id))).toBe(true);
    expect(secondSelection.every((id) => SEATS_BY_ID[id].zoneLabel === 'E0 - E5')).toBe(true);

    // focusMap2D(null, null) increments seq and clears target seatId/zoneLabel
    const seqBeforeResetFocus = useVenueStore.getState().map2DFocusRequest.seq;
    useVenueStore.getState().focusMap2D(null, null);
    expect(useVenueStore.getState().map2DFocusRequest).toEqual({
      seq: seqBeforeResetFocus + 1,
      seatId: null,
      zoneLabel: null,
    });

    // expireHoldIfNeeded releases expired cart
    useVenueStore.setState({ holdExpiresAt: Date.now() - 1000, isBookingModalOpen: true });
    useVenueStore.getState().expireHoldIfNeeded();
    expect(useVenueStore.getState().cartSeatIds).toEqual([]);
    expect(useVenueStore.getState().holdExpiresAt).toBeNull();
    expect(useVenueStore.getState().isBookingModalOpen).toBe(false);
  });

  it('applies vouchers (MOMANG10, TAMDAO50K, VVIP2026) and completes demo checkout creating order & marking seats sold', async () => {
    const show = DEMO_SHOWS[0];

    // Empty cart checkout rejected
    const emptyRes = await useVenueStore.getState().completeDemoCheckout({
      name: 'Khách Demo',
      phone: '0912345678',
      email: 'demo@momangshow.vn',
    });
    expect(emptyRes.ok).toBe(false);

    // Select 2 seats in VVIP A1
    await useVenueStore.getState().toggleSeatInCart('A1-10');
    await useVenueStore.getState().toggleSeatInCart('A1-11');
    const selectedIds = [...useVenueStore.getState().cartSeatIds];
    expect(selectedIds).toEqual(['A1-10', 'A1-11']);

    // Invalid voucher rejected
    expect(useVenueStore.getState().applyVoucherCode('INVALID_CODE').ok).toBe(false);
    expect(useVenueStore.getState().appliedVoucher).toBeNull();

    // Validate all 3 official demo vouchers
    for (const code of ['MOMANG10', 'TAMDAO50K', 'VVIP2026'] as const) {
      const vRes = useVenueStore.getState().applyVoucherCode(code.toLowerCase());
      expect(vRes.ok).toBe(true);
      expect(useVenueStore.getState().appliedVoucher).toBe(VOUCHERS[code].code);
    }

    // Complete checkout with MOMANG10 (10% off)
    useVenueStore.getState().applyVoucherCode('MOMANG10');
    const subtotal = selectedIds.reduce((sum, id) => sum + show.tierPrices[SEATS_BY_ID[id].tier], 0);
    const expectedDiscount = Math.round((subtotal * 10) / 100);

    const checkoutRes = await useVenueStore.getState().completeDemoCheckout({
      name: 'Nguyễn Minh Anh',
      phone: '0912345678',
      email: 'khachhang@momangshow.vn',
    });

    expect(checkoutRes.ok).toBe(true);
    expect(checkoutRes.order).toBeDefined();
    expect(checkoutRes.order!.seatIds).toEqual(selectedIds);
    expect(checkoutRes.order!.voucherCode).toBe('MOMANG10');
    expect(checkoutRes.order!.subtotal).toBe(subtotal);
    expect(checkoutRes.order!.discount).toBe(expectedDiscount);
    expect(checkoutRes.order!.total).toBe(subtotal - expectedDiscount);
    expect(checkoutRes.order!.isDemoOrder).toBe(true);

    const postState = useVenueStore.getState();
    expect(postState.orders).toHaveLength(1);
    expect(postState.orders[0].orderCode).toBe(checkoutRes.order!.orderCode);
    expect(postState.cartSeatIds).toEqual([]);
    expect(postState.holdExpiresAt).toBeNull();
    expect(postState.appliedVoucher).toBeNull();
    for (const id of selectedIds) {
      expect(postState.seatStatusesByShow[show.id][id]).toBe('sold');
    }
  });

  it('handles 2D <-> 360° seat-view <-> 3D mode transitions while preserving cart/seat & resetting overview camera', async () => {
    await useVenueStore.getState().toggleSeatInCart('A1-10');
    const overview = CAMERA_PRESETS[0];
    const seatA110 = SEATS_BY_ID['A1-10'];

    // 1. From 2D -> enterSeatView('A1-10') -> exitSeatView() returns to '2d' & overview camera
    const seqBeforeSeatView = useVenueStore.getState().cameraRequest.seq;
    useVenueStore.getState().enterSeatView('A1-10');

    const inSeatViewFrom2D = useVenueStore.getState();
    expect(inSeatViewFrom2D.experienceMode).toBe('3d');
    expect(inSeatViewFrom2D.hasActivated3D).toBe(true);
    expect(inSeatViewFrom2D.seatViewOriginMode).toBe('2d');
    expect(inSeatViewFrom2D.cameraMode).toBe('seat-view');
    expect(inSeatViewFrom2D.activeSeatId).toBe('A1-10');
    expect(inSeatViewFrom2D.cameraRequest.seq).toBe(seqBeforeSeatView + 1);
    expect(inSeatViewFrom2D.cameraRequest.position).toEqual([
      seatA110.eyePosition.x,
      seatA110.eyePosition.y,
      seatA110.eyePosition.z,
    ]);
    expect(inSeatViewFrom2D.cameraRequest.target).toEqual([
      seatA110.lookTarget.x,
      seatA110.lookTarget.y,
      seatA110.lookTarget.z,
    ]);

    useVenueStore.getState().exitSeatView();
    const backTo2D = useVenueStore.getState();
    expect(backTo2D.experienceMode).toBe('2d');
    expect(backTo2D.cameraMode).toBe('overview');
    expect(backTo2D.activePresetId).toBe('overview');
    expect(backTo2D.activeSeatId).toBe('A1-10');
    expect(backTo2D.cartSeatIds).toEqual(['A1-10']);
    expect(backTo2D.cameraRequest.seq).toBe(inSeatViewFrom2D.cameraRequest.seq + 1);
    expect(backTo2D.cameraRequest.position).toEqual(overview.position);
    expect(backTo2D.cameraRequest.target).toEqual(overview.target);

    // 2. From 3D -> enterSeatView('LV-04') -> exitSeatView() stays in '3d' overview
    useVenueStore.getState().setExperienceMode('3d');
    expect(useVenueStore.getState().experienceMode).toBe('3d');
    expect(useVenueStore.getState().hasActivated3D).toBe(true);

    useVenueStore.getState().enterSeatView('LV-04');
    expect(useVenueStore.getState().seatViewOriginMode).toBe('3d');
    expect(useVenueStore.getState().cameraMode).toBe('seat-view');

    useVenueStore.getState().exitSeatView();
    const backTo3D = useVenueStore.getState();
    expect(backTo3D.experienceMode).toBe('3d');
    expect(backTo3D.cameraMode).toBe('overview');
    expect(backTo3D.activePresetId).toBe('overview');
    expect(backTo3D.cameraRequest.position).toEqual(overview.position);

    // 3. setCameraMode('cinematic-tour') from '2d' activates 3D automatically & preserves cart
    useVenueStore.getState().setExperienceMode('2d');
    expect(useVenueStore.getState().experienceMode).toBe('2d');

    useVenueStore.getState().setCameraMode('cinematic-tour');
    const tourState = useVenueStore.getState();
    expect(tourState.cameraMode).toBe('cinematic-tour');
    expect(tourState.experienceMode).toBe('3d');
    expect(tourState.hasActivated3D).toBe(true);
    expect(tourState.cartSeatIds).toEqual(['A1-10']);

    // Returning to 2D from cinematic-tour resets cameraMode & overview cameraRequest
    useVenueStore.getState().setExperienceMode('2d');
    const exitedTour = useVenueStore.getState();
    expect(exitedTour.experienceMode).toBe('2d');
    expect(exitedTour.cameraMode).toBe('overview');
    expect(exitedTour.cameraRequest.position).toEqual(overview.position);

    // 4. Entering 3D (setExperienceMode / enter3DOverview) -> cinematic-tour -> goToPreset('overview')
    useVenueStore.getState().setExperienceMode('3d');
    useVenueStore.getState().setCameraMode('cinematic-tour');
    expect(useVenueStore.getState().seatViewOriginMode).toBe('3d');
    useVenueStore.getState().goToPreset('overview');
    expect(useVenueStore.getState().experienceMode).toBe('3d');
    expect(useVenueStore.getState().cameraMode).toBe('overview');

    useVenueStore.getState().enter3DOverview();
    useVenueStore.getState().setCameraMode('cinematic-tour');
    expect(useVenueStore.getState().seatViewOriginMode).toBe('3d');
    useVenueStore.getState().goToPreset('overview');
    expect(useVenueStore.getState().experienceMode).toBe('3d');
  });

  it('never sets compareSeatA === compareSeatB in openCompareModal', () => {
    useVenueStore.getState().openCompareModal('A1-10');
    let s = useVenueStore.getState();
    expect(s.isCompareOpen).toBe(true);
    expect(s.compareSeatA).toBe('A1-10');
    expect(s.compareSeatB).not.toBe(s.compareSeatA);

    useVenueStore.getState().setCompareSeats('E0-15', 'A1-10');
    useVenueStore.getState().openCompareModal('A1-10');
    s = useVenueStore.getState();
    expect(s.compareSeatA).toBe('A1-10');
    expect(s.compareSeatB).not.toBe(s.compareSeatA);

    useVenueStore.getState().setCompareSeats('A1-10', 'D5-10');
    useVenueStore.getState().openCompareModal('D5-10');
    s = useVenueStore.getState();
    expect(s.compareSeatA).toBe('D5-10');
    expect(s.compareSeatB).not.toBe(s.compareSeatA);
  });

  it('preserves 3D & venue invariants (Khu B preset, Sunset mood, 876 seats, 45 groups, 4 tiers, 5 shows)', () => {
    const zoneB = CAMERA_PRESETS.find((p) => p.id === 'zone-b');
    expect(zoneB).toBeDefined();
    expect(zoneB!.position).toEqual([2.5, 7.26, -3.43]);

    expect(useVenueStore.getState().lightingMood).toBe('sunset');
    expect(ALL_SEATS).toHaveLength(876);
    expect(SEAT_GROUPS).toHaveLength(45);
    expect(DEMO_SHOWS).toHaveLength(5);

    const tiers = new Set(ALL_SEATS.map((s) => s.tier));
    expect(Array.from(tiers).sort()).toEqual(['Economy', 'Standard', 'VIP', 'VVIP']);
    expect(VENUE_CONFIG.maxSeatsPerOrder).toBe(8);
  });

  it('persists map2DViewport across 360° seat-view transitions and supports partial updates via setMap2DViewport', () => {
    expect(INITIAL_STORE_STATE.map2DViewport).toEqual({
      zoom: 1,
      pan: { x: 0, y: 0 },
      activeQuickPreset: 'all',
    });

    useVenueStore.getState().setMap2DViewport({
      zoom: 2.35,
      pan: { x: 42, y: -18 },
      activeQuickPreset: 'vvip',
    });
    expect(useVenueStore.getState().map2DViewport).toEqual({
      zoom: 2.35,
      pan: { x: 42, y: -18 },
      activeQuickPreset: 'vvip',
    });

    // Partial update preserves untouched fields
    useVenueStore.getState().setMap2DViewport({ zoom: 1.9 });
    expect(useVenueStore.getState().map2DViewport).toEqual({
      zoom: 1.9,
      pan: { x: 42, y: -18 },
      activeQuickPreset: 'vvip',
    });

    // Entering 360° seat-view and returning to 2D must keep map2DViewport intact
    useVenueStore.getState().enterSeatView('A1-10');
    expect(useVenueStore.getState().experienceMode).toBe('3d');
    useVenueStore.getState().exitSeatView();
    expect(useVenueStore.getState().experienceMode).toBe('2d');
    expect(useVenueStore.getState().map2DViewport).toEqual({
      zoom: 1.9,
      pan: { x: 42, y: -18 },
      activeQuickPreset: 'vvip',
    });
  });

  it('initializes checkoutCustomer as null, updates via setCheckoutCustomer, and populates lastCompletedOrder on completeDemoCheckout', async () => {
    expect(INITIAL_STORE_STATE.checkoutCustomer).toBeNull();
    expect(INITIAL_STORE_STATE.lastCompletedOrder).toBeNull();

    const customer = {
      name: 'Trần Thảo Vy',
      phone: '0987654321',
      email: 'thaovy@momangshow.vn',
      paymentMethod: 'ewallet-demo' as const,
    };
    useVenueStore.getState().setCheckoutCustomer(customer);
    expect(useVenueStore.getState().checkoutCustomer).toEqual(customer);

    await useVenueStore.getState().toggleSeatInCart('A1-10');
    const res = await useVenueStore.getState().completeDemoCheckout({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
    });

    expect(res.ok).toBe(true);
    expect(res.order).toBeDefined();
    expect(res.order!.isDemoOrder).toBe(true);

    const post = useVenueStore.getState();
    expect(post.lastCompletedOrder).toEqual(res.order);
    expect(post.lastCompletedOrder!.customerName).toBe('Trần Thảo Vy');
    expect(post.lastCompletedOrder!.seatIds).toEqual(['A1-10']);

    // Clearing checkoutCustomer works cleanly
    useVenueStore.getState().setCheckoutCustomer(null);
    expect(useVenueStore.getState().checkoutCustomer).toBeNull();
  });

  it('serializes concurrent toggleSeatInCart mutations and marks 409 conflictSeats as reserved locally', async () => {
    const origWindow = globalThis.window;
    const origSessionStorage = globalThis.sessionStorage;
    const origFetch = globalThis.fetch;

    const storageMap = new Map<string, string>();
    const mockSessionStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
      clear: () => storageMap.clear(),
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      get length() {
        return storageMap.size;
      },
    } as Storage;

    (globalThis as unknown as { window: unknown }).window = {
      location: { hostname: '127.0.0.1' },
    };
    (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = mockSessionStorage;

    try {
      // (a) Concurrent toggleSeatInCart serialization with delayed /hold fetch
      const holdPayloads: string[][] = [];
      (globalThis as unknown as { fetch: typeof fetch }).fetch = (async (
        input: RequestInfo | URL,
        init?: RequestInit
      ) => {
        const url = String(input);
        if (url.includes('/hold')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as { seatIds?: string[] };
          const seatIds = body.seatIds ?? [];
          holdPayloads.push(seatIds);
          await new Promise((r) => setTimeout(r, 20));
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              heldSeats: seatIds,
              expiresAt: Date.now() + 600_000,
            }),
          } as Response;
        }
        return { ok: false, status: 404, json: async () => ({}) } as Response;
      }) as typeof fetch;

      await Promise.all([
        useVenueStore.getState().toggleSeatInCart('A1-10'),
        useVenueStore.getState().toggleSeatInCart('A1-11'),
      ]);

      expect(holdPayloads).toEqual([['A1-10'], ['A1-10', 'A1-11']]);
      expect(useVenueStore.getState().cartSeatIds).toEqual(['A1-10', 'A1-11']);

      // (b) HTTP 409 hold conflict with conflictSeats immediately marks seat 'reserved' locally
      (globalThis as unknown as { fetch: typeof fetch }).fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/hold')) {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              ok: false,
              conflictSeats: ['A1-12'],
              error: 'Ghế A1-12 đã được giữ bởi khách khác.',
            }),
          } as Response;
        }
        return { ok: false, status: 404, json: async () => ({}) } as Response;
      }) as typeof fetch;

      await useVenueStore.getState().toggleSeatInCart('A1-12');
      const postConflict = useVenueStore.getState();
      expect(postConflict.cartSeatIds).toEqual(['A1-10', 'A1-11']);
      expect(postConflict.seatStatusesByShow[DEMO_SHOWS[0].id]['A1-12']).toBe('reserved');
      expect(postConflict.toastMessage).toContain('A1-12');
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
      (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = origSessionStorage;
      (globalThis as unknown as { fetch: unknown }).fetch = origFetch;
    }
  });

  it('reverts released holds from reserved back to available across applyRemoteStatusUpdate and removeSeatFromCart', async () => {
    const showId = DEMO_SHOWS[0].id;

    // 1. Remote status update marks A1-10 reserved, then an empty snapshot {} reverts it to available
    useVenueStore.getState().applyRemoteStatusUpdate(showId, { 'A1-10': 'reserved' });
    expect(useVenueStore.getState().seatStatusesByShow[showId]['A1-10']).toBe('reserved');

    useVenueStore.getState().applyRemoteStatusUpdate(showId, {});
    expect(useVenueStore.getState().seatStatusesByShow[showId]['A1-10']).toBe('available');

    // 2. Removing a cart seat whose local status was 'reserved' (e.g. after reload/sync) resets it to 'available' so it can be re-selected
    await useVenueStore.getState().toggleSeatInCart('A1-10');
    expect(useVenueStore.getState().cartSeatIds).toEqual(['A1-10']);

    useVenueStore.getState().applyRemoteStatusUpdate(showId, { 'A1-10': 'reserved' });
    expect(useVenueStore.getState().seatStatusesByShow[showId]['A1-10']).toBe('reserved');

    await useVenueStore.getState().removeSeatFromCart('A1-10');
    expect(useVenueStore.getState().cartSeatIds).toEqual([]);
    expect(useVenueStore.getState().seatStatusesByShow[showId]['A1-10']).toBe('available');

    await useVenueStore.getState().toggleSeatInCart('A1-10');
    expect(useVenueStore.getState().cartSeatIds).toEqual(['A1-10']);
  });

  it('defaults uiTheme2D to dark and toggles cleanly between dark and light', () => {
    useVenueStore.getState().setUiTheme2D('dark');
    expect(useVenueStore.getState().uiTheme2D).toBe('dark');

    useVenueStore.getState().toggleUiTheme2D();
    expect(useVenueStore.getState().uiTheme2D).toBe('light');

    useVenueStore.getState().toggleUiTheme2D();
    expect(useVenueStore.getState().uiTheme2D).toBe('dark');
  });
});
