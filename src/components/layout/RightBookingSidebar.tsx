import { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  ArrowRight,
  Box,
  Check,
  Eye,
  List,
  Map as MapIcon,
  Plus,
  Search,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, MACRO_ZONES, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import { getShowLifecycle } from '@/utils/showLifecycle';
import type { TicketTier } from '@/types/venue';

function formatCountdown(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * V4.0 FLOATING LIQUID-GLASS 2D SEAT MAP & BOOKING PANEL:
 * - On Desktop: Floats gracefully as a rounded glass card on the right ONLY when user opens "Sơ đồ 2D"
 *   (so initial entry is 100% Full-Bleed 3D without any heavy permanent wall!).
 * - On Mobile: Renders cleanly inside the slide-over drawer.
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
  useEffect(() => {
    if (!holdExpiresAt) return;
    const t = setInterval(() => {
      setNow(Date.now());
      expireHoldIfNeeded();
    }, 1000);
    return () => clearInterval(t);
  }, [holdExpiresAt, expireHoldIfNeeded]);

  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? DEMO_SHOWS[0];
  const showLifecycle = getShowLifecycle(show);
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return ALL_SEATS.filter((s) => {
      const effTier = overrides?.[s.id]?.tier_override || s.tier;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && effTier !== filterTier) return false;
      if (onlyAvailable && (statuses[s.id] ?? 'available') !== 'available') return false;
      if (q && !s.id.toUpperCase().includes(q) && !s.zoneLabel.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [filterZone, filterTier, onlyAvailable, searchQuery, statuses, overrides]);

  const displayPrice = useMemo(() => {
    if (cartSeatIds.length > 0) {
      return cartSeatIds.reduce((sum, id) => {
        const s = SEATS_BY_ID[id];
        return sum + (s ? getEffectiveSeatPricing(show, s, overrides).price : 0);
      }, 0);
    }
    return activeSeat ? getEffectiveSeatPricing(show, activeSeat, overrides).price : show.tierPrices.Economy;
  }, [cartSeatIds, activeSeat, show, overrides]);

  const handleBookNow = async () => {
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

  return (
    <aside
      className={
        isDrawer
          ? 'w-full h-full flex flex-col bg-[#080D16] overflow-hidden'
          : 'pointer-events-auto hidden lg:flex fixed top-[72px] right-5 bottom-[78px] w-[368px] rounded-3xl spatial-glass flex-col z-30 overflow-hidden'
      }
    >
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

        {!isDrawer && (
          <button
            type="button"
            onClick={() => setMapPanelOpen(false)}
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/15 text-white/70 hover:text-white transition cursor-pointer"
            aria-label="Đóng sơ đồ 2D"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Live Show Lifecycle Notice Banner (Ended / Paused / Sold Out / All Held) */}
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
                id={isDrawer ? 'seat-search-drawer' : 'seat-search-desktop'}
                name="seatSearch"
                aria-label="Tìm mã ghế"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã ghế (VD: A1-10, D5-10)..."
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
              {(['ALL', 'VVIP', 'VIP', 'Standard', 'Economy'] as Array<TicketTier | 'ALL'>).map((t) => (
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
          <InteractiveSeatMap2D compact={!isMobilePrimary2D} />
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
                        style={{ backgroundColor: TIER_META[eff.tier].color }}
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

        {/* UX-3 FIX: Focused Seat Quick Actions positioned IMMEDIATELY below 2D map so mobile users see it above the fold! */}
        {activeSeat && (() => {
          const seatStatus = statuses[activeSeat.id] ?? 'available';
          const inCart = cartSeatIds.includes(activeSeat.id);
          const isUnavailable = seatStatus !== 'available' && !inCart;
          const activeEff = getEffectiveSeatPricing(show, activeSeat, overrides);
          return (
            <div className="rounded-2xl p-3 bg-white/[0.06] border border-[#E8B951]/45 space-y-2 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">Ghế {activeSeat.id}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: TIER_META[activeEff.tier].color }}
                  >
                    {activeEff.tier}
                  </span>
                </div>
                <span className="text-sm font-bold text-[#F9DE91]">
                  {activeEff.price.toLocaleString('vi-VN')}đ
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {isMobilePrimary2D && (
                  <button
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => void toggleSeatInCart(activeSeat.id)}
                    className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                      inCart
                        ? 'bg-emerald-500/22 text-emerald-200 border border-emerald-400/50'
                        : isUnavailable
                          ? 'bg-white/5 text-white/35 cursor-not-allowed'
                          : 'gold-cta'
                    }`}
                  >
                    {inCart ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Đã chọn
                      </>
                    ) : seatStatus === 'sold' ? (
                      'Đã bán'
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" /> Chọn ghế
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    enterSeatView(activeSeat.id);
                    if (isDrawer) setMobileDrawerOpen(false);
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-[#E8B951]/40 text-[11px] font-semibold text-[#F9DE91] transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> {isMobilePrimary2D ? 'Ngồi thử 3D' : 'Ngồi thử 360°'}
                </button>
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeat.id)}
                  className={`${
                    isMobilePrimary2D ? 'px-2.5' : 'flex-1'
                  } flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-medium text-white transition cursor-pointer`}
                  aria-label="So sánh 2 ghế"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" />
                  {!isMobilePrimary2D && <span>So sánh 2 ghế</span>}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Quick 1-Tap Zone Chips (fills empty drawer space cleanly & lets mobile users highlight/filter any zone in 1 tap!) */}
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

        {/* Optional 3D Experience Invite Card (Mobile 2D-first mode only) */}
        {isMobilePrimary2D && onSwitchTo3D && (
          <button
            type="button"
            onClick={onSwitchTo3D}
            className="w-full rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-[#1A1510] via-[#17120D] to-[#111726] border border-[#E8B951]/40 flex items-center justify-between gap-2.5 text-left active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/45 flex items-center justify-center shrink-0">
                <Box className="w-4 h-4 text-[#F9DE91]" />
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#F9DE91] truncate">
                  Trải nghiệm không gian sân khấu 3D
                </div>
                <div className="text-[10px] text-white/65 truncate">
                  Xoay 360°, xem ánh sáng &amp; ngồi thử góc nhìn từng ghế
                </div>
              </div>
            </div>
            <span className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-[10.5px] font-bold text-[#F9DE91] flex items-center gap-1">
              <span>Xem 3D</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        )}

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
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-black/45 text-[#F9DE91] border border-[#E8B951]/45"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: s ? TIER_META[s.tier].color : '#E8B951' }}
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
