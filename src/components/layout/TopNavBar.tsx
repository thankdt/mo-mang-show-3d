import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Map as MapIcon,
  Moon,
  Sun,
  Sunrise,
  Ticket,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { LightingMood, NavSection } from '@/types/venue';

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'seats', label: 'Khám phá 3D' },
  { id: 'schedule', label: 'Lịch diễn' },
  { id: 'about', label: 'Giới thiệu' },
  { id: 'my-tickets', label: 'Vé của tôi' },
];

const MOOD_ITEMS: Array<{ id: LightingMood; label: string; icon: typeof Moon }> = [
  { id: 'night', label: 'Đêm', icon: Moon },
  { id: 'sunset', label: 'Hoàng hôn', icon: Sunrise },
  { id: 'day', label: 'Ngày', icon: Sun },
];

/**
 * Floating Light-First Spatial Header (Desktop 3D):
 * Crisp `.surface-hud` white pills floating cleanly over the 3D scene with high AA+ contrast across all sky moods.
 */
export function TopNavBar() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const setLightingMood = useVenueStore((s) => s.setLightingMood);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const toggleMapPanel = useVenueStore((s) => s.toggleMapPanel);
  const ordersCount = useVenueStore((s) => s.orders.length);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const resetCamera = useVenueStore((s) => s.resetCamera);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const showDropdownOpen = useVenueStore((s) => s.isShowDropdownOpen);
  const setShowDropdownOpen = useVenueStore((s) => s.setShowDropdownOpen);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [setShowDropdownOpen]);

  if (isZenFullscreen) return null;

  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const cartTotal = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? activeShow.tierPrices[s.tier] : 0);
  }, 0);

  return (
    <header className="pointer-events-none hidden lg:flex fixed top-0 inset-x-0 z-30 px-3.5 xl:px-5 2xl:px-6 pt-3 pb-2 items-center justify-between gap-2 2xl:gap-3">
      {/* Left: Brand Logo Pill + Inline Official Show Switcher Pill */}
      <div className="pointer-events-auto flex items-center gap-1.5 2xl:gap-2 min-w-0 shrink">
        <button
          type="button"
          onClick={() => {
            setActiveNav('seats');
            resetCamera();
          }}
          className="flex items-center bg-white/95 backdrop-blur-md px-2.5 2xl:px-3 py-1 rounded-full border border-slate-200 shadow-sm hover:bg-white transition shrink-0 cursor-pointer"
          title="Mơ Màng Show — Về toàn cảnh 3D"
        >
          <MoMangLogo compact tone="dark" />
        </button>

        {/* Inline 5-Show Switcher Pill (Desktop) */}
        <div ref={dropdownRef} className="relative hidden sm:block min-w-0 shrink">
          <button
            type="button"
            onClick={() => setShowDropdownOpen(!showDropdownOpen)}
            className="surface-hud hover:border-slate-400 rounded-full pl-1.5 pr-2.5 2xl:pr-3 py-1 flex items-center gap-1.5 2xl:gap-2 transition cursor-pointer w-full max-w-[128px] xl:max-w-[160px] 2xl:max-w-[210px] min-w-0"
          >
            <img
              src={assetUrl(activeShow.posterImage)}
              alt={activeShow.artist}
              className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <div className="text-left min-w-0 flex-1 leading-tight">
              <div className="text-[11px] font-semibold text-slate-900 truncate">
                {activeShow.artist}
              </div>
              <div className="text-[10px] font-medium text-amber-800 truncate">
                {activeShow.dateLabel}
              </div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                showDropdownOpen ? 'rotate-180 text-slate-900' : ''
              }`}
            />
          </button>

          {showDropdownOpen && (
            <div className="absolute left-0 top-full mt-2 w-[348px] bg-white border border-slate-200 shadow-xl rounded-2xl p-2 space-y-1 z-50">
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[10.5px] uppercase tracking-[0.14em] text-amber-800 font-semibold">
                <span>5 Đêm nhạc sắp diễn ra</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropdownOpen(false);
                    setActiveNav('schedule');
                  }}
                  className="text-slate-600 hover:text-slate-900 normal-case tracking-normal font-medium cursor-pointer"
                >
                  Xem lịch →
                </button>
              </div>
              {DEMO_SHOWS.map((sh) => {
                const selected = sh.id === selectedShowId;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => {
                      selectShow(sh.id);
                      setShowDropdownOpen(false);
                    }}
                    className={`w-full text-left p-2 rounded-xl flex items-center gap-2.5 transition cursor-pointer ${
                      selected
                        ? 'bg-amber-50 border border-amber-500/70'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <img
                      src={assetUrl(sh.posterImage)}
                      alt={sh.artist}
                      className="w-14 h-9 rounded-lg object-cover shrink-0 border border-slate-200"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {sh.artist}
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px] text-amber-800 font-medium truncate">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{sh.dateLabel}</span>
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-amber-700 shrink-0 mr-1" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Center: Floating Minimal Navigation Pill */}
      <nav className="pointer-events-auto hidden md:flex items-center gap-0.5 p-1 rounded-full surface-hud shrink-0">
        {NAV_ITEMS.map((item) => {
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`relative px-2.5 2xl:px-3.5 py-1.5 rounded-full text-[11px] 2xl:text-xs transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white font-semibold shadow-sm'
                  : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <span>{item.label}</span>
              {item.id === 'my-tickets' && ordersCount > 0 && (
                <span
                  className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {ordersCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Lighting Mood Segmented Pill + Return to 2D + 2D Map Drawer Toggle + Live Cart CTA */}
      <div className="pointer-events-auto flex items-center gap-1.5 2xl:gap-2 shrink-0">
        {/* Compact 3-Icon Lighting Mood Capsule (Night / Sunset / Day) */}
        <div
          className="hidden sm:flex items-center p-0.5 2xl:p-1 rounded-full surface-hud"
          title="Chuyển ánh sáng Đêm / Hoàng hôn / Ban ngày"
        >
          {MOOD_ITEMS.map((m) => {
            const Icon = m.icon;
            const active = lightingMood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setLightingMood(m.id)}
                title={`Chế độ ${m.label}`}
                aria-label={`Chế độ ánh sáng ${m.label}`}
                className={`flex items-center gap-1 px-2 2xl:px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer ${
                  active
                    ? 'bg-[#FFFBEB] text-[#B45309] border border-amber-400 font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Return to Primary 2D Booking Workspace */}
        <button
          type="button"
          onClick={() => setExperienceMode('2d')}
          className="hidden lg:flex btn-secondary items-center gap-1.5 px-2.5 2xl:px-3.5 py-1.5 2xl:py-2 rounded-full text-[11px] 2xl:text-xs font-semibold shadow-sm cursor-pointer shrink-0 whitespace-nowrap"
          title="Quay lại giao diện chọn vé Sơ đồ 2D"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
          <span>Về Sơ đồ 2D</span>
        </button>

        {/* Floating 2D Seat Map Drawer Toggle (Desktop) */}
        <button
          type="button"
          onClick={() => {
            if (activeNav !== 'seats') setActiveNav('seats');
            toggleMapPanel();
          }}
          className={`hidden lg:flex items-center gap-1.5 px-2.5 2xl:px-3.5 py-1.5 2xl:py-2 rounded-full text-[11px] 2xl:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            isMapPanelOpen
              ? 'bg-slate-900 text-white shadow-md'
              : 'surface-hud text-slate-900 hover:bg-white'
          }`}
        >
          {isMapPanelOpen ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Đóng sơ đồ</span>
            </>
          ) : (
            <>
              <MapIcon className="w-3.5 h-3.5 text-amber-700" />
              <span>Sơ đồ 2D</span>
            </>
          )}
        </button>

        {/* Cart CTA Pill (Only appears when user has picked >= 1 seat) */}
        {cartSeatIds.length > 0 && (
          <button
            type="button"
            onClick={() => setBookingModalOpen(true)}
            className="btn-primary px-2.5 2xl:px-3.5 py-1.5 2xl:py-2 rounded-full text-[11px] 2xl:text-xs font-semibold flex items-center gap-1.5 cursor-pointer tabular-nums whitespace-nowrap shadow-md"
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>
              {cartSeatIds.length} ghế • {cartTotal.toLocaleString('vi-VN')}đ
            </span>
          </button>
        )}
      </div>
    </header>
  );
}
