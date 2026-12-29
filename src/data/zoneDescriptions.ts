import type { SeatRecord, SeatShelter, TicketTier } from '@/types/venue';

export const SHELTER_LABELS: Record<SeatShelter, string> = {
  'open-air': 'Ngoài trời',
  covered: 'Có mái che',
  'flexible-roof': 'Mái che linh hoạt',
  'open-flexible': 'Ngoài trời · Mái che linh hoạt',
};

export interface ZoneDescriptionSpec {
  /** Canonical zone key matching seat groupCode or range */
  id: string;
  /** Short customer-facing zone title */
  title: string;
  /** Floor / wing summary */
  location: string;
  /** Roof / weather protection status */
  shelter: SeatShelter;
  /** Default concise 1-line summary (shown on zone strip / neutral views) */
  shortNote: string;
  /** Optional concise note tailored to VIP (red) seats in mixed-color zones */
  vipNote?: string;
  /** Optional concise note tailored to Standard (blue) seats in mixed-color zones */
  standardNote?: string;
  /** Optional concise note tailored to Economy (yellow) seats */
  economyNote?: string;
  /** Subtle sightline caution flag (A3, A6) so UI can tint softly */
  limitedSightline?: boolean;
}

/**
 * OFFICIAL 17-ZONE GROUND-TRUTH SEAT MAP DESCRIPTIONS — MƠ MÀNG SHOW TAM ĐẢO
 * Single source of truth used across 2D Map, 3D HUD, Seat Comparison, Sidebar,
 * Booking Modal, E-Ticket Card, Homepage tiers, and Blog guides.
 */
