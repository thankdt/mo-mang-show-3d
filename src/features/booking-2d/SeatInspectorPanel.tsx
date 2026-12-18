import {
  AlertTriangle,
  Armchair,
  ArrowLeftRight,
  Box,
  Check,
  Compass,
  Eye,
  MapPin,
  Plus,
  Ruler,
  ShieldCheck,
  Umbrella,
  Users,
  X,
} from 'lucide-react';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

export interface SeatInspectorPanelProps {
  variant?: 'desktop' | 'mobile';
  onDismiss?: () => void;
}

const TIER_BADGE_COLOR: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

const SHELTER_LABEL: Record<SeatRecord['shelter'], string> = {
  covered: 'Có mái che / Trong nhà',
  'semi-covered': 'Bán ngoài trời (mái hiên)',
  'open-air': 'Ngoài trời (rừng thông)',
};

const SHELTER_SHORT: Record<SeatRecord['shelter'], string> = {
  covered: 'Có mái che',
  'semi-covered': 'Bán ngoài trời',
  'open-air': 'Ngoài trời',
};

const SEAT_TYPE_LABEL: Record<SeatModelType, string> = {
  'orange-shell': 'Ghế băng khán đài',
  'white-ornate': 'Ghế tựa cổ điển',
  'director-fold': 'Ghế đạo diễn',
  'bench-cushion': 'Ghế băng có đệm',
  'hammock-beanbag': 'Lưới võng / Beanbag',
};

const AISLE_LABEL: Record<SeatRecord['aisleProximity'], string> = {
  aisle: 'Sát lối đi',
  'near-aisle': 'Gần lối đi',
  middle: 'Giữa hàng',
};

function getZonePreviewImage(seat: SeatRecord): string {
  if (seat.zoneLabel === 'A1 - A2' || seat.zoneLabel === 'Lưới võng trung tâm') {
    return 'images/presets/zone-a1-a2.webp';
  }
  if (seat.zoneLabel === 'A3 (Lưới)') {
    return 'images/presets/zone-a3.webp';
  }
  if (seat.zoneLabel === 'A4 - A5' || seat.zoneLabel === 'A6' || seat.zoneLabel === 'A7 - A9') {
    return 'images/presets/zone-a4-a5.webp';
  }
  if (seat.section === 'B') {
    return 'images/presets/zone-b.webp';
  }
  if (seat.section === 'C') {
    return 'images/presets/zone-c.webp';
  }
  if (seat.section === 'D') {
    return 'images/presets/zone-d.webp';
  }
  return 'images/presets/zone-e.webp';
}

