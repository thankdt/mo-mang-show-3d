import { TIER_META } from '@/config/venueConfig';
import type { SeatOverrideRecord, SeatRecord, ShowEvent, TicketTier } from '@/types/venue';

export const ALL_TICKET_TIERS: TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'];

const VALID_HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Resolves the live display color for a ticket tier on a show, honoring Admin's
 * configured `colorHex` and falling back cleanly to `TIER_META[tier].color`.
 */
export function getShowTierColor(
  show: Pick<ShowEvent, 'tierColors'> | null | undefined,
  tier: TicketTier
): string {
  const custom = show?.tierColors?.[tier]?.trim();
  if (custom && VALID_HEX_COLOR_RE.test(custom)) {
    return custom;
  }
  return TIER_META[tier].color;
}

export interface EffectiveSeatPrice {
  tier: TicketTier;
  price: number;
  hasCustomTier: boolean;
  hasCustomPrice: boolean;
  note: string | null;
}

/**
 * Returns the active ticket tiers configured for a show in canonical display order
 * (falls back to all 4 tiers when a show does not specify a subset).
 */
export function getShowActiveTiers(show: Pick<ShowEvent, 'activeTiers'>): TicketTier[] {
  if (Array.isArray(show.activeTiers) && show.activeTiers.length > 0) {
    const valid = ALL_TICKET_TIERS.filter((t) => show.activeTiers!.includes(t));
    if (valid.length > 0) return valid;
  }
  return ALL_TICKET_TIERS;
}

/**
 * Official Tam Đảo tier-plan label printed in top-right of the 3 official 2D floorplans:
 * - 2 tiers (VIP + Standard):            MƠ MÀNG
 * - 3 tiers (VIP + Standard + Economy):  MỘNG MƠ
 * - 4 tiers (VVIP + VIP + Std + Econ):   VƯƠNG VẤN
 */
export function getOfficialPresetDisplayName(activeTiers: readonly TicketTier[]): string {
  const set = new Set(activeTiers);
  if (set.size === 2 && set.has('VIP') && set.has('Standard')) return 'MƠ MÀNG';
  if (set.size === 3 && set.has('VIP') && set.has('Standard') && set.has('Economy')) return 'MỘNG MƠ';
  if (set.size === 4) return 'VƯƠNG VẤN';
  return 'MƠ MÀNG';
}

/**
 * Resolves the exact seat tier for 2-tier ("Mơ Màng"), 3-tier ("Mộng Mơ"), or 4-tier ("Vương Vấn")
 * official Mơ Màng Show Tam Đảo plans when no backend tier override is present.
 */
export function resolveOfficialTamDaoTier(
  seat: Pick<SeatRecord, 'groupCode' | 'seatNumber' | 'tier'>,
  activeTiers: readonly TicketTier[]
): TicketTier {
  const set = new Set(activeTiers);
  const preset =
    set.size === 2 && set.has('VIP') && set.has('Standard')
      ? '2_TIERS'
      : set.size === 3 && set.has('VIP') && set.has('Standard') && set.has('Economy')
        ? '3_TIERS'
        : set.size === 4
          ? '4_TIERS'
          : null;

  if (!preset) {
    return set.has(seat.tier) ? seat.tier : (activeTiers[0] ?? seat.tier);
  }

  const g = seat.groupCode.trim().toUpperCase();
  const n = Number(seat.seatNumber);

  if (g === 'A1' || g === 'A2') return preset === '4_TIERS' ? 'VVIP' : 'VIP';
  if (g === 'B11' || g === 'B12' || g === 'E5') return preset === '2_TIERS' ? 'Standard' : 'Economy';
  if (g === 'E12') return preset === '3_TIERS' ? 'Economy' : 'Standard';
  if (
    g === 'A4' ||
    g === 'A7' ||
    g === 'A8' ||
    g === 'A9' ||
    g === 'D1' ||
    g === 'D2' ||
    g === 'E0' ||
    g === 'E7' ||
    g === 'E8' ||
    g === 'E9' ||
    g === 'E10'
  ) {
    return 'VIP';
  }
  if (
    g === 'A3' ||
    g === 'A5' ||
    g === 'A6' ||
    g === 'B2' ||
    g === 'B3' ||
    g === 'B9' ||
    g === 'B10' ||
    g === 'D9' ||
    g === 'D10' ||
    g === 'E4' ||
    g === 'E11'
  ) {
    return 'Standard';
  }
  if (g === 'B1') return n <= 4 ? 'Standard' : 'VIP';
  if (g === 'B4') return n <= 20 || n === 26 || n === 27 || n === 36 || n === 37 ? 'Standard' : 'VIP';
  if (g === 'B5' || g === 'B6') return n <= 3 ? 'Standard' : 'VIP';
  if (g === 'B7' || g === 'B8') return n <= 5 ? 'Standard' : 'VIP';
  if (g === 'C') return n <= 8 ? 'VIP' : 'Standard';
  if (g === 'D3') return n <= 4 ? 'Standard' : 'VIP';
  if (g === 'D4' || g === 'D5' || g === 'D6' || g === 'D7' || g === 'D8') {
    return n <= 4 || n === 11 || n === 12 ? 'Standard' : 'VIP';
  }
  if (g === 'E1') return n === 13 || n === 14 || n === 27 || n === 28 || n === 29 ? 'Standard' : 'VIP';
  if (g === 'E2' || g === 'E3') return n === 13 || n === 14 || n === 27 || n === 28 ? 'Standard' : 'VIP';
  return seat.tier;
}