export const ZONE_DESCRIPTIONS: Record<string, ZoneDescriptionSpec> = {
  A1: {
    id: 'A1',
    title: 'Khu A1',
    location: 'Tầng 1 đối diện sân khấu',
    shelter: 'open-air',
    shortNote: 'Tầng 1 chính diện · 2 hàng giật cấp (sau cao hơn), view thoáng dễ quan sát',
  },
  A2: {
    id: 'A2',
    title: 'Khu A2',
    location: 'Tầng 2 đối diện sân khấu',
    shelter: 'covered',
    shortNote: 'Tầng 2 chính diện · Hàng võng lưới, view thoáng dễ quan sát',
  },
  A3: {
    id: 'A3',
    title: 'Khu A3',
    location: 'Cánh phải ca sĩ',
    shelter: 'open-air',
    shortNote: 'Cánh phải ca sĩ · Võng lưới thấp, tầm nhìn hơi hạn chế',
    limitedSightline: true,
  },
  A4: {
    id: 'A4',
    title: 'Khu A4',
    location: 'Cánh phải ca sĩ (sau A3)',
    shelter: 'open-air',
    shortNote: 'Cánh phải ca sĩ (sau A3) · Ghế nhựa trắng, gần và dễ quan sát',
  },
  A5: {
    id: 'A5',
    title: 'Khu A5',
    location: 'Cánh phải ca sĩ (sau A4)',
    shelter: 'open-air',
    shortNote: 'Cánh phải ca sĩ (sau A4) · Hàng ghế đen',
  },
  A6: {
    id: 'A6',
    title: 'Khu A6',
    location: 'Cánh phải sân khấu',
    shelter: 'covered',
    shortNote: 'Cánh phải sân khấu · Tầm nhìn khá hạn chế',
    limitedSightline: true,
  },
  'A7-A9': {
    id: 'A7-A9',
    title: 'Khu A7–A9',
    location: 'Cánh trái sân khấu',
    shelter: 'open-air',
    shortNote: 'Cánh trái sân khấu · View thoáng đẹp, dễ giao lưu ca sĩ',
  },
  B1: {
    id: 'B1',
    title: 'Khu B1',
    location: 'Tầng 2 đối diện sân khấu',
    shelter: 'covered',
    shortNote: 'Tầng 2 chính diện (hàng đầu) · View thoáng dễ quan sát',
  },
  'B2-B3': {
    id: 'B2-B3',
    title: 'Khu B2–B3',
    location: 'Tầng 2 đối diện sân khấu',
    shelter: 'covered',
    shortNote: 'Tầng 2 chính diện · Ngay sau hàng B1',
  },
  B4: {
    id: 'B4',
    title: 'Khu B4',
    location: 'Tầng 2 đối diện sân khấu',
    shelter: 'covered',
    shortNote: 'Tầng 2 chính diện (2 băng ghế) · Ghế đỏ băng sau cao thoáng hơn ghế xanh',
    vipNote: 'Tầng 2 chính diện · Băng sau cao hơn, view thoáng dễ quan sát',
    standardNote: 'Tầng 2 chính diện · Băng trước, nằm sau 3 hàng ghế',
  },
  'B5-B6': {
    id: 'B5-B6',
    title: 'Khu B5–B6',
    location: 'Hơi chếch tay phải sân khấu',
    shelter: 'covered',
    shortNote: 'Chếch phải sân khấu · Ghế đỏ view rất thoáng đẹp hơn ghế xanh',
    vipNote: 'Chếch phải sân khấu · View rất thoáng đẹp',
    standardNote: 'Chếch phải sân khấu · Tầm nhìn hẹp hơn hạng đỏ',
  },
  'B7-B12': {
    id: 'B7-B12',
    title: 'Khu B7–B12',
    location: 'Tầng 2 cánh phải ca sĩ',
    shelter: 'covered',
    shortNote: 'Tầng 2 cánh phải ca sĩ · Các hạng đỏ view thoáng',
    vipNote: 'Tầng 2 cánh phải ca sĩ · Hạng đỏ view thoáng',
    standardNote: 'Tầng 2 cánh phải ca sĩ · Hàng sau có mái che',
    economyNote: 'Tầng 2 cánh phải ca sĩ · Hàng sau tiết kiệm, có mái che',
  },
  C: {
    id: 'C',
    title: 'Khu C',
    location: 'Cánh trái sân khấu',
    shelter: 'covered',
    shortNote: 'Cánh trái sân khấu · Ghế đỏ view thoáng đẹp hơn ghế xanh',
    vipNote: 'Cánh trái sân khấu · View thoáng đẹp',
    standardNote: 'Cánh trái sân khấu · Tầm nhìn hẹp hơn hạng đỏ',
  },
  'D1-D2': {
    id: 'D1-D2',
    title: 'Khu D1–D2',
    location: 'Đối diện sân khấu',
    shelter: 'open-air',
    shortNote: 'Đối diện sân khấu · View thoáng đẹp',
  },
  'D3-D10': {
    id: 'D3-D10',
    title: 'Khu D3–D10',
    location: 'Cánh trái sân khấu',
    shelter: 'open-flexible',
    shortNote: 'Cánh trái sân khấu · Ghế đỏ view thoáng đẹp hơn ghế xanh',
    vipNote: 'Cánh trái sân khấu · View thoáng đẹp',
    standardNote: 'Cánh trái sân khấu · Tầm nhìn hẹp hơn hạng đỏ',
  },
  'E0-E5': {
    id: 'E0-E5',
    title: 'Khu E0–E5',
    location: 'Tầng 3 đối diện sân khấu',
    shelter: 'flexible-roof',
    shortNote: 'Tầng 3 chính diện · Ghế giật cấp, hạng đỏ view thoáng dễ quan sát hơn',
    vipNote: 'Tầng 3 chính diện · Ghế giật cấp, view thoáng dễ quan sát',
    standardNote: 'Tầng 3 chính diện · Ghế giật cấp (sau các vị trí đỏ)',
    economyNote: 'Tầng 3 chính diện · Hàng sau giật cấp, giá tiết kiệm',
  },
  'E7-E12': {
    id: 'E7-E12',
    title: 'Khu E7–E12',
    location: 'Tầng 3 cánh phải ca sĩ',
    shelter: 'flexible-roof',
    shortNote: 'Tầng 3 cánh phải ca sĩ · Hạng đỏ view thoáng, hạng xanh hàng sau',
    vipNote: 'Tầng 3 cánh phải ca sĩ · Hàng trước view thoáng',
    standardNote: 'Tầng 3 cánh phải ca sĩ · Nằm sau các hàng đỏ',
    economyNote: 'Tầng 3 cánh phải ca sĩ · Hàng sau tiết kiệm',
  },
};

