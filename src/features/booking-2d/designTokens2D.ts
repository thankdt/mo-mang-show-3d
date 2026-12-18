import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

export const TIER_ORDER: readonly TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'] as const;

/**
 * Ticketbox Dark 2D Ticketing Surface & Semantic Tokens
 */
export const VIEW_2D_TOKENS = {
  bgPrimary: '#27272A',
  bgDeep: '#18181B',
  mapCanvas: '#202023',
  surface: '#38383D',
  surfaceElevated: '#424247',
  surfaceHover: '#45454A',
  border: '#48484E',
  divider: '#4B4B50',
  green: '#2DC275',
  greenHover: '#26AD67',
  greenActive: '#21995B',
  greenSoft: 'rgba(45, 194, 117, 0.14)',
  textPrimary: '#FFFFFF',
  textSecondary: '#B8B8C0',
  textMuted: '#92929D',
  error: '#FF5757',
  warning: '#FFB547',
} as const;

/**
 * Seat Status Visual Tokens on Dark `#202023` Map Canvas
 */
export const STATUS_DESIGN_2D: Record<
  SeatStatus,
  {
    label: string;
    fill: string;
    border: string;
    textOnFill: string;
  }
> = {
  available: {
    label: 'Còn trống',
    fill: '#2DC275',
    border: '#21995B',
    textOnFill: '#18181B',
  },
  selected: {
    label: 'Đang chọn',
    fill: '#2DC275',
    border: '#FFFFFF',
    textOnFill: '#18181B',
  },
  reserved: {
    label: 'Đang giữ chỗ',
    fill: '#85858F',
    border: '#6E6E78',
    textOnFill: '#18181B',
  },
  sold: {
    label: 'Đã bán',
    fill: '#505056',
    border: '#3F3F46',
    textOnFill: '#B8B8C0',
  },
  unavailable: {
    label: 'Tạm khóa',
    fill: '#505056',
    border: '#3F3F46',
    textOnFill: '#B8B8C0',
  },
};

/**
 * Ticketbox Dark Mode Tier Palette:
 * - VVIP: Gold (#F5B942)
 * - VIP: Pink (#ED6694)
 * - Standard: Blue (#5498F5)
 * - Economy: Purple (#A78BFA)
 * All tier fills pair with `textOnFill: '#18181B'` for WCAG AA+ contrast.
 */
export const TIER_DESIGN_2D: Record<
  TicketTier,
  {
    label: string;
    shortLabel: string;
    fill: string;
    backrest: string;
    border: string;
    softBg: string;
    softBorder: string;
    textInk: string;
    textOnFill: string;
  }
> = {
  VVIP: {
    label: 'Hạng VVIP',
    shortLabel: 'VVIP',
    fill: '#F5B942',
    backrest: '#FAD37A',
    border: '#D99B26',
    softBg: 'rgba(245, 185, 66, 0.16)',
    softBorder: 'rgba(245, 185, 66, 0.44)',
    textInk: '#F5B942',
    textOnFill: '#18181B',
  },
  VIP: {
    label: 'Hạng VIP',
    shortLabel: 'VIP',
    fill: '#ED6694',
    backrest: '#F59BB9',
    border: '#CC4775',
    softBg: 'rgba(237, 102, 148, 0.16)',
    softBorder: 'rgba(237, 102, 148, 0.44)',
    textInk: '#F48FB3',
    textOnFill: '#18181B',
  },
  Standard: {
    label: 'Standard',
    shortLabel: 'Standard',
    fill: '#5498F5',
    backrest: '#8FC0FA',
    border: '#3476D4',
    softBg: 'rgba(84, 152, 245, 0.16)',
    softBorder: 'rgba(84, 152, 245, 0.44)',
    textInk: '#85B8FA',
    textOnFill: '#18181B',
  },
  Economy: {
    label: 'Economy',
    shortLabel: 'Economy',
    fill: '#A78BFA',
    backrest: '#C8B6FC',
    border: '#8364DE',
    softBg: 'rgba(167, 139, 250, 0.16)',
    softBorder: 'rgba(167, 139, 250, 0.44)',
    textInk: '#C4B5FD',
    textOnFill: '#18181B',
  },
};

export const SHELTER_LABELS_2D: Record<SeatRecord['shelter'], string> = {
  covered: 'Có mái che',
  'semi-covered': 'Bán mái che',
  'open-air': 'Ngoài trời',
};

export const SHELTER_DETAIL_2D: Record<SeatRecord['shelter'], string> = {
  covered: 'Trong nhà / Dưới mái che',
  'semi-covered': 'Mái hiên bán ngoài trời',
  'open-air': 'Ngoài trời giữa rừng thông',
};

export const SEAT_TYPE_LABELS_2D: Record<SeatModelType, string> = {
  'orange-shell': 'Ghế băng khán đài',
  'white-ornate': 'Ghế tựa cổ điển',
  'director-fold': 'Ghế đạo diễn',
  'bench-cushion': 'Ghế băng có đệm',
  'hammock-beanbag': 'Lưới võng / Đệm lười',
};

export function getSeatStatusText(status: SeatStatus, isInCart: boolean): string {
  if (isInCart) return 'Đang chọn';
  switch (status) {
    case 'available':
      return 'Còn trống';
    case 'reserved':
      return 'Đang giữ chỗ';
    case 'sold':
      return 'Đã bán';
    case 'unavailable':
      return 'Tạm khóa';
    default:
      return 'Đang chọn';
  }
}

export function getZonePreviewImage(seat: SeatRecord | null): string {
  if (!seat) return 'images/presets/overview.webp';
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

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}