function getStatusBadge(status: SeatStatus, inCart: boolean) {
  if (inCart) {
    return {
      text: 'Trong giỏ vé',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  switch (status) {
    case 'available':
      return {
        text: 'Còn trống',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'reserved':
      return {
        text: 'Đang giữ chỗ',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'sold':
      return {
        text: 'Đã bán',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
      };
    case 'unavailable':
      return {
        text: 'Tạm khóa',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
      };
    default:
      return {
        text: 'Đang chọn',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}

export function SeatInspectorPanel({ variant = 'desktop', onDismiss }: SeatInspectorPanelProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const openCompareModal = useVenueStore((s) => s.openCompareModal);
  const findAdjacentSeats = useVenueStore((s) => s.findAdjacentSeats);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeSeat = activeSeatId ? SEATS_BY_ID[activeSeatId] : null;

  if (variant === 'mobile') {
    if (!activeSeat) return null;
    const seatStatus = statuses[activeSeat.id] ?? 'available';
    const inCart = cartSeatIds.includes(activeSeat.id);
    const isDisabled = seatStatus !== 'available' && !inCart;
    const price = show.tierPrices[activeSeat.tier];
    const tierColor = TIER_BADGE_COLOR[activeSeat.tier];

    return (
      <div className="pointer-events-auto surface-card rounded-2xl px-3 py-2.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: tierColor }}
              />
              <span className="text-xs font-bold text-[#0F172A]">Ghế {activeSeat.id}</span>
              <span
                className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-white"
                style={{ backgroundColor: tierColor }}
              >
                {activeSeat.tier}
              </span>
              <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                {price.toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="text-[11px] text-slate-600 truncate mt-0.5 tabular-nums">
              Khu {activeSeat.zoneLabel} • ~{activeSeat.distanceToStage}m •{' '}
              {SHELTER_SHORT[activeSeat.shelter]} • {SEAT_TYPE_LABEL[activeSeat.seatType]}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              focusSeat(null);
              onDismiss?.();
            }}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center active:scale-95 shrink-0"
            aria-label="Đóng thông tin ghế"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => enterSeatView(activeSeat.id)}
            className="flex-1 min-h-[38px] px-2.5 rounded-xl btn-secondary text-[11.5px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => openCompareModal(activeSeat.id)}
            className="min-h-[38px] px-2.5 rounded-xl btn-secondary text-[11.5px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#B45309]" />
            <span>So sánh</span>
          </button>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`flex-1 min-h-[38px] px-2.5 rounded-xl text-[11.5px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition whitespace-nowrap ${
              inCart
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                : isDisabled
                  ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  : 'btn-primary'
            }`}
          >
            {inCart ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Bỏ chọn</span>
              </>
            ) : seatStatus === 'sold' ? (
              'Đã bán'
            ) : seatStatus === 'reserved' ? (
              'Đang giữ'
            ) : seatStatus === 'unavailable' ? (
              'Tạm khóa'
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Chọn ghế</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Desktop (>= 1024px) — Empty State Concierge Card
  if (!activeSeat) {
    return (
      <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm">
        <div className="relative h-24 w-full overflow-hidden bg-slate-100">
          <img
            src={assetUrl('images/presets/overview.webp')}
            alt="Toàn cảnh Mơ Màng Show Tam Đảo"
            className="w-full h-full object-cover"
            loading="eager"
            decoding="async"
          />
          <button
            type="button"
            onClick={() => setExperienceMode('3d')}
            className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white border border-slate-200 shadow-sm text-[11px] font-semibold text-[#0F172A] flex items-center gap-1 transition cursor-pointer"
          >
            <Box className="w-3 h-3 text-[#B45309]" />
            <span>Mở không gian 3D</span>
          </button>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.14em] text-[#B45309] font-semibold">
              Sân khấu giữa rừng thông
            </div>
            <h3 className="text-sm font-semibold text-[#0F172A] leading-snug mt-0.5">
              Chạm chọn ghế trên sơ đồ 2D
            </h3>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Nhấp vào ghế để giữ chỗ &amp; xem chi tiết khoảng cách, mái che, hoặc{' '}
            <strong className="text-[#0F172A] font-semibold">nhấp đúp</strong> để ngồi thử góc nhìn
            thực tế 360°.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => enterSeatView('A1-10')}
              className="py-2 px-2.5 rounded-xl btn-secondary text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span>Ngồi thử 360°</span>
            </button>
            <button
              type="button"
              onClick={() => void findAdjacentSeats(2)}
              className="py-2 px-2.5 rounded-xl btn-accent-outline text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Gợi ý 2 ghế liền</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const status = statuses[activeSeat.id] ?? 'available';
  const inCart = cartSeatIds.includes(activeSeat.id);
  const isDisabled = status !== 'available' && !inCart;
  const price = show.tierPrices[activeSeat.tier];
  const badge = getStatusBadge(status, inCart);
  const zonePreviewImg = getZonePreviewImage(activeSeat);
  const tierColor = TIER_BADGE_COLOR[activeSeat.tier];

  return (
    <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm">
      {/* Zone 3D View Preview Header (clean photo + crisp white 360° pill) */}
      <div className="relative h-24 w-full overflow-hidden bg-slate-100">
        <img
          src={assetUrl(zonePreviewImg)}
          alt={`Khu ${activeSeat.zoneLabel}`}
          className="w-full h-full object-cover"
          decoding="async"
        />
        <button
          type="button"
          onClick={() => enterSeatView(activeSeat.id)}
          className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-white/95 hover:bg-white border border-slate-200 shadow-sm text-[11px] font-semibold text-[#0F172A] flex items-center gap-1 transition cursor-pointer"
        >
          <Eye className="w-3 h-3 text-[#B45309]" />
          <span>Ngồi thử 360°</span>
        </button>
      </div>

      {/* Clean White Inspector Body */}
      <div className="p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-base font-bold text-[#0F172A] tracking-tight">
                Ghế {activeSeat.id}
              </span>
              <span
                className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold text-white"
                style={{ backgroundColor: tierColor }}
              >
                {activeSeat.tier}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${badge.className}`}
              >
                {badge.text}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-slate-600 mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span className="truncate">
                Khu {activeSeat.zoneLabel} • Nhóm {activeSeat.groupCode}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-base font-bold text-[#0F172A] leading-none tabular-nums">
              {price.toLocaleString('vi-VN')}đ
            </div>
            <div className="text-[10.5px] text-slate-500 mt-1">Gồm 01 đồ uống</div>
          </div>
        </div>

        {/* Attributes 2x2 Grid */}
        <div className="grid grid-cols-2 gap-1.5 text-[11.5px]">
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
            <div className="text-[10.5px] text-slate-500 flex items-center gap-1">
              <Ruler className="w-3 h-3 text-[#B45309]" /> Khoảng cách
            </div>
            <div className="font-semibold text-[#0F172A] mt-0.5 tabular-nums">
              ~{activeSeat.distanceToStage}m • Góc {activeSeat.viewAngleOffsetDeg}°
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
            <div className="text-[10.5px] text-slate-500 flex items-center gap-1">
              <Armchair className="w-3 h-3 text-[#B45309]" /> Loại ghế
            </div>
            <div className="font-semibold text-[#0F172A] mt-0.5 truncate">
              {SEAT_TYPE_LABEL[activeSeat.seatType]}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
            <div className="text-[10.5px] text-slate-500 flex items-center gap-1">
              <Umbrella className="w-3 h-3 text-[#B45309]" /> Không gian
            </div>
            <div className="font-semibold text-[#0F172A] mt-0.5 truncate">
              {SHELTER_LABEL[activeSeat.shelter]}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2">
            <div className="text-[10.5px] text-slate-500 flex items-center gap-1">
              <Compass className="w-3 h-3 text-[#B45309]" /> Vị trí hàng
            </div>
            <div className="font-semibold text-[#0F172A] mt-0.5">
              {AISLE_LABEL[activeSeat.aisleProximity]}
            </div>
          </div>
        </div>

        {/* Sightline Note */}
        {activeSeat.obstructionNote ? (
          <div className="flex items-start gap-2 rounded-xl px-2.5 py-2 bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{activeSeat.obstructionNote}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl px-2.5 py-2 bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Tầm nhìn thoáng hướng trực diện sân khấu.</span>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-1.5 pt-0.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => enterSeatView(activeSeat.id)}
              className="py-2 px-2.5 rounded-xl btn-secondary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span>Ngồi thử 360°</span>
            </button>

            <button
              type="button"
              onClick={() => openCompareModal(activeSeat.id)}
              className="py-2 px-2.5 rounded-xl btn-secondary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span>So sánh 2 ghế</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              inCart
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-pointer'
                : isDisabled
                  ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                  : 'btn-primary cursor-pointer'
            }`}
          >
            {inCart ? (
              <>
                <Check className="w-4 h-4" />
                <span>Đã trong giỏ vé (Bấm để bỏ chọn)</span>
              </>
            ) : status === 'sold' ? (
              'Ghế đã bán'
            ) : status === 'reserved' ? (
              'Ghế đang được giữ chỗ'
            ) : status === 'unavailable' ? (
              'Ghế tạm khóa'
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Chọn ghế {activeSeat.id}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
