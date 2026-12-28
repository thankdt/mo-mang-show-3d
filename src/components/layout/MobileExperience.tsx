import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Box,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Cpu,
  Eye,
  Home,
  Info,
  Layers,
  List,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Sunrise,
  Tag,
  Ticket,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { formatShowDisplayName, SmartPosterImage } from '@/components/ui/SmartPosterImage';
import { getSavedSellerSession } from '@/services/sellerPortalApi';
import { adaptLiveShowsForV30 } from '@/features/momang-landing-v30/v30Adapter';

// Lazy-load the 2D floorplan & sidebar chunk so Mobile Show Picker renders with minimal JS parse time,
// then silently prefetch it during idle right after first paint for 0ms tap latency!
const RightBookingSidebar = lazy(() =>
  import('@/components/layout/RightBookingSidebar').then((m) => ({ default: m.RightBookingSidebar }))
);
import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import { getEffectiveSeatPricing, getShowPriceRange, getShowTierColor } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW, filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
import {
  extractShowMonths,
  filterShowsByCriteria,
  type ShowCategoryFilter,
} from '@/utils/showFilter';
import type { GraphicsQuality } from '@/types/venue';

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
  'zone-a1': 'Khu A1 (2 dãy đầu)',
  'zone-a2': 'Khu A2 (Lưới võng)',
  'zone-a3': 'Lưới võng A3',
  'zone-a4-a5': 'Khu A4–A5',
  'zone-b': 'Khu B',
  'zone-c': 'Khu C',
  'zone-d': 'Khán đài D',
  'zone-e': 'Tầng trên E',
};

/**
 * V5.0 DEDICATED FLAGSHIP MOBILE & TABLET SPATIAL EXPERIENCE (< 1024px):
 * - Single clean floating top header (Compact Logo + Show Switcher + Lighting Mood + Menu)
 * - Swipeable 9-Viewpoint visual zone strip directly above thumb-first bottom dock
 * - Active glowing zone hint pill + 2-row responsive Seat Inspector Card
 * - Native-style rounded iOS Bottom Sheets for 2D Seat Map, 5-Show Picker & Nav/3D Tools
 * - Full iOS Safe-Area (`env(safe-area-inset-*)`) & `100dvh` ergonomics
 */
