import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Cpu,
  Eye,
  Info,
  Layers,
  Map as MapIcon,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { GraphicsQuality, NavSection } from '@/types/venue';

const MOOD_LABEL = {
  night: 'Đêm',
  sunset: 'Hoàng hôn',
  day: 'Ngày',
} as const;

const SHELTER_TEXT = {
  covered: 'Có mái che',
  'semi-covered': 'Bán ngoài trời',
  'open-air': 'Ngoài trời',
} as const;

const ZONE_PRESET_LABELS: Record<string, string> = {
  'zone-a1-a2': 'Khu A1–A2',
  'zone-a3': 'Lưới võng A3',
  'zone-a4-a5': 'Khu A4–A5',
  'zone-b': 'Khu B',
  'zone-c': 'Khu C',
  'zone-d': 'Khán đài D',
  'zone-e': 'Tầng trên E',
};

const MOBILE_NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Sparkles }> = [
  { id: 'seats', label: 'Khám phá 3D', icon: Sparkles },
  { id: 'schedule', label: 'Lịch diễn', icon: Calendar },
  { id: 'about', label: 'Giới thiệu', icon: Info },
  { id: 'my-tickets', label: 'Vé của tôi', icon: Ticket },
];

/**
 * Dedicated Light-First Mobile & Tablet Spatial Experience (< 1024px):
 * - Floating `.surface-hud` top pills (Logo + Show Switcher + Về 2D + Mood + Menu)
 * - `.surface-hud` overview hero badge & floating seat inspector card
 * - Swipeable 9-Viewpoint zone strip + `.surface-hud` bottom dock
 * - Crisp white `.surface-sheet` bottom sheets for 2D Seat Map, 5-Show Picker & Nav/3D Tools
 */
