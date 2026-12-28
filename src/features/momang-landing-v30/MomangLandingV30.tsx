import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_HOMEPAGE_CMS,
  fetchHomepageCms,
  toTelHref,
  type HomepageCmsConfig,
} from '@/services/homepageCmsApi';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent, TicketTier } from '@/types/venue';
import { MomangLiveSeatModal } from './MomangLiveSeatModal';
import { MomangOfficial2DMapSvg } from './MomangOfficial2DMapSvg';
import { MomangSocialLinks } from './MomangSocialLinks';
import { adaptLiveShowsForV30, formatVndK, type V30ShowItem } from './v30Adapter';
import './momang-v30.css';

export interface MomangLandingV30Props {
  skipIntroInitially?: boolean;
  onOpenBooking: () => void;
  onSelectShow: (show: ShowEvent) => void;
  onOpen2D3D: () => void;
  onOpenMyTickets: () => void;
  onOpenSchedule: () => void;
  onOpenBlog?: () => void;
  onOpenPolicy?: () => void;
  onOpenRules?: () => void;
  onOpenSellerPortal?: () => void;
}

type DateFilterKey = 'all' | 'weekend' | '7days' | `month:${string}`;
type IntroPhase = 'rise' | 'lift' | 'dock' | 'merge' | 'done';

/**
 * Computes the exact rendered viewport center & diameter of the Tam Đảo sunset disc
 * inside `hero-desktop.webp` (1920x1080, object-position center 45%) or
 * `hero-mobile.webp` (1080x2240, object-position center top) using `object-fit: cover` math,
 * so the onboarding sun flies and docks pixel-perfectly onto the artwork sun on every device!
 */
