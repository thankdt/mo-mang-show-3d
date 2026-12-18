import { describe, expect, it } from 'vitest';
import { VOUCHERS } from '@/config/venueConfig';
import { ALL_SEATS, buildInitialShowStatuses, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  computeOrderPricing,
  computeShowAvailabilitySummary,
  filterSeats,
  formatCountdown,
  formatVnd,
  getSeatShortStatusLabel,
  validateCustomerInfo,
} from '@/features/booking-2d/bookingSelectors';
import { TIER_ORDER } from '@/features/booking-2d/designTokens2D';
import {
  buildHashRoute,
  normalizeHashTarget,
  parseHashRoute,
  ROUTES,
} from '@/router/useAppRouter';
import type { SeatStatus, ShowEvent } from '@/types/venue';

describe('bookingSelectors — Formatting & Seat Status Helpers', () => {
  it('formats VND amounts using Vietnamese locale grouping and đ suffix', () => {
    expect(formatVnd(0)).toBe('0đ');
    expect(formatVnd(50000)).toBe('50.000đ');
    expect(formatVnd(550000)).toBe('550.000đ');
    expect(formatVnd(1400000)).toBe('1.400.000đ');
  });

  it('formats countdown milliseconds into MM:SS and clamps negative durations to 00:00', () => {
    expect(formatCountdown(-5000)).toBe('00:00');
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(950)).toBe('00:00');
    expect(formatCountdown(1000)).toBe('00:01');
    expect(formatCountdown(65_000)).toBe('01:05');
    expect(formatCountdown(600_000)).toBe('10:00');
    expect(formatCountdown(754_900)).toBe('12:34');
  });

  it('returns Vietnamese short status labels with cart selection taking precedence', () => {
    expect(getSeatShortStatusLabel('available', true)).toBe('Đang chọn');
    expect(getSeatShortStatusLabel('reserved', true)).toBe('Đang chọn');
    expect(getSeatShortStatusLabel('available', false)).toBe('Còn trống');
    expect(getSeatShortStatusLabel('reserved', false)).toBe('Đang giữ');
    expect(getSeatShortStatusLabel('sold', false)).toBe('Đã bán');
    expect(getSeatShortStatusLabel('unavailable', false)).toBe('Tạm khóa');
    expect(getSeatShortStatusLabel('selected', false)).toBe('Đang chọn');
  });
});

