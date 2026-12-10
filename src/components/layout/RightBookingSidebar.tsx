import { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  Clock,
  Eye,
  List,
  Map as MapIcon,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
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

export function RightBookingSidebar({ isDrawer = false }: { isDrawer?: boolean }) {
  const sidebarTab = useVenueStore((s) => s.sidebarTab);
  const setSidebarTab = useVenueStore((s) => s.setSidebarTab);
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
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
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
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : ALL_SEATS[9];

  // Filtered seats for the dropdown & Seat List tab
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

  // Price calculation: cart subtotal if seats are in cart, otherwise active focused seat price
  const displayPrice = useMemo(() => {
    if (cartSeatIds.length > 0) {
      return cartSeatIds.reduce((sum, id) => {
        const s = SEATS_BY_ID[id];
        return sum + (s ? show.tierPrices[s.tier] : 0);
      }, 0);
    }
    return activeSeat ? show.tierPrices[activeSeat.tier] : show.tierPrices.Standard;
  }, [cartSeatIds, activeSeat, show]);

  const handleBookNow = async () => {
    if (cartSeatIds.length === 0 && activeSeat) {
      const st = statuses[activeSeat.id] ?? 'available';
      if (st === 'available') {
        await toggleSeatInCart(activeSeat.id);
      } else {
        findAdjacentSeats(1);
        return;
      }
    }
    if (isDrawer) setMobileDrawerOpen(false);
    setBookingModalOpen(true);
  };

  if (isZenFullscreen && !isDrawer) return null;

  return (
    <aside
      className={`${
        isDrawer
          ? 'w-full h-full'
          : 'hidden lg:flex w-[355px] xl:w-[376px] shrink-0 h-full border-l border-[#E8B951]/18'
      } flex-col bg-gradient-to-b from-[#0C121B] via-[#090E16] to-[#070B10] z-20 overflow-hidden`}
    >
      {/* Top Segmented Tabs matching Target UI: "Sơ đồ ghế" | "Danh sách ghế" */}
      <div className="p-3 pb-2 shrink-0">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070B10] border border-white/10">
          <button
            type="button"
            onClick={() => setSidebarTab('map')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
              sidebarTab === 'map'
                ? 'gold-tab-active'
                : 'text-[#A1A8B3] hover:text-white'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Sơ đồ ghế
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('list')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
              sidebarTab === 'list'
                ? 'gold-tab-active'
                : 'text-[#A1A8B3] hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Danh sách ghế
          </button>
        </div>
      </div>

      {/* Scrollable Middle Body */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2.5">
        {/* Search + Tier Filter + Find Adjacent Quick Tools */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#A1A8B3] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                id={isDrawer ? 'seat-search-drawer' : 'seat-search-desktop'}
                name="seatSearch"
                aria-label="Tìm mã ghế"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã ghế (VD: A1-10, B4-05)..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#101824] border border-white/12 text-xs text-white placeholder:text-[#6B7280] focus:border-[#E8B951]/60 outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => findAdjacentSeats(2)}
              title="Tự động chọn 2 ghế liền nhau còn trống"
              className="shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#121D2C] hover:bg-[#1B2B40] border border-[#E8B951]/30 text-[11px] font-medium text-[#F9DE91] transition"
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
                  className={`px-2 py-0.5 rounded-md font-semibold transition shrink-0 ${
                    filterTier === t
                      ? 'bg-[#E8B951]/25 text-[#F9DE91] border border-[#E8B951]/55'
                      : 'bg-white/[0.05] text-[#A1A8B3] hover:text-white border border-transparent'
                  }`}
                >
                  {t === 'ALL' ? 'Tất cả' : t}
                </button>
              ))}
            </div>
            <label
              htmlFor={isDrawer ? 'only-available-drawer' : 'only-available-desktop'}
              className="flex items-center gap-1 text-[#A1A8B3] cursor-pointer shrink-0"
            >
              <input
                id={isDrawer ? 'only-available-drawer' : 'only-available-desktop'}
                name="onlyAvailable"
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="accent-[#E8B951] rounded"
              />
              <span>Trống</span>
            </label>
          </div>
        </div>

        {/* Main Content: 2D Interactive SVG Map OR Filterable Seat List */}
        {sidebarTab === 'map' ? (
          <InteractiveSeatMap2D compact />
        ) : (
          <div className="rounded-xl bg-[#0D1520] border border-white/10 max-h-[275px] overflow-y-auto divide-y divide-white/5">
            {filteredSeats.slice(0, 120).map((seat) => {
              const st = statuses[seat.id] ?? 'available';
              const inCart = cartSeatIds.includes(seat.id);
              const price = show.tierPrices[seat.tier];
              return (
                <div
                  key={seat.id}
                  onClick={() => focusSeat(seat.id, true)}
                  className={`px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                    activeSeatId === seat.id ? 'bg-[#E8B951]/12' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: TIER_META[seat.tier].color }}
                      />
                      <span>{seat.id}</span>
                      <span className="text-[10px] text-[#A1A8B3] font-normal">• {seat.zoneLabel}</span>
                    </div>
                    <div className="text-[10px] text-[#9CA3AF]">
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
                      className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-[#F9DE91]"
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
                      className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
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
              <div className="py-2 text-center text-[10px] text-[#A1A8B3]">
                Đang hiện 120/{filteredSeats.length} ghế — nhập mã ghế hoặc lọc theo khu vực để thu hẹp.
              </div>
            )}
          </div>
        )}

        {/* Show Info Card matching target-ui-night.png ("Minishow Thành Đạt") */}
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileDrawerOpen(false);
            setActiveNav('schedule');
          }}
          className="w-full text-left rounded-xl p-2.5 bg-[#101824] hover:bg-[#142030] border border-white/12 transition flex items-center gap-3 group"
        >
          {/* Artist Styled Portrait Emblem */}
          <div
            className="w-14 h-14 rounded-lg shrink-0 flex flex-col items-center justify-center font-display text-lg font-bold text-white border border-[#E8B951]/40 shadow-inner"
            style={{
              background: `radial-gradient(circle at 30% 25%, ${show.accentColor}55, #0B121D 78%)`,
            }}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F9DE91] mb-0.5" />
            <span>{show.artistInitials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <div className="text-xs font-bold text-white truncate">{show.title}</div>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#C5CBD5] mt-0.5">
              <Calendar className="w-3 h-3 text-[#E8B951] shrink-0" />
              <span className="truncate">{show.dateLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#A1A8B3] mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#E8B951]" /> {show.timeLabel}
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-[#CBD5E1]">
                Dữ liệu mẫu
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#A1A8B3] group-hover:text-[#F9DE91] shrink-0" />
        </button>

        {/* Zone & Seat Dropdown Controls matching target-ui-night.png */}
        <div className="space-y-2 pt-0.5">
          <div>
            <label
              htmlFor={isDrawer ? 'zone-select-drawer' : 'zone-select-desktop'}
              className="block text-[11px] text-[#A1A8B3] mb-1"
            >
              Khu vực
            </label>
            <select
              id={isDrawer ? 'zone-select-drawer' : 'zone-select-desktop'}
              name="zoneFilter"
              value={filterZone}
              onChange={(e) => setFilterZone(e.target.value)}
              className="w-full rounded-xl bg-[#101824] border border-white/15 px-3 py-2 text-xs font-medium text-white outline-none focus:border-[#E8B951]/65"
            >
              <option value="ALL" className="bg-[#0B1118]">
                Tất cả 44 nhóm (868 ghế mô phỏng)
              </option>
              {MACRO_ZONES.map((z) => (
                <option key={z.label} value={z.label} className="bg-[#0B1118]">
                  Khu {z.label} ({z.count} ghế)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-7">
              <label
                htmlFor={isDrawer ? 'seat-select-drawer' : 'seat-select-desktop'}
                className="block text-[11px] text-[#A1A8B3] mb-1"
              >
                Số ghế đang xem
              </label>
              <select
                id={isDrawer ? 'seat-select-drawer' : 'seat-select-desktop'}
                name="activeSeat"
                value={activeSeat?.id ?? 'A1-10'}
                onChange={(e) => focusSeat(e.target.value, true)}
                className="w-full rounded-xl bg-[#101824] border border-white/15 px-2.5 py-2 text-xs font-semibold text-white outline-none focus:border-[#E8B951]/65"
              >
                {filteredSeats.slice(0, 200).map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#0B1118]">
                    {s.id} ({s.tier})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-5 text-right">
              <div className="text-[11px] text-[#A1A8B3]">
                {cartSeatIds.length > 0 ? `Tổng (${cartSeatIds.length} ghế)` : 'Giá vé'}
              </div>
              <div className="text-base font-bold text-[#F9DE91] leading-tight">
                {displayPrice.toLocaleString('vi-VN')}đ
              </div>
            </div>
          </div>

          {/* Selected Cart Chips + Live Server Hold Timer */}
          {cartSeatIds.length > 0 && (
            <div className="rounded-xl p-2 bg-[#121D2B]/90 border border-[#E8B951]/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#F9DE91] flex items-center gap-1">
                  <Armchair className="w-3.5 h-3.5" /> Ghế đang giữ ({cartSeatIds.length})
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E8B951]/20 text-[#F9DE91] border border-[#E8B951]/45"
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

          {/* Quick Seat-Experience & Compare Buttons */}
          {activeSeat && (
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  enterSeatView(activeSeat.id);
                  if (isDrawer) setMobileDrawerOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11px] font-semibold text-[#F9DE91] transition"
              >
                <Eye className="w-3.5 h-3.5" /> Trải nghiệm ghế
              </button>
              <button
                type="button"
                onClick={() => openCompareModal(activeSeat.id)}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11px] font-semibold text-[#E2E8F0] transition"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" /> So sánh 2 ghế
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Gold CTA Button matching Target UI ("Đặt vé ngay") */}
      <div className="p-3 pt-2 border-t border-white/10 bg-[#080D14]/95 shrink-0">
        <button
          type="button"
          onClick={() => void handleBookNow()}
          className="gold-cta w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99]"
        >
          <Ticket className="w-4 h-4" />
          <span>
            {cartSeatIds.length > 0
              ? `Đặt vé ngay (${cartSeatIds.length} ghế)`
              : 'Đặt vé ngay'}
          </span>
        </button>
      </div>
    </aside>
  );
}