function computeHeroSunTarget(heroEl: HTMLElement | null, isMobile: boolean) {
  if (!heroEl) return null;
  const rect = heroEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const imgW = isMobile ? 1080 : 1920;
  const imgH = isMobile ? 2240 : 1080;
  const sunU = isMobile ? 0.24 : 0.31;
  const sunV = isMobile ? 0.452 : 0.645;
  const sunDiaFrac = isMobile ? 0.174 : 0.134;
  const posX = 0.5;
  const posY = isMobile ? 0.0 : 0.45;

  const scale = Math.max(rect.width / imgW, rect.height / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const offsetX = rect.left + (rect.width - drawW) * posX;
  const offsetY = rect.top + (rect.height - drawH) * posY;

  return {
    cx: offsetX + sunU * drawW,
    cy: offsetY + sunV * drawH,
    diameter: sunDiaFrac * drawW,
  };
}

const FAQ_COLORS = ['#F29CC2', '#F8C8A8', '#7EA6FF', '#5ED2C0', '#F8C8A8', '#F29CC2'];

const MAPS_URL =
  'https://www.google.com/maps?q=FJ3R+5C+M%C6%A1+M%C3%A0ng+Coffee+%26+Show+Tam+%C4%90%E1%BA%A3o,+Tam+%C4%90%E1%BA%A3o,+Ph%C3%BA+Th%E1%BB%8D&ftid=0x3134e7230f2f6cb3:0x879a14fe1dc8956c';

export function MomangLandingV30({
  skipIntroInitially = false,
  onOpenBooking,
  onSelectShow,
  onOpen2D3D,
  onOpenMyTickets,
  onOpenSchedule,
  onOpenBlog,
  onOpenPolicy,
  onOpenRules,
  onOpenSellerPortal,
}: MomangLandingV30Props) {
  const shows = useVenueStore((s) => s.shows);
  const [cms, setCms] = useState<HomepageCmsConfig>(DEFAULT_HOMEPAGE_CMS);

  useEffect(() => {
    let alive = true;
    fetchHomepageCms().then((data) => {
      if (alive) setCms(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const {
    allItems,
    specialShows,
    regularShows,
    heroShows,
    monthOptions,
    nearestShow,
    regularRefShow,
    specialRefShow,
    tierSummaries,
  } = useMemo(() => adaptLiveShowsForV30(shows), [shows]);

  // Choreographed Lululola-style Tam Đảo Sunset Onboarding (skipped on SPA return / reduced motion)
  const shouldRunIntro = useMemo(() => {
    if (skipIntroInitially || typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !window.location.hash;
  }, [skipIntroInitially]);

  const [introPhase, setIntroPhase] = useState<IntroPhase>(() => (shouldRunIntro ? 'rise' : 'done'));
  const [introFastExit, setIntroFastExit] = useState(false);
  const [sunFlight, setSunFlight] = useState<{ dx: number; dy: number; scale: number }>({
    dx: 0,
    dy: 0,
    scale: 1,
  });
  const introDone = introPhase === 'done';
  const heroRevealed = introPhase === 'dock' || introPhase === 'merge' || introPhase === 'done';
  const introTimersRef = useRef<number[]>([]);
  const sunOrbRef = useRef<HTMLDivElement>(null);

  // Navigation & scroll state
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeHash, setActiveHash] = useState('');
  const [mobileBarVisible, setMobileBarVisible] = useState(false);

  // Shows filters
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('all');
  const [expandRegular, setExpandRegular] = useState(false);

  // Seat tiers interactive state (default to 'special' so all 4 official tiers display on first load)
  const [hoveredTier, setHoveredTier] = useState<TicketTier | null>(null);
  const [lockedTier, setLockedTier] = useState<TicketTier | null>(null);
  const [tierPriceMode, setTierPriceMode] = useState<'regular' | 'special'>('special');
  const activeTier = hoveredTier ?? lockedTier;
  const activeSeatRefShow = tierPriceMode === 'special' ? specialRefShow : regularRefShow;
  const visibleTierSummaries = useMemo(
    () =>
      tierSummaries.filter((t) =>
        tierPriceMode === 'special' ? t.specialPriceVnd !== null : t.regularPriceVnd !== null,
      ),
    [tierSummaries, tierPriceMode],
  );

  // FAQ accordion
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Reference high-res vector seat map lightbox + live interactive 869-seat booking modal
  const [imageLightboxOpen, setImageLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [liveSeatModalOpen, setLiveSeatModalOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const specialRailRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Page title & clean scroll reset (html/body.mmv30-active is managed centrally in App.tsx)
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Mơ Màng Show · Tam Đảo — Đêm nhạc trên mây';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    const introLock = introPhase === 'rise' || introPhase === 'lift' || introPhase === 'dock';
    const lock = introLock || menuOpen || imageLightboxOpen || liveSeatModalOpen;
    document.documentElement.classList.toggle('mmv30-lock-scroll', lock);
    return () => {
      document.documentElement.classList.remove('mmv30-lock-scroll');
    };
  }, [introPhase, menuOpen, imageLightboxOpen, liveSeatModalOpen]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (imageLightboxOpen) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [imageLightboxOpen]);

  const clearIntroTimers = useCallback(() => {
    for (const id of introTimersRef.current) {
      window.clearTimeout(id);
    }
    introTimersRef.current = [];
  }, []);

  const triggerSunDock = useCallback(() => {
    const orbEl = sunOrbRef.current;
    const isMob = typeof window !== 'undefined' ? window.innerWidth <= 700 : false;
    const target = computeHeroSunTarget(heroRef.current, isMob);
    if (orbEl && target) {
      const orbRect = orbEl.getBoundingClientRect();
      if (orbRect.width > 0) {
        setSunFlight({
          dx: Math.round(target.cx - (orbRect.left + orbRect.width / 2)),
          dy: Math.round(target.cy - (orbRect.top + orbRect.height / 2)),
          scale: Number(Math.max(0.25, Math.min(2.2, target.diameter / orbRect.width)).toFixed(4)),
        });
      }
    }
    setIntroPhase('dock');
  }, []);

  // Tap-anywhere fast-forward or "Bỏ qua" — glides smoothly into the Hero like Lululola's timeScale(4)
  const dismissIntro = useCallback(() => {
    clearIntroTimers();
    setIntroFastExit(true);
    if (introPhase === 'rise' || introPhase === 'lift') {
      triggerSunDock();
      const tMerge = window.setTimeout(() => setIntroPhase('merge'), 420);
      const tDone = window.setTimeout(() => setIntroPhase('done'), 760);
      introTimersRef.current.push(tMerge, tDone);
    } else {
      setIntroPhase('done');
    }
  }, [clearIntroTimers, introPhase, triggerSunDock]);

  useEffect(() => {
    if (!shouldRunIntro) return;
    clearIntroTimers();

    // Exact Lululola-inspired 4-act choreography:
    // 0.00–2.30s: Sun rises + halo blooms + melody wave draws + silk wipe logo/title + tagline glide
    // 2.30–2.46s: Text & halo lift away cleanly
    // 2.46–3.48s: Sun flies & scales directly onto the real Tam Đảo cover sun while curtain melts transparent + Hero cascades in
    // 3.48–4.02s: Orb seamlessly crossfades into artwork sun -> unmounts
    const tLift = window.setTimeout(() => setIntroPhase('lift'), 2300);
    const tDock = window.setTimeout(() => triggerSunDock(), 2460);
    const tMerge = window.setTimeout(() => setIntroPhase('merge'), 3480);
    const tDone = window.setTimeout(() => setIntroPhase('done'), 4020);
    const tFail = window.setTimeout(() => setIntroPhase('done'), 5200);
    introTimersRef.current.push(tLift, tDock, tMerge, tDone, tFail);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearIntroTimers();
        setIntroPhase('done');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearIntroTimers();
      document.removeEventListener('keydown', onKey);
    };
  }, [shouldRunIntro, clearIntroTimers, triggerSunDock]);

  // Scroll state (header glass + mobile sticky bar + section spy)
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        setScrolled(y > 32);
        const heroBottom = heroRef.current?.getBoundingClientRect().bottom ?? 0;
        setMobileBarVisible(window.innerWidth <= 700 && heroBottom < 80);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !('IntersectionObserver' in window)) return;
    const ids = ['shows', 'seats', 'services', 'experience', 'visit', 'faq'];
    const els = ids
      .map((id) => root.querySelector<HTMLElement>(`#${id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    const visible = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) visible.add(e.target);
          else visible.delete(e.target);
        });
        const active = [...els].reverse().find((el) => visible.has(el));
        setActiveHash(active ? `#${active.id}` : '');
      },
      { rootMargin: '-25% 0px -60% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Image lightbox & live interactive seat map modal lifecycle
  const openImageLightbox = () => {
    setZoom(1);
    setImageLightboxOpen(true);
  };
  const closeImageLightbox = () => setImageLightboxOpen(false);
  const openLiveSeatModal = () => setLiveSeatModalOpen(true);
  const closeLiveSeatModal = () => setLiveSeatModalOpen(false);

  // Filter logic across both tiers
  const matchesFilter = useCallback(
    (item: V30ShowItem) => {
      if (dateFilter === 'all') return true;
      if (dateFilter === 'weekend') return item.isWeekend;
      if (dateFilter === '7days') return item.daysFromNow >= 0 && item.daysFromNow <= 7;
      if (dateFilter.startsWith('month:')) {
        return item.monthKey === dateFilter.slice(6);
      }
      return true;
    },
    [dateFilter],
  );

  const filteredSpecial = useMemo(
    () => specialShows.filter(matchesFilter),
    [specialShows, matchesFilter],
  );
  const filteredRegular = useMemo(
    () => regularShows.filter(matchesFilter),
    [regularShows, matchesFilter],
  );

  const visibleRegular = useMemo(() => {
    if (expandRegular || dateFilter !== 'all') return filteredRegular;
    return filteredRegular.slice(0, 8);
  }, [filteredRegular, expandRegular, dateFilter]);

  const scrollTo = (id: string) => {
    setMenuOpen(false);
    const el = rootRef.current?.querySelector<HTMLElement>(`#${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleBookNearest = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen(false);
    if (nearestShow) {
      onSelectShow(nearestShow.raw);
    } else {
      onOpenBooking();
    }
  };

  return (
    <div ref={rootRef} className="mmv30">
      {/* CHOREOGRAPHED LULULOLA-STYLE TAM ĐẢO SUNSET ONBOARDING */}
      {!introDone && (
        <div
          id="mmv30-intro"
          className={`mmv30-intro phase-${introPhase}${introFastExit ? ' is-fast' : ''}`}
          role="presentation"
          aria-label="Mở đầu Mơ Màng Show Tam Đảo"
          onClick={dismissIntro}
        >
          <div className="mmv30-ld-glow" aria-hidden="true" />

          <div
            ref={sunOrbRef}
            className="mmv30-ld-sun"
            style={
              {
                '--sun-dx': `${sunFlight.dx}px`,
                '--sun-dy': `${sunFlight.dy}px`,
                '--sun-scale': String(sunFlight.scale),
              } as React.CSSProperties
            }
            aria-hidden="true"
          >
            <div className="mmv30-ld-sun-inner">
              <img
                src="/landing-v30/momang-script-white.webp?v=3"
                alt=""
                className="mmv30-ld-script"
                loading="eager"
                decoding="sync"
              />
            </div>
          </div>

          <div className="mmv30-intro-lockup">
            <div className="mmv30-ld-wipe">
              <p className="mmv30-intro-title">
                MƠ MÀNG <em>Show</em>
              </p>
            </div>
            <p className="mmv30-intro-caption">TAM ĐẢO · ÂM NHẠC · ẨM THỰC · NGƯỜI THƯƠNG</p>
          </div>

          <button
            type="button"
            id="mmv30-intro-skip"
            className="mmv30-intro-skip"
            onClick={(e) => {
              e.stopPropagation();
              dismissIntro();
            }}
          >
            Bỏ qua
          </button>
        </div>
      )}

      {/* MINIMALIST LUXURY HEADER */}
      <header
        className={`mmv30-header${scrolled ? ' is-scrolled' : ''}${menuOpen ? ' is-menu-open' : ''}`}
      >
        <div className="mmv30-nav-inner">
          <a
            href="#home"
            className="mmv30-brand"
            aria-label="Mơ Màng Show Tam Đảo"
            onClick={(e) => {
              e.preventDefault();
              scrollTo('home');
            }}
          >
            <img
              src="/landing-v30/momang-script-white.webp?v=3"
              alt="Mơ Màng Show"
              className="mmv30-brand-script"
            />
          </a>

          <nav className="mmv30-nav-links" aria-label="Điều hướng chính">
            <a
              href="#shows"
              aria-current={activeHash === '#shows' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollTo('shows');
              }}
            >
              Lịch diễn
            </a>
            <a
              href="#seats"
              aria-current={activeHash === '#seats' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollTo('seats');
              }}
            >
              Hạng ghế
            </a>
            <a
              href="#services"
              aria-current={activeHash === '#services' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollTo('services');
              }}
            >
              Ẩm thực &amp; Lưu trú
            </a>
            <a
              href="#experience"
              aria-current={activeHash === '#experience' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollTo('experience');
              }}
            >
              Một đêm trên mây
            </a>
            <a
              href="#visit"
              aria-current={activeHash === '#visit' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollTo('visit');
              }}
            >
              Ghé thăm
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

          <div className="mmv30-nav-end">
            <a
              href="/"
              className="mmv30-btn mmv30-btn-ivory mmv30-header-cta"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenBooking();
              }}
            >
              Đặt chỗ
            </a>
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

      {/* MOBILE MENU DRAWER */}
      <div className={`mmv30-mobile-drawer${menuOpen ? ' is-open' : ''}`} aria-hidden={!menuOpen}>
        <nav>
          <a href="#shows" onClick={(e) => { e.preventDefault(); scrollTo('shows'); }}>
            Lịch diễn
          </a>
          <a href="#seats" onClick={(e) => { e.preventDefault(); scrollTo('seats'); }}>
            Mơ Màng Show
          </a>
          <a href="#tiem-nuong" onClick={(e) => { e.preventDefault(); scrollTo('tiem-nuong'); }}>
            Tiệm Nướng Mơ Màng
          </a>
          <a href="#mo-mang-house" onClick={(e) => { e.preventDefault(); scrollTo('mo-mang-house'); }}>
            Mơ Màng House
          </a>
          <a href="#experience" onClick={(e) => { e.preventDefault(); scrollTo('experience'); }}>
            Một đêm trên mây
          </a>
          <a href="#visit" onClick={(e) => { e.preventDefault(); scrollTo('visit'); }}>
            Ghé thăm Tam Đảo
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
        <a
          href="/"
          className="mmv30-btn mmv30-btn-ivory"
          style={{ width: '100%' }}
          onClick={(e) => {
            e.preventDefault();
            setMenuOpen(false);
            onOpenBooking();
          }}
        >
          Chọn ghế ngay
        </a>
      </div>

      <main>
        {/* HERO — LULULOLA EDITORIAL LAYOUT + UNCROPPED TAM ĐẢO TWILIGHT ARTWORK */}
        <section
          ref={heroRef}
          id="home"
          className={`mmv30-hero${shouldRunIntro ? (heroRevealed ? ' is-revealed' : ' is-awaiting-intro') : ''}`}
          aria-labelledby="mmv30-h1"
        >
          <img
            src={cms.hero.desktopImage}
            alt=""
            aria-hidden="true"
            className="mmv30-hero-photo mmv30-hero-photo-desktop"
          />
          <img
            src={cms.hero.mobileImage}
            alt=""
            aria-hidden="true"
            className="mmv30-hero-photo mmv30-hero-photo-mobile"
          />
          <div className="mmv30-hero-grain" aria-hidden="true" />
          <div className="mmv30-hero-scrim" aria-hidden="true" />

          <div className="mmv30-hero-grid">
            <div className="mmv30-hero-copy">
              <p className="mmv30-kicker mmv30-reveal-item" style={{ '--rev-delay': '0.32s' } as React.CSSProperties}>
                {cms.hero.kicker}
              </p>
              <h1 id="mmv30-h1" className="mmv30-hero-h1">
                <span className="mmv30-hl">
                  <span className="mmv30-hl-inner" style={{ '--rev-delay': '0.08s' } as React.CSSProperties}>
                    {cms.hero.titleLine1}
                  </span>
                </span>
                <span className="mmv30-hl">
                  <span className="mmv30-hl-inner" style={{ '--rev-delay': '0.18s' } as React.CSSProperties}>
                    {cms.hero.titleLine2}
                  </span>
                </span>
              </h1>
              <p className="mmv30-hero-desc mmv30-reveal-item" style={{ '--rev-delay': '0.42s' } as React.CSSProperties}>
                {cms.hero.description}
              </p>
              <div className="mmv30-hero-actions mmv30-reveal-item" style={{ '--rev-delay': '0.52s' } as React.CSSProperties}>
                <a
                  href="/lich-dien"
                  className="mmv30-btn mmv30-btn-ivory"
                  onClick={(e) => {
                    e.preventDefault();
                    setMenuOpen(false);
                    onOpenSchedule();
                  }}
                >
                  {cms.hero.cta1Label}
                </a>
                <a
                  href="#tiem-nuong"
                  className="mmv30-btn mmv30-btn-glass"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollTo('tiem-nuong');
                  }}
                >
                  {cms.hero.cta2Label}
                </a>
                <a
                  href="#mo-mang-house"
                  className="mmv30-btn mmv30-btn-glass"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollTo('mo-mang-house');
                  }}
                >
                  {cms.hero.cta3Label}
                </a>
                <a
                  href="#experience"
                  className="mmv30-btn mmv30-btn-glass"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollTo('experience');
                  }}
                >
                  {cms.hero.cta4Label}
                </a>
              </div>
            </div>

            {/* Lululola-style Vertical Upcoming Artists Lineup Card (Anchored cleanly below Tam Đảo TV Tower!) */}
            <aside className="mmv30-hero-panel" aria-label="Show ca sĩ sắp tới">
              <div className="mmv30-panel-head">
                <h2>Show ca sĩ sắp tới</h2>
                <a
                  href="/lich-dien"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenSchedule();
                  }}
                >
                  Xem lịch diễn
                </a>
              </div>

              <div className="mmv30-panel-list">
                {heroShows.length > 0 ? (
                  heroShows.map((item) => (
                    <a
                      key={item.id}
                      href={`/${encodeURIComponent(item.slug)}`}
                      className="mmv30-panel-row"
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectShow(item.raw);
                      }}
                    >
                      <div className="mmv30-panel-date">
                        <strong>{item.dayNum}</strong>
                        <span>{item.monthShortUpper}</span>
                      </div>
                      <div className="mmv30-panel-meta">
                        <small>
                          {item.weekdayShort} · {item.statusBadge}
                        </small>
                        <strong>{item.titleClean}</strong>
                        <span className="mmv30-panel-subline">
                          <em>{item.subtitleClean}</em>
                          <b>· từ {item.minPriceLabel}</b>
                        </span>
                      </div>
                      <div className="mmv30-panel-avatar">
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
                    </a>
                  ))
                ) : (
                  <p style={{ padding: '20px 6px', margin: 0, fontSize: 13, color: 'rgba(232,236,255,0.72)' }}>
                    Đang đồng bộ lịch diễn trực tiếp từ hệ thống...
                  </p>
                )}
              </div>
            </aside>
          </div>
        </section>

        {/* DEEP STARRY NIGHT: SHOWS (2-TIER) + INTERACTIVE 869-SEAT MAP */}
        <div className="mmv30-starry">
          <section id="shows" className="mmv30-shows">
            <div className="mmv30-shell">
              <div className="mmv30-center-head">
                <p className="mmv30-kicker-accent">LỊCH DIỄN</p>
                <h2>Show sắp diễn</h2>
                <p>
                  Chọn một tối, xem góc nhìn 3D từng vị trí trên sơ đồ, nhận vé điện tử qua email.
                </p>
              </div>

              {/* Clean Filter Pills */}
              <div className="mmv30-filter-pills" role="group" aria-label="Lọc lịch diễn">
                <button
                  type="button"
                  className={`mmv30-pill${dateFilter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setDateFilter('all')}
                >
                  Tất cả ({allItems.length})
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${dateFilter === 'weekend' ? ' is-active' : ''}`}
                  onClick={() => setDateFilter('weekend')}
                >
                  Cuối tuần này
                </button>
                <button
                  type="button"
                  className={`mmv30-pill${dateFilter === '7days' ? ' is-active' : ''}`}
                  onClick={() => setDateFilter('7days')}
                >
                  7 ngày tới
                </button>
                {monthOptions.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className={`mmv30-pill${dateFilter === `month:${m.key}` ? ' is-active' : ''}`}
                    onClick={() => setDateFilter(`month:${m.key}`)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* TIER 1: NGHỆ SĨ KHÁCH MỜI (SPECIAL SHOWS — SINGLE CINEMATIC HORIZONTAL RAIL) */}
              {filteredSpecial.length > 0 && (
                <div className="mmv30-special-rail-wrap">
                  <div className="mmv30-subblock-head">
                    <div className="mmv30-subblock-head-left">
                      <h3>Nghệ sĩ khách mời</h3>
                      <span>Đêm nhạc đặc biệt · {filteredSpecial.length} chương trình</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      {filteredSpecial.length > 5 && (
                        <div className="mmv30-rail-controls">
                          <button
                            type="button"
                            className="mmv30-rail-arrow"
                            aria-label="Cuộn trái"
                            onClick={() =>
                              specialRailRef.current?.scrollBy({ left: -280, behavior: 'smooth' })
                            }
                          >
                            ‹
                          </button>
                          <button
                            type="button"
                            className="mmv30-rail-arrow"
                            aria-label="Cuộn phải"
                            onClick={() =>
                              specialRailRef.current?.scrollBy({ left: 280, behavior: 'smooth' })
                            }
                          >
                            ›
                          </button>
                        </div>
                      )}
                      <a
                        href="/lich-dien"
                        className="mmv30-text-link"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenSchedule();
                        }}
                      >
                        Toàn bộ lịch diễn →
                      </a>
                    </div>
                  </div>

                  <div ref={specialRailRef} className="mmv30-special-grid">
                    {filteredSpecial.map((item) => (
                      <article key={item.id} className="mmv30-art-card">
                        <a
                          href={`/${encodeURIComponent(item.slug)}`}
                          className="mmv30-art-poster"
                          aria-label={`Chọn ghế ${item.titleClean}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onSelectShow(item.raw);
                          }}
                        >
                          <img
                            src={item.posterUrl}
                            alt={`Poster ${item.titleClean}`}
                            loading="lazy"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fb) return;
                              img.dataset.fb = '1';
                              img.src = item.fallbackPosterUrl;
                            }}
                          />
                        </a>
                        <div className="mmv30-art-body">
                          <div className="mmv30-art-date-row">
                            <span className="mmv30-art-date-num">{item.dayMonthShort}</span>
                            <span className="mmv30-art-date-meta">
                              {item.weekdayShort} · {item.startTime}
                            </span>
                          </div>
                          <h4 className="mmv30-art-title" title={item.titleClean}>
                            {item.titleClean}
                          </h4>
                          <p className="mmv30-art-sub" title={item.subtitleClean}>
                            {item.subtitleClean}
                          </p>
                          <div className="mmv30-art-price">
                            từ <strong>{item.minPriceLabel}</strong>
                          </div>
                          <a
                            href={`/${encodeURIComponent(item.slug)}`}
                            className="mmv30-btn mmv30-btn-ivory mmv30-art-btn"
                            onClick={(e) => {
                              e.preventDefault();
                              onSelectShow(item.raw);
                            }}
                          >
                            Chọn ghế →
                          </a>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* TIER 2: SHOW THƯỜNG NGÀY (CLEAN MINIMALIST DATE CALENDAR TILES!) */}
              {filteredRegular.length > 0 && (
                <>
                  <div className="mmv30-subblock-head">
                    <div className="mmv30-subblock-head-left">
                      <h3>Show Thường Ngày</h3>
                      <span>Ban nhạc &amp; Ca sĩ Mơ Màng · 20:00 mỗi tối</span>
                    </div>
                    {dateFilter === 'all' && filteredRegular.length > 8 && (
                      <button
                        type="button"
                        className="mmv30-text-link"
                        onClick={() => setExpandRegular((v) => !v)}
                      >
                        {expandRegular
                          ? 'Thu gọn lịch'
                          : `Xem tất cả ${filteredRegular.length} đêm →`}
                      </button>
                    )}
                  </div>

                  <div className="mmv30-regular-grid">
                    {visibleRegular.map((item, idx) => (
                      <a
                        key={item.id}
                        href={`/${encodeURIComponent(item.slug)}`}
                        className={`mmv30-day-tile${idx === 0 && dateFilter === 'all' ? ' is-nearest' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onSelectShow(item.raw);
                        }}
                      >
                        {idx === 0 && dateFilter === 'all' ? (
                          <span className="mmv30-day-badge">Gần nhất</span>
                        ) : null}
                        <span className="mmv30-day-num">{item.dayMonthShort}</span>
                        <span className="mmv30-day-week">
                          {item.weekdayShort} · {item.startTime}
                        </span>
                        <span className="mmv30-day-artist" title={item.titleClean}>
                          {item.titleClean}
                        </span>
                        <span className="mmv30-day-price">từ {item.minPriceLabel}</span>
                      </a>
                    ))}
                  </div>
                </>
              )}

              {filteredSpecial.length === 0 && filteredRegular.length === 0 && (
                <div className="mmv30-shows-empty">
                  <p style={{ margin: '0 0 18px', color: 'rgba(246,240,232,0.75)' }}>
                    Không có đêm diễn nào trong khoảng thời gian đã chọn.
                  </p>
                  <button
                    type="button"
                    className="mmv30-btn mmv30-btn-ivory"
                    onClick={() => setDateFilter('all')}
                  >
                    Xem toàn bộ lịch diễn
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* SECTION 2: HẠNG GHẾ & SƠ ĐỒ 2D GỐC 869 GHẾ THẬT */}
          <section id="seats" className="mmv30-tiers">
            <div className="mmv30-shell">
              <div className="mmv30-center-head">
                <p className="mmv30-kicker-accent">4 HẠNG GHẾ · 869 VỊ TRÍ THẬT</p>
                <h2>Mỗi chỗ ngồi là một góc mây.</h2>
                <p>
                  Rê chuột hoặc chạm từng hạng ghế để làm nổi bật đúng vị trí trên sơ đồ 2D vector
                  sắc nét. Chạm sơ đồ để phóng to xem từng số ghế.
                </p>
              </div>

              <div className="mmv30-tiers-grid">
                {/* Left: Official Infinite-Resolution Vector 2D Stage & Seating Map */}
                <div className="mmv30-seat-plate">
                  <MomangOfficial2DMapSvg
                    referenceShow={activeSeatRefShow}
                    activeTier={activeTier}
                    className="mmv30-seat-map-img"
                    onClick={openImageLightbox}
                  />
                  <div className="mmv30-plate-foot">
                    <span>
                      {activeTier
                        ? `Đang làm nổi bật hạng ${activeTier} · Chạm sơ đồ để phóng to`
                        : 'Sơ đồ 2D chuẩn 869 vị trí thật Mơ Màng Show Tam Đảo'}
                    </span>
                    <button type="button" className="mmv30-plate-zoom" onClick={openImageLightbox}>
                      Phóng to &amp; Chọn ghế
                    </button>
                  </div>
                </div>

                {/* Right: 4 Editorial Vertical Tier Cards + 2D/3D CTAs */}
                <div>
                  <div className="mmv30-tiers-side-head">
                    <div>
                      <h3>Giá vé tham khảo theo hạng ghế</h3>
                      <p>Đều đã bao gồm 01 đồ uống đi kèm theo từng ghế.</p>
                    </div>
                    <div className="mmv30-tier-mode-toggle" role="group" aria-label="Loại bảng giá">
                      <button
                        type="button"
                        className={`mmv30-tier-mode-btn${tierPriceMode === 'special' ? ' is-active' : ''}`}
                        onClick={() => {
                          setTierPriceMode('special');
                          setHoveredTier(null);
                          setLockedTier(null);
                        }}
                      >
                        Show Đặc Biệt
                      </button>
                      <button
                        type="button"
                        className={`mmv30-tier-mode-btn${tierPriceMode === 'regular' ? ' is-active' : ''}`}
                        onClick={() => {
                          setTierPriceMode('regular');
                          setHoveredTier(null);
                          setLockedTier(null);
                        }}
                      >
                        Show Thường Ngày
                      </button>
                    </div>
                  </div>

                  <div className="mmv30-tier-list">
                    {visibleTierSummaries.map((t) => {
                      const isActive = activeTier === t.tier;
                      const displayPrice =
                        (tierPriceMode === 'special' ? t.specialPriceVnd : t.regularPriceVnd) ?? 0;
                      const displaySeatCount =
                        tierPriceMode === 'special' ? t.specialSeatCount : t.regularSeatCount;
                      return (
                        <button
                          key={t.tier}
                          type="button"
                          className={`mmv30-tier-card${isActive ? ' is-active' : ''}`}
                          style={{ ['--tier-accent' as string]: t.colorHex }}
                          onMouseEnter={() => setHoveredTier(t.tier)}
                          onMouseLeave={() => setHoveredTier(null)}
                          onFocus={() => setHoveredTier(t.tier)}
                          onBlur={() => setHoveredTier(null)}
                          onClick={() => setLockedTier((prev) => (prev === t.tier ? null : t.tier))}
                        >
                          <span className="mmv30-tier-bar" aria-hidden="true" />
                          <div>
                            <div className="mmv30-tier-info-top">
                              <strong>{t.name}</strong>
                              <span>{t.poeticTag}</span>
                            </div>
                            <p className="mmv30-tier-desc">{t.description}</p>
                          </div>
                          <div className="mmv30-tier-price-col">
                            <small>từ</small>
                            <strong>{formatVndK(displayPrice)}</strong>
                            <em>{displaySeatCount} ghế</em>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mmv30-tiers-cta">
                <a
                  href="/"
                  className="mmv30-btn mmv30-btn-ivory"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpen2D3D();
                  }}
                >
                  Chọn ghế 2D / 3D →
                </a>
                <button
                  type="button"
                  className="mmv30-btn mmv30-btn-glass"
                  onClick={openLiveSeatModal}
                >
                  Chọn ghế trực tiếp trên sơ đồ 2D
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* LIGHT CREAM EDITORIAL INTERLUDE (#F4EEE3) — HOSPITALITY + FLOATING DARK DOOR */}
        <section id="services" className="mmv30-cream-band">
          <div className="mmv30-shell">
            <div className="mmv30-cream-head">
              <p className="mmv30-cream-kicker">{cms.creamBand.kicker}</p>
              <h2>{cms.creamBand.heading}</h2>
              <p>{cms.creamBand.description}</p>
            </div>
          </div>

          {/* Full-Bleed Dual-Row Opposite-Direction Editorial Infinite Marquee (60fps GPU) */}
          <div
            className="mmv30-marquee-gallery"
            role="region"
            aria-label="Khoảnh khắc Mơ Màng Show, Tiệm Nướng và Mơ Màng House Tam Đảo"
          >
            <div className="mmv30-marquee-row is-top">
              <div className="mmv30-marquee-track is-left">
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    className="mmv30-marquee-set"
                    aria-hidden={dupIdx === 1 ? 'true' : undefined}
                  >
                    {cms.creamBand.marqueeTop.map((photo, idx) => (
                      <figure
                        key={`top-${dupIdx}-${idx}`}
                        className={`mmv30-marquee-card is-${photo.variant}`}
                      >
                        <img
                          src={photo.src}
                          alt={dupIdx === 0 ? photo.alt : ''}
                          decoding="async"
                          fetchPriority="low"
                          draggable={false}
                          style={
                            photo.objectPosition
                              ? { objectPosition: photo.objectPosition }
                              : undefined
                          }
                        />
                      </figure>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="mmv30-marquee-row is-bottom">
              <div className="mmv30-marquee-track is-right">
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    className="mmv30-marquee-set"
                    aria-hidden={dupIdx === 1 ? 'true' : undefined}
                  >
                    {cms.creamBand.marqueeBottom.map((photo, idx) => (
                      <figure
                        key={`bot-${dupIdx}-${idx}`}
                        className={`mmv30-marquee-card is-${photo.variant}`}
                      >
                        <img
                          src={photo.src}
                          alt={dupIdx === 0 ? photo.alt : ''}
                          decoding="async"
                          fetchPriority="low"
                          draggable={false}
                          style={
                            photo.objectPosition
                              ? { objectPosition: photo.objectPosition }
                              : undefined
                          }
                        />
                      </figure>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mmv30-shell">
            {/* Two Luxury Hospitality Cards with Crisp HD Featured Photos */}
            <div className="mmv30-hospitality-grid">
              <article id="tiem-nuong" className="mmv30-hosp-card">
                <figure className="mmv30-hosp-media">
                  <img
                    src={cms.tiemNuong.image}
                    alt={cms.tiemNuong.imageAlt}
                    loading="lazy"
                  />
                </figure>
                <div className="mmv30-hosp-body">
                  <p className="mmv30-hosp-kicker">{cms.tiemNuong.kicker}</p>
                  <h3>
                    {cms.tiemNuong.titlePrefix} <em>{cms.tiemNuong.titleAccent}</em>
                  </h3>
                  <p>{cms.tiemNuong.description}</p>
                  <div className="mmv30-hosp-meta">
                    <span>{cms.tiemNuong.meta1}</span>
                    <span>·</span>
                    <span>{cms.tiemNuong.meta2}</span>
                  </div>
                  <div className="mmv30-hosp-actions">
                    <a href={toTelHref(cms.tiemNuong.phone)} className="mmv30-btn mmv30-btn-dark">
                      {cms.tiemNuong.ctaLabel}
                    </a>
                    <a href={toTelHref(cms.tiemNuong.phone)} className="mmv30-hosp-phone">
                      {cms.tiemNuong.phone}
                    </a>
                  </div>
                </div>
              </article>

              <article id="mo-mang-house" className="mmv30-hosp-card">
                <figure className="mmv30-hosp-media">
                  <img
                    src={cms.moMangHouse.image}
                    alt={cms.moMangHouse.imageAlt}
                    loading="lazy"
                  />
                </figure>
                <div className="mmv30-hosp-body">
                  <p className="mmv30-hosp-kicker">{cms.moMangHouse.kicker}</p>
                  <h3>
                    {cms.moMangHouse.titlePrefix} <em>{cms.moMangHouse.titleAccent}</em>
                  </h3>
                  <p>{cms.moMangHouse.description}</p>
                  <div className="mmv30-hosp-meta">
                    <span>{cms.moMangHouse.meta1}</span>
                    <span>·</span>
                    <span>{cms.moMangHouse.meta2}</span>
                  </div>
                  <div className="mmv30-hosp-actions">
                    <a href={toTelHref(cms.moMangHouse.phone)} className="mmv30-btn mmv30-btn-dark">
                      {cms.moMangHouse.ctaLabel}
                    </a>
                    <a href={toTelHref(cms.moMangHouse.phone)} className="mmv30-hosp-phone">
                      {cms.moMangHouse.phone}
                    </a>
                  </div>
                </div>
              </article>
            </div>

            {/* FLOATING DARK EDITORIAL CARD ON CREAM PAPER ("4 khoảnh khắc trên mây.") */}
            <div id="experience" className="mmv30-door-card">
              <div className="mmv30-door-copy">
                <p className="mmv30-kicker-accent">{cms.moments.kicker}</p>
                <h2>{cms.moments.heading}</h2>
                <a
                  href="/"
                  className="mmv30-btn mmv30-btn-ivory"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpen2D3D();
                  }}
                >
                  {cms.moments.ctaLabel}
                </a>
              </div>

              <div className="mmv30-door-cards">
                {cms.moments.cards.map((card, cardIdx) => (
                  <div key={cardIdx} className="mmv30-moment-card">
                    <img src={card.image} alt={card.imageAlt} loading="lazy" />
                    <div className="mmv30-moment-body">
                      <span className="mmv30-moment-tag">{card.tag}</span>
                      <ul className="mmv30-moment-list">
                        {card.items.map((it, itemIdx) => (
                          <li key={itemIdx}>
                            <span className="mmv30-moment-dot" style={{ background: it.color || '#F8C8A8' }} />
                            <span>{it.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: GHÉ THĂM TAM ĐẢO + TIMELINE BUỔI TỐI */}
        <section id="visit" className="mmv30-visit">
          <div className="mmv30-shell">
            <div className="mmv30-visit-grid">
              <div className="mmv30-visit-photo">
                <img
                  src={cms.visit.image}
                  alt="Không gian đêm nhạc lung linh ánh đèn giữa rừng thông Mơ Màng Show Tam Đảo"
                  loading="lazy"
                />
                <div className="mmv30-visit-photo-copy">
                  <p className="mmv30-kicker-accent">{cms.visit.kicker}</p>
                  <h2>{cms.visit.heading}</h2>
                  <address>{cms.visit.address}</address>
                  <div className="mmv30-visit-btns">
                    <a
                      href={cms.visit.mapsUrl || MAPS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mmv30-btn mmv30-btn-amber"
                    >
                      Chỉ đường
                    </a>
                    <a href={toTelHref(cms.visit.hotline)} className="mmv30-btn mmv30-btn-glass">
                      Gọi {cms.visit.hotline}
                    </a>
                    <a
                      href="/"
                      className="mmv30-btn mmv30-btn-glass"
                      onClick={handleBookNearest}
                    >
                      Chọn ghế
                    </a>
                  </div>
                </div>
              </div>

              <div className="mmv30-timeline-side">
                <h3>{cms.visit.timelineHeading}</h3>
                <div className="mmv30-timeline">
                  {cms.visit.timelineSteps.map((step, idx) => (
                    <div key={`${step.time}-${idx}`} className="mmv30-tl-item">
                      <span className="mmv30-tl-time">{step.time}</span>
                      <div className="mmv30-tl-axis" aria-hidden="true">
                        <span className="mmv30-tl-dot" style={{ background: step.color || '#F8C8A8' }} />
                        <span className="mmv30-tl-line" />
                      </div>
                      <div className="mmv30-tl-body">
                        <strong>{step.title}</strong>
                        <p>{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mmv30-tip-box">{cms.visit.tipText}</div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: FAQ ĐÁNH SỐ MÀU */}
        <section id="faq" className="mmv30-faq">
          <div className="mmv30-shell">
            <div className="mmv30-faq-grid">
              <div className="mmv30-faq-intro">
                <p className="mmv30-kicker-accent">{cms.faq.kicker}</p>
                <h2>{cms.faq.heading}</h2>
                <p>{cms.faq.description}</p>
                <div className="mmv30-faq-help-card">
                  <p>{cms.faq.helpText}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <a href={toTelHref(cms.footer.hotline)} className="mmv30-btn mmv30-btn-amber" style={{ minHeight: 40, padding: '8px 18px', fontSize: 12.5 }}>
                      Gọi {cms.footer.hotline}
                    </a>
                    <a
                      href="/?view=my-tickets"
                      className="mmv30-btn mmv30-btn-glass"
                      style={{ minHeight: 40, padding: '8px 16px', fontSize: 12.5 }}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenMyTickets();
                      }}
                    >
                      Vé của tôi
                    </a>
                  </div>
                </div>
              </div>

              <div className="mmv30-faq-list">
                {cms.faq.items.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  const num = String(idx + 1).padStart(2, '0');
                  return (
                    <div key={`${item.q}-${idx}`} className={`mmv30-faq-item${isOpen ? ' is-open' : ''}`}>
                      <button
                        type="button"
                        className="mmv30-faq-btn"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      >
                        <span
                          className="mmv30-faq-num"
                          style={{ color: FAQ_COLORS[idx % FAQ_COLORS.length] }}
                        >
                          {num}
                        </span>
                        <span className="mmv30-faq-q">{item.q}</span>
                        <span className="mmv30-faq-plus" aria-hidden="true">
                          +
                        </span>
                      </button>
                      {isOpen && <div className="mmv30-faq-ans">{item.a}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FLAGSHIP LUXURY FOOTER */}
      <footer className="mmv30-footer">
        <div className="mmv30-shell">
          {/* Top Signature Editorial CTA Banner */}
          <div className="mmv30-ft-banner">
            <div className="mmv30-ft-banner-left">
              <img
                src="/images/brand/logo-momang.webp"
                alt="Mơ Màng Show Tam Đảo"
                className="mmv30-ft-banner-logo"
                loading="lazy"
              />
              <div className="mmv30-ft-banner-copy">
                <p className="mmv30-footer-quote">{cms.footer.quote}</p>
                <span className="mmv30-ft-banner-sub">{cms.footer.subAddress}</span>
              </div>
            </div>
            <div className="mmv30-ft-banner-actions">
              <a
                href={nearestShow ? `/${encodeURIComponent(nearestShow.slug)}` : '/'}
                className="mmv30-btn mmv30-btn-ivory"
                onClick={handleBookNearest}
              >
                Đặt chỗ show gần nhất
              </a>
              <a
                href="/"
                className="mmv30-btn mmv30-btn-glass"
                onClick={(e) => {
                  e.preventDefault();
                  onOpen2D3D();
                }}
              >
                Khám phá 3D 360°
              </a>
            </div>
          </div>

          {/* 4-Column Structured Venue & Hospitality Grid */}
          <div className="mmv30-ft-grid">
            {/* Col 1: Official Brand & Story */}
            <div className="mmv30-ft-col-brand">
              <div className="mmv30-ft-brand-lockup">
                <img
                  src="/landing-v30/momang-script-white.webp?v=3"
                  alt="Mơ Màng Show"
                  className="mmv30-ft-brand-script"
                  loading="lazy"
                />
                <span className="mmv30-ft-brand-tag">{cms.footer.brandTag}</span>
              </div>
              <p className="mmv30-ft-desc">{cms.footer.brandDesc}</p>
              <div className="mmv30-ft-quick-links">
                <a
                  href={cms.visit.mapsUrl || MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mmv30-ft-chip"
                >
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z" />
                    <circle cx="12" cy="9.5" r="2.5" />
                  </svg>
                  Google Maps
                </a>
                <a href={toTelHref(cms.footer.hotline)} className="mmv30-ft-chip">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z" />
                  </svg>
                  {cms.footer.hotline}
                </a>
              </div>
              <MomangSocialLinks overrides={cms.footer.socials} />
            </div>

            {/* Col 2: Navigation */}
            <div className="mmv30-ft-col mmv30-ft-col-nav">
              <h3>Khám phá</h3>
              <ul className="mmv30-ft-nav">
                <li>
                  <a href="#shows" onClick={(e) => { e.preventDefault(); scrollTo('shows'); }}>
                    Lịch diễn sắp tới
                  </a>
                </li>
                <li>
                  <a href="#seats" onClick={(e) => { e.preventDefault(); scrollTo('seats'); }}>
                    Hạng ghế &amp; 869 vị trí
                  </a>
                </li>
                <li>
                  <a href="/" onClick={(e) => { e.preventDefault(); onOpen2D3D(); }}>
                    Sân khấu 3D 360°
                  </a>
                </li>
                <li>
                  <a href="#tiem-nuong" onClick={(e) => { e.preventDefault(); scrollTo('tiem-nuong'); }}>
                    Tiệm Nướng Mơ Màng
                  </a>
                </li>
                <li>
                  <a href="#mo-mang-house" onClick={(e) => { e.preventDefault(); scrollTo('mo-mang-house'); }}>
                    Mơ Màng House
                  </a>
                </li>
                <li>
                  <a href="#experience" onClick={(e) => { e.preventDefault(); scrollTo('experience'); }}>
                    Một đêm trên mây
                  </a>
                </li>
                <li>
                  <a href="#faq" onClick={(e) => { e.preventDefault(); scrollTo('faq'); }}>
                    Câu hỏi thường gặp
                  </a>
                </li>
                {onOpenBlog && (
                  <li>
                    <a
                      href="/blog"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenBlog();
                      }}
                    >
                      Blog
                    </a>
                  </li>
                )}
                {onOpenPolicy && (
                  <li>
                    <a
                      href="/chinh-sach"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenPolicy();
                      }}
                    >
                      Điều khoản và chính sách
                    </a>
                  </li>
                )}
                {onOpenRules && (
                  <li>
                    <a
                      href="/quy-dinh-tham-gia-show"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenRules();
                      }}
                    >
                      Quy định tham gia show
                    </a>
                  </li>
                )}
                {onOpenSellerPortal && (
                  <li>
                    <a
                      href="/?seller=1"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenSellerPortal();
                      }}
                    >
                      Cổng Sale / CTV &amp; Đại lý
                    </a>
                  </li>
                )}
              </ul>
            </div>

            {/* Col 3: Opening Hours & Address */}
            <div className="mmv30-ft-col mmv30-ft-col-hours">
              <h3>Giờ đón khách</h3>
              <dl className="mmv30-ft-hours">
                {cms.footer.hours.map((h, i) => (
                  <div key={i}>
                    <dt>{h.label}</dt>
                    <dd>{h.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mmv30-ft-address">{cms.footer.fullAddressNote}</p>
            </div>

            {/* Col 4: Direct Support & E-Ticket Card */}
            <div className="mmv30-ft-support-card">
              <span className="mmv30-ft-support-kicker">ĐẶT VÉ · TIỆM NƯỚNG · LƯU TRÚ</span>
              <a href={toTelHref(cms.footer.hotline)} className="mmv30-ft-hotline">
                {cms.footer.hotline}
              </a>
              <p className="mmv30-ft-support-row">
                Hỗ trợ đặt chỗ show, bàn Tiệm Nướng &amp; Mơ Màng House
              </p>
              <div className="mmv30-ft-divider" aria-hidden="true" />
              <p className="mmv30-ft-trust-note">
                Thanh toán <strong>PayOS · VietQR 24/7</strong> — phát hành vé QR độc lập kèm vé
                nước gửi ngay qua email.
              </p>
              <a
                href="/?view=my-tickets"
                className="mmv30-ft-ticket-btn"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenMyTickets();
                }}
              >
                Xem vé của tôi →
              </a>
            </div>
          </div>

          {/* Bottom Legal & Trust Strip */}
          <div className="mmv30-footer-bottom">
            <div className="mmv30-ft-legal-left">
              <span>© 2026 Mơ Màng Coffee &amp; Show · Tam Đảo</span>
              {onOpenPolicy && (
                <a
                  href="/chinh-sach"
                  className="mmv30-ft-policy-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPolicy();
                  }}
                >
                  Điều khoản và chính sách
                </a>
              )}
              {onOpenRules && (
                <a
                  href="/quy-dinh-tham-gia-show"
                  className="mmv30-ft-policy-link"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenRules();
                  }}
                >
                  Quy định tham gia show
                </a>
              )}
            </div>
            <span className="mmv30-ft-meta-badges">
              869 vị trí thật · Góc nhìn 3D 360° · Vé điện tử QR chính thức
            </span>
            <button
              type="button"
              className="mmv30-back-top"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Về đầu trang ↑
            </button>
          </div>
        </div>
      </footer>

      {/* MOBILE STICKY BOTTOM BAR */}
      <div className={`mmv30-mobile-bar${mobileBarVisible ? ' is-visible' : ''}`}>
        <span>Chọn chỗ ngồi trên mây</span>
        <a
          href="/"
          className="mmv30-btn mmv30-btn-ivory"
          onClick={(e) => {
            e.preventDefault();
            onOpenBooking();
          }}
        >
          Chọn ghế ngay
        </a>
      </div>

      {/* REFERENCE HIGH-RES SEAT MAP IMAGE ZOOM LIGHTBOX */}
      <dialog
        ref={dialogRef}
        id="mmv30-seat-lightbox"
        className="mmv30-lightbox"
        onCancel={(e) => {
          e.preventDefault();
          closeImageLightbox();
        }}
      >
        <div className="mmv30-lb-head">
          <strong className="mmv30-lb-title">Sơ đồ chi tiết 869 ghế Mơ Màng Show</strong>
          <div className="mmv30-lb-controls">
            <button
              type="button"
              className="mmv30-lb-pill"
              aria-label="Thu nhỏ sơ đồ"
              onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.5) * 10) / 10))}
            >
              −
            </button>
            <button
              type="button"
              className="mmv30-lb-pill"
              title="Đặt lại 100%"
              onClick={() => setZoom(1)}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="mmv30-lb-pill"
              aria-label="Phóng to sơ đồ"
              onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.5) * 10) / 10))}
            >
              +
            </button>
            <button
              type="button"
              className="mmv30-lb-pill mmv30-lb-pill-cta"
              onClick={() => {
                if (dialogRef.current?.open) dialogRef.current.close();
                closeImageLightbox();
                document.documentElement.classList.remove('mmv30-lock-scroll');
                onOpenSchedule();
              }}
            >
              Chọn ghế &amp; Đặt vé →
            </button>
            <button type="button" className="mmv30-lb-pill" onClick={closeImageLightbox}>
              Đóng ✕
            </button>
          </div>
        </div>
        <div className={`mmv30-lb-body${zoom > 1 ? ' is-zoomed' : ''}`}>
          <MomangOfficial2DMapSvg
            referenceShow={activeSeatRefShow}
            activeTier={activeTier}
            className="mmv30-lb-svg"
            style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: zoom === 1 ? '100%' : 'none' }}
          />
        </div>
      </dialog>

      {/* LIVE INTERACTIVE 869-SEAT BOOKING MODAL (SELECT SEATS & BUY DIRECTLY!) */}
      <MomangLiveSeatModal
        open={liveSeatModalOpen}
        initialShowId={nearestShow?.id ?? null}
        onClose={closeLiveSeatModal}
        onOpenIn3D={(show) => {
          closeLiveSeatModal();
          onSelectShow(show);
        }}
      />
    </div>
  );
}
