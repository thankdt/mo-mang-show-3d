import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent } from '@/types/venue';
import { adaptLiveShowsForLanding, type LandingShowItem } from './showAdapter';

// Exact V29 CSS cascade order — strictly scoped inside .mmv29 / html.mmv29-active
import './styles/01-style.css';
import './styles/02-motion.css';
import './styles/03-ux.css';
import './styles/04-refinement.css';

export interface MomangLandingV29Props {
  /** Skip opening animation when returning via Browser Back from booking/3D in the same tab */
  skipIntroInitially?: boolean;
  /** Open the existing production booking entrypoint (Desktop show selector / Mobile show picker) */
  onOpenBooking: () => void;
  /** Open the existing booking flow directly for a real show (with real show.id & slug) */
  onSelectShow: (show: ShowEvent) => void;
  /** Open the existing 2D/3D seat selection flow */
  onOpen2D3D: () => void;
  /** Open the existing ticket lookup view ("Vé của tôi") */
  onOpenMyTickets: () => void;
  /** Open the existing full schedule view */
  onOpenSchedule: () => void;
}

type TierKey = 'all' | 'vvip' | 'vip' | 'standard' | 'economy';
type KindFilter = 'all' | 'special' | 'regular';
type MobileActionKey = 'ticket' | 'grill' | 'house';

interface TierHighlightMeta {
  box?: [number, number, number, number];
  c?: string;
  note: string;
}

const TIERS: Record<TierKey, TierHighlightMeta> = {
  all: { note: 'Chọn hạng ghế để làm nổi bật cụm vị trí minh họa.' },
  vvip: {
    box: [44.7, 55.6, 36.1, 7.4],
    c: '#e5a0be',
    note: 'VVIP · Minh họa khu A1/A2, ngay trước sân khấu.',
  },
  vip: {
    box: [16.5, 38.8, 25.8, 8],
    c: '#e58e74',
    note: 'VIP · Minh họa cụm ghế A3/A4.',
  },
  standard: {
    box: [11.8, 34.7, 4.6, 21.9],
    c: '#91b1ce',
    note: 'Standard · Minh họa cụm ghế A6.',
  },
  economy: {
    box: [29.7, 93.9, 56.9, 3.1],
    c: '#f2c278',
    note: 'Economy · Minh họa dãy E5.',
  },
};

const PHOTOS = [
  {
    src: '/landing-v29/venue-overview.webp',
    title: 'Toàn cảnh sân khấu',
    alt: 'Toàn cảnh Mơ Màng Show',
  },
  {
    src: '/landing-v29/venue-audience.webp',
    title: 'Góc nhìn khán giả',
    alt: 'Khán giả nhìn xuống sân khấu',
  },
  {
    src: '/landing-v29/venue-stage.webp',
    title: 'Từ sân khấu',
    alt: 'Nghệ sĩ và khán giả',
  },
  {
    src: '/landing-v29/seat-plan.svg',
    title: 'Sơ đồ ghế Mơ Màng Show',
    alt: 'Sơ đồ minh họa các khu và số ghế',
  },
] as const;

const MOBILE_ACTIONS: Record<
  MobileActionKey,
  { label: string; text: string; telHref?: string }
> = {
  ticket: { label: 'Chọn chỗ ngồi của bạn', text: 'Đặt vé ngay' },
  grill: { label: 'Tiệm Nướng Mơ Màng', text: 'Gọi đặt bàn', telHref: 'tel:0814886655' },
  house: { label: 'Mơ Màng House', text: 'Gọi đặt phòng', telHref: 'tel:0963310889' },
};

const INITIAL_UNFILTERED_SHOW_LIMIT = 10;

function computeShouldRunIntro(skipIntroInitially: boolean): boolean {
  if (skipIntroInitially || typeof window === 'undefined') return false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hash = window.location.hash;
  return (!hash || hash === '#home') && !reduced;
}

