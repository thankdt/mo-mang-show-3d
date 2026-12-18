import { useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeftRight,
  ArrowRight,
  Box,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Info,
  Map as MapIcon,
  MapPin,
  Menu,
  ShoppingBag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { SeatFilterAndToolsBar } from '@/features/booking-2d/SeatFilterAndToolsBar';
import { SeatInspectorPanel } from '@/features/booking-2d/SeatInspectorPanel';
import { ShowSwitcherBar } from '@/features/booking-2d/ShowSwitcherBar';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { NavSection, SeatRecord, TicketTier } from '@/types/venue';

function formatCountdown(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SHELTER_BADGE: Record<SeatRecord['shelter'], string> = {
  covered: 'Mái che',
  'semi-covered': 'Bán ngoài trời',
  'open-air': 'Ngoài trời',
};

const TIER_DOT_COLOR: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

const DESKTOP_NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'seats', label: 'Đặt vé 2D' },
  { id: 'schedule', label: 'Lịch diễn' },
  { id: 'about', label: 'Giới thiệu' },
  { id: 'my-tickets', label: 'Vé của tôi' },
];

export function Workspace2D() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const statuses = seatStatusesByShow[selectedShowId] ?? {};
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterStatus = useVenueStore((s) => s.filterStatus);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const orders = useVenueStore((s) => s.orders);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const clearCart = useVenueStore((s) => s.clearCart);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const setToast = useVenueStore((s) => s.setToast);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [listLimit, setListLimit] = useState(120);
  const [showSheetOpen, setShowSheetOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // 1-second hold countdown & auto-release ticker while holdExpiresAt is active in 2D mode
  useEffect(() => {
    if (holdExpiresAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
      expireHoldIfNeeded();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [holdExpiresAt, expireHoldIfNeeded]);

  // Reset list pagination slice when filters change
  useEffect(() => {
    setListLimit(120);
  }, [filterZone, filterTier, filterStatus, onlyAvailable, searchQuery, selectedShowId]);

  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;

  const availableByShow = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sh of DEMO_SHOWS) {
      const st = seatStatusesByShow[sh.id] ?? {};
      let avail = 0;
      for (let i = 0; i < ALL_SEATS.length; i++) {
        if ((st[ALL_SEATS[i].id] ?? 'available') === 'available') avail++;
      }
      map[sh.id] = avail;
    }
    return map;
  }, [seatStatusesByShow]);

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    const effectiveStatus = filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';

    return ALL_SEATS.filter((s) => {
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && s.tier !== filterTier) return false;

      const st = statuses[s.id] ?? 'available';
      if (effectiveStatus === 'available' && st !== 'available') return false;
      if (effectiveStatus === 'reserved' && st !== 'reserved') return false;
      if (effectiveStatus === 'sold' && st !== 'sold' && st !== 'unavailable') return false;

      if (
        q &&
        !s.id.toUpperCase().includes(q) &&
        !s.zoneLabel.toUpperCase().includes(q) &&
        !s.groupCode.toUpperCase().includes(q) &&
        !`KHU ${s.zoneLabel}`.toUpperCase().includes(q) &&
        !`KHU ${s.groupCode}`.toUpperCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [filterZone, filterTier, filterStatus, onlyAvailable, searchQuery, statuses]);

  const cartTotal = useMemo(
    () =>
      cartSeatIds.reduce((sum, id) => {
        const seat = SEATS_BY_ID[id];
        return sum + (seat ? activeShow.tierPrices[seat.tier] : 0);
      }, 0),
    [cartSeatIds, activeShow]
  );

  const seatViewTargetId = activeSeatId ?? cartSeatIds[0] ?? 'A1-10';

  const handleProceedCheckout = async () => {
    if (cartSeatIds.length > 0) {
      setCartSheetOpen(false);
      setBookingModalOpen(true);
      return;
    }
    if (activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available') {
      await toggleSeatInCart(activeSeat.id);
      if (useVenueStore.getState().cartSeatIds.length > 0) {
        setCartSheetOpen(false);
        setBookingModalOpen(true);
      }
      return;
    }
    setToast('Vui lòng chạm chọn ít nhất 1 ghế trên sơ đồ hoặc dùng "2 ghế liền".');
  };

  const renderSeatList = () => (
    <div className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs bg-white shrink-0">
        <span className="font-semibold text-[#0F172A] tabular-nums">
          Danh sách ghế ({filteredSeats.length}/{ALL_SEATS.length})
        </span>
        <span className="text-[11px] text-slate-500 hidden sm:inline">
          Chạm vào dòng để xem chi tiết • Ngồi thử 360° bất kỳ ghế nào
        </span>
      </div>

      {filteredSeats.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2 bg-slate-50/50">
          <Compass className="w-8 h-8 text-slate-400" />
          <div className="text-sm font-semibold text-[#0F172A]">
            Không tìm thấy ghế phù hợp bộ lọc
          </div>
          <p className="text-xs text-slate-600 max-w-sm">
            Hãy thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc trạng thái về &ldquo;Tất cả&rdquo;.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200 bg-white">
          {filteredSeats.slice(0, listLimit).map((seat) => {
            const st = statuses[seat.id] ?? 'available';
            const inCart = cartSeatIds.includes(seat.id);
            const isSelected = activeSeatId === seat.id;
            const price = activeShow.tierPrices[seat.tier];

            return (
              <div
                key={seat.id}
                onClick={() => focusSeat(seat.id, false)}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition ${
                  isSelected ? 'bg-amber-50/75' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: TIER_DOT_COLOR[seat.tier] }}
                    />
                    <span className="text-xs font-bold text-[#0F172A]">{seat.id}</span>
                    <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                      {seat.tier}
                    </span>
                    <span className="text-[11px] text-slate-600 truncate">Khu {seat.zoneLabel}</span>
                  </div>
                  <div className="text-[11.5px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap tabular-nums">
                    <span>~{seat.distanceToStage}m</span>
                    <span className="text-slate-300">•</span>
                    <span>{SHELTER_BADGE[seat.shelter]}</span>
                    <span className="text-slate-300">•</span>
                    <span className="font-semibold text-[#0F172A]">
                      {price.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      enterSeatView(seat.id);
                    }}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl btn-secondary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    title="Ngồi thử góc nhìn 360° tại ghế này"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                    <span className="hidden sm:inline">Ngồi thử 360°</span>
                  </button>

                  <button
                    type="button"
                    disabled={st !== 'available' && !inCart}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleSeatInCart(seat.id);
                    }}
                    className={`min-h-[34px] px-3 py-1.5 rounded-xl text-[11px] font-semibold transition ${
                      inCart
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 cursor-pointer'
                        : st === 'available'
                          ? 'btn-primary cursor-pointer'
                          : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {inCart
                      ? 'Đã chọn'
                      : st === 'available'
                        ? 'Chọn'
                        : st === 'sold'
                          ? 'Đã bán'
                          : st === 'reserved'
                            ? 'Đang giữ'
                            : 'Tạm khóa'}
                  </button>
                </div>
              </div>
            );
          })}

          {filteredSeats.length > listLimit && (
            <div className="p-3 text-center">
              <button
                type="button"
                onClick={() => setListLimit((n) => n + 150)}
                className="px-4 py-2 rounded-xl btn-secondary text-xs font-semibold cursor-pointer tabular-nums"
              >
                Hiển thị thêm ({filteredSeats.length - listLimit} ghế còn lại)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  /* ==========================================================================
     MOBILE WORKSPACE (< 1024px) — Show-First Entry Gate -> 2D Hero Seat Map
     ========================================================================== */
  if (isMobileViewport) {
    if (!hasPickedShow) {
      return (
        <div
          className="w-full h-[100dvh] flex flex-col bg-[#F5F6F8] text-[#0F172A] overflow-hidden overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn đêm nhạc Mơ Màng Show Tam Đảo"
        >
          {/* Sticky Light Brand Header */}
          <header className="shrink-0 px-4 pt-safe pb-3 border-b border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-2 pt-1">
              <MoMangLogo compact tone="dark" />
              {orders.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    selectShow(selectedShowId);
                    setActiveNav('my-tickets');
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-full btn-accent-outline text-[11.5px] font-semibold active:scale-95 transition flex items-center gap-1.5 tabular-nums"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Vé của tôi ({orders.length})</span>
                </button>
              ) : (
                <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums">
                  {DEMO_SHOWS.length} đêm nhạc mở bán
                </span>
              )}
            </div>

            <div className="mt-3">
              <div className="text-[11px] uppercase tracking-[0.16em] text-[#B45309] font-semibold">
                Tam Đảo • Live in the Mist
              </div>
              <h1 className="font-editorial text-[24px] leading-[1.15] font-semibold tracking-tight text-[#0F172A] mt-0.5">
                Chọn đêm nhạc của bạn
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Chọn 1 trong {DEMO_SHOWS.length} minishow sắp diễn ra để xem sơ đồ ghế 2D &amp; đặt
                vé trực tiếp.
              </p>
            </div>
          </header>

          {/* Scrollable 5-Show Bright Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 py-3.5 space-y-3.5 pb-safe">
            {DEMO_SHOWS.map((sh, idx) => {
              const availableCount = availableByShow[sh.id] ?? ALL_SEATS.length;
              const isFeatured = idx === 0;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    selectShow(sh.id);
                    setActiveNav('seats');
                    setToast(`Đang xem sơ đồ ghế đêm nhạc ${sh.artist}`);
                  }}
                  className={`w-full text-left rounded-2xl overflow-hidden bg-white border transition active:scale-[0.985] shadow-sm ${
                    isFeatured ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-slate-200'
                  }`}
                >
                  {isFeatured && <div className="h-1 w-full bg-[#B45309]" />}

                  {/* 16:9 Show Poster */}
                  <div className="relative w-full aspect-[16/9] overflow-hidden bg-slate-100">
                    <img
                      src={assetUrl(sh.posterImage)}
                      alt={sh.title}
                      width={960}
                      height={540}
                      className="w-full h-full object-cover object-center"
                      loading="eager"
                      decoding="async"
                      {...({ fetchpriority: idx < 3 ? 'high' : 'auto' } as Record<string, string>)}
                    />

                    {/* Subtle Top Pills Only */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-sm ${
                          isFeatured
                            ? 'bg-amber-50/95 text-[#92400E] border-amber-300'
                            : 'bg-white/95 text-[#0F172A] border-slate-200'
                        }`}
                      >
                        {isFeatured ? 'Sắp diễn ra' : sh.genre}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50/95 border border-emerald-200 text-emerald-800 shadow-sm tabular-nums">
                        Còn {availableCount}/{ALL_SEATS.length} ghế
                      </span>
                    </div>
                  </div>

                  {/* Crisp White Metadata Body Below Poster */}
                  <div className="p-3.5 space-y-2.5">
                    <div>
                      <div className="font-editorial text-[22px] leading-tight font-semibold text-[#0F172A]">
                        {sh.artist}
                      </div>
                      <div className="text-xs text-slate-600 line-clamp-1 mt-0.5">{sh.subtitle}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
                        <span>{sh.dateLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-600 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
                        <span>{sh.timeLabel}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#B45309]" />
                      <span className="truncate">{sh.venue}</span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10.5px] text-slate-500">Giá vé (gồm 01 đồ uống)</div>
                        <div className="text-[13px] font-bold text-[#0F172A] tabular-nums">
                          {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ –{' '}
                          {sh.tierPrices.VVIP.toLocaleString('vi-VN')}đ
                        </div>
                      </div>
                      <span className="btn-primary shrink-0 min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1">
                        <span>Chọn show này</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
            <div className="h-3" />
          </div>
        </div>
      );
    }

    return (
      <div className="w-full h-[100dvh] flex flex-col bg-[#F5F6F8] text-[#0F172A] overflow-hidden overflow-x-hidden">
        {/* Compact Safe-Area Header */}
        <header className="shrink-0 pt-safe px-3 pb-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveNav('seats')}
              className="shrink-0 active:scale-95 transition"
              aria-label="Mơ Màng Show — Đặt vé 2D"
            >
              <MoMangLogo compact tone="dark" />
            </button>

            <button
              type="button"
              onClick={() => setShowSheetOpen(true)}
              className="min-w-0 max-w-[155px] sm:max-w-[230px] rounded-full bg-slate-100 border border-slate-200 pl-1.5 pr-2 py-1 flex items-center gap-1.5 active:scale-[0.98] transition"
              aria-label="Xem tất cả 5 show"
            >
              <img
                src={assetUrl(activeShow.posterImage)}
                alt={activeShow.artist}
                className="w-6 h-6 rounded-full object-cover border border-slate-300 shrink-0"
              />
              <div className="text-left min-w-0 leading-tight">
                <div className="text-[11px] font-semibold text-[#0F172A] truncate">
                  {activeShow.artist}
                </div>
                <div className="text-[10px] text-slate-500 truncate">{activeShow.dateLabel}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="h-9 px-3 rounded-full btn-primary text-xs font-semibold flex items-center gap-1 active:scale-95 transition"
              aria-label="Chuyển sang trải nghiệm 3D"
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span>3D</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="relative w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[#0F172A] active:scale-95 transition"
              aria-label="Mở menu"
            >
              <Menu className="w-4 h-4 text-[#0F172A]" />
              {orders.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B45309] text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                  {orders.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* 1-Tap Horizontal 5-Show Strip */}
        <ShowSwitcherBar variant="mobile" />

        {/* Compact Mobile Filter & Tools Bar */}
        <SeatFilterAndToolsBar
          variant="mobile"
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          filteredCount={filteredSeats.length}
          totalCount={ALL_SEATS.length}
        />

        {/* Hero 2D Interactive Map / Seat List */}
        <main className="flex-1 min-h-0 relative flex flex-col p-2">
          {viewMode === 'map' ? (
            <InteractiveSeatMap2D variant="hero" />
          ) : (
            renderSeatList()
          )}

          {/* Floating Mobile Seat Action Card (sits cleanly above sticky cart dock) */}
          {activeSeat && (
            <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20">
              <SeatInspectorPanel variant="mobile" />
            </div>
          )}
        </main>

        {/* Sticky Mobile Cart & Checkout Dock */}
        <footer className="shrink-0 pb-safe px-3 pt-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setCartSheetOpen(true)}
            className="flex-1 min-w-0 text-left flex items-center gap-2.5 py-1 active:opacity-80 transition"
          >
            <div className="relative w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#0F172A]" />
              {cartSeatIds.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B45309] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartSeatIds.length}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <span className="truncate tabular-nums">
                  {cartSeatIds.length > 0
                    ? `${cartSeatIds.length} ghế đang giữ`
                    : 'Chưa chọn ghế • Giá từ'}
                </span>
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <span className="font-mono font-semibold text-[#B45309] shrink-0 tabular-nums">
                    ⏱ {formatCountdown(holdExpiresAt - now)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="text-sm font-bold text-[#0F172A] truncate tabular-nums">
                  {(cartSeatIds.length > 0 ? cartTotal : activeShow.tierPrices.Economy).toLocaleString(
                    'vi-VN'
                  )}
                  đ
                </span>
                {cartSeatIds.length > 0 && (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleProceedCheckout()}
            className="btn-primary px-4 min-h-[42px] rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-[0.97] tabular-nums"
          >
            <Ticket className="w-4 h-4" />
            <span>{cartSeatIds.length > 0 ? `Đặt vé (${cartSeatIds.length})` : 'Đặt vé'}</span>
          </button>
        </footer>

        {/* Mobile 5-Show Full-Poster Bottom Sheet */}
        {showSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
            onClick={() => setShowSheetOpen(false)}
          >
            <div
              className="surface-sheet w-full max-h-[86dvh] rounded-t-3xl flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-200">
                <div>
                  <div className="text-[10.5px] uppercase tracking-[0.16em] text-[#B45309] font-semibold">
                    Mơ Màng Show Tam Đảo
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Chọn đêm nhạc ({DEMO_SHOWS.length} show)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSheetOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
                  aria-label="Đóng danh sách show"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 space-y-2.5 overflow-y-auto">
                {DEMO_SHOWS.map((sh) => {
                  const selected = sh.id === selectedShowId;
                  const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        selectShow(sh.id);
                        setShowSheetOpen(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 border transition active:scale-[0.99] ${
                        selected
                          ? 'bg-amber-50/70 border-amber-600 ring-1 ring-amber-600/20'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <img
                        src={assetUrl(sh.posterImage)}
                        alt={sh.title}
                        className="w-20 h-14 rounded-xl object-cover shrink-0 border border-slate-200"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-[#0F172A] truncate">{sh.artist}</div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-600 mt-0.5">
                          <Calendar className="w-3 h-3 text-[#B45309] shrink-0" />
                          <span className="truncate">
                            {sh.dateLabel} • {sh.timeLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mt-1 tabular-nums">
                          <span className="text-emerald-700 font-semibold">Còn {avail} ghế</span>
                          <span className="text-[#0F172A] font-semibold">
                            Từ {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#B45309] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Mobile Cart Details Bottom Sheet */}
        {cartSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
            onClick={() => setCartSheetOpen(false)}
          >
            <div
              className="surface-sheet w-full max-h-[84dvh] rounded-t-3xl flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A] tabular-nums">
                    Giỏ vé của tôi ({cartSeatIds.length}/8 ghế)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activeShow.artist} • {activeShow.dateLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartSheetOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
                  aria-label="Đóng giỏ vé"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                    <span className="text-amber-900 flex items-center gap-1.5 font-medium">
                      <Clock className="w-3.5 h-3.5 text-[#B45309]" /> Thời gian giữ chỗ
                    </span>
                    <span className="font-mono font-bold text-[#92400E] tabular-nums">
                      {formatCountdown(holdExpiresAt - now)}
                    </span>
                  </div>
                )}

                {cartSeatIds.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-center space-y-1.5">
                    <Armchair className="w-6 h-6 text-slate-400 mx-auto" />
                    <div className="text-xs font-semibold text-[#0F172A]">Giỏ vé đang trống</div>
                    <p className="text-[11.5px] text-slate-600">
                      Chạm vào các ghế còn trống trên sơ đồ 2D hoặc bấm &ldquo;2 ghế liền&rdquo; để
                      chọn chỗ nhanh.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl ticket-stub text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: TIER_DOT_COLOR[seat.tier] }}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0F172A]">
                                Ghế {seat.id} • {seat.tier}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate tabular-nums">
                                Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-bold text-[#0F172A] tabular-nums">
                              {activeShow.tierPrices[seat.tier].toLocaleString('vi-VN')}đ
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-red-600 flex items-center justify-center"
                              aria-label={`Xóa ghế ${id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => void clearCart()}
                        className="min-h-[36px] px-2 text-xs text-red-600 font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa hết giỏ vé
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartSheetOpen(false);
                          openCompareModal(cartSeatIds[0], cartSeatIds[1]);
                        }}
                        className="min-h-[36px] px-2 text-xs text-[#B45309] font-semibold flex items-center gap-1"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" /> So sánh ghế
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (cartSeatIds.length > 0) {
                      void handleProceedCheckout();
                    } else {
                      setCartSheetOpen(false);
                    }
                  }}
                  className="btn-primary w-full min-h-[44px] py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 tabular-nums"
                >
                  <Ticket className="w-4 h-4" />
                  <span>
                    {cartSeatIds.length > 0
                      ? `Tiến hành đặt vé (${cartTotal.toLocaleString('vi-VN')}đ)`
                      : 'Đóng để chọn ghế'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Menu Bottom Sheet */}
        {menuSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
            onClick={() => setMenuSheetOpen(false)}
          >
            <div
              className="surface-sheet w-full max-h-[84dvh] rounded-t-3xl flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-200">
                <span className="text-sm font-semibold text-[#0F172A]">Menu Mơ Màng Show</span>
                <button
                  type="button"
                  onClick={() => setMenuSheetOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
                  aria-label="Đóng menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'seats' as const, label: 'Đặt vé 2D', icon: MapIcon },
                    { id: 'schedule' as const, label: 'Lịch diễn', icon: Calendar },
                    { id: 'about' as const, label: 'Giới thiệu', icon: Info },
                    { id: 'my-tickets' as const, label: 'Vé của tôi', icon: Ticket },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveNav(item.id);
                          setMenuSheetOpen(false);
                        }}
                        className={`min-h-[44px] p-3 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition ${
                          active
                            ? 'btn-primary'
                            : 'bg-slate-50 text-[#0F172A] border border-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.id === 'my-tickets' && orders.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                              active ? 'bg-white/20 text-white' : 'bg-[#B45309] text-white'
                            }`}
                          >
                            {orders.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2.5 border-t border-slate-200 space-y-2">
                  <div className="text-[10.5px] uppercase tracking-[0.14em] text-slate-500 font-semibold">
                    Trải nghiệm không gian &amp; Tiện ích
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        setExperienceMode('3d');
                      }}
                      className="min-h-[44px] p-3 rounded-xl btn-primary text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Box className="w-4 h-4" />
                      <span>Trải nghiệm 3D</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        enterSeatView(seatViewTargetId);
                      }}
                      className="min-h-[44px] p-3 rounded-xl btn-secondary text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-4 h-4 text-[#B45309]" />
                      <span>Ngồi thử 360°</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        openCompareModal(activeSeatId ?? undefined);
                      }}
                      className="col-span-2 min-h-[44px] p-3 rounded-xl btn-secondary text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[#B45309]" />
                      <span>So sánh 2 ghế bất kỳ</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
     DESKTOP WORKSPACE (>= 1024px) — Flagship Light-First 2D Ticketing Studio
     ========================================================================== */
  return (
    <div className="w-full h-[100dvh] flex flex-col bg-[#F5F6F8] text-[#0F172A] overflow-hidden">
      {/* Top Bar (56px) */}
      <header className="shrink-0 h-[56px] px-4 xl:px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
        {/* Left: Brand Logo + Venue Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveNav('seats')}
            className="flex items-center hover:opacity-90 transition shrink-0 cursor-pointer"
            title="Mơ Màng Show — Đặt vé 2D"
          >
            <MoMangLogo compact={false} tone="dark" />
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
            <span className="truncate">Tam Đảo • Live in the Mist</span>
          </div>
        </div>

        {/* Center: Navigation */}
        <nav
          aria-label="Điều hướng chính"
          className="flex items-center gap-1 p-1 rounded-full bg-slate-100 border border-slate-200"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-[#0F172A] font-medium'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'my-tickets' && orders.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#B45309] text-white tabular-nums">
                    {orders.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Cart Pill + Ngồi thử 360° + Prominent Trải nghiệm 3D CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {cartSeatIds.length > 0 && (
            <button
              type="button"
              onClick={() => setBookingModalOpen(true)}
              className="px-3 py-1.5 rounded-full btn-accent-outline text-xs font-semibold flex items-center gap-1.5 cursor-pointer tabular-nums"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {cartSeatIds.length} ghế • {cartTotal.toLocaleString('vi-VN')}đ
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => enterSeatView(seatViewTargetId)}
            className="px-3.5 py-1.5 rounded-full btn-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title={`Ngồi thử góc nhìn 360° tại ghế ${seatViewTargetId}`}
          >
            <Eye className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => setExperienceMode('3d')}
            className="btn-primary px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Box className="w-3.5 h-3.5" />
            <span>Trải nghiệm 3D</span>
          </button>
        </div>
      </header>

      {/* 5-Show Switcher Bar */}
      <ShowSwitcherBar variant="desktop" />

      {/* Main 2-Column Workspace */}
      <div className="flex-1 min-h-0 flex gap-2.5 p-2.5 overflow-hidden">
        {/* Left/Center Main Stage */}
        <main className="flex-1 min-w-0 flex flex-col gap-2 min-h-0">
          <SeatFilterAndToolsBar
            variant="desktop"
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            filteredCount={filteredSeats.length}
            totalCount={ALL_SEATS.length}
          />

          <div className="flex-1 min-h-0 flex flex-col">
            {viewMode === 'map' ? <InteractiveSeatMap2D variant="hero" /> : renderSeatList()}
          </div>
        </main>

        {/* Right Inspector & Ticket Wallet Rail */}
        <aside className="w-[348px] xl:w-[376px] shrink-0 flex flex-col surface-card rounded-2xl overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 bg-slate-50/50">
            {/* Active Seat Inspector */}
            <SeatInspectorPanel variant="desktop" />

            {/* My Cart Section */}
            <section
              aria-label="Giỏ vé của tôi"
              className="rounded-2xl p-3 bg-white border border-slate-200 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#B45309]" />
                  <h3 className="text-xs font-semibold text-[#0F172A] tracking-tight tabular-nums">
                    Vé đang chọn ({cartSeatIds.length}/8)
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-[11px] font-bold text-[#92400E] tabular-nums">
                      ⏱ {formatCountdown(holdExpiresAt - now)}
                    </span>
                  )}
                  {cartSeatIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearCart()}
                      className="text-[11px] text-slate-500 hover:text-red-600 font-medium cursor-pointer"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
              </div>

              {cartSeatIds.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-3 text-center space-y-1">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Chưa có vé nào trong giỏ
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Chạm trực tiếp vào ghế trên sơ đồ 2D hoặc bấm{' '}
                    <strong className="text-[#0F172A] font-semibold">2/3/4 ghế</strong> để giữ chỗ
                    liền nhau trong 10 phút.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {cartSeatIds.map((id) => {
                    const seat = SEATS_BY_ID[id];
                    if (!seat) return null;
                    const price = activeShow.tierPrices[seat.tier];
                    return (
                      <div
                        key={id}
                        onClick={() => focusSeat(id, false)}
                        className={`relative overflow-hidden pl-3 pr-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                          activeSeatId === id
                            ? 'ticket-stub border-amber-500 bg-amber-50/40'
                            : 'ticket-stub hover:bg-white'
                        }`}
                      >
                        <span
                          className="absolute left-0 inset-y-0 w-1"
                          style={{ backgroundColor: TIER_DOT_COLOR[seat.tier] }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F172A] truncate flex items-center gap-1.5">
                            <span>Ghế {seat.id}</span>
                            <span
                              className="px-1.5 py-[1px] rounded text-[9.5px] font-semibold text-white"
                              style={{ backgroundColor: TIER_DOT_COLOR[seat.tier] }}
                            >
                              {seat.tier}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate mt-0.5 tabular-nums">
                            Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-dashed border-slate-300">
                          <span className="font-bold text-[#0F172A] tabular-nums">
                            {price.toLocaleString('vi-VN')}đ
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void removeSeatFromCart(id);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 transition cursor-pointer"
                            aria-label={`Xóa ghế ${id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Sticky Checkout Footer */}
          <div className="shrink-0 p-3 border-t border-slate-200 bg-white space-y-2">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-700 tabular-nums">
                  {cartSeatIds.length > 0
                    ? `Tạm tính (${cartSeatIds.length} vé)`
                    : 'Giá vé đêm nhạc từ'}
                </div>
                <div className="text-[10.5px] text-slate-500">
                  Đã gồm 01 đồ uống • Mã ưu đãi MOMANG10
                </div>
              </div>
              <div className="text-lg font-bold text-[#0F172A] tabular-nums">
                {(cartSeatIds.length > 0 ? cartTotal : activeShow.tierPrices.Economy).toLocaleString(
                  'vi-VN'
                )}
                đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleProceedCheckout()}
              className="btn-primary w-full py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer tabular-nums"
            >
              <Ticket className="w-4 h-4" />
              <span>
                {cartSeatIds.length > 0
                  ? `Tiến hành đặt vé (${cartSeatIds.length} ghế)`
                  : 'Tiến hành đặt vé'}
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Slim Restrained Production Footer (32px) */}
      <footer className="shrink-0 h-[32px] bg-white border-t border-slate-200 px-5 flex items-center justify-between gap-4 text-[11px] text-slate-500">
        <div className="flex items-center gap-2 truncate">
          <span className="font-medium text-slate-700">Mơ Màng Coffee &amp; Show — Thôn 2, Xã Tam Đảo</span>
          <span className="text-slate-300">•</span>
          <span className="tabular-nums">Hotline: 092 900 9999</span>
          <span className="hidden xl:inline text-slate-300">•</span>
          <span className="hidden xl:inline">Giá vé đã bao gồm 01 đồ uống • Chế độ Demo</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveNav('schedule')}
            className="hover:text-[#0F172A] font-medium transition cursor-pointer"
          >
            Lịch diễn
          </button>
          <span className="text-slate-300">•</span>
          <button
            type="button"
            onClick={() => setActiveNav('about')}
            className="hover:text-[#0F172A] font-medium transition cursor-pointer"
          >
            Giới thiệu
          </button>
        </div>
      </footer>
    </div>
  );
}
