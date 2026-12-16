import {
  AlertTriangle,
  Armchair,
  ArrowLeftRight,
  Check,
  Compass,
  Eye,
  MapPin,
  Plus,
  Ruler,
  ShieldCheck,
  Sparkles,
  Umbrella,
  Users,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { SeatModelType, SeatRecord, SeatStatus } from '@/types/venue';

export interface SeatInspectorPanelProps {
  variant?: 'desktop' | 'mobile';
  onDismiss?: () => void;
}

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
      className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45',
    };
  }
  switch (status) {
    case 'available':
      return {
        text: 'Còn trống',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
      };
    case 'reserved':
      return {
        text: 'Đang giữ chỗ',
        className: 'bg-amber-500/18 text-amber-300 border-amber-400/40',
      };
    case 'sold':
      return {
        text: 'Đã bán',
        className: 'bg-slate-500/25 text-slate-300 border-slate-400/35',
      };
    case 'unavailable':
      return {
        text: 'Tạm khóa',
        className: 'bg-slate-600/25 text-slate-300 border-slate-500/35',
      };
    default:
      return {
        text: 'Đang chọn',
        className: 'bg-[#E8A849]/20 text-[#F9DE91] border-[#E8A849]/45',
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

    return (
      <div className="pointer-events-auto rounded-2xl bg-[#081020]/96 backdrop-blur-xl border border-[#E8B951]/45 shadow-[0_16px_40px_rgba(0,0,0,0.7)] px-3 py-2.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
              />
              <span className="text-xs font-extrabold text-[#F6F1E7]">Ghế {activeSeat.id}</span>
              <span
                className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold text-white"
                style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
              >
                {activeSeat.tier}
              </span>
              <span className="text-xs font-extrabold text-[#F9DE91]">
                {price.toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="text-[10.5px] text-white/65 truncate mt-0.5">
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
            className="p-1.5 rounded-full bg-white/10 text-white/75 active:scale-95 shrink-0"
            aria-label="Đóng thông tin ghế"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => enterSeatView(activeSeat.id)}
            className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-[#E8B951]/16 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] flex items-center justify-center gap-1 active:scale-[0.98] transition whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Ngồi thử 360°</span>
          </button>

          <button
            type="button"
            onClick={() => openCompareModal(activeSeat.id)}
            className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.08] border border-white/12 text-[11px] font-semibold text-[#F6F1E7] flex items-center justify-center gap-1 active:scale-[0.98] transition shrink-0"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951]" />
            <span>So sánh</span>
          </button>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`flex-1 min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 active:scale-[0.98] transition whitespace-nowrap ${
              inCart
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                : isDisabled
                  ? 'bg-white/8 text-white/35 border border-white/10 cursor-not-allowed'
                  : 'gold-cta'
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

  // Desktop (>= 1024px) — Empty State Concierge Card with 3D Venue Preview Banner
  if (!activeSeat) {
    return (
      <div className="rounded-2xl overflow-hidden bg-[#0A1426]/95 border border-[#E8B951]/25 shadow-lg">
        <div className="relative h-28 w-full overflow-hidden">
          <img
            src={assetUrl('images/presets/overview.webp')}
            alt="Toàn cảnh Mơ Màng Show Tam Đảo"
            className="w-full h-full object-cover"
            loading="eager"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1426] via-[#0A1426]/35 to-transparent" />
          <button
            type="button"
            onClick={() => setExperienceMode('3d')}
            className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-[#E8B951]/55 text-[10.5px] font-bold text-[#F9DE91] flex items-center gap-1 transition cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#E8B951]" />
            <span>Mở không gian 3D</span>
          </button>
          <div className="absolute bottom-2 left-3 right-3">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#F9DE91] font-bold">
              Sân khấu giữa rừng thông
            </div>
            <h3 className="text-sm font-bold text-white leading-snug">
              Chạm chọn ghế trên sơ đồ 2D
            </h3>
          </div>
        </div>

        <div className="p-3 space-y-2.5">
          <p className="text-[11px] text-white/65 leading-relaxed">
            Nhấp vào ghế để giữ chỗ & xem chi tiết khoảng cách, mái che, hoặc{' '}
            <strong className="text-[#F9DE91]">nhấp đúp</strong> để ngồi thử góc nhìn thực tế 360°.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => enterSeatView('A1-10')}
              className="py-2 px-2.5 rounded-xl bg-[#E8B951]/16 hover:bg-[#E8B951]/26 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Ngồi thử 360°</span>
            </button>
            <button
              type="button"
              onClick={() => void findAdjacentSeats(2)}
              className="py-2 px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11px] font-semibold text-[#F6F1E7] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#E8B951] shrink-0" />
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

  return (
    <div className="rounded-2xl overflow-hidden bg-[#0A1426]/95 border border-[#E8B951]/45 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
      {/* Zone 3D View Preview Header */}
      <div className="relative h-24 w-full overflow-hidden">
        <img
          src={assetUrl(zonePreviewImg)}
          alt={`Khu ${activeSeat.zoneLabel}`}
          className="w-full h-full object-cover"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1426] via-[#0A1426]/45 to-black/20" />
        <button
          type="button"
          onClick={() => enterSeatView(activeSeat.id)}
          className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-[#091224]/85 hover:bg-[#10203D] backdrop-blur-md border border-[#E8B951]/65 text-[10.5px] font-bold text-[#F9DE91] flex items-center gap-1 shadow-md transition cursor-pointer"
        >
          <Eye className="w-3 h-3 text-[#E8B951]" />
          <span>Ngồi thử 360°</span>
        </button>

        <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-base font-extrabold text-white tracking-tight">
                Ghế {activeSeat.id}
              </span>
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-sm"
                style={{ backgroundColor: TIER_META[activeSeat.tier].color }}
              >
                {activeSeat.tier}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${badge.className}`}
              >
                {badge.text}
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-base font-extrabold text-[#F9DE91] leading-none">
              {price.toLocaleString('vi-VN')}đ
            </div>
            <div className="text-[9.5px] text-white/60 mt-0.5">Gồm 01 đồ uống</div>
          </div>
        </div>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-white/70">
          <MapPin className="w-3.5 h-3.5 text-[#E8B951] shrink-0" />
          <span>
            Khu {activeSeat.zoneLabel} • Nhóm {activeSeat.groupCode}
          </span>
        </div>

        {/* Attributes 2x2 Grid */}
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] px-2.5 py-1.5">
            <div className="text-[9.5px] text-white/50 flex items-center gap-1">
              <Ruler className="w-3 h-3 text-[#E8B951]" /> Khoảng cách
            </div>
            <div className="font-semibold text-[#F6F1E7] mt-0.5">
              ~{activeSeat.distanceToStage}m • Góc {activeSeat.viewAngleOffsetDeg}°
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] px-2.5 py-1.5">
            <div className="text-[9.5px] text-white/50 flex items-center gap-1">
              <Armchair className="w-3 h-3 text-[#E8B951]" /> Loại ghế
            </div>
            <div className="font-semibold text-[#F6F1E7] mt-0.5 truncate">
              {SEAT_TYPE_LABEL[activeSeat.seatType]}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] px-2.5 py-1.5">
            <div className="text-[9.5px] text-white/50 flex items-center gap-1">
              <Umbrella className="w-3 h-3 text-[#E8B951]" /> Không gian
            </div>
            <div className="font-semibold text-[#F6F1E7] mt-0.5 truncate">
              {SHELTER_LABEL[activeSeat.shelter]}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] px-2.5 py-1.5">
            <div className="text-[9.5px] text-white/50 flex items-center gap-1">
              <Compass className="w-3 h-3 text-[#E8B951]" /> Vị trí hàng
            </div>
            <div className="font-semibold text-[#F6F1E7] mt-0.5">
              {AISLE_LABEL[activeSeat.aisleProximity]}
            </div>
          </div>
        </div>

        {/* Sightline Note */}
        {activeSeat.obstructionNote ? (
          <div className="flex items-start gap-2 rounded-xl px-2.5 py-1.5 bg-amber-500/12 border border-amber-400/35 text-[10.5px] text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
            <span>{activeSeat.obstructionNote}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 bg-emerald-500/10 border border-emerald-400/25 text-[10.5px] text-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>Tầm nhìn thoáng hướng trực diện sân khấu.</span>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-1.5 pt-0.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => enterSeatView(activeSeat.id)}
              className="py-2 px-2.5 rounded-xl bg-[#E8B951]/16 hover:bg-[#E8B951]/26 border border-[#E8B951]/45 text-xs font-bold text-[#F9DE91] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Ngồi thử 360°</span>
            </button>

            <button
              type="button"
              onClick={() => openCompareModal(activeSeat.id)}
              className="py-2 px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/14 text-xs font-semibold text-[#F6F1E7] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#E8B951] shrink-0" />
              <span>So sánh 2 ghế</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => void toggleSeatInCart(activeSeat.id)}
            className={`w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
              inCart
                ? 'bg-emerald-500/20 hover:bg-emerald-500/28 text-emerald-200 border border-emerald-400/45 cursor-pointer'
                : isDisabled
                  ? 'bg-white/[0.05] text-white/35 border border-white/10 cursor-not-allowed'
                  : 'gold-cta cursor-pointer'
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