export function MobileExperience() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const isMobileDrawerOpen = useVenueStore((s) => s.isMobileDrawerOpen);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const ordersCount = useVenueStore((s) => s.orders.length);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const statuses = seatStatusesByShow[selectedShowId] ?? {};
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const setLightingMood = useVenueStore((s) => s.setLightingMood);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const setRenderViewMode = useVenueStore((s) => s.setRenderViewMode);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useVenueStore((s) => s.setGraphicsQuality);
  const showZoneLabels = useVenueStore((s) => s.showZoneLabels);
  const toggleZoneLabels = useVenueStore((s) => s.toggleZoneLabels);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const goToPreset = useVenueStore((s) => s.goToPreset);
  const goToExtraView = useVenueStore((s) => s.goToExtraView);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);
  const resetCamera = useVenueStore((s) => s.resetCamera);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const [showSheetOpen, setShowSheetOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const presetStripRef = useRef<HTMLDivElement>(null);

  // Smoothly center the active zone thumbnail pill when user switches zones
  useEffect(() => {
    const container = presetStripRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-preset="${activePresetId}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activePresetId]);

  if (isZenFullscreen) return null;

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const total = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? show.tierPrices[s.tier] : 0);
  }, 0);

  const activeZoneLabel = ZONE_PRESET_LABELS[activePresetId] ?? null;
  const is3DExplore = activeNav === 'seats';
  const showBottomControls = is3DExplore && cameraMode !== 'seat-view' && !isMobileDrawerOpen;

  const cycleMood = () => {
    setLightingMood(lightingMood === 'night' ? 'sunset' : lightingMood === 'sunset' ? 'day' : 'night');
  };

  return (
    <div className="lg:hidden">
      {/* ====================================================================
          1. FLOATING LIGHT-FIRST MOBILE TOP HEADER (Safe-Area Aware)
         ==================================================================== */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-30 px-3 pt-safe pb-2 flex items-center justify-between gap-1.5">
        {/* Left: Compact Brand Logo Pill + Tappable Show Switcher Pill */}
        <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setActiveNav('seats');
              resetCamera();
            }}
            className="shrink-0 bg-white/95 backdrop-blur-md px-2 py-0.5 rounded-full border border-slate-200 shadow-sm active:scale-95 transition cursor-pointer"
            aria-label="Mơ Màng Show — Về toàn cảnh 3D"
          >
            <MoMangLogo compact tone="dark" />
          </button>

          <button
            type="button"
            onClick={() => setShowSheetOpen(true)}
            className="surface-hud rounded-full pl-1 pr-2 py-1 flex items-center gap-1.5 min-w-0 max-w-[114px] sm:max-w-[220px] active:scale-[0.98] transition cursor-pointer"
            aria-label="Đổi đêm nhạc"
          >
            <img
              src={assetUrl(show.posterImage)}
              alt={show.artist}
              className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <div className="text-left min-w-0 leading-tight">
              <div className="text-[11px] font-semibold text-slate-900 truncate">{show.artist}</div>
              <div className="text-[10px] font-medium text-amber-800 truncate">{show.dateLabel}</div>
            </div>
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          </button>
        </div>

        {/* Right: 1-Tap "Về 2D" Pill + Lighting Mood Pill + Menu Button */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExperienceMode('2d')}
            className="btn-secondary h-9 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition whitespace-nowrap shadow-sm cursor-pointer"
            aria-label="Quay về Sơ đồ 2D"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0 text-slate-700" />
            <span>Về 2D</span>
          </button>

          <button
            type="button"
            onClick={cycleMood}
            className="surface-hud rounded-full h-9 px-2.5 flex items-center gap-1 text-[11px] font-semibold text-slate-900 active:scale-95 transition whitespace-nowrap cursor-pointer"
            aria-label="Chuyển ánh sáng Đêm / Hoàng hôn / Ngày"
          >
            {lightingMood === 'night' ? (
              <Moon className="w-3.5 h-3.5 shrink-0 text-slate-700" />
            ) : lightingMood === 'sunset' ? (
              <Sunrise className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            ) : (
              <Sun className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            )}
            <span className="hidden sm:inline">{MOOD_LABEL[lightingMood]}</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuSheetOpen(true)}
            className="relative surface-hud rounded-full w-9 h-9 flex items-center justify-center text-slate-900 active:scale-95 transition cursor-pointer"
            aria-label="Menu & Công cụ 3D"
          >
            <Menu className="w-4 h-4 text-slate-800" />
            {ordersCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-slate-900 text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                {ordersCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ====================================================================
          2. OVERVIEW HERO BADGE & QUICK 360° ENTRY (Initial Overview Only)
         ==================================================================== */}
      {is3DExplore &&
        cameraMode === 'overview' &&
        activePresetId === 'overview' &&
        !activeSeat &&
        !isMobileDrawerOpen && (
          <div className="pointer-events-none fixed top-[68px] left-3 z-10 max-w-[78vw]">
            <div className="surface-hud bg-white/90 rounded-2xl px-3.5 py-2.5 flex flex-col items-start">
              <span className="text-[10px] uppercase tracking-[0.16em] text-amber-800 font-semibold">
                Tam Đảo • Live in the Mist
              </span>
              <h1 className="font-editorial text-[24px] leading-[1.08] font-semibold text-slate-900 mt-0.5">
                {show.artist}
              </h1>
              <button
                type="button"
                onClick={() => enterSeatView('A1-10')}
                className="pointer-events-auto btn-secondary mt-2 px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-700" /> Ngồi thử 360°
              </button>
            </div>
          </div>
        )}

      {/* ====================================================================
          3. FLOATING MOBILE SEAT INSPECTOR CARD (Sits neatly above Zone Strip!)
         ==================================================================== */}
      {showBottomControls && activeSeat && (() => {
        const seatStatus = statuses[activeSeat.id] ?? 'available';
        const inCart = cartSeatIds.includes(activeSeat.id);
        const isDisabled = seatStatus !== 'available' && !inCart;
        return (
          <div className="pointer-events-auto fixed bottom-[134px] inset-x-3 z-20">
            <div className="surface-hud rounded-2xl px-3.5 py-2.5 flex flex-col gap-2 text-slate-900">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
                    />
                    <span className="shrink-0">Ghế {activeSeat.id}</span>
                    <span className="text-amber-800 truncate tabular-nums">
                      • {show.tierPrices[activeSeat.tier].toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5 tabular-nums">
                    Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m • {SHELTER_TEXT[activeSeat.shelter]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => focusSeat(null)}
                  className="p-1.5 rounded-full bg-slate-100 text-slate-600 active:scale-95 shrink-0 cursor-pointer"
                  aria-label="Đóng thẻ ghế"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => enterSeatView(activeSeat.id)}
                  className="btn-secondary flex-1 min-h-[38px] px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap active:scale-[0.98] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0 text-amber-700" /> Ngồi thử 360°
                </button>
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeat.id)}
                  className="btn-secondary min-h-[38px] px-3 rounded-xl shrink-0 flex items-center justify-center active:scale-[0.98] cursor-pointer"
                  aria-label="So sánh ghế"
                >
                  <ArrowLeftRight className="w-4 h-4 text-slate-700" />
                </button>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => void toggleSeatInCart(activeSeat.id)}
                  className={`flex-1 min-h-[38px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap active:scale-[0.98] transition cursor-pointer ${
                    inCart
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-400'
                      : isDisabled
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'btn-primary'
                  }`}
                >
                  {inCart ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Đã chọn
                    </>
                  ) : seatStatus === 'sold' ? (
                    'Đã bán'
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Chọn ghế
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ====================================================================
          4. ACTIVE ZONE PILL + SWIPEABLE 9-VIEWPOINT THUMBNAIL STRIP + BOTTOM DOCK
         ==================================================================== */}
      {showBottomControls && (
        <div className="pointer-events-none fixed bottom-0 inset-x-0 z-30 px-2.5 pb-safe flex flex-col gap-1.5">
          {/* Active Zone Indicator */}
          {activeZoneLabel && !activeSeat && (
            <div className="pointer-events-auto flex justify-center">
              <div className="surface-hud rounded-full pl-3 pr-1.5 py-1 flex items-center gap-2 text-[11px] text-slate-900">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                <span className="font-medium">
                  Đang xem <strong className="text-slate-900 font-semibold">{activeZoneLabel}</strong> • Chạm ghế để chọn
                </span>
                <button
                  type="button"
                  onClick={resetCamera}
                  className="p-1 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
                  aria-label="Về toàn cảnh"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Swipeable Horizontal 9-Viewpoint Zone Preset Strip */}
          <div
            ref={presetStripRef}
            className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory px-0.5 py-0.5"
          >
            {CAMERA_PRESETS.map((preset) => {
              const active = cameraMode === 'overview' && activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  data-preset={preset.id}
                  type="button"
                  onClick={() => goToPreset(preset.id)}
                  className={`relative shrink-0 snap-center w-[72px] h-[44px] rounded-xl overflow-hidden transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'ring-2 ring-[#0F172A] shadow-md scale-[1.03]'
                      : 'ring-1 ring-slate-300 opacity-90'
                  }`}
                >
                  <img
                    src={assetUrl(`images/presets/${preset.id}.webp`)}
                    alt={preset.label}
                    className="absolute inset-0 w-full h-full object-cover"
                    loading="lazy"
                    decoding="async"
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

          {/* Thumb-First Floating Bottom Action Capsule */}
          <div className="pointer-events-auto surface-hud rounded-2xl px-2 py-2 flex items-center justify-between gap-1.5 text-slate-900">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-slate-100 active:bg-slate-200 text-xs font-semibold text-slate-900 whitespace-nowrap transition cursor-pointer"
            >
              <MapIcon className="w-4 h-4 text-amber-700" />
              <span>Sơ đồ 2D</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setRenderViewMode(renderViewMode === 'realistic' ? 'ticket' : 'realistic')
              }
              className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-semibold border transition cursor-pointer ${
                renderViewMode === 'ticket'
                  ? 'bg-pink-50 text-pink-800 border-pink-400'
                  : 'bg-slate-100 text-slate-700 border-transparent'
              }`}
              aria-label="Bật/tắt màu hạng vé trên ghế 3D"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Hạng vé</span>
            </button>

            <div className="flex-1 text-right pr-1 min-w-0 leading-tight">
              <div className="text-[10.5px] text-slate-500 truncate tabular-nums">
                {cartSeatIds.length > 0 ? `${cartSeatIds.length} ghế đã chọn` : 'Giá vé từ'}
              </div>
              <div className="text-xs font-bold text-slate-900 truncate tabular-nums">
                {(cartSeatIds.length > 0 ? total : show.tierPrices.Economy).toLocaleString('vi-VN')}đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (cartSeatIds.length === 0) setMobileDrawerOpen(true);
                else setBookingModalOpen(true);
              }}
              className="btn-primary px-3.5 min-h-[40px] rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-[0.97] cursor-pointer tabular-nums"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{cartSeatIds.length > 0 ? `Đặt (${cartSeatIds.length})` : 'Đặt vé'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          5. NATIVE-STYLE ROUNDED BOTTOM SHEET — 2D MAP & SEAT PICKER
         ==================================================================== */}
      {isMobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="surface-sheet w-full h-[88dvh] max-h-[820px] rounded-t-[28px] flex flex-col overflow-hidden text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle Pill */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-center justify-between px-4 pb-2.5 border-b border-slate-200 shrink-0">
              <div>
                <h2 className="text-sm font-bold text-slate-900 leading-tight">Chọn ghế & Sơ đồ 2D</h2>
                <p className="text-[11px] text-slate-500">
                  {show.artist} • {show.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center active:scale-95 cursor-pointer"
                aria-label="Đóng bảng chọn ghế"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <RightBookingSidebar isDrawer />
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          6. MOBILE 5-SHOW PICKER BOTTOM SHEET
         ==================================================================== */}
      {showSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
          onClick={() => setShowSheetOpen(false)}
        >
          <div
            className="surface-sheet w-full max-h-[80dvh] rounded-t-[28px] flex flex-col overflow-hidden pb-safe text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-200">
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.16em] text-amber-800 font-semibold">
                  Mơ Màng Show Tam Đảo
                </div>
                <h3 className="text-sm font-bold text-slate-900">Chọn đêm nhạc (5 show)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Đóng danh sách show"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2 overflow-y-auto">
              {DEMO_SHOWS.map((sh) => {
                const selected = sh.id === selectedShowId;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      selectShow(sh.id);
                      setShowSheetOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 transition active:scale-[0.99] cursor-pointer border ${
                      selected
                        ? 'bg-amber-50 border-amber-500'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <img
                      src={assetUrl(sh.posterImage)}
                      alt={sh.artist}
                      className="w-16 h-11 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{sh.artist}</div>
                      <div className="flex items-center gap-1 text-[11px] text-amber-800 font-medium mt-0.5">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span className="truncate">{sh.dateLabel} • {sh.timeLabel}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                        Từ {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-amber-700 shrink-0 mr-1" />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setShowSheetOpen(false);
                  setActiveNav('schedule');
                }}
                className="btn-secondary w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Xem chi tiết toàn bộ lịch diễn →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          7. MOBILE NAVIGATION & 3D TOOLS BOTTOM SHEET
         ==================================================================== */}
      {menuSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex flex-col justify-end"
          onClick={() => setMenuSheetOpen(false)}
        >
          <div
            className="surface-sheet w-full max-h-[82dvh] rounded-t-[28px] flex flex-col overflow-hidden pb-safe text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-200">
              <span className="text-sm font-bold text-slate-900">Menu & Công cụ 3D</span>
              <button
                type="button"
                onClick={() => setMenuSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Đóng menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Main Navigation Grid */}
              <div className="grid grid-cols-2 gap-2">
                {MOBILE_NAV_ITEMS.map((item) => {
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
                      className={`p-3 rounded-2xl flex items-center justify-between gap-2 text-xs font-semibold transition active:scale-[0.98] cursor-pointer border ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'my-tickets' && ordersCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ordersCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick 3D Spatial Tools */}
              <div className="space-y-2">
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-slate-500 font-semibold px-0.5">
                  Tiện ích không gian 3D
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSheetOpen(false);
                      setExperienceMode('2d');
                    }}
                    className="btn-accent-outline col-span-2 py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" /> Quay về Sơ đồ 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setCameraMode(cameraMode === 'cinematic-tour' ? 'overview' : 'cinematic-tour');
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2.5 px-3 rounded-xl flex items-center gap-2 text-xs font-medium border cursor-pointer ${
                      cameraMode === 'cinematic-tour'
                        ? 'bg-amber-50 text-amber-900 border-amber-400 font-semibold'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-amber-700" /> Tour tự động 360°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      goToExtraView('top-down');
                      setMenuSheetOpen(false);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-amber-700" /> Nhìn từ trên cao
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSheetOpen(false);
                      openCompareModal();
                    }}
                    className="py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-amber-700" /> So sánh 2 ghế
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleZoneLabels();
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2.5 px-3 rounded-xl flex items-center gap-2 text-xs font-medium border cursor-pointer ${
                      showZoneLabels
                        ? 'bg-amber-50 text-amber-900 border-amber-400 font-semibold'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    <Tag className="w-4 h-4 text-amber-700" /> Nhãn khu 3D: {showZoneLabels ? 'Bật' : 'Tắt'}
                  </button>
                </div>
              </div>

              {/* 3D Quality Selector + Reset View */}
              <div className="rounded-2xl p-3 bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-amber-700" /> Đồ họa 3D
                </span>
                <div className="flex items-center gap-1">
                  {(['ULTRA', 'HIGH', 'MOBILE'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setGraphicsQuality(q)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        graphicsQuality === q
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {q === 'MOBILE' ? 'NHẸ' : q}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('seats');
                  resetCamera();
                  setMenuSheetOpen(false);
                }}
                className="btn-secondary w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-700" /> Đặt lại góc nhìn Toàn cảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
