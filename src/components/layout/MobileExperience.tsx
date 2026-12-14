import { ArrowLeftRight, Eye, Map as MapIcon, Moon, Plus, Sun, Sunrise, Ticket, X } from 'lucide-react';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * V4.0 Dedicated Full-Bleed Mobile Spatial UI (< 1024px):
 * Clean 100% 3D viewport with sleek floating bottom capsule & slide-over Glass 2D Map Drawer.
 */
export function MobileExperience() {
  const isMobileDrawerOpen = useVenueStore((s) => s.isMobileDrawerOpen);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const lightingMood = useVenueStore((s) => s.lightingMood);
  const setLightingMood = useVenueStore((s) => s.setLightingMood);
  const focusSeat = useVenueStore((s) => s.focusSeat);

  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);

  if (isZenFullscreen) return null;

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const total = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? show.tierPrices[s.tier] : 0);
  }, 0);

  return (
    <div className="lg:hidden">
      {/* Compact Floating Seat Card (2-row responsive glass layout — ZERO text overlap on 360px–430px screens!) */}
      {activeSeat && cameraMode !== 'seat-view' && !isMobileDrawerOpen && (() => {
        const seatStatus = statuses[activeSeat.id] ?? 'available';
        const inCart = cartSeatIds.includes(activeSeat.id);
        const isDisabled = seatStatus !== 'available' && !inCart;
        return (
          <div className="pointer-events-auto fixed bottom-[72px] inset-x-3 z-20">
            <div className="spatial-glass rounded-2xl px-3.5 py-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
                    />
                    <span className="shrink-0">{activeSeat.id}</span>
                    <span className="text-[#F9DE91] truncate">
                      • {show.tierPrices[activeSeat.tier].toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                  <div className="text-[10px] text-white/60 truncate">
                    Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m • {activeSeat.tier}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => focusSeat(null)}
                  className="p-1.5 rounded-full bg-white/[0.06] text-white/60 hover:text-white shrink-0"
                  aria-label="Đóng"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => enterSeatView(activeSeat.id)}
                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-white/10 text-[#F9DE91] border border-[#E8B951]/45 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" /> Ngồi thử 360°
                </button>
                <button
                  type="button"
                  onClick={() => openCompareModal(activeSeat.id)}
                  className="py-1.5 px-2.5 rounded-xl bg-white/10 text-white shrink-0 flex items-center gap-1 text-[11px]"
                  aria-label="So sánh ghế"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91]" />
                </button>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => void toggleSeatInCart(activeSeat.id)}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-0.5 whitespace-nowrap ${
                    isDisabled ? 'bg-white/10 text-white/40 cursor-not-allowed' : 'gold-cta'
                  }`}
                >
                  {inCart ? 'Bỏ chọn' : seatStatus === 'sold' ? 'Đã bán' : (
                    <>
                      <Plus className="w-3 h-3" /> Chọn ghế
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sleek Floating Mobile Bottom Bar (hidden while inside Seat View where bottom HUD takes over) */}
      {cameraMode !== 'seat-view' && (
        <div className="pointer-events-auto fixed bottom-3 inset-x-3 z-30">
          <div className="spatial-dock rounded-2xl px-2.5 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4 text-[#F9DE91]" /> Sơ đồ 2D
            </button>

            <button
              type="button"
              onClick={() =>
                setLightingMood(
                  lightingMood === 'sunset' ? 'night' : lightingMood === 'night' ? 'day' : 'sunset'
                )
              }
              className="p-2 rounded-xl bg-white/8 text-[#F9DE91]"
              aria-label="Chuyển ánh sáng Hoàng hôn / Đêm / Ngày"
            >
              {lightingMood === 'night' ? (
                <Moon className="w-4 h-4" />
              ) : lightingMood === 'sunset' ? (
                <Sunrise className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>

            <div className="flex-1 text-right pr-1 min-w-0">
              <div className="text-[10px] text-white/55 truncate">
                {cartSeatIds.length > 0 ? `${cartSeatIds.length} ghế đã chọn` : show.artist}
              </div>
              <div className="text-xs font-bold text-[#F9DE91]">
                {(cartSeatIds.length > 0 ? total : show.tierPrices.Economy).toLocaleString('vi-VN')}đ
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (cartSeatIds.length === 0) setMobileDrawerOpen(true);
                else setBookingModalOpen(true);
              }}
              className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              <Ticket className="w-3.5 h-3.5" /> Đặt vé
            </button>
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Glass Drawer for 2D Map & Seat List */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex justify-end">
          <div className="relative w-full max-w-[400px] h-full bg-[#080D16] border-l border-[#E8B951]/25 flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F9DE91]">Chọn ghế & Sơ đồ 2D</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 text-white"
                aria-label="Đóng bảng chọn ghế"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <RightBookingSidebar isDrawer />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
