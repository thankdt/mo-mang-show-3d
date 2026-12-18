import { Component, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { BottomPresetStrip } from '@/components/layout/BottomPresetStrip';
import { MobileExperience } from '@/components/layout/MobileExperience';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { TopNavBar } from '@/components/layout/TopNavBar';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { DEMO_SHOWS } from '@/data/showsData';
import { Workspace2D } from '@/features/booking-2d/Workspace2D';
import { CheckoutPage } from '@/features/checkout/CheckoutPage';
import { ConfirmationPage } from '@/features/checkout/ConfirmationPage';
import { EventDetailPage } from '@/features/event-detail/EventDetailPage';
import { HomePage } from '@/features/home/HomePage';
import { MyTicketsPage } from '@/features/my-tickets/MyTicketsPage';
import { SeatViewHud } from '@/features/seat-view/SeatViewHud';
import { ROUTES, useAppRouter } from '@/router/useAppRouter';
import { connectSeatSyncSocket } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';

// Lazy-load the 1.4MB Three.js/R3F 3D engine ONLY once the user enters 3D or 360° Seat View!
const MoMangCanvas = lazy(() =>
  import('@/scene/MoMangCanvas').then((m) => ({ default: m.MoMangCanvas }))
);

// Lazy-load heavy non-initial modals & editorial views (defers qrcode + 2nd WebGL Canvas until opened!)
const SecondaryViews = lazy(() =>
  import('@/components/pages/SecondaryViews').then((m) => ({ default: m.SecondaryViews }))
);
const BookingModal = lazy(() =>
  import('@/features/booking/BookingModal').then((m) => ({ default: m.BookingModal }))
);
const SeatComparisonModal = lazy(() =>
  import('@/features/comparison/SeatComparisonModal').then((m) => ({ default: m.SeatComparisonModal }))
);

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
      return null;
    }
    return this.props.children;
  }
}

/**
 * 2D-FIRST TICKETING + ON-DEMAND SPATIAL 3D / 360° ARCHITECTURE:
 * - Default mode (`experienceMode === '2d'`): `Workspace2D` is immediately active on Desktop & Mobile with zero 3D overhead.
 * - On-demand 3D (`hasActivated3D === true`): Lazy-mounts `MoMangCanvas` and keeps it preserved (paused with `frameloop="never"` when returning to 2D).
 */
