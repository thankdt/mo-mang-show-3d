import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Compass,
  Eye,
  Footprints,
  Pause,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Umbrella,
} from 'lucide-react';
import { CINEMATIC_TOUR_STOPS } from '@/config/cameraPresets';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';

const SHELTER_TEXT = {
  covered: 'Dưới mái che',
  'semi-covered': 'Mái bạt / Bán ngoài trời',
  'open-air': 'Ngoài trời',
};

const AISLE_TEXT = {
  aisle: 'Sát lối đi',
  'near-aisle': 'Gần lối đi',
  middle: 'Giữa hàng',
};

/**
 * Floating Context HUD over the 3D Viewport:
 * - In Seat View: Shows seated eye-level stats, modeled obstruction warning, 360° head-look tip,
 *   Add to Cart, Compare Seat, and Exit back to Overview!
 * - In Overview (when a seat is clicked): Compact floating Seat Quick-Action Pill!
 * - In Free Explore / First Person: Navigation key hint bar!
 * - In Cinematic Tour: Active stop caption + Exit Tour button!
 */
export function SeatViewHud() {
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const tourStopIndex = useVenueStore((s) => s.tourStopIndex);

  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const exitSeatView = useVenueStore((s) => s.exitSeatView);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);

  const seat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  // 1. Cinematic Tour Overlay Banner
  if (cameraMode === 'cinematic-tour') {
    const stop = CINEMATIC_TOUR_STOPS[tourStopIndex] ?? CINEMATIC_TOUR_STOPS[0];
    return (
      <div className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-lg">
        <div className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-4 border border-[#E8B951]/45 shadow-gold">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#E8B951]/20 border border-[#E8B951]/50 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#F9DE91]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-[#E8B951] font-semibold">
                Cinematic Tour • Điểm {tourStopIndex + 1}/{CINEMATIC_TOUR_STOPS.length}
              </div>
              <div className="text-sm font-bold text-white truncate">{stop.title}</div>
              <div className="text-[11px] text-[#A1A8B3] truncate">{stop.subtitle}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => exitSeatView()}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white border border-white/15 transition"
          >
            <Pause className="w-3.5 h-3.5 text-[#F9DE91]" /> Dừng tour
          </button>
        </div>
      </div>
    );
  }

  // 2. Free Explore / First Person Hint Bar
  if (cameraMode === 'free-explore' || cameraMode === 'first-person') {
    return (
      <div className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 z-20">
        <div className="glass-panel rounded-full px-4 py-2 flex items-center gap-3 border border-[#E8B951]/40 text-xs">
          <Footprints className="w-4 h-4 text-[#F9DE91]" />
          <span className="text-white font-medium">
            {cameraMode === 'first-person' ? 'Chế độ Đi bộ góc nhìn người thật' : 'Chế độ Tự do khám phá 3D'}
          </span>
          <span className="hidden sm:inline text-[#A1A8B3]">
            • Dùng phím <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[#F9DE91]">W A S D</kbd> + kéo chuột xoay 360°
          </span>
          <button
            type="button"
            onClick={() => setCameraMode('overview')}
            className="px-2.5 py-1 rounded-full bg-[#E8B951]/20 hover:bg-[#E8B951]/35 text-[#F9DE91] font-semibold transition"
          >
            Thoát
          </button>
        </div>
      </div>
    );
  }

  // 3. Immersive Seat View HUD (Eye-level inside selected chair!)
  if (cameraMode === 'seat-view' && seat) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const price = show.tierPrices[seat.tier];

    return (
      <div className="pointer-events-auto absolute top-4 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-2xl">
        <div className="glass-panel rounded-2xl p-3.5 border border-[#E8B951]/50 shadow-gold">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={exitSeatView}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white border border-white/15 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Toàn cảnh
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#F9DE91]">Góc nhìn ghế {seat.id}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: TIER_META[seat.tier].color }}
                  >
                    {seat.tier}
                  </span>
                  <span className="text-xs font-bold text-white">{price.toLocaleString('vi-VN')}đ</span>
                </div>
                <div className="text-[11px] text-[#A1A8B3]">
                  Kéo chuột hoặc chạm để xoay đầu 360° • Cuộn để phóng nhẹ • Thông số bên dưới là dữ liệu mô phỏng
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openCompareModal(seat.id)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white border border-white/15 transition"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91]" /> So sánh
              </button>
              <button
                type="button"
                disabled={status !== 'available' && !inCart}
                onClick={() => void toggleSeatInCart(seat.id)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  inCart
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                    : status === 'available'
                      ? 'gold-cta'
                      : 'bg-white/5 text-white/35 cursor-not-allowed'
                }`}
              >
                {inCart ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Đã chọn
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> Thêm vào giỏ
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Simulated Sightline Telemetry Strip */}
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#D1D5DB]">
            <span className="inline-flex items-center gap-1">
              <Ruler className="w-3.5 h-3.5 text-[#E8B951]" /> ~{seat.distanceToStage}m tới sân khấu (mô phỏng)
            </span>
            <span className="inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-[#E8B951]" /> Góc lệch {seat.viewAngleOffsetDeg}° • Cao độ +{seat.elevation.toFixed(1)}m
            </span>
            <span className="inline-flex items-center gap-1">
              <Umbrella className="w-3.5 h-3.5 text-[#E8B951]" /> {SHELTER_TEXT[seat.shelter]} • {AISLE_TEXT[seat.aisleProximity]}
            </span>
            {seat.obstructionNote ? (
              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> {seat.obstructionNote}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" /> Tầm nhìn mô phỏng thông thoáng (chưa xác minh đo thực tế)
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Overview Selected Seat Compact Pill (top-right inside 3D stage area)
  if (seat) {
    const status = statuses[seat.id] ?? 'available';
    const inCart = cartSeatIds.includes(seat.id);
    const price = show.tierPrices[seat.tier];
    return (
      <div className="pointer-events-auto hidden md:flex absolute top-3 right-3 z-20">
        <div className="glass-panel rounded-xl px-3 py-2 flex items-center gap-3 border border-[#E8B951]/35 shadow-glass">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: TIER_META[seat.tier].color }}
              />
              <span>Ghế {seat.id}</span>
              <span className="text-[#F9DE91]">• {price.toLocaleString('vi-VN')}đ</span>
            </div>
            <div className="text-[10px] text-[#A1A8B3]">
              Khu {seat.zoneLabel} • ~{seat.distanceToStage}m (mô phỏng) • {SHELTER_TEXT[seat.shelter]}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => enterSeatView(seat.id)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E8B951]/20 hover:bg-[#E8B951]/35 border border-[#E8B951]/50 text-[11px] font-semibold text-[#F9DE91] transition"
            >
              <Eye className="w-3.5 h-3.5" /> Trải nghiệm ghế
            </button>
            <button
              type="button"
              onClick={() => openCompareModal(seat.id)}
              title="So sánh góc nhìn hai ghế"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/10 transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91]" />
            </button>
            <button
              type="button"
              disabled={status !== 'available' && !inCart}
              onClick={() => void toggleSeatInCart(seat.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                inCart
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                  : status === 'available'
                    ? 'gold-cta'
                    : 'bg-white/5 text-white/30 cursor-not-allowed'
              }`}
            >
              {inCart ? 'Đã chọn' : '+ Chọn'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
