import type { SeatOverrideRecord, SeatRecord, ShowEvent, TicketTier } from '@/types/venue';

export interface EffectiveSeatPrice {
  tier: TicketTier;
  price: number;
  hasCustomTier: boolean;
  hasCustomPrice: boolean;
  note: string | null;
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
  const hasCustomPrice = rawPriceOverride != null && Number(rawPriceOverride) >= 0;
  const effectivePrice = hasCustomPrice ? Number(rawPriceOverride) : show.tierPrices[effectiveTier];

  return {
    tier: effectiveTier,
    price: effectivePrice,
    hasCustomTier: effectiveTier !== seat.tier,
    hasCustomPrice,
    note: ov?.note ?? null,
  };
}