describe('bookingSelectors — filterSeats', () => {
  const show0 = DEMO_SHOWS[0];
  const baseStatuses = buildInitialShowStatuses(show0.soldSeedOffset);

  it('returns all 876 seats when all filters are set to defaults', () => {
    const res = filterSeats(ALL_SEATS, baseStatuses, [], {});
    expect(res).toHaveLength(876);
  });

  it('filters across zone, tier, shelter, and filterMaxPrice', () => {
    const byZone = filterSeats(ALL_SEATS, baseStatuses, [], { filterZone: 'A1 - A2' });
    expect(byZone.length).toBeGreaterThan(0);
    expect(byZone.every((s) => s.zoneLabel === 'A1 - A2')).toBe(true);

    const byTier = filterSeats(ALL_SEATS, baseStatuses, [], { filterTier: 'VVIP' });
    expect(byTier.length).toBeGreaterThan(0);
    expect(byTier.every((s) => s.tier === 'VVIP')).toBe(true);

    const coveredSeats = filterSeats(ALL_SEATS, baseStatuses, [], { filterShelter: 'covered' });
    expect(coveredSeats.length).toBeGreaterThan(0);
    expect(coveredSeats.every((s) => s.shelter === 'covered')).toBe(true);

    const openAirSeats = filterSeats(ALL_SEATS, baseStatuses, [], { filterShelter: 'open-air' });
    expect(openAirSeats.length).toBeGreaterThan(0);
    expect(openAirSeats.every((s) => s.shelter === 'open-air')).toBe(true);

    // For show0, Economy=250k and Standard=350k are <= 350k; VIP=450k and VVIP=550k are excluded
    const under350k = filterSeats(ALL_SEATS, baseStatuses, [], {
      filterMaxPrice: 350_000,
      show: show0,
    });
    expect(under350k.length).toBeGreaterThan(0);
    expect(under350k.every((s) => show0.tierPrices[s.tier] <= 350_000)).toBe(true);
    expect(under350k.some((s) => s.tier === 'VIP' || s.tier === 'VVIP')).toBe(false);
  });

  it('filters by status, onlyAvailable, and retains in-cart seats under available filter', () => {
    const customStatuses: Record<string, SeatStatus> = {
      ...baseStatuses,
      'A1-10': 'reserved',
      'A1-11': 'sold',
      'A1-12': 'unavailable',
    };

    // onlyAvailable includes available + seats currently in cart
    const availWithCart = filterSeats(ALL_SEATS, customStatuses, ['A1-10'], {
      onlyAvailable: true,
    });
    expect(availWithCart.some((s) => s.id === 'A1-10')).toBe(true);
    expect(availWithCart.some((s) => s.id === 'A1-11')).toBe(false);
    expect(availWithCart.some((s) => s.id === 'A1-12')).toBe(false);

    // Explicit filterStatus takes precedence over onlyAvailable
    const reservedOnly = filterSeats(ALL_SEATS, customStatuses, ['A1-10'], {
      filterStatus: 'reserved',
      onlyAvailable: true,
    });
    expect(reservedOnly.length).toBeGreaterThan(0);
    expect(reservedOnly.every((s) => customStatuses[s.id] === 'reserved')).toBe(true);

    // 'sold' status filter matches both 'sold' and 'unavailable'
    const soldOrUnavailable = filterSeats(ALL_SEATS, customStatuses, [], {
      filterStatus: 'sold',
    });
    expect(soldOrUnavailable.some((s) => s.id === 'A1-11')).toBe(true);
    expect(soldOrUnavailable.some((s) => s.id === 'A1-12')).toBe(true);
    expect(
      soldOrUnavailable.every((s) => {
        const st = customStatuses[s.id] ?? 'available';
        return st === 'sold' || st === 'unavailable';
      })
    ).toBe(true);
  });

  it('supports case-insensitive Vietnamese/ID search queries (A1, KHU B, LV-01)', () => {
    const a1Res = filterSeats(ALL_SEATS, baseStatuses, [], { searchQuery: '  a1  ' });
    expect(a1Res.length).toBeGreaterThan(0);
    expect(a1Res.some((s) => s.groupCode === 'A1')).toBe(true);
    expect(
      a1Res.every(
        (s) =>
          s.id.toUpperCase().includes('A1') ||
          s.groupCode.toUpperCase().includes('A1') ||
          s.zoneLabel.toUpperCase().includes('A1')
      )
    ).toBe(true);

    const khuBRes = filterSeats(ALL_SEATS, baseStatuses, [], { searchQuery: 'KHU   B' });
    expect(khuBRes.length).toBeGreaterThan(0);
    expect(khuBRes.some((s) => s.section === 'B')).toBe(true);

    const lv01Res = filterSeats(ALL_SEATS, baseStatuses, [], { searchQuery: 'lv-01' });
    expect(lv01Res.map((s) => s.id)).toEqual(['LV-01']);
  });
});

describe('bookingSelectors — computeOrderPricing', () => {
  it('computes subtotal and voucher discounts across all 5 DEMO_SHOWS', () => {
    const sampleSeatIds = ['A1-10', 'D5-10']; // VVIP + Standard

    for (const show of DEMO_SHOWS) {
      const expectedSub =
        show.tierPrices[SEATS_BY_ID['A1-10'].tier] + show.tierPrices[SEATS_BY_ID['D5-10'].tier];

      const noVoucher = computeOrderPricing(sampleSeatIds, show, null);
      expect(noVoucher).toEqual({
        subtotal: expectedSub,
        discount: 0,
        finalTotal: expectedSub,
        voucherValid: true,
        voucherLabel: null,
      });

      const momang10 = computeOrderPricing(sampleSeatIds, show, 'momang10');
      const expected10 = Math.round((expectedSub * 10) / 100);
      expect(momang10).toEqual({
        subtotal: expectedSub,
        discount: expected10,
        finalTotal: expectedSub - expected10,
        voucherValid: true,
        voucherLabel: VOUCHERS.MOMANG10.label,
      });

      const tamdao50k = computeOrderPricing(sampleSeatIds, show, ' TamDao50k ');
      expect(tamdao50k).toEqual({
        subtotal: expectedSub,
        discount: 50_000,
        finalTotal: expectedSub - 50_000,
        voucherValid: true,
        voucherLabel: VOUCHERS.TAMDAO50K.label,
      });

      const vvip2026 = computeOrderPricing(sampleSeatIds, show, 'vvip2026');
      const expected15 = Math.round((expectedSub * 15) / 100);
      expect(vvip2026).toEqual({
        subtotal: expectedSub,
        discount: expected15,
        finalTotal: expectedSub - expected15,
        voucherValid: true,
        voucherLabel: VOUCHERS.VVIP2026.label,
      });
    }
  });

  it('rejects invalid vouchers with zero discount and marks voucherValid=false', () => {
    const show = DEMO_SHOWS[0];
    const invalid = computeOrderPricing(['A1-10'], show, 'NOT_A_CODE');
    expect(invalid).toEqual({
      subtotal: show.tierPrices.VVIP,
      discount: 0,
      finalTotal: show.tierPrices.VVIP,
      voucherValid: false,
      voucherLabel: null,
    });
  });

  it('clamps finalTotal >= 0 when fixed voucher exceeds subtotal and returns 0 discount on empty cart', () => {
    const lowPriceShow: ShowEvent = {
      ...DEMO_SHOWS[0],
      tierPrices: {
        VVIP: 40_000,
        VIP: 30_000,
        Standard: 20_000,
        Economy: 10_000,
      },
    };

    const clamped = computeOrderPricing(['A1-10'], lowPriceShow, 'TAMDAO50K');
    expect(clamped.subtotal).toBe(40_000);
    expect(clamped.discount).toBe(40_000);
    expect(clamped.finalTotal).toBe(0);
    expect(clamped.voucherValid).toBe(true);

    const emptyCart = computeOrderPricing([], DEMO_SHOWS[0], 'TAMDAO50K');
    expect(emptyCart.subtotal).toBe(0);
    expect(emptyCart.discount).toBe(0);
    expect(emptyCart.finalTotal).toBe(0);
    expect(emptyCart.voucherValid).toBe(true);
  });
});

