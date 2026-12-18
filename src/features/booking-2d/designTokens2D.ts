import type { SeatModelType, SeatRecord, SeatStatus, TicketTier } from '@/types/venue';

export const TIER_ORDER: readonly TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'] as const;

/**
 * Quiet Luxury Tier Color System (Section 8.5):
 * - VVIP: Champagne Gold (#C39A52)
 * - VIP: Forest Green (#37826C)
 * - Standard: Muted Alpine Blue (#6486B5)
 * - Economy: Soft Dusk Lavender (#A18DBC)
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
  }
> = {
  VVIP: {
    label: 'Hạng VVIP',
    shortLabel: 'VVIP',
    fill: '#C39A52',
    backrest: '#E4C992',
    border: '#9B7634',
    softBg: '#F9F4EA',
    softBorder: '#E5D3B3',
    textInk: '#78571D',
  },
  VIP: {
    label: 'Hạng VIP',
    shortLabel: 'VIP',
    fill: '#37826C',
    backrest: '#7EC0AC',
    border: '#25614F',
    softBg: '#ECF5F2',
    softBorder: '#BFE0D6',
    textInk: '#1F5646',
  },
  Standard: {
    label: 'Standard',
    shortLabel: 'Standard',
    fill: '#6486B5',
    backrest: '#A8C1E2',
    border: '#496894',
    softBg: '#EFF4FA',
    softBorder: '#C7D7EC',
    textInk: '#36527A',
  },
  Economy: {
    label: 'Economy',
    shortLabel: 'Economy',
    fill: '#A18DBC',
    backrest: '#CFC2E1',
    border: '#7C6799',
    softBg: '#F5F2F9',
    softBorder: '#DAD0E8',
    textInk: '#5E497A',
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
