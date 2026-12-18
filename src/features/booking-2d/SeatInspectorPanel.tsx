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
 * Ticketbox Dark Seat & Stage Vantage Inspector:
 * - Desktop: 16:9 vantage preview with "Ngồi thử 360°", event summary, and compact inspected-seat strip.
 * - Mobile: Floating dark quick-action card above the sticky bottom booking bar.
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
      <div className="pointer-events-auto bg-[#38383D] border border-[#48484E] rounded-[10px] p-3.5 space-y-3 shadow-2xl tb-popover-anim">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="w-3 h-3 rounded-[4px] shrink-0"
                style={{ backgroundColor: td.fill }}
              />
              <span className="text-[14.5px] font-bold text-white">Ghế {activeSeat.id}</span>
              <span
                className="px-2 py-0.5 rounded-[6px] text-[11px] font-bold shrink-0"
                style={{
                  backgroundColor: td.fill,
                  color: td.textOnFill,
                }}
              >
                {td.shortLabel}
              </span>
              <span className="text-[14px] font-bold text-[#2DC275] tabular-nums">
                {formatVnd(price)}
              </span>
            </div>
            <div className="text-[12px] text-[#B8B8C0] truncate mt-1 tabular-nums">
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
            className="w-9 h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center shrink-0 transition"
            aria-label="Đóng thông tin ghế"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => enterSeatView(activeSeat.id)}
            className="flex-1 min-h-[44px] px-3 rounded-[8px] tb-btn-secondary text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#2DC275] shrink-0" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => openCompareModal(activeSeat.id)}
            className="min-h-[44px] px-3 rounded-[8px] tb-btn-secondary text-[13px] font-medium flex items-center justify-center gap-1.5 shrink-0"
            aria-label="So sánh ghế"
          >
            <ArrowLeftRight className="w-4 h-4 text-[#B8B8C0]" />
          </button>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`flex-1 min-h-[44px] px-3 rounded-[8px] text-[13px] font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              inCart
                ? 'bg-[#2DC275]/20 text-[#2DC275] border border-[#2DC275]'
                : isDisabled
                  ? 'bg-[#505056] text-[#B8B8C0] border border-[#48484E] cursor-not-allowed'
                  : 'tb-btn-primary'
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

  // Desktop Top Section inside Unified Dark Booking Sidebar
  const inspectedSeat = activeSeat;
  const inspectedStatus = inspectedSeat ? (statuses[inspectedSeat.id] ?? 'available') : 'available';
  const inspectedInCart = inspectedSeat ? cartSeatIds.includes(inspectedSeat.id) : false;
  const inspectedDisabled = inspectedStatus !== 'available' && !inspectedInCart;

  return (
    <div className="border-b border-[#48484E]">
      {/* 16:9 Stage / Zone Vantage Image with "Ngồi thử 360°" CTA */}
      <div className="tb-keep-dark relative w-full aspect-[16/9] max-h-[156px] xl:max-h-[176px] 2xl:max-h-[200px] overflow-hidden bg-[#18181B]">
        <img
          src={assetUrl(previewImagePath)}
          alt={previewSeat ? `Góc nhìn khu ${previewSeat.zoneLabel}` : show.title}
          className="w-full h-full object-cover transition-all duration-300"
          loading="eager"
          decoding="async"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(24,24,27,0.12) 0%, rgba(24,24,27,0.72) 100%)',
          }}
        />

        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2">
          <span className="pointer-events-none min-w-0 flex-1 text-[11.5px] font-medium text-white truncate">
            {previewSeat
              ? `Góc nhìn khu ${previewSeat.zoneLabel} (~${previewSeat.distanceToStage}m)`
              : 'Không gian sân khấu Mơ Màng Show'}
          </span>

          <button
            type="button"
            onClick={() => enterSeatView(previewTargetId)}
            className="shrink-0 h-8 px-2.5 rounded-[8px] bg-[#18181B] hover:bg-[#27272A] border border-[#48484E] text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title={`Ngồi thử 360° từ ghế ${previewTargetId}`}
          >
            <Eye className="w-3.5 h-3.5 text-[#2DC275] shrink-0" />
            <span>Ngồi thử 360°</span>
          </button>
        </div>
      </div>

      {/* Event Context Summary */}
      <div className="px-4 py-2.5 bg-[#38383D]">
        <div className="text-[14px] font-bold text-white leading-snug truncate">
          {show.title}
        </div>
        <div className="flex items-center gap-1.5 text-[12px] text-[#B8B8C0] mt-0.5 tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#2DC275] shrink-0" />
          <span className="truncate">
            {show.dateLabel} • {show.timeLabel}
          </span>
        </div>
      </div>

      {/* Active Inspected Seat Strip */}
      {inspectedSeat && (() => {
        const td = TIER_DESIGN_2D[inspectedSeat.tier];
        const price = show.tierPrices[inspectedSeat.tier];
        return (
          <div className="px-4 py-2.5 bg-[#27272A] border-t border-[#4B4B50] space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[14px] font-bold text-white">
                    Ghế {inspectedSeat.id}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-[6px] text-[10.5px] font-bold"
                    style={{
                      backgroundColor: td.fill,
                      color: td.textOnFill,
                    }}
                  >
                    {td.shortLabel}
                  </span>
                  <span className="text-[11.5px] text-[#B8B8C0]">
                    {getSeatStatusText(inspectedStatus, inspectedInCart)}
                  </span>
                </div>
                <div className="text-[12px] text-[#B8B8C0] mt-0.5 tabular-nums truncate">
                  Khu {inspectedSeat.zoneLabel} • ~{inspectedSeat.distanceToStage}m •{' '}
                  {SHELTER_LABELS_2D[inspectedSeat.shelter]}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[14px] font-bold text-[#2DC275] tabular-nums">
                  {formatVnd(price)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="min-w-0 flex-1">
                {inspectedSeat.obstructionNote ? (
                  <div className="flex items-start gap-1 text-[11px] text-[#FFB547] bg-[#38383D] border border-[#FFB547]/35 rounded-[6px] px-2 py-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FFB547] shrink-0 mt-0.5" />
                    <span className="line-clamp-1">{inspectedSeat.obstructionNote}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-[11.5px] text-[#2DC275] truncate">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Tầm nhìn thoáng trực diện</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openCompareModal(inspectedSeat.id)}
                  className="h-7 px-2 rounded-[6px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#B8B8C0]" />
                  <span>So sánh</span>
                </button>

                {!inspectedInCart && (
                  <button
                    type="button"
                    disabled={inspectedDisabled}
                    onClick={() => void toggleSeatInCart(inspectedSeat.id)}
                    className={`h-7 px-2.5 rounded-[6px] text-[11.5px] font-bold inline-flex items-center gap-1 transition ${
                      inspectedDisabled
                        ? 'bg-[#505056] text-[#B8B8C0] cursor-not-allowed'
                        : 'tb-btn-primary cursor-pointer'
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
