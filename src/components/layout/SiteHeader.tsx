import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Calendar, Home, Search, Ticket, X } from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ThemeToggle2D } from '@/components/ui/ThemeToggle2D';
import { DEMO_SHOWS } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/bookingSelectors';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { ShowEvent } from '@/types/venue';

export interface SiteHeaderProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  activeScreen?: 'home' | 'event-detail' | 'my-tickets';
}

function filterMatchingShows(query: string): ShowEvent[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return DEMO_SHOWS.filter((show) => {
    const haystack = `${show.title} ${show.artist} ${show.subtitle} ${show.dateLabel} ${show.genre}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function SiteHeader({
  searchQuery,
  onSearchChange,
  activeScreen = 'home',
}: SiteHeaderProps) {
  const ordersCount = useVenueStore((s) => s.orders.length);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const [localQuery, setLocalQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);

  const isControlled = typeof onSearchChange === 'function';
  const effectiveQuery = isControlled ? (searchQuery ?? '') : localQuery;

  const matchingShows = useMemo(
    () => (isControlled ? [] : filterMatchingShows(effectiveQuery)),
    [effectiveQuery, isControlled]
  );

  const handleQueryUpdate = (next: string) => {
    if (isControlled) {
      onSearchChange?.(next);
    } else {
      setLocalQuery(next);
      setDropdownOpen(next.trim().length > 0);
    }
  };

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = searchContainerRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const showInstantResults = !isControlled && dropdownOpen && effectiveQuery.trim().length > 0;

  const handleSelectShowFromDropdown = (show: ShowEvent) => {
    setDropdownOpen(false);
    setLocalQuery('');
    setMobileSearchOpen(false);
    navigateTo(ROUTES.eventDetail(show.slug));
  };

  const renderInstantDropdown = () => {
    if (!showInstantResults) return null;
    return (
      <div
        role="listbox"
        aria-label="Kết quả tìm kiếm sự kiện"
        className="absolute left-0 right-0 top-full mt-2 bg-[#38383D] border border-[#48484E] rounded-[10px] shadow-xl overflow-hidden z-50"
      >
        {matchingShows.length === 0 ? (
          <div className="px-4 py-3.5 text-[13.5px] text-[#B8B8C0]">
            Không tìm thấy sự kiện phù hợp với &ldquo;{effectiveQuery.trim()}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-[#4B4B50] max-h-[340px] overflow-y-auto">
            {matchingShows.map((show) => {
              const minPrice = Math.min(...Object.values(show.tierPrices));
              return (
                <a
                  key={show.id}
                  href={ROUTES.eventDetail(show.slug)}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectShowFromDropdown(show);
                  }}
                  className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#45454A] transition-colors motion-reduce:transition-none"
                >
                  <img
                    src={assetUrl(show.posterImage)}
                    alt={show.title}
                    className="w-16 aspect-[16/9] object-cover rounded-[6px] border border-[#48484E] shrink-0 bg-[#18181B]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-white truncate">
                      {show.title}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[#B8B8C0] mt-0.5">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Calendar className="w-3 h-3 shrink-0 text-[#92929D]" />
                        <span className="truncate">{show.dateLabel}</span>
                      </span>
                      <span className="text-[#2DC275] font-bold tabular-nums shrink-0">
                        Từ {formatVnd(minPrice)}
                      </span>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const showMobileBottomBar = activeScreen === 'home' || activeScreen === 'my-tickets';

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#2DC275] border-b border-[#21995B]/40">
        <div className="max-w-[1280px] mx-auto px-4 lg:px-6 h-14 lg:h-[72px] flex items-center justify-between gap-3 lg:gap-6">
          {/* Left: Brand Logo */}
          <a
            href={ROUTES.home()}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(ROUTES.home());
            }}
            className="shrink-0 rounded-[8px] focus-visible:outline-2 focus-visible:outline-[#18181B]"
            aria-label="Mơ Màng Show Tam Đảo — Trang chủ"
          >
            <span className="hidden sm:inline-flex">
              <MoMangLogo tone="green-header" />
            </span>
            <span className="inline-flex sm:hidden">
              <MoMangLogo tone="green-header" compact />
            </span>
          </a>

          {/* Center (Desktop >= 1024px): Pill Search Input */}
          <div ref={searchContainerRef} className="hidden lg:block flex-1 max-w-[460px] relative">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#52525B] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={effectiveQuery}
                onChange={(e) => handleQueryUpdate(e.target.value)}
                onFocus={() => {
                  if (!isControlled && effectiveQuery.trim().length > 0) {
                    setDropdownOpen(true);
                  }
                }}
                placeholder="Bạn tìm sự kiện gì hôm nay?"
                aria-label="Bạn tìm sự kiện gì hôm nay?"
                className="w-full h-11 rounded-full bg-white text-[#18181B] placeholder:text-[#6B6B76] pl-10 pr-10 text-[14px] font-medium border border-transparent focus:border-[#18181B] focus:outline-none"
              />
              {effectiveQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleQueryUpdate('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#52525B] hover:bg-[#E4E4E7] hover:text-[#18181B] transition-colors motion-reduce:transition-none cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {renderInstantDropdown()}
          </div>

          {/* Right (Desktop >= 1024px) */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <ThemeToggle2D variant="green-header" />

            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="tb-keep-dark bg-[#18181B] text-white hover:bg-[#27272A] h-11 rounded-[8px] px-4 text-[14px] font-semibold inline-flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <Box className="w-4 h-4 text-[#2DC275]" aria-hidden="true" />
              <span>Trải nghiệm 3D</span>
            </button>

            <a
              href={ROUTES.myTickets()}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.myTickets());
              }}
              className={`tb-keep-dark h-11 rounded-[8px] px-3.5 text-[14px] font-semibold inline-flex items-center gap-2 transition-colors motion-reduce:transition-none text-[#18181B] ${
                activeScreen === 'my-tickets'
                  ? 'bg-[#18181B]/20 ring-1 ring-[#18181B]/35'
                  : 'bg-[#18181B]/[0.12] hover:bg-[#18181B]/20'
              }`}
            >
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Vé của tôi</span>
              <span
                className="tb-keep-dark min-w-[20px] h-5 px-1.5 rounded-full bg-[#18181B] text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums"
                aria-label={`${ordersCount} vé`}
              >
                {ordersCount}
              </span>
            </a>
          </div>

          {/* Right (Mobile < 1024px) */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <ThemeToggle2D variant="green-header" compact />
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-expanded={mobileSearchOpen}
              aria-label={mobileSearchOpen ? 'Đóng tìm kiếm' : 'Tìm kiếm sự kiện'}
              className="tb-keep-dark w-11 h-11 rounded-[8px] bg-[#18181B]/[0.12] hover:bg-[#18181B]/20 text-[#18181B] inline-flex items-center justify-center transition-colors motion-reduce:transition-none cursor-pointer"
            >
              {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="tb-keep-dark h-11 px-3 rounded-[8px] bg-[#18181B] text-white hover:bg-[#27272A] text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <Box className="w-4 h-4 text-[#2DC275]" aria-hidden="true" />
              <span>3D</span>
            </button>
          </div>
        </div>

        {/* Mobile Expandable Search Row */}
        {mobileSearchOpen && (
          <div
            ref={mobileSearchRef}
            className="lg:hidden px-4 pb-3 pt-0.5 bg-[#2DC275] border-t border-[#21995B]/25 relative"
          >
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#52525B] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={effectiveQuery}
                onChange={(e) => handleQueryUpdate(e.target.value)}
                onFocus={() => {
                  if (!isControlled && effectiveQuery.trim().length > 0) {
                    setDropdownOpen(true);
                  }
                }}
                placeholder="Bạn tìm sự kiện gì hôm nay?"
                aria-label="Bạn tìm sự kiện gì hôm nay?"
                className="w-full h-11 rounded-full bg-white text-[#18181B] placeholder:text-[#6B6B76] pl-10 pr-10 text-[14px] font-medium border border-transparent focus:border-[#18181B] focus:outline-none"
              />
              {effectiveQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleQueryUpdate('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-1.5 w-8 h-8 rounded-full flex items-center justify-center text-[#52525B] hover:bg-[#E4E4E7] hover:text-[#18181B] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {renderInstantDropdown()}
          </div>
        )}
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (only on home & my-tickets; hidden on event-detail) */}
      {showMobileBottomBar && (
        <nav
          aria-label="Điều hướng chính"
          className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-[#18181B] border-t border-[#48484E] pb-safe"
        >
          <div className="grid grid-cols-3 h-14">
            <a
              href={ROUTES.home()}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.home());
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors motion-reduce:transition-none ${
                activeScreen === 'home' ? 'text-[#2DC275]' : 'text-[#B8B8C0] hover:text-white'
              }`}
            >
              <Home className="w-5 h-5" aria-hidden="true" />
              <span>Trang chủ</span>
            </a>

            <button
              type="button"
              onClick={() => setExperienceMode('3d')}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#B8B8C0] hover:text-white transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <Box className="w-5 h-5" aria-hidden="true" />
              <span>Khám phá 3D</span>
            </button>

            <a
              href={ROUTES.myTickets()}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.myTickets());
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors motion-reduce:transition-none ${
                activeScreen === 'my-tickets'
                  ? 'text-[#2DC275]'
                  : 'text-[#B8B8C0] hover:text-white'
              }`}
            >
              <span className="relative inline-flex">
                <Ticket className="w-5 h-5" aria-hidden="true" />
                {ordersCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2DC275] text-[#18181B] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                    {ordersCount}
                  </span>
                )}
              </span>
              <span>Vé của tôi</span>
            </a>
          </div>
        </nav>
      )}
    </>
  );
}
