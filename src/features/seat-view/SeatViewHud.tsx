import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Compass,
  Eye,
  Footprints,
  Map as MapIcon,
  Pause,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { CINEMATIC_TOUR_STOPS } from '@/config/cameraPresets';
import { formatShowDisplayName } from '@/components/ui/SmartPosterImage';
import { SEATS_BY_ID } from '@/data/seatsData';
import { formatDisplayZoneLabel, getSeatZoneInfo } from '@/data/zoneDescriptions';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing, getShowTierColor } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW, getShowLifecycle } from '@/utils/showLifecycle';

/**
 * V4.0 SPATIAL CONTEXT HUD:
 * 1. First-impression Editorial Hero Watermark (top-left, auto-fades when interacting!)
 * 2. Immersive Seat View: SINGLE ultra-slim bottom glass bar (ZERO top obstruction over the stage!)
 * 3. Selected Seat in Overview: Refined floating Luxury Seat Card at bottom-right (zero duplicate pills!)
 * 4. Tour / Walk Modes: Compact glass caption cleanly positioned beneath floating header.
 */
export function SeatViewHud() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const showOverrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const pendingCheckout = useVenueStore((s) => s.pendingCheckout);
  const tourStopIndex = useVenueStore((s) => s.tourStopIndex);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const isShowDropdownOpen = useVenueStore((s) => s.isShowDropdownOpen);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const mobileViewMode = useVenueStore((s) => s.mobileViewMode);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const exitSeatView = useVenueStore((s) => s.exitSeatView);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const setMobileViewMode = useVenueStore((s) => s.setMobileViewMode);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setMapPanelOpen = useVenueStore((s) => s.setMapPanelOpen);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const goToPreset = useVenueStore((s) => s.goToPreset);

  if (isZenFullscreen || activeNav !== 'seats') return null;

  const seat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? EMPTY_UPCOMING_SHOW;
  const showLifecycle = getShowLifecycle(show);
  const cartTotal = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? getEffectiveSeatPricing(show, s, showOverrides).price : 0);
  }, 0);

  const handleDirectCheckout = async (targetSeatId?: string) => {
    if (useVenueStore.getState().cartSeatIds.length === 0 && targetSeatId) {
      await toggleSeatInCart(targetSeatId);
      if (!useVenueStore.getState().cartSeatIds.includes(targetSeatId)) return;
    }
    if (useVenueStore.getState().cartSeatIds.length > 0) {
      setBookingModalOpen(true);
    }
  };

  // 1. Cinematic Tour Caption Pill
  if (cameraMode === 'cinematic-tour') {
    const stop = CINEMATIC_TOUR_STOPS[tourStopIndex] ?? CINEMATIC_TOUR_STOPS[0];
    return (
      <div
        className={`pointer-events-auto fixed top-below-mobile-header lg:top-20 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-lg ${
          mobileViewMode === '2d' ? 'hidden lg:block' : ''
        }`}
      >
        <div className="spatial-glass rounded-full pl-3 pr-2 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#E8B951]/20 border border-[#E8B951]/50 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-[#F9DE91]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#E8B951] font-semibold">
                Cinematic Tour • {tourStopIndex + 1}/{CINEMATIC_TOUR_STOPS.length}
              </div>
              <div className="text-xs font-semibold text-white truncate">{stop.title}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={exitSeatView}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition cursor-pointer"
          >
            <Pause className="w-3 h-3 text-[#F9DE91]" /> Dừng
          </button>
        </div>
      </div>
    );
  }

  // 2. Walk / Free-Explore Hint Pill
  if (cameraMode === 'free-explore' || cameraMode === 'first-person') {
    return (
      <div
        className={`pointer-events-auto fixed top-below-mobile-header lg:top-20 left-1/2 -translate-x-1/2 z-20 ${
          mobileViewMode === '2d' ? 'hidden lg:block' : ''
        }`}
      >
        <div className="spatial-glass rounded-full px-4 py-2 flex items-center gap-3 text-xs">
          <Footprints className="w-3.5 h-3.5 text-[#F9DE91]" />
          <span className="text-white font-medium">
            {cameraMode === 'first-person' ? 'Đi dạo 360°' : 'Bay tự do'}
          </span>
          <span className="hidden sm:inline text-white/65">
            Phím <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[#F9DE91] text-[10px]">W A S D</kbd> + kéo chuột
          </span>
          <button
            type="button"
            onClick={() => setCameraMode('overview')}
            className="px-2.5 py-1 rounded-full bg-[#E8B951]/20 hover:bg-[#E8B951]/35 text-[#F9DE91] font-semibold transition cursor-pointer"
          >
            Thoát
          </button>
        </div>
      </div>
    );
  }

  // 3. IMMERSIVE SEAT VIEW — SINGLE ULTRA-SLIM BOTTOM GLASS BAR (ZERO OBSTRUCTION OVER THE STAGE!)
  if (cameraMode === 'seat-view' && seat) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const effPricing = getEffectiveSeatPricing(show, seat, showOverrides);
    const price = effPricing.price;

    return (
      <>
        {/* Subtle whisper-quiet 360° look hint at top */}
        <div
          className={`pointer-events-none fixed top-below-mobile-header lg:top-[66px] left-1/2 -translate-x-1/2 z-20 max-w-[92vw] ${
            mobileViewMode === '2d' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-3 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-[10.5px] sm:text-[11px] text-white/80 tracking-wide whitespace-nowrap">
            <span className="sm:hidden">Vuốt màn hình để nhìn quanh 360°</span>
            <span className="hidden sm:inline">Kéo chuột hoặc chạm để nhìn quanh 360° • Cuộn để phóng nhẹ</span>
          </div>
        </div>

        {/* Ultra-slim Bottom Eye-Level Telemetry & Booking Bar (keeps 94% of viewport unobstructed!) */}
        <div
          className={`pointer-events-auto fixed bottom-0 lg:bottom-5 left-1/2 -translate-x-1/2 z-30 w-full lg:w-[95%] max-w-4xl px-2.5 lg:px-0 pb-safe lg:pb-0 ${
            mobileViewMode === '2d' ? 'hidden lg:block' : ''
          }`}
        >
          <div className="spatial-dock rounded-2xl px-3 sm:px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {/* Left: Back + Mobile 2D Return + Seat Identity */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={exitSeatView}
                className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer shrink-0 active:scale-95"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#F9DE91]" />
                <span className="lg:hidden">3D</span>
                <span className="hidden lg:inline">Thoát</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode('2d')}
                className="lg:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/45 text-xs font-semibold text-[#F9DE91] transition cursor-pointer shrink-0 active:scale-95"
                aria-label="Quay về sơ đồ vé 2D"
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>2D</span>
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-sm font-bold text-white tracking-tight truncate">Ghế {seat.id}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: getShowTierColor(show, effPricing.tier) }}
                  >
                    {effPricing.tier}
                  </span>
                  <span className="text-sm font-bold text-[#F9DE91] ml-auto sm:ml-0 shrink-0">
                    {price.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                {(() => {
                  const zi = getSeatZoneInfo(seat, effPricing.tier);
                  return (
                    <>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] sm:text-[11px] text-white/70 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Ruler className="w-3 h-3 text-[#E8B951]" /> ~{seat.distanceToStage}m
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Compass className="w-3 h-3 text-[#E8B951]" /> Cao +{seat.elevation.toFixed(1)}m • {seat.viewAngleOffsetDeg}°
                        </span>
                        <span className="hidden sm:inline">{zi.shelterLabel}</span>
                        {seat.obstructionNote ? (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-400" /> {seat.obstructionNote}
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 text-emerald-300"
                            title="Thông số tầm nhìn mô phỏng từ mô hình 3D tham khảo"
                          >
                            <ShieldCheck className="w-3 h-3" /> Thông thoáng
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[10px] leading-snug mt-0.5 line-clamp-1 ${
                          zi.limitedSightline ? 'text-amber-200/90' : 'text-white/55'
                        }`}
                      >
                        {zi.note}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Right: Compare + Add / Checkout */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openCompareModal(seat.id)}
                className="flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition cursor-pointer active:scale-95"
                aria-label="So sánh ghế"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91]" />
                <span className="hidden sm:inline">So sánh</span>
              </button>

              <button
                type="button"
                disabled={status !== 'available' && !inCart}
                onClick={() => void toggleSeatInCart(seat.id)}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs font-bold transition cursor-pointer active:scale-[0.98] ${
                  inCart
                    ? 'bg-emerald-500/22 text-emerald-200 border border-emerald-400/50'
                    : status === 'available'
                      ? 'gold-cta'
                      : 'bg-white/5 text-white/35 cursor-not-allowed'
                }`}
              >
                {inCart ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Đã giữ
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> Chọn ghế này
                  </>
                )}
              </button>

              {cartSeatIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(true)}
                  className="gold-cta px-3.5 min-h-[38px] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Ticket className="w-3.5 h-3.5" /> Đặt ({cartSeatIds.length})
                </button>
              ) : status === 'available' && showLifecycle.isBookable ? (
                <button
                  type="button"
                  onClick={() => void handleDirectCheckout(seat.id)}
                  className="gold-cta px-3.5 min-h-[38px] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Ticket className="w-3.5 h-3.5" /> Đặt &amp; Thanh toán
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </>
    );
  }

  // 4. SELECTED SEAT FLOATING LUXURY CARD (Bottom-Right in Overview when user clicked a chair)
  if (seat && !isMapPanelOpen) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const effPricing = getEffectiveSeatPricing(show, seat, showOverrides);
    const price = effPricing.price;

    return (
      <div className="pointer-events-auto hidden lg:block fixed bottom-[76px] right-5 z-20 w-[312px]">
        <div className="spatial-glass rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-white tracking-tight leading-none">
                  {seat.id}
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: getShowTierColor(show, effPricing.tier) }}
                >
                  {effPricing.tier}
                </span>
              </div>
              {(() => {
                const zi = getSeatZoneInfo(seat, effPricing.tier);
                return (
                  <>
                    <div className="text-[11px] text-white/65 mt-1">
                      Khu {formatDisplayZoneLabel(seat.zoneLabel)} • ~{seat.distanceToStage}m • {zi.shelterLabel}
                    </div>
                    <div
                      className={`text-[10px] leading-snug mt-0.5 ${
                        zi.limitedSightline ? 'text-amber-200/90' : 'text-white/55'
                      }`}
                    >
                      {zi.note}
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="flex items-start gap-2">
              <div className="text-right">
                <div className="text-base font-bold text-[#F9DE91] leading-none">
                  {price.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-[10px] text-white/50 mt-0.5">gồm 01 đồ uống</div>
              </div>
              <button
                type="button"
                onClick={() => focusSeat(null)}
                className="p-1 rounded-full bg-white/[0.06] hover:bg-white/15 text-white/60 hover:text-white transition"
                aria-label="Đóng thẻ ghế"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {seat.obstructionNote && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span className="truncate">{seat.obstructionNote}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => enterSeatView(seat.id)}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-[#E8B951]/45 text-xs font-semibold text-[#F9DE91] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Ngồi thử 360°
            </button>
            <button
              type="button"
              onClick={() => openCompareModal(seat.id)}
              title="So sánh góc nhìn hai ghế"
              className="p-2 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 text-white/85 hover:text-[#F9DE91] transition cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={status !== 'available' && !inCart}
              onClick={() => void toggleSeatInCart(seat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                inCart
                  ? 'bg-emerald-500/22 text-emerald-200 border border-emerald-400/50'
                  : status === 'available'
                    ? 'gold-cta'
                    : 'bg-white/5 text-white/35 cursor-not-allowed'
              }`}
            >
              {inCart ? 'Đã chọn' : '+ Chọn'}
            </button>
          </div>

          {(cartSeatIds.length > 0 || (status === 'available' && showLifecycle.isBookable)) && (
            <button
              type="button"
              onClick={() => void handleDirectCheckout(seat.id)}
              className="gold-cta w-full py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.99]"
            >
              <Ticket className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {cartSeatIds.length > 0
                  ? `Đặt & Thanh toán (${cartSeatIds.length} ghế • ${cartTotal.toLocaleString('vi-VN')}đ)`
                  : `Đặt ghế ${seat.id} & Thanh toán`}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4B. ACTIVE ZONE SEAT-PICKING CONTEXT PILL (Top-Left when zoomed into any zone via hover/click!)
  const activeZonePill =
    cameraMode === 'overview' && activePresetId.startsWith('zone-') && !isMapPanelOpen ? (
      <div className="pointer-events-auto hidden lg:flex fixed top-[74px] left-6 z-20 items-center gap-2">
        <button
          type="button"
          onClick={() => goToPreset('overview')}
          className="glass-pill hover:border-[#E8B951]/70 px-3 py-1.5 rounded-full text-xs font-semibold text-white hover:text-[#F9DE91] flex items-center gap-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#E8B951]" /> Toàn cảnh
        </button>
        <div className="spatial-glass px-3.5 py-1.5 rounded-full border border-[#E8B951]/45 flex items-center gap-2 text-xs">
          <span className="w-2 h-2 rounded-full bg-[#F9DE91] shadow-[0_0_8px_#F9DE91]" />
          <span className="font-bold text-[#F9DE91]">
            {
              (
                {
                  'zone-a1': 'Khu A1 (2 dãy đầu)',
                  'zone-a2': 'Khu A2 (Lưới Võng • 12 ghế)',
                  'zone-a3': 'Khu Lưới Võng A3',
                  'zone-a4-a5': 'Khu A4–A6',
                  'zone-a7-a9': 'Khu A7–A9',
                  'zone-b': 'Khu B (B1–B12)',
                  'zone-c': 'Khu C (Cánh trái · Có mái che)',
                  'zone-d': 'Khu D (Ngoài trời · Mái che linh hoạt)',
                  'zone-e': 'Khu E (Tầng 3 · Mái che linh hoạt)',
                } as Record<string, string>
              )[activePresetId] ?? 'Khu vực chọn ghế'
            }
          </span>
          <span className="text-white/65 text-[11px]">• Nhấn ghế bất kỳ để chọn mua</span>
        </div>
      </div>
    ) : null;

  const floatingCartCheckoutPill =
    !seat && cartSeatIds.length > 0 && !isMapPanelOpen && !pendingCheckout ? (
      <div className="pointer-events-auto hidden lg:block fixed bottom-[88px] right-5 z-20">
        <button
          type="button"
          onClick={() => setBookingModalOpen(true)}
          className="gold-cta px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-2xl transition cursor-pointer active:scale-[0.98]"
        >
          <Ticket className="w-4 h-4 shrink-0" />
          <span>
            Đặt &amp; Thanh toán ({cartSeatIds.length} ghế • {cartTotal.toLocaleString('vi-VN')}đ)
          </span>
        </button>
      </div>
    ) : null;

  if (activeZonePill && !seat) {
    return (
      <>
        {activeZonePill}
        {floatingCartCheckoutPill}
      </>
    );
  }

  // 5. EDITORIAL FIRST-IMPRESSION WATERMARK (Top-Left over Sky — pure luxury cinema!)
  if (
    cameraMode === 'overview' &&
    activePresetId === 'overview' &&
    !seat &&
    !isMapPanelOpen &&
    !isShowDropdownOpen
  ) {
    return (
      <>
        <div className="pointer-events-none hidden lg:flex fixed top-[82px] left-7 z-10 flex-col items-start max-w-[min(560px,46vw)]">
          <div className="text-[9.5px] uppercase tracking-[0.24em] text-[#F9DE91]/90 font-semibold drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
            Tam Đảo • Live in the Mist
          </div>
          <h1 className="font-editorial text-[21px] xl:text-[24px] leading-tight font-bold text-white tracking-[-0.015em] whitespace-nowrap truncate max-w-full mt-1 drop-shadow-[0_4px_20px_rgba(0,0,0,0.88)]">
            {formatShowDisplayName(show.artist)}
          </h1>
          <p className="text-xs font-medium text-white/85 mt-1 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            {show.dateLabel} • {show.timeLabel}
          </p>

          {/* Whisper-light Quick Entry Actions */}
          <div className="pointer-events-auto flex items-center gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => enterSeatView('A1-10')}
              className="glass-pill hover:border-[#E8B951]/70 px-3.5 py-1.5 rounded-full text-[11px] font-semibold text-[#F9DE91] flex items-center gap-1.5 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Ngồi thử 360°
            </button>
            <button
              type="button"
              onClick={() => setMapPanelOpen(true)}
              className="glass-pill hover:border-white/40 px-3.5 py-1.5 rounded-full text-[11px] font-medium text-white/90 flex items-center gap-1.5 transition cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-[#E8B951]" /> Chọn trên sơ đồ 2D
            </button>
          </div>
        </div>
        {floatingCartCheckoutPill}
      </>
    );
  }

  return floatingCartCheckoutPill;
}
