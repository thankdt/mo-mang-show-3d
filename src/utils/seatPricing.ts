import type { SeatOverrideRecord, SeatRecord, ShowEvent, TicketTier } from '@/types/venue';

export const ALL_TICKET_TIERS: TicketTier[] = ['VVIP', 'VIP', 'Standard', 'Economy'];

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
 * on top of the show's active price phase / base tier prices.
 */
export function getEffectiveSeatPricing(
  show: Pick<ShowEvent, 'tierPrices'>,
  seat: Pick<SeatRecord, 'id' | 'tier'>,
  overridesBySeat?: Record<string, SeatOverrideRecord> | null
): EffectiveSeatPrice {
  const ov = overridesBySeat?.[seat.id];
  const rawTierOverride = ov?.tier_override ?? null;
  const effectiveTier: TicketTier =
    rawTierOverride && show.tierPrices[rawTierOverride] != null ? rawTierOverride : seat.tier;
  const rawPriceOverride = ov?.price_override ?? null;
  const hasCustomPrice = rawPriceOverride != null && Number(rawPriceOverride) > 0;
  const effectivePrice = hasCustomPrice ? Number(rawPriceOverride) : show.tierPrices[effectiveTier];

  return {
    tier: effectiveTier,
    price: effectivePrice,
    hasCustomTier: effectiveTier !== seat.tier,
    hasCustomPrice,
    note: ov?.note ?? null,
  };
}