export function MomangLandingV29({
  skipIntroInitially = false,
  onOpenBooking,
  onSelectShow,
  onOpen2D3D,
  onOpenMyTickets,
  onOpenSchedule,
}: MomangLandingV29Props) {
  const shows = useVenueStore((s) => s.shows);
  const { items: allShows, dateOptions, upcomingItems, referenceDateLabel } = useMemo(
    () => adaptLiveShowsForLanding(shows),
    [shows],
  );

  // Intro state machine (mirrors V29 index.html + site.js 1:1)
  const initialIntro = useMemo(
    () => computeShouldRunIntro(skipIntroInitially),
    [skipIntroInitially],
  );
  const [introActive, setIntroActive] = useState(initialIntro);
  const [introExit, setIntroExit] = useState(false);
  const [introRelease, setIntroRelease] = useState(!initialIntro);
  const [introSkipped, setIntroSkipped] = useState(!initialIntro);
  const [introFinished, setIntroFinished] = useState(!initialIntro);

  // Header & menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeNavHash, setActiveNavHash] = useState<string>('');

  // Schedule filters
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [showAllUnfiltered, setShowAllUnfiltered] = useState(false);

  // Upcoming bulletin rotation
  const [upcomingOrder, setUpcomingOrder] = useState<string[]>([]);
  const [schedulePaused, setSchedulePaused] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        window.matchMedia('(max-width:700px)').matches
      : false,
  );
  const [isMobileRows, setIsMobileRows] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width:700px)').matches : false,
  );

  // Seat tier highlight illustration
  const [chosenTier, setChosenTier] = useState<TierKey>('all');
  const [previewTier, setPreviewTier] = useState<TierKey | null>(null);

  // Mobile sticky bar
  const [mobileBarVisible, setMobileBarVisible] = useState(false);
  const [mobileActionKey, setMobileActionKey] = useState<MobileActionKey>('ticket');

  // Lightbox modal state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [isAlbumMode, setIsAlbumMode] = useState(true);
  const [useOriginalSeatMap, setUseOriginalSeatMap] = useState(false);
  const [seatZoom, setSeatZoom] = useState(1);

  // DOM refs (strictly scoped to landing subtree)
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const scrollMeterRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const heroSunRef = useRef<HTMLDivElement>(null);
  const sunCanvasRef = useRef<HTMLCanvasElement>(null);
  const heroActionsRef = useRef<HTMLDivElement>(null);
  const experienceRef = useRef<HTMLElement>(null);
  const journeyRef = useRef<HTMLDivElement>(null);
  const upcomingPanelRef = useRef<HTMLElement>(null);
  const upcomingRailRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lightboxMediaRef = useRef<HTMLDivElement>(null);
  const lightboxImgRef = useRef<HTMLImageElement>(null);
  const lightboxCloseBtnRef = useRef<HTMLButtonElement>(null);
  const lightboxOpenerRef = useRef<HTMLElement | null>(null);
  const touchStartXRef = useRef(0);

  // Keep refs to intro flags so animation/scroll handlers never read stale closures
  const introStateRef = useRef({ active: introActive, release: introRelease });
  introStateRef.current = { active: introActive, release: introRelease };

  // Sync root HTML & body classes strictly while landing is mounted, and clean 100% on unmount!
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevTitle = document.title;

    html.classList.add('mmv29-active');
    body.classList.add('mmv29-active');
    document.title = 'Mơ Màng Show — Đêm nhạc trên mây';

    // Remove the temporary boot class set by index.html inline script if present
    html.classList.remove('mmv29-boot');

    return () => {
      html.classList.remove(
        'mmv29-active',
        'mmv29-intro-active',
        'mmv29-intro-release',
        'mmv29-intro-exit',
        'mmv29-intro-skipped',
      );
      body.classList.remove(
        'mmv29-active',
        'mmv29-intro-active',
        'mmv29-modal-open',
        'mmv29-mobile-action-active',
      );
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'auto';
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      document.title = prevTitle;
    };
  }, []);

  // Mirror intro classes on <html> so html.mmv29-active selectors work identically to V29
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    html.classList.toggle('mmv29-intro-active', introActive);
    body.classList.toggle('mmv29-intro-active', introActive);
    html.classList.toggle('mmv29-intro-exit', introExit);
    html.classList.toggle('mmv29-intro-release', introRelease);
    html.classList.toggle('mmv29-intro-skipped', introSkipped);
  }, [introActive, introExit, introRelease, introSkipped]);

  // Mirror mobile action bar & modal body classes
  useEffect(() => {
    document.body.classList.toggle('mmv29-mobile-action-active', mobileBarVisible);
  }, [mobileBarVisible]);

  useEffect(() => {
    document.body.classList.toggle('mmv29-modal-open', lightboxOpen);
  }, [lightboxOpen]);

  // Intro opening choreography (exact 2550ms hold -> 330ms exit -> 1420ms transition + 6500ms failsafe)
  const releaseTimersRef = useRef<{
    release?: number;
    exit?: number;
    finish?: number;
    failsafe?: number;
  }>({});

  const finishIntro = useCallback(() => {
    setIntroActive(false);
    setIntroExit(false);
    setIntroFinished(true);
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'auto';
    }
  }, []);

  const triggerReleaseIntro = useCallback(
    (immediate = false) => {
      const timers = releaseTimersRef.current;
      if (timers.release) window.clearTimeout(timers.release);
      if (timers.exit) window.clearTimeout(timers.exit);
      if (timers.finish) window.clearTimeout(timers.finish);
      if (timers.failsafe) window.clearTimeout(timers.failsafe);

      if (immediate) {
        setIntroRelease(true);
        setIntroSkipped(true);
        finishIntro();
        return;
      }

      setIntroExit(true);
      timers.exit = window.setTimeout(() => {
        setIntroRelease(true);
        timers.finish = window.setTimeout(finishIntro, 1420);
      }, 330);
    },
    [finishIntro],
  );

  useEffect(() => {
    if (!initialIntro) {
      setIntroRelease(true);
      setIntroSkipped(true);
      setIntroFinished(true);
      return;
    }

    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const resetScroll = () => {
      if (introStateRef.current.active && !introStateRef.current.release) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      }
    };
    resetScroll();
    window.addEventListener('pageshow', resetScroll, { once: true });

    const timers = releaseTimersRef.current;
    timers.release = window.setTimeout(() => triggerReleaseIntro(false), 2550);
    timers.failsafe = window.setTimeout(() => triggerReleaseIntro(true), 6500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && introStateRef.current.active) {
        triggerReleaseIntro(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('pageshow', resetScroll);
      document.removeEventListener('keydown', onKeyDown);
      if (timers.release) window.clearTimeout(timers.release);
      if (timers.exit) window.clearTimeout(timers.exit);
      if (timers.finish) window.clearTimeout(timers.finish);
      if (timers.failsafe) window.clearTimeout(timers.failsafe);
    };
  }, [initialIntro, triggerReleaseIntro]);

  // Exact V29 Travelling Quartz Waveform Canvas (visual only, 1024x360, pauses offscreen & cleans up RAF)
  useEffect(() => {
    const sunMark = sunCanvasRef.current;
    if (!sunMark) return;
    const ctx = sunMark.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const TAU = 2 * Math.PI;
    const ease = (x: number) => {
      const p = Math.max(0, Math.min(1, x));
      return p * p * (3 - 2 * p);
    };

    let seconds = 0;
    let previous: number | null = null;
    let frame = 0;
    let visible = true;
    let energy = 0;

    const W = 1024;
    const H = 360;
    sunMark.width = W;
    sunMark.height = H;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const quartz = ctx.createLinearGradient(0, 0, W, 0);
    quartz.addColorStop(0, 'rgba(255,250,240,.57)');
    quartz.addColorStop(0.14, 'rgba(255,254,249,.91)');
    quartz.addColorStop(0.5, 'rgba(255,255,255,.98)');
    quartz.addColorStop(0.86, 'rgba(255,254,249,.91)');
    quartz.addColorStop(1, 'rgba(255,250,240,.57)');
    ctx.strokeStyle = quartz;
    ctx.lineWidth = W * 0.0056;

    const draw = (t: number, level: number) => {
      const opening = introStateRef.current.active && !introStateRef.current.release;
      energy += (level * (opening ? 1 : 0.92) - energy) * 0.085;
      const emergence = reduced ? 1 : ease((t - 0.16) / 0.6);
      const beat = 0.91 + 0.09 * Math.sin(TAU * 0.42 * t - 0.8);
      const power = 0.139 * energy * beat;
      const curve = (u: number) => {
        const envelope =
          Math.pow(Math.max(0, Math.sin(Math.PI * u)), 1.48) *
          Math.exp(-Math.pow((u - 0.5) / 0.4, 2));
        const carrier = Math.sin(TAU * (8.2 * u - 1.32 * t + 0.11 * u * u));
        const ripple = 0.07 * Math.sin(TAU * (12.4 * u - 1.99 * t) + 0.48);
        const travellingPulse = 0.94 + 0.06 * Math.sin(TAU * (1.0 * u - 0.42 * t) + 0.5);
        return 0.5 + power * envelope * travellingPulse * (carrier + ripple);
      };
      const xStart = ((1 - emergence) * W) / 2;
      const xEnd = W - xStart;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = emergence;
      ctx.beginPath();
      const samples = 384;
      for (let i = 0; i <= samples; i += 1) {
        const u = (xStart + ((xEnd - xStart) * i) / samples) / W;
        const x = u * W;
        const y = curve(u) * H;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const pause = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      previous = null;
    };

    const loop = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) {
        previous = null;
        return;
      }
      if (previous !== null) seconds += Math.min((now - previous) / 1000, 0.075);
      previous = now;
      const level = ease((seconds - 0.16) / 0.65);
      draw(seconds, level);
      frame = window.requestAnimationFrame(loop);
    };

    const resume = () => {
      if (!reduced && visible && !document.hidden && !frame) {
        previous = null;
        frame = window.requestAnimationFrame(loop);
      }
    };

    let io: IntersectionObserver | null = null;
    const onVis = () => {
      if (document.hidden) pause();
      else resume();
    };

    if (reduced) {
      energy = 0.86;
      draw(0.82, 1);
    } else {
      draw(0, 0);
      resume();
      document.addEventListener('visibilitychange', onVis);
      if ('IntersectionObserver' in window && heroSunRef.current) {
        io = new IntersectionObserver(
          ([entry]) => {
            visible = Boolean(entry?.isIntersecting);
            if (visible) resume();
            else pause();
          },
          { threshold: 0 },
        );
        io.observe(heroSunRef.current);
      }
    }

    return () => {
      pause();
      document.removeEventListener('visibilitychange', onVis);
      io?.disconnect();
    };
  }, []);

  // Scroll parallax + scroll meter + journey progress + contextual mobile bar
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tick = false;
    let rafId = 0;
    const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x));

    const updateOnScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 28);

      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollMeterRef.current) {
        scrollMeterRef.current.style.width = `${total > 0 ? Math.min(100, (100 * y) / total) : 0}%`;
      }

      const hero = heroRef.current;
      if (!reduced && hero && y < hero.offsetHeight * 1.4) {
        const p = clamp(y / Math.max(hero.offsetHeight, 1));
        hero.style.setProperty('--sun-y', `${Math.min(y * 0.18, 160)}px`);
        hero.style.setProperty('--mountain-y', `${Math.min(y * 0.055, 65)}px`);
        hero.style.setProperty('--mist-x', `${Math.min(y * 0.12, 110)}px`);
        hero.style.setProperty('--night-alpha', String(p * 0.75));
        hero.style.setProperty('--hero-content-y', `${Math.min(y * 0.075, 70)}px`);
      }

      const journey = journeyRef.current;
      const experience = experienceRef.current;
      if (!reduced && journey && experience) {
        const r = journey.getBoundingClientRect();
        const j = clamp((window.innerHeight * 0.65 - r.top) / Math.max(r.height * 0.85, 1));
        experience.style.setProperty('--journey-progress', String(j));
        experience.style.setProperty('--journey-glow', String(1 - j * 0.86));
        journey.style.setProperty('--journey-progress', String(j));
      }

      // Contextual mobile sticky CTA bar
      const heroEnd = heroActionsRef.current;
      const showMobileBar =
        window.innerWidth <= 700 &&
        Boolean(heroEnd && heroEnd.getBoundingClientRect().bottom < 70) &&
        !introStateRef.current.active;
      setMobileBarVisible(showMobileBar);
      if (showMobileBar && rootRef.current) {
        const point = Math.min(window.innerHeight * 0.43, 330);
        const serviceNodes = Array.from(
          rootRef.current.querySelectorAll<HTMLElement>('[data-service]'),
        );
        const activeService = serviceNodes.find((card) => {
          const rect = card.getBoundingClientRect();
          return rect.top <= point && rect.bottom >= point;
        });
        const nextKey = (activeService?.dataset.service as MobileActionKey | undefined) || 'ticket';
        setMobileActionKey(nextKey);
      }
    };

    const onScroll = () => {
      if (tick) return;
      tick = true;
      rafId = window.requestAnimationFrame(() => {
        updateOnScroll();
        tick = false;
      });
    };

    const onResize = () => {
      setIsMobileRows(window.matchMedia('(max-width:700px)').matches);
      if (window.innerWidth > 1100) setMenuOpen(false);
      onScroll();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    updateOnScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [introActive]);

  // Menu outside click & Escape close
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Reveal IntersectionObserver (re-observes when filtered show cards change)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('.reveal'));
    if (reduced || !('IntersectionObserver' in window)) {
      nodes.forEach((el) => el.classList.add('visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -15px 0px', threshold: 0.025 },
    );
    nodes.forEach((el) => {
      if (!el.classList.contains('visible')) io.observe(el);
    });
    return () => io.disconnect();
  }, [kindFilter, dateFilter, showAllUnfiltered, allShows.length]);

  // Section active nav highlight observer
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !('IntersectionObserver' in window)) return;
    const sectionIds = ['shows', 'seats', 'experience', 'tiem-nuong', 'mo-mang-house', 'venue', 'visit'];
    const sections = sectionIds
      .map((id) => root.querySelector<HTMLElement>(`#${id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    const visible = new Set<Element>();
    const syncActive = () => {
      const target =
        sections.find((s) => visible.has(s) && window.location.hash === `#${s.id}`) ||
        sections.find((s) => visible.has(s));
      setActiveNavHash(target ? `#${target.id}` : '');
    };
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) visible.add(e.target);
          else visible.delete(e.target);
        });
        syncActive();
      },
      { rootMargin: '-23% 0px -65% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    window.addEventListener('hashchange', syncActive);
    return () => {
      io.disconnect();
      window.removeEventListener('hashchange', syncActive);
    };
  }, []);

  // Keep upcoming rotation list synced with live shows
  useEffect(() => {
    const ids = upcomingItems.map((it) => it.id);
    setUpcomingOrder((prev) => {
      if (prev.length === ids.length && prev.every((id) => ids.includes(id))) {
        return prev;
      }
      return ids;
    });
  }, [upcomingItems]);

  const orderedUpcoming = useMemo(() => {
    const map = new Map(upcomingItems.map((it) => [it.id, it]));
    const resolved = upcomingOrder
      .map((id) => map.get(id))
      .filter((it): it is LandingShowItem => Boolean(it));
    return resolved.length > 0 ? resolved : upcomingItems;
  }, [upcomingItems, upcomingOrder]);

  // Smooth rotating bulletin (exact 3.6s cadence, pause on hover/focus/offscreen/reduced-motion)
  const rotationStateRef = useRef({
    hovered: false,
    focused: false,
    panelVisible: true,
    rotating: false,
    timer: 0 as number | undefined,
  });

  const rotateUpcomingOnce = useCallback(() => {
    const rail = upcomingRailRef.current;
    const state = rotationStateRef.current;
    if (!rail || state.rotating || orderedUpcoming.length <= (isMobileRows ? 3 : 4)) return;
    const first = rail.firstElementChild as HTMLElement | null;
    if (!first) return;

    state.rotating = true;
    const rowHeight = first.getBoundingClientRect().height || 84;
    rail.style.transform = `translateY(-${rowHeight}px)`;

    const finish = () => {
      if (!state.rotating) return;
      state.rotating = false;
      if (state.timer) window.clearTimeout(state.timer);
      rail.style.transition = 'none';
      rail.style.transform = 'translateY(0)';
      setUpcomingOrder((prev) => {
        const base = prev.length > 0 ? prev : upcomingItems.map((i) => i.id);
        if (base.length <= 1) return base;
        return [...base.slice(1), base[0]];
      });
      window.requestAnimationFrame(() => {
        if (upcomingRailRef.current) upcomingRailRef.current.style.transition = '';
      });
    };

    const onEnd = (e: TransitionEvent) => {
      if (e.propertyName === 'transform') {
        rail.removeEventListener('transitionend', onEnd);
        finish();
      }
    };
    rail.addEventListener('transitionend', onEnd);
    state.timer = window.setTimeout(() => {
      rail.removeEventListener('transitionend', onEnd);
      finish();
    }, 800);
  }, [isMobileRows, orderedUpcoming.length, upcomingItems]);

  useEffect(() => {
    const panel = upcomingPanelRef.current;
    if (!panel) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        ([entry]) => {
          rotationStateRef.current.panelVisible = Boolean(entry?.isIntersecting);
        },
        { threshold: 0.2 },
      );
      io.observe(panel);
    }

    const interval = window.setInterval(() => {
      const st = rotationStateRef.current;
      if (
        schedulePaused ||
        st.hovered ||
        st.focused ||
        !st.panelVisible ||
        st.rotating ||
        document.hidden ||
        introStateRef.current.active
      ) {
        return;
      }
      rotateUpcomingOnce();
    }, 3600);

    return () => {
      window.clearInterval(interval);
      if (rotationStateRef.current.timer) window.clearTimeout(rotationStateRef.current.timer);
      rotationStateRef.current.rotating = false;
      io?.disconnect();
    };
  }, [schedulePaused, rotateUpcomingOnce]);

  // Filtered show cards (live shows from API)
  const filteredShows = useMemo(() => {
    return allShows.filter((sh) => {
      if (kindFilter !== 'all' && sh.kind !== kindFilter) return false;
      if (dateFilter !== 'all' && sh.dateIso !== dateFilter) return false;
      return true;
    });
  }, [allShows, kindFilter, dateFilter]);

  const isFiltering = kindFilter !== 'all' || dateFilter !== 'all';
  const displayedShows = useMemo(() => {
    if (isFiltering || showAllUnfiltered || filteredShows.length <= INITIAL_UNFILTERED_SHOW_LIMIT) {
      return filteredShows;
    }
    return filteredShows.slice(0, INITIAL_UNFILTERED_SHOW_LIMIT);
  }, [filteredShows, isFiltering, showAllUnfiltered]);

  // Lightbox zoom calculations (exact V29 math)
  const applyZoomToImg = useCallback(
    (value: number, albumMode: boolean) => {
      const maxZoom = window.innerWidth <= 600 ? 4.5 : 3.5;
      const next = Math.min(maxZoom, Math.max(1, value));
      setSeatZoom(next);
      const media = lightboxMediaRef.current;
      const img = lightboxImgRef.current;
      if (!media || !img) return;
      if (!albumMode) {
        const fit = Math.min(media.clientWidth, (media.clientHeight * 1684) / 1191);
        img.style.width = `${fit * next}px`;
        img.style.maxWidth = 'none';
        img.style.maxHeight = 'none';
        img.style.height = 'auto';
        media.classList.toggle('zoomed', next > 1);
      } else {
        img.removeAttribute('style');
        media.classList.remove('zoomed');
      }
    },
    [],
  );

  const openLightbox = useCallback(
    (idx: number, openerEl?: HTMLElement | null) => {
      const albumMode = idx < 3;
      setPhotoIndex(idx);
      setIsAlbumMode(albumMode);
      setUseOriginalSeatMap(false);
      setSeatZoom(1);
      lightboxOpenerRef.current = openerEl ?? null;
      setLightboxOpen(true);

      const dlg = dialogRef.current;
      if (dlg && !dlg.open) {
        dlg.showModal();
      }
      window.requestAnimationFrame(() => {
        const mobileSeat = !albumMode && window.innerWidth <= 600;
        applyZoomToImg(mobileSeat ? 3 : 1, albumMode);
        const media = lightboxMediaRef.current;
        if (media) {
          media.scrollTo(
            mobileSeat ? Math.max(0, (media.scrollWidth - media.clientWidth) / 2) : 0,
            0,
          );
        }
        lightboxCloseBtnRef.current?.focus();
      });
    },
    [applyZoomToImg],
  );

  const closeLightbox = useCallback(() => {
    const dlg = dialogRef.current;
    if (dlg?.open) dlg.close();
    setLightboxOpen(false);
    lightboxOpenerRef.current?.focus();
  }, []);

  // Re-apply zoom on resize or seat source toggle while lightbox is open
  useEffect(() => {
    if (!lightboxOpen) return;
    const onResize = () => applyZoomToImg(seatZoom, isAlbumMode);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [lightboxOpen, seatZoom, isAlbumMode, applyZoomToImg]);

  // Close <dialog> cleanly if component unmounts while open
  useEffect(() => {
    const dlg = dialogRef.current;
    return () => {
      if (dlg?.open) dlg.close();
    };
  }, []);

  const activeTierMeta = TIERS[previewTier ?? chosenTier];
  const currentPhoto = PHOTOS[photoIndex] ?? PHOTOS[0];
  const lightboxImgSrc =
    photoIndex === 3 && useOriginalSeatMap ? '/landing-v29/seat-map.webp' : currentPhoto.src;
  const lightboxImgAlt =
    photoIndex === 3 && useOriginalSeatMap ? 'Ảnh mặt bằng gốc Mơ Màng Show' : currentPhoto.alt;

  const maxZoom = typeof window !== 'undefined' && window.innerWidth <= 600 ? 4.5 : 3.5;
  const visibleUpcomingRowCap = isMobileRows ? 3 : 4;
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rootClasses = [
    'mmv29',
    'mmv29-js',
    introActive ? 'mmv29-intro-active' : '',
    introExit ? 'mmv29-intro-exit' : '',
    introRelease ? 'mmv29-intro-release' : '',
    introSkipped ? 'mmv29-intro-skipped' : '',
    mobileBarVisible ? 'mmv29-mobile-action-active' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const scrollToSection = (sectionId: string) => {
    setMenuOpen(false);
    const target = rootRef.current?.querySelector<HTMLElement>(`#${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleUpcomingClick = (e: React.MouseEvent, item: LandingShowItem) => {
    e.preventDefault();
    onSelectShow(item.raw);
  };

  const mobileAction = MOBILE_ACTIONS[mobileActionKey];

  return (
    <div ref={rootRef} className={rootClasses}>
      {/* SVG Logo Knockout Filter (scoped ID #mmv29-logo-knockout) */}
      <svg
        className="brand-rendering-filter"
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter
            id="mmv29-logo-knockout"
            colorInterpolationFilters="sRGB"
            x="-5%"
            y="-5%"
            width="110%"
            height="110%"
          >
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 1   0 0 0 0 .965   0 0 0 0 .89   0 0 3.1 0 -1.07"
              result="creamLines"
            />
            <feComposite in="creamLines" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>
      </svg>

      {/* Atmospheric Opening Intro */}
      <div
        className={`site-intro${introFinished ? ' intro-finished' : ''}`}
        id="site-intro"
        aria-label="Màn mở đầu Mơ Màng Show"
        aria-hidden={introFinished ? 'true' : undefined}
      >
        <div className="intro-brand">
          <p className="intro-name">
            <span>Mơ Màng Show</span> <span className="intro-place">– Tam Đảo</span>
          </p>
          <div className="intro-progress" role="progressbar" aria-label="Đang tải giao diện">
            <span />
          </div>
        </div>
        <button
          type="button"
          className="intro-skip"
          id="intro-skip"
          tabIndex={introFinished ? -1 : 0}
          onClick={() => triggerReleaseIntro(true)}
        >
          Bỏ qua
        </button>
      </div>

      <a className="skip" href="#main">
        Chuyển đến nội dung
      </a>

      {/* Header */}
      <header
        ref={headerRef}
        className={`header${scrolled ? ' scrolled' : ''}${menuOpen ? ' menu-open' : ''}`}
        id="header"
      >
        <div className="nav shell">
          <a
            className="brand"
            href="#home"
            aria-label="Mơ Màng Show, trang chủ"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
          >
            <img
              className="brand-mark"
              src="/landing-v29/logo.webp"
              width={116}
              height={70}
              alt="Mơ Màng Show"
            />
          </a>

          <nav id="navigation" className="nav-links" aria-label="Điều hướng">
            <a
              href="#shows"
              aria-current={activeNavHash === '#shows' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('shows');
              }}
            >
              Lịch diễn
            </a>
            <a
              href="#seats"
              aria-current={activeNavHash === '#seats' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('seats');
              }}
            >
              Hạng ghế
            </a>
            <a
              href="#experience"
              aria-current={activeNavHash === '#experience' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('experience');
              }}
            >
              Trải nghiệm
            </a>
            <a
              href="#tiem-nuong"
              aria-current={activeNavHash === '#tiem-nuong' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('tiem-nuong');
              }}
            >
              Tiệm Nướng
            </a>
            <a
              href="#mo-mang-house"
              aria-current={activeNavHash === '#mo-mang-house' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('mo-mang-house');
              }}
            >
              Mơ Màng House
            </a>
            <a
              href="#venue"
              aria-current={activeNavHash === '#venue' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('venue');
              }}
            >
              Không gian
            </a>
            <a
              href="#visit"
              aria-current={activeNavHash === '#visit' ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('visit');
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
          </nav>

          <div className="nav-end">
            <a
              href="/"
              className="button header-book"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenBooking();
              }}
            >
              Đặt vé
            </a>
            <button
              className="menu-toggle"
              type="button"
              aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={menuOpen}
              aria-controls="navigation"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
        <div ref={scrollMeterRef} className="scroll-meter" aria-hidden="true" />
      </header>

      <main id="main">
        {/* HERO */}
        <section ref={heroRef} className="hero" id="home" aria-labelledby="hero-title">
          <div className="hero-sky" aria-hidden="true" />
          <div className="hero-blackout" aria-hidden="true" />
          <div ref={heroSunRef} className="hero-sun" aria-hidden="true">
            <div className="sun-disc">
              <span className="hero-emblem-aura" aria-hidden="true" />
              <span className="hero-emblem-fill" aria-hidden="true" />
              <img
                className="brand-mark hero-emblem-logo"
                src="/landing-v29/logo.webp"
                width={360}
                height={218}
                alt=""
              />
              <canvas
                ref={sunCanvasRef}
                className="sun-cloud-mark"
                width={512}
                height={512}
                aria-hidden="true"
              />
            </div>
          </div>
          <div className="hero-mist" aria-hidden="true" />
          <div className="hero-landscape" aria-hidden="true" />
          <div className="hero-vignette" aria-hidden="true" />
          <div className="hero-night" aria-hidden="true" />

          <div className="hero-main shell">
            <div className="hero-title-block">
              <p className="location">
                MƠ MÀNG SHOW <span>·</span> TAM ĐẢO
              </p>
              <h1 id="hero-title">
                <span className="hero-line">
                  <span>Đêm nhạc</span>
                </span>
                <span className="hero-line">
                  <em>trên mây</em>
                </span>
              </h1>
              <p className="hero-description">
                Một chút hoàng hôn, một chút âm nhạc, và những khoảnh khắc cùng người mình thương.
              </p>
              <div ref={heroActionsRef} className="hero-actions">
                <a
                  className="button hero-cta"
                  href="#shows"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('shows');
                  }}
                >
                  Chọn đêm nhạc
                </a>
                <a
                  className="button outline"
                  href="#services"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('services');
                  }}
                >
                  Khám phá Mơ Màng
                </a>
              </div>
            </div>

            <aside
              ref={upcomingPanelRef}
              className="upcoming"
              aria-label="Lịch diễn sắp tới"
              onPointerEnter={() => {
                rotationStateRef.current.hovered = true;
              }}
              onPointerLeave={() => {
                rotationStateRef.current.hovered = false;
              }}
              onFocus={() => {
                rotationStateRef.current.focused = true;
              }}
              onBlur={() => {
                window.setTimeout(() => {
                  rotationStateRef.current.focused = Boolean(
                    upcomingPanelRef.current?.contains(document.activeElement),
                  );
                }, 0);
              }}
            >
              <div className="upcoming-head">
                <span>Đêm nhạc sắp tới</span>
                <a
                  href="#shows"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('shows');
                  }}
                >
                  Tất cả lịch diễn
                </a>
              </div>

              <div className="upcoming-viewport">
                <div ref={upcomingRailRef} className="upcoming-grid">
                  {orderedUpcoming.length > 0 ? (
                    orderedUpcoming.map((item, idx) => (
                      <a
                        key={item.id}
                        href={`/${encodeURIComponent(item.slug)}`}
                        className="upcoming-item"
                        tabIndex={reducedMotion || idx < visibleUpcomingRowCap ? 0 : -1}
                        onClick={(e) => handleUpcomingClick(e, item)}
                      >
                        <div className="upcoming-date">
                          <strong>{item.dayNum}</strong>
                          <span>{item.monthShort}</span>
                        </div>
                        <div className="upcoming-artist">
                          <small>
                            {item.weekdayLong} · {item.startTime}
                          </small>
                          <strong>{item.upcomingTitle}</strong>
                          <span>Từ {item.minPriceFormatted}</span>
                        </div>
                        <div className="mini-poster">
                          <img
                            src={item.posterUrl}
                            alt=""
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fbApplied) return;
                              img.dataset.fbApplied = '1';
                              img.src = item.fallbackPosterUrl;
                            }}
                          />
                        </div>
                      </a>
                    ))
                  ) : (
                    <div
                      style={{
                        padding: '22px 4px',
                        fontSize: '13px',
                        color: '#e8c2a7',
                      }}
                    >
                      Đang tải lịch diễn trực tiếp từ hệ thống...
                    </div>
                  )}
                </div>
              </div>

              <div className="upcoming-foot">
                <button
                  className="schedule-pause"
                  type="button"
                  aria-pressed={schedulePaused}
                  hidden={reducedMotion || orderedUpcoming.length <= visibleUpcomingRowCap}
                  onClick={() => setSchedulePaused((v) => !v)}
                >
                  <span className="pause-symbol" aria-hidden="true">
                    {schedulePaused ? '▷' : 'Ⅱ'}
                  </span>{' '}
                  <span className="pause-label">{schedulePaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
                </button>
                <button
                  type="button"
                  className="schedule-next"
                  hidden={reducedMotion || orderedUpcoming.length <= visibleUpcomingRowCap}
                  onClick={rotateUpcomingOnce}
                >
                  Chương trình tiếp theo
                </button>
              </div>
            </aside>
          </div>

          <a
            href="#shows"
            className="hero-scroll"
            aria-label="Cuộn đến lịch diễn"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('shows');
            }}
          >
            <span />
          </a>
        </section>

        {/* SHOWS (Live Data from Production API) */}
        <section className="shows section" id="shows">
          <div className="shell">
            <div className="section-title reveal">
              <div>
                <p className="kicker">LỊCH DIỄN</p>
                <h2>
                  Hẹn nhau <em>nghe nhạc.</em>
                </h2>
              </div>
              <a
                className="link"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenSchedule();
                }}
              >
                Toàn bộ lịch diễn
              </a>
            </div>

            <div className="show-filter reveal">
              <div className="categories" role="group" aria-label="Loại chương trình">
                <button
                  type="button"
                  className={`category${kindFilter === 'all' ? ' active' : ''}`}
                  data-kind="all"
                  aria-pressed={kindFilter === 'all'}
                  aria-label="Tất cả chương trình"
                  onClick={() => setKindFilter('all')}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  className={`category${kindFilter === 'special' ? ' active' : ''}`}
                  data-kind="special"
                  aria-pressed={kindFilter === 'special'}
                  onClick={() => setKindFilter('special')}
                >
                  Show đặc biệt
                </button>
                <button
                  type="button"
                  className={`category${kindFilter === 'regular' ? ' active' : ''}`}
                  data-kind="regular"
                  aria-pressed={kindFilter === 'regular'}
                  onClick={() => setKindFilter('regular')}
                >
                  Show thường
                </button>
              </div>

              <div className="date-bar" role="group" aria-label="Chọn ngày diễn">
                <button
                  type="button"
                  className={`date-item all-dates${dateFilter === 'all' ? ' active' : ''}`}
                  data-date="all"
                  aria-pressed={dateFilter === 'all'}
                  onClick={() => setDateFilter('all')}
                >
                  Tất cả
                  <br />
                  <strong>ngày diễn</strong>
                </button>
                {dateOptions.map((opt) => (
                  <button
                    key={opt.dateIso}
                    className={`date-item${dateFilter === opt.dateIso ? ' active' : ''}`}
                    type="button"
                    data-date={opt.dateIso}
                    aria-pressed={dateFilter === opt.dateIso}
                    onClick={() => setDateFilter(opt.dateIso)}
                  >
                    <span>{opt.weekdayShort}</span>
                    <strong>{opt.dayNum}</strong>
                    <small>{opt.monthShort}</small>
                  </button>
                ))}
              </div>

              <div className="filter-status">
                <p id="show-count" aria-live="polite">
                  {filteredShows.length} chương trình
                  {!isFiltering &&
                  !showAllUnfiltered &&
                  filteredShows.length > INITIAL_UNFILTERED_SHOW_LIMIT
                    ? ` (đang hiện ${displayedShows.length} đêm gần nhất)`
                    : ''}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  {!isFiltering && filteredShows.length > INITIAL_UNFILTERED_SHOW_LIMIT && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => setShowAllUnfiltered((v) => !v)}
                    >
                      {showAllUnfiltered
                        ? 'Thu gọn danh sách'
                        : `Xem thêm ${filteredShows.length - INITIAL_UNFILTERED_SHOW_LIMIT} chương trình`}
                    </button>
                  )}
                  <button
                    id="clear-schedule-filter"
                    type="button"
                    className="link"
                    hidden={!isFiltering}
                    onClick={() => {
                      setKindFilter('all');
                      setDateFilter('all');
                    }}
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              </div>
            </div>

            {displayedShows.length > 0 ? (
              <div className="show-grid">
                {displayedShows.map((item) => (
                  <article
                    key={item.id}
                    className="show-card reveal"
                    id={item.anchorId}
                    data-kind-card={item.kind}
                    data-date-card={item.dateIso}
                  >
                    <a
                      className="poster"
                      href={`/${encodeURIComponent(item.slug)}`}
                      aria-label={`Đặt vé ${item.cardTitle}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectShow(item.raw);
                      }}
                    >
                      <img
                        src={item.posterUrl}
                        width={720}
                        height={900}
                        loading="lazy"
                        alt={`Poster ${item.cardTitle}`}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fbApplied) return;
                          img.dataset.fbApplied = '1';
                          img.src = item.fallbackPosterUrl;
                        }}
                      />
                    </a>
                    <div className="show-info">
                      <p className="show-date">{item.dotDateTime}</p>
                      <h3>{item.cardTitle}</h3>
                      <p className="show-type">{item.cardSubtitle}</p>
                      <div className="ticket-row">
                        <span>
                          Từ <strong>{item.minPriceFormatted}</strong>
                        </span>
                        <a
                          className="button show-book"
                          href={`/${encodeURIComponent(item.slug)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onSelectShow(item.raw);
                          }}
                        >
                          {item.isBookable ? 'Đặt vé' : item.statusShortBadge}
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <p>Không có chương trình phù hợp bộ lọc này.</p>
                <button
                  type="button"
                  className="button show-book"
                  id="reset-filters"
                  onClick={() => {
                    setKindFilter('all');
                    setDateFilter('all');
                  }}
                >
                  Xem tất cả
                </button>
              </div>
            )}

            <div className="schedule-bottom">
              <p>
                Lịch và giá đồng bộ trực tiếp ngày {referenceDateLabel}. Kiểm tra giờ diễn, giá và
                ghế trống trên hệ thống đặt vé.
              </p>
              <a
                href="/"
                className="button dark"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenSchedule();
                }}
              >
                Xem tất cả chương trình
              </a>
            </div>
          </div>
        </section>

        {/* SEATS (Desktop 2-col split: content left, crisp SVG diagram right) */}
        <section className="seat-section section" id="seats">
          <div className="shell seat-layout">
            <div className="seat-info reveal">
              <p className="kicker">HẠNG GHẾ &amp; VỊ TRÍ</p>
              <h2>
                Chọn một góc <em>thật riêng.</em>
              </h2>
              <p>
                Ở mỗi vị trí, âm nhạc lại có một góc nhìn khác. Khám phá sơ đồ không gian, xem các
                khu vực và tìm chỗ ngồi phù hợp cho đêm nhạc của bạn.
              </p>
              <div className="tier-controls" role="group" aria-label="Minh họa các hạng ghế">
                {(
                  [
                    ['all', 'Toàn cảnh'],
                    ['vvip', 'VVIP'],
                    ['vip', 'VIP'],
                    ['standard', 'Standard'],
                    ['economy', 'Economy'],
                  ] as [TierKey, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`tier${chosenTier === key ? ' active' : ''}`}
                    data-tier={key}
                    aria-pressed={chosenTier === key}
                    onPointerEnter={() => setPreviewTier(key)}
                    onPointerLeave={() => setPreviewTier(null)}
                    onFocus={() => setPreviewTier(key)}
                    onBlur={() => setPreviewTier(null)}
                    onClick={() => setChosenTier(key)}
                  >
                    {key !== 'all' && <i />}
                    {label}
                  </button>
                ))}
              </div>
              <p className="tier-note" aria-live="polite">
                {activeTierMeta.note}
              </p>
              <div className="seat-actions">
                <a
                  className="button ivory"
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpen2D3D();
                  }}
                >
                  Chọn ghế 2D / 3D
                </a>
                <button
                  type="button"
                  className="button outline"
                  data-photo="3"
                  onClick={(e) => openLightbox(3, e.currentTarget)}
                >
                  Xem sơ đồ
                </button>
              </div>
              <small>Ghế trống và giá được cập nhật trực tiếp tại website bán vé.</small>
            </div>

            <div className="seat-visual reveal">
              <button
                type="button"
                className={`seat-map${activeTierMeta.box ? ' tier-selected' : ''}`}
                data-photo="3"
                aria-label="Mở sơ đồ ghế tham khảo"
                style={
                  activeTierMeta.box
                    ? ({
                        '--tier-x': `${activeTierMeta.box[0]}%`,
                        '--tier-y': `${activeTierMeta.box[1]}%`,
                        '--tier-w': `${activeTierMeta.box[2]}%`,
                        '--tier-h': `${activeTierMeta.box[3]}%`,
                        '--tier-color': activeTierMeta.c || '#fff',
                      } as React.CSSProperties)
                    : undefined
                }
                onClick={(e) => openLightbox(3, e.currentTarget)}
              >
                <img
                  src="/landing-v29/seat-plan.svg"
                  width={1684}
                  height={1191}
                  alt="Sơ đồ ghế Mơ Màng Show"
                  loading="lazy"
                />
                <span className="tier-focus" aria-hidden="true" />
              </button>
              <div className="seat-caption">
                <span>Sơ đồ minh họa theo mặt bằng gốc</span>
                <button
                  className="link"
                  type="button"
                  data-photo="3"
                  onClick={(e) => openLightbox(3, e.currentTarget)}
                >
                  Phóng to
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SERVICES: TIỆM NƯỚNG & MƠ MÀNG HOUSE */}
        <section className="services section" id="services" aria-labelledby="services-heading">
          <div className="shell">
            <div className="services-heading reveal">
              <div>
                <p className="kicker">TRẢI NGHIỆM MƠ MÀNG</p>
                <h2 id="services-heading">
                  Ở lại thêm <em>một chút.</em>
                </h2>
              </div>
              <p>
                Từ một bữa tối ấm áp đến một sớm thức dậy giữa mây núi. Hãy dành trọn kỳ nghỉ tại
                Tam Đảo cùng Mơ Màng.
              </p>
            </div>

            <div className="service-grid">
              <article
                className="service-card reveal"
                id="tiem-nuong"
                aria-labelledby="grill-title"
                data-service="grill"
              >
                <figure className="service-visual">
                  <img
                    src="/landing-v29/grill-illustration.webp"
                    alt="Minh họa một bữa nướng BBQ nóng hổi tại bàn"
                    width={1440}
                    height={960}
                    loading="lazy"
                  />
                  <figcaption>Ảnh minh họa món nướng</figcaption>
                </figure>
                <div className="service-body">
                  <p className="kicker">ẨM THỰC · TAM ĐẢO</p>
                  <h3 id="grill-title">
                    Tiệm Nướng <em>Mơ Màng</em>
                  </h3>
                  <p>
                    Giữa cái se lạnh của phố núi, quây quần bên bếp nướng nóng hổi cùng bạn bè và
                    gia đình. Một bữa tối thân mật trước khi thưởng thức đêm nhạc.
                  </p>
                  <div className="service-details">
                    <span>BBQ &amp; đồ nướng</span>
                    <span>Nhóm bạn · Gia đình</span>
                  </div>
                  <div className="service-action">
                    <a className="button service-book" href="tel:0814886655">
                      Gọi đặt bàn
                    </a>
                    <a className="service-phone" href="tel:0814886655">
                      0814 886 655
                    </a>
                  </div>
                  <p className="service-note">
                    Liên hệ để xác nhận thực đơn, giờ phục vụ và bàn trống.
                  </p>
                </div>
              </article>

              <article
                className="service-card reveal"
                id="mo-mang-house"
                aria-labelledby="house-title"
                data-service="house"
              >
                <figure className="service-visual house-visual">
                  <img
                    src="/landing-v29/house-photo.webp"
                    alt="Không gian nhà nghỉ Mơ Màng House giữa những tán cây tại Tam Đảo"
                    width={512}
                    height={512}
                    loading="lazy"
                  />
                  <figcaption>
                    <a
                      href="https://thehappystay.vn/mo-mang-house-tam-dao-biet-thu-tren-cay-doc-dao-d91.html"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ảnh tham khảo: TheHappyStay
                    </a>
                  </figcaption>
                </figure>
                <div className="service-body">
                  <p className="kicker">LƯU TRÚ · TAM ĐẢO</p>
                  <h3 id="house-title">
                    Mơ Màng <em>House</em>
                  </h3>
                  <p>
                    Thức dậy giữa sương mây, ngắm đồi núi qua ô kính và chậm lại giữa thiên nhiên.
                    Không gian nghỉ dưỡng cho những chuyến đi đôi, cùng bạn bè hoặc gia đình.
                  </p>
                  <div className="service-details">
                    <span>Phòng nghỉ &amp; homestay</span>
                    <span>Không gian ngắm mây</span>
                  </div>
                  <div className="service-action">
                    <a className="button service-book" href="tel:0963310889">
                      Gọi đặt phòng
                    </a>
                    <a className="service-phone" href="tel:0963310889">
                      0963 310 889
                    </a>
                  </div>
                  <p className="service-note">
                    Liên hệ để kiểm tra phòng trống, giá và chính sách lưu trú.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* EXPERIENCE JOURNEY */}
        <section ref={experienceRef} className="experience section" id="experience">
          <div className="shell">
            <div className="experience-heading reveal">
              <p className="kicker">MỘT ĐÊM Ở MƠ MÀNG</p>
              <h2>
                Từ lúc mây buông
                <br />
                <em>đến khi nhạc ngân.</em>
              </h2>
              <p>Chậm lại một nhịp, bước vào một đêm mà bạn sẽ còn nhớ rất lâu.</p>
            </div>

            <div ref={journeyRef} className="journey" aria-label="Hành trình một đêm nhạc">
              <div className="journey-rail" aria-hidden="true">
                <i />
              </div>

              <article className="chapter reveal">
                <div className="chapter-photo">
                  <img
                    src="/landing-v29/venue-overview.webp"
                    alt="Toàn cảnh Mơ Màng Show giữa núi rừng"
                    loading="lazy"
                  />
                </div>
                <div className="chapter-copy">
                  <p className="kicker">KHI CHIỀU BUÔNG</p>
                  <h3>
                    Lên núi, bỏ lại
                    <br />
                    <em>vội vã.</em>
                  </h3>
                  <p>
                    Đến Tam Đảo, dành cho mình một khoảng lặng giữa tầng mây trước khi đêm nhạc bắt
                    đầu.
                  </p>
                  <a
                    className="link journey-service"
                    href="#tiem-nuong"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('tiem-nuong');
                    }}
                  >
                    Khám phá Tiệm Nướng Mơ Màng
                  </a>
                </div>
              </article>

              <article className="chapter reverse reveal">
                <div className="chapter-photo">
                  <img
                    src="/landing-v29/venue-audience.webp"
                    alt="Khán giả thưởng thức âm nhạc tại Mơ Màng"
                    loading="lazy"
                  />
                </div>
                <div className="chapter-copy">
                  <p className="kicker">KHI NHẠC VANG LÊN</p>
                  <h3>
                    Gần nhau
                    <br />
                    <em>qua âm nhạc.</em>
                  </h3>
                  <p>
                    Những giai điệu thân quen, tiếng hát trực tiếp, ánh đèn sân khấu và cảm xúc của
                    những người cùng chung nhịp tim.
                  </p>
                </div>
              </article>

              <article className="chapter reveal">
                <div className="chapter-photo">
                  <img
                    src="/landing-v29/venue-stage.webp"
                    alt="Ánh đèn đêm diễn Mơ Màng Show"
                    loading="lazy"
                  />
                </div>
                <div className="chapter-copy">
                  <p className="kicker">KHI ĐÊM DẦN KHÉP</p>
                  <h3>
                    Một kỷ niệm
                    <br />
                    <em>còn ngân.</em>
                  </h3>
                  <p>Giữ lại một khoảnh khắc bên những người mình thương, trước khi rời Tam Đảo.</p>
                  <a
                    className="button ivory"
                    href="#mo-mang-house"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('mo-mang-house');
                    }}
                  >
                    Khám phá Mơ Màng House
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* VENUE GALLERY */}
        <section className="venue section" id="venue">
          <div className="shell">
            <div className="section-title reveal">
              <div>
                <p className="kicker">KHÔNG GIAN MƠ MÀNG</p>
                <h2>
                  Gần nhau <em>hơn qua âm nhạc.</em>
                </h2>
              </div>
              <button
                className="link"
                type="button"
                data-photo="0"
                onClick={(e) => openLightbox(0, e.currentTarget)}
              >
                Xem album
              </button>
            </div>

            <div className="gallery reveal">
              <button
                className="gallery-photo main-photo"
                type="button"
                data-photo="0"
                onClick={(e) => openLightbox(0, e.currentTarget)}
              >
                <img
                  src="/landing-v29/venue-overview.webp"
                  alt="Toàn cảnh sân khấu Mơ Màng Show"
                  loading="lazy"
                />
                <span>Toàn cảnh sân khấu</span>
              </button>
              <button
                className="gallery-photo"
                type="button"
                data-photo="1"
                onClick={(e) => openLightbox(1, e.currentTarget)}
              >
                <img
                  src="/landing-v29/venue-audience.webp"
                  alt="Góc nhìn từ khán đài"
                  loading="lazy"
                />
                <span>Góc nhìn khán giả</span>
              </button>
              <button
                className="gallery-photo"
                type="button"
                data-photo="2"
                onClick={(e) => openLightbox(2, e.currentTarget)}
              >
                <img
                  src="/landing-v29/venue-stage.webp"
                  alt="Nghệ sĩ nhìn xuống khán giả"
                  loading="lazy"
                />
                <span>Từ sân khấu</span>
              </button>
            </div>

            <div className="venue-caption">
              <p>Không gian nhiều tầng giữa những tán cây, ánh đèn ấm và sân khấu gần gũi.</p>
              <a
                className="link"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onOpen2D3D();
                }}
              >
                Tìm vị trí của bạn
              </a>
            </div>
          </div>
        </section>

        {/* VISIT */}
        <section className="visit section" id="visit">
          <div className="shell visit-grid">
            <div className="visit-copy reveal">
              <p className="kicker">GHÉ THĂM MƠ MÀNG</p>
              <h2>
                Hẹn gặp
                <br />
                <em>ở Tam Đảo.</em>
              </h2>
              <p>
                Mơ Màng Coffee &amp; Show
                <br />
                Thôn 2, xã Tam Đảo, tỉnh Phú Thọ
              </p>
              <p>
                <a className="link" href="tel:0963310889">
                  0963 310 889
                </a>
              </p>
              <div className="visit-buttons">
                <a
                  href="/"
                  className="button dark"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenBooking();
                  }}
                >
                  Đặt vé trước
                </a>
                <a
                  href="https://www.google.com/maps/search/?api=1&query=M%C6%A1%20M%C3%A0ng%20Show%20Tam%20%C4%90%E1%BA%A3o"
                  className="button light-border"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Xem trên bản đồ
                </a>
              </div>
            </div>
            <div className="visit-photo reveal">
              <img
                src="/landing-v29/venue-audience.webp"
                alt="Đêm nhạc ở Mơ Màng Show"
                loading="lazy"
              />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="faq section" id="faq">
          <div className="shell faq-grid">
            <div className="reveal">
              <p className="kicker">THÔNG TIN</p>
              <h2>
                Trước khi
                <br />
                <em>ghé Mơ Màng.</em>
              </h2>
            </div>
            <div className="faq-list reveal">
              <details open>
                <summary>
                  Mua vé Mơ Màng Show như thế nào?
                  <span />
                </summary>
                <p>
                  Chọn chương trình trên{' '}
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenBooking();
                    }}
                  >
                    website chính thức
                  </a>
                  , xem vị trí ghế và làm theo hướng dẫn thanh toán.
                </p>
              </details>
              <details>
                <summary>
                  Có thể xem vị trí trước khi đặt vé?
                  <span />
                </summary>
                <p>
                  Hệ thống có sơ đồ 2D và chế độ 3D trên thiết bị hỗ trợ. Hãy kiểm tra ghế trống
                  trực tiếp trước khi đặt.
                </p>
              </details>
              <details>
                <summary>
                  Đêm nhạc bắt đầu lúc nào?
                  <span />
                </summary>
                <p>
                  Các show được giới thiệu trên trang này diễn ra từ 20:00 đến 22:30. Vui lòng kiểm
                  tra thông tin chương trình cụ thể tại hệ thống bán vé.
                </p>
              </details>
              <details>
                <summary>
                  Vé có bao gồm đồ uống không?
                  <span />
                </summary>
                <p>
                  Các chương trình đang giới thiệu có một đồ uống theo thông tin lúc cập nhật; kiểm
                  tra chi tiết trước khi mua.
                </p>
              </details>
              <details>
                <summary>
                  Đặt bàn Tiệm Nướng Mơ Màng như thế nào?
                  <span />
                </summary>
                <p>
                  Gọi <a href="tel:0814886655">0814 886 655</a> để hỏi thực đơn, giờ phục vụ và giữ
                  bàn.
                </p>
              </details>
              <details>
                <summary>
                  Đặt phòng Mơ Màng House như thế nào?
                  <span />
                </summary>
                <p>
                  Gọi hotline <a href="tel:0963310889">0963 310 889</a> để được tư vấn phòng, giá và
                  tình trạng chỗ nghỉ.
                </p>
              </details>
              <details>
                <summary>
                  Tra cứu vé đã mua ở đâu?
                  <span />
                </summary>
                <p>
                  Vào{' '}
                  <a
                    href="/?view=my-tickets"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenMyTickets();
                    }}
                  >
                    hệ thống bán vé Mơ Màng Show
                  </a>{' '}
                  để sử dụng tính năng tra cứu vé.
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* CLOSING */}
        <section className="closing">
          <div className="closing-image" aria-hidden="true" />
          <div className="shell closing-content reveal">
            <img
              className="brand-mark"
              src="/landing-v29/logo.webp"
              width={128}
              height={78}
              alt="Mơ Màng Show"
            />
            <h2>
              Để một đêm
              <br />
              <em>nằm lại trong tim.</em>
            </h2>
            <a
              className="button ivory"
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onOpenBooking();
              }}
            >
              Đặt vé Mơ Màng
            </a>
          </div>
        </section>
      </main>

      {/* FOOTER (4-column desktop, 2-column + contact block mobile — exact V29) */}
      <footer className="footer">
        <div className="shell footer-grid">
          <div className="footer-brand">
            <a
              href="#home"
              aria-label="Mơ Màng Show – Trang chủ"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('home');
              }}
            >
              <img
                className="brand-mark"
                src="/landing-v29/logo.webp"
                alt="Mơ Màng Show"
                width={156}
                height={94}
              />
            </a>
            <h2>
              Mơ Màng <em>Show</em>
            </h2>
            <p>Đêm nhạc trên mây, Tam Đảo.</p>
          </div>

          <nav className="footer-nav" aria-label="Đêm nhạc">
            <h3>Đêm nhạc</h3>
            <a
              href="#shows"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('shows');
              }}
            >
              Lịch diễn
            </a>
            <a
              href="#seats"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('seats');
              }}
            >
              Hạng ghế &amp; vị trí
            </a>
            <a
              href="#venue"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('venue');
              }}
            >
              Không gian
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
          </nav>

          <nav className="footer-nav" aria-label="Trải nghiệm Mơ Màng">
            <h3>Trải nghiệm</h3>
            <a
              href="#experience"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('experience');
              }}
            >
              Một đêm ở Mơ Màng
            </a>
            <a
              href="#tiem-nuong"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('tiem-nuong');
              }}
            >
              Tiệm Nướng Mơ Màng
            </a>
            <a
              href="#mo-mang-house"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('mo-mang-house');
              }}
            >
              Mơ Màng House
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('faq');
              }}
            >
              Câu hỏi thường gặp
            </a>
          </nav>

          <div className="footer-contact">
            <h3>Liên hệ</h3>
            <address>
              Thôn 2, xã Tam Đảo,
              <br />
              tỉnh Phú Thọ
            </address>
            <a className="footer-phone" href="tel:0963310889">
              0963 310 889
            </a>
            <a
              className="footer-map"
              href="https://www.google.com/maps/search/?api=1&query=M%C6%A1%20M%C3%A0ng%20Show%20Tam%20%C4%90%E1%BA%A3o"
              target="_blank"
              rel="noopener noreferrer"
            >
              Chỉ đường
            </a>
            <a
              className="button footer-book"
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onOpenBooking();
              }}
            >
              Đặt vé chính thức
            </a>
          </div>
        </div>

        <div className="shell footer-bottom">
          <span>© 2026 Mơ Màng Show – Tam Đảo</span>
          <a
            href="#home"
            className="footer-top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
          >
            Về đầu trang <span aria-hidden="true">↑</span>
          </a>
        </div>
      </footer>

      {/* Contextual Mobile Sticky CTA */}
      <div className={`mobile-ticket${mobileBarVisible ? ' is-visible' : ''}`}>
        <span>{mobileAction.label}</span>
        {mobileAction.telHref ? (
          <a className="button ivory" href={mobileAction.telHref}>
            {mobileAction.text}
          </a>
        ) : (
          <a
            className="button ivory"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onOpenBooking();
            }}
          >
            {mobileAction.text}
          </a>
        )}
      </div>

      {/* Reference Gallery & Seat-Plan Zoom Modal (illustration only, never reserves seats!) */}
      <dialog
        ref={dialogRef}
        id="lightbox"
        className={!isAlbumMode ? 'seat-lightbox' : undefined}
        aria-label="Ảnh Mơ Màng Show"
        onClose={() => {
          setLightboxOpen(false);
          lightboxOpenerRef.current?.focus();
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target === dialogRef.current || target.classList.contains('lightbox-view')) {
            closeLightbox();
          }
        }}
        onKeyDown={(e) => {
          if (isAlbumMode && e.key === 'ArrowLeft') {
            e.preventDefault();
            setPhotoIndex((p) => (p - 1 + 3) % 3);
          } else if (isAlbumMode && e.key === 'ArrowRight') {
            e.preventDefault();
            setPhotoIndex((p) => (p + 1) % 3);
          }
        }}
      >
        <div className="lightbox-head">
          <span id="lightbox-title">{currentPhoto.title}</span>
          <div className="seat-zoom" hidden={isAlbumMode}>
            <button
              type="button"
              id="seat-zoom-out"
              aria-label="Thu nhỏ"
              disabled={seatZoom <= 1}
              onClick={() => applyZoomToImg(seatZoom - 0.5, false)}
            >
              −
            </button>
            <button
              type="button"
              id="seat-zoom-reset"
              aria-label="Vừa màn hình"
              title="Vừa màn hình"
              onClick={() => {
                applyZoomToImg(1, false);
                lightboxMediaRef.current?.scrollTo(0, 0);
              }}
            >
              {Math.round(seatZoom * 100)}%
            </button>
            <button
              type="button"
              id="seat-zoom-in"
              aria-label="Phóng lớn"
              disabled={seatZoom >= maxZoom}
              onClick={() => applyZoomToImg(seatZoom + 0.5, false)}
            >
              +
            </button>
          </div>
          <button
            type="button"
            id="seat-source-toggle"
            className="seat-source-toggle"
            hidden={isAlbumMode}
            onClick={() => {
              setUseOriginalSeatMap((prev) => !prev);
              window.requestAnimationFrame(() => {
                applyZoomToImg(seatZoom, false);
                lightboxMediaRef.current?.scrollTo(0, 0);
              });
            }}
          >
            {useOriginalSeatMap ? 'Sơ đồ mới' : 'Sơ đồ gốc'}
          </button>
          <button
            ref={lightboxCloseBtnRef}
            type="button"
            className="lightbox-close"
            aria-label="Đóng ảnh"
            onClick={closeLightbox}
          >
            ×
          </button>
        </div>

        <div className="lightbox-view">
          <button
            type="button"
            className="lightbox-prev"
            aria-label="Ảnh trước"
            hidden={!isAlbumMode}
            onClick={() => setPhotoIndex((p) => (p - 1 + 3) % 3)}
          >
            ‹
          </button>
          <div ref={lightboxMediaRef} className="lightbox-media">
            <img
              ref={lightboxImgRef}
              id="lightbox-img"
              src={lightboxImgSrc}
              alt={lightboxImgAlt}
              onDoubleClick={() => {
                if (!isAlbumMode) applyZoomToImg(seatZoom > 1 ? 1 : 2, false);
              }}
              onTouchStart={(e) => {
                touchStartXRef.current = e.changedTouches[0]?.clientX ?? 0;
              }}
              onTouchEnd={(e) => {
                if (!isAlbumMode) return;
                const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
                if (Math.abs(delta) > 50) {
                  setPhotoIndex((p) => (p + (delta < 0 ? 1 : -1) + 3) % 3);
                }
              }}
            />
          </div>
          <button
            type="button"
            className="lightbox-next"
            aria-label="Ảnh tiếp theo"
            hidden={!isAlbumMode}
            onClick={() => setPhotoIndex((p) => (p + 1) % 3)}
          >
            ›
          </button>
        </div>

        <div id="lightbox-count">
          {isAlbumMode
            ? `${photoIndex + 1} / 3`
            : useOriginalSeatMap
              ? 'Ảnh sơ đồ gốc'
              : 'Sơ đồ tham khảo · Dùng + / − và kéo để đọc số ghế'}
        </div>
      </dialog>
    </div>
  );
}

export default MomangLandingV29;
