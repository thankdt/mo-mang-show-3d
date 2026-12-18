import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Box,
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
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';

const SHELTER_TEXT = {
  covered: 'Có mái che',
  'semi-covered': 'Bán ngoài trời',
  'open-air': 'Ngoài trời',
};

/**
 * Light-First Spatial Context HUD (3D Overview, Tour, Walk & 360° Seat View):
 * Uses restrained `.surface-hud` white pills/cards with high-contrast slate ink across all sky moods.
 */
export function SeatViewHud() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const tourStopIndex = useVenueStore((s) => s.tourStopIndex);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const isShowDropdownOpen = useVenueStore((s) => s.isShowDropdownOpen);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const seatViewOriginMode = useVenueStore((s) => s.seatViewOriginMode);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const exitSeatView = useVenueStore((s) => s.exitSeatView);
  const enter3DOverview = useVenueStore((s) => s.enter3DOverview);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setMapPanelOpen = useVenueStore((s) => s.setMapPanelOpen);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const goToPreset = useVenueStore((s) => s.goToPreset);

  if (isZenFullscreen || activeNav !== 'seats') return null;

  const seat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  // 1. Cinematic Tour Caption Pill
  if (cameraMode === 'cinematic-tour') {
    const stop = CINEMATIC_TOUR_STOPS[tourStopIndex] ?? CINEMATIC_TOUR_STOPS[0];
    return (
      <div className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-lg">
        <div className="surface-hud rounded-full pl-3 pr-2 py-2 flex items-center justify-between gap-3 text-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] uppercase tracking-[0.14em] text-amber-800 font-semibold tabular-nums">
                Cinematic Tour • {tourStopIndex + 1}/{CINEMATIC_TOUR_STOPS.length}
              </div>
              <div className="text-xs font-semibold text-slate-900 truncate">{stop.title}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => goToPreset('overview')}
            className="btn-secondary shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
          >
            <Pause className="w-3 h-3 text-amber-700" /> Dừng
          </button>
        </div>
      </div>
    );
  }

  // 2. Walk / Free-Explore Hint Pill
  if (cameraMode === 'free-explore' || cameraMode === 'first-person') {
    return (
      <div className="pointer-events-auto fixed top-20 left-1/2 -translate-x-1/2 z-20 max-w-[92vw]">
        <div className="surface-hud rounded-full px-3.5 py-2 flex items-center gap-2.5 sm:gap-3 text-xs text-slate-900">
          <Footprints className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span className="text-slate-900 font-semibold whitespace-nowrap">
            {cameraMode === 'first-person' ? 'Đi dạo 360°' : 'Bay tự do'}
          </span>
          <span className="hidden sm:inline text-slate-600 whitespace-nowrap">
            Phím <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-900 font-semibold text-[10.5px]">W A S D</kbd> + kéo chuột
          </span>
          <button
            type="button"
            onClick={() => setCameraMode('overview')}
            className="btn-secondary px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer shrink-0"
          >
            Thoát
          </button>
        </div>
      </div>
    );
  }

  // 3. IMMERSIVE SEAT VIEW — SLIM BOTTOM BAR + LIGHT TOP HINT PILL
  if (cameraMode === 'seat-view' && seat) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const price = show.tierPrices[seat.tier];

    return (
      <>
        {/* Subtle 360° look hint at top */}
        <div className="pointer-events-none fixed top-[66px] left-1/2 -translate-x-1/2 z-20 flex max-w-[92vw]">
          <div className="surface-hud px-3.5 py-1.5 rounded-full text-[11px] font-medium text-slate-900 tracking-wide whitespace-nowrap">
            <span className="sm:hidden">Vuốt màn hình để nhìn quanh 360°</span>
            <span className="hidden sm:inline">Kéo chuột hoặc chạm để nhìn quanh 360° • Cuộn để phóng nhẹ</span>
          </div>
        </div>

        {/* Bottom Eye-Level Telemetry & Booking Bar */}
        <div className="pointer-events-auto fixed bottom-0 lg:bottom-5 left-1/2 -translate-x-1/2 z-30 w-full lg:w-[95%] max-w-4xl px-2.5 lg:px-0 pb-safe lg:pb-0">
          <div className="surface-hud rounded-2xl px-3 sm:px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-slate-900">
            {/* Left: Back + Seat Identity */}
            <div className="flex items-center gap-2 min-w-0">
              {seatViewOriginMode === '2d' ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={exitSeatView}
                    className="btn-secondary flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 active:scale-95"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
                    <span>Quay lại 2D</span>
                  </button>
                  <button
                    type="button"
                    onClick={enter3DOverview}
                    className="btn-accent-outline flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 active:scale-95"
                    title="Chuyển sang chế độ toàn cảnh 3D"
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span className="md:hidden">3D</span>
                    <span className="hidden md:inline">Khám phá 3D</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={exitSeatView}
                  className="btn-secondary flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
                  <span className="sm:hidden">Thoát</span>
                  <span className="hidden sm:inline">Thoát góc nhìn ghế</span>
                </button>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-sm font-bold text-slate-900 tracking-tight truncate">
                    Ghế {seat.id}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: TIER_META[seat.tier].color }}
                  >
                    {seat.tier}
                  </span>
                  <span className="text-sm font-bold text-slate-900 ml-auto sm:ml-0 shrink-0 tabular-nums">
                    {price.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 mt-0.5 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Ruler className="w-3 h-3 text-amber-700" /> ~{seat.distanceToStage}m
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Compass className="w-3 h-3 text-amber-700" /> Cao +{seat.elevation.toFixed(1)}m • {seat.viewAngleOffsetDeg}°
                  </span>
                  <span className="hidden sm:inline">{SHELTER_TEXT[seat.shelter]}</span>
                  {seat.obstructionNote ? (
                    <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                      <AlertTriangle className="w-3 h-3 text-amber-600" /> {seat.obstructionNote}
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 text-emerald-700 font-medium"
                      title="Thông số tầm nhìn mô phỏng từ mô hình 3D tham khảo"
                    >
                      <ShieldCheck className="w-3 h-3" /> Thông thoáng
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Compare + Add / Checkout */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openCompareModal(seat.id)}
                className="btn-secondary flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer active:scale-95"
                aria-label="So sánh ghế"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-slate-700" />
                <span className="hidden sm:inline">So sánh</span>
              </button>

              <button
                type="button"
                disabled={status !== 'available' && !inCart}
                onClick={() => void toggleSeatInCart(seat.id)}
                className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-xl text-xs font-semibold transition cursor-pointer active:scale-[0.98] ${
                  inCart
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-400'
                    : status === 'available'
                      ? 'btn-primary'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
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

              {cartSeatIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(true)}
                  className="btn-primary px-3.5 min-h-[38px] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.98] tabular-nums"
                >
                  <Ticket className="w-3.5 h-3.5" /> Đặt ({cartSeatIds.length})
                </button>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  // 4. SELECTED SEAT FLOATING CARD (Bottom-Right in Desktop Overview when user clicked a chair)
  if (seat && !isMapPanelOpen) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const price = show.tierPrices[seat.tier];

    return (
      <div className="pointer-events-auto hidden lg:block fixed bottom-[82px] right-5 z-20 w-[320px]">
        <div className="surface-hud rounded-2xl p-4 space-y-3 text-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-900 tracking-tight leading-none">
                  {seat.id}
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: TIER_META[seat.tier].color }}
                >
                  {seat.tier}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                Khu {seat.zoneLabel} • ~{seat.distanceToStage}m • {SHELTER_TEXT[seat.shelter]}
              </div>
            </div>
            <div className="flex items-start gap-2">
              <div className="text-right">
                <div className="text-base font-bold text-slate-900 leading-none tabular-nums">
                  {price.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">gồm 01 đồ uống</div>
              </div>
              <button
                type="button"
                onClick={() => focusSeat(null)}
                className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition cursor-pointer"
                aria-label="Đóng thẻ ghế"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {seat.obstructionNote && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span className="truncate">{seat.obstructionNote}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => enterSeatView(seat.id)}
              className="btn-secondary flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-amber-700" /> Ngồi thử 360°
            </button>
            <button
              type="button"
              onClick={() => openCompareModal(seat.id)}
              title="So sánh góc nhìn hai ghế"
              className="btn-secondary p-2 rounded-xl cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-slate-700" />
            </button>
            <button
              type="button"
              disabled={status !== 'available' && !inCart}
              onClick={() => void toggleSeatInCart(seat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                inCart
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-400'
                  : status === 'available'
                    ? 'btn-primary'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {inCart ? 'Đã chọn' : '+ Chọn'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4B. ACTIVE ZONE SEAT-PICKING CONTEXT PILL (Top-Left when zoomed into any zone)
  const activeZonePill =
    cameraMode === 'overview' && activePresetId.startsWith('zone-') && !isMapPanelOpen ? (
      <div className="pointer-events-auto hidden lg:flex fixed top-[74px] left-6 z-20 items-center gap-2">
        <button
          type="button"
          onClick={() => goToPreset('overview')}
          className="surface-hud hover:bg-white px-3 py-1.5 rounded-full text-xs font-semibold text-slate-900 flex items-center gap-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-700" /> Toàn cảnh
        </button>
        <div className="surface-hud px-3.5 py-1.5 rounded-full flex items-center gap-2 text-xs text-slate-900">
          <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
          <span className="font-semibold text-slate-900">
            {
              (
                {
                  'zone-a1-a2': 'Khu A1–A2 & Lưới Võng',
                  'zone-a3': 'Khu Lưới Võng A3',
                  'zone-a4-a5': 'Khu A4–A6',
                  'zone-a7-a9': 'Khu A7–A9',
                  'zone-b': 'Khu B (B1–B12)',
                  'zone-c': 'Khu C (Trong nhà)',
                  'zone-d': 'Khu D (Khán đài mái che)',
                  'zone-e': 'Khu E (Tầng 2–3 mái che)',
                } as Record<string, string>
              )[activePresetId] ?? 'Khu vực chọn ghế'
            }
          </span>
          <span className="text-slate-600 text-[11px]">• Nhấn ghế bất kỳ để chọn mua</span>
        </div>
      </div>
    ) : null;

  if (activeZonePill && !seat) {
    return activeZonePill;
  }

  // 5. DESKTOP OVERVIEW EDITORIAL CARD (Top-Left in `.surface-hud` for crisp AA contrast)
  if (
    cameraMode === 'overview' &&
    activePresetId === 'overview' &&
    !seat &&
    !isMapPanelOpen &&
    !isShowDropdownOpen
  ) {
    return (
      <div className="pointer-events-auto hidden lg:flex fixed top-[76px] left-6 z-10 max-w-[340px]">
        <div className="surface-hud rounded-2xl px-4 py-3.5 flex flex-col items-start text-slate-900">
          <div className="text-[10.5px] uppercase tracking-[0.2em] text-amber-800 font-semibold">
            Tam Đảo • Live in the Mist
          </div>
          <h1 className="font-editorial text-[34px] leading-[1.06] font-semibold text-slate-900 tracking-tight mt-1">
            {show.artist}
          </h1>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            {show.dateLabel} • {show.timeLabel}
          </p>

          {/* Quick Entry Actions */}
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => enterSeatView('A1-10')}
              className="btn-primary px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Ngồi thử 360°
            </button>
            <button
              type="button"
              onClick={() => setMapPanelOpen(true)}
              className="btn-secondary px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-amber-700" /> Chọn trên sơ đồ 2D
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