describe('bookingSelectors — computeShowAvailabilitySummary', () => {
  it('computes totalSeats === 876 and accurate per-tier & overall counts/prices for all 5 shows', () => {
    const seatStatusesByShow: Record<string, Record<string, SeatStatus>> = {};
    for (const show of DEMO_SHOWS) {
      seatStatusesByShow[show.id] = buildInitialShowStatuses(show.soldSeedOffset);
    }

    for (const show of DEMO_SHOWS) {
      const summary = computeShowAvailabilitySummary(show, seatStatusesByShow);
      expect(summary.totalSeats).toBe(876);
      expect(summary.availableCount + summary.soldCount + summary.heldCount).toBe(876);

      const prices = Object.values(show.tierPrices);
      expect(summary.minPrice).toBe(Math.min(...prices));
      expect(summary.maxPrice).toBe(Math.max(...prices));

      let tierTotalSum = 0;
      let tierAvailSum = 0;
      let tierSoldSum = 0;
      let tierHeldSum = 0;
      for (const tier of TIER_ORDER) {
        const bucket = summary.byTier[tier];
        expect(bucket.price).toBe(show.tierPrices[tier]);
        expect(bucket.available + bucket.sold + bucket.held).toBe(bucket.total);
        tierTotalSum += bucket.total;
        tierAvailSum += bucket.available;
        tierSoldSum += bucket.sold;
        tierHeldSum += bucket.held;
      }

      expect(tierTotalSum).toBe(876);
      expect(tierAvailSum).toBe(summary.availableCount);
      expect(tierSoldSum).toBe(summary.soldCount);
      expect(tierHeldSum).toBe(summary.heldCount);
    }
  });

  it('tracks held (reserved) and unavailable seats accurately in summary buckets', () => {
    const show = DEMO_SHOWS[0];
    const customStatuses: Record<string, Record<string, SeatStatus>> = {
      [show.id]: {
        'A1-10': 'reserved',
        'A1-11': 'unavailable',
      },
    };
    const summary = computeShowAvailabilitySummary(show, customStatuses);
    expect(summary.totalSeats).toBe(876);
    expect(summary.heldCount).toBe(1);
    expect(summary.soldCount).toBe(1);
    expect(summary.availableCount).toBe(874);
    expect(summary.byTier[SEATS_BY_ID['A1-10'].tier].held).toBe(1);
    expect(summary.byTier[SEATS_BY_ID['A1-11'].tier].sold).toBe(1);
  });
});

