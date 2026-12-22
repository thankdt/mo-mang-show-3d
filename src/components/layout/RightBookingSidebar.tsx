import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  Check,
  Eye,
  List,
  Map as MapIcon,
  Plus,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { formatShowDisplayName } from '@/components/ui/SmartPosterImage';
import { ALL_SEATS, MACRO_ZONES, SEATS_BY_ID } from '@/data/seatsData';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { useVenueStore } from '@/store/useVenueStore';
import {
  getEffectiveSeatPricing,
  getShowActiveTiers,
  getShowPriceRange,
  getShowTierColor,
} from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW, getShowLifecycle } from '@/utils/showLifecycle';
import type { TicketTier } from '@/types/venue';

function formatCountdown(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const COMPACT_ZONE_LABELS: Record<string, string> = {
  'A3 (Lưới)': 'A3 Lưới',
  'C (Trong nhà)': 'Khu C',
  'A4 - A5': 'A4 – A5',
  'A7 - A9': 'A7 – A9',
  'B1 - B4': 'B1 – B4',
  'B5 - B6': 'B5 – B6',
  'B7 - B12': 'B7 – B12',
  'D1 - D2': 'D1 – D2',
  'D3 - D10': 'D3 – D10',
  'E0 - E5': 'E0 – E5',
  'E7 - E12': 'E7 – E12',
};

/**
 * V5.1 FLOATING LIQUID-GLASS 2D SEAT MAP & BOOKING PANEL:
 * - On Mobile Primary 2D (`isMobilePrimary2D`): Flagship single-screen native-app layout with
 *   slim 1-row utility bar, collapsible search, full-bleed official Mơ Màng floorplan,
 *   interactive 1-row tier filter legend, 1-row swipeable auto-zoom zone rail, contextual
 *   floating seat/cart tray, and slim thumb-first bottom action dock.
 * - On Desktop: Floats gracefully as a rounded glass card on the right when "Sơ đồ 2D" is open.
 */
export function RightBookingSidebar({
  isDrawer = false,
  isMobilePrimary2D = false,
  onSwitchTo3D,
}: {
  isDrawer?: boolean;
  isMobilePrimary2D?: boolean;
  onSwitchTo3D?: () => void;
}) {
  const sidebarTab = useVenueStore((s) => s.sidebarTab);
  const setSidebarTab = useVenueStore((s) => s.setSidebarTab);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const setMapPanelOpen = useVenueStore((s) => s.setMapPanelOpen);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const overrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterTier = useVenueStore((s) => s.filterTier);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const isBookingModalOpen = useVenueStore((s) => s.isBookingModalOpen);
  const isCompareOpen = useVenueStore((s) => s.isCompareOpen);

  const setFilterZone = useVenueStore((s) => s.setFilterZone);
  const setFilterTier = useVenueStore((s) => s.setFilterTier);
  const setOnlyAvailable = useVenueStore((s) => s.setOnlyAvailable);
  const setSearchQuery = useVenueStore((s) => s.setSearchQuery);
  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);

  const [now, setNow] = useState(Date.now());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const zoneRailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!holdExpiresAt) return;
    const t = setInterval(() => {
      setNow(Date.now());
      expireHoldIfNeeded();
    }, 1000);
    return () => clearInterval(t);
  }, [holdExpiresAt, expireHoldIfNeeded]);

  useEffect(() => {
    if (isDrawer || isMobilePrimary2D || !isMapPanelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBookingModalOpen && !isCompareOpen) {
        setMapPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawer, isMobilePrimary2D, isMapPanelOpen, isBookingModalOpen, isCompareOpen, setMapPanelOpen]);

  useEffect(() => {
    const rail = zoneRailRef.current;
    if (!rail) return;
    const activeChip = rail.querySelector<HTMLElement>(`[data-zone="${CSS.escape(filterZone)}"]`);
    if (activeChip) {
      activeChip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [filterZone]);

  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? EMPTY_UPCOMING_SHOW;
  const showActiveTiers = useMemo(() => getShowActiveTiers(show), [show]);
  const showLifecycle = getShowLifecycle(show);
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;

  useEffect(() => {
    if (filterTier !== 'ALL' && !showActiveTiers.includes(filterTier)) {
      setFilterTier('ALL');
    }
  }, [filterTier, showActiveTiers, setFilterTier]);

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return ALL_SEATS.filter((s) => {
      const effTier = getEffectiveSeatPricing(show, s, overrides).tier;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && effTier !== filterTier) return false;
      if (onlyAvailable && (statuses[s.id] ?? 'available') !== 'available') return false;
      if (q && !s.id.toUpperCase().includes(q) && !s.zoneLabel.toUpperCase().includes(q)) return false;
      return true;
    }).sort((a, b) =>
      a.groupCode === b.groupCode ? a.seatNumber - b.seatNumber : a.groupCode.localeCompare(b.groupCode, 'en', { numeric: true })
    );
  }, [show, filterZone, filterTier, onlyAvailable, searchQuery, statuses, overrides]);

  const seatAvailability = useMemo(() => {
    let totalAvailable = 0;
    const byTier: Record<TicketTier, number> = {
      VVIP: 0,
      VIP: 0,
      Standard: 0,
      Economy: 0,
    };
    const byZone: Record<string, number> = {};
    for (const s of ALL_SEATS) {
      if ((statuses[s.id] ?? 'available') === 'available') {
        totalAvailable += 1;
        const effTier = getEffectiveSeatPricing(show, s, overrides).tier;
        byTier[effTier] = (byTier[effTier] ?? 0) + 1;
        byZone[s.zoneLabel] = (byZone[s.zoneLabel] ?? 0) + 1;
      }
    }
    return { totalAvailable, byTier, byZone };
  }, [show, statuses, overrides]);

  const displayPrice = useMemo(() => {
    if (cartSeatIds.length > 0) {
      return cartSeatIds.reduce((sum, id) => {
        const s = SEATS_BY_ID[id];
        return sum + (s ? getEffectiveSeatPricing(show, s, overrides).price : 0);
      }, 0);
    }
    return activeSeat ? getEffectiveSeatPricing(show, activeSeat, overrides).price : getShowPriceRange(show).min;
  }, [cartSeatIds, activeSeat, show, overrides]);

  const handleBookNow = async () => {
    if (!showLifecycle.isBookable && cartSeatIds.length === 0) {
      if (onSwitchTo3D) onSwitchTo3D();
      return;
    }
    if (cartSeatIds.length === 0) {
      if (activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available') {
        await toggleSeatInCart(activeSeat.id);
      } else {
        findAdjacentSeats(1);
        return;
      }
    }
    if (isDrawer) setMobileDrawerOpen(false);
    else setMapPanelOpen(false);
    setBookingModalOpen(true);
  };

  if (!isDrawer && (isZenFullscreen || !isMapPanelOpen)) return null;

  // ============================================================================
  // FLAGSHIP DEDICATED MOBILE 2D SINGLE-SCREEN LAYOUT (Zero Clutter, Max Map Area!)
  // ============================================================================
  if (isMobilePrimary2D) {
    const showSearchInput = mobileSearchOpen || searchQuery.trim().length > 0;
    const statusBadge = showLifecycle.isBookable
      ? null
      : { label: showLifecycle.label, className: showLifecycle.darkBadgeClass };

    return (
      <div className="w-full h-full flex flex-col bg-[#060C1B] text-white overflow-hidden">
        {/* 1. Frameless Hairline Sub-Bar (~30px — clean underline tabs + minimal micro-actions) */}
        <div className="shrink-0 px-2.5 h-[32px] bg-[#060C1C] border-b border-white/[0.08] flex items-center justify-between gap-2">
          {/* Clean Frameless Underline Tabs: Sơ đồ | Danh sách */}
          <div className="flex items-stretch h-full gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('map')}
              className={`relative px-0.5 text-[11px] font-semibold flex items-center gap-1 transition ${
                sidebarTab === 'map' ? 'text-[#F9DE91]' : 'text-white/55 active:text-white'
              }`}
            >
              <MapIcon className="w-3 h-3" />
              <span>Sơ đồ</span>
              {sidebarTab === 'map' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#E8B951]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('list')}
              className={`relative px-0.5 text-[11px] font-semibold flex items-center gap-1 transition ${
                sidebarTab === 'list' ? 'text-[#F9DE91]' : 'text-white/55 active:text-white'
              }`}
            >
              <List className="w-3 h-3" />
              <span>Danh sách</span>
              {sidebarTab === 'list' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#E8B951]" />
              )}
            </button>
          </div>

          {/* Right Micro-Actions: 2 liền · Trống · Search */}
          <div className="flex items-center gap-1 min-w-0">
            {showLifecycle.isBookable && (
              <button
                type="button"
                onClick={() => findAdjacentSeats(2)}
                className="h-[22px] px-2 rounded-md bg-[#E8B951]/[0.12] active:bg-[#E8B951]/25 text-[10px] font-semibold text-[#F9DE91] flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                title="Tự chọn 2 ghế liền nhau"
              >
                <Users className="w-2.5 h-2.5 shrink-0" />
                <span>2 liền</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setOnlyAvailable(!onlyAvailable)}
              className={`h-[22px] px-2 rounded-md text-[10px] font-semibold transition whitespace-nowrap shrink-0 flex items-center gap-1 ${
                onlyAvailable
                  ? 'bg-emerald-500/[0.20] text-emerald-200'
                  : 'bg-white/[0.06] text-white/75'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  onlyAvailable ? 'bg-emerald-400' : 'bg-white/35'
                }`}
              />
              <span>Trống</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (showSearchInput) {
                  setSearchQuery('');
                  setMobileSearchOpen(false);
                } else {
                  setMobileSearchOpen(true);
                }
              }}
              aria-label="Tìm mã ghế"
              className={`w-[22px] h-[22px] rounded-md flex items-center justify-center shrink-0 transition ${
                showSearchInput
                  ? 'bg-[#E8B951]/[0.22] text-[#F9DE91]'
                  : 'bg-white/[0.06] text-white/75'
              }`}
            >
              {showSearchInput ? <X className="w-3 h-3" /> : <Search className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Collapsible Inline Search Input (ONLY takes space when user taps magnifying glass!) */}
        {showSearchInput && (
          <div className="shrink-0 px-2.5 py-1.5 bg-[#081126] border-b border-white/10 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                id="seat-search-mobile-2d"
                name="seatSearch"
                aria-label="Tìm mã ghế"
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nhập mã ghế (VD: A1-10, A2-06, D5-10)..."
                className="w-full pl-8 pr-8 py-2 rounded-xl bg-black/45 border border-[#E8B951]/40 text-[14px] sm:text-xs text-white placeholder:text-white/40 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2. HERO FLEX-1 MAIN AREA: Full-Bleed Official 2D Map (guaranteed crisp height) OR Full-Height Seat List */}
        <div
          className={`flex-1 flex flex-col overflow-hidden ${
            sidebarTab === 'map' ? 'min-h-[235px]' : 'min-h-0'
          }`}
        >
          {sidebarTab === 'map' ? (
            <InteractiveSeatMap2D mobileHero statusBadge={statusBadge} />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] bg-[#070D1D]">
              {filteredSeats.slice(0, 150).map((seat) => {
                const st = statuses[seat.id] ?? 'available';
                const inCart = cartSeatIds.includes(seat.id);
                const eff = getEffectiveSeatPricing(show, seat, overrides);
                return (
                  <div
                    key={seat.id}
                    onClick={() => focusSeat(seat.id, true)}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition ${
                      activeSeatId === seat.id ? 'bg-[#E8B951]/[0.14]' : 'active:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-white">
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: getShowTierColor(show, eff.tier) }}
                        />
                        <span>{seat.id}</span>
                        <span className="text-[10.5px] text-white/55 font-normal truncate">
                          • {seat.zoneLabel}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#F9DE91]/90 font-medium mt-0.5">
                        {eff.price.toLocaleString('vi-VN')}đ{' '}
                        <span className="text-white/45 font-normal">• ~{seat.distanceToStage}m</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          enterSeatView(seat.id);
                        }}
                        title="Ngồi thử 3D"
                        className="px-2 py-1.5 rounded-lg bg-white/[0.08] text-[#F9DE91] text-[10.5px] font-semibold flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" /> 3D
                      </button>
                      <button
                        type="button"
                        disabled={st !== 'available' && !inCart}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleSeatInCart(seat.id);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[10.5px] font-bold transition ${
                          inCart
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                            : st === 'available'
                              ? 'bg-[#E8B951] text-[#141008]'
                              : 'bg-white/5 text-white/30 cursor-not-allowed'
                        }`}
                      >
                        {inCart ? 'Đã chọn' : st === 'available' ? 'Chọn' : st === 'sold' ? 'Hết' : 'Giữ'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredSeats.length === 0 && (
                <div className="py-12 text-center text-xs text-white/50">
                  Không tìm thấy ghế phù hợp bộ lọc hiện tại.
                </div>
              )}
              {filteredSeats.length > 150 && (
                <div className="py-2.5 text-center text-[10.5px] text-white/50">
                  Đang hiện 150/{filteredSeats.length} ghế — bấm biểu tượng 🔍 để tìm nhanh theo mã.
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Scientific Full 3x5 Zone Grid on Map Tab (All 15 zones visible at once — eliminates empty sky void!); Slim 1-Row Rail on List Tab */}
        {sidebarTab === 'map' ? (
          <div
            className={`shrink-0 bg-gradient-to-b from-[#071024] to-[#060C1C] border-t border-white/[0.10] px-2.5 pt-2 pb-2 max-h-[40dvh] overflow-y-auto ${
              !showLifecycle.isBookable && cartSeatIds.length === 0 && !activeSeat ? 'pb-safe' : ''
            }`}
          >
            <div className="flex items-center justify-between px-0.5 mb-1.5">
              <span className="text-[9.5px] uppercase tracking-[0.15em] font-bold text-white/45">
                Phóng to nhanh theo khu
              </span>
              {filterZone !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => setFilterZone('ALL')}
                  className="text-[10.5px] font-semibold text-[#F9DE91] active:opacity-80"
                >
                  Về toàn cảnh
                </button>
              ) : (
                <span className="text-[10px] text-white/40">Chạm khu để phóng to</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-zone="ALL"
                onClick={() => setFilterZone('ALL')}
                className={`rounded-lg px-1.5 py-1.5 border text-center transition active:scale-[0.97] flex flex-col items-center justify-center ${
                  filterZone === 'ALL'
                    ? 'bg-gradient-to-b from-[#F3CE74] to-[#D49E35] text-[#141008] border-[#F9DE91] shadow-[0_3px_10px_rgba(232,185,81,0.28)]'
                    : 'bg-white/[0.04] text-white/85 border-white/[0.08]'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight">Tất cả</span>
                <span
                  className={`text-[9.5px] tabular-nums leading-tight mt-0.5 ${
                    filterZone === 'ALL' ? 'text-[#141008]/75 font-semibold' : 'text-white/45'
                  }`}
                >
                  {seatAvailability.totalAvailable} trống
                </span>
              </button>
              {MACRO_ZONES.map((z) => {
                const active = filterZone === z.label;
                const shortLabel = COMPACT_ZONE_LABELS[z.label] ?? z.label;
                const zoneAvail = seatAvailability.byZone[z.label] ?? 0;
                const soldOut = zoneAvail === 0;
                return (
                  <button
                    key={z.label}
                    data-zone={z.label}
                    type="button"
                    onClick={() => setFilterZone(active ? 'ALL' : z.label)}
                    className={`rounded-lg px-1.5 py-1.5 border text-center transition active:scale-[0.97] flex flex-col items-center justify-center min-w-0 ${
                      active
                        ? 'bg-gradient-to-b from-[#E8B951]/25 to-[#C9922A]/[0.12] text-[#F9DE91] border-[#E8B951]/75 shadow-[0_3px_10px_rgba(232,185,81,0.18)]'
                        : soldOut
                          ? 'bg-white/[0.02] text-white/40 border-white/[0.05]'
                          : 'bg-white/[0.04] text-white/85 border-white/[0.08]'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                      {shortLabel}
                    </span>
                    <span
                      className={`text-[9.5px] tabular-nums leading-tight mt-0.5 ${
                        active
                          ? 'text-[#F9DE91]/85 font-semibold'
                          : soldOut
                            ? 'text-rose-300/60'
                            : 'text-white/45'
                      }`}
                    >
                      {soldOut ? 'Hết chỗ' : `${zoneAvail} trống`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            className={`shrink-0 bg-[#060D20] border-t border-white/10 px-2.5 py-2 ${
              !showLifecycle.isBookable && cartSeatIds.length === 0 && !activeSeat ? 'pb-safe' : ''
            }`}
          >
            <div
              ref={zoneRailRef}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory"
            >
              <button
                type="button"
                data-zone="ALL"
                onClick={() => setFilterZone('ALL')}
                className={`shrink-0 snap-start px-3 py-1 rounded-full text-[11px] border transition whitespace-nowrap ${
                  filterZone === 'ALL'
                    ? 'bg-[#E8B951] text-[#141008] border-[#F9DE91] font-bold shadow-[0_2px_10px_rgba(232,185,81,0.3)]'
                    : 'bg-white/[0.05] text-white/75 border-white/10 font-medium'
                }`}
              >
                Tất cả
              </button>
              {MACRO_ZONES.map((z) => {
                const active = filterZone === z.label;
                const shortLabel = COMPACT_ZONE_LABELS[z.label] ?? z.label;
                return (
                  <button
                    key={z.label}
                    data-zone={z.label}
                    type="button"
                    onClick={() => setFilterZone(active ? 'ALL' : z.label)}
                    className={`shrink-0 snap-start px-2.5 py-1 rounded-full text-[11px] border transition whitespace-nowrap ${
                      active
                        ? 'bg-[#E8B951]/[0.22] text-[#F9DE91] border-[#E8B951]/70 font-bold shadow-sm'
                        : 'bg-white/[0.05] text-white/75 border-white/10 font-medium'
                    }`}
                  >
                    {shortLabel} <span className="opacity-55 text-[10px]">({z.count})</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Contextual Compact Seat Inspector / Active Cart Strip (Only visible when needed!) */}
        {activeSeat && (() => {
          const seatStatus = statuses[activeSeat.id] ?? 'available';
          const inCart = cartSeatIds.includes(activeSeat.id);
          const isUnavailable = seatStatus !== 'available' && !inCart;
          const activeEff = getEffectiveSeatPricing(show, activeSeat, overrides);
          return (
            <div
              className={`shrink-0 px-2.5 py-2 bg-[#0B152C] border-t border-[#E8B951]/35 flex items-center justify-between gap-2 ${
                !showLifecycle.isBookable && cartSeatIds.length === 0 ? 'pb-safe' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: getShowTierColor(show, activeEff.tier) }}
                  />
                  <span className="truncate">Ghế {activeSeat.id}</span>
                  <span className="text-[#F9DE91] shrink-0">
                    • {activeEff.price.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <div className="text-[10px] text-white/60 truncate">
                  {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m tới sân khấu
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => enterSeatView(activeSeat.id)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-[#E8B951]/40 text-[10.5px] font-semibold text-[#F9DE91] flex items-center gap-1 active:scale-95 transition"
                >
                  <Eye className="w-3 h-3" /> 3D
                </button>
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeat.id)}
                  aria-label="So sánh 2 ghế"
                  className="p-1.5 rounded-xl bg-white/[0.08] text-white/80 active:scale-95 transition"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" />
                </button>
                <button
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => void toggleSeatInCart(activeSeat.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold flex items-center gap-1 transition active:scale-95 ${
                    inCart
                      ? 'bg-emerald-500/[0.22] text-emerald-200 border border-emerald-400/50'
                      : isUnavailable
                        ? 'bg-white/5 text-white/35 cursor-not-allowed'
                        : 'gold-cta'
                  }`}
                >
                  {inCart ? (
                    <>
                      <Check className="w-3 h-3" /> Đã chọn
                    </>
                  ) : seatStatus === 'sold' ? (
                    'Hết'
                  ) : (
                    <>
                      <Plus className="w-3 h-3" /> Chọn
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => focusSeat(null)}
                  aria-label="Đóng thẻ ghế"
                  className="p-1 rounded-lg text-white/45 active:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {cartSeatIds.length > 0 && (
          <div className="shrink-0 px-2.5 py-1.5 bg-[#15120A] border-t border-[#E8B951]/30 flex items-center gap-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
              {cartSeatIds.map((id) => {
                const s = SEATS_BY_ID[id];
                const effTier = s ? getEffectiveSeatPricing(show, s, overrides).tier : null;
                return (
                  <span
                    key={id}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-black/50 text-[#F9DE91] border border-[#E8B951]/45"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: effTier ? getShowTierColor(show, effTier) : '#E8B951' }}
                    />
                    {id}
                    <button
                      type="button"
                      onClick={() => void removeSeatFromCart(id)}
                      aria-label={`Bỏ ghế ${id}`}
                      className="text-white/60 active:text-red-300"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
            {holdExpiresAt && (
              <span className="shrink-0 font-mono text-[10.5px] font-bold text-amber-300">
                ⏱ {formatCountdown(holdExpiresAt - now)}
              </span>
            )}
          </div>
        )}

        {/* 5. Slim Single-Row Thumb-First Bottom Action Dock (Hidden for ended/non-bookable shows to avoid accidental taps!) */}
        {(showLifecycle.isBookable || cartSeatIds.length > 0) && (
          <div className="shrink-0 px-3 py-2.5 pb-safe bg-[#050A17] border-t border-white/[0.12] flex items-center justify-between gap-2.5">
            <div className="min-w-0 leading-tight">
              <div className="text-[10px] text-white/60 truncate">
                {cartSeatIds.length > 0
                  ? `Tạm tính (${cartSeatIds.length} ghế)`
                  : 'Chạm ghế trên sơ đồ • Từ'}
              </div>
              <div className="text-[16px] font-bold text-[#F9DE91] tracking-tight truncate">
                {displayPrice.toLocaleString('vi-VN')}đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleBookNow()}
              className="shrink-0 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-[0.97] cursor-pointer gold-cta shadow-[0_6px_20px_rgba(232,185,81,0.3)]"
            >
              {cartSeatIds.length > 0 ? (
                <>
                  <Ticket className="w-4 h-4" />
                  <span>Đặt vé ({cartSeatIds.length})</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gợi ý ghế đẹp</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // DESKTOP LARGE CENTERED 2D SEAT-MAP POPUP MODAL
  // ============================================================================
  if (!isDrawer) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sơ đồ ghế 2D Mơ Màng Show"
        className="pointer-events-auto hidden lg:flex fixed inset-0 z-40 items-center justify-center p-4 xl:p-6 bg-black/75 backdrop-blur-md"
        onClick={() => setMapPanelOpen(false)}
      >
        <div
          className="w-full max-w-[1340px] h-[90vh] max-h-[860px] rounded-3xl bg-[#070E1F]/[0.98] border border-[#E8B951]/35 shadow-[0_24px_90px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Popup Header */}
          <div className="shrink-0 px-5 py-3 border-b border-white/10 bg-[#050A18]/90 flex items-center justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E8B951]/[0.18] border border-[#E8B951]/45 flex items-center justify-center shrink-0">
                <MapIcon className="w-4 h-4 text-[#F9DE91]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white truncate">
                    {formatShowDisplayName(show.artist)}
                  </h2>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none ${showLifecycle.darkBadgeClass}`}
                  >
                    {showLifecycle.shortBadge}
                  </span>
                </div>
                <p className="text-[11px] text-white/60 truncate">
                  {show.dateLabel} • {show.timeLabel} • Nhấn ghế để chọn, nhấn đúp để ngồi thử 360°
                </p>
              </div>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/45 border border-white/10 w-[240px] shrink-0">
              <button
                type="button"
                onClick={() => setSidebarTab('map')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  sidebarTab === 'map'
                    ? 'bg-[#E8B951]/[0.22] text-[#F9DE91] border border-[#E8B951]/50'
                    : 'text-white/65 hover:text-white border border-transparent'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" /> Sơ đồ 2D
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('list')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  sidebarTab === 'list'
                    ? 'bg-[#E8B951]/[0.22] text-[#F9DE91] border border-[#E8B951]/50'
                    : 'text-white/65 hover:text-white border border-transparent'
                }`}
              >
                <List className="w-3.5 h-3.5" /> Danh sách
              </button>
            </div>

            {/* Right Quick Actions & Close */}
            <div className="flex items-center gap-2 shrink-0">
              {showLifecycle.isBookable && (
                <button
                  type="button"
                  onClick={() => findAdjacentSeats(2)}
                  title="Tự động chọn 2 ghế liền nhau còn trống"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8B951]/15 hover:bg-[#E8B951]/25 border border-[#E8B951]/40 text-xs font-semibold text-[#F9DE91] transition cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" /> 2 ghế liền
                </button>
              )}
              <button
                type="button"
                onClick={() => setMapPanelOpen(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-semibold text-white/85 hover:text-white transition cursor-pointer"
                aria-label="Đóng sơ đồ 2D"
              >
                <X className="w-4 h-4" />
                <span>Đóng</span>
              </button>
            </div>
          </div>

          {/* Spacious 2-Column Split Body */}
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* LEFT HERO PANEL: Large Interactive 2D SVG Map OR Spacious 2-Column Seat List */}
            <div className="flex-1 min-w-0 min-h-0 p-2 bg-[#040B1F]/90 flex flex-col overflow-hidden">
              {sidebarTab === 'map' ? (
                <InteractiveSeatMap2D fillHeight />
              ) : (
                <div className="flex-1 min-h-0 rounded-2xl bg-black/35 border border-white/10 overflow-y-auto p-3">
                  <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
                    {filteredSeats.slice(0, 180).map((seat) => {
                      const st = statuses[seat.id] ?? 'available';
                      const inCart = cartSeatIds.includes(seat.id);
                      const eff = getEffectiveSeatPricing(show, seat, overrides);
                      const price = eff.price;
                      return (
                        <div
                          key={seat.id}
                          onClick={() => focusSeat(seat.id, true)}
                          className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                            activeSeatId === seat.id
                              ? 'bg-[#E8B951]/[0.18] border-[#E8B951]/55'
                              : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold text-white">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: getShowTierColor(show, eff.tier) }}
                              />
                              <span>{seat.id}</span>
                              <span className="text-[10px] text-white/50 font-normal truncate">
                                • {seat.zoneLabel}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-white/60 tabular-nums mt-0.5">
                              ~{seat.distanceToStage}m • {price.toLocaleString('vi-VN')}đ
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                enterSeatView(seat.id);
                              }}
                              title="Ngồi thử 360°"
                              className="p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] text-[#F9DE91] transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={st !== 'available' && !inCart}
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleSeatInCart(seat.id);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition cursor-pointer ${
                                inCart
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                  : st === 'available'
                                    ? 'bg-[#E8B951]/20 hover:bg-[#E8B951]/35 text-[#F9DE91]'
                                    : 'bg-white/5 text-white/30 cursor-not-allowed'
                              }`}
                            >
                              {inCart ? 'Đã chọn' : st === 'available' ? 'Chọn' : st === 'sold' ? 'Hết' : 'Giữ'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {filteredSeats.length > 180 && (
                    <div className="py-3 text-center text-xs text-white/55">
                      Đang hiển thị 180/{filteredSeats.length} ghế — hãy chọn khu hoặc gõ mã ghế để lọc nhanh.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT CONTROL & BOOKING SIDEBAR (Executive Compact Pro Layout — Full Zone Grid Above The Fold) */}
            <div className="w-[344px] xl:w-[368px] shrink-0 border-l border-white/[0.08] bg-gradient-to-b from-[#091124] via-[#070E1E] to-[#050A16] flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {showLifecycle.noticeText && (
                  <div
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium leading-snug ${showLifecycle.darkBadgeClass}`}
                  >
                    <strong className="font-bold mr-1">[{showLifecycle.label}]</strong>
                    {showLifecycle.noticeText}
                  </div>
                )}

                {/* 2. Ultra-Compact 2-Line Tier Price Filter Cards */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[9.5px] uppercase tracking-[0.15em] font-bold text-white/45">
                      Hạng vé &amp; Giá niêm yết
                    </span>
                    {filterTier !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setFilterTier('ALL')}
                        className="text-[10.5px] font-semibold text-[#F9DE91] hover:underline cursor-pointer"
                      >
                        Tất cả hạng
                      </button>
                    )}
                  </div>
                  <div
                    className={`grid gap-1.5 ${
                      showActiveTiers.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {showActiveTiers.map((t) => {
                      const active = filterTier === t;
                      const dimmed = filterTier !== 'ALL' && !active;
                      const tierPrice = show.tierPrices[t];
                      const tierColor = getShowTierColor(show, t);
                      const tierAvail = seatAvailability.byTier[t] ?? 0;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFilterTier(active ? 'ALL' : t)}
                          className={`group rounded-lg px-2.5 py-1.5 border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#E8B951]/[0.14] border-[#E8B951]/70 shadow-[0_3px_12px_rgba(232,185,81,0.16)]'
                              : 'bg-white/[0.035] border-white/[0.08] hover:bg-white/[0.07] hover:border-white/20'
                          } ${dimmed ? 'opacity-50 hover:opacity-85' : 'opacity-100'}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-[3px] shrink-0"
                                style={{ backgroundColor: tierColor }}
                              />
                              <span className="text-[11.5px] font-bold text-white truncate">
                                {TIER_META[t].shortLabel}
                              </span>
                            </div>
                            <span className="text-[11.5px] font-bold text-[#F9DE91] tabular-nums shrink-0">
                              {tierPrice.toLocaleString('vi-VN')}đ
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span className="text-[10px] text-white/50 tabular-nums truncate">
                              {tierAvail > 0 ? `Còn ${tierAvail} ghế` : 'Đã hết chỗ'}
                            </span>
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition ${
                                active
                                  ? 'bg-[#E8B951] border-[#F9DE91] text-[#141008]'
                                  : 'border-white/20 text-transparent group-hover:border-white/35'
                              }`}
                            >
                              <Check className="w-2 h-2 stroke-[3]" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Symmetrical 3x5 Live Availability Zone Quick-Zoom Grid (All 15 Tiles Fit Full!) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[9.5px] uppercase tracking-[0.15em] font-bold text-white/45">
                      Phóng to nhanh theo khu
                    </span>
                    {filterZone !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setFilterZone('ALL')}
                        className="text-[10.5px] font-semibold text-[#F9DE91] hover:underline cursor-pointer"
                      >
                        Về toàn cảnh
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFilterZone('ALL')}
                      className={`rounded-lg px-1.5 py-1.5 border text-center transition cursor-pointer flex flex-col items-center justify-center ${
                        filterZone === 'ALL'
                          ? 'bg-gradient-to-b from-[#F3CE74] to-[#D49E35] text-[#141008] border-[#F9DE91] shadow-[0_3px_12px_rgba(232,185,81,0.26)]'
                          : 'bg-white/[0.035] text-white/85 border-white/[0.08] hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <span className="text-[11px] font-bold leading-tight">Tất cả</span>
                      <span
                        className={`text-[9.5px] tabular-nums leading-tight mt-0.5 ${
                          filterZone === 'ALL' ? 'text-[#141008]/75 font-semibold' : 'text-white/45'
                        }`}
                      >
                        {seatAvailability.totalAvailable} trống
                      </span>
                    </button>
                    {MACRO_ZONES.map((z) => {
                      const active = filterZone === z.label;
                      const shortLabel = COMPACT_ZONE_LABELS[z.label] ?? z.label;
                      const zoneAvail = seatAvailability.byZone[z.label] ?? 0;
                      const soldOut = zoneAvail === 0;
                      return (
                        <button
                          key={z.label}
                          type="button"
                          onClick={() => setFilterZone(active ? 'ALL' : z.label)}
                          className={`rounded-lg px-1.5 py-1.5 border text-center transition cursor-pointer flex flex-col items-center justify-center min-w-0 ${
                            active
                              ? 'bg-gradient-to-b from-[#E8B951]/25 to-[#C9922A]/[0.12] text-[#F9DE91] border-[#E8B951]/75 shadow-[0_3px_12px_rgba(232,185,81,0.18)]'
                              : soldOut
                                ? 'bg-white/[0.02] text-white/40 border-white/[0.05] hover:bg-white/[0.05] hover:text-white/65'
                                : 'bg-white/[0.035] text-white/85 border-white/[0.08] hover:bg-white/[0.08] hover:border-white/20 hover:text-white'
                          }`}
                        >
                          <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                            {shortLabel}
                          </span>
                          <span
                            className={`text-[9.5px] tabular-nums leading-tight mt-0.5 ${
                              active
                                ? 'text-[#F9DE91]/85 font-semibold'
                                : soldOut
                                  ? 'text-rose-300/60'
                                  : 'text-white/45'
                            }`}
                          >
                            {soldOut ? 'Hết chỗ' : `${zoneAvail} trống`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Contextual Focused Seat Card */}
                {activeSeat && (() => {
                  const activeEff = getEffectiveSeatPricing(show, activeSeat, overrides);
                  const activeStatus = statuses[activeSeat.id] ?? 'available';
                  const activeInCart = cartSeatIds.includes(activeSeat.id);
                  const activeUnavailable = activeStatus !== 'available' && !activeInCart;
                  return (
                    <div className="rounded-xl p-3 bg-gradient-to-b from-white/[0.06] to-white/[0.025] border border-[#E8B951]/45 space-y-2 shadow-lg">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: getShowTierColor(show, activeEff.tier) }}
                          />
                          <span className="text-[13px] font-bold text-white">Ghế {activeSeat.id}</span>
                          <span
                            className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold text-white"
                            style={{ backgroundColor: getShowTierColor(show, activeEff.tier) }}
                          >
                            {activeEff.tier}
                          </span>
                        </div>
                        <span className="text-[13px] font-bold text-[#F9DE91] tabular-nums">
                          {activeEff.price.toLocaleString('vi-VN')}đ
                        </span>
                      </div>
                      <div className="text-[10.5px] text-white/65 flex items-center justify-between">
                        <span>Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m</span>
                        <span
                          className={
                            activeInCart
                              ? 'text-[#F9DE91] font-semibold'
                              : activeStatus === 'available'
                                ? 'text-emerald-300 font-semibold'
                                : 'text-rose-300 font-semibold'
                          }
                        >
                          {activeInCart
                            ? 'Đã trong giỏ'
                            : activeStatus === 'available'
                              ? 'Còn trống'
                              : activeStatus === 'sold'
                                ? 'Đã bán'
                                : 'Không khả dụng'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => enterSeatView(activeSeat.id)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/[0.18] border border-[#E8B951]/40 text-[11px] font-semibold text-[#F9DE91] transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ngồi thử 360°
                        </button>
                        <button
                          type="button"
                          onClick={() => openCompareModal(activeSeat.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/[0.12] text-[11px] font-medium text-white transition cursor-pointer flex items-center justify-center gap-1"
                          title="So sánh góc nhìn 2 ghế"
                        >
                          <ArrowLeftRight className="w-3 h-3 text-[#E8B951]" />
                          <span>So sánh</span>
                        </button>
                        {showLifecycle.isBookable && (
                          <button
                            type="button"
                            disabled={activeUnavailable}
                            onClick={() => void toggleSeatInCart(activeSeat.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1 shrink-0 ${
                              activeInCart
                                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45'
                                : activeUnavailable
                                  ? 'bg-white/5 text-white/30 border border-white/10 cursor-not-allowed'
                                  : 'bg-[#E8B951] hover:bg-[#F3CE74] text-[#141008]'
                            }`}
                          >
                            {activeInCart ? (
                              <>
                                <Check className="w-3 h-3" /> Đã chọn
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" /> Chọn
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* 5. Active Cart Card OR Compact Empty-State Quick-Pick Strip */}
                {cartSeatIds.length > 0 ? (
                  <div className="rounded-xl p-2.5 bg-[#E8B951]/[0.09] border border-[#E8B951]/40 space-y-2">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-bold text-[#F9DE91] flex items-center gap-1.5">
                        <Armchair className="w-3.5 h-3.5" /> Giỏ vé đang giữ ({cartSeatIds.length})
                      </span>
                      {holdExpiresAt && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 font-mono text-[10.5px] font-bold text-amber-200 tabular-nums">
                          ⏱ {formatCountdown(holdExpiresAt - now)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {cartSeatIds.map((id) => {
                        const s = SEATS_BY_ID[id];
                        const effTier = s ? getEffectiveSeatPricing(show, s, overrides).tier : null;
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#091124]/85 text-[#F9DE91] border border-[#E8B951]/40"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-[2px]"
                              style={{ backgroundColor: effTier ? getShowTierColor(show, effTier) : '#E8B951' }}
                            />
                            <span>{id}</span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="text-white/50 hover:text-rose-300 transition cursor-pointer"
                              aria-label={`Bỏ ghế ${id}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : !activeSeat ? (
                  <div className="rounded-xl p-2.5 bg-white/[0.025] border border-white/[0.07] space-y-2">
                    <div className="text-[10.5px] text-white/60 leading-snug">
                      Nhấn ghế trên sơ đồ để chọn • Nhấn đúp để ngồi thử <strong className="text-white/85">360°</strong>
                    </div>
                    {showLifecycle.isBookable && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => findAdjacentSeats(1)}
                          className="py-1.5 px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-[11px] font-semibold text-white/90 transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-3 h-3 text-[#F9DE91]" /> 1 ghế đẹp
                        </button>
                        <button
                          type="button"
                          onClick={() => findAdjacentSeats(2)}
                          className="py-1.5 px-2 rounded-lg bg-[#E8B951]/[0.14] hover:bg-[#E8B951]/[0.24] border border-[#E8B951]/40 text-[11px] font-semibold text-[#F9DE91] transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Users className="w-3 h-3" /> 2 ghế liền
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Sticky Bottom Booking CTA */}
              <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-[#040915]/95 shrink-0 space-y-2">
                <div className="flex items-baseline justify-between px-0.5">
                  <div>
                    <div className="text-[11px] font-medium text-white/70">
                      {cartSeatIds.length > 0
                        ? `Tạm tính (${cartSeatIds.length} ghế)`
                        : 'Giá vé từ'}
                    </div>
                    <div className="text-[10px] text-white/45">Đã bao gồm 01 đồ uống</div>
                  </div>
                  <span className="text-[17px] font-extrabold text-[#F9DE91] tabular-nums tracking-tight">
                    {displayPrice.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!showLifecycle.isBookable && cartSeatIds.length === 0}
                  onClick={() => void handleBookNow()}
                  className="gold-cta w-full py-2.5 rounded-xl font-bold text-[12px] flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    {cartSeatIds.length > 0
                      ? `Tiến hành đặt vé (${cartSeatIds.length} ghế)`
                      : !showLifecycle.isBookable
                        ? showLifecycle.label
                        : 'Gợi ý ghế đẹp & Đặt vé'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SECONDARY MOBILE DRAWER LAYOUT (isDrawer === true)
  // ============================================================================
  return (
    <aside className="w-full h-full flex flex-col bg-[#080D16] overflow-hidden">
      {/* Sleek Floating Panel Header + Segmented Tabs */}
      <div className="p-3.5 pb-2.5 shrink-0 flex items-center gap-2 border-b border-white/10">
        <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/10">
          <button
            type="button"
            onClick={() => setSidebarTab('map')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              sidebarTab === 'map'
                ? 'bg-[#E8B951]/22 text-[#F9DE91] border border-[#E8B951]/50'
                : 'text-white/65 hover:text-white border border-transparent'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Sơ đồ 2D
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('list')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              sidebarTab === 'list'
                ? 'bg-[#E8B951]/22 text-[#F9DE91] border border-[#E8B951]/50'
                : 'text-white/65 hover:text-white border border-transparent'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Danh sách
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Live Show Lifecycle Notice Banner */}
        {showLifecycle.noticeText && (
          <div className={`px-3 py-2 rounded-xl text-[11px] font-medium leading-snug ${showLifecycle.darkBadgeClass}`}>
            <strong className="font-bold mr-1">[{showLifecycle.label}]</strong>
            {showLifecycle.noticeText}
          </div>
        )}
        {/* Search + 2 Adjacent Seats + Tier Filters */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="seat-search-drawer"
                name="seatSearch"
                aria-label="Tìm mã ghế"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã ghế (VD: A1-10, A2-06, D5-10)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/35 border border-white/12 text-xs text-white placeholder:text-white/40 focus:border-[#E8B951]/60 outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => findAdjacentSeats(2)}
              title="Tự động chọn 2 ghế liền nhau còn trống"
              className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8B951]/15 hover:bg-[#E8B951]/25 border border-[#E8B951]/35 text-[11px] font-semibold text-[#F9DE91] transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" /> 2 ghế liền
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10px]">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['ALL', ...showActiveTiers] as Array<TicketTier | 'ALL'>).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTier(t)}
                  className={`px-2 py-0.5 rounded-full font-semibold transition shrink-0 cursor-pointer ${
                    filterTier === t
                      ? 'bg-[#E8B951]/25 text-[#F9DE91] border border-[#E8B951]/55'
                      : 'bg-white/[0.06] text-white/65 hover:text-white border border-transparent'
                  }`}
                >
                  {t === 'ALL' ? 'Tất cả' : t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setOnlyAvailable(!onlyAvailable)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer shrink-0 ${
                onlyAvailable
                  ? 'bg-[#E8B951]/25 text-[#F9DE91] border-[#E8B951]/55'
                  : 'bg-white/[0.06] text-white/70 border-white/12'
              }`}
            >
              {onlyAvailable ? '✓ Trống' : 'Trống'}
            </button>
          </div>
        </div>

        {/* Interactive 2D SVG Map OR Searchable Seat List */}
        {sidebarTab === 'map' ? (
          <InteractiveSeatMap2D />
        ) : (
          <div className="rounded-2xl bg-black/35 border border-white/10 max-h-[290px] overflow-y-auto divide-y divide-white/5">
            {filteredSeats.slice(0, 120).map((seat) => {
              const st = statuses[seat.id] ?? 'available';
              const inCart = cartSeatIds.includes(seat.id);
              const eff = getEffectiveSeatPricing(show, seat, overrides);
              const price = eff.price;
              return (
                <div
                  key={seat.id}
                  onClick={() => focusSeat(seat.id, true)}
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                    activeSeatId === seat.id ? 'bg-[#E8B951]/15' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: getShowTierColor(show, eff.tier) }}
                      />
                      <span>{seat.id}</span>
                      <span className="text-[10px] text-white/50 font-normal">• {seat.zoneLabel}</span>
                    </div>
                    <div className="text-[10px] text-white/55">
                      ~{seat.distanceToStage}m • {price.toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        enterSeatView(seat.id);
                        if (isDrawer) setMobileDrawerOpen(false);
                      }}
                      title="Ngồi thử 360°"
                      className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-[#F9DE91] transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={st !== 'available' && !inCart}
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleSeatInCart(seat.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${
                        inCart
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : st === 'available'
                            ? 'bg-[#E8B951]/20 hover:bg-[#E8B951]/35 text-[#F9DE91]'
                            : 'bg-white/5 text-white/30 cursor-not-allowed'
                      }`}
                    >
                      {inCart ? 'Đã chọn' : st === 'available' ? 'Chọn' : st === 'sold' ? 'Hết' : 'Giữ'}
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredSeats.length > 120 && (
              <div className="py-2 text-center text-[10px] text-white/50">
                Hiện 120/{filteredSeats.length} ghế — gõ mã ghế để tìm nhanh.
              </div>
            )}
          </div>
        )}

        {/* Focused Seat Quick Actions */}
        {activeSeat && (() => {
          const activeEff = getEffectiveSeatPricing(show, activeSeat, overrides);
          return (
            <div className="rounded-2xl p-3 bg-white/[0.06] border border-[#E8B951]/45 space-y-2 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">Ghế {activeSeat.id}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: getShowTierColor(show, activeEff.tier) }}
                  >
                    {activeEff.tier}
                  </span>
                </div>
                <span className="text-sm font-bold text-[#F9DE91]">
                  {activeEff.price.toLocaleString('vi-VN')}đ
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    enterSeatView(activeSeat.id);
                    if (isDrawer) setMobileDrawerOpen(false);
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-[#E8B951]/40 text-[11px] font-semibold text-[#F9DE91] transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Ngồi thử 360°
                </button>
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeat.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-medium text-white transition cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" />
                  <span>So sánh 2 ghế</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Quick 1-Tap Zone Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-white/55 px-0.5">
            <span className="uppercase tracking-[0.14em] font-semibold">Lọc nhanh theo khu vực</span>
            {filterZone !== 'ALL' && (
              <button
                type="button"
                onClick={() => setFilterZone('ALL')}
                className="text-[#F9DE91] font-semibold"
              >
                Hiện tất cả
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterZone('ALL')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition cursor-pointer ${
                filterZone === 'ALL'
                  ? 'bg-[#E8B951] text-[#141008] border-[#F9DE91]'
                  : 'bg-white/[0.05] text-white/75 border-white/12 hover:text-white'
              }`}
            >
              Tất cả ({ALL_SEATS.length})
            </button>
            {MACRO_ZONES.map((z) => {
              const active = filterZone === z.label;
              return (
                <button
                  key={z.label}
                  type="button"
                  onClick={() => setFilterZone(active ? 'ALL' : z.label)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[#E8B951]/25 text-[#F9DE91] border-[#E8B951]/60 font-semibold'
                      : 'bg-white/[0.05] text-white/75 border-white/10 hover:text-white'
                  }`}
                >
                  {z.label} <span className="opacity-60">({z.count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Cart Chips + Hold Countdown */}
        {cartSeatIds.length > 0 && (
          <div className="rounded-2xl p-2.5 bg-[#E8B951]/10 border border-[#E8B951]/35 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#F9DE91] flex items-center gap-1">
                <Armchair className="w-3.5 h-3.5" /> Đang giữ ({cartSeatIds.length} ghế)
              </span>
              {holdExpiresAt && (
                <span className="font-mono font-bold text-amber-300">
                  ⏱ {formatCountdown(holdExpiresAt - now)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {cartSeatIds.map((id) => {
                const s = SEATS_BY_ID[id];
                const effTier = s ? getEffectiveSeatPricing(show, s, overrides).tier : null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-black/45 text-[#F9DE91] border border-[#E8B951]/45"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: effTier ? getShowTierColor(show, effTier) : '#E8B951' }}
                    />
                    {id}
                    <button
                      type="button"
                      onClick={() => void removeSeatFromCart(id)}
                      className="hover:text-red-300 ml-0.5"
                      aria-label={`Bỏ ghế ${id}`}
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sticky Booking CTA */}
      <div className={`p-3.5 pt-2.5 border-t border-white/10 bg-black/35 shrink-0 space-y-2 ${isDrawer ? 'pb-safe' : ''}`}>
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className="text-white/60">
            {cartSeatIds.length > 0 ? `Tạm tính (${cartSeatIds.length} ghế)` : 'Chạm ghế trên sơ đồ • Giá từ'}
          </span>
          <span className="text-base font-bold text-[#F9DE91]">
            {displayPrice.toLocaleString('vi-VN')}đ
          </span>
        </div>
        <button
          type="button"
          disabled={!showLifecycle.isBookable && cartSeatIds.length === 0}
          onClick={() => void handleBookNow()}
          className="gold-cta w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Ticket className="w-4 h-4" />
          <span>
            {cartSeatIds.length > 0
              ? `Tiến hành đặt vé (${cartSeatIds.length} ghế)`
              : !showLifecycle.isBookable
                ? showLifecycle.label
                : 'Tự động gợi ý ghế đẹp & Đặt vé'}
          </span>
        </button>
      </div>
    </aside>
  );
}
