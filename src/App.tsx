import { Component, type ComponentType, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, CreditCard, ExternalLink, Minimize2, QrCode, ShieldCheck } from 'lucide-react';
import { isChunkLoadError, triggerSafeChunkReload } from '@/utils/chunkRecovery';
import { MobileExperience } from '@/components/layout/MobileExperience';
import { FloatingSupportWidget } from '@/components/ui/FloatingSupportWidget';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { ALL_SEATS } from '@/data/seatsData';
import {
  createSeatSyncChannel,
  fetchOrderStatusApi,
  getHuyAdminUrl,
  isHuyBackendActive,
  onHuyBackendActivated,
  setRuntimeHuyAdminUrl,
  type SeatSyncChannel,
} from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent } from '@/types/venue';
import { filterVisiblePublicShows, getShowEndTimestampMs, getShowLifecycle } from '@/utils/showLifecycle';
import {
  BLOG_PAGE_PATH,
  buildCleanShowSearch,
  extractBlogSlugFromLocation,
  extractScheduleCategoryFromLocation,
  extractShowSlugFromLocation,
  findShowBySlugOrId,
  getSchedulePathForCategory,
  isBlogPreviewPath,
  isLandingPreviewPath,
  isPolicyPreviewPath,
  isRulesPreviewPath,
  isSchedulePreviewPath,
  LANDING_HOME_PATH,
  POLICY_PAGE_PATH,
  RESERVED_STOREFRONT_PATHS,
  RULES_PAGE_PATH,
  SCHEDULE_PAGE_PATH,
  type ScheduleRouteCategory,
} from '@/utils/showUrl';
import { isStaticDemoHost } from '@/services/bookingApi';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(() =>
    factory().catch(async (err) => {
      if (isChunkLoadError(err)) {
        // Retry once cleanly before triggering a single safe reload (which recovers all held seats)
        try {
          return await factory();
        } catch (retryErr) {
          triggerSafeChunkReload();
          throw retryErr;
        }
      }
      throw err;
    })
  );
}

// Lazy-load the 1.4MB Three.js/R3F 3D engine so Mobile & Desktop UI + Show Posters paint instantaneously (< 0.2s)!
const MoMangCanvas = lazyWithRetry(() =>
  import('@/scene/MoMangCanvas').then((m) => ({ default: m.MoMangCanvas }))
);

// Lazy-load Desktop-only & post-selection UI chunks so Mobile initial boot only parses the lightweight Show Picker!
const TopNavBar = lazyWithRetry(() =>
  import('@/components/layout/TopNavBar').then((m) => ({ default: m.TopNavBar }))
);
const BottomPresetStrip = lazyWithRetry(() =>
  import('@/components/layout/BottomPresetStrip').then((m) => ({ default: m.BottomPresetStrip }))
);
const RightBookingSidebar = lazyWithRetry(() =>
  import('@/components/layout/RightBookingSidebar').then((m) => ({ default: m.RightBookingSidebar }))
);
const SeatViewHud = lazyWithRetry(() =>
  import('@/features/seat-view/SeatViewHud').then((m) => ({ default: m.SeatViewHud }))
);
const InteractiveSeatMap2D = lazyWithRetry(() =>
  import('@/features/seat-map/InteractiveSeatMap2D').then((m) => ({ default: m.InteractiveSeatMap2D }))
);

