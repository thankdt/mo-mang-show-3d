import { Component, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { BottomPresetStrip } from '@/components/layout/BottomPresetStrip';
import { MobileExperience } from '@/components/layout/MobileExperience';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { TopNavBar } from '@/components/layout/TopNavBar';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { Workspace2D } from '@/features/booking-2d/Workspace2D';
import { SeatViewHud } from '@/features/seat-view/SeatViewHud';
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
  const experienceMode = useVenueStore((s) => s.experienceMode);
  const hasActivated3D = useVenueStore((s) => s.hasActivated3D);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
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

  const is3DMode = experienceMode === '3d';

  return (
    <div className="relative w-screen h-[100dvh] bg-[#F7F7F4] text-[#171B19] overflow-hidden select-none">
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

      {/* 2. DEFAULT 2D-FIRST TICKETING WORKSPACE (Desktop & Mobile) */}
      {!is3DMode && (
        <div className="relative z-10 w-full h-[100dvh]">
          <Workspace2D />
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

      {/* Subtle Transient Toast Notification (Top-Center below Header — Outer flex wrapper prevents CSS transform collision) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-[70px] inset-x-0 z-[140] flex justify-center px-3"
        >
          <div className="px-4 py-2.5 rounded-xl bg-white/95 backdrop-blur-md border border-[#E5E8E5] shadow-[0_12px_32px_rgba(21,61,51,0.14)] text-[13px] font-medium text-[#171B19] max-w-md text-left flex items-center gap-2.5 mm-popover-anim">
            <span className="w-2 h-2 rounded-full bg-[#153D33] shrink-0" aria-hidden="true" />
            <span className="leading-snug">{toastMessage}</span>
          </div>
        </div>
      )}

      {/* 4. LAZY-LOADED MODALS & EDITORIAL OVERLAYS (Active in both 2D and 3D) */}
      {activeNav !== 'seats' && (
        <Suspense fallback={null}>
          <SecondaryViews />
        </Suspense>
      )}
      {isCompareOpen && (
        <Suspense fallback={null}>
          <SeatComparisonModal />
        </Suspense>
      )}
      {isBookingModalOpen && (
        <Suspense fallback={null}>
          <BookingModal />
        </Suspense>
      )}
    </div>
  );
}

export default App;