export function App() {
  const { route, replaceRoute } = useAppRouter();

  const experienceMode = useVenueStore((s) => s.experienceMode);
  const uiTheme2D = useVenueStore((s) => s.uiTheme2D);
  const hasActivated3D = useVenueStore((s) => s.hasActivated3D);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const webglFailed = useVenueStore((s) => s.webglFailed);
  const setWebglFailed = useVenueStore((s) => s.setWebglFailed);
  const syncServerShowState = useVenueStore((s) => s.syncServerShowState);
  const applyRemoteStatusUpdate = useVenueStore((s) => s.applyRemoteStatusUpdate);
  const toastMessage = useVenueStore((s) => s.toastMessage);
  const setToast = useVenueStore((s) => s.setToast);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const setZenFullscreen = useVenueStore((s) => s.setZenFullscreen);
  const activeNav = useVenueStore((s) => s.activeNav);
  const isCompareOpen = useVenueStore((s) => s.isCompareOpen);
  const isBookingModalOpen = useVenueStore((s) => s.isBookingModalOpen);

  // Strict viewport gating so Mobile never mounts/downloads hidden Desktop 3D overlays (and vice-versa)!
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const is3DMode = experienceMode === '3d';
  const isLight2D = !is3DMode && uiTheme2D === 'light';
  const isViewportLocked = is3DMode || route.screen === 'seat-selection';
  const was3DRef = useRef(is3DMode);

  useEffect(() => {
    document.documentElement.dataset.theme2d = isLight2D ? 'light' : 'dark';
  }, [isLight2D]);

  const resolvedShow =
    route.screen === 'event-detail' || route.screen === 'seat-selection'
      ? DEMO_SHOWS.find((s) => s.slug === route.showSlug)
      : undefined;

  // Synchronize URL showSlug <-> store selectedShowId (skip while in 3D; sync URL on 3D exit; never ping-pong ShowSwitcherBar)
  useEffect(() => {
    const was3D = was3DRef.current;
    was3DRef.current = is3DMode;

    if (is3DMode) return;
    if (route.screen !== 'event-detail' && route.screen !== 'seat-selection') return;
    if (!resolvedShow) {
      replaceRoute(ROUTES.home());
      return;
    }

    const currentShowId = useVenueStore.getState().selectedShowId;
    if (was3D && currentShowId !== resolvedShow.id) {
      const activeShow = DEMO_SHOWS.find((s) => s.id === currentShowId);
      if (activeShow) {
        replaceRoute(
          route.screen === 'event-detail'
            ? ROUTES.eventDetail(activeShow.slug)
            : ROUTES.seatSelection(activeShow.slug)
        );
        return;
      }
    }

    if (resolvedShow.id !== currentShowId) {
      selectShow(resolvedShow.id);
    }
  }, [is3DMode, route.screen, resolvedShow, selectShow, replaceRoute]);

  // Reset scroll position to top when navigating between scrollable 2D screens
  useEffect(() => {
    if (!is3DMode && route.screen !== 'seat-selection') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [route.screen, route.showSlug, route.checkoutStep, route.orderCode, is3DMode]);

  // Automatic graceful fallback to full 2D workspace if WebGL fails or context is lost
  useEffect(() => {
    if (webglFailed && experienceMode === '3d') {
      setExperienceMode('2d');
      setToast('Thiết bị tạm ngưng WebGL 3D — đã chuyển về Sơ đồ 2D để bạn tiếp tục chọn & đặt vé.');
    }
  }, [webglFailed, experienceMode, setExperienceMode, setToast]);

  useEffect(() => {
    void syncServerShowState(selectedShowId);
    const disconnect = connectSeatSyncSocket((msg) => {
      if (msg.type === 'seat_update' && msg.showId && msg.statuses) {
        applyRemoteStatusUpdate(msg.showId, msg.statuses);
      }
    });
    return disconnect;
  }, [selectedShowId, syncServerShowState, applyRemoteStatusUpdate]);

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

  const render2DScreen = () => {
    switch (route.screen) {
      case 'home':
        return <HomePage />;
      case 'event-detail':
        return resolvedShow ? <EventDetailPage show={resolvedShow} /> : null;
      case 'seat-selection':
        return resolvedShow ? <Workspace2D /> : null;
      case 'checkout':
        return <CheckoutPage step={route.checkoutStep ?? 'info'} />;
      case 'confirmation':
        return <ConfirmationPage orderCode={route.orderCode ?? ''} />;
      case 'my-tickets':
        return <MyTicketsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div
      className={
        isViewportLocked
          ? `relative w-screen h-[100dvh] bg-[#27272A] text-white overflow-hidden select-none ${
              isLight2D ? 'tb-theme-light' : ''
            }`
          : `relative min-h-[100dvh] w-full bg-[#27272A] text-white overflow-x-hidden ${
              isLight2D ? 'tb-theme-light' : ''
            }`
      }
    >
      {/* 1. ON-DEMAND FULL-BLEED 3D WORLD (Lazy-mounted on first 3D/360° entry; paused with frameloop="never" when in 2D) */}
      {hasActivated3D && !webglFailed && (
        <main
          aria-hidden={!is3DMode}
          className={`fixed inset-0 w-screen h-[100dvh] z-0 touch-none ${
            is3DMode ? '' : 'invisible pointer-events-none'
          }`}
        >
          <WebGLErrorBoundary onFail={() => setWebglFailed(true)}>
            <Suspense fallback={null}>
              <MoMangCanvas paused={!is3DMode} />
            </Suspense>
          </WebGLErrorBoundary>
        </main>
      )}

      {/* 2. MULTI-SCREEN 2D TICKETING PLATFORM (Desktop & Mobile) */}
      {!is3DMode && (
        <div
          className={
            route.screen === 'seat-selection'
              ? 'relative z-10 w-full h-[100dvh]'
              : 'relative z-10 w-full min-h-[100dvh]'
          }
        >
          {render2DScreen()}
        </div>
      )}

      {/* 3. 3D MODE OVERLAYS & LOADING SPLASH (Strictly active only in 3D mode) */}
      {is3DMode && (
        <>
          <LoadingOverlay isMobileViewport={isMobileViewport} />

          {/* Desktop 3D Overlays (strictly unmounted on < 1024px) */}
          {!isMobileViewport && <TopNavBar />}
          <SeatViewHud />
          {!isMobileViewport && <BottomPresetStrip />}
          {!isMobileViewport && <RightBookingSidebar />}

          {/* Dedicated Mobile 3D Experience (< 1024px, strictly unmounted on Desktop) */}
          {isMobileViewport && <MobileExperience />}

          {/* Zen Fullscreen Restore Pill */}
          {isZenFullscreen && (
            <button
              type="button"
              onClick={() => setZenFullscreen(false)}
              className="pointer-events-auto fixed top-4 right-4 z-40 surface-hud px-4 py-2 rounded-full text-xs font-semibold text-[#0F172A] hover:bg-white transition flex items-center gap-1.5 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[#B45309]" /> Hiện lại giao diện
            </button>
          )}
        </>
      )}

      {/* Subtle Transient Toast Notification (Bottom-center on 2D Seat Map to avoid covering quick-filters; Top-center elsewhere) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={
            !is3DMode && route.screen === 'seat-selection'
              ? 'pointer-events-none fixed bottom-24 lg:bottom-16 left-1/2 -translate-x-1/2 z-[140] flex justify-center px-3 w-full max-w-md'
              : 'pointer-events-none fixed top-[70px] inset-x-0 z-[140] flex justify-center px-3'
          }
        >
          <div className="px-4 py-2.5 rounded-[10px] bg-[#38383D] border border-[#48484E] shadow-lg text-[13px] font-medium text-white max-w-md text-left flex items-center gap-2.5 tb-popover-anim">
            <span className="w-2 h-2 rounded-full bg-[#2DC275] shrink-0" aria-hidden="true" />
            <span className="leading-snug">{toastMessage}</span>
          </div>
        </div>
      )}

      {/* 4. LAZY-LOADED MODALS & 3D SECONDARY VIEWS */}
      {is3DMode && activeNav !== 'seats' && (
        <Suspense fallback={null}>
          <SecondaryViews />
        </Suspense>
      )}
      {isCompareOpen && (
        <div className={uiTheme2D === 'light' ? 'tb-theme-light' : undefined}>
          <Suspense fallback={null}>
            <SeatComparisonModal />
          </Suspense>
        </div>
      )}
      {isBookingModalOpen && (
        <div className={uiTheme2D === 'light' ? 'tb-theme-light' : undefined}>
          <Suspense fallback={null}>
            <BookingModal />
          </Suspense>
        </div>
      )}
    </div>
  );
}

export default App;
