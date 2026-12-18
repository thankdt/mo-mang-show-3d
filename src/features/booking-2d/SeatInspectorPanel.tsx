import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Check,
  Eye,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  formatVnd,
  getSeatStatusText,
  getZonePreviewImage,
  SEAT_TYPE_LABELS_2D,
  SHELTER_LABELS_2D,
  TIER_DESIGN_2D,
} from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

export interface SeatInspectorPanelProps {
  variant?: 'desktop' | 'mobile';
  onDismiss?: () => void;
}

/**
 * Seat & Stage Vantage Preview Component (Sections 10, 11, 12):
 * - Desktop: Renders the 16:9 real 3D vantage photo with "Xem góc nhìn 360°" overlay,
 *   active event title/date, and concise inline active-seat specs (zero nested card clutter).
 * - Mobile: Renders a sleek floating quick-action card above the sticky bottom booking bar.
 */
export function SeatInspectorPanel({ variant = 'desktop', onDismiss }: SeatInspectorPanelProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const hoveredSeatId = useVenueStore((s) => s.hoveredSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;
  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;

  // For the 16:9 vantage preview, prefer hoveredSeat -> activeSeat -> first cart seat -> overview
  const previewSeat =
    hoveredSeat ?? activeSeat ?? (cartSeatIds[0] ? SEATS_BY_ID[cartSeatIds[0]] : null);
  const previewTargetId = previewSeat?.id ?? 'A1-10';
  const previewImagePath = getZonePreviewImage(previewSeat);

  if (variant === 'mobile') {
    if (!activeSeat) return null;
    const seatStatus = statuses[activeSeat.id] ?? 'available';
    const inCart = cartSeatIds.includes(activeSeat.id);
    const isDisabled = seatStatus !== 'available' && !inCart;
    const price = show.tierPrices[activeSeat.tier];
    const td = TIER_DESIGN_2D[activeSeat.tier];

    return (
      <div className="pointer-events-auto surface-card rounded-2xl p-3.5 space-y-3 shadow-[0_12px_32px_rgba(23,27,25,0.14)] mm-popover-anim">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="w-3 h-3 rounded-[4px] shrink-0"
                style={{ backgroundColor: td.fill }}
              />
              <span className="text-[14.5px] font-bold text-[#171B19]">Ghế {activeSeat.id}</span>
              <span
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold border"
                style={{
                  backgroundColor: td.softBg,
                  borderColor: td.softBorder,
                  color: td.textInk,
                }}
              >
                {td.shortLabel}
              </span>
              <span className="text-[14px] font-bold text-[#153D33] tabular-nums">
                {formatVnd(price)}
              </span>
            </div>
            <div className="text-[12.5px] text-[#5B6661] truncate mt-1 tabular-nums">
              Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m •{' '}
              {SHELTER_LABELS_2D[activeSeat.shelter]} • {SEAT_TYPE_LABELS_2D[activeSeat.seatType]}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              focusSeat(null);
              onDismiss?.();
            }}
            className="w-9 h-9 rounded-xl bg-[#F2F4F0] hover:bg-[#E5E8E5] text-[#5B6661] flex items-center justify-center shrink-0 transition"
            aria-label="Đóng thông tin ghế"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => enterSeatView(activeSeat.id)}
            className="flex-1 min-h-[44px] px-3 rounded-xl btn-secondary text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#153D33] shrink-0" />
            <span>Xem góc nhìn 360°</span>
          </button>

          <button
            type="button"
            onClick={() => openCompareModal(activeSeat.id)}
            className="min-h-[44px] px-3 rounded-xl btn-secondary text-[13px] font-medium flex items-center justify-center gap-1.5 shrink-0"
            aria-label="So sánh ghế"
          >
            <ArrowLeftRight className="w-4 h-4 text-[#153D33]" />
          </button>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`flex-1 min-h-[44px] px-3 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              inCart
                ? 'bg-[#E9F1ED] text-[#153D33] border border-[#153D33]'
                : isDisabled
                  ? 'bg-[#F2F4F0] text-[#87918C] border border-[#E5E8E5] cursor-not-allowed'
                  : 'btn-primary'
            }`}
          >
            {inCart ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Đã chọn</span>
              </>
            ) : seatStatus === 'sold' ? (
              'Đã bán'
            ) : seatStatus === 'reserved' ? (
              'Đang giữ'
            ) : seatStatus === 'unavailable' ? (
              'Tạm khóa'
            ) : (
              <>
                <Plus className="w-4 h-4 shrink-0" />
                <span>Chọn ghế</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Desktop Top Section inside Unified Booking Summary Sidebar
  const inspectedSeat = activeSeat;
  const inspectedStatus = inspectedSeat ? (statuses[inspectedSeat.id] ?? 'available') : 'available';
  const inspectedInCart = inspectedSeat ? cartSeatIds.includes(inspectedSeat.id) : false;
  const inspectedDisabled = inspectedStatus !== 'available' && !inspectedInCart;

  return (
    <div className="border-b border-[#E5E8E5]">
      {/* 16:9 Stage / Zone Vantage Image with 360° Overlay CTA */}
      <div className="relative w-full aspect-[16/9] max-h-[156px] xl:max-h-[180px] 2xl:max-h-[212px] overflow-hidden bg-[#ECEEE9]">
        <img
          src={assetUrl(previewImagePath)}
          alt={previewSeat ? `Góc nhìn khu ${previewSeat.zoneLabel}` : show.title}
          className="w-full h-full object-cover transition-all duration-300"
          loading="eager"
          decoding="async"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />

        {/* Bottom Caption + 360° Overlay Row (Flex prevents any overlap on narrow viewports) */}
        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2">
          <span className="pointer-events-none min-w-0 flex-1 text-[11.5px] font-medium text-white/95 drop-shadow-sm truncate">
            {previewSeat
              ? `Góc nhìn khu ${previewSeat.zoneLabel} (~${previewSeat.distanceToStage}m)`
              : 'Không gian sân khấu Mơ Màng Show'}
          </span>

          <button
            type="button"
            onClick={() => enterSeatView(previewTargetId)}
            className="shrink-0 h-8 px-2.5 rounded-lg bg-white/95 hover:bg-white text-[#153D33] text-xs font-semibold shadow-sm flex items-center gap-1.5 transition cursor-pointer"
            title={`Xem góc nhìn 360° từ ghế ${previewTargetId}`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Xem góc nhìn 360°</span>
          </button>
        </div>
      </div>

      {/* Event Context Summary */}
      <div className="px-4 py-2.5 border-b border-[#E5E8E5]/80">
        <div className="text-[14.5px] font-semibold text-[#171B19] leading-snug truncate">
          {show.title}
        </div>
        <div className="flex items-center gap-1.5 text-[12px] text-[#5B6661] mt-0.5 tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#153D33] shrink-0" />
          <span>
            {show.dateLabel} • {show.timeLabel}
          </span>
        </div>
      </div>

      {/* Active Inspected Seat Strip (Sleek inline height so cart list always has generous room) */}
      {inspectedSeat && (() => {
        const td = TIER_DESIGN_2D[inspectedSeat.tier];
        const price = show.tierPrices[inspectedSeat.tier];
        return (
          <div className="px-4 py-2.5 bg-[#FAFBF9] space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[14px] font-bold text-[#171B19]">
                    Ghế {inspectedSeat.id}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold border"
                    style={{
                      backgroundColor: td.softBg,
                      borderColor: td.softBorder,
                      color: td.textInk,
                    }}
                  >
                    {td.shortLabel}
                  </span>
                  <span className="text-[11.5px] text-[#5B6661]">
                    {getSeatStatusText(inspectedStatus, inspectedInCart)}
                  </span>
                </div>
                <div className="text-[12px] text-[#5B6661] mt-0.5 tabular-nums truncate">
                  Khu {inspectedSeat.zoneLabel} • ~{inspectedSeat.distanceToStage}m •{' '}
                  {SHELTER_LABELS_2D[inspectedSeat.shelter]}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[14px] font-bold text-[#153D33] tabular-nums">
                  {formatVnd(price)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="min-w-0 flex-1">
                {inspectedSeat.obstructionNote ? (
                  <div className="flex items-start gap-1 text-[11.5px] text-[#876128] bg-[#F8F3EA] rounded-lg px-2 py-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B58A4A] shrink-0 mt-0.5" />
                    <span className="line-clamp-1">{inspectedSeat.obstructionNote}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-[11.5px] text-[#24835C] truncate">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Tầm nhìn thoáng trực diện</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openCompareModal(inspectedSeat.id)}
                  className="h-7 px-2 rounded-lg btn-secondary text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#153D33]" />
                  <span>So sánh</span>
                </button>

                {!inspectedInCart && (
                  <button
                    type="button"
                    disabled={inspectedDisabled}
                    onClick={() => void toggleSeatInCart(inspectedSeat.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 transition ${
                      inspectedDisabled
                        ? 'bg-[#F2F4F0] text-[#87918C] cursor-not-allowed'
                        : 'btn-primary cursor-pointer'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>{inspectedDisabled ? 'Đã khóa' : 'Chọn'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