// Lazy-load heavy non-initial modals & editorial views (defers qrcode + 2nd WebGL Canvas until opened!)
const SecondaryViews = lazyWithRetry(() =>
  import('@/components/pages/SecondaryViews').then((m) => ({ default: m.SecondaryViews }))
);
const BookingModal = lazyWithRetry(() =>
  import('@/features/booking/BookingModal').then((m) => ({ default: m.BookingModal }))
);
const SeatComparisonModal = lazyWithRetry(() =>
  import('@/features/comparison/SeatComparisonModal').then((m) => ({ default: m.SeatComparisonModal }))
);
const AdminPortal = lazyWithRetry(() =>
  import('@/features/admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const SellerPortalModal = lazyWithRetry(() =>
  import('@/features/seller/SellerPortalModal').then((m) => ({ default: m.SellerPortalModal }))
);
const MomangLandingV30 = lazyWithRetry(() =>
  import('@/features/momang-landing-v30/MomangLandingV30').then((m) => ({
    default: m.MomangLandingV30,
  }))
);
const MomangScheduleV30 = lazyWithRetry(() =>
  import('@/features/momang-landing-v30/MomangScheduleV30').then((m) => ({
    default: m.MomangScheduleV30,
  }))
);
const MomangPolicyV30 = lazyWithRetry(() =>
  import('@/features/momang-landing-v30/MomangPolicyV30').then((m) => ({
    default: m.MomangPolicyV30,
  }))
);
const MomangRulesV30 = lazyWithRetry(() =>
  import('@/features/momang-landing-v30/MomangRulesV30').then((m) => ({
    default: m.MomangRulesV30,
  }))
);
const MomangBlogV30 = lazyWithRetry(() =>
  import('@/features/momang-landing-v30/MomangBlogV30').then((m) => ({
    default: m.MomangBlogV30,
  }))
);
import { getSavedSellerSession, sellerFetchMyKpi } from '@/services/sellerPortalApi';

class WebGLErrorBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(_err: Error, _info: ErrorInfo) {
    this.props.onFail();
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-[#070B10]">
          <div className="max-w-xl w-full space-y-4 text-center">
            <AlertTriangle className="w-10 h-10 text-[#E8B951] mx-auto" />
            <h2 className="text-base font-bold text-[#F9DE91]">
              Thiết bị không hỗ trợ WebGL 2 — Đã chuyển sang Sơ đồ 2D tương tác
            </h2>
            <Suspense fallback={null}>
              <InteractiveSeatMap2D />
            </Suspense>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function HuyAdminHandoffOverlay({ onBack }: { onBack: () => void }) {
  const resolvedUrl = getHuyAdminUrl();
  const [customUrl, setCustomUrl] = useState(resolvedUrl || 'https://admin.momangshow.vn');

  useEffect(() => {
    if (resolvedUrl && typeof window !== 'undefined') {
      window.location.replace(resolvedUrl);
    }
  }, [resolvedUrl]);

  const handleOpenCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customUrl.trim().replace(/\/+$/, '');
    if (!cleaned || !/^https?:\/\//i.test(cleaned)) return;
    setRuntimeHuyAdminUrl(cleaned);
    window.location.assign(cleaned);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#070B12]/95 backdrop-blur-xl flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0D1524] border border-[#E8B951]/45 p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8B951]/18 border border-[#E8B951]/45 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#F9DE91]" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F9DE91]">Cổng Quản trị &amp; Soát vé Chính thức</h2>
            <p className="text-xs text-[#A1A8B3]">
              Hệ thống đang đồng bộ trực tiếp với Backend trung tâm Mơ Màng Show.
            </p>
          </div>
        </div>

        {resolvedUrl ? (
          <div className="space-y-2.5 text-xs text-white/80">
            <p>
              Đang chuyển hướng tới trang quản trị tập trung tại{' '}
              <span className="font-mono text-[#F9DE91] break-all">{resolvedUrl}</span>...
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <a
                href={resolvedUrl}
                className="flex-1 gold-cta px-4 py-2.5 rounded-xl font-bold text-center inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Mở Cổng Quản trị
              </a>
              <a
                href={`${resolvedUrl}/checkin`}
                className="flex-1 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-center inline-flex items-center justify-center gap-1.5"
              >
                <QrCode className="w-3.5 h-3.5 text-[#F9DE91]" /> Mở App Soát vé
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleOpenCustom} className="space-y-3 text-xs">
            <p className="text-white/75 leading-relaxed">
              Chưa khai báo biến <code className="text-[#F9DE91]">VITE_HUY_ADMIN_URL</code>. Nhập địa chỉ Cổng Quản trị
              chính thức (Next.js Admin &amp; Soát vé) để mở ngay:
            </p>
            <input
              type="url"
              required
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://admin.momangshow.vn"
              className="w-full px-3 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white font-mono focus:border-[#E8B951] outline-none"
            />
            <button
              type="submit"
              className="w-full gold-cta px-4 py-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Lưu &amp; Mở Cổng Quản trị
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 text-xs text-white/75 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại sân khấu 3D
        </button>
      </div>
    </div>
  );
}

/**
 * V4.0 FULL-BLEED SPATIAL CINEMA ARCHITECTURE:
 * The 3D Digital Twin Stage occupies 100vw × 100vh edge-to-edge as the undisputed hero!
 * Every UI control floats as whisper-thin liquid glass overlays with zero permanent sidebar wall.
 */
export function App() {
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const setHasPickedShow = useVenueStore((s) => s.setHasPickedShow);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);
  const setMapPanelOpen = useVenueStore((s) => s.setMapPanelOpen);
  const setMobileViewMode = useVenueStore((s) => s.setMobileViewMode);
  const focusSeat = useVenueStore((s) => s.focusSeat);
  const backendConnected = useVenueStore((s) => s.backendConnected);
  const webglFailed = useVenueStore((s) => s.webglFailed);
  const setWebglFailed = useVenueStore((s) => s.setWebglFailed);
  const syncServerShowState = useVenueStore((s) => s.syncServerShowState);
  const applyRemoteStatusUpdate = useVenueStore((s) => s.applyRemoteStatusUpdate);
  const applySeatStatusDelta = useVenueStore((s) => s.applySeatStatusDelta);
  const toastMessage = useVenueStore((s) => s.toastMessage);
  const setToast = useVenueStore((s) => s.setToast);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const setZenFullscreen = useVenueStore((s) => s.setZenFullscreen);
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const refreshShowsFromServer = useVenueStore((s) => s.refreshShowsFromServer);
  const pruneEndedShows = useVenueStore((s) => s.pruneEndedShows);
  const captureReferralFromUrl = useVenueStore((s) => s.captureReferralFromUrl);
  const recordPaidOrder = useVenueStore((s) => s.recordPaidOrder);
  const pendingCheckout = useVenueStore((s) => s.pendingCheckout);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const clearCart = useVenueStore((s) => s.clearCart);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const isCompareOpen = useVenueStore((s) => s.isCompareOpen);
  const isBookingModalOpen = useVenueStore((s) => s.isBookingModalOpen);
  const isSellerPortalOpen = useVenueStore((s) => s.isSellerPortalOpen);
  const setSellerPortalOpen = useVenueStore((s) => s.setSellerPortalOpen);
  const applySellerReferral = useVenueStore((s) => s.applySellerReferral);
  const mobileViewMode = useVenueStore((s) => s.mobileViewMode);
  const sceneLoaded = useVenueStore((s) => s.sceneLoaded);

  // Mobile swipe-back / browser Back exit confirmation guard
  const [mobileExitConfirmOpen, setMobileExitConfirmOpen] = useState(false);
  const [homeExitConfirmOpen, setHomeExitConfirmOpen] = useState(false);
  const backGuardArmedRef = useRef(false);
  const homeExitGuardArmedRef = useRef(false);
  const allowingRealExitRef = useRef(false);
  const initialUrlShowSlugRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? extractShowSlugFromLocation(window.location.pathname, window.location.search)
      : null,
  );
  // Hold a clean matching splash while resolving a direct `/<show-slug>` refresh so
  // neither the legacy Mobile entry screen nor Desktop 3D loader ever flashes before the show's 2D seat map!
  const [isResolvingShowSlug, setIsResolvingShowSlug] = useState<boolean>(() =>
    Boolean(initialUrlShowSlugRef.current),
  );
  const hasPickedShowRef = useRef(hasPickedShow);
  hasPickedShowRef.current = hasPickedShow;
  const cartLenRef = useRef(cartSeatIds.length);
  cartLenRef.current = cartSeatIds.length;
  const hasPendingCheckoutRef = useRef(Boolean(pendingCheckout));
  hasPendingCheckoutRef.current = Boolean(pendingCheckout);
  const activeNavRef = useRef(activeNav);
  activeNavRef.current = activeNav;
  const skipNextUrlPushRef = useRef(false);

  // Official Flagship Landing (`/`) & Full Schedule (`/lich-dien`) routes
  const [isLandingPreview, setIsLandingPreview] = useState(() =>
    typeof window !== 'undefined'
      ? isLandingPreviewPath(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        )
      : true,
  );
  const [isSchedulePreview, setIsSchedulePreview] = useState(() =>
    typeof window !== 'undefined' ? isSchedulePreviewPath(window.location.pathname) : false,
  );
  const [scheduleCategory, setScheduleCategory] = useState<ScheduleRouteCategory>(() =>
    typeof window !== 'undefined'
      ? extractScheduleCategoryFromLocation(window.location.pathname, window.location.search)
      : 'all',
  );
  const [isPolicyPreview, setIsPolicyPreview] = useState(() =>
    typeof window !== 'undefined' ? isPolicyPreviewPath(window.location.pathname) : false,
  );
  const [isRulesPreview, setIsRulesPreview] = useState(() =>
    typeof window !== 'undefined' ? isRulesPreviewPath(window.location.pathname) : false,
  );
  const [isBlogPreview, setIsBlogPreview] = useState(() =>
    typeof window !== 'undefined' ? isBlogPreviewPath(window.location.pathname) : false,
  );
  const [blogSlug, setBlogSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractBlogSlugFromLocation(window.location.pathname) : null,
  );
  const isAnyPreview =
    isLandingPreview || isSchedulePreview || isPolicyPreview || isRulesPreview || isBlogPreview;
  const [landingVisitedOnce, setLandingVisitedOnce] = useState(false);
  const isLandingPreviewRef = useRef(isLandingPreview);
  isLandingPreviewRef.current = isLandingPreview;
  const isSchedulePreviewRef = useRef(isSchedulePreview);
  isSchedulePreviewRef.current = isSchedulePreview;
  const isPolicyPreviewRef = useRef(isPolicyPreview);
  isPolicyPreviewRef.current = isPolicyPreview;
  const isRulesPreviewRef = useRef(isRulesPreview);
  isRulesPreviewRef.current = isRulesPreview;
  const isBlogPreviewRef = useRef(isBlogPreview);
  isBlogPreviewRef.current = isBlogPreview;

  // Strict viewport gating so Mobile never mounts/downloads hidden Desktop UI images (and vice-versa)!
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const isAdminActive = activeNav === 'admin';
  // Only mount Three.js 3D immediately on Desktop when landing directly on a show URL;
  // keep Editorial Homepage `/`, Schedule `/lich-dien`, Blog `/blog`, Mobile < 1024px & Admin zero-3D overhead until user enters 3D.
  const [shouldMount3D, setShouldMount3D] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 1024 &&
        !isAdminActive &&
        !isLandingPreviewPath(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        ) &&
        !isSchedulePreviewPath(window.location.pathname) &&
        !isPolicyPreviewPath(window.location.pathname) &&
        !isRulesPreviewPath(window.location.pathname) &&
        !isBlogPreviewPath(window.location.pathname)
      : false
  );

  // Centralized html/body scroll & class lifecycle for Editorial Homepage `/`, Schedule `/lich-dien`, Policy `/chinh-sach`, Rules `/quy-dinh-tham-gia-show` & Blog `/blog`
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    if (isAnyPreview) {
      html.classList.add('mmv30-active');
      body.classList.add('mmv30-active');
      html.classList.remove('mmv29-boot');
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } else {
      html.classList.remove('mmv30-active', 'mmv30-lock-scroll', 'mmv29-boot');
      body.classList.remove('mmv30-active');
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [isAnyPreview, isLandingPreview, isSchedulePreview, isPolicyPreview, isRulesPreview, isBlogPreview]);

  // Bridge TopNavBar / MobileExperience / SecondaryViews nav clicks (`home` -> `/`, `schedule` -> `/lich-dien`)
  useEffect(() => {
    if (activeNav === 'home') {
      const cleanSearch =
        typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
      setLandingVisitedOnce(true);
      skipNextUrlPushRef.current = true;
      setHasPickedShow(false);
      setMapPanelOpen(false);
      setActiveNav('seats');
      setIsSchedulePreview(false);
      setIsPolicyPreview(false);
      setIsRulesPreview(false);
      setIsBlogPreview(false);
      setBlogSlug(null);
      setIsLandingPreview(true);
      if (typeof window !== 'undefined') {
        const nextUrl = `${LANDING_HOME_PATH}${cleanSearch}`;
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.pushState({ momangLandingV30: true }, '', nextUrl);
        }
      }
    } else if (activeNav === 'schedule') {
      const cleanSearch =
        typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
      setLandingVisitedOnce(true);
      skipNextUrlPushRef.current = true;
      setMapPanelOpen(false);
      setActiveNav('seats');
      setIsLandingPreview(false);
      setIsPolicyPreview(false);
      setIsRulesPreview(false);
      setIsBlogPreview(false);
      setBlogSlug(null);
      setScheduleCategory('all');
      setIsSchedulePreview(true);
      if (typeof window !== 'undefined') {
        const nextUrl = `${SCHEDULE_PAGE_PATH}${cleanSearch}`;
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.pushState({ momangScheduleV30: true }, '', nextUrl);
        }
      }
    }
  }, [activeNav, setActiveNav, setHasPickedShow, setMapPanelOpen]);

  // Auto-exit Editorial routes when BookingModal post-payment or `?order=...` navigates to `my-tickets`
  useEffect(() => {
    if (!isAnyPreview || activeNav !== 'my-tickets') return;
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(buildCleanShowSearch(window.location.search));
      params.set('view', 'my-tickets');
      window.history.pushState({ momangMyTickets: true }, '', `/?${params.toString()}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
  }, [isAnyPreview, activeNav]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Safety guard: never leave direct-link splash stuck if live catalog request times out or fails offline
  useEffect(() => {
    if (!isResolvingShowSlug) return;
    const t = window.setTimeout(() => setIsResolvingShowSlug(false), 3800);
    return () => window.clearTimeout(t);
  }, [isResolvingShowSlug]);

  // Deep-link `/<show-slug>` (or `/shows/<slug>`, `/?show=...`) on initial load:
  // CRITICAL: NEVER match against static DEMO_SHOWS while live backend is active — wait for
  // live `/api/v1/shows` (`backendConnected === true`) so real PostgreSQL show UUIDs are matched
  // instead of stale demo IDs that would get overwritten back to shows[0]!
  useEffect(() => {
    const slug = initialUrlShowSlugRef.current;
    if (!slug || shows.length === 0) return;

    const mustWaitForLiveCatalog = !backendConnected && (isHuyBackendActive() || !isStaticDemoHost());
    if (mustWaitForLiveCatalog) return;

    const matched = findShowBySlugOrId(shows, slug);
    const cleanSearch =
      typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';

    if (matched) {
      initialUrlShowSlugRef.current = null;
      skipNextUrlPushRef.current = true;
      if (selectedShowId !== matched.id || !hasPickedShow) {
        selectShow(matched.id);
      }
      setActiveNav('seats');
      setMobileViewMode('2d');
      setMapPanelOpen(true);
      setIsResolvingShowSlug(false);
      document.title = `${matched.title} | Mơ Màng Show Tam Đảo`;
      if (typeof window !== 'undefined' && matched.slug) {
        const canonicalPath = `/${encodeURIComponent(matched.slug.trim())}`;
        if (window.location.pathname !== canonicalPath || window.location.search !== cleanSearch) {
          window.history.replaceState(
            { ...(window.history.state ?? {}), momangShowSlug: matched.slug.trim() },
            '',
            `${canonicalPath}${cleanSearch}`,
          );
        }
      }
    } else if (backendConnected || isStaticDemoHost()) {
      // Live catalog loaded and slug doesn't match any active show -> return cleanly to Homepage `/`
      initialUrlShowSlugRef.current = null;
      skipNextUrlPushRef.current = true;
      setHasPickedShow(false);
      setIsSchedulePreview(false);
      setIsLandingPreview(true);
      setIsResolvingShowSlug(false);
      if (typeof window !== 'undefined') {
        window.history.replaceState(
          { ...(window.history.state ?? {}), momangLandingV30: true },
          '',
          `/${cleanSearch}`,
        );
      }
    }
  }, [
    shows,
    backendConnected,
    selectedShowId,
    hasPickedShow,
    selectShow,
    setActiveNav,
    setMobileViewMode,
    setMapPanelOpen,
    setHasPickedShow,
  ]);

  // Sync clean per-show URL `momangshow.vn/<slug>` when inside a show, and `/` when on Home
  useEffect(() => {
    if (typeof window === 'undefined' || isAdminActive || isAnyPreview) return;
    if (initialUrlShowSlugRef.current) return; // wait for initial deep-link resolution first
    const curPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (RESERVED_STOREFRONT_PATHS.has(curPath.toLowerCase()) && curPath !== '/') return;
    const cleanSearch = buildCleanShowSearch(window.location.search);

    if (hasPickedShow) {
      const currentShow = shows.find((sh) => sh.id === selectedShowId);
      const slug = currentShow?.slug?.trim();
      if (currentShow && slug) {
        const targetPath = `/${encodeURIComponent(slug)}`;
        if (curPath !== targetPath || window.location.search !== cleanSearch) {
          const nextUrl = `${targetPath}${cleanSearch}`;
          if (skipNextUrlPushRef.current) {
            window.history.replaceState({ momangShowSlug: slug }, '', nextUrl);
          } else {
            window.history.pushState({ momangShowSlug: slug }, '', nextUrl);
          }
        }
        document.title = `${currentShow.title} | Mơ Màng Show Tam Đảo`;
      }
      } else if (activeNav !== 'my-tickets') {
      if (curPath !== '/' || window.location.search !== cleanSearch) {
        const nextUrl = `/${cleanSearch}`;
        if (skipNextUrlPushRef.current) {
          window.history.replaceState({ momangHome: true }, '', nextUrl);
        } else {
          window.history.pushState({ momangHome: true }, '', nextUrl);
        }
      }
      document.title = 'Mơ Màng Show · Tam Đảo — Đêm nhạc trên mây';
    }
    skipNextUrlPushRef.current = false;
  }, [hasPickedShow, selectedShowId, shows, isAdminActive, isAnyPreview, activeNav]);

  // Arm mobile swipe-back / hardware Back guard while inside a show so users return cleanly to momangshow.vn Home
  // instead of being kicked out of the website!
  const armMobileExitGuard = () => {
    if (typeof window === 'undefined' || backGuardArmedRef.current) {
      return;
    }
    backGuardArmedRef.current = true;
    window.history.pushState(
      { ...(window.history.state ?? {}), momangMobileExitGuard: true },
      '',
      window.location.href,
    );
  };

  // Arm Trang chủ exit confirmation guard so pressing Back/Exit on Home prompts "Bạn có muốn thoát trang không?"
  const armHomeExitGuard = () => {
    if (typeof window === 'undefined' || homeExitGuardArmedRef.current || allowingRealExitRef.current) {
      return;
    }
    const curState = window.history.state as Record<string, unknown> | null;
    if (curState && curState.momangHomeExitGuard === true) {
      homeExitGuardArmedRef.current = true;
      return;
    }
    homeExitGuardArmedRef.current = true;
    window.history.pushState(
      { ...(curState ?? {}), momangHomeExitGuard: true },
      '',
      window.location.href,
    );
  };

  useEffect(() => {
    if (typeof window === 'undefined' || isAdminActive) return;

    const onPopState = () => {
      if (allowingRealExitRef.current) {
        return;
      }

      const curPath = window.location.pathname;
      const curSearch = window.location.search;
      const curHash = window.location.hash;

      // 1. Navigating to Full Schedule `/lich-dien` (and category sub-pages), Terms `/chinh-sach`, or Show Rules `/quy-dinh-tham-gia-show`
      if (isSchedulePreviewPath(curPath)) {
        setLandingVisitedOnce(true);
        setIsLandingPreview(false);
        setIsPolicyPreview(false);
        setIsRulesPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        setScheduleCategory(extractScheduleCategoryFromLocation(curPath, curSearch));
        setIsSchedulePreview(true);
        return;
      }

      if (isPolicyPreviewPath(curPath)) {
        setLandingVisitedOnce(true);
        setIsLandingPreview(false);
        setIsSchedulePreview(false);
        setIsRulesPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        setIsPolicyPreview(true);
        return;
      }

      if (isRulesPreviewPath(curPath)) {
        setLandingVisitedOnce(true);
        setIsLandingPreview(false);
        setIsSchedulePreview(false);
        setIsPolicyPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        setIsRulesPreview(true);
        return;
      }

      if (isBlogPreviewPath(curPath)) {
        setLandingVisitedOnce(true);
        setIsLandingPreview(false);
        setIsSchedulePreview(false);
        setIsPolicyPreview(false);
        setIsRulesPreview(false);
        setBlogSlug(extractBlogSlugFromLocation(curPath));
        setIsBlogPreview(true);
        return;
      }

      // 2. Navigating to Homepage `/` (or already on `/` pressing Back -> confirm exit!)
      if (isLandingPreviewPath(curPath, curSearch, curHash)) {
        if (isLandingPreviewRef.current) {
          if (homeExitGuardArmedRef.current) {
            homeExitGuardArmedRef.current = false;
            setHomeExitConfirmOpen(true);
          }
          return;
        }
        // Returning from inside a show on Mobile with held seats / pending PayOS QR -> confirm first!
        if (
          isMobileViewport &&
          !isSchedulePreviewRef.current &&
          !isPolicyPreviewRef.current &&
          !isRulesPreviewRef.current &&
          !isBlogPreviewRef.current
        ) {
          backGuardArmedRef.current = false;
          const hasPendingWork = cartLenRef.current > 0 || hasPendingCheckoutRef.current;
          if (hasPendingWork) {
            setMobileExitConfirmOpen(true);
            return;
          }
        }
        skipNextUrlPushRef.current = true;
        focusSeat(null);
        setLandingVisitedOnce(true);
        setHasPickedShow(false);
        setActiveNav('seats');
        setMobileViewMode('2d');
        setIsSchedulePreview(false);
        setIsPolicyPreview(false);
        setIsRulesPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        setIsLandingPreview(true);
        homeExitGuardArmedRef.current = false;
        window.setTimeout(() => armHomeExitGuard(), 40);
        return;
      }

      // 3. Navigating to `/?view=my-tickets` or a direct show `/<slug>`
      const params = new URLSearchParams(curSearch);
      const st = window.history.state as Record<string, unknown> | null;
      if (params.get('view') === 'my-tickets' || st?.momangMyTickets) {
        setIsLandingPreview(false);
        setIsSchedulePreview(false);
        setIsPolicyPreview(false);
        setIsRulesPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        setActiveNav('my-tickets');
        return;
      }

      const slugFromUrl = extractShowSlugFromLocation(curPath, curSearch);
      if (slugFromUrl) {
        setIsLandingPreview(false);
        setIsSchedulePreview(false);
        setIsPolicyPreview(false);
        setIsRulesPreview(false);
        setIsBlogPreview(false);
        setBlogSlug(null);
        skipNextUrlPushRef.current = true;
        const matched = findShowBySlugOrId(useVenueStore.getState().shows, slugFromUrl);
        if (matched) {
          selectShow(matched.id);
          setHasPickedShow(true);
          setActiveNav('seats');
          setMobileViewMode('2d');
          setMapPanelOpen(true);
          if (!isMobileViewport) {
            setShouldMount3D(true);
          }
        }
        return;
      }

      // Fallback -> return cleanly to Homepage `/`
      setLandingVisitedOnce(true);
      setIsSchedulePreview(false);
      setIsPolicyPreview(false);
      setIsRulesPreview(false);
      setIsBlogPreview(false);
      setBlogSlug(null);
      setIsLandingPreview(true);
      setHasPickedShow(false);
      setActiveNav('seats');
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [isMobileViewport, isAdminActive, focusSeat, selectShow, setActiveNav, setHasPickedShow, setMobileViewMode]);

  // Arm Trang chủ exit guard when visiting Editorial Homepage `/` so pressing Back prompts "Bạn có muốn thoát trang không?"
  useEffect(() => {
    if (typeof window === 'undefined' || isAdminActive || !isLandingPreview) {
      if (!isLandingPreview) homeExitGuardArmedRef.current = false;
      return;
    }
    armHomeExitGuard();
    const onFirstGesture = () => {
      if (isLandingPreviewRef.current && !homeExitGuardArmedRef.current && !allowingRealExitRef.current) {
        armHomeExitGuard();
      }
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    return () => window.removeEventListener('pointerdown', onFirstGesture);
  }, [isLandingPreview, isAdminActive]);

  const handleStayOnHome = () => {
    setHomeExitConfirmOpen(false);
    armHomeExitGuard();
  };

  const handleConfirmLeaveSite = () => {
    setHomeExitConfirmOpen(false);
    homeExitGuardArmedRef.current = false;
    allowingRealExitRef.current = true;
    if (typeof window !== 'undefined') {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.close();
      }
    }
  };

  // Arm guard when user enters a show or holds seats on Mobile so Back returns to momangshow.vn Home
  useEffect(() => {
    if (!isMobileViewport || isAdminActive) return;
    if (hasPickedShow || cartSeatIds.length > 0 || isBookingModalOpen || Boolean(pendingCheckout)) {
      armMobileExitGuard();
    }
  }, [isMobileViewport, isAdminActive, hasPickedShow, cartSeatIds.length, isBookingModalOpen, pendingCheckout]);

  // Warn before closing/reloading tab if user has seats held or payment QR open
  useEffect(() => {
    if (typeof window === 'undefined' || isAdminActive) return;
    const hasActiveBookingFlow =
      cartSeatIds.length > 0 || isBookingModalOpen || Boolean(pendingCheckout);
    if (!hasActiveBookingFlow) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [cartSeatIds.length, isBookingModalOpen, pendingCheckout, isAdminActive]);

  const handleStayOnBooking = () => {
    setMobileExitConfirmOpen(false);
    armMobileExitGuard();
  };

  // Requirement #1: Pressing "Thoát" ALWAYS returns cleanly to Trang chủ momangshow.vn (NEVER kicks out of the site!)
  const handleConfirmMobileExit = () => {
    setMobileExitConfirmOpen(false);
    backGuardArmedRef.current = false;
    setBookingModalOpen(false);
    if (cartSeatIds.length > 0 && !pendingCheckout) {
      void clearCart();
    }
    skipNextUrlPushRef.current = true;
    focusSeat(null);
    setLandingVisitedOnce(true);
    setActiveNav('seats');
    setMobileViewMode('2d');
    setHasPickedShow(false);
    setIsSchedulePreview(false);
    setIsLandingPreview(true);
    if (typeof window !== 'undefined') {
      const cleanSearch = buildCleanShowSearch(window.location.search);
      window.history.replaceState({ momangLandingV30: true }, '', `${LANDING_HOME_PATH}${cleanSearch}`);
    }
  };

  useEffect(() => {
    if (shouldMount3D || isAdminActive || isAnyPreview) return;
    if (!isMobileViewport || mobileViewMode === '3d') {
      const raf = requestAnimationFrame(() => setShouldMount3D(true));
      return () => cancelAnimationFrame(raf);
    }
  }, [shouldMount3D, isAdminActive, isAnyPreview, isMobileViewport, mobileViewMode]);

  // SPA navigation handlers between Editorial Homepage (`/`), Full Schedule (`/lich-dien`), and Real 3D Booking Flow
  const handleLandingOpenBooking = () => {
    handleLandingOpenSchedule();
  };

  // Clicking ANY show card from `/` or `/lich-dien` opens the 2D Seat Map first (customers can switch to "Xem Sơ Đồ 3D" anytime!)
  const handleLandingSelectShow = (show: ShowEvent) => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    selectShow(show.id);
    setHasPickedShow(true);
    setActiveNav('seats');
    setMobileViewMode('2d');
    setMapPanelOpen(true);
    if (!isMobileViewport) {
      setShouldMount3D(true);
    }
    const targetPath = show.slug?.trim() ? `/${encodeURIComponent(show.slug.trim())}` : '/';
    if (typeof window !== 'undefined') {
      window.history.pushState({ momangShowSlug: show.slug?.trim() || show.id }, '', `${targetPath}${cleanSearch}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
  };

  const handleLandingOpen2D3D = () => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    const liveShows = filterVisiblePublicShows(useVenueStore.getState().shows);
    const chosen =
      liveShows.find((s) => s.id === selectedShowId && getShowLifecycle(s).isBookable) ??
      liveShows.find((s) => getShowLifecycle(s).isBookable) ??
      liveShows[0];
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (chosen) {
      selectShow(chosen.id);
      setHasPickedShow(true);
      setActiveNav('seats');
      setMapPanelOpen(false);
      setMobileViewMode('3d');
      setShouldMount3D(true);
      const targetPath = chosen.slug?.trim() ? `/${encodeURIComponent(chosen.slug.trim())}` : '/';
      if (typeof window !== 'undefined') {
        window.history.pushState({ momangShowSlug: chosen.slug?.trim() || chosen.id }, '', `${targetPath}${cleanSearch}`);
      }
      setIsLandingPreview(false);
      setIsSchedulePreview(false);
      setIsPolicyPreview(false);
      setIsRulesPreview(false);
      setIsBlogPreview(false);
      setBlogSlug(null);
    } else {
      handleLandingOpenSchedule();
    }
  };

  const handleLandingOpenMyTickets = () => {
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    setHasPickedShow(false);
    setActiveNav('my-tickets');
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(buildCleanShowSearch(window.location.search));
      params.set('view', 'my-tickets');
      window.history.pushState({ momangMyTickets: true }, '', `/?${params.toString()}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
  };

  const navigateToScheduleCategory = (category: ScheduleRouteCategory) => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    const nextPath = getSchedulePathForCategory(category);
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      const nextUrl = `${nextPath}${cleanSearch}`;
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.pushState({ momangScheduleV30: true, scheduleCategory: category }, '', nextUrl);
      }
    }
    setIsLandingPreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
    setScheduleCategory(category);
    setIsSchedulePreview(true);
  };

  const handleLandingOpenSchedule = () => {
    navigateToScheduleCategory('all');
  };

  const handleLandingOpenPolicy = () => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      window.history.pushState({ momangPolicyV30: true }, '', `${POLICY_PAGE_PATH}${cleanSearch}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
    setIsPolicyPreview(true);
  };

  const handleLandingOpenRules = () => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      window.history.pushState({ momangRulesV30: true }, '', `${RULES_PAGE_PATH}${cleanSearch}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
    setIsRulesPreview(true);
  };

  const handleLandingOpenBlog = (slug: string | null = null) => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    const nextSlug = slug?.trim() ? slug.trim() : null;
    const nextPath = nextSlug
      ? `${BLOG_PAGE_PATH}/${encodeURIComponent(nextSlug)}`
      : BLOG_PAGE_PATH;
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      window.history.pushState({ momangBlogV30: true, blogSlug: nextSlug }, '', `${nextPath}${cleanSearch}`);
    }
    setIsLandingPreview(false);
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setBlogSlug(nextSlug);
    setIsBlogPreview(true);
  };

  const handleScheduleBackToLanding = () => {
    const cleanSearch = typeof window !== 'undefined' ? buildCleanShowSearch(window.location.search) : '';
    setLandingVisitedOnce(true);
    skipNextUrlPushRef.current = true;
    if (typeof window !== 'undefined') {
      window.history.pushState({ momangLandingV30: true }, '', `${LANDING_HOME_PATH}${cleanSearch}`);
    }
    setIsSchedulePreview(false);
    setIsPolicyPreview(false);
    setIsRulesPreview(false);
    setIsBlogPreview(false);
    setBlogSlug(null);
    setIsLandingPreview(true);
  };

  useEffect(() => {
    void refreshShowsFromServer();
    void captureReferralFromUrl();
    if (typeof window === 'undefined') return;

    if (window.location.pathname === '/admin' || window.location.hash === '#admin') {
      if (isHuyBackendActive()) {
        const huyAdminUrl = getHuyAdminUrl();
        if (huyAdminUrl) {
          window.location.replace(huyAdminUrl);
          return;
        }
      }
      setActiveNav('admin');
      return;
    }

    // Restore logged-in Sales nhà / CTV ngoài / Đại Lý The Q referral attribution & refresh JWT silently on page load
    const savedSeller = getSavedSellerSession();
    if (savedSeller) {
      if (savedSeller.sellerCode) {
        applySellerReferral(
          savedSeller.sellerCode,
          savedSeller.fullName,
          savedSeller.agencyType === 'CTV'
            ? 'CTV ngoài (CTV)'
            : savedSeller.agencyType === 'AGENCY'
              ? 'Đại Lý The Q'
              : 'Sales nhà',
        );
      }
      void sellerFetchMyKpi().then((res) => {
        if (res.ok && res.kpi?.seller && res.kpi.seller.isActive) {
          applySellerReferral(
            res.kpi.seller.code,
            res.kpi.seller.name,
            res.kpi.seller.agencyType === 'CTV'
              ? 'CTV ngoài (CTV)'
              : res.kpi.seller.agencyType === 'AGENCY'
                ? 'Đại Lý The Q'
                : 'Sales nhà',
          );
        }
      });
    }

    // Deep-link to `/?view=my-tickets` directly
    const initialParams = new URLSearchParams(window.location.search);
    if (initialParams.get('view') === 'my-tickets') {
      setIsLandingPreview(false);
      setIsSchedulePreview(false);
      setActiveNav('my-tickets');
    }

    // Deep-link to Sales nhà / CTV ngoài / Đại Lý The Q login & KPI portal (`?seller=1`, `#sale`, `#ctv`, `#theq`, `/sale`, `/ctv`, `/theq`)
    if (
      initialParams.get('seller') === '1' ||
      window.location.hash === '#sale' ||
      window.location.hash === '#ctv' ||
      window.location.hash === '#theq' ||
      window.location.pathname === '/sale' ||
      window.location.pathname === '/ctv' ||
      window.location.pathname === '/theq'
    ) {
      setSellerPortalOpen(true);
    }

    // Deep-link handler for Gmail / Zalo OA (?ticketOrder=...&token=...) and PayOS return/cancel URLs (?order=...&return=1|cancel=1)
    // SECURITY RULE (FRONTEND-INTEGRATION.md Step 8): NEVER trust URL params to mark PAID — always verify via server API!
    const params = new URLSearchParams(window.location.search);
    const deepOrderCode = (params.get('ticketOrder') || params.get('order') || '').trim().toUpperCase();
    const deepToken = (params.get('token') || '').trim();
    const paymentFlag = (params.get('payment') || '').trim().toLowerCase();
    const isCancelReturn = paymentFlag === 'cancel' || params.get('cancel') === '1';

    if (deepOrderCode) {
      // Strip sensitive viewToken / return flags from visible browser URL right away
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('ticketOrder');
      cleanUrl.searchParams.delete('order');
      cleanUrl.searchParams.delete('token');
      cleanUrl.searchParams.delete('payment');
      cleanUrl.searchParams.delete('return');
      cleanUrl.searchParams.delete('cancel');
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

      if (isCancelReturn) {
        setToast(`Bạn vừa quay lại từ cổng PayOS (đơn ${deepOrderCode}).`);
        setBookingModalOpen(true);
        return;
      }

      void fetchOrderStatusApi(deepOrderCode, deepToken || undefined).then((res) => {
        if (res.ok && res.order) {
          if (res.order.paymentStatus === 'paid') {
            recordPaidOrder(res.order);
            setActiveNav('my-tickets');
          } else if (res.order.paymentStatus === 'pending') {
            setToast(`Đơn ${deepOrderCode} đang chờ xác nhận thanh toán từ máy chủ PayOS.`);
            setBookingModalOpen(true);
          } else {
            setToast(`Đơn ${deepOrderCode} đã ở trạng thái ${res.order.paymentStatus}.`);
          }
        } else {
          setToast(res.error || `Không thể mở vé của đơn ${deepOrderCode}.`);
        }
      });
    }
  }, [
    refreshShowsFromServer,
    captureReferralFromUrl,
    setActiveNav,
    recordPaidOrder,
    setToast,
    setBookingModalOpen,
    applySellerReferral,
    setSellerPortalOpen,
  ]);

  // Keep the active show room joined across desktop + mobile (2D & 3D) so switching 3D <-> 2D never drops realtime updates
  const activeShowIdForSocket =
    selectedShowId && (!isHuyBackendActive() || backendConnected)
      ? selectedShowId
      : undefined;
  const activeShowIdRef = useRef<string | undefined>(activeShowIdForSocket);
  activeShowIdRef.current = activeShowIdForSocket;
  const realtimeChannelRef = useRef<SeatSyncChannel | null>(null);
  const [realtimeEpoch, setRealtimeEpoch] = useState(0);

  // If Huy's /api/v1 backend is auto-discovered at runtime (on custom staging domains), immediately upgrade the socket channel
  useEffect(() => {
    return onHuyBackendActivated(() => {
      setRealtimeEpoch((n) => n + 1);
    });
  }, []);

  // Auto-refresh live show list when opening "Lịch diễn" or returning to tab so newly published Admin shows appear immediately
  useEffect(() => {
    if (activeNav === 'schedule') {
      pruneEndedShows();
      void refreshShowsFromServer();
    }
  }, [activeNav, pruneEndedShows, refreshShowsFromServer]);

  useEffect(() => {
    const syncNow = () => {
      pruneEndedShows();
      void refreshShowsFromServer({
        forceResyncSelectedShow: Boolean(activeShowIdRef.current),
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    // 15s lightweight fallback seat sync (matches Admin POS & Seat Map) so even restricted networks stay synced
    const seatFallbackTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && activeShowIdRef.current) {
        void syncServerShowState(activeShowIdRef.current, { lightweightResync: true });
      }
    }, 15_000);
    // Gentle catalog fallback sync while tab is visible in case a corporate firewall blocks WebSockets
    const fallbackTimer = window.setInterval(() => {
      pruneEndedShows();
      if (document.visibilityState === 'visible') {
        void refreshShowsFromServer();
      }
    }, 45_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(seatFallbackTimer);
      window.clearInterval(fallbackTimer);
    };
  }, [pruneEndedShows, refreshShowsFromServer, syncServerShowState]);

  // Exact auto-hide timer: the moment the soonest active show crosses its Vietnam end time, hide it immediately
  useEffect(() => {
    if (shows.length === 0) return;
    const nowMs = Date.now();
    let soonestEndMs: number | null = null;
    for (const sh of shows) {
      const endMs = getShowEndTimestampMs(sh);
      if (endMs === null) continue;
      if (endMs <= nowMs) {
        pruneEndedShows(nowMs);
        return;
      }
      if (soonestEndMs === null || endMs < soonestEndMs) {
        soonestEndMs = endMs;
      }
    }
    if (soonestEndMs === null) return;
    // Cap timeout at 1 hour to stay well within 32-bit setTimeout bounds and re-check cleanly
    const delayMs = Math.min(3_600_000, Math.max(1_000, soonestEndMs - nowMs + 500));
    const timer = window.setTimeout(() => {
      pruneEndedShows();
      if (document.visibilityState === 'visible') {
        void refreshShowsFromServer();
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [shows, pruneEndedShows, refreshShowsFromServer]);

  // Keep a single persistent Socket.IO / WebSocket connection alive so show switches NEVER drop `shows:updated` broadcasts
  useEffect(() => {
    const channel = createSeatSyncChannel(
      (msg) => {
        if (msg.type === 'seat_delta' && msg.showId && msg.delta) {
          applySeatStatusDelta(msg.showId, msg.delta);
        } else if (msg.type === 'seat_update' && msg.showId && msg.statuses) {
          applyRemoteStatusUpdate(msg.showId, msg.statuses, msg.overrides);
        } else if (msg.type === 'shows_update') {
          const currentActiveId = activeShowIdRef.current;
          const affectsActiveSeatMap = Boolean(
            currentActiveId &&
              (msg.showId === currentActiveId || msg.showId === '*' || !msg.showId) &&
              msg.action !== 'DELETED' &&
              msg.action !== 'POSTER_UPDATED',
          );
          void refreshShowsFromServer({ forceResyncSelectedShow: affectsActiveSeatMap });
        }
      },
      {
        showId: activeShowIdRef.current,
        onReconnectResync: () => {
          void refreshShowsFromServer({ forceResyncSelectedShow: Boolean(activeShowIdRef.current) });
        },
      }
    );
    realtimeChannelRef.current = channel;
    return () => {
      channel.disconnect();
      if (realtimeChannelRef.current === channel) {
        realtimeChannelRef.current = null;
      }
    };
  }, [
    realtimeEpoch,
    applyRemoteStatusUpdate,
    applySeatStatusDelta,
    refreshShowsFromServer,
  ]);

  // Update active show room & sync seats whenever the selected live show changes (without disconnecting Socket.IO)
  useEffect(() => {
    realtimeChannelRef.current?.setShowId(activeShowIdForSocket);
    if (activeShowIdForSocket) {
      void syncServerShowState(activeShowIdForSocket);
    }
  }, [activeShowIdForSocket, syncServerShowState]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toastMessage, setToast]);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__MOMANG_STORE__ = useVenueStore;
    return () => {
      delete win.__MOMANG_STORE__;
    };
  }, []);

  return (
    <>
      {isLandingPreview && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#0d1128' }} />}>
          <MomangLandingV30
            skipIntroInitially={landingVisitedOnce}
            onOpenBooking={handleLandingOpenBooking}
            onSelectShow={handleLandingSelectShow}
            onOpen2D3D={handleLandingOpen2D3D}
            onOpenMyTickets={handleLandingOpenMyTickets}
            onOpenSchedule={handleLandingOpenSchedule}
            onOpenBlog={() => handleLandingOpenBlog(null)}
            onOpenPolicy={handleLandingOpenPolicy}
            onOpenRules={handleLandingOpenRules}
            onOpenSellerPortal={() => setSellerPortalOpen(true)}
          />
        </Suspense>
      )}

      {isSchedulePreview && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#0d1128' }} />}>
          <MomangScheduleV30
            routeCategory={scheduleCategory}
            onChangeRouteCategory={navigateToScheduleCategory}
            onBackHome={handleScheduleBackToLanding}
            onSelectShow3D={handleLandingSelectShow}
            onOpenMyTickets={handleLandingOpenMyTickets}
            onOpenBlog={() => handleLandingOpenBlog(null)}
            onOpenPolicy={handleLandingOpenPolicy}
            onOpenRules={handleLandingOpenRules}
            onOpenSellerPortal={() => setSellerPortalOpen(true)}
          />
        </Suspense>
      )}

      {isPolicyPreview && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#0d1128' }} />}>
          <MomangPolicyV30
            onBackHome={handleScheduleBackToLanding}
            onOpenSchedule={handleLandingOpenSchedule}
            onOpenMyTickets={handleLandingOpenMyTickets}
            onOpenBlog={() => handleLandingOpenBlog(null)}
            onOpenRules={handleLandingOpenRules}
            onOpenSellerPortal={() => setSellerPortalOpen(true)}
          />
        </Suspense>
      )}

      {isRulesPreview && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#0d1128' }} />}>
          <MomangRulesV30
            onBackHome={handleScheduleBackToLanding}
            onOpenSchedule={handleLandingOpenSchedule}
            onOpenMyTickets={handleLandingOpenMyTickets}
            onOpenBlog={() => handleLandingOpenBlog(null)}
            onOpenPolicy={handleLandingOpenPolicy}
            onOpenSellerPortal={() => setSellerPortalOpen(true)}
          />
        </Suspense>
      )}

      {isBlogPreview && (
        <Suspense fallback={<div style={{ minHeight: '100svh', background: '#0d1128' }} />}>
          <MomangBlogV30
            activeSlug={blogSlug}
            onNavigateBlog={handleLandingOpenBlog}
            onBackHome={handleScheduleBackToLanding}
            onOpenSchedule={handleLandingOpenSchedule}
            onSelectShow={handleLandingSelectShow}
            onOpenMyTickets={handleLandingOpenMyTickets}
            onOpenPolicy={handleLandingOpenPolicy}
            onOpenRules={handleLandingOpenRules}
            onOpenSellerPortal={() => setSellerPortalOpen(true)}
          />
        </Suspense>
      )}

      {/* Global BookingModal, SellerPortalModal, CSKH Support Widget & Toast stay usable on V30 preview routes! */}
      {isAnyPreview && <FloatingSupportWidget isMobileViewport={isMobileViewport} isPreviewRoute />}

      {isAnyPreview && isSellerPortalOpen && (
        <div className="relative z-[330]">
          <Suspense fallback={null}>
            <SellerPortalModal />
          </Suspense>
        </div>
      )}

      {isAnyPreview && isBookingModalOpen && (
        <div className="relative z-[340]">
          <Suspense fallback={null}>
            <BookingModal />
          </Suspense>
        </div>
      )}

      {isAnyPreview && toastMessage && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-[360] w-max max-w-[90vw] px-4 py-2 rounded-2xl spatial-glass border border-[#E8B951]/55 text-xs font-medium text-[#F9DE91] text-center leading-snug shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Home Exit Confirmation Dialog ("Bạn có muốn thoát trang không?") — rendered at root so it shows above Homepage `/`! */}
      {homeExitConfirmOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[355] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={handleStayOnHome}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[#E8B951]/45 bg-[#0D1526] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#E8B951]/15 border border-[#E8B951]/45 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#F9DE91]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F9DE91]">
                  Bạn có muốn thoát trang không?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-white/80">
                  Bạn đang ở trang chủ đặt vé Mơ Màng Show Tam Đảo. Chọn <strong>Ở lại</strong> để
                  tiếp tục xem lịch diễn hoặc <strong>Thoát trang</strong> để rời khỏi trang này.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleStayOnHome}
                className="gold-cta py-3 rounded-2xl text-xs font-extrabold text-center cursor-pointer active:scale-[0.98]"
              >
                Ở lại
              </button>
              <button
                type="button"
                onClick={handleConfirmLeaveSite}
                className="py-3 rounded-2xl border border-white/25 bg-white/10 hover:bg-white/15 text-xs font-bold text-white text-center cursor-pointer active:scale-[0.98]"
              >
                Thoát trang
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className={`relative w-screen h-[100dvh] bg-[#050912] text-[#F5F5F5] overflow-hidden select-none${isAnyPreview ? ' hidden' : ''}`}
      >
      {/* 1. 100% FULL-BLEED EDGE-TO-EDGE 3D WORLD (paused & hidden while Admin Portal or V30 Preview is open -> 0% GPU/CPU waste!) */}
      <main
        className={`fixed inset-0 w-screen h-[100dvh] z-0 touch-none ${isAdminActive || isAnyPreview ? 'hidden' : ''}`}
      >
        {webglFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 pt-20">
            <div className="max-w-xl w-full space-y-3">
              <div className="text-center text-xs text-amber-300">
                Chế độ dự phòng 2D (WebGL tạm ngưng) — Toàn bộ {ALL_SEATS.length} ghế vẫn chọn và đặt bình thường.
              </div>
              <Suspense fallback={null}>
                <InteractiveSeatMap2D />
              </Suspense>
            </div>
          </div>
        ) : (
          <WebGLErrorBoundary onFail={() => setWebglFailed(true)}>
            {shouldMount3D ? (
              <Suspense fallback={null}>
                <MoMangCanvas paused={isAdminActive || isAnyPreview} />
              </Suspense>
            ) : null}
          </WebGLErrorBoundary>
        )}

        {/* Delicate Top & Bottom Cinema Vignettes for effortless glass legibility */}
        {!isZenFullscreen && !isAdminActive && !isAnyPreview && (
          <>
            <div className="pointer-events-none fixed top-0 inset-x-0 h-28 spatial-vignette-top z-10" />
            <div className="pointer-events-none fixed bottom-0 inset-x-0 h-24 spatial-vignette-bottom z-10" />
          </>
        )}
      </main>

      {/* Seamless Direct Show-Slug Resolution Splash (prevents any flash of legacy entry / 3D loader on F5!) */}
      {isResolvingShowSlug && !isAdminActive && !isAnyPreview && (
        <div
          role="status"
          aria-label="Đang mở sơ đồ ghế Mơ Màng Show"
          className="fixed inset-0 z-[220] flex flex-col items-center justify-center bg-[#060C1B]"
          style={{
            background:
              'radial-gradient(ellipse 75% 55% at 50% 42%, rgba(232,185,81,0.12) 0%, rgba(13,17,40,0.94) 55%, #060C1B 100%)',
          }}
        >
          <img
            src="/images/brand/logo-momang.png"
            alt="Mơ Màng Show"
            width={132}
            height={80}
            className="w-[132px] h-auto block drop-shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
          />
          <div className="mt-2 text-[11px] uppercase tracking-[0.22em] text-[#F8C8A8]/85">
            Mơ Màng Show · Tam Đảo
          </div>
          <div className="mt-5 w-[220px] h-[5px] rounded-full bg-white/12 overflow-hidden">
            <div
              className="w-[38%] h-full rounded-full bg-gradient-to-r from-[#F8C8A8] via-[#F29CC2] to-[#FFFBF8]"
              style={{ animation: 'bs-slide 1.2s ease-in-out infinite' }}
            />
          </div>
          <div className="mt-2.5 text-[11.5px] text-[#E8EDFF]/80">
            Đang mở sơ đồ ghế &amp; giá vé...
          </div>
        </div>
      )}

      {/* Progressive Asset Loading Splash (never blocks Admin Portal, V30 Preview, or direct-link resolution!) */}
      {!isAdminActive && !isAnyPreview && !isResolvingShowSlug && (
        <LoadingOverlay isMobileViewport={isMobileViewport} />
      )}

      {/* 2. DESKTOP FLOATING NAVIGATION, DOCK & 2D PANEL (strictly unmounted & lazy-loaded on < 1024px & while in Admin/Preview!) */}
      {!isMobileViewport && !isAdminActive && !isAnyPreview && (
        <Suspense fallback={null}>
          <TopNavBar />
        </Suspense>
      )}

      {/* 3. EDITORIAL HERO WATERMARK / SEAT INSPECTOR / IMMERSIVE 360° SEAT-VIEW HUD (skip on Mobile 2D/Entry & Preview!) */}
      {!isAdminActive && !isAnyPreview && (!isMobileViewport || mobileViewMode === '3d') && (
        <Suspense fallback={null}>
          <SeatViewHud />
        </Suspense>
      )}

      {!isMobileViewport && !isAdminActive && !isAnyPreview && sceneLoaded && (
        <Suspense fallback={null}>
          <BottomPresetStrip />
        </Suspense>
      )}
      {!isMobileViewport && !isAdminActive && !isAnyPreview && (sceneLoaded || isMapPanelOpen) && (
        <Suspense fallback={null}>
          <RightBookingSidebar />
        </Suspense>
      )}

      {/* Zen Fullscreen Restore Pill */}
      {isZenFullscreen && (
        <button
          type="button"
          onClick={() => setZenFullscreen(false)}
          className="pointer-events-auto fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-40 spatial-glass px-4 py-2 rounded-full text-xs font-semibold text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5" /> Hiện lại giao diện
        </button>
      )}

      {/* Resume Pending PayOS VietQR Pill (UX-2 FIX: never lose VietQR when closing modal, never covers 2D zoom buttons!) */}
      {pendingCheckout && !isBookingModalOpen && activeNav !== 'admin' && (
        <button
          type="button"
          onClick={() => setBookingModalOpen(true)}
          className="pointer-events-auto fixed bottom-[92px] left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:bottom-24 lg:right-4 z-40 max-w-[92vw] px-3.5 py-2.5 rounded-full bg-gradient-to-r from-[#E8B951] to-[#F9DE91] text-[#141008] shadow-2xl border border-white/30 text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer animate-pulse hover:animate-none"
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span className="truncate">Mở lại QR PayOS • {pendingCheckout.order.orderCode}</span>
        </button>
      )}

      {/* Subtle Transient Toast Notification (positioned cleanly below slim Mobile header, wraps cleanly up to 2 lines!) */}
      {toastMessage && (
        <div className="pointer-events-none fixed top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] lg:top-[74px] left-1/2 -translate-x-1/2 z-50 w-max max-w-[90vw] px-4 py-2 rounded-2xl spatial-glass border border-[#E8B951]/55 text-[11.5px] lg:text-xs font-medium text-[#F9DE91] text-center leading-snug line-clamp-2 shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* 6. DEDICATED MOBILE SPATIAL EXPERIENCE (< 1024px, strictly unmounted on Desktop, V30 Preview & during direct-link resolution!) */}
      {isMobileViewport && !isAnyPreview && !isResolvingShowSlug && <MobileExperience />}

      {/* 6b. FLOATING OMNICHANNEL CSKH SUPPORT WIDGET (Mobile & Desktop PC, Admin-configurable!) */}
      {!isAnyPreview && !isResolvingShowSlug && <FloatingSupportWidget isMobileViewport={isMobileViewport} />}

      {/* 7. LAZY-LOADED MODALS, ADMIN PORTAL & EDITORIAL OVERLAYS (zero initial bundle parse cost!) */}
      {activeNav === 'admin' &&
        (isHuyBackendActive() ? (
          <HuyAdminHandoffOverlay onBack={() => setActiveNav('seats')} />
        ) : (
          <Suspense fallback={null}>
            <AdminPortal />
          </Suspense>
        ))}
      {activeNav !== 'seats' &&
        activeNav !== 'admin' &&
        activeNav !== 'home' &&
        activeNav !== 'schedule' && (
        <Suspense fallback={null}>
          <SecondaryViews />
        </Suspense>
      )}
      {isCompareOpen && (
        <Suspense fallback={null}>
          <SeatComparisonModal />
        </Suspense>
      )}
      {!isAnyPreview && isBookingModalOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6">
              <div className="rounded-2xl bg-[#0D1526] border border-[#E8B951]/45 px-6 py-4 text-center shadow-2xl">
                <div className="w-6 h-6 mx-auto mb-2 rounded-full border-2 border-[#E8B951] border-t-transparent animate-spin" />
                <div className="text-xs font-semibold text-[#F9DE91]">
                  Đang mở khung xác nhận &amp; thanh toán...
                </div>
              </div>
            </div>
          }
        >
          <BookingModal />
        </Suspense>
      )}
      {!isAnyPreview && isSellerPortalOpen && (
        <Suspense fallback={null}>
          <SellerPortalModal />
        </Suspense>
      )}

      {/* Mobile Swipe-Back / Exit Confirmation Dialog */}
      {mobileExitConfirmOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={handleStayOnBooking}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[#E8B951]/45 bg-[#0D1526] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#E8B951]/15 border border-[#E8B951]/45 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#F9DE91]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F9DE91]">
                  Quay về trang chủ Mơ Màng Show?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-white/80">
                  {pendingCheckout
                    ? `Đơn ${pendingCheckout.order.orderCode} đang chờ xác nhận thanh toán QR PayOS. Bạn có chắc muốn quay về danh sách đêm nhạc không?`
                    : cartSeatIds.length > 0
                      ? `Bạn đang giữ chỗ ${cartSeatIds.length} ghế (${cartSeatIds.slice(0, 5).join(', ')}${cartSeatIds.length > 5 ? '...' : ''}). Nếu thoát về trang chủ, các ghế đang chọn sẽ được nhả trống.`
                      : 'Bấm thoát sẽ đưa bạn quay lại trang chủ danh sách đêm nhạc Mơ Màng Show.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleStayOnBooking}
                className="gold-cta py-3 rounded-2xl text-xs font-extrabold text-center cursor-pointer active:scale-[0.98]"
              >
                Ở lại đặt vé
              </button>
              <button
                type="button"
                onClick={handleConfirmMobileExit}
                className="py-3 rounded-2xl border border-white/25 bg-white/10 hover:bg-white/15 text-xs font-bold text-white text-center cursor-pointer active:scale-[0.98]"
              >
                Về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  );
}

export default App;
