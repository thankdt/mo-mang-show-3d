import { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  Eye,
  List,
  Map as MapIcon,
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
import type { TicketTier } from '@/types/venue';

function formatCountdown(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Floating Light-First 2D Seat Map & Booking Panel (3D Mode):
 * - On Desktop: Floats as a clean `.surface-hud` card on the right when "Sơ đồ 2D" is opened.
 * - On Mobile: Renders cleanly inside the white slide-over bottom sheet.
 */
export function RightBookingSidebar({ isDrawer = false }: { isDrawer?: boolean }) {
  const sidebarTab = useVenueStore((s) => s.sidebarTab);
  const setSidebarTab = useVenueStore((s) => s.setSidebarTab);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const setMapPanelOpen = useVenueStore((s) => s.setMapPanelOpen);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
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

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return ALL_SEATS.filter((s) => {
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && s.tier !== filterTier) return false;
      if (onlyAvailable && (statuses[s.id] ?? 'available') !== 'available') return false;
      if (q && !s.id.toUpperCase().includes(q) && !s.zoneLabel.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [filterZone, filterTier, onlyAvailable, searchQuery, statuses]);

  const displayPrice = useMemo(() => {
    if (cartSeatIds.length > 0) {
      return cartSeatIds.reduce((sum, id) => {
        const s = SEATS_BY_ID[id];
        return sum + (s ? show.tierPrices[s.tier] : 0);
      }, 0);
    }
    return activeSeat ? show.tierPrices[activeSeat.tier] : show.tierPrices.Economy;
  }, [cartSeatIds, activeSeat, show]);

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
          ? 'w-full h-full flex flex-col bg-white text-slate-900 overflow-hidden'
          : 'pointer-events-auto hidden lg:flex fixed top-[72px] right-5 bottom-[78px] w-[368px] rounded-2xl surface-hud text-slate-900 flex-col z-30 overflow-hidden'
      }
    >
      {/* Panel Header + Segmented Tabs */}
      <div className="p-3.5 pb-2.5 shrink-0 flex items-center gap-2 border-b border-slate-200">
        <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setSidebarTab('map')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
              sidebarTab === 'map'
                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                : 'text-slate-600 font-medium hover:text-slate-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Sơ đồ 2D
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('list')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
              sidebarTab === 'list'
                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                : 'text-slate-600 font-medium hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Danh sách
          </button>
        </div>

        {!isDrawer && (
          <button
            type="button"
            onClick={() => setMapPanelOpen(false)}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition cursor-pointer"
            aria-label="Đóng sơ đồ 2D"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {/* Search + 2 Adjacent Seats + Tier Filters */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id={isDrawer ? 'seat-search-drawer' : 'seat-search-desktop'}
                name="seatSearch"
                aria-label="Tìm mã ghế"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã ghế (VD: A1-10, D5-10)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white outline-none transition"
              />
            </div>
            <button
              type="button"
              onClick={() => findAdjacentSeats(2)}
              title="Tự động chọn 2 ghế liền nhau còn trống"
              className="btn-accent-outline shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" /> 2 ghế liền
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10.5px]">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['ALL', 'VVIP', 'VIP', 'Standard', 'Economy'] as Array<TicketTier | 'ALL'>).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTier(t)}
                  className={`px-2 py-0.5 rounded-full font-semibold transition shrink-0 cursor-pointer border ${
                    filterTier === t
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-100 text-slate-700 border-transparent hover:bg-slate-200'
                  }`}
                >
                  {t === 'ALL' ? 'Tất cả' : t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setOnlyAvailable(!onlyAvailable)}
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border transition cursor-pointer shrink-0 ${
                onlyAvailable
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-400'
                  : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {onlyAvailable ? '✓ Trống' : 'Trống'}
            </button>
          </div>
        </div>

        {/* Interactive 2D SVG Map OR Searchable Seat List */}
        {sidebarTab === 'map' ? (
          <InteractiveSeatMap2D compact />
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200 max-h-[290px] overflow-y-auto divide-y divide-slate-100">
            {filteredSeats.slice(0, 120).map((seat) => {
              const st = statuses[seat.id] ?? 'available';
              const inCart = cartSeatIds.includes(seat.id);
              const price = show.tierPrices[seat.tier];
              return (
                <div
                  key={seat.id}
                  onClick={() => focusSeat(seat.id, true)}
                  className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                    activeSeatId === seat.id ? 'bg-amber-50/75' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: TIER_META[seat.tier].color }}
                      />
                      <span>{seat.id}</span>
                      <span className="text-[10.5px] text-slate-500 font-normal">
                        • {seat.zoneLabel}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-600 tabular-nums">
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
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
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
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                        inCart
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : st === 'available'
                            ? 'bg-slate-900 hover:bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {inCart ? 'Đã chọn' : st === 'available' ? 'Chọn' : st === 'sold' ? 'Hết' : 'Giữ'}
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredSeats.length > 120 && (
              <div className="py-2 text-center text-[10.5px] text-slate-500 tabular-nums">
                Hiện 120/{filteredSeats.length} ghế — gõ mã ghế để tìm nhanh.
              </div>
            )}
          </div>
        )}

        {/* Quick 1-Tap Zone Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] text-slate-600 px-0.5">
            <span className="uppercase tracking-[0.12em] font-semibold">Lọc nhanh theo khu vực</span>
            {filterZone !== 'ALL' && (
              <button
                type="button"
                onClick={() => setFilterZone('ALL')}
                className="text-amber-800 hover:text-amber-900 font-semibold cursor-pointer"
              >
                Hiện tất cả
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterZone('ALL')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition cursor-pointer tabular-nums ${
                filterZone === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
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
                  className={`px-2.5 py-1 rounded-full text-[10.5px] border transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-amber-50 text-amber-900 border-amber-500 font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 font-medium'
                  }`}
                >
                  {z.label} <span className="text-slate-500">({z.count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Focused Seat Quick Actions */}
        {activeSeat && (
          <div className="rounded-2xl p-3 bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">{activeSeat.id}</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
                >
                  {activeSeat.tier}
                </span>
              </div>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {show.tierPrices[activeSeat.tier].toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  enterSeatView(activeSeat.id);
                  if (isDrawer) setMobileDrawerOpen(false);
                }}
                className="btn-secondary flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-700" /> Ngồi thử 360°
              </button>
              <button
                type="button"
                onClick={() => openCompareModal(activeSeat.id)}
                className="btn-secondary flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-slate-700" /> So sánh 2 ghế
              </button>
            </div>
          </div>
        )}

        {/* Active Cart Chips + Hold Countdown */}
        {cartSeatIds.length > 0 && (
          <div className="rounded-2xl p-2.5 bg-amber-50 border border-amber-300 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-amber-900 flex items-center gap-1 tabular-nums">
                <Armchair className="w-3.5 h-3.5" /> Đang giữ ({cartSeatIds.length} ghế)
              </span>
              {holdExpiresAt && (
                <span className="font-mono font-bold text-amber-800 tabular-nums">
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
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-slate-900 border border-amber-300"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: s ? TIER_META[s.tier].color : '#B45309' }}
                    />
                    {id}
                    <button
                      type="button"
                      onClick={() => void removeSeatFromCart(id)}
                      className="text-slate-400 hover:text-red-600 ml-0.5 cursor-pointer"
                      aria-label={`Bỏ ghế ${id}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sticky Booking CTA */}
      <div className={`p-3.5 pt-2.5 border-t border-slate-200 bg-white shrink-0 space-y-2 ${isDrawer ? 'pb-safe' : ''}`}>
        <div className="flex items-center justify-between text-xs px-0.5">
          <span className="text-slate-600 tabular-nums">
            {cartSeatIds.length > 0 ? `Tạm tính (${cartSeatIds.length} ghế)` : 'Chạm ghế trên sơ đồ • Giá từ'}
          </span>
          <span className="text-base font-bold text-slate-900 tabular-nums">
            {displayPrice.toLocaleString('vi-VN')}đ
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleBookNow()}
          className="btn-primary w-full py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.99] cursor-pointer"
        >
          <Ticket className="w-4 h-4" />
          <span className="tabular-nums">
            {cartSeatIds.length > 0
              ? `Tiến hành đặt vé (${cartSeatIds.length} ghế)`
              : 'Tự động gợi ý ghế đẹp & Đặt vé'}
          </span>
        </button>
      </div>
    </aside>
  );
}
