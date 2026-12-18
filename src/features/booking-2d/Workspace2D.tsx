import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  Tag,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  formatVnd,
  SHELTER_LABELS_2D,
  TIER_DESIGN_2D,
} from '@/features/booking-2d/designTokens2D';
import { SeatFilterAndToolsBar } from '@/features/booking-2d/SeatFilterAndToolsBar';
import { SeatInspectorPanel } from '@/features/booking-2d/SeatInspectorPanel';
import { ShowSwitcherBar } from '@/features/booking-2d/ShowSwitcherBar';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { NavSection } from '@/types/venue';

function formatCountdown(msRemaining: number): string {
  const sec = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const DESKTOP_NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'seats', label: 'Đặt vé' },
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
  const appliedVoucher = useVenueStore((s) => s.appliedVoucher);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterStatus = useVenueStore((s) => s.filterStatus);
  const filterShelter = useVenueStore((s) => s.filterShelter);
  const filterMaxPrice = useVenueStore((s) => s.filterMaxPrice);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const orders = useVenueStore((s) => s.orders);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const clearCart = useVenueStore((s) => s.clearCart);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const setToast = useVenueStore((s) => s.setToast);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [listLimit, setListLimit] = useState(120);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [cartSheetExpanded, setCartSheetExpanded] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetDragStartRef = useRef<number | null>(null);

  const [voucherOpen, setVoucherOpen] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherFeedback, setVoucherFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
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

  // 1-second hold countdown & auto-release ticker while holdExpiresAt is active
  useEffect(() => {
    if (holdExpiresAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
      expireHoldIfNeeded();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [holdExpiresAt, expireHoldIfNeeded]);

  // Reset list pagination slice & voucher feedback when show/filters change
  useEffect(() => {
    setListLimit(120);
  }, [
    filterZone,
    filterTier,
    filterStatus,
    filterShelter,
    filterMaxPrice,
    onlyAvailable,
    searchQuery,
    selectedShowId,
  ]);

  useEffect(() => {
    setVoucherFeedback(null);
    if (!appliedVoucher) {
      setVoucherInput('');
    }
  }, [selectedShowId, appliedVoucher]);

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
    const effectiveStatus =
      filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';

    return ALL_SEATS.filter((s) => {
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && s.tier !== filterTier) return false;
      if (filterShelter !== 'ALL' && s.shelter !== filterShelter) return false;
      if (filterMaxPrice !== null && activeShow.tierPrices[s.tier] > filterMaxPrice) return false;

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
  }, [
    filterZone,
    filterTier,
    filterStatus,
    filterShelter,
    filterMaxPrice,
    onlyAvailable,
    searchQuery,
    statuses,
    activeShow.tierPrices,
  ]);

  const { subtotal, discount, finalTotal } = useMemo(() => {
    const sub = cartSeatIds.reduce((sum, id) => {
      const seat = SEATS_BY_ID[id];
      return sum + (seat ? activeShow.tierPrices[seat.tier] : 0);
    }, 0);
    let disc = 0;
    if (sub > 0 && appliedVoucher && VOUCHERS[appliedVoucher]) {
      const v = VOUCHERS[appliedVoucher];
      disc = v.type === 'percent' ? Math.round((sub * v.value) / 100) : v.value;
    }
    return {
      subtotal: sub,
      discount: disc,
      finalTotal: Math.max(0, sub - disc),
    };
  }, [cartSeatIds, activeShow, appliedVoucher]);

  const seatViewTargetId = activeSeatId ?? cartSeatIds[0] ?? 'A1-10';
  const holdRemainingMs = holdExpiresAt !== null ? Math.max(0, holdExpiresAt - now) : 0;
  const isHoldUrgent = holdExpiresAt !== null && holdRemainingMs > 0 && holdRemainingMs <= 120_000;

  const handleApplySidebarVoucher = () => {
    const res = applyVoucherCode(voucherInput);
    setVoucherFeedback({ ok: res.ok, text: res.message });
  };

  const handleClearSidebarVoucher = () => {
    const res = applyVoucherCode(null);
    setVoucherInput('');
    setVoucherFeedback({ ok: res.ok, text: res.message });
  };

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
    setToast('Vui lòng chọn ít nhất một ghế trên sơ đồ trước khi tiếp tục.');
  };

  // Draggable Bottom Sheet Handlers for Mobile Cart Sheet
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    sheetDragStartRef.current = e.clientY;
    setSheetDragY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (sheetDragStartRef.current === null) return;
    const deltaY = e.clientY - sheetDragStartRef.current;
    if (deltaY > 0) {
      setSheetDragY(deltaY);
    } else if (deltaY < -40 && !cartSheetExpanded) {
      setCartSheetExpanded(true);
      sheetDragStartRef.current = null;
      setSheetDragY(0);
    }
  };

  const handleSheetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (sheetDragStartRef.current === null) return;
    const deltaY = e.clientY - sheetDragStartRef.current;
    sheetDragStartRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (deltaY > 85) {
      if (cartSheetExpanded) {
        setCartSheetExpanded(false);
      } else {
        setCartSheetOpen(false);
      }
    }
    setSheetDragY(0);
  };

  const renderSeatList = () => (
    <div className="flex-1 min-h-0 surface-card rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-[#E5E8E5] flex items-center justify-between text-[13px] bg-white shrink-0">
        <span className="font-semibold text-[#171B19] tabular-nums">
          Danh sách vị trí ngồi ({filteredSeats.length}/{ALL_SEATS.length})
        </span>
        <span className="text-xs text-[#5B6661] hidden sm:inline">
          Chọn trực tiếp hoặc xem thử góc nhìn 360° từng vị trí
        </span>
      </div>

      {filteredSeats.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5 bg-[#FAFBF9]">
          <Compass className="w-8 h-8 text-[#87918C]" strokeWidth={1.5} />
          <div className="text-[15px] font-semibold text-[#171B19]">
            Không tìm thấy ghế phù hợp
          </div>
          <p className="text-[13px] text-[#5B6661] max-w-sm leading-relaxed">
            Hãy thử điều chỉnh từ khóa tìm kiếm hoặc mở rộng bộ lọc khu vực và khoảng giá.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#E5E8E5] bg-white">
          {filteredSeats.slice(0, listLimit).map((seat) => {
            const st = statuses[seat.id] ?? 'available';
            const inCart = cartSeatIds.includes(seat.id);
            const isSelected = activeSeatId === seat.id;
            const price = activeShow.tierPrices[seat.tier];
            const td = TIER_DESIGN_2D[seat.tier];

            return (
              <div
                key={seat.id}
                onClick={() => focusSeat(seat.id, false)}
                className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition ${
                  isSelected ? 'bg-[#E9F1ED]/65' : 'hover:bg-[#F7F7F4]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="w-3 h-3 rounded-[4px] shrink-0"
                      style={{ backgroundColor: td.fill }}
                    />
                    <span className="text-[14px] font-bold text-[#171B19]">{seat.id}</span>
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
                      style={{
                        backgroundColor: td.softBg,
                        borderColor: td.softBorder,
                        color: td.textInk,
                      }}
                    >
                      {td.shortLabel}
                    </span>
                    <span className="text-[13px] text-[#5B6661] truncate">
                      Khu {seat.zoneLabel}
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[#5B6661] mt-1 flex items-center gap-2 flex-wrap tabular-nums">
                    <span>Cách sân khấu ~{seat.distanceToStage}m</span>
                    <span className="text-[#D0D7D2]">•</span>
                    <span>{SHELTER_LABELS_2D[seat.shelter]}</span>
                    <span className="text-[#D0D7D2]">•</span>
                    <span className="font-semibold text-[#153D33]">{formatVnd(price)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      enterSeatView(seat.id);
                    }}
                    className="h-10 px-3 rounded-xl btn-secondary text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                    title="Xem góc nhìn 360° tại ghế này"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#153D33] shrink-0" />
                    <span className="hidden sm:inline">360°</span>
                  </button>

                  <button
                    type="button"
                    disabled={st !== 'available' && !inCart}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleSeatInCart(seat.id);
                    }}
                    className={`h-10 px-3.5 rounded-xl text-[12.5px] font-semibold transition ${
                      inCart
                        ? 'bg-[#E9F1ED] text-[#153D33] border border-[#153D33] cursor-pointer'
                        : st === 'available'
                          ? 'btn-primary cursor-pointer'
                          : 'bg-[#F2F4F0] text-[#87918C] border border-[#E5E8E5] cursor-not-allowed'
                    }`}
                  >
                    {inCart
                      ? 'Đã chọn'
                      : st === 'available'
                        ? 'Chọn ghế'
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
            <div className="p-4 text-center">
              <button
                type="button"
                onClick={() => setListLimit((n) => n + 150)}
                className="h-10 px-4 rounded-xl btn-secondary text-[13px] font-medium cursor-pointer tabular-nums"
              >
                Xem thêm {filteredSeats.length - listLimit} ghế còn lại
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCollapsibleVoucherBlock = () => (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setVoucherOpen((v) => !v)}
        className="w-full flex items-center justify-between text-[13px] text-[#5B6661] hover:text-[#171B19] py-0.5 cursor-pointer transition"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Tag className="w-3.5 h-3.5 text-[#B58A4A]" />
          <span>Mã ưu đãi</span>
          {appliedVoucher && (
            <span className="px-2 py-0.5 rounded-md bg-[#E9F1ED] text-[#153D33] text-[11px] font-semibold">
              {appliedVoucher}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${voucherOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {voucherOpen && (
        <div className="space-y-1.5 pt-0.5 mm-popover-anim">
          <div className="flex gap-2">
            <input
              type="text"
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value)}
              placeholder="Nhập mã (VD: MOMANG10)"
              aria-label="Mã ưu đãi"
              className="flex-1 h-10 px-3 rounded-xl mm-input text-[13px] uppercase"
            />
            {appliedVoucher ? (
              <button
                type="button"
                onClick={handleClearSidebarVoucher}
                className="h-10 px-3 rounded-xl btn-secondary text-xs font-semibold shrink-0 cursor-pointer"
              >
                Gỡ mã
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplySidebarVoucher}
                className="h-10 px-3.5 rounded-xl btn-secondary text-xs font-semibold shrink-0 cursor-pointer"
              >
                Áp dụng
              </button>
            )}
          </div>
          {voucherFeedback && (
            <p
              className={`text-xs ${
                voucherFeedback.ok ? 'text-[#24835C]' : 'text-[#C94B45]'
              }`}
            >
              {voucherFeedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );

  /* ==========================================================================
     MOBILE WORKSPACE (< 1024px) — Show-First Entry -> Dedicated Mobile 2D Flow
     ========================================================================== */
  if (isMobileViewport) {
    if (!hasPickedShow) {
      return (
        <div
          className="w-full h-[100dvh] flex flex-col bg-[#F7F7F4] text-[#171B19] overflow-hidden overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn đêm nhạc Mơ Màng Show Tam Đảo"
        >
          {/* Editorial Mobile Brand Header */}
          <header className="shrink-0 px-4 pt-safe pb-3.5 border-b border-[#E5E8E5] bg-white">
            <div className="flex items-center justify-between gap-2 pt-1">
              <MoMangLogo compact tone="dark" />
              {orders.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    selectShow(selectedShowId);
                    setActiveNav('my-tickets');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl btn-accent-outline text-[12.5px] font-semibold flex items-center gap-1.5 tabular-nums"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Vé của tôi ({orders.length})</span>
                </button>
              ) : (
                <span className="text-[12.5px] font-medium text-[#5B6661] tabular-nums">
                  {DEMO_SHOWS.length} đêm nhạc sắp tới
                </span>
              )}
            </div>

            <div className="mt-3.5">
              <div className="text-[12px] font-medium text-[#876128]">
                Mơ Màng Show • Tam Đảo
              </div>
              <h1 className="font-editorial text-[26px] leading-[1.16] font-semibold text-[#171B19] mt-0.5">
                Chọn đêm nhạc của bạn
              </h1>
              <p className="text-[13.5px] text-[#5B6661] mt-1 leading-relaxed">
                Chọn đêm diễn để xem sơ đồ sân khấu thực tế và giữ vị trí ngồi ưng ý.
              </p>
            </div>
          </header>

          {/* Scrollable Editorial Event Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-4 pb-safe">
            {DEMO_SHOWS.map((sh, idx) => {
              const availableCount = availableByShow[sh.id] ?? ALL_SEATS.length;
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    selectShow(sh.id);
                    setActiveNav('seats');
                  }}
                  className="w-full text-left rounded-2xl overflow-hidden bg-white border border-[#E5E8E5] hover:border-[#153D33]/50 shadow-card transition active:scale-[0.99]"
                >
                  {/* Natural 16:9 Artist Poster */}
                  <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#ECEEE9]">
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
                    <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-white/95 text-[11.5px] font-semibold text-[#153D33] shadow-sm tabular-nums">
                      Còn {availableCount} ghế
                    </div>
                  </div>

                  {/* Editorial Card Body */}
                  <div className="p-4 space-y-3">
                    <div>
                      <div className="font-editorial text-[22px] leading-snug font-semibold text-[#171B19]">
                        {sh.artist}
                      </div>
                      <div className="text-[13.5px] text-[#5B6661] mt-0.5 leading-snug">
                        {sh.subtitle}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-[13px] text-[#5B6661]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#171B19]">
                          <Calendar className="w-3.5 h-3.5 text-[#153D33] shrink-0" />
                          <span>{sh.dateLabel}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#87918C] shrink-0" />
                          <span>{sh.timeLabel}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[12.5px] text-[#87918C]">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{sh.venue}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E5E8E5] flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11.5px] text-[#87918C]">Giá vé từ</div>
                        <div className="text-[15px] font-bold text-[#171B19] tabular-nums">
                          {formatVnd(sh.tierPrices.Economy)}
                        </div>
                      </div>
                      <span className="btn-primary min-h-[44px] px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-1.5 shrink-0">
                        <span>Chọn đêm diễn</span>
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
            <div className="h-2" />
          </div>
        </div>
      );
    }

    return (
      <div className="w-full h-[100dvh] flex flex-col bg-[#F7F7F4] text-[#171B19] overflow-hidden overflow-x-hidden">
        {/* Compact Mobile Header (44px touch targets — Zero duplicate show bar) */}
        <header className="shrink-0 pt-safe px-3 pb-2 bg-white border-b border-[#E5E8E5] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveNav('seats')}
            className="min-h-[44px] flex items-center shrink-0"
            aria-label="Mơ Màng Show — Đặt vé"
          >
            <MoMangLogo compact tone="dark" />
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => enterSeatView(seatViewTargetId)}
              className="h-11 px-3 rounded-xl btn-secondary text-[12.5px] font-semibold flex items-center gap-1.5"
              aria-label="Ngồi thử góc nhìn 360 độ"
            >
              <Eye className="w-4 h-4 text-[#153D33] shrink-0" />
              <span>360°</span>
            </button>

            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="h-11 px-3 rounded-xl btn-accent-outline text-[12.5px] font-semibold flex items-center gap-1.5"
              aria-label="Trải nghiệm không gian 3D"
            >
              <Box className="w-4 h-4 shrink-0" />
              <span>3D</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuSheetOpen(true)}
              className="relative w-11 h-11 rounded-xl btn-secondary flex items-center justify-center"
              aria-label="Mở menu"
            >
              <Menu className="w-4 h-4 text-[#171B19]" />
              {orders.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#153D33] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {orders.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Horizontal Event Selector Strip */}
        <ShowSwitcherBar variant="mobile" />

        {/* Minimalist Mobile Search & Filter Bar */}
        <SeatFilterAndToolsBar
          variant="mobile"
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          filteredCount={filteredSeats.length}
          totalCount={ALL_SEATS.length}
        />

        {/* Hero 2D Seat Map / Seat List */}
        <main className="flex-1 min-h-0 relative flex flex-col p-2">
          {viewMode === 'map' ? <InteractiveSeatMap2D variant="hero" /> : renderSeatList()}

          {activeSeat && (
            <div className="pointer-events-none absolute bottom-3 inset-x-3 z-20">
              <SeatInspectorPanel variant="mobile" />
            </div>
          )}
        </main>

        {/* Sticky Mobile Bottom Booking Bar (Honest Empty vs Populated Total) */}
        <footer className="shrink-0 pb-safe px-3.5 pt-2.5 bg-white border-t border-[#E5E8E5] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCartSheetExpanded(false);
              setCartSheetOpen(true);
            }}
            className="flex-1 min-w-0 min-h-[48px] text-left flex items-center justify-between gap-2 py-1"
          >
            <div className="min-w-0">
              {cartSeatIds.length > 0 ? (
                <>
                  <div className="flex items-center gap-2 text-[12px] text-[#5B6661] tabular-nums">
                    <span className="font-medium text-[#153D33]">
                      Đã chọn {cartSeatIds.length} ghế
                    </span>
                    {holdExpiresAt !== null && (
                      <span
                        className={`font-mono font-semibold ${
                          isHoldUrgent ? 'text-[#C94B45]' : 'text-[#876128]'
                        }`}
                      >
                        • {formatCountdown(holdRemainingMs)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[17px] font-bold text-[#171B19] tabular-nums">
                      {formatVnd(finalTotal)}
                    </span>
                    <ChevronUp className="w-4 h-4 text-[#5B6661] shrink-0" />
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[13.5px] font-semibold text-[#171B19]">Chưa chọn ghế</div>
                  <div className="text-[11.5px] text-[#5B6661] truncate">
                    Chạm vào khu vực hoặc ghế trên sơ đồ
                  </div>
                </>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleProceedCheckout()}
            className={`min-h-[48px] px-5 rounded-xl text-[14px] font-semibold flex items-center gap-2 shrink-0 transition ${
              cartSeatIds.length > 0 || (activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available')
                ? 'btn-primary'
                : 'bg-[#E5E8E5] text-[#87918C]'
            }`}
          >
            <span>Tiếp tục</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </footer>

        {/* Draggable / Collapsible Mobile Cart Bottom Sheet */}
        {cartSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-[#171B19]/40 backdrop-blur-[2px] flex flex-col justify-end"
            onClick={() => setCartSheetOpen(false)}
          >
            <div
              style={{
                transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
              }}
              className={`surface-sheet mm-sheet-anim w-full ${
                cartSheetExpanded ? 'max-h-[90dvh]' : 'max-h-[72dvh]'
              } rounded-t-3xl flex flex-col overflow-hidden pb-safe transition-[max-height] duration-200`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Touch-Draggable Grabber Handle */}
              <div
                onPointerDown={handleSheetPointerDown}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={handleSheetPointerUp}
                onPointerCancel={handleSheetPointerUp}
                style={{ touchAction: 'none' }}
                className="pt-3 pb-2 flex flex-col items-center justify-center shrink-0 cursor-ns-resize"
              >
                <div className="w-11 h-1.5 rounded-full bg-[#D0D7D2]" />
              </div>

              <div className="flex items-center justify-between px-4 pb-3 border-b border-[#E5E8E5] shrink-0">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#171B19] tabular-nums">
                    Ghế của bạn ({cartSeatIds.length}/8)
                  </h3>
                  <p className="text-xs text-[#5B6661]">
                    {activeShow.artist} • {activeShow.dateLabel}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCartSheetExpanded((v) => !v)}
                    className="h-10 px-2.5 rounded-xl bg-[#F2F4F0] text-xs font-medium text-[#171B19]"
                  >
                    {cartSheetExpanded ? 'Thu gọn' : 'Mở rộng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartSheetOpen(false)}
                    className="w-10 h-10 rounded-xl bg-[#F2F4F0] text-[#5B6661] flex items-center justify-center"
                    aria-label="Đóng giỏ vé"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-3.5 overflow-y-auto flex-1 min-h-0">
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <div
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-[12.5px] ${
                      isHoldUrgent
                        ? 'bg-[#FDF3F2] border-[#F3C7C4] text-[#C94B45]'
                        : 'bg-[#F3F7F5] border-[#DCE8E2] text-[#153D33]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        {isHoldUrgent ? 'Sắp hết thời gian giữ ghế' : 'Thời gian giữ ghế'}
                      </span>
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatCountdown(holdRemainingMs)}
                    </span>
                  </div>
                )}

                {cartSeatIds.length === 0 ? (
                  <div className="py-8 px-4 text-center space-y-2.5">
                    <Armchair className="w-8 h-8 text-[#87918C] mx-auto" strokeWidth={1.5} />
                    <div className="text-[14.5px] font-semibold text-[#171B19]">
                      Chọn một vị trí để bắt đầu
                    </div>
                    <p className="text-[13px] text-[#5B6661] leading-relaxed">
                      Chạm vào ghế trên sơ đồ hoặc để hệ thống gợi ý ghế cạnh nhau.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCartSheetOpen(false);
                        void findAdjacentSeats(2);
                      }}
                      className="mt-1 h-11 px-4 rounded-xl btn-secondary text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Users className="w-4 h-4 text-[#153D33]" />
                      <span>Gợi ý 2 ghế liền nhau</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      const td = TIER_DESIGN_2D[seat.tier];
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAFBF9] border border-[#E5E8E5] text-[13px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-[4px] shrink-0"
                              style={{ backgroundColor: td.fill }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#171B19] flex items-center gap-1.5">
                                <span>Ghế {seat.id}</span>
                                <span className="text-xs font-medium text-[#5B6661]">
                                  • {td.shortLabel}
                                </span>
                              </div>
                              <div className="text-xs text-[#5B6661] truncate tabular-nums">
                                Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-semibold text-[#171B19] tabular-nums mr-1">
                              {formatVnd(activeShow.tierPrices[seat.tier])}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCartSheetOpen(false);
                                enterSeatView(seat.id);
                              }}
                              className="w-9 h-9 rounded-lg btn-secondary flex items-center justify-center"
                              aria-label={`Xem góc nhìn 360 độ ghế ${id}`}
                            >
                              <Eye className="w-4 h-4 text-[#153D33]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="w-9 h-9 rounded-lg bg-white border border-[#E5E8E5] text-[#5B6661] hover:text-[#C94B45] flex items-center justify-center"
                              aria-label={`Xóa ghế ${id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => void clearCart()}
                        className="min-h-[40px] px-2 text-xs text-[#C94B45] font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartSheetOpen(false);
                          openCompareModal(cartSeatIds[0], cartSeatIds[1]);
                        }}
                        className="min-h-[40px] px-2 text-xs text-[#153D33] font-semibold flex items-center gap-1"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" /> So sánh ghế
                      </button>
                    </div>

                    <div className="pt-2 border-t border-[#E5E8E5]">
                      {renderCollapsibleVoucherBlock()}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-[#E5E8E5] bg-white space-y-2.5 shrink-0">
                {cartSeatIds.length > 0 && (
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="text-[#5B6661]">Tổng thanh toán</span>
                    <span className="text-[18px] font-bold text-[#171B19] tabular-nums">
                      {formatVnd(finalTotal)}
                    </span>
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
                  className="w-full h-[50px] rounded-xl btn-primary text-[14.5px] font-semibold flex items-center justify-center gap-2"
                >
                  <span>
                    {cartSeatIds.length > 0 ? 'Tiếp tục đặt vé' : 'Quay lại chọn ghế'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Menu Bottom Sheet */}
        {menuSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-[#171B19]/40 backdrop-blur-[2px] flex flex-col justify-end"
            onClick={() => setMenuSheetOpen(false)}
          >
            <div
              className="surface-sheet mm-sheet-anim w-full max-h-[84dvh] rounded-t-3xl flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-3 pb-1.5 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-[#D0D7D2]" />
              </div>
              <div className="flex items-center justify-between px-4 pb-3 border-b border-[#E5E8E5]">
                <span className="text-[15px] font-semibold text-[#171B19]">Mơ Màng Show</span>
                <button
                  type="button"
                  onClick={() => setMenuSheetOpen(false)}
                  className="w-10 h-10 rounded-xl bg-[#F2F4F0] text-[#5B6661] flex items-center justify-center"
                  aria-label="Đóng menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3.5 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'seats' as const, label: 'Đặt vé', icon: MapIcon },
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
                        className={`min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-[13.5px] font-semibold transition ${
                          active ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </span>
                        {item.id === 'my-tickets' && orders.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                              active ? 'bg-white/20 text-white' : 'bg-[#153D33] text-white'
                            }`}
                          >
                            {orders.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[#E5E8E5] space-y-2">
                  <div className="text-xs font-medium text-[#5B6661]">
                    Trải nghiệm không gian
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        setExperienceMode('3d');
                      }}
                      className="min-h-[46px] px-3 rounded-xl btn-accent-outline text-[13px] font-semibold flex items-center justify-center gap-1.5"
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
                      className="min-h-[46px] px-3 rounded-xl btn-secondary text-[13px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-4 h-4 text-[#153D33]" />
                      <span>Ngồi thử 360°</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuSheetOpen(false);
                        openCompareModal(activeSeatId ?? undefined);
                      }}
                      className="col-span-2 min-h-[46px] px-3 rounded-xl btn-secondary text-[13px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[#153D33]" />
                      <span>So sánh góc nhìn 2 ghế</span>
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
     DESKTOP WORKSPACE (>= 1024px) — Quiet Luxury Two-Column Booking Studio
     ========================================================================== */
  const canCheckoutNow =
    cartSeatIds.length > 0 ||
    Boolean(activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available');

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-[#F7F7F4] text-[#171B19] overflow-hidden">
      {/* Minimalist 64px Header (Section 4 — No decorative badges, no nested pill nav) */}
      <header className="shrink-0 h-16 px-5 xl:px-6 bg-white border-b border-[#E5E8E5] flex items-center justify-between gap-4 z-40">
        {/* Left: Authentic Mơ Màng Show Logo Only */}
        <button
          type="button"
          onClick={() => setActiveNav('seats')}
          className="flex items-center hover:opacity-85 transition shrink-0 cursor-pointer"
          title="Mơ Màng Show — Đặt vé"
        >
          <MoMangLogo compact={false} tone="dark" />
        </button>

        {/* Center: Clean Editorial Underline Navigation */}
        <nav aria-label="Điều hướng chính" className="h-full flex items-center gap-7">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`relative h-full inline-flex items-center gap-2 text-[14.5px] transition cursor-pointer ${
                  active
                    ? 'text-[#153D33] font-semibold'
                    : 'text-[#66716C] hover:text-[#171B19] font-medium'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'my-tickets' && orders.length > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#E9F1ED] text-[#153D33] text-[11px] font-semibold flex items-center justify-center tabular-nums">
                    {orders.length}
                  </span>
                )}
                {active && (
                  <span
                    className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#153D33]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Ngồi thử 360° (Secondary) & Trải nghiệm 3D */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => enterSeatView(seatViewTargetId)}
            className="h-11 px-4 rounded-xl btn-secondary text-[13.5px] font-medium inline-flex items-center gap-2 cursor-pointer"
            title={`Xem góc nhìn 360° tại ghế ${seatViewTargetId}`}
          >
            <Eye className="w-4 h-4 text-[#153D33]" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => setExperienceMode('3d')}
            className="h-11 px-4 rounded-xl btn-accent-outline text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Box className="w-4 h-4" />
            <span>Trải nghiệm 3D</span>
          </button>
        </div>
      </header>

      {/* Editorial Event Selector */}
      <ShowSwitcherBar variant="desktop" />

      {/* Main Two-Column Booking Workspace (~72% Map / ~28% Booking Summary) */}
      <div className="flex-1 min-h-0 flex gap-3.5 xl:gap-4 px-4 xl:px-6 py-3 overflow-hidden">
        {/* Left Column (70–74%): Toolbar + Interactive Venue Map + Dynamic Legend */}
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

        {/* Right Column (340–392px): Unified Quiet-Luxury Booking Summary Sidebar */}
        <aside
          aria-label="Tóm tắt đặt vé"
          className="w-[340px] xl:w-[372px] 2xl:w-[392px] shrink-0 surface-card rounded-2xl flex flex-col overflow-hidden"
        >
          {/* Top: 16:9 Stage/Seat Vantage Photo + 360° Overlay + Show Summary + Inspected Seat */}
          <div className="shrink-0">
            <SeatInspectorPanel variant="desktop" />
          </div>

          {/* Middle: "Ghế của bạn" (Scrollable) */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[14.5px] font-semibold text-[#171B19]">Ghế của bạn</h2>
                {cartSeatIds.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#E9F1ED] text-[#153D33] text-xs font-semibold tabular-nums">
                    {cartSeatIds.length}/8
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-mono font-semibold inline-flex items-center gap-1 tabular-nums ${
                      isHoldUrgent
                        ? 'bg-[#FDF3F2] text-[#C94B45]'
                        : 'bg-[#F2F4F0] text-[#5B6661]'
                    }`}
                    title="Thời gian giữ ghế còn lại"
                  >
                    {isHoldUrgent ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3 text-[#153D33]" />
                    )}
                    <span>{formatCountdown(holdRemainingMs)}</span>
                  </span>
                )}

                {cartSeatIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearCart()}
                    className="text-xs font-medium text-[#87918C] hover:text-[#C94B45] transition cursor-pointer"
                  >
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {cartSeatIds.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F7F7F4] border border-[#E5E8E5] flex items-center justify-center mb-2.5">
                  <Armchair className="w-5 h-5 text-[#66716C]" strokeWidth={1.5} />
                </div>
                <div className="text-[14.5px] font-semibold text-[#171B19]">
                  Chọn một vị trí để bắt đầu
                </div>
                <p className="text-[12.5px] text-[#5B6661] mt-1 max-w-[250px] leading-relaxed">
                  Nhấp vào ghế còn trống trên sơ đồ hoặc để hệ thống gợi ý các ghế cạnh nhau.
                </p>
                <button
                  type="button"
                  onClick={() => void findAdjacentSeats(2)}
                  className="mt-3.5 h-10 px-4 rounded-xl btn-secondary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#153D33]" />
                  <span>Gợi ý ghế liền nhau</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E8E5]">
                {cartSeatIds.map((id) => {
                  const seat = SEATS_BY_ID[id];
                  if (!seat) return null;
                  const price = activeShow.tierPrices[seat.tier];
                  const td = TIER_DESIGN_2D[seat.tier];
                  const isFocused = activeSeatId === id;

                  return (
                    <div
                      key={id}
                      onClick={() => focusSeat(id, false)}
                      className={`py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition mm-popover-anim ${
                        isFocused ? 'bg-[#E9F1ED]/60' : 'hover:bg-[#F7F7F4]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-7 rounded-full shrink-0"
                          style={{ backgroundColor: td.fill }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-bold text-[#171B19]">{seat.id}</span>
                            <span
                              className="px-1.5 py-[1px] rounded text-[10.5px] font-semibold border"
                              style={{
                                backgroundColor: td.softBg,
                                borderColor: td.softBorder,
                                color: td.textInk,
                              }}
                            >
                              {td.shortLabel}
                            </span>
                          </div>
                          <div className="text-[12px] text-[#5B6661] truncate tabular-nums">
                            Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[13.5px] font-semibold text-[#171B19] tabular-nums mr-1">
                          {formatVnd(price)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            enterSeatView(seat.id);
                          }}
                          title={`Xem góc nhìn 360° ghế ${seat.id}`}
                          aria-label={`Xem góc nhìn 360° ghế ${seat.id}`}
                          className="w-8 h-8 rounded-lg text-[#5B6661] hover:text-[#153D33] hover:bg-[#E9F1ED] flex items-center justify-center transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void removeSeatFromCart(id);
                          }}
                          title={`Xóa ghế ${seat.id}`}
                          aria-label={`Xóa ghế ${seat.id}`}
                          className="w-8 h-8 rounded-lg text-[#87918C] hover:text-[#C94B45] hover:bg-[#FDF3F2] flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom: Collapsible Promo Code + Honest Totals + 52px Forest Pine Primary CTA */}
          <div className="shrink-0 px-4 py-3.5 border-t border-[#E5E8E5] bg-white space-y-3">
            {cartSeatIds.length > 0 && renderCollapsibleVoucherBlock()}

            {cartSeatIds.length > 0 ? (
              <div className="space-y-1.5 pt-0.5 text-[13.5px]">
                <div className="flex items-center justify-between text-[#5B6661]">
                  <span>Tạm tính ({cartSeatIds.length} ghế)</span>
                  <span className="tabular-nums font-medium text-[#171B19]">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between text-[#24835C] font-medium">
                    <span>Ưu đãi ({appliedVoucher})</span>
                    <span className="tabular-nums">-{formatVnd(discount)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-1.5 border-t border-[#E5E8E5]">
                  <span className="text-[14.5px] font-semibold text-[#171B19]">
                    Tổng thanh toán
                  </span>
                  <span className="text-[20px] font-bold text-[#171B19] tabular-nums transition-all">
                    {formatVnd(finalTotal)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-[12.5px] text-[#5B6661] text-center">
                Giá vé đã bao gồm 01 đồ uống tại Mơ Màng Show
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleProceedCheckout()}
              disabled={!canCheckoutNow}
              className="w-full h-[52px] rounded-xl btn-primary text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Tiếp tục đặt vé</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
