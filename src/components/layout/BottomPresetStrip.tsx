import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Compass,
  Cpu,
  Footprints,
  Layers,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { GraphicsQuality } from '@/types/venue';

/**
 * Floating Light-First 3D Bottom Dock (Desktop 3D):
 * Houses all 9 camera presets + focused spatial action tools in a restrained `.surface-hud` pill dock.
 */
export function BottomPresetStrip() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const showZoneLabels = useVenueStore((s) => s.showZoneLabels);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);

  const goToPreset = useVenueStore((s) => s.goToPreset);
  const goToExtraView = useVenueStore((s) => s.goToExtraView);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const setRenderViewMode = useVenueStore((s) => s.setRenderViewMode);
  const setGraphicsQuality = useVenueStore((s) => s.setGraphicsQuality);
  const toggleZoneLabels = useVenueStore((s) => s.toggleZoneLabels);
  const setZenFullscreen = useVenueStore((s) => s.setZenFullscreen);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const nudgeZoom = useVenueStore((s) => s.nudgeZoom);
  const resetCamera = useVenueStore((s) => s.resetCamera);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Hide dock cleanly in Zen Fullscreen, immersive Seat View, or overlay pages (Lịch diễn / Giới thiệu / Vé của tôi)
  if (isZenFullscreen || cameraMode === 'seat-view' || activeNav !== 'seats') return null;

  const isTopDown = activePresetId === 'top-down';
  const isWalk = cameraMode === 'first-person' || cameraMode === 'free-explore';

  const cycleWalk = () => {
    if (cameraMode === 'overview') setCameraMode('first-person');
    else if (cameraMode === 'first-person') setCameraMode('free-explore');
    else setCameraMode('overview');
  };

  return (
    <div className="pointer-events-none hidden lg:flex fixed bottom-4 inset-x-4 z-20 justify-center">
      <div className="pointer-events-auto surface-hud rounded-2xl px-2.5 py-1.5 flex items-center gap-2 max-w-[96vw]">
        {/* 1. 9-Viewpoint Thumbnail Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-0.5">
          {CAMERA_PRESETS.map((preset) => {
            const active = cameraMode === 'overview' && activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => goToPreset(preset.id)}
                title={`${preset.label} — ${preset.description}`}
                className={`group relative shrink-0 w-[68px] h-[42px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer ${
                  active
                    ? 'ring-2 ring-[#0F172A] shadow-md scale-[1.03] z-10'
                    : 'ring-1 ring-slate-300 opacity-90 hover:opacity-100 hover:ring-slate-500'
                }`}
              >
                <img
                  src={assetUrl(`images/presets/${preset.id}.webp`)}
                  alt={preset.label}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
                <span
                  className={`absolute inset-x-0 bottom-0.5 px-1 text-center text-[10px] tracking-tight truncate ${
                    active ? 'text-amber-200 font-bold' : 'text-white font-semibold'
                  }`}
                >
                  {preset.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Hairline Divider */}
        <div className="w-px h-7 bg-slate-200 shrink-0" />

        {/* 2. Focused Spatial Action Tools */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExperienceMode('2d')}
            title="Quay lại chế độ chọn vé Sơ đồ 2D"
            className="btn-secondary px-2.5 h-[40px] rounded-xl flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
            <span>Về Sơ đồ 2D</span>
          </button>

          <button
            type="button"
            onClick={() => goToExtraView('top-down')}
            title="Nhìn từ trên cao (khớp sơ đồ 2D)"
            className={`px-2.5 h-[40px] rounded-xl flex items-center gap-1.5 text-[11px] font-medium transition cursor-pointer ${
              isTopDown
                ? 'bg-slate-900 text-white border border-slate-900 font-semibold shadow-sm'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span className="hidden xl:inline">Trên cao</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setCameraMode(cameraMode === 'cinematic-tour' ? 'overview' : 'cinematic-tour')
            }
            title="Cinematic Tour tự động 360°"
            className={`px-2.5 h-[40px] rounded-xl flex items-center gap-1.5 text-[11px] font-medium transition cursor-pointer ${
              cameraMode === 'cinematic-tour'
                ? 'bg-slate-900 text-white border border-slate-900 font-semibold shadow-sm'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span className="hidden xl:inline">Tour</span>
          </button>

          <button
            type="button"
            onClick={cycleWalk}
            title="Đi dạo góc nhìn người thật / Bay tự do (WASD)"
            className={`px-2.5 h-[40px] rounded-xl flex items-center gap-1.5 text-[11px] font-medium transition cursor-pointer ${
              isWalk
                ? 'bg-slate-900 text-white border border-slate-900 font-semibold shadow-sm'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <Footprints className="w-4 h-4" />
            <span className="hidden xl:inline">
              {cameraMode === 'free-explore' ? 'Bay tự do' : 'Đi dạo'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setRenderViewMode(renderViewMode === 'realistic' ? 'ticket' : 'realistic')
            }
            title={
              renderViewMode === 'realistic'
                ? 'Hiện lớp màu phân hạng vé (VVIP / VIP / Standard / Economy)'
                : 'Quay lại màu ghế thực tế'
            }
            className={`px-2.5 h-[40px] rounded-xl flex items-center gap-1.5 text-[11px] font-semibold transition cursor-pointer border ${
              renderViewMode === 'ticket'
                ? 'bg-pink-50 text-pink-800 border-pink-400'
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-transparent font-medium'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="hidden xl:inline">Hạng vé</span>
          </button>

          <button
            type="button"
            onClick={() => openCompareModal()}
            title="So sánh trực tiếp góc nhìn giữa 2 ghế"
            className="w-[38px] h-[40px] rounded-xl flex items-center justify-center text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          {/* Settings & Secondary Controls Popover */}
          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              title="Tùy chọn hiển thị & đồ họa"
              className={`w-[38px] h-[40px] rounded-xl flex items-center justify-center transition cursor-pointer ${
                settingsOpen
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {settingsOpen && (
              <div className="absolute right-0 bottom-full mb-3 w-[244px] bg-white border border-slate-200 shadow-xl rounded-2xl p-3 space-y-2.5 text-xs text-slate-900 z-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-700 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-amber-700" /> Đồ họa 3D
                  </span>
                  <div className="flex items-center gap-1">
                    {(['ULTRA', 'HIGH', 'MOBILE'] as GraphicsQuality[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setGraphicsQuality(q)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                          graphicsQuality === q
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {q === 'MOBILE' ? 'NHẸ' : q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-px bg-slate-200" />

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => nudgeZoom(-1)}
                    className="py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-medium flex items-center justify-center gap-1 text-[11px] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5 text-amber-700" /> Phóng to
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeZoom(1)}
                    className="py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-medium flex items-center justify-center gap-1 text-[11px] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5 text-amber-700" /> Thu nhỏ
                  </button>
                </div>

                <button
                  type="button"
                  onClick={toggleZoneLabels}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between text-[11px] text-slate-800 font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-700" /> Nhãn khu trên 3D
                  </span>
                  <span
                    className={
                      showZoneLabels
                        ? 'text-emerald-700 font-semibold'
                        : 'text-slate-500 font-medium'
                    }
                  >
                    {showZoneLabels ? 'Bật' : 'Tắt'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setZenFullscreen(true);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center gap-1.5 text-[11px] text-slate-800 font-medium cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-amber-700" /> Ẩn toàn bộ giao diện (Zen)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    resetCamera();
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center gap-1.5 text-[11px] text-slate-800 font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-700" /> Đặt lại góc mặc định
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
