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
  Sparkles,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { SeatFilterAndToolsBar } from '@/features/booking-2d/SeatFilterAndToolsBar';
import { SeatInspectorPanel } from '@/features/booking-2d/SeatInspectorPanel';
import { ShowSwitcherBar } from '@/features/booking-2d/ShowSwitcherBar';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { NavSection, SeatRecord } from '@/types/venue';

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
    <div className="flex-1 min-h-0 panel-2d rounded-2xl overflow-hidden flex flex-col">
      <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-xs bg-[#070E1A]/80 shrink-0">
        <span className="font-semibold text-[#F9DE91]">
          Danh sách ghế ({filteredSeats.length}/{ALL_SEATS.length})
        </span>
        <span className="text-[11px] text-white/55">
          Chạm vào dòng để xem chi tiết • Ngồi thử 360° bất kỳ ghế nào
        </span>
      </div>

      {filteredSeats.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <Compass className="w-8 h-8 text-[#E8A849]/70" />
          <div className="text-sm font-semibold text-[#F6F1E7]">
            Không tìm thấy ghế phù hợp bộ lọc
          </div>
          <p className="text-xs text-white/55 max-w-sm">
            Hãy thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc trạng thái về &ldquo;Tất cả&rdquo;.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06]">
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
                  isSelected ? 'bg-[#E8A849]/14' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: TIER_META[seat.tier].color }}
                    />
                    <span className="text-xs font-bold text-[#F6F1E7]">{seat.id}</span>
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-white/[0.06] text-white/75">
                      {seat.tier}
                    </span>
                    <span className="text-[11px] text-white/60 truncate">Khu {seat.zoneLabel}</span>
                  </div>
                  <div className="text-[11px] text-white/55 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>~{seat.distanceToStage}m</span>
                    <span>•</span>
                    <span>{SHELTER_BADGE[seat.shelter]}</span>
                    <span>•</span>
                    <span className="font-semibold text-[#F9DE91]">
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
                    className="px-2.5 py-1.5 rounded-xl bg-[#E8A849]/14 hover:bg-[#E8A849]/25 border border-[#E8A849]/40 text-[11px] font-semibold text-[#F9DE91] flex items-center gap-1 transition cursor-pointer"
                    title="Ngồi thử góc nhìn 360° tại ghế này"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Ngồi thử 360°</span>
                  </button>

                  <button
                    type="button"
                    disabled={st !== 'available' && !inCart}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleSeatInCart(seat.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                      inCart
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45 cursor-pointer'
                        : st === 'available'
                          ? 'gold-cta cursor-pointer'
                          : 'bg-white/[0.05] text-white/35 border border-white/8 cursor-not-allowed'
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
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-[#F9DE91] cursor-pointer"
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
          style={{
            background:
              'radial-gradient(ellipse 100% 45% at 50% 0%, rgba(232,185,81,0.14) 0%, rgba(16,22,40,0.96) 46%, #050912 100%)',
          }}
          className="w-full h-[100dvh] flex flex-col text-[#F6F1E7] overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn đêm nhạc Mơ Màng Show Tam Đảo"
        >
          {/* Sticky Editorial Brand Header */}
          <header className="shrink-0 px-4 pt-safe pb-3 border-b border-[#E8B951]/20 bg-[#070D1B]/88 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2 pt-1.5">
              <MoMangLogo compact />
              {orders.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    selectShow(selectedShowId);
                    setActiveNav('my-tickets');
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#E8B951]/16 border border-[#E8B951]/50 text-[11px] font-bold text-[#F9DE91] active:scale-95 transition flex items-center gap-1.5"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Vé của tôi ({orders.length})</span>
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-[#E8B951]/30 text-[10.5px] font-semibold text-[#F9DE91] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#E8B951]" />
                  <span>{DEMO_SHOWS.length} đêm nhạc mở bán</span>
                </span>
              )}
            </div>

            <div className="mt-3">
              <div className="text-[10px] uppercase tracking-[0.22em] text-[#E8B951] font-bold">
                Tam Đảo • Live in the Mist
              </div>
              <h1 className="font-editorial text-[26px] leading-[1.12] font-semibold text-white mt-0.5">
                Chọn đêm nhạc của bạn
              </h1>
              <p className="text-[12px] text-white/65 mt-1 leading-relaxed">
                Chọn 1 trong {DEMO_SHOWS.length} minishow sắp diễn ra để xem sơ đồ ghế 2D &amp; đặt vé trực tiếp.
              </p>
            </div>
          </header>

          {/* Scrollable 5-Show Editorial Poster Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-3.5 pb-safe">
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
                  className={`w-full text-left rounded-[22px] overflow-hidden border transition active:scale-[0.985] shadow-[0_14px_34px_rgba(0,0,0,0.48)] ${
                    isFeatured
                      ? 'bg-gradient-to-b from-[#1A1610]/96 to-[#0B111E]/96 border-[#E8B951]/65'
                      : 'bg-[#0B1221]/94 border-white/12'
                  }`}
                >
                  {/* 16:9 Show Poster Hero */}
                  <div
                    className="relative w-full aspect-[16/9] overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(135deg, #24192B 0%, #15182B 52%, #0A0F1C 100%)',
                    }}
                  >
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
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A101D] via-[#0A101D]/25 to-black/25" />

                    {/* Top Badges */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                      <span
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold backdrop-blur-md border"
                        style={{
                          backgroundColor: isFeatured
                            ? 'rgba(232,185,81,0.94)'
                            : 'rgba(9,14,26,0.76)',
                          color: isFeatured ? '#141008' : '#F9DE91',
                          borderColor: isFeatured
                            ? 'rgba(252,231,168,0.85)'
                            : 'rgba(232,185,81,0.38)',
                        }}
                      >
                        {isFeatured ? '★ Sắp diễn ra' : sh.genre}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/70 backdrop-blur-md border border-white/15 text-emerald-300">
                        Còn {availableCount}/{ALL_SEATS.length} ghế
                      </span>
                    </div>

                    {/* Artist & Subtitle */}
                    <div className="absolute bottom-2.5 inset-x-3">
                      <div className="font-editorial text-[22px] leading-tight font-semibold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.88)]">
                        {sh.artist}
                      </div>
                      <div className="text-[11px] text-white/80 line-clamp-1 mt-0.5">
                        {sh.subtitle}
                      </div>
                    </div>
                  </div>

                  {/* Show Meta + Gold Primary CTA */}
                  <div className="px-3.5 py-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-white/80">
                      <span className="inline-flex items-center gap-1.5 text-[#F9DE91] font-semibold">
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-[#E8B951]" />
                        <span>{sh.dateLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-white/70">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-[#E8B951]/85" />
                        <span>{sh.timeLabel}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10.5px] text-white/55">
                      <MapPin className="w-3 h-3 shrink-0 text-[#E8B951]/80" />
                      <span className="truncate">{sh.venue}</span>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-white/50">Giá vé (gồm 01 đồ uống)</div>
                        <div className="text-[13px] font-extrabold text-[#F9DE91]">
                          {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ –{' '}
                          {sh.tierPrices.VVIP.toLocaleString('vi-VN')}đ
                        </div>
                      </div>
                      <span className="gold-cta shrink-0 px-3.5 py-2 rounded-xl text-[11.5px] font-extrabold flex items-center gap-1">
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
      <div className="w-full h-[100dvh] flex flex-col bg-[#050912] text-[#F6F1E7] overflow-hidden">
        {/* Compact Safe-Area Header */}
        <header className="shrink-0 pt-safe px-3 pb-2 bg-[#070C17] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveNav('seats')}
              className="shrink-0 active:scale-95 transition"
              aria-label="Mơ Màng Show — Đặt vé 2D"
            >
              <MoMangLogo compact />
            </button>

            <button
              type="button"
              onClick={() => setShowSheetOpen(true)}
              className="min-w-0 max-w-[155px] sm:max-w-[230px] rounded-full bg-white/[0.06] border border-white/14 pl-1.5 pr-2 py-1 flex items-center gap-1.5 active:scale-[0.98] transition"
              aria-label="Xem tất cả 5 show"
            >
              <img
                src={assetUrl(activeShow.posterImage)}
                alt={activeShow.artist}
                className="w-6 h-6 rounded-full object-cover border border-[#E8A849]/55 shrink-0"
              />
              <div className="text-left min-w-0 leading-tight">
                <div className="text-[11px] font-bold text-[#F6F1E7] truncate">
                  {activeShow.artist}
                </div>
                <div className="text-[9.5px] text-[#F9DE91]/85 truncate">{activeShow.dateLabel}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#E8A849] shrink-0" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="h-9 px-3 rounded-full bg-gradient-to-r from-[#E8A849]/25 to-[#C9922A]/25 border border-[#E8A849]/65 text-[11.5px] font-extrabold text-[#F9DE91] flex items-center gap-1 active:scale-95 transition shadow-[0_0_16px_rgba(232,168,73,0.22)]"
              aria-label="Chuyển sang trải nghiệm 3D"
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span>3D</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="relative w-9 h-9 rounded-full bg-white/[0.06] border border-white/14 flex items-center justify-center text-[#F6F1E7] active:scale-95 transition"
              aria-label="Mở menu"
            >
              <Menu className="w-4 h-4 text-[#E8A849]" />
              {orders.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E8A849] text-[#141008] text-[9px] font-bold flex items-center justify-center">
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
        <main className="flex-1 min-h-0 relative flex flex-col px-2.5 pb-2">
          {viewMode === 'map' ? (
            <InteractiveSeatMap2D variant="hero" />
          ) : (
            renderSeatList()
          )}

          {/* Floating Mobile Seat Action Card (sits cleanly above sticky cart dock) */}
          {activeSeat && (
            <div className="pointer-events-none absolute bottom-3 inset-x-3.5 z-20">
              <SeatInspectorPanel variant="mobile" />
            </div>
          )}
        </main>

        {/* Sticky Mobile Cart & Checkout Dock */}
        <footer className="shrink-0 pb-safe px-3 pt-2 bg-[#080F1D]/96 border-t border-[#E8A849]/30 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setCartSheetOpen(true)}
            className="flex-1 min-w-0 text-left flex items-center gap-2.5 py-1 active:opacity-80 transition"
          >
            <div className="relative w-9 h-9 rounded-xl bg-[#E8A849]/15 border border-[#E8A849]/40 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#E8A849]" />
              {cartSeatIds.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E8A849] text-[#141008] text-[10px] font-extrabold flex items-center justify-center">
                  {cartSeatIds.length}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1.5 text-[10.5px] text-white/65">
                <span className="truncate">
                  {cartSeatIds.length > 0
                    ? `${cartSeatIds.length} ghế đang giữ`
                    : 'Chưa chọn ghế • Giá từ'}
                </span>
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <span className="font-mono font-bold text-amber-300 shrink-0">
                    ⏱ {formatCountdown(holdExpiresAt - now)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="text-sm font-extrabold text-[#F9DE91] truncate">
                  {(cartSeatIds.length > 0 ? cartTotal : activeShow.tierPrices.Economy).toLocaleString(
                    'vi-VN'
                  )}
                  đ
                </span>
                {cartSeatIds.length > 0 && (
                  <ChevronUp className="w-3.5 h-3.5 text-white/55 shrink-0" />
                )}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleProceedCheckout()}
            className="gold-cta px-4 min-h-[42px] rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 active:scale-[0.97] transition"
          >
            <Ticket className="w-4 h-4" />
            <span>{cartSeatIds.length > 0 ? `Đặt vé (${cartSeatIds.length})` : 'Đặt vé'}</span>
          </button>
        </footer>

        {/* Mobile 5-Show Full-Poster Bottom Sheet */}
        {showSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col justify-end"
            onClick={() => setShowSheetOpen(false)}
          >
            <div
              className="mobile-sheet-glass w-full max-h-[82dvh] rounded-t-[28px] flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-white/25" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-white/10">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#E8A849] font-semibold">
                    Mơ Màng Show Tam Đảo
                  </div>
                  <h3 className="text-sm font-bold text-[#F6F1E7]">
                    Chọn đêm nhạc ({DEMO_SHOWS.length} show)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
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
                      className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 transition active:scale-[0.99] ${
                        selected
                          ? 'bg-[#E8A849]/18 border border-[#E8A849]'
                          : 'bg-white/[0.04] border border-white/10'
                      }`}
                    >
                      <img
                        src={assetUrl(sh.posterImage)}
                        alt={sh.title}
                        className="w-20 h-14 rounded-xl object-cover shrink-0 border border-white/15"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#F6F1E7] truncate">{sh.artist}</div>
                        <div className="flex items-center gap-1 text-[10.5px] text-[#F9DE91] mt-0.5">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {sh.dateLabel} • {sh.timeLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] mt-1">
                          <span className="text-emerald-300 font-semibold">Còn {avail} ghế</span>
                          <span className="text-white/75">
                            Từ {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#E8A849] shrink-0" />}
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
            className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col justify-end"
            onClick={() => setCartSheetOpen(false)}
          >
            <div
              className="mobile-sheet-glass w-full max-h-[78dvh] rounded-t-[28px] flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-white/25" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-white/10">
                <div>
                  <h3 className="text-sm font-bold text-[#F9DE91]">
                    Giỏ vé của tôi ({cartSeatIds.length}/8 ghế)
                  </h3>
                  <p className="text-[10.5px] text-white/60">
                    {activeShow.artist} • {activeShow.dateLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
                  aria-label="Đóng giỏ vé"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto">
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs">
                    <span className="text-amber-200 flex items-center gap-1.5 font-medium">
                      <Clock className="w-3.5 h-3.5 text-amber-400" /> Thời gian giữ chỗ
                    </span>
                    <span className="font-mono font-bold text-[#F9DE91]">
                      {formatCountdown(holdExpiresAt - now)}
                    </span>
                  </div>
                )}

                {cartSeatIds.length === 0 ? (
                  <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 text-center space-y-1.5">
                    <Armchair className="w-6 h-6 text-[#E8A849]/70 mx-auto" />
                    <div className="text-xs font-semibold text-[#F6F1E7]">Giỏ vé đang trống</div>
                    <p className="text-[11px] text-white/60">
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
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: TIER_META[seat.tier].color }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#F6F1E7]">
                                Ghế {seat.id} • {seat.tier}
                              </div>
                              <div className="text-[10.5px] text-white/55 truncate">
                                Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-bold text-[#F9DE91]">
                              {activeShow.tierPrices[seat.tier].toLocaleString('vi-VN')}đ
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="p-1.5 rounded-lg bg-white/[0.06] text-white/65 hover:text-red-300"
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
                        className="text-xs text-red-300/90 font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa hết giỏ vé
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartSheetOpen(false);
                          openCompareModal(cartSeatIds[0], cartSeatIds[1]);
                        }}
                        className="text-xs text-[#F9DE91] font-semibold flex items-center gap-1"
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
                  className="gold-cta w-full py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5"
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
            className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col justify-end"
            onClick={() => setMenuSheetOpen(false)}
          >
            <div
              className="mobile-sheet-glass w-full max-h-[80dvh] rounded-t-[28px] flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-white/25" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-white/10">
                <span className="text-sm font-bold text-[#F9DE91]">Menu Mơ Màng Show</span>
                <button
                  type="button"
                  onClick={() => setMenuSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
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
                        className={`p-3 rounded-2xl flex items-center justify-between gap-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#E8A849] text-[#141008]'
                            : 'bg-white/[0.06] text-[#F6F1E7] border border-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.id === 'my-tickets' && orders.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                              active ? 'bg-[#141008]/20 text-[#141008]' : 'bg-[#E8A849] text-[#141008]'
                            }`}
                          >
                            {orders.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-white/50 font-semibold">
                    Trải nghiệm không gian & Tiện ích
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        setExperienceMode('3d');
                      }}
                      className="p-3 rounded-2xl bg-[#E8A849]/16 border border-[#E8A849]/45 text-xs font-bold text-[#F9DE91] flex items-center justify-center gap-1.5"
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
                      className="p-3 rounded-2xl bg-white/[0.06] border border-white/12 text-xs font-semibold text-[#F6F1E7] flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-4 h-4 text-[#E8A849]" />
                      <span>Ngồi thử 360°</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        openCompareModal(activeSeatId ?? undefined);
                      }}
                      className="col-span-2 p-3 rounded-2xl bg-white/[0.06] border border-white/12 text-xs font-semibold text-[#F6F1E7] flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[#E8A849]" />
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
     DESKTOP WORKSPACE (>= 1024px) — Flagship 2D-First Ticketing Studio
     ========================================================================== */
  return (
    <div
      style={{
        background:
          'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(232,185,81,0.08) 0%, rgba(9,16,32,0.96) 45%, #040812 100%)',
      }}
      className="w-full h-[100dvh] flex flex-col text-[#F6F1E7] overflow-hidden"
    >
      {/* Top Bar */}
      <header className="shrink-0 h-[56px] px-4 xl:px-5 bg-[#060B16]/95 border-b border-white/[0.08] flex items-center justify-between gap-3">
        {/* Left: Brand Logo + Venue Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveNav('seats')}
            className="flex items-center hover:opacity-95 transition shrink-0 cursor-pointer"
            title="Mơ Màng Show — Đặt vé 2D"
          >
            <MoMangLogo compact={false} />
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-[#E8B951]/20 text-[11px] text-[#F9DE91]/85 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#E8B951] shrink-0" />
            <span className="truncate">Tam Đảo • Hát Ca Bồng Bềnh Giữa Sương Mờ</span>
          </div>
        </div>

        {/* Center: Navigation */}
        <nav
          aria-label="Điều hướng chính"
          className="flex items-center gap-1 p-1 rounded-full bg-[#0B1324]/90 border border-white/10 shadow-inner"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-b from-[#FCE7A8] to-[#E8B951] text-[#141008] shadow-[0_2px_14px_rgba(232,185,81,0.38)]'
                    : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'my-tickets' && orders.length > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      active ? 'bg-[#141008]/20 text-[#141008]' : 'bg-[#E8B951] text-[#141008]'
                    }`}
                  >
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
              className="px-3 py-1.5 rounded-full bg-[#E8B951]/16 hover:bg-[#E8B951]/25 border border-[#E8B951]/55 text-xs font-bold text-[#F9DE91] flex items-center gap-1.5 transition cursor-pointer"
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
            className="px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/15 text-xs font-semibold text-[#F6F1E7] flex items-center gap-1.5 transition cursor-pointer"
            title={`Ngồi thử góc nhìn 360° tại ghế ${seatViewTargetId}`}
          >
            <Eye className="w-3.5 h-3.5 text-[#E8B951]" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => setExperienceMode('3d')}
            className="gold-cta px-4 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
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

        {/* Right Inspector & Perforated Ticket Wallet Rail */}
        <aside className="w-[348px] xl:w-[376px] shrink-0 flex flex-col panel-2d rounded-2xl overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {/* Active Seat Inspector */}
            <SeatInspectorPanel variant="desktop" />

            {/* My Cart Section */}
            <section
              aria-label="Giỏ vé của tôi"
              className="rounded-2xl p-3 bg-[#091223]/92 border border-white/10 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#E8B951]" />
                  <h3 className="text-xs font-extrabold text-[#F6F1E7] tracking-wide">
                    Vé đang chọn ({cartSeatIds.length}/8)
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 font-mono text-[11px] font-bold text-amber-300">
                      ⏱ {formatCountdown(holdExpiresAt - now)}
                    </span>
                  )}
                  {cartSeatIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearCart()}
                      className="text-[11px] text-white/55 hover:text-red-300 font-medium cursor-pointer"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
              </div>

              {cartSeatIds.length === 0 ? (
                <div className="rounded-xl bg-white/[0.025] border border-dashed border-white/12 p-3 text-center space-y-1">
                  <div className="text-[11.5px] font-semibold text-white/80">
                    Chưa có vé nào trong giỏ
                  </div>
                  <p className="text-[10.5px] text-white/50 leading-relaxed">
                    Chạm trực tiếp vào ghế trên sơ đồ 2D hoặc bấm{' '}
                    <strong className="text-[#F9DE91]">2/3/4 ghế</strong> để giữ chỗ liền nhau trong
                    10 phút.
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
                            ? 'ticket-stub-2d border-[#E8B951]/60'
                            : 'bg-white/[0.035] border border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        <span
                          className="absolute left-0 inset-y-0 w-1"
                          style={{ backgroundColor: TIER_META[seat.tier].color }}
                        />
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#F6F1E7] truncate flex items-center gap-1.5">
                            <span>Ghế {seat.id}</span>
                            <span
                              className="px-1.5 py-[1px] rounded text-[9.5px] font-bold text-white"
                              style={{ backgroundColor: TIER_META[seat.tier].color }}
                            >
                              {seat.tier}
                            </span>
                          </div>
                          <div className="text-[10px] text-white/55 truncate mt-0.5">
                            Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-dashed border-white/15">
                          <span className="font-extrabold text-[#F9DE91]">
                            {price.toLocaleString('vi-VN')}đ
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void removeSeatFromCart(id);
                            }}
                            className="p-1 rounded-lg text-white/50 hover:text-red-300 hover:bg-white/10 transition cursor-pointer"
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
          <div className="shrink-0 p-3 border-t border-[#E8B951]/20 bg-[#060C18]/98 space-y-2">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white/75">
                  {cartSeatIds.length > 0
                    ? `Tạm tính (${cartSeatIds.length} vé)`
                    : 'Giá vé đêm nhạc từ'}
                </div>
                <div className="text-[10px] text-white/45">
                  Đã gồm 01 đồ uống • Mã ưu đãi MOMANG10
                </div>
              </div>
              <div className="text-lg font-extrabold text-[#F9DE91]">
                {(cartSeatIds.length > 0 ? cartTotal : activeShow.tierPrices.Economy).toLocaleString(
                  'vi-VN'
                )}
                đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleProceedCheckout()}
              className="gold-cta w-full py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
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
    </div>
  );
}