/**
 * Formats VND into a compact label WITHOUT ever rounding away tens-of-thousands
 * (e.g. 1.250.000 -> "1.25tr", 1.350.000 -> "1.35tr", 1.600.000 -> "1.6tr", 950.000 -> "950k").
 * Prevents the `.toFixed(1)` bug where 1.250.000đ was rounded up to "1.3tr" (+50.000đ).
 */
export function formatExactCompactVnd(
  amount: number,
  options?: { decimalSeparator?: '.' | ',' }
): string {
  const sep = options?.decimalSeparator ?? '.';
  if (!Number.isFinite(amount) || amount <= 0) return '—';
  const rounded = Math.round(amount);
  if (rounded >= 1_000_000) {
    if (rounded % 1_000_000 === 0) return `${rounded / 1_000_000}tr`;
    if (rounded % 1_000 === 0) {
      const trExact = (rounded / 1_000_000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
      return `${sep === ',' ? trExact.replace('.', ',') : trExact}tr`;
    }
    return `${rounded.toLocaleString('vi-VN')}đ`;
  }
  if (rounded % 1_000 === 0) {
    return `${rounded / 1_000}k`;
  }
  return `${rounded.toLocaleString('vi-VN')}đ`;
}

/**
 * Computes the true lowest and highest ticket price across the show's active tiers.
 */
export function getShowPriceRange(show: Pick<ShowEvent, 'tierPrices' | 'activeTiers'>): {
  min: number;
  max: number;
} {
  const tiers = getShowActiveTiers(show);
  let min = Infinity;
  let max = 0;
  for (const tier of tiers) {
    const p = Number(show.tierPrices[tier]);
    if (!Number.isFinite(p)) continue;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  if (!Number.isFinite(min)) min = show.tierPrices.Economy ?? 0;
  return { min, max: Math.max(min, max) };
}

/**
 * Resolves the effective ticket tier & price for a given seat in a show,
 * honoring per-seat Admin overrides (tier_override / price_override)
 * on top of the show's active tier preset & base tier prices.
 */
export function getEffectiveSeatPricing(
  show: Pick<ShowEvent, 'tierPrices' | 'activeTiers'>,
  seat: Pick<SeatRecord, 'id' | 'tier'> & Partial<Pick<SeatRecord, 'groupCode' | 'seatNumber'>>,
  overridesBySeat?: Record<string, SeatOverrideRecord> | null
): EffectiveSeatPrice {
  const ov = overridesBySeat?.[seat.id];
  const rawTierOverride = ov?.tier_override ?? null;
  const activeTiers = getShowActiveTiers(show);
  const fallbackPresetTier =
    seat.groupCode && typeof seat.seatNumber === 'number'
      ? resolveOfficialTamDaoTier(
          { groupCode: seat.groupCode, seatNumber: seat.seatNumber, tier: seat.tier },
          activeTiers
        )
      : seat.tier;
  const effectiveTier: TicketTier =
    rawTierOverride && show.tierPrices[rawTierOverride] != null ? rawTierOverride : fallbackPresetTier;
  const rawPriceOverride = ov?.price_override ?? null;
  const hasCustomPrice = rawPriceOverride != null && Number(rawPriceOverride) > 0;
  const effectivePrice = hasCustomPrice ? Number(rawPriceOverride) : show.tierPrices[effectiveTier];

  return {
    tier: effectiveTier,
    price: effectivePrice,
    hasCustomTier: effectiveTier !== fallbackPresetTier,
    hasCustomPrice,
    note: ov?.note ?? null,
  };
}