export function MobileExperience() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const isMobileDrawerOpen = useVenueStore((s) => s.isMobileDrawerOpen);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);
  const mobileViewMode = useVenueStore((s) => s.mobileViewMode);
  const setMobileViewMode = useVenueStore((s) => s.setMobileViewMode);
  const sidebarTab = useVenueStore((s) => s.sidebarTab);
  const setSidebarTab = useVenueStore((s) => s.setSidebarTab);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const setOnlyAvailable = useVenueStore((s) => s.setOnlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const setSearchQuery = useVenueStore((s) => s.setSearchQuery);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const ordersCount = useVenueStore((s) => s.orders.length);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const showOverrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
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
  const setSellerPortalOpen = useVenueStore((s) => s.setSellerPortalOpen);
  const savedSeller = getSavedSellerSession();
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const setHasPickedShow = useVenueStore((s) => s.setHasPickedShow);

  const [showSheetOpen, setShowSheetOpen] = useState(false);
  const [sheetQuery, setSheetQuery] = useState('');
  const [sheetCategory, setSheetCategory] = useState<'ALL' | 'SPECIAL' | 'REGULAR'>('ALL');
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [homeQuery, setHomeQuery] = useState('');
  const [homeCategory, setHomeCategory] = useState<ShowCategoryFilter>('ALL');
  const [homeMonthKey, setHomeMonthKey] = useState<string>('ALL');
  const presetStripRef = useRef<HTMLDivElement>(null);
  const entryListRef = useRef<HTMLDivElement>(null);

  // Idle-prefetch the 2D Seat Map chunk right after first paint so tapping any show opens instantly!
  useEffect(() => {
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => {
        void import('@/components/layout/RightBookingSidebar');
      }, { timeout: 650 });
      return () => win.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => {
      void import('@/components/layout/RightBookingSidebar');
    }, 350);
    return () => window.clearTimeout(t);
  }, []);

  const visibleShows = useMemo(() => filterVisiblePublicShows(shows), [shows]);
  const v30Catalog = useMemo(() => adaptLiveShowsForV30(shows), [shows]);
  const filteredSheetShows = useMemo(() => {
    const q = sheetQuery
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .trim();
    return v30Catalog.allItems.filter((item) => {
      if (sheetCategory === 'SPECIAL' && !item.isSpecial) return false;
      if (sheetCategory === 'REGULAR' && item.isSpecial) return false;
      if (!q) return true;
      const hay = `${item.titleClean} ${item.subtitleClean} ${item.dayMonthShort} ${item.weekdayShort} ${item.raw.title} ${item.raw.artist}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
      return hay.includes(q);
    });
  }, [v30Catalog.allItems, sheetCategory, sheetQuery]);

  // Precompute available seat counts only for shows missing server-provided `availableCount`
  const availableByShow = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sh of visibleShows) {
      if (typeof sh.availableCount === 'number') {
        map[sh.id] = sh.availableCount;
        continue;
      }
      const st = seatStatusesByShow[sh.id] ?? {};
      let avail = 0;
      for (let i = 0; i < ALL_SEATS.length; i++) {
        if ((st[ALL_SEATS[i].id] ?? 'available') === 'available') avail++;
      }
      map[sh.id] = avail;
    }
    return map;
  }, [seatStatusesByShow, visibleShows]);

  const homeMonthOptions = useMemo(() => extractShowMonths(visibleShows), [visibleShows]);
  const specialShowsCount = useMemo(
    () => visibleShows.filter((sh) => sh.showType === 'SPECIAL').length,
    [visibleShows],
  );
  const filteredHomeShows = useMemo(
    () =>
      filterShowsByCriteria(visibleShows, {
        query: homeQuery,
        category: homeCategory,
        monthKey: homeMonthKey,
        availableByShow,
      }),
    [visibleShows, homeQuery, homeCategory, homeMonthKey, availableByShow],
  );
  const hasActiveHomeFilters =
    homeQuery.trim().length > 0 ||
    homeCategory !== 'ALL' ||
    homeMonthKey !== 'ALL';
  const resetHomeFilters = () => {
    setHomeQuery('');
    setHomeCategory('ALL');
    setHomeMonthKey('ALL');
  };

  // Smoothly center the active zone thumbnail pill when user switches zones
  useEffect(() => {
    const container = presetStripRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-preset="${activePresetId}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activePresetId]);

  if (isZenFullscreen || activeNav === 'admin') return null;

  const show = visibleShows.find((x) => x.id === selectedShowId) ?? visibleShows[0] ?? EMPTY_UPCOMING_SHOW;
  const showLifecycle = getShowLifecycle(show, availableByShow[show.id]);
  const hasMenuActiveTools = sidebarTab === 'list' || onlyAvailable || searchQuery.trim().length > 0;
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const total = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? getEffectiveSeatPricing(show, s, showOverrides).price : 0);
  }, 0);

  const activeZoneLabel = ZONE_PRESET_LABELS[activePresetId] ?? null;
  const isSeatsScreen = activeNav === 'seats';
  const isMobileEntryOpen = !hasPickedShow;
  const isMobile2DPrimary = !isMobileEntryOpen && isSeatsScreen && mobileViewMode === '2d';
  const is3DExplore = isSeatsScreen && mobileViewMode === '3d';
  const showBottomControls = !isMobileEntryOpen && is3DExplore && cameraMode !== 'seat-view' && !isMobileDrawerOpen;

  const cycleMood = () => {
    setLightingMood(lightingMood === 'night' ? 'sunset' : lightingMood === 'sunset' ? 'day' : 'night');
  };

  const handleEnterShow = (showId: string) => {
    selectShow(showId);
    setActiveNav('seats');
    setMobileViewMode('2d');
    setHasPickedShow(true);
  };

  const handleSwitchTo3D = () => {
    setActiveNav('seats');
    setMobileViewMode('3d');
    setHasPickedShow(true);
    resetCamera();
  };

  const handleSwitchTo2D = () => {
    setActiveNav('seats');
    setMobileViewMode('2d');
    setHasPickedShow(true);
  };

  const handleGoHome = () => {
    setShowSheetOpen(false);
    setMenuSheetOpen(false);
    setMobileDrawerOpen(false);
    focusSeat(null);
    setMobileViewMode('2d');
    setHasPickedShow(false);
    setActiveNav('home');
  };

  return (
    <div className="lg:hidden">
      {/* ====================================================================
          0. FULL-SCREEN MOBILE ENTRY SHOW-SELECTION GATE (First Visit on Mobile!)
             Compact 1-row sticky bar + atmospheric Tam Đảo sunset backdrop +
             Type-A horizontal 4:5 poster cards (0ms init, zero face-cropping!).
         ==================================================================== */}
      {!hasPickedShow && activeNav === 'seats' && (
        <div
          className="fixed inset-0 z-[45] flex flex-col text-white overflow-hidden bg-[#0A0C16]"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn đêm nhạc Mơ Màng Show Tam Đảo"
        >
          {/* Instant Tam Đảo Sunset Stage Atmospheric Backdrop (always shown cleanly on Mobile Home!) */}
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
            <img
              src={assetUrl('images/official/gallery-05-twilight-wide.webp')}
              alt=""
              decoding="async"
              {...({ fetchpriority: 'high' } as Record<string, string>)}
              className="w-full h-full object-cover object-[42%_20%] scale-[1.08] brightness-[0.86] saturate-[1.18]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 95% 42% at 50% 15%, rgba(246, 152, 78, 0.28) 0%, rgba(168, 85, 118, 0.14) 48%, transparent 78%), linear-gradient(180deg, rgba(18, 12, 24, 0.64) 0%, rgba(16, 12, 24, 0.34) 36%, rgba(10, 12, 22, 0.68) 72%, rgba(7, 10, 18, 0.90) 100%)',
              }}
            />
          </div>

          {/* Ultra-Slim Single-Row Sticky Header (~54px — frees ~150px for show list!) */}
          <header className="relative z-10 shrink-0 px-3.5 pt-safe pb-2.5 border-b border-white/[0.12] bg-[#120D1D]/70 backdrop-blur-xl flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => entryListRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="shrink-0 active:scale-95 transition"
              aria-label="Mơ Màng Show — Trang chủ"
            >
              <MoMangLogo compact className="h-8 w-auto" />
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSellerPortalOpen(true)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold active:scale-95 transition flex items-center gap-1 whitespace-nowrap ${
                  savedSeller
                    ? 'bg-emerald-500/25 border border-emerald-400/45 text-emerald-200'
                    : 'bg-white/[0.08] border border-white/15 text-white/85'
                }`}
              >
                <TrendingUp className="w-3 h-3 text-[#F9DE91]" />
                <span>{savedSeller ? 'KPI' : 'Sale / CTV'}</span>
              </button>
              <button
                type="button"
                onClick={handleSwitchTo3D}
                className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F3CE74] text-[#141008] text-[11px] font-bold shadow-[0_4px_14px_rgba(232,185,81,0.35)] active:scale-95 transition flex items-center gap-1 whitespace-nowrap"
              >
                <Box className="w-3.5 h-3.5 shrink-0" />
                <span>Khám phá 3D</span>
              </button>
            </div>
          </header>

          {/* Scrollable Compact Type-A Show List (3-4 shows visible per screen!) */}
          <div
            ref={entryListRef}
            className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 pt-3 pb-safe space-y-2.5"
          >
            {/* Inline Scrolling Section Title (scrolls cleanly out of the way!) */}
            <div className="px-1 pb-0.5 flex items-baseline justify-between gap-2">
              <h1 className="text-[17px] font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
                Chọn đêm nhạc
              </h1>
              <span className="text-[11.5px] font-semibold text-[#F9DE91] tabular-nums drop-shadow-[0_1px_8px_rgba(0,0,0,0.75)]">
                {hasActiveHomeFilters
                  ? `${filteredHomeShows.length}/${visibleShows.length} đêm nhạc`
                  : visibleShows.length > 0
                    ? `${visibleShows.length} minishow • Tam Đảo`
                    : 'Tam Đảo'}
              </span>
            </div>

            {/* Home Search & Quick Filter Bar (Mục 8 + Mục 9) */}
            {visibleShows.length > 0 && (
              <div className="space-y-2 pb-0.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F9DE91]/75" />
                  <input
                    type="search"
                    value={homeQuery}
                    onChange={(e) => setHomeQuery(e.target.value)}
                    placeholder="Tìm ca sĩ, đêm nhạc, ngày diễn..."
                    aria-label="Tìm kiếm đêm nhạc"
                    className="w-full h-9 pl-9 pr-8 rounded-xl bg-[#0F1322]/80 backdrop-blur-xl border border-white/15 focus:border-[#E8B951]/70 focus:outline-none text-xs text-white placeholder:text-white/45 shadow-[0_4px_16px_rgba(0,0,0,0.3)]"
                  />
                  {homeQuery && (
                    <button
                      type="button"
                      onClick={() => setHomeQuery('')}
                      aria-label="Xóa từ khóa"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-white/60 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHomeCategory('ALL');
                      setHomeMonthKey('ALL');
                    }}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition whitespace-nowrap ${
                      homeCategory === 'ALL' && homeMonthKey === 'ALL'
                        ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                        : 'bg-[#0F1322]/75 text-white/80 border-white/15'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHomeCategory(homeCategory === 'SPECIAL' ? 'ALL' : 'SPECIAL')
                    }
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition whitespace-nowrap ${
                      homeCategory === 'SPECIAL'
                        ? 'bg-gradient-to-r from-[#C9922A] to-[#F3CE74] text-[#141008] border-[#F3CE74]'
                        : 'bg-[#0F1322]/75 text-[#F9DE91] border-[#E8B951]/35'
                    }`}
                  >
                    ⭐ Đặc biệt{specialShowsCount > 0 ? ` (${specialShowsCount})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHomeCategory(homeCategory === 'REGULAR' ? 'ALL' : 'REGULAR')
                    }
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition whitespace-nowrap ${
                      homeCategory === 'REGULAR'
                        ? 'bg-white text-[#0F1322] border-white'
                        : 'bg-[#0F1322]/75 text-white/80 border-white/15'
                    }`}
                  >
                    Show Thường Ngày
                  </button>
                  {homeMonthOptions.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        setHomeMonthKey(homeMonthKey === m.key ? 'ALL' : m.key)
                      }
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition whitespace-nowrap ${
                        homeMonthKey === m.key
                          ? 'bg-sky-300 text-[#0A1320] border-sky-200'
                          : 'bg-[#0F1322]/75 text-white/80 border-white/15'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleShows.length === 0 ? (
              <div className="rounded-2xl p-6 bg-[#0F1320]/82 backdrop-blur-xl border border-white/15 text-center space-y-3">
                <Calendar className="w-9 h-9 text-[#E8B951]/70 mx-auto" />
                <div className="text-sm font-bold text-white">Chưa có đêm nhạc sắp diễn ra</div>
                <p className="text-xs text-white/70">
                  Các show đã kết thúc sẽ tự động ẩn. Lịch diễn mới sẽ cập nhật trực tiếp ngay khi mở bán.
                </p>
                <button
                  type="button"
                  onClick={handleSwitchTo3D}
                  className="gold-cta px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  Khám phá sân khấu 3D <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : filteredHomeShows.length === 0 ? (
              <div className="rounded-2xl p-6 bg-[#0F1320]/82 backdrop-blur-xl border border-white/15 text-center space-y-2.5">
                <Search className="w-8 h-8 text-[#E8B951]/70 mx-auto" />
                <div className="text-sm font-bold text-white">Không tìm thấy đêm nhạc phù hợp</div>
                <p className="text-xs text-white/65">
                  Thử đổi từ khóa hoặc bỏ bớt bộ lọc để xem toàn bộ {visibleShows.length} đêm nhạc.
                </p>
                <button
                  type="button"
                  onClick={resetHomeFilters}
                  className="gold-cta px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              filteredHomeShows.map((sh, idx) => {
                const availableCount =
                  typeof sh.availableCount === 'number'
                    ? sh.availableCount
                    : (availableByShow[sh.id] ?? ALL_SEATS.length);
                const lc = getShowLifecycle(sh, availableCount);
                const isSpecial = sh.showType === 'SPECIAL';
                const isFeatured =
                  !hasActiveHomeFilters &&
                  lc.isBookable &&
                  visibleShows.findIndex((x) => getShowLifecycle(x).isBookable) === idx;
                const { min, max } = getShowPriceRange(sh);
                const priceText =
                  min === max
                    ? `${min.toLocaleString('vi-VN')}đ`
                    : `${min.toLocaleString('vi-VN')}đ – ${max.toLocaleString('vi-VN')}đ`;

                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => handleEnterShow(sh.id)}
                    className={`w-full text-left rounded-2xl p-2.5 border backdrop-blur-xl transition active:scale-[0.985] flex items-center gap-3 shadow-[0_10px_28px_rgba(0,0,0,0.42)] ${
                      isSpecial
                        ? 'bg-gradient-to-br from-[#241A13]/88 via-[#19141C]/84 to-[#10121E]/82 border-[#E8B951]/75 shadow-[0_10px_34px_rgba(232,185,81,0.2)]'
                        : isFeatured
                          ? 'bg-[#19141C]/80 border-[#E8B951]/55 shadow-[0_10px_32px_rgba(0,0,0,0.52)]'
                          : 'bg-[#0E121E]/76 border-white/15'
                    }`}
                  >
                    {/* Left: Exact Fixed 4:5 Portrait Poster (immune to iOS Safari flex stretch, zero blurry bars!) */}
                    <SmartPosterImage
                      src={assetUrl(sh.posterImage)}
                      alt={sh.title}
                      fallbackTitle={sh.artist}
                      fallbackDate={sh.dateLabel}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      fetchPriority={idx === 0 ? 'high' : idx < 4 ? 'auto' : 'low'}
                      className="w-[96px] h-[120px] sm:w-[112px] sm:h-[140px] rounded-xl border border-white/15 shrink-0"
                    />

                    {/* Right: Crisp Unified Hierarchy (Title, 1x Date/Time, Price + Gold CTA) */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                      <div className="space-y-1">
                        {(isSpecial || isFeatured || !lc.isBookable) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isSpecial && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F9DE91] text-[#141008] shadow-xs">
                                ⭐ Show đặc biệt
                              </span>
                            )}
                            {isFeatured && !isSpecial && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-[#F9DE91] border border-[#E8B951]/45">
                                Sắp diễn ra
                              </span>
                            )}
                            {!lc.isBookable && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${lc.darkBadgeClass}`}
                              >
                                {lc.label}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="text-[13.5px] leading-[1.3] font-bold text-white line-clamp-2 tracking-[-0.01em]">
                          {sh.artist}
                        </div>

                        <div className="space-y-0.5 pt-0.5">
                          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#F9DE91]">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span className="truncate">{sh.dateLabel}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-white/70">
                            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                              <Clock className="w-3 h-3 shrink-0 text-[#E8B951]/80" />
                              {sh.timeLabel}
                            </span>
                            <span className="inline-flex items-center gap-0.5 truncate text-white/55">
                              <MapPin className="w-2.5 h-2.5 shrink-0 text-[#E8B951]/70" />
                              Tam Đảo
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-white/10 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[9.5px] text-white/55 leading-none">Gồm 01 đồ uống</div>
                          <div className="text-[12.5px] font-bold text-[#F9DE91] tabular-nums leading-tight mt-0.5 truncate">
                            {priceText}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 whitespace-nowrap ${
                            lc.isBookable
                              ? 'bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F3CE74] text-[#141008] shadow-[0_4px_14px_rgba(232,185,81,0.3)]'
                              : 'bg-white/10 text-white/75 border border-white/15'
                          }`}
                        >
                          <span>
                            {lc.isBookable
                              ? 'Chọn vé'
                              : lc.effectiveStatus === 'sold_out'
                                ? 'Hết vé'
                                : lc.shortBadge}
                          </span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
            <div className="h-3" />
          </div>
        </div>
      )}

      {/* ====================================================================
          1A. MOBILE 2D-FIRST FULL-SCREEN SEAT & TICKET SELECTION VIEW (Default after picking a show!)
         ==================================================================== */}
      {isMobile2DPrimary && (
        <div className="fixed inset-0 z-20 flex flex-col bg-[#060C1B] text-white overflow-hidden">
          {/* Ultra-Slim Single-Glance Native Header (~40px below safe-area) */}
          <header className="shrink-0 px-2.5 pt-safe pb-1.5 border-b border-white/[0.08] bg-[#070E20]/[0.98] backdrop-blur-xl flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleGoHome}
                className="shrink-0 active:scale-95 transition"
                aria-label="Mơ Màng Show — Về trang chủ"
              >
                <MoMangLogo compact className="h-6 w-auto" />
              </button>

              <button
                type="button"
                onClick={() => setShowSheetOpen(true)}
                className="flex items-center gap-1 min-w-0 flex-1 text-left active:opacity-80 transition"
                aria-label="Đổi đêm nhạc"
              >
                <div className="min-w-0 flex-1 leading-[1.15]">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[11.5px] font-bold text-white truncate tracking-[-0.01em]">
                      {formatShowDisplayName(show.artist)}
                    </span>
                    <ChevronDown className="w-3 h-3 text-[#F9DE91]/75 shrink-0" />
                  </div>
                  <div className="text-[9.5px] font-medium text-[#F9DE91]/80 truncate">
                    {show.dateLabel}
                  </div>
                </div>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleSwitchTo3D}
                className="h-[28px] px-2.5 rounded-full bg-[#E8B951]/18 active:bg-[#E8B951]/30 border border-[#E8B951]/50 text-[#F9DE91] text-[10.5px] font-bold flex items-center gap-1 active:scale-95 transition whitespace-nowrap shrink-0"
                aria-label="Xem Sơ Đồ 3D"
              >
                <Box className="w-3 h-3 shrink-0" />
                <span>Xem Sơ Đồ 3D</span>
              </button>

              <button
                type="button"
                onClick={() => setMenuSheetOpen(true)}
                className="relative w-[26px] h-[26px] rounded-full bg-white/[0.06] border border-white/[0.10] flex items-center justify-center text-white active:scale-95 transition"
                aria-label="Menu & Công cụ"
              >
                <Menu className="w-3.5 h-3.5 text-[#F9DE91]" />
                {ordersCount > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#E8B951] text-[#141008] text-[8.5px] font-bold flex items-center justify-center">
                    {ordersCount}
                  </span>
                ) : hasMenuActiveTools ? (
                  <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#070E20]" />
                ) : null}
              </button>
            </div>
          </header>

          {/* Full-Height Clutter-Free Single-Screen Official 2D Map & Booking Dock */}
          <div className="flex-1 min-h-0 overflow-hidden">
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-2.5 text-xs text-[#F9DE91]/85">
                  <div className="h-6 w-6 rounded-full border-2 border-[#E8B951] border-t-transparent animate-spin" />
                  <span>Đang mở sơ đồ vé 2D...</span>
                </div>
              }
            >
              <RightBookingSidebar
                isDrawer
                isMobilePrimary2D
                onSwitchTo3D={handleSwitchTo3D}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* ====================================================================
          1B. SLEEK FLOATING MOBILE TOP HEADER + HERO SUBTITLE (Single flow so they NEVER overlap on iOS/Android!)
         ==================================================================== */}
      {hasPickedShow && !isMobile2DPrimary && (
        <div className="pointer-events-none fixed top-0 inset-x-0 z-30 flex flex-col">
          <header className="px-3 pt-safe pb-2 flex items-center justify-between gap-2">
            {/* Left: Compact Brand Logo + Tappable Show Switcher Pill */}
            <div className="pointer-events-auto flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleGoHome}
                className="shrink-0 active:scale-95 transition drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]"
                aria-label="Mơ Màng Show — Về trang chủ"
              >
                <MoMangLogo compact />
              </button>

              <button
                type="button"
                onClick={() => setShowSheetOpen(true)}
                className="glass-pill rounded-2xl pl-1 pr-2 py-1 flex items-center gap-1.5 min-w-0 max-w-[170px] sm:max-w-[240px] active:scale-[0.98] transition"
                aria-label="Đổi đêm nhạc"
              >
                <SmartPosterImage
                  src={assetUrl(show.posterImage)}
                  alt={show.artist}
                  fallbackTitle={show.artist}
                  fallbackDate={show.dateLabel}
                  compactFallback
                  faceFocus
                  className="w-6 h-6 rounded-lg border border-[#E8B951]/55 shrink-0"
                />
                <div className="text-left min-w-0 leading-tight">
                  <div className="text-[11px] font-bold text-white truncate">
                    {formatShowDisplayName(show.artist)}
                  </div>
                  <div className="text-[9.5px] text-[#F9DE91]/90 truncate">{show.dateLabel}</div>
                </div>
                <ChevronDown className="w-3 h-3 text-[#F9DE91]/80 shrink-0" />
              </button>
            </div>

            {/* Right: 1-Tap Return to 2D Map (when in 3D) + Lighting Mood Pill + Menu Button */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              {is3DExplore && (
                <button
                  type="button"
                  onClick={handleSwitchTo2D}
                  className="glass-pill border border-[#E8B951]/45 rounded-full px-2.5 py-1.5 flex items-center gap-1 text-[10.5px] font-bold text-[#F9DE91] active:scale-95 transition whitespace-nowrap"
                  aria-label="Quay về sơ đồ vé 2D"
                >
                  <MapIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>2D</span>
                </button>
              )}

              <button
                type="button"
                onClick={cycleMood}
                className="glass-pill rounded-full px-2.5 py-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-[#F9DE91] active:scale-95 transition whitespace-nowrap"
                aria-label="Chuyển ánh sáng Đêm / Hoàng hôn / Ngày"
              >
                {lightingMood === 'night' ? (
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                ) : lightingMood === 'sunset' ? (
                  <Sunrise className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden min-[380px]:inline">{MOOD_LABEL[lightingMood]}</span>
              </button>

              <button
                type="button"
                onClick={() => setMenuSheetOpen(true)}
                className="relative glass-pill rounded-full w-9 h-9 flex items-center justify-center text-white active:scale-95 transition"
                aria-label="Menu & Công cụ 3D"
              >
                <Menu className="w-4 h-4 text-[#F9DE91]" />
                {ordersCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E8B951] text-[#141008] text-[9px] font-bold flex items-center justify-center">
                    {ordersCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* 2. WHISPER-LIGHT MOBILE HERO SUBTITLE & QUICK 360° ENTRY (Initial Overview Only) */}
          {!isMobileEntryOpen &&
            is3DExplore &&
            cameraMode === 'overview' &&
            activePresetId === 'overview' &&
            !activeSeat &&
            !isMobileDrawerOpen && (
              <div className="pointer-events-none px-3.5 pt-1 flex flex-col items-start max-w-[78vw]">
                <span className="text-[9px] uppercase tracking-[0.22em] text-[#F9DE91]/90 font-semibold drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  Tam Đảo • Live in the Mist
                </span>
                <h1 className="font-editorial text-[22px] leading-[1.12] font-bold text-white line-clamp-2 drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
                  {formatShowDisplayName(show.artist)}
                </h1>
                <button
                  type="button"
                  onClick={() => enterSeatView('A1-10')}
                  className="pointer-events-auto mt-1.5 glass-pill border border-[#E8B951]/45 px-2.5 py-1 rounded-full text-[10.5px] font-semibold text-[#F9DE91] flex items-center gap-1 active:scale-95 transition"
                >
                  <Eye className="w-3 h-3" /> Ngồi thử 360°
                </button>
              </div>
            )}
        </div>
      )}

      {/* ====================================================================
          3 & 4. UNIFIED BOTTOM STACK: SEAT INSPECTOR / ACTIVE ZONE PILL +
                 SWIPEABLE 9-VIEWPOINT THUMBNAIL STRIP + BOTTOM DOCK
                 (Single flex stack so Seat Inspector NEVER overlaps thumbnails on iPhone safe-area!)
         ==================================================================== */}
      {showBottomControls && (
        <div className="pointer-events-none fixed bottom-0 inset-x-0 z-30 px-2.5 pb-safe flex flex-col gap-1.5">
          {/* Floating Mobile Seat Inspector Card (stacks naturally right above Zone Strip!) */}
          {activeSeat && (() => {
            const seatStatus = statuses[activeSeat.id] ?? 'available';
            const inCart = cartSeatIds.includes(activeSeat.id);
            const isDisabled = seatStatus !== 'available' && !inCart;
            const activeEff = getEffectiveSeatPricing(show, activeSeat, showOverrides);
            const showLc = getShowLifecycle(show);
            const handleMobileDirectCheckout = async () => {
              if (useVenueStore.getState().cartSeatIds.length === 0) {
                await toggleSeatInCart(activeSeat.id);
                if (!useVenueStore.getState().cartSeatIds.includes(activeSeat.id)) return;
              }
              if (useVenueStore.getState().cartSeatIds.length > 0) {
                setBookingModalOpen(true);
              }
            };
            return (
              <div className="pointer-events-auto">
                <div className="spatial-glass rounded-2xl px-3.5 py-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: getShowTierColor(show, activeEff.tier) }}
                        />
                        <span className="shrink-0">Ghế {activeSeat.id}</span>
                        <span className="text-[#F9DE91] truncate">
                          • {activeEff.price.toLocaleString('vi-VN')}đ
                        </span>
                      </div>
                      <div className="text-[10.5px] text-white/65 truncate mt-0.5">
                        Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m • {SHELTER_TEXT[activeSeat.shelter]}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => focusSeat(null)}
                      className="p-1.5 rounded-full bg-white/[0.08] text-white/70 active:scale-95 shrink-0"
                      aria-label="Đóng thẻ ghế"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => enterSeatView(activeSeat.id)}
                      className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-white/10 text-[#F9DE91] border border-[#E8B951]/45 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap active:scale-[0.98] transition"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" /> Ngồi thử 360°
                    </button>
                    <button
                      type="button"
                      onClick={() => openCompareModal(activeSeat.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-white/10 text-white shrink-0 flex items-center justify-center active:scale-[0.98] transition"
                      aria-label="So sánh ghế"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[#F9DE91]" />
                    </button>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => void toggleSeatInCart(activeSeat.id)}
                      className={`flex-1 min-h-[38px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 whitespace-nowrap active:scale-[0.98] transition ${
                        inCart
                          ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                          : isDisabled
                            ? 'bg-white/10 text-white/40 cursor-not-allowed'
                            : 'gold-cta'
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
                  {(cartSeatIds.length > 0 || (seatStatus === 'available' && showLc.isBookable)) && (
                    <button
                      type="button"
                      onClick={() => void handleMobileDirectCheckout()}
                      className="gold-cta w-full min-h-[38px] px-3 rounded-xl text-[11.5px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition"
                    >
                      <Ticket className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {cartSeatIds.length > 0
                          ? `Đặt & Thanh toán (${cartSeatIds.length} ghế • ${total.toLocaleString('vi-VN')}đ)`
                          : `Đặt ghế ${activeSeat.id} & Thanh toán`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Active Glowing Zone Indicator (when user picked a zone & hasn't opened a seat card) */}
          {activeZoneLabel && !activeSeat && (
            <div className="pointer-events-auto flex justify-center">
              <div className="glass-pill border border-[#E8B951]/45 rounded-full pl-3 pr-1.5 py-1 flex items-center gap-2 text-[10.5px]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F9DE91] animate-pulse" />
                <span className="text-white/90 font-medium">
                  Đang sáng <strong className="text-[#F9DE91]">{activeZoneLabel}</strong> • Chạm ghế để xem
                </span>
                <button
                  type="button"
                  onClick={resetCamera}
                  className="p-1 rounded-full bg-white/10 text-white/75"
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
                  className={`relative shrink-0 snap-center w-[72px] h-[44px] rounded-xl overflow-hidden transition-all active:scale-95 ${
                    active
                      ? 'ring-2 ring-[#F9DE91] shadow-[0_0_16px_rgba(232,185,81,0.5)] scale-[1.03]'
                      : 'ring-1 ring-white/20 opacity-85'
                  }`}
                >
                  <img
                    src={assetUrl(`images/presets/${preset.id}.webp`)}
                    alt={preset.label}
                    className="absolute inset-0 w-full h-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                  <span
                    className={`absolute inset-x-0 bottom-0.5 px-1 text-center text-[9.5px] font-semibold tracking-tight truncate ${
                      active ? 'text-[#F9DE91]' : 'text-white/90'
                    }`}
                  >
                    {preset.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Thumb-First Floating Bottom Action Capsule */}
          <div className="pointer-events-auto spatial-dock rounded-2xl px-2 py-2 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handleSwitchTo2D}
              className="flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-white/10 active:bg-white/20 text-xs font-semibold text-white whitespace-nowrap transition"
            >
              <MapIcon className="w-4 h-4 text-[#F9DE91]" />
              <span>Sơ đồ 2D</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setRenderViewMode(renderViewMode === 'realistic' ? 'ticket' : 'realistic')
              }
              className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-semibold transition ${
                renderViewMode === 'ticket'
                  ? 'bg-[#EC008C]/25 text-pink-200 border border-[#EC008C]/55'
                  : 'bg-white/[0.07] text-white/80'
              }`}
              aria-label="Bật/tắt màu hạng vé trên ghế 3D"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden min-[380px]:inline">Hạng vé</span>
            </button>

            <div className="flex-1 text-right pr-1 min-w-0 leading-tight">
              <div className="text-[10px] text-white/60 truncate">
                {cartSeatIds.length > 0 ? `${cartSeatIds.length} ghế đã chọn` : 'Giá vé từ'}
              </div>
              <div className="text-xs font-bold text-[#F9DE91] truncate">
                {(cartSeatIds.length > 0 ? total : getShowPriceRange(show).min).toLocaleString('vi-VN')}đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (cartSeatIds.length === 0) handleSwitchTo2D();
                else setBookingModalOpen(true);
              }}
              className="gold-cta px-3.5 min-h-[40px] rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-[0.97] transition"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{cartSeatIds.length > 0 ? `Đặt (${cartSeatIds.length})` : 'Đặt vé'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          5. NATIVE-STYLE ROUNDED iOS BOTTOM SHEET — 2D MAP & SEAT PICKER
         ==================================================================== */}
      {isMobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col justify-end"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="mobile-sheet-glass w-full h-[88dvh] max-h-[820px] rounded-t-[28px] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle Pill */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-white/25" />
            </div>
            <div className="flex items-center justify-between px-4 pb-2.5 border-b border-white/10 shrink-0">
              <div>
                <h2 className="text-sm font-bold text-[#F9DE91] leading-tight">Chọn ghế & Sơ đồ 2D</h2>
                <p className="text-[10.5px] text-white/55">
                  {show.artist} • {show.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-95"
                aria-label="Đóng bảng chọn ghế"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <Suspense
                fallback={
                  <div className="h-full w-full flex items-center justify-center text-xs text-[#F9DE91]/80">
                    Đang mở sơ đồ ghế...
                  </div>
                }
              >
                <RightBookingSidebar isDrawer />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          6. LUXURY TAM ĐẢO TWILIGHT SHOW SWITCHER BOTTOM SHEET
         ==================================================================== */}
      {showSheetOpen && (
        <div
          className="fixed inset-0 z-[120] bg-[#050816]/80 backdrop-blur-md flex flex-col justify-end"
          onClick={() => setShowSheetOpen(false)}
        >
          <div
            className="w-full max-h-[86dvh] rounded-t-[28px] bg-gradient-to-b from-[#151c40] via-[#0f1433] to-[#0a0e24] border-t border-[#c4d2ff]/22 shadow-[0_-24px_80px_rgba(3,5,18,0.92)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Indicator */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#c4d2ff]/30" />
            </div>

            {/* Editorial Header + Search + Category Pills */}
            <div className="shrink-0 px-4 pt-1 pb-3 border-b border-[#c4d2ff]/12 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#F8C8A8]">
                    LỊCH DIỄN · MƠ MÀNG SHOW TAM ĐẢO
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <h3 className="font-editorial text-[21px] leading-tight font-semibold text-[#FFFBF8]">
                      Chọn đêm nhạc
                    </h3>
                    <span className="text-[11px] font-medium text-[#c4d2ff]/65">
                      {v30Catalog.allItems.length} đêm mở bán
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSheetOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/[0.08] active:bg-white/[0.16] border border-[#c4d2ff]/20 text-[#FFFBF8] flex items-center justify-center shrink-0 transition"
                  aria-label="Đóng danh sách show"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Search Input */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F8C8A8]/75" />
                <input
                  type="search"
                  value={sheetQuery}
                  onChange={(e) => setSheetQuery(e.target.value)}
                  placeholder="Tìm ca sĩ, ngày diễn (vd: 01/01, Khắc Việt)..."
                  className="w-full h-9 pl-9 pr-8 rounded-full bg-[#090d22]/85 border border-[#c4d2ff]/18 focus:border-[#F29CC2]/70 focus:outline-none text-[12.5px] text-[#FFFBF8] placeholder:text-[#b8c4ee]/45"
                />
                {sheetQuery && (
                  <button
                    type="button"
                    onClick={() => setSheetQuery('')}
                    aria-label="Xóa từ khóa"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 text-white/80 flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* 3 Sleek Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSheetCategory('ALL')}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition ${
                    sheetCategory === 'ALL'
                      ? 'bg-[#FFFBF8] text-[#101531] shadow-sm'
                      : 'bg-white/[0.05] text-[#dce3ff]/80 border border-[#c4d2ff]/16'
                  }`}
                >
                  Tất cả ({v30Catalog.allItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSheetCategory('SPECIAL')}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition ${
                    sheetCategory === 'SPECIAL'
                      ? 'bg-gradient-to-r from-[#F8C8A8] to-[#F29CC2] text-[#101531] shadow-sm'
                      : 'bg-white/[0.05] text-[#F8C8A8] border border-[#F8C8A8]/30'
                  }`}
                >
                  ★ Đặc biệt ({v30Catalog.specialShows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSheetCategory('REGULAR')}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition ${
                    sheetCategory === 'REGULAR'
                      ? 'bg-[#FFFBF8] text-[#101531] shadow-sm'
                      : 'bg-white/[0.05] text-[#dce3ff]/80 border border-[#c4d2ff]/16'
                  }`}
                >
                  Thường ngày ({v30Catalog.regularShows.length})
                </button>
              </div>
            </div>

            {/* Clean Scrollable Editorial Show List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-3 pb-4 space-y-2.5">
              {filteredSheetShows.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2.5">
                  <div className="text-xs text-[#dce3ff]/70">
                    Không tìm thấy đêm nhạc nào phù hợp.
                  </div>
                  {(sheetQuery || sheetCategory !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSheetQuery('');
                        setSheetCategory('ALL');
                      }}
                      className="px-4 py-1.5 rounded-full bg-[#FFFBF8] text-[#101531] text-xs font-bold"
                    >
                      Xem lại tất cả show
                    </button>
                  )}
                </div>
              ) : (
                filteredSheetShows.map((item) => {
                  const selected = item.id === selectedShowId;
                  const lc = getShowLifecycle(item.raw, availableByShow[item.id]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        selectShow(item.id);
                        setActiveNav('seats');
                        setMobileViewMode('2d');
                        setShowSheetOpen(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl flex items-center gap-3 transition active:scale-[0.985] ${
                        selected
                          ? 'bg-gradient-to-r from-[#F29CC2]/18 via-[#5C8DF8]/12 to-[#171f47]/95 border border-[#F29CC2]/65 shadow-[0_10px_28px_rgba(242,156,194,0.16)]'
                          : item.isSpecial
                            ? 'bg-[#171e44]/85 border border-[#F8C8A8]/24'
                            : 'bg-[#131938]/70 border border-[#c4d2ff]/12'
                      }`}
                    >
                      <div className="w-[48px] h-[60px] rounded-xl overflow-hidden shrink-0 bg-[#0d1229] border border-white/15">
                        <img
                          src={item.posterUrl}
                          alt={item.titleClean}
                          loading="lazy"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fb) return;
                            img.dataset.fb = '1';
                            img.src = item.fallbackPosterUrl;
                          }}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13.5px] font-bold text-[#F8C8A8] tabular-nums leading-none">
                            {item.dayMonthShort}
                          </span>
                          <span className="text-[11px] text-[#dce3ff]/70 leading-none">
                            {item.weekdayShort} · {item.startTime}
                          </span>
                          {item.isSpecial && (
                            <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#F8C8A8] to-[#F29CC2] text-[#101531] text-[9px] font-extrabold leading-none tracking-wide">
                              ★ Đặc biệt
                            </span>
                          )}
                          {!lc.isBookable && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none ${lc.darkBadgeClass}`}>
                              {lc.shortBadge}
                            </span>
                          )}
                        </div>

                        <div className="text-[14px] font-bold text-[#FFFBF8] leading-snug truncate mt-1">
                          {item.titleClean}
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-[11px] text-[#b8c4ee]/65 truncate">
                            {item.subtitleClean}
                          </span>
                          <span className="text-[11.5px] font-bold text-[#F8C8A8] tabular-nums shrink-0">
                            từ {item.minPriceLabel}
                          </span>
                        </div>
                      </div>

                      {selected ? (
                        <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#F8C8A8] to-[#F29CC2] text-[#101531] flex items-center justify-center shrink-0 shadow-sm">
                          <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            {/* Sticky Frosted Bottom CTA */}
            <div className="shrink-0 px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] bg-[#0a0e24]/95 border-t border-[#c4d2ff]/12">
              <button
                type="button"
                onClick={() => {
                  setShowSheetOpen(false);
                  setActiveNav('schedule');
                }}
                className="w-full py-2.5 rounded-full bg-white/[0.08] active:bg-white/[0.15] border border-[#c4d2ff]/22 text-[12.5px] font-bold text-[#FFFBF8] flex items-center justify-center gap-1.5 transition"
              >
                <span>Xem toàn bộ lịch diễn &amp; Poster</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F8C8A8]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          7. REDESIGNED LUXURY MOBILE MENU & SEAT TOOLS BOTTOM SHEET
         ==================================================================== */}
      {menuSheetOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/72 backdrop-blur-sm flex flex-col justify-end"
          onClick={() => setMenuSheetOpen(false)}
        >
          <div
            className="mobile-sheet-glass w-full max-h-[86dvh] rounded-t-[26px] flex flex-col overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Native Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <div className="w-9 h-1 rounded-full bg-white/25" />
            </div>

            {/* Branded Sheet Header */}
            <div className="flex items-center justify-between gap-2 px-4 pb-3 border-b border-white/[0.08] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <MoMangLogo compact className="h-6 w-auto shrink-0" />
                <div className="min-w-0 leading-tight">
                  <div className="text-[12.5px] font-bold text-white truncate">
                    {formatShowDisplayName(show.artist)}
                  </div>
                  <div className="text-[10px] text-[#F9DE91]/80 truncate">
                    Công cụ chọn ghế &amp; Điều hướng
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMenuSheetOpen(false)}
                className="w-7 h-7 rounded-full bg-white/[0.08] border border-white/[0.10] text-white/85 flex items-center justify-center shrink-0 active:scale-95 transition"
                aria-label="Đóng menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5 overflow-y-auto">
              {/* SECTION 1: Seat Map Tools (Search + 3-Way Mode + 2 Adjacent + Only Available) */}
              <div className="rounded-2xl p-3 bg-white/[0.035] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[9.5px] uppercase tracking-[0.16em] text-white/45 font-bold">
                    Tìm &amp; Chọn ghế nhanh
                  </span>
                  {(onlyAvailable || searchQuery.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyAvailable(false);
                        setSearchQuery('');
                      }}
                      className="text-[10.5px] font-semibold text-[#F9DE91]"
                    >
                      Đặt lại lọc
                    </button>
                  )}
                </div>

                {/* Inline Seat Code Search */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveNav('seats');
                    setMobileViewMode('2d');
                    setMenuSheetOpen(false);
                  }}
                  className="relative flex items-center gap-1.5"
                >
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="seat-search-mobile-menu"
                      name="seatSearch"
                      aria-label="Tìm mã ghế"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm mã ghế (VD: A1-10, D5-10)..."
                      className="w-full pl-8 pr-7 py-2 rounded-xl bg-black/40 border border-white/[0.10] text-[13px] text-white placeholder:text-white/40 focus:border-[#E8B951]/60 outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 active:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {searchQuery.trim() && (
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-xl bg-[#E8B951] text-[#141008] text-[11.5px] font-bold shrink-0 active:scale-95 transition"
                    >
                      Tìm
                    </button>
                  )}
                </form>

                {/* Unified 3-Way View Mode Switcher: Sơ đồ 2D | Danh sách | 3D */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/40 border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarTab('map');
                      handleSwitchTo2D();
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-bold transition ${
                      activeNav === 'seats' && mobileViewMode === '2d' && sidebarTab === 'map'
                        ? 'bg-[#E8B951] text-[#141008] shadow-sm'
                        : 'text-white/75 active:text-white'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Sơ đồ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarTab('list');
                      handleSwitchTo2D();
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-bold transition ${
                      activeNav === 'seats' && mobileViewMode === '2d' && sidebarTab === 'list'
                        ? 'bg-[#E8B951] text-[#141008] shadow-sm'
                        : 'text-white/75 active:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5 shrink-0" />
                    <span>Danh sách</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSwitchTo3D();
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-bold transition ${
                      activeNav === 'seats' && mobileViewMode === '3d'
                        ? 'bg-[#E8B951] text-[#141008] shadow-sm'
                        : 'text-white/75 active:text-white'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5 shrink-0" />
                    <span>Xem Sơ Đồ 3D</span>
                  </button>
                </div>

                {/* Quick Pick 2 Adjacent Seats + Only Available Toggle */}
                <div className={`grid gap-2 ${showLifecycle.isBookable ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {showLifecycle.isBookable && (
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarTab('map');
                        handleSwitchTo2D();
                        findAdjacentSeats(2);
                        setMenuSheetOpen(false);
                      }}
                      className="py-2 px-2.5 rounded-xl bg-[#E8B951]/[0.14] active:bg-[#E8B951]/25 border border-[#E8B951]/40 text-[11.5px] font-bold text-[#F9DE91] flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Chọn 2 ghế liền</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyAvailable(!onlyAvailable);
                    }}
                    className={`py-2 px-2.5 rounded-xl border text-[11.5px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition ${
                      onlyAvailable
                        ? 'bg-emerald-500/[0.20] text-emerald-200 border-emerald-400/50'
                        : 'bg-white/[0.05] text-white/85 border-white/[0.10]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        onlyAvailable ? 'bg-emerald-400' : 'bg-white/35'
                      }`}
                    />
                    <span>{onlyAvailable ? 'Đang lọc: Ghế trống' : 'Chỉ hiện ghế trống'}</span>
                  </button>
                </div>
              </div>

              {/* SECTION 2: Clean 4-Tile Native Navigation Bar */}
              <div className="space-y-1.5">
                <div className="text-[9.5px] uppercase tracking-[0.16em] text-white/45 font-bold px-0.5">
                  Điều hướng
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="py-2.5 px-1 rounded-xl bg-white/[0.04] active:bg-white/[0.10] border border-white/[0.08] flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold text-white/85 transition active:scale-[0.97]"
                  >
                    <Home className="w-4 h-4 text-[#F9DE91]" />
                    <span>Trang chủ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('schedule');
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition active:scale-[0.97] ${
                      activeNav === 'schedule'
                        ? 'bg-[#E8B951]/[0.18] border-[#E8B951]/55 text-[#F9DE91]'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/85'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-[#F9DE91]" />
                    <span>Lịch diễn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('my-tickets');
                      setMenuSheetOpen(false);
                    }}
                    className={`relative py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition active:scale-[0.97] ${
                      activeNav === 'my-tickets'
                        ? 'bg-[#E8B951]/[0.18] border-[#E8B951]/55 text-[#F9DE91]'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/85'
                    }`}
                  >
                    <Ticket className="w-4 h-4 text-[#F9DE91]" />
                    <span>Vé của tôi</span>
                    {ordersCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#E8B951] text-[#141008] text-[9px] font-bold flex items-center justify-center">
                        {ordersCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('about');
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition active:scale-[0.97] ${
                      activeNav === 'about'
                        ? 'bg-[#E8B951]/[0.18] border-[#E8B951]/55 text-[#F9DE91]'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/85'
                    }`}
                  >
                    <Info className="w-4 h-4 text-[#F9DE91]" />
                    <span>Giới thiệu</span>
                  </button>
                </div>
              </div>

              {/* SECTION 3: 3D Experience & Seat Comparison Tools */}
              <div className="rounded-2xl p-3 bg-white/[0.03] border border-white/[0.07] space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[9.5px] uppercase tracking-[0.16em] text-white/45 font-bold">
                    Không gian 3D &amp; So sánh
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setMobileViewMode('3d');
                      resetCamera();
                      setMenuSheetOpen(false);
                    }}
                    className="text-[10.5px] font-semibold text-[#F9DE91] inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Toàn cảnh
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setMobileViewMode('3d');
                      setCameraMode(cameraMode === 'cinematic-tour' ? 'overview' : 'cinematic-tour');
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl flex items-center gap-2 text-[11px] font-medium border transition active:scale-[0.98] ${
                      cameraMode === 'cinematic-tour'
                        ? 'bg-[#E8B951]/20 text-[#F9DE91] border-[#E8B951]/55'
                        : 'bg-white/[0.04] text-white/85 border-white/[0.08]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#F9DE91] shrink-0" />
                    <span className="truncate">Tour tự động 360°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setMobileViewMode('3d');
                      goToExtraView('top-down');
                      setMenuSheetOpen(false);
                    }}
                    className="py-2 px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-2 text-[11px] font-medium text-white/85 active:scale-[0.98] transition"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#F9DE91] shrink-0" />
                    <span className="truncate">Nhìn từ trên cao</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSheetOpen(false);
                      openCompareModal();
                    }}
                    className="py-2 px-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-2 text-[11px] font-medium text-white/85 active:scale-[0.98] transition"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91] shrink-0" />
                    <span className="truncate">So sánh 2 ghế</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleZoneLabels();
                      setMenuSheetOpen(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl flex items-center gap-2 text-[11px] font-medium border transition active:scale-[0.98] ${
                      showZoneLabels
                        ? 'bg-[#E8B951]/20 text-[#F9DE91] border-[#E8B951]/55'
                        : 'bg-white/[0.04] text-white/85 border-white/[0.08]'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5 text-[#F9DE91] shrink-0" />
                    <span className="truncate">Nhãn khu: {showZoneLabels ? 'Bật' : 'Tắt'}</span>
                  </button>
                </div>

                {/* Inline 3D Graphics Quality Row */}
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-white/70 flex items-center gap-1.5 font-medium">
                    <Cpu className="w-3.5 h-3.5 text-[#E8B951]" /> Đồ họa 3D
                  </span>
                  <div className="flex items-center gap-1">
                    {(['ULTRA', 'HIGH', 'MOBILE'] as GraphicsQuality[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setGraphicsQuality(q)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition ${
                          graphicsQuality === q
                            ? 'bg-[#E8B951] text-[#141008]'
                            : 'bg-white/[0.06] text-white/70'
                        }`}
                      >
                        {q === 'MOBILE' ? 'NHẸ' : q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* SECTION 4: Partner / Sales / CTV Portal */}
              <button
                type="button"
                onClick={() => {
                  setMenuSheetOpen(false);
                  setSellerPortalOpen(true);
                }}
                className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-500/[0.16] active:bg-emerald-500/25 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center justify-between gap-2 transition active:scale-[0.99]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {savedSeller
                      ? `Cổng KPI • ${savedSeller.sellerCode || savedSeller.fullName}`
                      : 'Đăng nhập Sales / CTV / Đại Lý The Q'}
                  </span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
