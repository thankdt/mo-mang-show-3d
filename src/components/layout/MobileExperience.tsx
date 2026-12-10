import { ArrowLeftRight, Eye, Map as MapIcon, Plus, Ticket, X } from 'lucide-react';
import { RightBookingSidebar } from '@/components/layout/RightBookingSidebar';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';

/**
 * Dedicated Mobile UI (< 1024px):
 * - Non-intrusive Bottom Sheet when a seat is selected
 * - Slide-over Drawer containing the 2D Interactive Seat Map & List
 * - Fixed Bottom Booking Bar with quick 2D Map toggle & Gold Checkout CTA
 */
export function MobileExperience() {
  const isMobileDrawerOpen = useVenueStore((s) => s.isMobileDrawerOpen);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const cameraMode = useVenueStore((s) => s.cameraMode);

  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const total = cartSeatIds.reduce((sum, id) => {
    const s = SEATS_BY_ID[id];
    return sum + (s ? show.tierPrices[s.tier] : 0);
  }, 0);

  return (
    <div className="lg:hidden">
      {/* Compact Seat Bottom Sheet (visible when a seat is selected in Overview on mobile) */}
      {activeSeat && cameraMode !== 'seat-view' && !isMobileDrawerOpen && (() => {
        const seatStatus = statuses[activeSeat.id] ?? 'available';
        const inCart = cartSeatIds.includes(activeSeat.id);
        const isDisabled = seatStatus !== 'available' && !inCart;
        return (
          <div className="pointer-events-auto fixed bottom-[64px] inset-x-2.5 z-20">
            <div className="glass-panel rounded-2xl px-3 py-2.5 border border-[#E8B951]/40 shadow-glass">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white whitespace-nowrap">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
                    />
                    <span>{activeSeat.id}</span>
                    <span className="text-[#F9DE91]">
                      • {show.tierPrices[activeSeat.tier].toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                  <div className="text-[10px] text-[#A1A8B3] truncate">
                    Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m (mô phỏng)
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => enterSeatView(activeSeat.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#E8B951]/20 text-[#F9DE91] border border-[#E8B951]/50 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" /> Ngồi thử
                  </button>
                  <button
                    type="button"
                    onClick={() => openCompareModal(activeSeat.id)}
                    className="p-1.5 rounded-lg bg-white/10 text-white shrink-0"
                    aria-label="So sánh ghế"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#F9DE91]" />
                  </button>
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => void toggleSeatInCart(activeSeat.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-0.5 whitespace-nowrap ${
                      isDisabled
                        ? 'bg-white/10 text-white/40 cursor-not-allowed'
                        : 'gold-cta'
                    }`}
                  >
                    {inCart ? (
                      'Bỏ'
                    ) : seatStatus === 'sold' ? (
                      'Đã bán'
                    ) : seatStatus === 'reserved' ? (
                      'Đang giữ'
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> Chọn
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fixed Bottom Booking Bar on Mobile */}
      <div className="fixed bottom-0 inset-x-0 z-30 h-[58px] px-3 bg-[#080D15]/95 border-t border-[#E8B951]/25 backdrop-blur-xl flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white border border-white/15 whitespace-nowrap"
        >
          <MapIcon className="w-4 h-4 text-[#F9DE91]" /> Sơ đồ 2D
        </button>

        <div className="flex-1 text-right pr-1 min-w-0">
          <div className="text-[10px] text-[#A1A8B3] truncate">
            {cartSeatIds.length > 0 ? `${cartSeatIds.length} ghế trong giỏ` : 'Giá từ / Chưa chọn'}
          </div>
          <div className="text-sm font-bold text-[#F9DE91]">
            {(cartSeatIds.length > 0 ? total : show.tierPrices.Economy).toLocaleString('vi-VN')}đ
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (cartSeatIds.length === 0) {
              setMobileDrawerOpen(true);
            } else {
              setBookingModalOpen(true);
            }
          }}
          className="gold-cta px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <Ticket className="w-4 h-4" /> Đặt vé
        </button>
      </div>

      {/* Mobile Slide-Over Drawer for 2D Seat Map & Seat List */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end">
          <div className="relative w-full max-w-[400px] h-full bg-[#090E16] border-l border-[#E8B951]/30 flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F9DE91]">Chọn ghế & Sơ đồ 2D</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 text-white"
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