describe('bookingSelectors — validateCustomerInfo', () => {
  it('returns Vietnamese error messages for empty fields and short names', () => {
    const empty = validateCustomerInfo({ name: '   ', phone: '', email: '  ' });
    expect(empty.valid).toBe(false);
    expect(empty.errors.name).toContain('họ và tên');
    expect(empty.errors.phone).toContain('số điện thoại');
    expect(empty.errors.email).toContain('email');

    const shortName = validateCustomerInfo({
      name: 'A',
      phone: '0912345678',
      email: 'anh@momangshow.vn',
    });
    expect(shortName.valid).toBe(false);
    expect(shortName.errors.name).toContain('2 ký tự');
    expect(shortName.errors.phone).toBeUndefined();
    expect(shortName.errors.email).toBeUndefined();
  });

  it('validates Vietnamese phone formats (0912345678, +84912345678) and rejects invalid numbers', () => {
    const invalidPhones = ['12345', '0123456', '+8412345678', '09123abcde', '+1912345678'];
    for (const phone of invalidPhones) {
      const res = validateCustomerInfo({
        name: 'Nguyễn Minh Anh',
        phone,
        email: 'anh@momangshow.vn',
      });
      expect(res.valid).toBe(false);
      expect(res.errors.phone).toContain('Việt Nam');
    }

    const validPhones = ['0912345678', '0912 345 678', '0912.345.678', '+84912345678', '+84 912 345 678'];
    for (const phone of validPhones) {
      const res = validateCustomerInfo({
        name: 'Nguyễn Minh Anh',
        phone,
        email: 'anh@momangshow.vn',
      });
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual({});
    }
  });

  it('validates email addresses and returns Vietnamese error message for malformed emails', () => {
    const invalidEmails = ['invalid', 'user@', 'user@domain', 'user@domain.c', 'user name@test.com'];
    for (const email of invalidEmails) {
      const res = validateCustomerInfo({
        name: 'Nguyễn Minh Anh',
        phone: '0912345678',
        email,
      });
      expect(res.valid).toBe(false);
      expect(res.errors.email).toContain('email');
    }

    const valid = validateCustomerInfo({
      name: 'Nguyễn Minh Anh',
      phone: '+84912345678',
      email: 'minh.anh+demo@momangshow.vn',
    });
    expect(valid.valid).toBe(true);
    expect(valid.errors).toEqual({});
  });
});

describe('useAppRouter — Hash Route Normalization, Parsing & Building', () => {
  it('normalizes raw paths and hash variants consistently', () => {
    expect(normalizeHashTarget('')).toBe('#/');
    expect(normalizeHashTarget('#')).toBe('#/');
    expect(normalizeHashTarget('/')).toBe('#/');
    expect(normalizeHashTarget('#/my-tickets')).toBe('#/my-tickets');
    expect(normalizeHashTarget('#my-tickets')).toBe('#/my-tickets');
    expect(normalizeHashTarget('/events/show-1')).toBe('#/events/show-1');
    expect(normalizeHashTarget('booking/show-1')).toBe('#/booking/show-1');
  });

  it('parses and builds all 6 screens cleanly (including query trimming & URI decoding)', () => {
    const slug = DEMO_SHOWS[0].slug;

    expect(parseHashRoute('')).toEqual({ screen: 'home' });
    expect(parseHashRoute('#/')).toEqual({ screen: 'home' });
    expect(buildHashRoute({ screen: 'home' })).toBe('#/');

    expect(parseHashRoute(`#/events/${slug}`)).toEqual({
      screen: 'event-detail',
      showSlug: slug,
    });
    expect(buildHashRoute({ screen: 'event-detail', showSlug: slug })).toBe(ROUTES.eventDetail(slug));

    expect(parseHashRoute(`#/booking/${slug}/`)).toEqual({
      screen: 'seat-selection',
      showSlug: slug,
    });
    expect(buildHashRoute({ screen: 'seat-selection', showSlug: slug })).toBe(
      ROUTES.seatSelection(slug)
    );

    expect(parseHashRoute('#/checkout')).toEqual({
      screen: 'checkout',
      checkoutStep: 'info',
    });
    expect(buildHashRoute({ screen: 'checkout', checkoutStep: 'info' })).toBe(ROUTES.checkoutInfo());

    expect(parseHashRoute('#/checkout/payment?demo=1')).toEqual({
      screen: 'checkout',
      checkoutStep: 'payment',
    });
    expect(buildHashRoute({ screen: 'checkout', checkoutStep: 'payment' })).toBe(
      ROUTES.checkoutPayment()
    );

    expect(parseHashRoute('#/confirmation/MMS-2026-001')).toEqual({
      screen: 'confirmation',
      orderCode: 'MMS-2026-001',
    });
    expect(buildHashRoute({ screen: 'confirmation', orderCode: 'MMS-2026-001' })).toBe(
      ROUTES.confirmation('MMS-2026-001')
    );

    expect(parseHashRoute('#/my-tickets')).toEqual({ screen: 'my-tickets' });
    expect(buildHashRoute({ screen: 'my-tickets' })).toBe(ROUTES.myTickets());
  });

  it('falls back safely to home on unknown routes or incomplete dynamic routes', () => {
    const unknownHashes = [
      '#/unknown-page',
      '#/events',
      '#/booking',
      '#/checkout/invalid-step',
      '#/confirmation',
      '#/my-tickets/extra',
    ];
    for (const h of unknownHashes) {
      expect(parseHashRoute(h)).toEqual({ screen: 'home' });
    }

    // Missing slugs/codes fall back cleanly
    expect(buildHashRoute({ screen: 'event-detail' })).toBe('#/');
    expect(buildHashRoute({ screen: 'seat-selection' })).toBe('#/');
    expect(buildHashRoute({ screen: 'confirmation' })).toBe('#/my-tickets');
  });
});
