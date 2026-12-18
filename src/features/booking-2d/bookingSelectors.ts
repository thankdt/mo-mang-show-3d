import { VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { TIER_ORDER } from '@/features/booking-2d/designTokens2D';
import type {
  SeatRecord,
  SeatShelterFilter,
  SeatStatus,
  SeatStatusFilter,
  ShowEvent,
  TicketTier,
} from '@/types/venue';

export interface SeatFilterOptions {
  filterZone?: string;
  filterTier?: TicketTier | 'ALL';
  filterStatus?: SeatStatusFilter;
  filterShelter?: SeatShelterFilter;
  filterMaxPrice?: number | null;
  onlyAvailable?: boolean;
  searchQuery?: string;
  show?: ShowEvent;
}

export interface OrderPricingSummary {
  subtotal: number;
  discount: number;
  finalTotal: number;
  voucherValid: boolean;
  voucherLabel: string | null;
}

export interface TierAvailabilitySummary {
  total: number;
  available: number;
  sold: number;
  held: number;
  price: number;
}

export interface ShowAvailabilitySummary {
  totalSeats: number;
  availableCount: number;
  soldCount: number;
  heldCount: number;
  minPrice: number;
  maxPrice: number;
  byTier: Record<TicketTier, TierAvailabilitySummary>;
}

export interface CustomerInfoValidationResult {
  valid: boolean;
  errors: {
    name?: string;
    phone?: string;
    email?: string;
  };
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getSeatShortStatusLabel(status: SeatStatus, isInCart: boolean): string {
  if (isInCart) return 'Đang chọn';
  switch (status) {
    case 'available':
      return 'Còn trống';
    case 'reserved':
      return 'Đang giữ';
    case 'sold':
      return 'Đã bán';
    case 'unavailable':
      return 'Tạm khóa';
    default:
      return 'Đang chọn';
  }
}

export function filterSeats(
  seats: readonly SeatRecord[],
  statuses: Record<string, SeatStatus>,
  cartSeatIds: readonly string[],
  filters: SeatFilterOptions
): SeatRecord[] {
  const {
    filterZone = 'ALL',
    filterTier = 'ALL',
    filterStatus = 'ALL',
    filterShelter = 'ALL',
    filterMaxPrice = null,
    onlyAvailable = false,
    searchQuery = '',
    show,
  } = filters;

  const q = searchQuery.trim().replace(/\s+/g, ' ').toUpperCase();
  const effectiveStatus: SeatStatusFilter =
    filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';
  const cartSet = new Set(cartSeatIds);

  return seats.filter((s) => {
    if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
    if (filterTier !== 'ALL' && s.tier !== filterTier) return false;
    if (filterShelter !== 'ALL' && s.shelter !== filterShelter) return false;
    if (filterMaxPrice !== null && show && show.tierPrices[s.tier] > filterMaxPrice) return false;

    const st = statuses[s.id] ?? 'available';
    const inCart = cartSet.has(s.id);
    if (effectiveStatus === 'available' && st !== 'available' && !inCart) return false;
    if (effectiveStatus === 'reserved' && st !== 'reserved') return false;
    if (effectiveStatus === 'sold' && st !== 'sold' && st !== 'unavailable') return false;

    if (q) {
      const corpus = `${s.id} | ${s.groupCode} | KHU ${s.groupCode} | KHU ${s.section} | ${s.zoneLabel} | KHU ${s.zoneLabel}`.toUpperCase();
      if (!corpus.includes(q)) return false;
    }

    return true;
  });
}

export function computeOrderPricing(
  seatIds: readonly string[],
  show: ShowEvent,
  appliedVoucher: string | null
): OrderPricingSummary {
  const subtotal = seatIds.reduce((sum, id) => {
    const seat = SEATS_BY_ID[id];
    return sum + (seat ? show.tierPrices[seat.tier] : 0);
  }, 0);

  const normVoucher = appliedVoucher ? appliedVoucher.trim().toUpperCase() : '';
  const voucher = normVoucher ? VOUCHERS[normVoucher] : undefined;

  if (!voucher) {
    return {
      subtotal,
      discount: 0,
      finalTotal: subtotal,
      voucherValid: !normVoucher,
      voucherLabel: null,
    };
  }

  const discount =
    subtotal > 0
      ? voucher.type === 'percent'
        ? Math.round((subtotal * voucher.value) / 100)
        : Math.min(subtotal, voucher.value)
      : 0;

  return {
    subtotal,
    discount,
    finalTotal: Math.max(0, subtotal - discount),
    voucherValid: true,
    voucherLabel: voucher.label,
  };
}

export function computeShowAvailabilitySummary(
  show: ShowEvent,
  seatStatusesByShow: Record<string, Record<string, SeatStatus>>
): ShowAvailabilitySummary {
  const statuses = seatStatusesByShow[show.id] ?? {};

  const byTier: Record<TicketTier, TierAvailabilitySummary> = {
    VVIP: { total: 0, available: 0, sold: 0, held: 0, price: show.tierPrices.VVIP },
    VIP: { total: 0, available: 0, sold: 0, held: 0, price: show.tierPrices.VIP },
    Standard: { total: 0, available: 0, sold: 0, held: 0, price: show.tierPrices.Standard },
    Economy: { total: 0, available: 0, sold: 0, held: 0, price: show.tierPrices.Economy },
  };

  let availableCount = 0;
  let soldCount = 0;
  let heldCount = 0;

  for (let i = 0; i < ALL_SEATS.length; i++) {
    const seat = ALL_SEATS[i];
    const st = statuses[seat.id] ?? 'available';
    const tierBucket = byTier[seat.tier];
    tierBucket.total += 1;

    if (st === 'reserved') {
      heldCount += 1;
      tierBucket.held += 1;
    } else if (st === 'sold' || st === 'unavailable') {
      soldCount += 1;
      tierBucket.sold += 1;
    } else {
      availableCount += 1;
      tierBucket.available += 1;
    }
  }

  const prices = TIER_ORDER.map((tier) => show.tierPrices[tier]);

  return {
    totalSeats: ALL_SEATS.length,
    availableCount,
    soldCount,
    heldCount,
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
    byTier,
  };
}

const VN_PHONE_REGEX = /^(?:0[35789]\d{8}|0\d{9,10}|\+84[35789]\d{8})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateCustomerInfo(input: {
  name: string;
  phone: string;
  email: string;
}): CustomerInfoValidationResult {
  const errors: CustomerInfoValidationResult['errors'] = {};

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    errors.name = 'Vui lòng nhập họ và tên người nhận vé.';
  } else if (trimmedName.length < 2) {
    errors.name = 'Họ và tên cần tối thiểu 2 ký tự.';
  }

  const cleanPhone = input.phone.replace(/[\s.-]/g, '').trim();
  if (!cleanPhone) {
    errors.phone = 'Vui lòng nhập số điện thoại liên hệ.';
  } else if (!VN_PHONE_REGEX.test(cleanPhone)) {
    errors.phone = 'Số điện thoại Việt Nam chưa hợp lệ (10–11 chữ số, bắt đầu bằng 0 hoặc +84).';
  }

  const trimmedEmail = input.email.trim();
  if (!trimmedEmail) {
    errors.email = 'Vui lòng nhập địa chỉ email nhận vé điện tử.';
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = 'Địa chỉ email chưa đúng định dạng (ví dụ: ten@email.com).';
  }

  return {
    valid: !errors.name && !errors.phone && !errors.email,
    errors,
  };
}
