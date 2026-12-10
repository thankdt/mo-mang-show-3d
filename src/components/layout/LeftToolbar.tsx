import {
  ArrowLeftRight,
  Compass,
  Eye,
  Footprints,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Tag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Floating Left Vertical Glass Toolbar matching target-ui-night.png:
 * 360° / Xoay-Di chuyển / Phóng to / Thu nhỏ / Góc nhìn ghế / Ban ngày / Hoàng hôn / Ban đêm
 * plus compact utility controls (Top View, Cinematic Tour, Compare 2 Seats, Zone Pins, Fullscreen, Reset).
 */
export function LeftToolbar() {
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const showZoneLabels = useVenueStore((s) => s.showZoneLabels);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);

  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const setLightingMood = useVenueStore((s) => s.setLightingMood);
  const setRenderViewMode = useVenueStore((s) => s.setRenderViewMode);
  const nudgeZoom = useVenueStore((s) => s.nudgeZoom);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const goToExtraView = useVenueStore((s) => s.goToExtraView);
  const resetCamera = useVenueStore((s) => s.resetCamera);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const toggleZoneLabels = useVenueStore((s) => s.toggleZoneLabels);
  const setZenFullscreen = useVenueStore((s) => s.setZenFullscreen);

  const cycleNavigationMode = () => {
    if (cameraMode === 'overview') setCameraMode('free-explore');
    else if (cameraMode === 'free-explore') setCameraMode('first-person');
    else setCameraMode('overview');
  };

  const navLabel =
    cameraMode === 'free-explore'
      ? 'Tự do'
      : cameraMode === 'first-person'
        ? 'Đi bộ'
        : 'Xoay';

  const btnBase =
    'group w-[58px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-all select-none cursor-pointer';

  return (
    <aside className="pointer-events-auto absolute left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 max-h-[calc(100%-24px)] overflow-y-auto no-scrollbar">
      {/* Primary Glass Pill matching Target UI Screenshot */}
      <div className="glass-panel rounded-2xl p-1.5 flex flex-col items-center gap-1 shadow-glass border border-[#E8B951]/25">
        <button
          type="button"
          onClick={() => setCameraMode('overview')}
          title="Chế độ xoay 360° toàn cảnh"
          className={`${btnBase} ${
            cameraMode === 'overview'
              ? 'text-[#F9DE91] bg-[#E8B951]/15 border border-[#E8B951]/45'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          <Orbit className="w-4 h-4" />
          <span>360°</span>
        </button>

        <button
          type="button"
          onClick={cycleNavigationMode}
          title="Chuyển chế độ Xoay / Tự do (WASD) / Đi bộ góc nhìn người thật"
          className={`${btnBase} ${
            cameraMode === 'free-explore' || cameraMode === 'first-person'
              ? 'text-[#F9DE91] bg-[#E8B951]/18 border border-[#E8B951]/50'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          {cameraMode === 'first-person' ? (
            <Footprints className="w-4 h-4" />
          ) : (
            <Hand className="w-4 h-4" />
          )}
          <span>{navLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => nudgeZoom(-1)}
          title="Phóng to"
          className={`${btnBase} text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent`}
        >
          <ZoomIn className="w-4 h-4" />
          <span>Phóng to</span>
        </button>

        <button
          type="button"
          onClick={() => nudgeZoom(1)}
          title="Thu nhỏ"
          className={`${btnBase} text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent`}
        >
          <ZoomOut className="w-4 h-4" />
          <span>Thu nhỏ</span>
        </button>

        <button
          type="button"
          onClick={() => enterSeatView()}
          title="Ngồi thử tại tầm mắt ghế đang chọn"
          className={`${btnBase} ${
            cameraMode === 'seat-view'
              ? 'text-[#F9DE91] bg-[#E8B951]/20 border border-[#E8B951]/60 shadow-gold'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          <Eye className="w-4 h-4" />
          <span className="leading-tight text-center">Góc ghế</span>
        </button>

        <div className="w-9 h-px bg-white/12 my-0.5" />

        {/* 3 Lighting Moods: Day / Sunset / Night (Default Active!) */}
        <button
          type="button"
          onClick={() => setLightingMood('day')}
          title="Môi trường ánh sáng Ban ngày"
          className={`${btnBase} ${
            lightingMood === 'day'
              ? 'text-[#F9DE91] bg-[#E8B951]/20 border border-[#E8B951]/65 shadow-gold'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          <Sun className="w-4 h-4" />
          <span>Ban ngày</span>
        </button>

        <button
          type="button"
          onClick={() => setLightingMood('sunset')}
          title="Môi trường ánh sáng Hoàng hôn Tam Đảo"
          className={`${btnBase} ${
            lightingMood === 'sunset'
              ? 'text-[#F9DE91] bg-[#E8B951]/20 border border-[#E8B951]/65 shadow-gold'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          <Sunrise className="w-4 h-4" />
          <span>Hoàng hôn</span>
        </button>

        <button
          type="button"
          onClick={() => setLightingMood('night')}
          title="Môi trường ánh sáng Ban đêm (Mặc định)"
          className={`${btnBase} ${
            lightingMood === 'night'
              ? 'text-[#F9DE91] bg-[#E8B951]/22 border border-[#E8B951]/75 shadow-gold'
              : 'text-[#D0D5DD] hover:text-white hover:bg-white/10 border border-transparent'
          }`}
        >
          <Moon className="w-4 h-4" />
          <span>Ban đêm</span>
        </button>
      </div>

      {/* Compact Secondary Utility Pill (Top-down, Tour, Compare, Ticket View, Pins, Fullscreen, Reset) */}
      <div className="hidden sm:flex glass-panel rounded-2xl p-1 flex-col items-center gap-0.5 border border-white/12">
        <button
          type="button"
          onClick={() => goToExtraView('top-down')}
          title="Nhìn từ trên cao"
          className="p-2 rounded-lg text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10 transition"
        >
          <Compass className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            setCameraMode(cameraMode === 'cinematic-tour' ? 'overview' : 'cinematic-tour')
          }
          title="Tham quan điện ảnh tự động (Cinematic Tour)"
          className={`p-2 rounded-lg transition ${
            cameraMode === 'cinematic-tour'
              ? 'text-[#F9DE91] bg-[#E8B951]/20'
              : 'text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10'
          }`}
        >
          <Sparkles className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => openCompareModal()}
          title="So sánh góc nhìn giữa 2 ghế"
          className="p-2 rounded-lg text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10 transition"
        >
          <ArrowLeftRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() =>
            setRenderViewMode(renderViewMode === 'realistic' ? 'ticket' : 'realistic')
          }
          title={
            renderViewMode === 'realistic'
              ? 'Bật lớp màu phân hạng vé (Ticket View)'
              : 'Quay lại màu ghế thực tế (Realistic View)'
          }
          className={`p-2 rounded-lg transition ${
            renderViewMode === 'ticket'
              ? 'text-pink-300 bg-[#EC008C]/25'
              : 'text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={toggleZoneLabels}
          title="Ẩn / Hiện nhãn khu vực trên mô hình 3D"
          className={`p-2 rounded-lg transition ${
            showZoneLabels
              ? 'text-[#F9DE91] bg-white/10'
              : 'text-[#C8CDD6] hover:text-white hover:bg-white/10'
          }`}
        >
          <Tag className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZenFullscreen(!isZenFullscreen)}
          title={isZenFullscreen ? 'Hiện lại giao diện' : 'Chế độ toàn màn hình 3D'}
          className="p-2 rounded-lg text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10 transition"
        >
          {isZenFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={resetCamera}
          title="Đặt lại góc camera mặc định"
          className="p-2 rounded-lg text-[#C8CDD6] hover:text-[#F9DE91] hover:bg-white/10 transition"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
