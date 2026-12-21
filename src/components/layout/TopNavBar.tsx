import { useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Map as MapIcon,
  Moon,
  ShieldCheck,
  Sun,
  Sunrise,
  Ticket,
  TrendingUp,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { getSavedSellerSession } from '@/services/sellerPortalApi';
import { SEATS_BY_ID } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW, filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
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
 * V4.0 Floating Transparent Spatial Header:
 * Zero opaque black bar cutting the 3D scene — delicate liquid-glass pills floating over the sky!
 */
export function TopNavBar() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const showOverrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const selectShow = useVenueStore((s) => s.selectShow);
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const setLightingMood = useVenueStore((s) => s.setLightingMood);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const toggleMapPanel = useVenueStore((s) => s.toggleMapPanel);
  const ordersCount = useVenueStore((s) => s.orders.length);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const setSellerPortalOpen = useVenueStore((s) => s.setSellerPortalOpen);
  const activeRefCode = useVenueStore((s) => s.activeRefCode);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const savedSeller = getSavedSellerSession();
  const resetCamera = useVenueStore((s) => s.resetCamera);

  const showDropdownOpen = useVenueStore((s) => s.isShowDropdownOpen);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const setShowDropdownOpen = useVenueStore((s) => s.setShowDropdownOpen);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      // Keep the 5-show schedule dropdown persistently visible until the customer picks a show!
      if (!hasPickedShow) return;
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [hasPickedShow, setShowDropdownOpen]);

  const visibleShows = useMemo(() => filterVisiblePublicShows(shows), [shows]);

  if (isZenFullscreen || activeNav === 'admin') return null;

  const activeShow = visibleShows.find((x) => x.id === selectedShowId) ?? visibleShows[0] ?? EMPTY_UPCOMING_SHOW;
  const cartTotal = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? getEffectiveSeatPricing(activeShow, s, showOverrides).price : 0);
  }, 0);

  return (
    <header className="pointer-events-none hidden lg:flex fixed top-0 inset-x-0 z-30 px-6 pt-3.5 pb-2 items-center justify-between gap-3">
      {/* Left: Brand Cloud Logo + Inline Official Show Switcher Pill */}
      <div className="pointer-events-auto flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => {
            setActiveNav('seats');
            resetCamera();
          }}
          className="flex items-center hover:opacity-95 transition shrink-0 drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
          title="Mơ Màng Show — Về toàn cảnh 3D"
        >
          <MoMangLogo compact={false} />
        </button>

        {/* Inline 5-Show Switcher Pill (Desktop/Tablet) */}
        <div ref={dropdownRef} className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => {
              if (!hasPickedShow) {
                setShowDropdownOpen(true);
                return;
              }
              setShowDropdownOpen(!showDropdownOpen);
            }}
            className="glass-pill hover:border-[#E8B951]/50 rounded-full pl-1.5 pr-3 py-1 flex items-center gap-2 transition cursor-pointer max-w-[235px]"
          >
            <img
              src={assetUrl(activeShow.posterImage)}
              alt={activeShow.artist}
              decoding="async"
              className="w-7 h-7 rounded-full object-cover border border-[#E8B951]/50 shrink-0"
            />
            <div className="text-left min-w-0 leading-tight">
              <div className="text-[11px] font-semibold text-white truncate">{activeShow.artist}</div>
              <div className="text-[10px] text-[#F9DE91]/90 truncate">{activeShow.dateLabel}</div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#A1A8B3] shrink-0 transition-transform ${
                showDropdownOpen ? 'rotate-180 text-[#F9DE91]' : ''
              }`}
            />
          </button>

          {showDropdownOpen && (
            <div className="absolute left-0 top-full mt-2 w-[360px] spatial-glass rounded-2xl p-2 space-y-1 z-50 max-h-[72vh] overflow-y-auto">
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#E8B951] font-semibold">
                <span>Lịch diễn ({visibleShows.length} đêm nhạc)</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropdownOpen(false);
                    setActiveNav('schedule');
                  }}
                  className="text-white/70 hover:text-[#F9DE91] normal-case tracking-normal font-medium cursor-pointer"
                >
                  Xem lịch →
                </button>
              </div>
              {visibleShows.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-white/65">
                  Hiện chưa có đêm nhạc sắp diễn ra. Lịch diễn mới sẽ tự động cập nhật ngay khi mở bán.
                </div>
              ) : (
                visibleShows.map((sh) => {
                  const selected = sh.id === selectedShowId;
                  const lc = getShowLifecycle(sh);
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        selectShow(sh.id);
                        setShowDropdownOpen(false);
                      }}
                      className={`w-full text-left p-1.5 rounded-xl flex items-center gap-2.5 transition cursor-pointer ${
                        selected
                          ? 'bg-[#E8B951]/18 border border-[#E8B951]/45'
                          : 'hover:bg-white/[0.07] border border-transparent'
                      }`}
                    >
                      <img
                        src={assetUrl(sh.posterImage)}
                        alt={sh.artist}
                        loading="lazy"
                        decoding="async"
                        className="w-14 h-9 rounded-lg object-cover shrink-0 border border-white/15"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">{sh.artist}</span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none ${lc.darkBadgeClass}`}
                          >
                            {lc.shortBadge}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[#F9DE91] truncate mt-0.5">
                          <Calendar className="w-2.5 h-2.5 shrink-0" />
                          <span>{sh.dateLabel}</span>
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#F9DE91] shrink-0 mr-1" />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Center: Floating Minimal Navigation Pill */}
      <nav className="pointer-events-auto hidden md:flex items-center gap-0.5 p-1 rounded-full glass-pill">
        {NAV_ITEMS.map((item) => {
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`relative px-4 py-1.5 rounded-full text-xs font-medium tracking-wide transition-all cursor-pointer ${
                active
                  ? 'bg-[#E8B951] text-[#141008] font-semibold shadow-[0_2px_14px_rgba(232,185,81,0.45)]'
                  : 'text-white/80 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <span>{item.label}</span>
              {item.id === 'my-tickets' && ordersCount > 0 && (
                <span
                  className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                    active ? 'bg-[#141008]/20 text-[#141008]' : 'bg-[#E8B951] text-[#141008]'
                  }`}
                >
                  {ordersCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Sleek Lighting Mood Segmented Pill + Floating 2D Map Toggle + Live Cart CTA */}
      <div className="pointer-events-auto flex items-center gap-2 shrink-0">
        {/* Compact 3-Icon Lighting Mood Capsule (Night / Sunset / Day) */}
        <div
          className="hidden sm:flex items-center p-1 rounded-full glass-pill"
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
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[#E8B951]/25 text-[#F9DE91] border border-[#E8B951]/55'
                    : 'text-white/65 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Floating 2D Seat Map Drawer Toggle (Desktop) */}
        <button
          type="button"
          onClick={() => {
            if (activeNav !== 'seats') setActiveNav('seats');
            if (!isMapPanelOpen) setShowDropdownOpen(false);
            toggleMapPanel();
          }}
          className={`hidden lg:flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            isMapPanelOpen
              ? 'bg-[#E8B951] text-[#141008] shadow-[0_4px_20px_rgba(232,185,81,0.45)]'
              : 'glass-pill text-white hover:border-[#E8B951]/60 hover:text-[#F9DE91]'
          }`}
        >
          {isMapPanelOpen ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Đóng sơ đồ</span>
            </>
          ) : (
            <>
              <MapIcon className="w-3.5 h-3.5 text-[#F9DE91]" />
              <span>Sơ đồ 2D</span>
            </>
          )}
        </button>

        {/* Sale nhà / CTV Login & KPI Portal Button */}
        <button
          type="button"
          onClick={() => setSellerPortalOpen(true)}
          title="Đăng nhập Sale của nhà / Cộng tác viên (CTV) & Xem KPI"
          className={`hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            savedSeller
              ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
              : 'glass-pill text-white/90 hover:text-[#F9DE91] hover:border-[#E8B951]/60'
          }`}
        >
          <TrendingUp
            className={`w-3.5 h-3.5 ${savedSeller ? 'text-emerald-300' : 'text-[#E8B951]'}`}
          />
          <span>
            {savedSeller
              ? savedSeller.sellerCode || activeRefCode || 'KPI Sale/CTV'
              : 'Sale / CTV'}
          </span>
        </button>

        {/* Admin / Agency / Check-in Portal Button */}
        <button
          type="button"
          onClick={() => setActiveNav('admin')}
          title="Mở Cổng Quản trị, Đại lý, Doanh thu & Soát vé QR"
          className="hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-full glass-pill text-xs font-semibold text-white/85 hover:text-[#F9DE91] hover:border-[#E8B951]/60 transition-all cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#E8B951]" />
          <span className="hidden xl:inline">Quản trị</span>
        </button>

        {/* Gleaming Golden Cart Pill (Only appears when user has picked >= 1 seat!) */}
        {cartSeatIds.length > 0 && (
          <button
            type="button"
            onClick={() => setBookingModalOpen(true)}
            className="gold-cta px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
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
