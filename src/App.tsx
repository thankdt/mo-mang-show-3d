import { Component, type ErrorInfo, type ReactNode, useEffect } from 'react';
import { AlertTriangle, Minimize2 } from 'lucide-react';
import { BottomPresetStrip } from '@/components/layout/BottomPresetStrip';
import { LeftToolbar } from '@/components/layout/LeftToolbar';
import { MobileExperience } from '@/components/layout/MobileExperience';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { TopNavBar } from '@/components/layout/TopNavBar';
import { SecondaryViews } from '@/components/pages/SecondaryViews';
import { LoadingOverlay } from '@/components/ui/LoadingOverlay';
import { BookingModal } from '@/features/booking/BookingModal';
import { SeatComparisonModal } from '@/features/comparison/SeatComparisonModal';
import { InteractiveSeatMap2D } from '@/features/seat-map/InteractiveSeatMap2D';
import { SeatViewHud } from '@/features/seat-view/SeatViewHud';
import { MoMangCanvas } from '@/scene/MoMangCanvas';
import { connectSeatSyncSocket } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';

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
            <InteractiveSeatMap2D />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const webglFailed = useVenueStore((s) => s.webglFailed);
  const setWebglFailed = useVenueStore((s) => s.setWebglFailed);
  const syncServerShowState = useVenueStore((s) => s.syncServerShowState);
  const applyRemoteStatusUpdate = useVenueStore((s) => s.applyRemoteStatusUpdate);
  const toastMessage = useVenueStore((s) => s.toastMessage);
  const setToast = useVenueStore((s) => s.setToast);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const setZenFullscreen = useVenueStore((s) => s.setZenFullscreen);

  // Sync live seat state with local backend API & WebSocket anti-double-booking broadcast
  useEffect(() => {
    void syncServerShowState(selectedShowId);
    const disconnect = connectSeatSyncSocket((msg) => {
      if (msg.type === 'seat_update' && msg.showId && msg.statuses) {
        applyRemoteStatusUpdate(msg.showId, msg.statuses);
      }
    });
    return disconnect;
  }, [selectedShowId, syncServerShowState, applyRemoteStatusUpdate]);

  // Auto-dismiss transient toast notifications
  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toastMessage, setToast]);

  // Expose lightweight QA hook on window for automated screenshot angle verification
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    win.__MOMANG_STORE__ = useVenueStore;
    return () => {
      delete win.__MOMANG_STORE__;
    };
  }, []);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#070B10] text-[#F5F5F5] overflow-hidden select-none">
      {/* Top Luxury Navigation Bar */}
      <TopNavBar />

      {/* Main Workspace: 75-80% Full 3D Viewport + 20-25% Right Interactive Booking Sidebar */}
      <main className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Center 3D Digital Twin Stage Viewport */}
        <section className="relative flex-1 h-full min-w-0 bg-[#050A14]">
          {webglFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-4">
              <div className="max-w-xl w-full space-y-3">
                <div className="text-center text-xs text-amber-300">
                  Chế độ dự phòng 2D (WebGL tạm ngưng) — Toàn bộ 868 ghế vẫn chọn và đặt bình thường.
                </div>
                <InteractiveSeatMap2D />
              </div>
            </div>
          ) : (
            <WebGLErrorBoundary onFail={() => setWebglFailed(true)}>
              <MoMangCanvas />
            </WebGLErrorBoundary>
          )}

          {/* Progressive Asset Loading Indicator */}
          <LoadingOverlay />

          {/* Floating Left Vertical 360° & Lighting Toolbar */}
          <LeftToolbar />

          {/* Context HUD (Seat View Eye-Level Info / Selected Seat Quick Actions / Tour Banner) */}
          <SeatViewHud />

          {/* Bottom 9-Card Camera Preset Thumbnail Strip */}
          <BottomPresetStrip />

          {/* Restore UI Button when in Zen Fullscreen Mode */}
          {isZenFullscreen && (
            <button
              type="button"
              onClick={() => setZenFullscreen(false)}
              className="pointer-events-auto absolute top-4 right-4 z-30 glass-panel px-3.5 py-2 rounded-xl text-xs font-semibold text-[#F9DE91] border border-[#E8B951]/45 flex items-center gap-1.5"
            >
              <Minimize2 className="w-4 h-4" /> Thoát toàn màn hình
            </button>
          )}

          {/* Subtle Transient Toast Notification */}
          {toastMessage && (
            <div className="pointer-events-none fixed bottom-16 lg:bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full glass-panel border border-[#E8B951]/55 text-xs font-medium text-[#F9DE91] shadow-gold">
              {toastMessage}
            </div>
          )}
        </section>

        {/* Right Desktop Booking & 2D Interactive Seat Map Sidebar (~22-24% width) */}
        <RightBookingSidebar />
      </main>

      {/* Dedicated Mobile Experience (< 1024px) */}
      <MobileExperience />

      {/* Overlays & Modals */}
      <SecondaryViews />
      <SeatComparisonModal />
      <BookingModal />
    </div>
  );
}

export default App;
