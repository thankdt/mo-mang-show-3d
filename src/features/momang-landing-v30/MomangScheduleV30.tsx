import { useEffect, useMemo, useRef, useState } from 'react';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent } from '@/types/venue';
import type { ScheduleRouteCategory } from '@/utils/showUrl';
import { MomangLiveSeatModal } from './MomangLiveSeatModal';
import { MomangSocialLinks } from './MomangSocialLinks';
import { adaptLiveShowsForV30, type V30ShowItem } from './v30Adapter';
import './momang-v30.css';

export interface MomangScheduleV30Props {
  routeCategory?: ScheduleRouteCategory;
  onChangeRouteCategory?: (category: ScheduleRouteCategory) => void;
  onBackHome: () => void;
  onSelectShow3D: (show: ShowEvent) => void;
  onOpenMyTickets: () => void;
  onOpenBlog?: () => void;
  onOpenPolicy?: () => void;
  onOpenRules?: () => void;
  onOpenSellerPortal?: () => void;
}

type CategoryTab = 'all' | 'special' | 'regular' | 'weekend' | '7days';
type ViewMode = 'grid' | 'list';

const MAPS_URL =
  'https://www.google.com/maps?q=FJ3R+5C+M%C6%A1+M%C3%A0ng+Coffee+%26+Show+Tam+%C4%90%E1%BA%A3o,+Tam+%C4%90%E1%BA%A3o,+Ph%C3%BA+Th%E1%BB%8D&ftid=0x3134e7230f2f6cb3:0x879a14fe1dc8956c';

function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  return `Tháng ${Number(m)} · ${y}`;
}

/**
 * Dedicated Flagship Full Schedule Page (`/lich-dien-moi`) for Mơ Màng Show Tam Đảo.
 * 100% synced with Lululola typography (Noto Serif Display + Montserrat) & Tam Đảo Twilight palette.
 * Clicking ANY show launches directly into the 3D Stage seat picker for that exact show!
 */
