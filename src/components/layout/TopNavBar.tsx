import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Map as MapIcon,
  Moon,
  Search,
  Sun,
  Sunrise,
  Ticket,
  TrendingUp,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { formatShowDisplayName, SmartPosterImage } from '@/components/ui/SmartPosterImage';
import { getSavedSellerSession } from '@/services/sellerPortalApi';
import { SEATS_BY_ID } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing, getShowPriceRange } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW, filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
import {
  extractShowMonths,
  filterShowsByCriteria,
  type ShowCategoryFilter,
} from '@/utils/showFilter';
import { assetUrl } from '@/utils/assetUrl';
import type { LightingMood, NavSection } from '@/types/venue';

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'seats', label: 'Khám phá 3D' },
  { id: 'schedule', label: 'Lịch diễn' },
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

  const showDropdownOpen = useVenueStore((s) => s.isShowDropdownOpen);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const setShowDropdownOpen = useVenueStore((s) => s.setShowDropdownOpen);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownQuery, setDropdownQuery] = useState('');
  const [dropdownCategory, setDropdownCategory] = useState<ShowCategoryFilter>('ALL');
  const [dropdownMonthKey, setDropdownMonthKey] = useState<string>('ALL');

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
  const dropdownMonths = useMemo(() => extractShowMonths(visibleShows), [visibleShows]);
  const filteredDropdownShows = useMemo(
    () =>
      filterShowsByCriteria(visibleShows, {
        query: dropdownQuery,
        category: dropdownCategory,
        monthKey: dropdownMonthKey,
      }),
    [visibleShows, dropdownQuery, dropdownCategory, dropdownMonthKey],
  );
  const hasDropdownFilter =
    dropdownQuery.trim().length > 0 ||
    dropdownCategory !== 'ALL' ||
    dropdownMonthKey !== 'ALL';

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
            setShowDropdownOpen(false);
            setActiveNav('home');
          }}
          className="flex items-center hover:opacity-95 transition shrink-0 cursor-pointer focus:outline-none drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
          title="Mơ Màng Show — Về trang chủ"
          aria-label="Mơ Màng Show — Về trang chủ"
        >
          <MoMangLogo compact={false} />
        </button>

        {/* Inline Show Switcher Pill (Desktop/Tablet) */}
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
            className="rounded-2xl pl-1.5 pr-3 py-1.5 flex items-center gap-2.5 transition cursor-pointer max-w-[290px] xl:max-w-[330px] bg-[#0B101E]/78 backdrop-blur-2xl border border-white/18 hover:border-[#E8B951]/60 shadow-[0_8px_28px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <SmartPosterImage
              src={assetUrl(activeShow.posterImage)}
              alt={activeShow.artist}
              fallbackTitle={activeShow.artist}
              fallbackDate={activeShow.dateLabel}
              compactFallback
              faceFocus
              loading="eager"
              className="w-8 h-8 rounded-xl border border-[#E8B951]/50 shrink-0"
            />
            <div className="text-left min-w-0 leading-tight">
              <div className="flex items-center gap-1 text-[12px] font-bold text-white tracking-[-0.01em] truncate">
                {activeShow.showType === 'SPECIAL' && (
                  <span className="shrink-0" title="Show đặc biệt">
                    ⭐
                  </span>
                )}
                <span className="truncate">{formatShowDisplayName(activeShow.artist)}</span>
              </div>
              <div className="text-[10.5px] font-medium text-[#F9DE91] truncate mt-0.5">
                {activeShow.dateLabel}
              </div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#F9DE91]/75 shrink-0 transition-transform ${
                showDropdownOpen ? 'rotate-180 text-[#F9DE91]' : ''
              }`}
            />
          </button>

          {showDropdownOpen && (
            <div className="absolute left-0 top-full mt-2.5 w-[408px] spatial-glass rounded-2xl p-2.5 space-y-2 z-50 max-h-[78vh] overflow-y-auto">
              <div className="flex items-center justify-between px-1.5 pt-0.5 text-[10.5px] uppercase tracking-[0.16em] text-[#E8B951] font-bold">
                <span>
                  Lịch diễn ({hasDropdownFilter ? `${filteredDropdownShows.length}/${visibleShows.length}` : visibleShows.length} đêm nhạc)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropdownOpen(false);
                    setActiveNav('schedule');
                  }}
                  className="text-white/75 hover:text-[#F9DE91] normal-case tracking-normal font-semibold cursor-pointer"
                >
                  Xem lịch →
                </button>
              </div>

              {visibleShows.length > 0 && (
                <div className="space-y-1.5 px-1">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F9DE91]/75" />
                    <input
                      type="search"
                      value={dropdownQuery}
                      onChange={(e) => setDropdownQuery(e.target.value)}
                      placeholder="Tìm ca sĩ, đêm nhạc, ngày..."
                      className="w-full h-8 pl-8 pr-7 rounded-xl bg-black/35 border border-white/15 focus:border-[#E8B951]/70 focus:outline-none text-[11.5px] text-white placeholder:text-white/45"
                    />
                    {dropdownQuery && (
                      <button
                        type="button"
                        onClick={() => setDropdownQuery('')}
                        aria-label="Xóa từ khóa"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownCategory('ALL');
                        setDropdownMonthKey('ALL');
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                        dropdownCategory === 'ALL' && dropdownMonthKey === 'ALL'
                          ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                          : 'bg-white/[0.06] text-white/75 border-white/15 hover:bg-white/10'
                      }`}
                    >
                      Tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDropdownCategory(dropdownCategory === 'SPECIAL' ? 'ALL' : 'SPECIAL')
                      }
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                        dropdownCategory === 'SPECIAL'
                          ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                          : 'bg-white/[0.06] text-[#F9DE91] border-[#E8B951]/35 hover:bg-[#E8B951]/15'
                      }`}
                    >
                      ⭐ Đặc biệt
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDropdownCategory(dropdownCategory === 'REGULAR' ? 'ALL' : 'REGULAR')
                      }
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                        dropdownCategory === 'REGULAR'
                          ? 'bg-white text-[#141008] border-white'
                          : 'bg-white/[0.06] text-white/75 border-white/15 hover:bg-white/10'
                      }`}
                    >
                      Show Thường Ngày
                    </button>
                    {dropdownMonths.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() =>
                          setDropdownMonthKey(dropdownMonthKey === m.key ? 'ALL' : m.key)
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                          dropdownMonthKey === m.key
                            ? 'bg-sky-300 text-[#0A1320] border-sky-200'
                            : 'bg-white/[0.06] text-white/75 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {visibleShows.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-white/65">
                  Hiện chưa có đêm nhạc sắp diễn ra. Lịch diễn mới sẽ tự động cập nhật ngay khi mở bán.
                </div>
              ) : filteredDropdownShows.length === 0 ? (
                <div className="px-3 py-5 text-center space-y-2">
                  <div className="text-xs text-white/75">Không tìm thấy đêm nhạc phù hợp.</div>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownQuery('');
                      setDropdownCategory('ALL');
                      setDropdownMonthKey('ALL');
                    }}
                    className="px-3 py-1 rounded-lg bg-[#E8B951]/20 border border-[#E8B951]/45 text-[11px] font-semibold text-[#F9DE91] cursor-pointer"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              ) : (
                filteredDropdownShows.map((sh) => {
                  const selected = sh.id === selectedShowId;
                  const lc = getShowLifecycle(sh);
                  const isSpecial = sh.showType === 'SPECIAL';
                  const { min } = getShowPriceRange(sh);
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        selectShow(sh.id);
                        setShowDropdownOpen(false);
                      }}
                      className={`w-full text-left p-2 rounded-xl flex items-center gap-3 transition cursor-pointer ${
                        selected
                          ? 'bg-[#E8B951]/20 border border-[#E8B951]/55 shadow-[0_4px_16px_rgba(232,185,81,0.16)]'
                          : isSpecial
                            ? 'bg-[#E8B951]/[0.06] hover:bg-[#E8B951]/[0.12] border border-[#E8B951]/30'
                            : 'hover:bg-white/[0.07] border border-transparent'
                      }`}
                    >
                      <SmartPosterImage
                        src={assetUrl(sh.posterImage)}
                        alt={sh.artist}
                        fallbackTitle={sh.artist}
                        fallbackDate={sh.dateLabel}
                        compactFallback
                        className="w-[44px] h-[55px] rounded-lg shrink-0 border border-white/15"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12.5px] font-bold text-white truncate">
                            {formatShowDisplayName(sh.artist)}
                          </span>
                          {isSpecial && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-[#E8B951] text-[#141008] leading-none">
                              ⭐ Đặc biệt
                            </span>
                          )}
                          {!lc.isBookable && (
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none ${lc.darkBadgeClass}`}
                            >
                              {lc.shortBadge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[10.5px] font-medium text-[#F9DE91] truncate mt-0.5">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>{sh.dateLabel} • {sh.timeLabel}</span>
                        </div>
                        <div className="text-[10px] text-white/55 tabular-nums mt-0.5">
                          Từ {min.toLocaleString('vi-VN')}đ • Gồm 01 đồ uống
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

        {/* Sales nhà / CTV ngoài / Đại Lý The Q Login & KPI Portal Button */}
        <button
          type="button"
          onClick={() => setSellerPortalOpen(true)}
          title="Đăng nhập Sales nhà / CTV ngoài / Đại Lý The Q & Xem KPI"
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
              ? savedSeller.sellerCode || activeRefCode || 'KPI'
              : 'Sale / CTV'}
          </span>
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
