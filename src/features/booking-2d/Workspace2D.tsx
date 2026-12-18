import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Box,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ThemeToggle2D } from '@/components/ui/ThemeToggle2D';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  computeOrderPricing,
  filterSeats,
  formatCountdown,
} from '@/features/booking-2d/bookingSelectors';
import {
  formatVnd,
  SHELTER_LABELS_2D,
  TIER_DESIGN_2D,
} from '@/features/booking-2d/designTokens2D';
import { SeatFilterAndToolsBar } from '@/features/booking-2d/SeatFilterAndToolsBar';
import { SeatInspectorPanel } from '@/features/booking-2d/SeatInspectorPanel';
import { ShowSwitcherBar } from '@/features/booking-2d/ShowSwitcherBar';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';

const CHECKOUT_STEPS = [
  { id: 1, label: 'Chọn vé', active: true },
  { id: 2, label: 'Thông tin đặt vé', active: false },
  { id: 3, label: 'Thanh toán', active: false },
] as const;

export function Workspace2D() {
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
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

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const clearCart = useVenueStore((s) => s.clearCart);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const setToast = useVenueStore((s) => s.setToast);

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [listLimit, setListLimit] = useState(120);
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

  useEffect(() => {
    if (holdExpiresAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
      expireHoldIfNeeded();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [holdExpiresAt, expireHoldIfNeeded]);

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

  const filteredSeats = useMemo(
    () =>
      filterSeats(ALL_SEATS, statuses, cartSeatIds, {
        filterZone,
        filterTier,
        filterStatus,
        filterShelter,
        filterMaxPrice,
        onlyAvailable,
        searchQuery,
        show: activeShow,
      }),
    [
      statuses,
      cartSeatIds,
      filterZone,
      filterTier,
      filterStatus,
      filterShelter,
      filterMaxPrice,
      onlyAvailable,
      searchQuery,
      activeShow,
    ]
  );

  const { subtotal, discount, finalTotal } = useMemo(
    () => computeOrderPricing(cartSeatIds, activeShow, appliedVoucher),
    [cartSeatIds, activeShow, appliedVoucher]
  );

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
      navigateTo(ROUTES.checkoutInfo());
      return;
    }
    if (activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available') {
      await toggleSeatInCart(activeSeat.id);
      if (useVenueStore.getState().cartSeatIds.length > 0) {
        setCartSheetOpen(false);
        navigateTo(ROUTES.checkoutInfo());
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
    <div className="flex-1 min-h-0 bg-[#27272A] border border-[#48484E] rounded-[10px] overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-[#48484E] flex items-center justify-between text-[13px] bg-[#18181B] shrink-0">
        <span className="font-bold text-white tabular-nums">
          Danh sách vị trí ngồi ({filteredSeats.length}/{ALL_SEATS.length})
        </span>
        <span className="text-xs text-[#B8B8C0] hidden sm:inline">
          Chọn trực tiếp hoặc ngồi thử 360° từng vị trí
        </span>
      </div>

      {filteredSeats.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5 bg-[#202023]">
          <Compass className="w-8 h-8 text-[#92929D]" strokeWidth={1.5} />
          <div className="text-[15px] font-bold text-white">Không tìm thấy ghế phù hợp</div>
          <p className="text-[13px] text-[#B8B8C0] max-w-sm leading-relaxed">
            Hãy thử điều chỉnh từ khóa tìm kiếm hoặc mở rộng bộ lọc khu vực và khoảng giá.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#4B4B50] bg-[#27272A]">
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
                  isSelected ? 'bg-[#38383D]' : 'hover:bg-[#38383D]/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="w-3 h-3 rounded-[4px] shrink-0"
                      style={{ backgroundColor: td.fill }}
                    />
                    <span className="text-[14px] font-bold text-white">{seat.id}</span>
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-[6px]"
                      style={{
                        backgroundColor: td.fill,
                        color: td.textOnFill,
                      }}
                    >
                      {td.shortLabel}
                    </span>
                    <span className="text-[13px] text-[#B8B8C0] truncate">
                      Khu {seat.zoneLabel}
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[#B8B8C0] mt-1 flex items-center gap-2 flex-wrap tabular-nums">
                    <span>Cách sân khấu ~{seat.distanceToStage}m</span>
                    <span className="text-[#4B4B50]">•</span>
                    <span>{SHELTER_LABELS_2D[seat.shelter]}</span>
                    <span className="text-[#4B4B50]">•</span>
                    <span className="font-bold text-[#2DC275]">{formatVnd(price)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      enterSeatView(seat.id);
                    }}
                    className="h-10 px-3 rounded-[8px] tb-btn-secondary text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                    title="Ngồi thử 360° tại ghế này"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#2DC275] shrink-0" />
                    <span className="hidden sm:inline">360°</span>
                  </button>

                  <button
                    type="button"
                    disabled={st !== 'available' && !inCart}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleSeatInCart(seat.id);
                    }}
                    className={`h-10 px-3.5 rounded-[8px] text-[12.5px] font-bold transition ${
                      inCart
                        ? 'bg-[#2DC275]/20 text-[#2DC275] border border-[#2DC275] cursor-pointer'
                        : st === 'available'
                          ? 'tb-btn-primary cursor-pointer'
                          : 'bg-[#505056] text-[#B8B8C0] border border-[#48484E] cursor-not-allowed'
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
                className="h-10 px-4 rounded-[8px] tb-btn-secondary text-[13px] font-semibold cursor-pointer tabular-nums"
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
        className="w-full flex items-center justify-between text-[13px] text-[#B8B8C0] hover:text-white py-0.5 cursor-pointer transition"
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Tag className="w-3.5 h-3.5 text-[#2DC275]" />
          <span>Mã ưu đãi</span>
          {appliedVoucher && (
            <span className="px-2 py-0.5 rounded-[6px] bg-[#2DC275]/20 text-[#2DC275] text-[11px] font-bold">
              {appliedVoucher}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${voucherOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {voucherOpen && (
        <div className="space-y-1.5 pt-0.5 tb-popover-anim">
          <div className="flex gap-2">
            <input
              type="text"
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value)}
              placeholder="Nhập mã (VD: MOMANG10)"
              aria-label="Mã ưu đãi"
              className="flex-1 h-10 px-3 rounded-[8px] tb-input text-[13px] uppercase"
            />
            {appliedVoucher ? (
              <button
                type="button"
                onClick={handleClearSidebarVoucher}
                className="h-10 px-3 rounded-[8px] tb-btn-secondary text-xs font-semibold shrink-0 cursor-pointer"
              >
                Gỡ mã
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplySidebarVoucher}
                className="h-10 px-3.5 rounded-[8px] tb-btn-secondary text-xs font-semibold shrink-0 cursor-pointer"
              >
                Áp dụng
              </button>
            )}
          </div>
          {voucherFeedback && (
            <p className={`text-xs ${voucherFeedback.ok ? 'text-[#2DC275]' : 'text-[#FF5757]'}`}>
              {voucherFeedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );

  /* ==========================================================================
     MOBILE WORKSPACE (< 1024px) — Direct 100dvh Dark 2D Seat Selection
     ========================================================================== */
  if (isMobileViewport) {
    return (
      <div className="w-full h-[100dvh] flex flex-col bg-[#202023] text-white overflow-hidden overflow-x-hidden">
        {/* Compact 56px Mobile Dark Header */}
        <header className="shrink-0 h-14 px-2.5 bg-[#18181B] border-b border-[#48484E] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo(ROUTES.eventDetail(activeShow.slug))}
            className="w-10 h-10 rounded-[8px] bg-[#27272A] border border-[#48484E] text-white flex items-center justify-center shrink-0"
            aria-label="Quay lại chi tiết đêm nhạc"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <ShowSwitcherBar variant="mobile" />

          <div className="flex items-center gap-1.5 shrink-0">
            {holdExpiresAt !== null && cartSeatIds.length > 0 && (
              <span
                className={`h-9 px-2 rounded-[8px] border text-[11.5px] font-mono font-bold inline-flex items-center gap-1 tabular-nums ${
                  isHoldUrgent
                    ? 'bg-[#FF5757]/15 border-[#FF5757]/50 text-[#FF5757]'
                    : 'bg-[#FFB547]/15 border-[#FFB547]/50 text-[#FFB547]'
                }`}
                aria-label="Thời gian giữ ghế"
              >
                <Clock className="w-3 h-3 shrink-0" />
                <span>{formatCountdown(holdRemainingMs)}</span>
              </span>
            )}

            <ThemeToggle2D variant="surface" compact />

            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="h-10 px-2.5 rounded-[8px] bg-[#2DC275]/15 border border-[#2DC275]/45 text-[#2DC275] text-[12px] font-bold flex items-center gap-1 shrink-0"
              aria-label="Trải nghiệm không gian 3D"
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              <span>3D</span>
            </button>
          </div>
        </header>

        {/* Scrollable Category Legend + Search/Filter/Adjacent/List Bar */}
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

        {/* Sticky Mobile Bottom Bar */}
        <footer className="shrink-0 pb-safe px-3.5 pt-2.5 bg-[#18181B] border-t border-[#48484E] flex items-center justify-between gap-3">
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
                  <div className="flex items-center gap-2 text-[12px] text-[#B8B8C0] tabular-nums">
                    <span className="font-semibold text-[#2DC275]">
                      Đã chọn {cartSeatIds.length}/8 ghế
                    </span>
                    {holdExpiresAt !== null && (
                      <span
                        className={`font-mono font-bold ${
                          isHoldUrgent ? 'text-[#FF5757]' : 'text-[#FFB547]'
                        }`}
                      >
                        • {formatCountdown(holdRemainingMs)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[17px] font-bold text-white tabular-nums">
                      {formatVnd(finalTotal)}
                    </span>
                    <ChevronUp className="w-4 h-4 text-[#B8B8C0] shrink-0" />
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[13.5px] font-bold text-white">Chưa chọn ghế</div>
                  <div className="text-[11.5px] text-[#B8B8C0] truncate">
                    Chạm vào khu vực hoặc ghế trên sơ đồ
                  </div>
                </>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleProceedCheckout()}
            className={`min-h-[48px] px-5 rounded-[8px] text-[14px] flex items-center gap-2 shrink-0 transition ${
              cartSeatIds.length > 0 ||
              (activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available')
                ? 'tb-btn-primary'
                : 'bg-[#424247] text-[#92929D] border border-[#48484E]'
            }`}
          >
            <span>Tiếp tục</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </footer>

        {/* Swipeable / Draggable Dark Mobile Cart Bottom Sheet */}
        {cartSheetOpen && (
          <div
            className="fixed inset-0 z-40 bg-[#18181B]/75 flex flex-col justify-end"
            onClick={() => setCartSheetOpen(false)}
          >
            <div
              style={{
                transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
              }}
              className={`tb-sheet tb-sheet-anim w-full ${
                cartSheetExpanded ? 'max-h-[90dvh]' : 'max-h-[72dvh]'
              } rounded-t-[16px] flex flex-col overflow-hidden pb-safe transition-[max-height] duration-200`}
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
                <div className="w-11 h-1.5 rounded-full bg-[#4B4B50]" />
              </div>

              <div className="flex items-center justify-between px-4 pb-3 border-b border-[#4B4B50] shrink-0">
                <div>
                  <h3 className="text-[15px] font-bold text-white tabular-nums">
                    Ghế của bạn ({cartSeatIds.length}/8)
                  </h3>
                  <p className="text-xs text-[#B8B8C0]">
                    {activeShow.artist} • {activeShow.dateLabel}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCartSheetExpanded((v) => !v)}
                    className="h-9 px-2.5 rounded-[8px] bg-[#424247] border border-[#48484E] text-xs font-medium text-white"
                  >
                    {cartSheetExpanded ? 'Thu gọn' : 'Mở rộng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartSheetOpen(false)}
                    className="w-9 h-9 rounded-[8px] bg-[#424247] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center"
                    aria-label="Đóng giỏ vé"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-3.5 overflow-y-auto flex-1 min-h-0">
                {holdExpiresAt !== null && cartSeatIds.length > 0 && (
                  <div
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-[8px] border text-[12.5px] ${
                      isHoldUrgent
                        ? 'bg-[#FF5757]/15 border-[#FF5757]/45 text-[#FF5757]'
                        : 'bg-[#FFB547]/15 border-[#FFB547]/45 text-[#FFB547]'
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
                    <Armchair className="w-8 h-8 text-[#92929D] mx-auto" strokeWidth={1.5} />
                    <div className="text-[14.5px] font-bold text-white">
                      Chọn một vị trí để bắt đầu
                    </div>
                    <p className="text-[13px] text-[#B8B8C0] leading-relaxed">
                      Chạm vào ghế trên sơ đồ hoặc để hệ thống gợi ý 2 ghế liền nhau.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCartSheetOpen(false);
                        void findAdjacentSeats(2);
                      }}
                      className="mt-1 h-11 px-4 rounded-[8px] tb-btn-secondary text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Users className="w-4 h-4 text-[#2DC275]" />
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
                          className="flex items-center justify-between gap-2 p-3 rounded-[8px] bg-[#27272A] border border-[#48484E] text-[13px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-[4px] shrink-0"
                              style={{ backgroundColor: td.fill }}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white flex items-center gap-1.5">
                                <span>Ghế {seat.id}</span>
                                <span className="text-xs font-medium text-[#B8B8C0]">
                                  • {td.shortLabel}
                                </span>
                              </div>
                              <div className="text-xs text-[#B8B8C0] truncate tabular-nums">
                                Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-bold text-[#2DC275] tabular-nums mr-1">
                              {formatVnd(activeShow.tierPrices[seat.tier])}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCartSheetOpen(false);
                                enterSeatView(seat.id);
                              }}
                              className="w-9 h-9 rounded-[8px] tb-btn-secondary flex items-center justify-center"
                              aria-label={`Ngồi thử 360 độ ghế ${id}`}
                            >
                              <Eye className="w-4 h-4 text-[#2DC275]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="w-9 h-9 rounded-[8px] bg-[#424247] border border-[#48484E] text-[#B8B8C0] hover:text-[#FF5757] flex items-center justify-center"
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
                        className="min-h-[40px] px-2 text-xs text-[#FF5757] font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa hết
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCartSheetOpen(false);
                          openCompareModal(cartSeatIds[0], cartSeatIds[1]);
                        }}
                        className="min-h-[40px] px-2 text-xs text-[#2DC275] font-semibold flex items-center gap-1"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" /> So sánh ghế
                      </button>
                    </div>

                    <div className="pt-2 border-t border-[#4B4B50]">
                      {renderCollapsibleVoucherBlock()}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-[#48484E] bg-[#27272A] space-y-2.5 shrink-0">
                {cartSeatIds.length > 0 && (
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="text-[#B8B8C0]">Tổng thanh toán</span>
                    <span className="text-[18px] font-bold text-[#2DC275] tabular-nums">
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
                  className="w-full h-[50px] rounded-[8px] tb-btn-primary text-[14.5px] flex items-center justify-center gap-2"
                >
                  <span>
                    {cartSeatIds.length > 0 ? 'Tiếp tục đặt vé' : 'Quay lại chọn ghế'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ==========================================================================
     DESKTOP WORKSPACE (>= 1024px) — 100dvh Dark Ticketbox Two-Column Workspace
     ========================================================================== */
  const canCheckoutNow =
    cartSeatIds.length > 0 ||
    Boolean(activeSeat && (statuses[activeSeat.id] ?? 'available') === 'available');

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-[#202023] text-white overflow-hidden">
      {/* Compact 64px Distraction-Free Header */}
      <header className="shrink-0 h-16 px-4 xl:px-6 bg-[#18181B] border-b border-[#48484E] flex items-center justify-between gap-3 z-40">
        {/* Left: Back Button + Logo */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo(ROUTES.eventDetail(activeShow.slug))}
            className="h-10 px-3 rounded-[8px] bg-[#27272A] hover:bg-[#38383D] border border-[#48484E] text-[13px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 text-[#B8B8C0]" />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo(ROUTES.home())}
            className="flex items-center hover:opacity-90 transition cursor-pointer shrink-0"
            title="Về trang chủ Mơ Màng Show"
          >
            <MoMangLogo compact tone="light" />
          </button>
        </div>

        {/* Center: 3-Step Checkout Progress Indicator */}
        <nav
          aria-label="Tiến trình đặt vé"
          className="hidden lg:flex items-center gap-2 xl:gap-4 min-w-0"
        >
          {CHECKOUT_STEPS.map((step, idx) => (
            <div key={step.id} className="flex items-center gap-2 xl:gap-3 shrink-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-6 h-6 rounded-full text-[11.5px] font-bold flex items-center justify-center tabular-nums ${
                    step.active
                      ? 'bg-[#2DC275] text-[#18181B]'
                      : 'bg-[#27272A] border border-[#48484E] text-[#92929D]'
                  }`}
                >
                  {step.id}
                </span>
                <span
                  className={`text-xs xl:text-[13px] whitespace-nowrap ${
                    step.active ? 'font-bold text-[#2DC275]' : 'font-medium text-[#92929D]'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {idx < CHECKOUT_STEPS.length - 1 && (
                <div className="w-4 xl:w-8 h-px bg-[#48484E]" aria-hidden="true" />
              )}
            </div>
          ))}
        </nav>

        {/* Right: Active Hold Countdown + Show Switcher */}
        <div className="flex items-center gap-2.5 shrink-0">
          {holdExpiresAt !== null && cartSeatIds.length > 0 && (
            <div
              className={`h-10 px-3 rounded-[8px] border text-[12.5px] font-mono font-bold inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap ${
                isHoldUrgent
                  ? 'bg-[#FF5757]/15 border-[#FF5757]/55 text-[#FF5757]'
                  : 'bg-[#FFB547]/15 border-[#FFB547]/55 text-[#FFB547]'
              }`}
              title="Thời gian giữ ghế còn lại"
            >
              {isHoldUrgent ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{formatCountdown(holdRemainingMs)}</span>
            </div>
          )}

          <ThemeToggle2D variant="surface" />

          <ShowSwitcherBar variant="header" />
        </div>
      </header>

      {/* Main Two-Column Booking Workspace */}
      <div className="flex-1 min-h-0 flex gap-3.5 xl:gap-4 px-4 xl:px-6 py-3 overflow-hidden">
        {/* Left Column: Price Legend + Tools Bar + Interactive 876-Seat Map */}
        <main className="flex-1 min-w-0 flex flex-col gap-2 min-h-0">
          <SeatFilterAndToolsBar
            variant="desktop"
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            filteredCount={filteredSeats.length}
            totalCount={ALL_SEATS.length}
          />

          <div className="flex-1 min-h-0 flex flex-col">
            {viewMode === 'map' ? (
              <InteractiveSeatMap2D
                variant="hero"
                viewMode={viewMode}
                onToggleViewMode={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
              />
            ) : (
              renderSeatList()
            )}
          </div>
        </main>

        {/* Right Booking Sidebar (360–400px, #38383D) */}
        <aside
          aria-label="Tóm tắt đặt vé"
          className="w-[360px] xl:w-[380px] 2xl:w-[400px] shrink-0 bg-[#38383D] border border-[#48484E] rounded-[10px] flex flex-col overflow-hidden"
        >
          {/* Top: 16:9 Vantage Preview + "Ngồi thử 360°" + Show Summary + Inspected Seat */}
          <div className="shrink-0">
            <SeatInspectorPanel variant="desktop" />
          </div>

          {/* Middle: "Ghế của bạn (N/8)" (Scrollable) */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-white">Ghế của bạn</h2>
                <span className="px-2 py-0.5 rounded-[6px] bg-[#27272A] border border-[#48484E] text-[#2DC275] text-xs font-bold tabular-nums">
                  {cartSeatIds.length}/8
                </span>
              </div>

              {cartSeatIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearCart()}
                  className="text-xs font-semibold text-[#B8B8C0] hover:text-[#FF5757] transition cursor-pointer"
                >
                  Xóa hết
                </button>
              )}
            </div>

            {cartSeatIds.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 px-3">
                <div className="w-11 h-11 rounded-[10px] bg-[#27272A] border border-[#48484E] flex items-center justify-center mb-2.5">
                  <Armchair className="w-5 h-5 text-[#B8B8C0]" strokeWidth={1.5} />
                </div>
                <div className="text-[14px] font-bold text-white">Chọn một vị trí để bắt đầu</div>
                <p className="text-[12.5px] text-[#B8B8C0] mt-1 max-w-[260px] leading-relaxed">
                  Nhấp vào ghế còn trống trên sơ đồ hoặc để hệ thống gợi ý 2 ghế liền nhau.
                </p>
                <button
                  type="button"
                  onClick={() => void findAdjacentSeats(2)}
                  className="mt-3.5 h-10 px-4 rounded-[8px] tb-btn-secondary text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#2DC275]" />
                  <span>Gợi ý 2 ghế liền nhau</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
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
                      className={`p-2.5 rounded-[8px] border flex items-center justify-between gap-2 cursor-pointer transition tb-popover-anim ${
                        isFocused
                          ? 'bg-[#2DC275]/10 border-[#2DC275]'
                          : 'bg-[#27272A] border-[#48484E] hover:bg-[#424247]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-7 rounded-full shrink-0"
                          style={{ backgroundColor: td.fill }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13.5px] font-bold text-white">{seat.id}</span>
                            <span
                              className="px-1.5 py-[1px] rounded-[4px] text-[10.5px] font-bold"
                              style={{
                                backgroundColor: td.fill,
                                color: td.textOnFill,
                              }}
                            >
                              {td.shortLabel}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#B8B8C0] truncate tabular-nums">
                            Khu {seat.zoneLabel} • ~{seat.distanceToStage}m
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[13px] font-bold text-[#2DC275] tabular-nums mr-1">
                          {formatVnd(price)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            enterSeatView(seat.id);
                          }}
                          title={`Ngồi thử 360° ghế ${seat.id}`}
                          aria-label={`Ngồi thử 360° ghế ${seat.id}`}
                          className="w-8 h-8 rounded-[6px] bg-[#424247] hover:bg-[#45454A] text-[#2DC275] flex items-center justify-center transition cursor-pointer"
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
                          className="w-8 h-8 rounded-[6px] bg-[#424247] hover:bg-[#FF5757]/20 text-[#B8B8C0] hover:text-[#FF5757] flex items-center justify-center transition cursor-pointer"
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

          {/* Bottom: Collapsible Promo Code + Totals + Drink Inclusion + 50px Green CTA */}
          <div className="shrink-0 px-4 py-3.5 border-t border-[#48484E] bg-[#27272A] space-y-3">
            {cartSeatIds.length > 0 && renderCollapsibleVoucherBlock()}

            {cartSeatIds.length > 0 ? (
              <div className="space-y-1.5 pt-0.5 text-[13px]">
                <div className="flex items-center justify-between text-[#B8B8C0]">
                  <span>Tạm tính ({cartSeatIds.length} ghế)</span>
                  <span className="tabular-nums font-semibold text-white">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between text-[#2DC275] font-medium">
                    <span>Ưu đãi ({appliedVoucher})</span>
                    <span className="tabular-nums">-{formatVnd(discount)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-2 border-t border-[#4B4B50]">
                  <span className="text-[14px] font-bold text-white">Tổng thanh toán</span>
                  <span className="text-[20px] font-bold text-[#2DC275] tabular-nums">
                    {formatVnd(finalTotal)}
                  </span>
                </div>
                <div className="text-[11.5px] text-[#92929D] text-right">
                  Giá vé đã bao gồm 01 đồ uống
                </div>
              </div>
            ) : (
              <div className="text-[12px] text-[#B8B8C0] text-center">
                Giá vé đã bao gồm 01 đồ uống tại Mơ Màng Show
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleProceedCheckout()}
              disabled={!canCheckoutNow}
              className="w-full h-[50px] rounded-[8px] tb-btn-primary text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