export function MomangScheduleV30({
  routeCategory = 'all',
  onChangeRouteCategory,
  onBackHome,
  onSelectShow3D,
  onOpenMyTickets,
  onOpenBlog,
  onOpenPolicy,
  onOpenRules,
  onOpenSellerPortal,
}: MomangScheduleV30Props) {
  const shows = useVenueStore((s) => s.shows);
  const { allItems, specialShows, regularShows, monthOptions, nearestShow } = useMemo(
    () => adaptLiveShowsForV30(shows),
    [shows],
  );

  const [category, setCategory] = useState<CategoryTab>(routeCategory);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickMapShowId, setQuickMapShowId] = useState<string | null>(null);
  const listingSectionRef = useRef<HTMLElement | null>(null);
  const didMountRouteSyncRef = useRef(false);

  // Sync internal category state whenever routeCategory changes (e.g. Back/Forward browser buttons)
  useEffect(() => {
    setCategory(routeCategory);
    setSelectedMonth('all');
    setSearchQuery('');
    if (didMountRouteSyncRef.current) {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    } else {
      didMountRouteSyncRef.current = true;
    }
  }, [routeCategory]);

  // Dynamic page title & initial clean scroll reset
  useEffect(() => {
    const prevTitle = document.title;
    if (category === 'special') {
      document.title = 'Show Đặc Biệt — Mơ Màng Show Tam Đảo';
    } else if (category === 'regular') {
      document.title = 'Show Thường Ngày — Mơ Màng Show Tam Đảo';
    } else {
      document.title = 'Toàn bộ lịch diễn — Mơ Màng Show Tam Đảo';
    }
    return () => {
      document.title = prevTitle;
    };
  }, [category]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const spotlightShow = specialShows[0] ?? nearestShow ?? allItems[0] ?? null;

  const filteredItems = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    return allItems.filter((item) => {
      if (category === 'special' && !item.isSpecial) return false;
      if (category === 'regular' && item.isSpecial) return false;
      if (category === 'weekend' && !item.isWeekend) return false;
      if (category === '7days' && !(item.daysFromNow >= 0 && item.daysFromNow <= 7)) return false;
      if (selectedMonth !== 'all' && item.monthKey !== selectedMonth) return false;
      if (q) {
        const hay = normalizeSearch(
          `${item.titleClean} ${item.subtitleClean} ${item.dayMonthShort} ${item.weekdayShort} ${item.monthLabel} ${item.raw.title} ${item.raw.artist}`,
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, category, selectedMonth, searchQuery]);

  const filteredSpecial = useMemo(
    () => filteredItems.filter((i) => i.isSpecial),
    [filteredItems],
  );
  const filteredRegular = useMemo(
    () => filteredItems.filter((i) => !i.isSpecial),
    [filteredItems],
  );

  const regularGroupedByMonth = useMemo(() => {
    const map = new Map<string, V30ShowItem[]>();
    for (const item of filteredRegular) {
      const list = map.get(item.monthKey);
      if (list) list.push(item);
      else map.set(item.monthKey, [item]);
    }
    return Array.from(map.entries());
  }, [filteredRegular]);

  const allGroupedByMonth = useMemo(() => {
    const map = new Map<string, V30ShowItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.monthKey);
      if (list) list.push(item);
      else map.set(item.monthKey, [item]);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const hasActiveFilters =
    category !== 'all' || selectedMonth !== 'all' || searchQuery.trim().length > 0;

  const isDedicatedCategoryPage = category === 'special' || category === 'regular';

  const handleSelectStatCategory = (next: ScheduleRouteCategory) => {
    const wasSameRoute = routeCategory === next && category === next;
    setSelectedMonth('all');
    setSearchQuery('');
    setCategory(next);
    if (next !== routeCategory) {
      onChangeRouteCategory?.(next);
    }
    if (wasSameRoute && listingSectionRef.current) {
      listingSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (next !== routeCategory) {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    } else if (listingSectionRef.current) {
      listingSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectCategoryPill = (next: CategoryTab) => {
    setCategory(next);
    if (next === 'all' || next === 'special' || next === 'regular') {
      if (next !== routeCategory) {
        onChangeRouteCategory?.(next);
      }
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setSelectedMonth('all');
    setSearchQuery('');
    if (routeCategory !== 'all') {
      onChangeRouteCategory?.('all');
    }
  };

  return (
    <div className="mmv30 mmv30-sched-page">
      {/* UNIFIED LUXURY HEADER */}
      <header
        className={`mmv30-header${scrolled ? ' is-scrolled' : ''}${menuOpen ? ' is-menu-open' : ''}`}
      >
        <div className="mmv30-nav-inner">
          <a
            href="/"
            className="mmv30-brand"
            aria-label="Quay về trang chủ Mơ Màng Show Tam Đảo"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onBackHome();
            }}
          >
            <img
              src="/landing-v30/momang-script-white.webp?v=3"
              alt="Mơ Màng Show"
              className="mmv30-brand-script"
            />
          </a>

          <nav className="mmv30-nav-links" aria-label="Điều hướng lịch diễn">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackHome();
              }}
            >
              Trang chủ
            </a>
            <a
              href="/lich-dien"
              aria-current={routeCategory === 'all' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                handleSelectStatCategory('all');
              }}
            >
              Toàn bộ lịch diễn
            </a>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                if (nearestShow) onSelectShow3D(nearestShow.raw);
              }}
            >
              Sân khấu 3D
            </a>
            <a
              href="/?view=my-tickets"
              onClick={(e) => {
                e.preventDefault();
                onOpenMyTickets();
              }}
            >
              Vé của tôi
            </a>
            {onOpenBlog && (
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenBlog();
                }}
              >
                Blog
              </a>
            )}
          </nav>

          <div className="mmv30-nav-end">
            <button
              type="button"
              className="mmv30-btn mmv30-btn-ivory mmv30-header-cta"
              onClick={() => {
                if (spotlightShow) onSelectShow3D(spotlightShow.raw);
              }}
            >
              Chọn ghế ngay
            </button>
            <button
              type="button"
              className="mmv30-menu-toggle"
              aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE DRAWER */}
      <div className={`mmv30-mobile-drawer${menuOpen ? ' is-open' : ''}`} aria-hidden={!menuOpen}>
        <nav>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onBackHome();
            }}
          >
            Trang chủ Mơ Màng Show
          </a>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              if (spotlightShow) onSelectShow3D(spotlightShow.raw);
            }}
          >
            Vào sân khấu 3D chọn ghế
          </a>
          <a
            href="/?view=my-tickets"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onOpenMyTickets();
            }}
          >
            Vé của tôi
          </a>
          {onOpenBlog && (
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenBlog();
              }}
            >
              Blog
            </a>
          )}
        </nav>
        <button
          type="button"
          className="mmv30-btn mmv30-btn-ivory"
          style={{ width: '100%' }}
          onClick={() => {
            setMenuOpen(false);
            setQuickMapShowId(spotlightShow?.id ?? null);
          }}
        >
          Mở sơ đồ 869 ghế chọn nhanh
        </button>
      </div>

      <main className="mmv30-starry mmv30-sched-main">
        {/* HERO HEADER & SPOTLIGHT SPECIAL SHOW */}
        <section className={`mmv30-sched-hero${isDedicatedCategoryPage ? ' is-category-view' : ''}`}>
          <div className="mmv30-shell">
            <div className="mmv30-sched-hero-top">
              <div>
                <button
                  type="button"
                  className="mmv30-sched-back-pill"
                  onClick={() => {
                    if (isDedicatedCategoryPage) {
                      handleSelectStatCategory('all');
                    } else {
                      onBackHome();
                    }
                  }}
                >
                  {isDedicatedCategoryPage ? '← Tất cả lịch diễn' : '← Về trang chủ'}
                </button>
                <p className="mmv30-kicker-accent mmv30-sched-kicker">
                  {category === 'special'
                    ? '★ SHOW ĐẶC BIỆT · MƠ MÀNG SHOW TAM ĐẢO'
                    : category === 'regular'
                      ? 'ĐÊM NHẠC THƯỜNG NGÀY · MƠ MÀNG SHOW TAM ĐẢO'
                      : 'LỊCH DIỄN CHÍNH THỨC · MƠ MÀNG SHOW TAM ĐẢO'}
                </p>
                <h1 className="mmv30-sched-h1">
                  {category === 'special'
                    ? 'Show Đặc Biệt'
                    : category === 'regular'
                      ? 'Show Thường Ngày'
                      : 'Toàn bộ lịch diễn'}
                </h1>
                <p className="mmv30-sched-lead">
                  {category === 'special' ? (
                    <>
                      Quy tụ các nghệ sĩ khách mời đặc biệt trên sân khấu mây Tam Đảo. Chọn đêm nhạc
                      để xem <strong>sơ đồ 869 ghế 2D/3D trực quan</strong> và nhận vé QR ngay.
                    </>
                  ) : category === 'regular' ? (
                    <>
                      Những đêm nhạc gần gũi giữa thị trấn sương mù Tam Đảo. Chọn ngày yêu thích để
                      xem <strong>sơ đồ 869 ghế 2D/3D</strong> và giữ chỗ ngồi đẹp nhất.
                    </>
                  ) : (
                    <>
                      Chọn đêm nhạc bạn yêu thích để xem ngay{' '}
                      <strong>sơ đồ 869 ghế 2D trực quan</strong> và chuyển sang{' '}
                      <strong>Sơ Đồ 3D 360°</strong> bất cứ lúc nào trước khi đặt vé.
                    </>
                  )}
                </p>
              </div>

              <div className="mmv30-sched-stats" role="navigation" aria-label="Chọn nhanh danh mục lịch diễn">
                <button
                  type="button"
                  className={`mmv30-sched-stat${category === 'all' ? ' is-active' : ''}`}
                  aria-pressed={category === 'all'}
                  onClick={() => handleSelectStatCategory('all')}
                >
                  <div className="mmv30-sched-stat-top">
                    <strong>{allItems.length}</strong>
                    <span className="mmv30-sched-stat-arrow" aria-hidden="true">›</span>
                  </div>
                  <span className="mmv30-sched-stat-label">Đêm nhạc mở bán</span>
                </button>
                <button
                  type="button"
                  className={`mmv30-sched-stat${category === 'special' ? ' is-active' : ''}`}
                  aria-pressed={category === 'special'}
                  onClick={() => handleSelectStatCategory('special')}
                >
                  <div className="mmv30-sched-stat-top">
                    <strong>{specialShows.length}</strong>
                    <span className="mmv30-sched-stat-arrow" aria-hidden="true">›</span>
                  </div>
                  <span className="mmv30-sched-stat-label">Show Đặc Biệt</span>
                </button>
                <button
                  type="button"
                  className={`mmv30-sched-stat${category === 'regular' ? ' is-active' : ''}`}
                  aria-pressed={category === 'regular'}
                  onClick={() => handleSelectStatCategory('regular')}
                >
                  <div className="mmv30-sched-stat-top">
                    <strong>{regularShows.length}</strong>
                    <span className="mmv30-sched-stat-arrow" aria-hidden="true">›</span>
                  </div>
                  <span className="mmv30-sched-stat-label">Show Thường Ngày</span>
                </button>
              </div>
            </div>

            {/* Featured Nearest Special Show Spotlight (hidden on dedicated category sub-pages so filtered shows appear immediately!) */}
            {spotlightShow && !isDedicatedCategoryPage && (
              <div className="mmv30-sched-spotlight">
                <div className="mmv30-spot-poster">
                  <img
                    src={spotlightShow.posterUrl}
                    alt={spotlightShow.titleClean}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.fb) return;
                      img.dataset.fb = '1';
                      img.src = spotlightShow.fallbackPosterUrl;
                    }}
                  />
                </div>
                <div className="mmv30-spot-body">
                  <div className="mmv30-spot-badges">
                    <span className="mmv30-spot-badge-star">
                      {spotlightShow.isSpecial ? '★ SHOW ĐẶC BIỆT GẦN NHẤT' : 'ĐÊM NHẠC GẦN NHẤT'}
                    </span>
                    <span className="mmv30-spot-badge-live">{spotlightShow.statusBadge}</span>
                  </div>

                  <div className="mmv30-spot-date-row">
                    <strong>{spotlightShow.dayMonthShort}</strong>
                    <span>
                      {spotlightShow.weekdayShort} · {spotlightShow.startTime} – 22:30 · Sân khấu
                      Mơ Màng Tam Đảo
                    </span>
                  </div>

                  <h2>{spotlightShow.titleClean}</h2>
                  <p className="mmv30-spot-sub">{spotlightShow.subtitleClean}</p>

                  <div className="mmv30-spot-meta-row">
                    <div className="mmv30-spot-price">
                      <small>Giá vé (đã gồm 01 đồ uống)</small>
                      <strong>từ {spotlightShow.minPriceLabel}</strong>
                    </div>
                    <div className="mmv30-spot-actions">
                      <button
                        type="button"
                        className="mmv30-btn mmv30-btn-ivory"
                        onClick={() => onSelectShow3D(spotlightShow.raw)}
                      >
                        Chọn ghế ngay →
                      </button>
                      <button
                        type="button"
                        className="mmv30-btn mmv30-btn-glass"
                        onClick={() => setQuickMapShowId(spotlightShow.id)}
                      >
                        Sơ đồ 2D nhanh
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* STICKY SMART FILTER, SEARCH & VIEW MODE TOOLBAR */}
        <section ref={listingSectionRef} className="mmv30-sched-controls-wrap">
          <div className="mmv30-shell">
            <div className="mmv30-sched-toolbar">
              {/* Search Box */}
              <div className="mmv30-sched-search">
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm ca sĩ, tên show, ngày diễn (vd: 01/01, Khắc Việt)..."
                  aria-label="Tìm kiếm lịch diễn"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="mmv30-sched-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa từ khóa"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* View Mode Switcher */}
              <div className="mmv30-sched-view-toggle" role="group" aria-label="Kiểu hiển thị">
                <button
                  type="button"
                  className={viewMode === 'grid' ? 'is-active' : ''}
                  onClick={() => setViewMode('grid')}
                >
                  Lưới Poster
                </button>
                <button
                  type="button"
                  className={viewMode === 'list' ? 'is-active' : ''}
                  onClick={() => setViewMode('list')}
                >
                  Danh sách lịch
                </button>
              </div>
            </div>

            {/* Category & Month Pills */}
            <div className="mmv30-sched-pills-row">
              <div className="mmv30-sched-pill-group" role="group" aria-label="Loại chương trình">
                <button
                  type="button"
                  className={`mmv30-pill${category === 'all' ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategoryPill('all')}
                >
                  Tất cả ({allItems.length})
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${category === 'special' ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategoryPill('special')}
                >
                  ★ Show Đặc Biệt ({specialShows.length})
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${category === 'regular' ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategoryPill('regular')}
                >
                  Show Thường Ngày ({regularShows.length})
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${category === 'weekend' ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategoryPill('weekend')}
                >
                  Cuối tuần này
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${category === '7days' ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategoryPill('7days')}
                >
                  7 ngày tới
                </button>
              </div>

              {monthOptions.length > 1 && (
                <div className="mmv30-sched-month-group" role="group" aria-label="Lọc theo tháng">
                  <button
                    type="button"
                    className={`mmv30-sched-month-chip${selectedMonth === 'all' ? ' is-active' : ''}`}
                    onClick={() => setSelectedMonth('all')}
                  >
                    Mọi tháng
                  </button>
                  {monthOptions.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`mmv30-sched-month-chip${selectedMonth === m.key ? ' is-active' : ''}`}
                      onClick={() => setSelectedMonth(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* MAIN SHOWS LISTING */}
        <section className="mmv30-sched-content">
          <div className="mmv30-shell">
            {filteredItems.length === 0 ? (
              <div className="mmv30-shows-empty">
                <p style={{ margin: '0 0 18px', color: 'rgba(226,232,255,0.78)' }}>
                  Không tìm thấy đêm nhạc nào phù hợp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  className="mmv30-btn mmv30-btn-ivory"
                  onClick={resetFilters}
                >
                  Xem lại toàn bộ lịch diễn
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <>
                {/* SPECIAL GUEST ARTISTS FULL GRID */}
                {filteredSpecial.length > 0 && (
                  <div className="mmv30-sched-section">
                    <div className="mmv30-sched-sec-head">
                      <div>
                        <span className="mmv30-sched-sec-kicker">★ ĐÊM NHẠC ĐẶC BIỆT</span>
                        <h2>Nghệ sĩ khách mời</h2>
                      </div>
                      <span className="mmv30-sched-sec-count">
                        {filteredSpecial.length} chương trình · Bấm vào show để mở sơ đồ 2D chọn ghế
                      </span>
                    </div>

                    <div className="mmv30-sched-special-grid">
                      {filteredSpecial.map((item) => (
                        <article
                          key={item.id}
                          className="mmv30-sched-art-card"
                          onClick={() => onSelectShow3D(item.raw)}
                        >
                          <div className="mmv30-art-poster">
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
                            />
                            <span className="mmv30-sched-card-pill-3d">3D 360°</span>
                          </div>

                          <div className="mmv30-art-body">
                            <div className="mmv30-art-date-row">
                              <span className="mmv30-art-date-num">{item.dayMonthShort}</span>
                              <span className="mmv30-art-date-meta">
                                {item.weekdayShort} · {item.startTime}
                              </span>
                            </div>
                            <h3 className="mmv30-art-title" title={item.titleClean}>
                              {item.titleClean}
                            </h3>
                            <p className="mmv30-art-sub" title={item.subtitleClean}>
                              {item.subtitleClean}
                            </p>
                            <div className="mmv30-art-price">
                              từ <strong>{item.minPriceLabel}</strong>
                            </div>
                            <div className="mmv30-sched-card-cta-row">
                              <button
                                type="button"
                                className="mmv30-btn mmv30-btn-ivory mmv30-art-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectShow3D(item.raw);
                                }}
                              >
                                Chọn ghế →
                              </button>
                              <button
                                type="button"
                                className="mmv30-sched-2d-icon-btn"
                                title="Xem nhanh sơ đồ 2D"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQuickMapShowId(item.id);
                                }}
                              >
                                2D
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {/* REGULAR NIGHTLY SHOWS GROUPED BY MONTH */}
                {regularGroupedByMonth.length > 0 && (
                  <div className="mmv30-sched-section">
                    <div className="mmv30-sched-sec-head">
                      <div>
                        <span className="mmv30-sched-sec-kicker">LIVE ACOUSTIC MỖI TỐI</span>
                        <h2>Show Thường Ngày</h2>
                      </div>
                      <span className="mmv30-sched-sec-count">
                        {filteredRegular.length} đêm nhạc · 20:00 – 22:30 hằng tối
                      </span>
                    </div>

                    <div className="mmv30-sched-month-stacks">
                      {regularGroupedByMonth.map(([monthKey, items]) => (
                        <div key={monthKey} className="mmv30-sched-month-block">
                          <div className="mmv30-sched-month-divider">
                            <h3>{formatMonthHeading(monthKey)}</h3>
                            <span>{items.length} đêm</span>
                          </div>

                          <div className="mmv30-sched-regular-grid">
                            {items.map((item, idx) => (
                              <article
                                key={item.id}
                                className={`mmv30-sched-reg-card${!hasActiveFilters && idx === 0 && monthKey === regularGroupedByMonth[0][0] ? ' is-nearest' : ''}`}
                                onClick={() => onSelectShow3D(item.raw)}
                              >
                                <div className="mmv30-sched-reg-top">
                                  <div className="mmv30-sched-reg-thumb">
                                    <img
                                      src={item.posterUrl}
                                      alt=""
                                      loading="lazy"
                                      onError={(e) => {
                                        const img = e.currentTarget;
                                        if (img.dataset.fb) return;
                                        img.dataset.fb = '1';
                                        img.src = item.fallbackPosterUrl;
                                      }}
                                    />
                                  </div>
                                  <div className="mmv30-sched-reg-date">
                                    <strong>{item.dayMonthShort}</strong>
                                    <span>
                                      {item.weekdayShort} · {item.startTime}
                                    </span>
                                  </div>
                                  {!hasActiveFilters &&
                                  idx === 0 &&
                                  monthKey === regularGroupedByMonth[0][0] ? (
                                    <span className="mmv30-day-badge">Gần nhất</span>
                                  ) : null}
                                </div>

                                <h4 className="mmv30-sched-reg-title" title={item.titleClean}>
                                  {item.titleClean}
                                </h4>
                                <p className="mmv30-sched-reg-sub">{item.subtitleClean}</p>

                                <div className="mmv30-sched-reg-foot">
                                  <span className="mmv30-sched-reg-price">
                                    từ <strong>{item.minPriceLabel}</strong>
                                  </span>
                                  <span className="mmv30-sched-reg-link">Chọn ghế →</span>
                                </div>
                              </article>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* CONCERT CALENDAR LIST VIEW (ALL SHOWS CHRONOLOGICALLY BY MONTH) */
              <div className="mmv30-sched-month-stacks">
                {allGroupedByMonth.map(([monthKey, items]) => (
                  <div key={monthKey} className="mmv30-sched-month-block">
                    <div className="mmv30-sched-month-divider">
                      <h3>{formatMonthHeading(monthKey)}</h3>
                      <span>{items.length} chương trình</span>
                    </div>

                    <div className="mmv30-sched-list">
                      {items.map((item) => (
                        <article
                          key={item.id}
                          className={`mmv30-sched-list-row${item.isSpecial ? ' is-special' : ''}`}
                          onClick={() => onSelectShow3D(item.raw)}
                        >
                          <div className="mmv30-sched-list-date">
                            <strong>{item.dayNum}</strong>
                            <span>{item.monthShortUpper}</span>
                          </div>

                          <div className="mmv30-sched-list-thumb">
                            <img
                              src={item.posterUrl}
                              alt=""
                              loading="lazy"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.dataset.fb) return;
                                img.dataset.fb = '1';
                                img.src = item.fallbackPosterUrl;
                              }}
                            />
                          </div>

                          <div className="mmv30-sched-list-info">
                            <div className="mmv30-sched-list-tags">
                              {item.isSpecial ? (
                                <span className="mmv30-spot-badge-star">★ Show Đặc Biệt</span>
                              ) : (
                                <span className="mmv30-sched-tag-reg">Show Thường Ngày</span>
                              )}
                              <span className="mmv30-sched-list-time">
                                {item.weekdayShort} · {item.startTime} – 22:30
                              </span>
                            </div>
                            <h3 title={item.titleClean}>{item.titleClean}</h3>
                            <p>{item.subtitleClean}</p>
                            <span className="mmv30-sched-list-price-mobile">
                              Giá từ <strong>{item.minPriceLabel}</strong>
                            </span>
                          </div>

                          <div className="mmv30-sched-list-price">
                            <small>Giá từ</small>
                            <strong>{item.minPriceLabel}</strong>
                          </div>

                          <div className="mmv30-sched-list-cta">
                            <button
                              type="button"
                              className="mmv30-btn mmv30-btn-ivory mmv30-sched-list-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectShow3D(item.raw);
                              }}
                            >
                              Chọn ghế →
                            </button>
                            <button
                              type="button"
                              className="mmv30-sched-2d-icon-btn"
                              title="Mở sơ đồ 2D nhanh"
                              onClick={(e) => {
                                e.stopPropagation();
                                setQuickMapShowId(item.id);
                              }}
                            >
                              2D
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* CONSISTENT COMPACT TWILIGHT FOOTER */}
      <footer className="mmv30-footer" style={{ paddingTop: 52 }}>
        <div className="mmv30-shell">
          <div className="mmv30-ft-banner" style={{ marginBottom: 32 }}>
            <div className="mmv30-ft-banner-left">
              <img
                src="/images/brand/logo-momang.webp"
                alt="Mơ Màng Show Tam Đảo"
                className="mmv30-ft-banner-logo"
                loading="lazy"
              />
              <div className="mmv30-ft-banner-copy">
                <p className="mmv30-footer-quote">
                  Cần đặt bàn nhóm đông hoặc hỗ trợ chọn vị trí riêng tư?
                </p>
                <span className="mmv30-ft-banner-sub">
                  Hotline đặt vé, Tiệm Nướng &amp; lưu trú: 0963 310 889
                </span>
              </div>
            </div>
            <div className="mmv30-ft-banner-actions">
              <a href="tel:0963310889" className="mmv30-btn mmv30-btn-amber">
                Gọi 0963 310 889
              </a>
              <a
                href={MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mmv30-btn mmv30-btn-glass"
              >
                Chỉ đường
              </a>
            </div>
          </div>

          <div className="mmv30-footer-bottom">
            <div className="mmv30-ft-legal-left">
              <span>© 2026 Mơ Màng Coffee &amp; Show · Tam Đảo</span>
              <MomangSocialLinks compact />
            </div>
            <div className="mmv30-ft-bottom-pills">
              {onOpenBlog && (
                <a
                  href="/blog"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenBlog();
                  }}
                >
                  Blog
                </a>
              )}
              {onOpenPolicy && (
                <a
                  href="/chinh-sach"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPolicy();
                  }}
                >
                  Chính sách
                </a>
              )}
              {onOpenRules && (
                <a
                  href="/quy-dinh-tham-gia-show"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenRules();
                  }}
                >
                  Quy định
                </a>
              )}
              {onOpenSellerPortal && (
                <button
                  type="button"
                  className="mmv30-back-top"
                  onClick={onOpenSellerPortal}
                >
                  Sale / CTV
                </button>
              )}
              <button
                type="button"
                className="mmv30-back-top"
                onClick={onBackHome}
              >
                ← Trang chủ
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Live 2D Seat Picker Modal triggered from quick "2D" buttons */}
      <MomangLiveSeatModal
        open={Boolean(quickMapShowId)}
        initialShowId={quickMapShowId}
        onClose={() => setQuickMapShowId(null)}
        onOpenIn3D={(show) => {
          setQuickMapShowId(null);
          onSelectShow3D(show);
        }}
      />
    </div>
  );
}