/** Maps any individual seat's groupCode ("A7", "B3", "D6", "E11", "C"...) to its canonical 17-zone key */
export function resolveZoneKeyFromGroup(groupCode: string): string {
  const g = groupCode.trim().toUpperCase();
  if (g === 'A1' || g === 'A2' || g === 'A3' || g === 'A4' || g === 'A5' || g === 'A6') return g;
  if (g === 'A7' || g === 'A8' || g === 'A9') return 'A7-A9';
  if (g === 'B1') return 'B1';
  if (g === 'B2' || g === 'B3') return 'B2-B3';
  if (g === 'B4') return 'B4';
  if (g === 'B5' || g === 'B6') return 'B5-B6';
  if (/^B(7|8|9|10|11|12)$/.test(g)) return 'B7-B12';
  if (g === 'C') return 'C';
  if (g === 'D1' || g === 'D2') return 'D1-D2';
  if (/^D([3-9]|10)$/.test(g)) return 'D3-D10';
  if (/^E[0-5]$/.test(g)) return 'E0-E5';
  if (/^E([7-9]|10|11|12)$/.test(g)) return 'E7-E12';
  return g;
}

/** Extracts groupCode from a seatId such as "B4-25", "E10-08", or "C-04" */
export function extractGroupCodeFromSeatId(seatId: string): string {
  const cleaned = String(seatId || '').trim().toUpperCase();
  const dash = cleaned.indexOf('-');
  if (dash > 0) return cleaned.slice(0, dash);
  const m = cleaned.match(/^([A-Z]+\d*)/);
  return m ? m[1] : cleaned;
}

/** Clean display name for macro zoneLabel (replaces legacy "C (Trong nhà)" -> "C") */
export function formatDisplayZoneLabel(zoneLabel: string): string {
  const z = String(zoneLabel || '').trim();
  if (z === 'C (Trong nhà)' || z.toLowerCase() === 'c (trong nhà)') return 'C';
  return z;
}

/** Returns concise zone summary for a 2D map macro filter zone (e.g. "A4 - A5", "B1 - B4", "C (Trong nhà)") */
export function getMacroZoneDescription(filterZone: string): {
  title: string;
  shelterLabel: string;
  note: string;
  limitedSightline?: boolean;
} | null {
  const key = filterZone.trim();
  if (!key || key === 'ALL') return null;

  const macroMap: Record<string, { title: string; shelterLabel: string; note: string; limitedSightline?: boolean }> = {
    A1: {
      title: 'Khu A1',
      shelterLabel: SHELTER_LABELS['open-air'],
      note: ZONE_DESCRIPTIONS.A1.shortNote,
    },
    A2: {
      title: 'Khu A2',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS.A2.shortNote,
    },
    'A3 (Lưới)': {
      title: 'Khu A3',
      shelterLabel: SHELTER_LABELS['open-air'],
      note: ZONE_DESCRIPTIONS.A3.shortNote,
      limitedSightline: true,
    },
    'A4 - A5': {
      title: 'Khu A4–A5',
      shelterLabel: SHELTER_LABELS['open-air'],
      note: 'Cánh phải ca sĩ · A4 ghế nhựa trắng gần dễ quan sát, A5 hàng ghế đen phía sau',
    },
    A6: {
      title: 'Khu A6',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS.A6.shortNote,
      limitedSightline: true,
    },
    'A7 - A9': {
      title: 'Khu A7–A9',
      shelterLabel: SHELTER_LABELS['open-air'],
      note: ZONE_DESCRIPTIONS['A7-A9'].shortNote,
    },
    'B1 - B4': {
      title: 'Khu B1–B4',
      shelterLabel: SHELTER_LABELS.covered,
      note: 'Tầng 2 chính diện · B1 hàng đầu thoáng, B2–B3 kế sau, B4 gồm 2 băng (ghế đỏ cao thoáng hơn ghế xanh)',
    },
    'B5 - B6': {
      title: 'Khu B5–B6',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS['B5-B6'].shortNote,
    },
    'B7 - B12': {
      title: 'Khu B7–B12',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS['B7-B12'].shortNote,
    },
    'C (Trong nhà)': {
      title: 'Khu C',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS.C.shortNote,
    },
    C: {
      title: 'Khu C',
      shelterLabel: SHELTER_LABELS.covered,
      note: ZONE_DESCRIPTIONS.C.shortNote,
    },
    'D1 - D2': {
      title: 'Khu D1–D2',
      shelterLabel: SHELTER_LABELS['open-air'],
      note: ZONE_DESCRIPTIONS['D1-D2'].shortNote,
    },
    'D3 - D10': {
      title: 'Khu D3–D10',
      shelterLabel: SHELTER_LABELS['open-flexible'],
      note: ZONE_DESCRIPTIONS['D3-D10'].shortNote,
    },
    'E0 - E5': {
      title: 'Khu E0–E5',
      shelterLabel: SHELTER_LABELS['flexible-roof'],
      note: ZONE_DESCRIPTIONS['E0-E5'].shortNote,
    },
    'E7 - E12': {
      title: 'Khu E7–E12',
      shelterLabel: SHELTER_LABELS['flexible-roof'],
      note: ZONE_DESCRIPTIONS['E7-E12'].shortNote,
    },
  };

  return macroMap[key] ?? null;
}

/**
 * Returns the exact concise, tier-aware (Red/VIP vs Blue/Standard vs Yellow/Economy) description
 * and shelter label for any seat or seatId.
 */
export function getSeatZoneInfo(
  seatOrId: Pick<SeatRecord, 'groupCode' | 'tier' | 'shelter'> | string,
  effectiveTier?: TicketTier
): {
  zoneKey: string;
  shelter: SeatShelter;
  shelterLabel: string;
  note: string;
  compactLine: string;
  limitedSightline: boolean;
} {
  const groupCode =
    typeof seatOrId === 'string' ? extractGroupCodeFromSeatId(seatOrId) : seatOrId.groupCode;
  const tier = effectiveTier ?? (typeof seatOrId === 'string' ? undefined : seatOrId.tier);
  const zoneKey = resolveZoneKeyFromGroup(groupCode);
  const spec = ZONE_DESCRIPTIONS[zoneKey];

  if (!spec) {
    const fallbackShelter: SeatShelter =
      typeof seatOrId === 'string' ? 'open-air' : seatOrId.shelter;
    const shelterLabel = SHELTER_LABELS[fallbackShelter];
    return {
      zoneKey,
      shelter: fallbackShelter,
      shelterLabel,
      note: shelterLabel,
      compactLine: shelterLabel,
      limitedSightline: false,
    };
  }

  let note = spec.shortNote;
  if (tier === 'VIP' && spec.vipNote) {
    note = spec.vipNote;
  } else if (tier === 'Standard' && spec.standardNote) {
    note = spec.standardNote;
  } else if (tier === 'Economy' && spec.economyNote) {
    note = spec.economyNote;
  }

  const shelterLabel = SHELTER_LABELS[spec.shelter];
  return {
    zoneKey,
    shelter: spec.shelter,
    shelterLabel,
    note,
    compactLine: `${note} · ${shelterLabel}`,
    limitedSightline: Boolean(spec.limitedSightline),
  };
}
