import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_SEATS } from '@/data/seatsData';
import { fetchLiveShows } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import { getEffectiveSeatPricing, getShowActiveTiers, getShowPriceRange } from '@/utils/seatPricing';
import { filterVisiblePublicShows, getShowLifecycle, isShowEnded } from '@/utils/showLifecycle';
import {
  configureHuyApi,
  getHuyAdminUrl,
  getHuyApiBaseUrl,
  getTrackedHold,
  huyAutoApplyPromotion,
  huyCancelOrder,
  huyCreateOrderAndPayosPayment,
  huyGetCurrentHold,
  huyGetOrderStatus,
  huyGetSeatMap,
  huyGetShows,
  huyHoldSeats,
  huyLookupOrder,
  huyReleaseSeats,
  huyResendOrderTickets,
  huySuggestSeats,
  huyValidatePromotion,
  isHuyBackendActive,
  mapHuySeatStatus,
  mapHuyShowToShowEvent,
  resetHuyClientCaches,
  resolveBankNameFromBin,
  resolveSeatCodeFromUuid,
  resolveUuidFromSeatCode,
} from '@/services/huyApiClient';

const MOCK_SHOW_ID = '01950000-0000-7000-8000-000000000001';
const SEAT_UUID_A1_01 = '01950000-0000-7000-8000-000000000101';
const SEAT_UUID_A1_02 = '01950000-0000-7000-8000-000000000102';
const SEAT_UUID_A1_03 = '01950000-0000-7000-8000-000000000103';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Huy NestJS /api/v1 Integration Adapter (All 11 Steps)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetHuyClientCaches();
    configureHuyApi({ apiUrl: 'http://localhost:4000/api/v1', socketUrl: 'http://localhost:4000' });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    configureHuyApi(null);
    resetHuyClientCaches();
    vi.restoreAllMocks();
  });

  it('activates Huy mode cleanly when configured and maps all Huy seat statuses accurately', () => {
    expect(isHuyBackendActive()).toBe(true);
    expect(getHuyAdminUrl()).toBe('http://localhost:3001');
    configureHuyApi({
      apiUrl: 'https://api.momangshow.vn/api/v1',
      adminUrl: 'https://admin.momangshow.vn/',
    });
    expect(getHuyAdminUrl()).toBe('https://admin.momangshow.vn');
    configureHuyApi({ apiUrl: null });
    expect(isHuyBackendActive()).toBe(false);
    expect(getHuyAdminUrl()).toBeNull();
    configureHuyApi({ apiUrl: 'http://localhost:4000/api/v1', socketUrl: 'http://localhost:4000' });

    expect(mapHuySeatStatus('AVAILABLE')).toBe('available');
    expect(mapHuySeatStatus('HELD')).toBe('reserved');
    expect(mapHuySeatStatus('SOLD')).toBe('sold');
    expect(mapHuySeatStatus('COMP')).toBe('sold');
    expect(mapHuySeatStatus('BLOCKED')).toBe('unavailable');
    expect(resolveBankNameFromBin('970422')).toContain('MB Bank');
  });

  it('completes Steps 1–11 end-to-end with UUID<->seatCode mapping, tabVersion, PayOS VietQR, and split HMAC tickets', async () => {
    const calls: { url: string; method: string; body?: unknown; headers?: HeadersInit }[] = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body, headers: init?.headers });

      // Step 1: GET /shows
      if (url.endsWith('/shows') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: [
            {
              id: MOCK_SHOW_ID,
              slug: '1912-thanh-va-minishow-ben-em-mua-giang-sinh',
              title: 'Thành Vá — Minishow "Bên Em Mùa Giáng Sinh"',
              eventId: 'ev-1',
              eventTitle: 'Mơ Màng Show',
              venue: {
                id: 'v-1',
                slug: 'mo-mang-coffee-show-tam-dao',
                name: 'Mơ Màng Coffee & Show',
                address: 'Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
                hotline: '092 900 9999',
                timezone: 'Asia/Ho_Chi_Minh',
              },
              artists: [{ id: 'ar-1', slug: 'thanh-va', name: 'Thành Vá' }],
              startsAt: '2026-12-19T13:00:00.000Z',
              endsAt: '2026-12-19T15:30:00.000Z',
              checkinOpensAt: '2026-12-19T11:00:00.000Z',
              status: 'ON_SALE',
              holdDurationSeconds: 600,
              maxSeatsPerOrder: 8,
              isDemo: false,
              posterUrl: null,
              tiers: [
                { id: 't1', code: 'VVIP', name: 'VVIP', colorHex: '#EC008C', priceVnd: 550000, beverageQuantity: 1 },
                { id: 't2', code: 'VIP', name: 'VIP', colorHex: '#E72D35', priceVnd: 450000, beverageQuantity: 1 },
                { id: 't3', code: 'Standard', name: 'Standard', colorHex: '#244DFF', priceVnd: 350000, beverageQuantity: 1 },
                { id: 't4', code: 'Economy', name: 'Economy', colorHex: '#FFA51F', priceVnd: 250000, beverageQuantity: 1 },
              ],
              availability: { totalSeats: 869, availableSeats: 867, heldSeats: 0, soldSeats: 2 },
            },
          ],
        });
      }

      // Step 2a: GET /shows/:id/seat-map
      if (url.endsWith(`/shows/${MOCK_SHOW_ID}/seat-map`) && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            show: { id: MOCK_SHOW_ID },
            zones: [{ id: 'z-a1', code: 'A1', label: 'A1', section: 'A', sortOrder: 1 }],
            tiers: [
              { id: 't1', code: 'VVIP', name: 'VVIP', colorHex: '#EC008C', priceVnd: 550000, beverageQuantity: 1 },
            ],
            seats: [
              {
                id: SEAT_UUID_A1_01,
                seatCode: 'A1-01',
                groupCode: 'A1',
                zoneLabel: 'A1',
                section: 'A',
                rowIndex: 0,
                seatNumber: 1,
                defaultTier: 'VVIP',
                capacity: 1,
                showSeatId: 'ss-1',
                tierCode: 'VVIP',
                priceVnd: 550000,
                status: 'AVAILABLE',
              },
              {
                id: SEAT_UUID_A1_02,
                seatCode: 'A1-02',
                groupCode: 'A1',
                zoneLabel: 'A1',
                section: 'A',
                rowIndex: 0,
                seatNumber: 2,
                defaultTier: 'VVIP',
                capacity: 1,
                showSeatId: 'ss-2',
                tierCode: 'VVIP',
                priceVnd: 600000, // price override!
                status: 'AVAILABLE',
              },
              {
                id: SEAT_UUID_A1_03,
                seatCode: 'A1-03',
                groupCode: 'A1',
                zoneLabel: 'A1',
                section: 'A',
                rowIndex: 0,
                seatNumber: 3,
                defaultTier: 'VVIP',
                capacity: 1,
                showSeatId: 'ss-3',
                tierCode: 'VVIP',
                priceVnd: 550000,
                status: 'SOLD',
              },
            ],
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 2c: GET /suggest-seats
      if (url.includes(`/shows/${MOCK_SHOW_ID}/suggest-seats`) && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            showId: MOCK_SHOW_ID,
            requestedCount: 2,
            tierFilter: 'VVIP',
            zoneFilter: null,
            suggestions: [
              {
                seatIds: [SEAT_UUID_A1_01, SEAT_UUID_A1_02],
                showSeatIds: ['ss-1', 'ss-2'],
                seatCodes: ['A1-01', 'A1-02'],
                zoneId: 'z-a1',
                zoneLabel: 'A1',
                groupCode: 'A1',
                tierCode: 'VVIP',
                totalPriceVnd: 1150000,
                avgDistanceToStage: 15.05,
                avgViewAngleDeg: 15,
              },
            ],
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 4: GET /holds/current
      if (url.includes(`/shows/${MOCK_SHOW_ID}/holds/current`) && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            holdId: 'hold-001',
            showId: MOCK_SHOW_ID,
            sessionId: 'sess-1',
            status: 'ACTIVE',
            seatIds: [SEAT_UUID_A1_01, SEAT_UUID_A1_02],
            seats: [
              { seatId: SEAT_UUID_A1_01, showSeatId: 'ss-1', seatCode: 'A1-01', zoneLabel: 'A1', tierCode: 'VVIP', capacity: 1, priceVnd: 550000 },
              { seatId: SEAT_UUID_A1_02, showSeatId: 'ss-2', seatCode: 'A1-02', zoneLabel: 'A1', tierCode: 'VVIP', capacity: 1, priceVnd: 600000 },
            ],
            subtotalVnd: 1150000,
            expiresAt: new Date(Date.now() + 580_000).toISOString(),
            remainingSeconds: 580,
            tabVersion: 1,
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 5a: POST /holds
      if (url.endsWith(`/shows/${MOCK_SHOW_ID}/holds`) && method === 'POST') {
        const b = body as { seatIds: string[]; expectedTabVersion: number };
        if (b.seatIds.includes(SEAT_UUID_A1_03)) {
          return jsonResponse(
            {
              success: false,
              code: 'SEAT_CONFLICT',
              conflictSeats: [SEAT_UUID_A1_03],
              error: {
                code: 'SEAT_CONFLICT',
                message: 'Ghế đã có người đặt',
                statusCode: 409,
                details: { conflictSeats: [SEAT_UUID_A1_03] },
              },
            },
            409,
          );
        }
        return jsonResponse({
          success: true,
          data: {
            holdId: 'hold-001',
            showId: MOCK_SHOW_ID,
            sessionId: 'sess-1',
            status: 'ACTIVE',
            seatIds: b.seatIds,
            seats: b.seatIds.map((id) => ({
              seatId: id,
              showSeatId: id === SEAT_UUID_A1_01 ? 'ss-1' : 'ss-2',
              seatCode: id === SEAT_UUID_A1_01 ? 'A1-01' : 'A1-02',
              zoneLabel: 'A1',
              tierCode: 'VVIP',
              capacity: 1,
              priceVnd: id === SEAT_UUID_A1_01 ? 550000 : 600000,
            })),
            subtotalVnd: 1150000,
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            remainingSeconds: 600,
            tabVersion: (b.expectedTabVersion ?? 0) + 1,
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 5b: DELETE /holds/seats
      if (url.endsWith(`/shows/${MOCK_SHOW_ID}/holds/seats`) && method === 'DELETE') {
        return jsonResponse({
          success: true,
          data: {
            holdId: 'hold-001',
            showId: MOCK_SHOW_ID,
            sessionId: 'sess-1',
            status: 'ACTIVE',
            seatIds: [SEAT_UUID_A1_01],
            seats: [
              { seatId: SEAT_UUID_A1_01, showSeatId: 'ss-1', seatCode: 'A1-01', zoneLabel: 'A1', tierCode: 'VVIP', capacity: 1, priceVnd: 550000 },
            ],
            subtotalVnd: 550000,
            expiresAt: new Date(Date.now() + 550_000).toISOString(),
            remainingSeconds: 550,
            tabVersion: 2,
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 6: POST /promotions/validate
      if (url.endsWith('/promotions/validate') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            valid: true,
            code: 'MOMANG10',
            discountType: 'PERCENT',
            discountValue: 10,
            subtotalVnd: 1150000,
            discountVnd: 115000,
            totalVnd: 1035000,
            message: 'Áp dụng mã khuyến mãi thành công',
          },
        });
      }

      // Step 7: POST /orders
      if (url.endsWith('/orders') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            order: {
              id: 'ord-uuid-1',
              orderNumber: 'MM-20261219-TEST01',
              showId: MOCK_SHOW_ID,
              showTitle: 'Thành Vá — Minishow "Bên Em Mùa Giáng Sinh"',
              showStartsAt: '2026-12-19T13:00:00.000Z',
              channel: 'ONLINE',
              status: 'PENDING',
              guestName: 'Nguyễn Minh Anh',
              subtotalVnd: 1150000,
              discountVnd: 115000,
              totalVnd: 1035000,
              paidVnd: 0,
              refundedVnd: 0,
              promotionCodeSnapshot: 'MOMANG10',
              expiresAt: new Date(Date.now() + 600_000).toISOString(),
              paidAt: null,
              createdAt: new Date().toISOString(),
              itemCount: 2,
            },
            items: [
              {
                id: 'oi-1',
                showSeatId: 'ss-1',
                seatId: SEAT_UUID_A1_01,
                seatCodeSnapshot: 'A1-01',
                zoneLabelSnapshot: 'A1',
                tierNameSnapshot: 'Ghế VVIP',
                seatCapacitySnapshot: 1,
                beverageAllowanceSnapshot: 1,
                unitPriceVnd: 550000,
                discountAllocatedVnd: 55000,
                netPriceVnd: 495000,
                status: 'ACTIVE',
              },
              {
                id: 'oi-2',
                showSeatId: 'ss-2',
                seatId: SEAT_UUID_A1_02,
                seatCodeSnapshot: 'A1-02',
                zoneLabelSnapshot: 'A1',
                tierNameSnapshot: 'Ghế VVIP',
                seatCapacitySnapshot: 1,
                beverageAllowanceSnapshot: 1,
                unitPriceVnd: 600000,
                discountAllocatedVnd: 60000,
                netPriceVnd: 540000,
                status: 'ACTIVE',
              },
            ],
            lookupToken: 'MML1.secret_lookup_token_once',
          },
        });
      }

      // Step 8: POST /orders/:orderNumber/payments/payos
      if (url.endsWith('/orders/MM-20261219-TEST01/payments/payos') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            paymentId: 'pay-1',
            orderNumber: 'MM-20261219-TEST01',
            provider: 'PAYOS',
            orderCode: 1000042,
            paymentLinkId: 'pl-42',
            checkoutUrl: 'https://pay.payos.vn/web/pl-42',
            qrCode: '00020101021238570010A00000072701270006970422011309290099995303704540710350005802VN',
            bin: '970422',
            accountNumber: '0929009999',
            accountName: 'MO MANG SHOW TAM DAO',
            amountVnd: 1035000,
            description: 'MM MM-20261219-TEST01',
            status: 'PENDING',
            expiredAt: new Date(Date.now() + 600_000).toISOString(),
            isMock: false,
          },
        });
      }

      // Step 9: GET /orders/:orderNumber/status
      if (url.includes('/orders/MM-20261219-TEST01/status') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            orderNumber: 'MM-20261219-TEST01',
            status: 'PAID',
            totalVnd: 1035000,
            paidVnd: 1035000,
            expiresAt: null,
            paidAt: new Date().toISOString(),
            ticketsReady: true,
            serverTime: new Date().toISOString(),
          },
        });
      }

      // Step 10: POST /orders/:orderNumber/cancel
      if (url.endsWith('/orders/MM-20261219-TEST01/cancel') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: { orderNumber: 'MM-20261219-TEST01', status: 'CANCELLED' },
        });
      }

      // Step 11a: POST /orders/lookup
      if (url.endsWith('/orders/lookup') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            order: {
              id: 'ord-uuid-1',
              orderNumber: 'MM-20261219-TEST01',
              showId: MOCK_SHOW_ID,
              showTitle: 'Thành Vá — Minishow "Bên Em Mùa Giáng Sinh"',
              showStartsAt: '2026-12-19T13:00:00.000Z',
              channel: 'ONLINE',
              status: 'PAID',
              guestName: 'Nguyễn Minh Anh',
              subtotalVnd: 1150000,
              discountVnd: 115000,
              totalVnd: 1035000,
              paidVnd: 1035000,
              refundedVnd: 0,
              createdAt: new Date().toISOString(),
              itemCount: 2,
            },
            items: [
              { id: 'oi-1', showSeatId: 'ss-1', seatId: SEAT_UUID_A1_01, seatCodeSnapshot: 'A1-01', zoneLabelSnapshot: 'A1', tierNameSnapshot: 'VVIP', seatCapacitySnapshot: 1, beverageAllowanceSnapshot: 1, unitPriceVnd: 550000, discountAllocatedVnd: 55000, netPriceVnd: 495000, status: 'ACTIVE' },
              { id: 'oi-2', showSeatId: 'ss-2', seatId: SEAT_UUID_A1_02, seatCodeSnapshot: 'A1-02', zoneLabelSnapshot: 'A1', tierNameSnapshot: 'VVIP', seatCapacitySnapshot: 1, beverageAllowanceSnapshot: 1, unitPriceVnd: 600000, discountAllocatedVnd: 60000, netPriceVnd: 540000, status: 'ACTIVE' },
            ],
            tickets: [
              {
                ticketId: 'tkt-1',
                ticketCode: 'MMS-TEST01-A1-01',
                seatCode: 'A1-01',
                zoneLabel: 'A1',
                tierName: 'VVIP',
                admitCount: 1,
                beverageTotal: 1,
                beverageRemaining: 1,
                status: 'ACTIVE',
                pdfUrl: 'http://localhost:4000/api/v1/tickets/tkt-1/download?format=pdf&sig=abc',
                pngUrl: 'http://localhost:4000/api/v1/tickets/tkt-1/download?format=png&sig=abc',
                k80Url: 'http://localhost:4000/api/v1/tickets/tkt-1/download?format=k80&sig=abc',
              },
              {
                ticketId: 'tkt-2',
                ticketCode: 'MMS-TEST01-A1-02',
                seatCode: 'A1-02',
                zoneLabel: 'A1',
                tierName: 'VVIP',
                admitCount: 1,
                beverageTotal: 1,
                beverageRemaining: 1,
                status: 'ACTIVE',
                pdfUrl: 'http://localhost:4000/api/v1/tickets/tkt-2/download?format=pdf&sig=def',
                pngUrl: 'http://localhost:4000/api/v1/tickets/tkt-2/download?format=png&sig=def',
                k80Url: 'http://localhost:4000/api/v1/tickets/tkt-2/download?format=k80&sig=def',
              },
            ],
            orderA4DownloadUrl: 'http://localhost:4000/api/v1/orders/MM-20261219-TEST01/tickets/download?format=a4&sig=xyz',
          },
        });
      }

      // Step 11b: POST /orders/:orderNumber/resend
      if (url.endsWith('/orders/MM-20261219-TEST01/resend') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            orderNumber: 'MM-20261219-TEST01',
            queued: true,
            ticketCount: 2,
            recipientEmailMasked: 'mi***@example.com',
          },
        });
      }

      return jsonResponse({ success: false, error: { code: 'NOT_FOUND', message: `Unhandled ${method} ${url}` } }, 404);
    });

    // Step 1
    const shows = await huyGetShows();
    expect(shows.length).toBe(1);
    expect(shows[0].id).toBe(MOCK_SHOW_ID);
    expect(shows[0].posterImage).toBe('images/official/show-thanh-va.webp'); // inherits official poster!

    // Step 2a & 2c
    const seatMap = await huyGetSeatMap(MOCK_SHOW_ID);
    expect(seatMap.statuses['A1-01']).toBe('available');
    expect(seatMap.statuses['A1-03']).toBe('sold');
    expect(seatMap.overrides.some((o) => o.seat_id === 'A1-02' && o.price_override === 600000)).toBe(true);
    expect(resolveUuidFromSeatCode(MOCK_SHOW_ID, 'A1-01')).toBe(SEAT_UUID_A1_01);
    expect(resolveSeatCodeFromUuid(MOCK_SHOW_ID, SEAT_UUID_A1_02)).toBe('A1-02');

    const suggested = await huySuggestSeats(MOCK_SHOW_ID, { count: 2, tier: 'VVIP' });
    expect(suggested).toEqual(['A1-01', 'A1-02']);

    // Step 5a conflict translation (UUID -> seatCode "A1-03")
    const conflict = await huyHoldSeats(MOCK_SHOW_ID, ['A1-01', 'A1-03']);
    expect(conflict.ok).toBe(false);
    expect(conflict.conflictSeats).toEqual(['A1-03']);

    // Step 5a valid hold & Step 4 recovery
    const held = await huyHoldSeats(MOCK_SHOW_ID, ['A1-01', 'A1-02']);
    expect(held.ok).toBe(true);
    expect(held.tabVersion).toBe(1);
    expect(getTrackedHold(MOCK_SHOW_ID).holdId).toBe('hold-001');

    const recovered = await huyGetCurrentHold(MOCK_SHOW_ID);
    expect(recovered?.seatCodes).toEqual(['A1-01', 'A1-02']);

    // Step 5b partial release increments tabVersion -> 2
    await huyReleaseSeats(MOCK_SHOW_ID, ['A1-02']);
    expect(getTrackedHold(MOCK_SHOW_ID).tabVersion).toBe(2);

    // Re-hold both for checkout
    await huyHoldSeats(MOCK_SHOW_ID, ['A1-01', 'A1-02']);

    // Step 6 voucher validation
    const promo = await huyValidatePromotion({
      showId: MOCK_SHOW_ID,
      seatCodes: ['A1-01', 'A1-02'],
      code: 'MOMANG10',
    });
    expect(promo.ok).toBe(true);
    expect(promo.valid).toBe(true);
    expect(promo.discount).toBe(115000);
    expect(promo.total).toBe(1035000);

    // Step 7 + Step 8 create order + PayOS VietQR
    const checkout = await huyCreateOrderAndPayosPayment({
      showId: MOCK_SHOW_ID,
      seatIds: ['A1-01', 'A1-02'],
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0912345678',
      customerEmail: 'minhanh@example.com',
      voucherCode: 'MOMANG10',
      refCode: 'DL-HANOI',
    });
    expect(checkout.ok).toBe(true);
    expect(checkout.order?.orderCode).toBe('MM-20261219-TEST01');
    expect(checkout.order?.lookupToken).toBe('MML1.secret_lookup_token_once');
    expect(checkout.payment?.mode).toBe('live');
    expect(checkout.payment?.allowSimulation).toBe(false);
    expect(checkout.payment?.qrImageUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(checkout.payment?.bankInfo.bankName).toContain('MB Bank');

    // Verify Idempotency-Key & agencyCode sent to POST /orders
    const orderCall = calls.find((c) => c.url.endsWith('/orders') && c.method === 'POST');
    expect((orderCall?.body as Record<string, unknown>)?.agencyCode).toBe('DL-HANOI');
    expect((orderCall?.body as Record<string, unknown>)?.idempotencyKey).toBeTruthy();

    // Step 9 status check auto-fetches split individual tickets
    const statusRes = await huyGetOrderStatus('MM-20261219-TEST01', checkout.order?.lookupToken);
    expect(statusRes.ok).toBe(true);
    expect(statusRes.order?.paymentStatus).toBe('paid');
    expect(statusRes.order?.tickets?.length).toBe(2);
    expect(statusRes.order?.tickets?.[0].ticketCode).toBe('MMS-TEST01-A1-01');
    expect(statusRes.order?.tickets?.[1].ticketCode).toBe('MMS-TEST01-A1-02');
    expect(statusRes.order?.tickets?.[0].pdfUrl).toContain('format=pdf');
    expect(statusRes.order?.orderA4DownloadUrl).toContain('format=a4');

    // Step 10 cancel
    const cancelRes = await huyCancelOrder('MM-20261219-TEST01', checkout.order?.lookupToken);
    expect(cancelRes.ok).toBe(true);

    // Step 11a lookup + Step 11b resend
    const lookupRes = await huyLookupOrder({
      orderNumber: 'MM-20261219-TEST01',
      phoneOrEmail: '0912345678',
    });
    expect(lookupRes.ok).toBe(true);
    expect(lookupRes.order?.tickets?.length).toBe(2);

    const resendRes = await huyResendOrderTickets('MM-20261219-TEST01', {
      phoneOrEmail: 'minhanh@example.com',
    });
    expect(resendRes.ok).toBe(true);
    expect(resendRes.data?.queued).toBe(true);
    expect(resendRes.data?.ticketCount).toBe(2);
  });

  it('validates exported docs/tam-dao-venue-seats-v15.json matches all 869 seats & 14 zones (A1=35, A2=12, A5=18, E0=28)', () => {
    const filePath = path.resolve(process.cwd(), 'docs/tam-dao-venue-seats-v15.json');
    expect(fs.existsSync(filePath)).toBe(true);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    expect(data.seats.length).toBe(ALL_SEATS.length);
    expect(data.seats.length).toBe(869);
    expect(data.seats.filter((s: { groupCode: string }) => s.groupCode === 'A1').length).toBe(35);
    expect(data.seats.filter((s: { groupCode: string }) => s.groupCode === 'A2').length).toBe(12);
    expect(data.seats.filter((s: { groupCode: string }) => s.groupCode === 'A5').length).toBe(18);
    expect(data.seats.filter((s: { groupCode: string }) => s.groupCode === 'E0').length).toBe(28);
    expect(data.zones.length).toBe(14);
    expect(data.zones.some((z: { code: string }) => z.code === 'A1')).toBe(true);
    expect(data.zones.some((z: { code: string }) => z.code === 'A2')).toBe(true);
    expect(data.heroPines[0].x).toBeLessThan(-2.0);
  });

  it('preserves absolute poster URLs in assetUrl() and falls back artist label to show title when artists[] is empty', () => {
    const absPoster = 'https://momangshow.vn/api/v1/media/posters/01a297c2-ab03-7956-a7f3-1bb624cba000.png';
    expect(assetUrl(absPoster)).toBe(absPoster);
    expect(assetUrl('/api/v1/media/posters/test.png')).toBe('/api/v1/media/posters/test.png');

    const mapped = mapHuyShowToShowEvent({
      id: 'show-new-1',
      slug: '01-01-2027-khac-viet-nam-em-3mf0',
      title: '01.01.2027 - KHẮC VIỆT + NAM EM',
      subtitle: null,
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show Tam Đảo — Chuỗi Đêm Nhạc Giữa Rừng Thông',
      venue: {
        id: 'v-1',
        slug: 'mo-mang-coffee-show-tam-dao',
        name: 'Mơ Màng Coffee & Show',
        address: 'Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
        timezone: 'Asia/Ho_Chi_Minh',
      },
      artists: [],
      startsAt: '2027-01-01T13:00:00.000Z',
      endsAt: '2027-01-01T15:30:00.000Z',
      checkinOpensAt: '2027-01-01T08:00:00.000Z',
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: absPoster,
      tiers: [
        { id: 't1', code: 'VVIP', name: 'VVIP', colorHex: '#EC008C', priceVnd: 1350000, beverageQuantity: 1 },
      ],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });
    expect(mapped.artist).toBe('01.01.2027 - KHẮC VIỆT + NAM EM');
    expect(mapped.posterImage).toBe(absPoster);
    expect(mapped.tierPrices.VVIP).toBe(1350000);

    // When configured with same-origin relative /api/v1 proxy, absolute API media URLs rewrite to relative /api/v1/...
    // so Helmet Cross-Origin-Resource-Policy: same-origin never blocks uploaded posters on localhost or www.
    configureHuyApi({ apiUrl: '/api/v1' });
    const mappedRelative = mapHuyShowToShowEvent({
      id: 'show-new-2',
      slug: '01-01-2027-khac-viet-nam-em-3mf0',
      title: '01.01.2027 - KHẮC VIỆT + NAM EM',
      subtitle: null,
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show Tam Đảo',
      venue: {
        id: 'v-1',
        slug: 'mo-mang-coffee-show-tam-dao',
        name: 'Mơ Màng Coffee & Show',
        address: 'Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
        timezone: 'Asia/Ho_Chi_Minh',
      },
      artists: [],
      startsAt: '2027-01-01T13:00:00.000Z',
      endsAt: '2027-01-01T15:30:00.000Z',
      checkinOpensAt: '2027-01-01T08:00:00.000Z',
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: absPoster,
      tiers: [],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });
    expect(mappedRelative.posterImage).toBe('/api/v1/media/posters/01a297c2-ab03-7956-a7f3-1bb624cba000.png');
    expect(assetUrl(mappedRelative.posterImage)).toBe('/api/v1/media/posters/01a297c2-ab03-7956-a7f3-1bb624cba000.png');
  });

  it('auto-detects official momangshow.vn storefront domains without build-time VITE_API_URL and honors ?huyApi=off', () => {
    const origWindow = globalThis.window;
    const store = new Map<string, string>();
    const mockSessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };

    try {
      configureHuyApi(null);
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          location: {
            hostname: 'momangshow.vn',
            origin: 'https://momangshow.vn',
            search: '',
          },
        },
      });
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: mockSessionStorage,
      });

      expect(getHuyApiBaseUrl()).toBe('/api/v1');
      expect(isHuyBackendActive()).toBe(true);
      expect(getHuyAdminUrl()).toBe('https://admin.momangshow.vn');

      // Explicit ?huyApi=off disables auto-detection cleanly
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          location: {
            hostname: 'www.momangshow.vn',
            origin: 'https://www.momangshow.vn',
            search: '?huyApi=off',
          },
        },
      });
      expect(getHuyApiBaseUrl()).toBeNull();
      expect(isHuyBackendActive()).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: origWindow,
      });
    }
  });

  it('auto-discovers /api/v1/shows on custom domains when /api/shows returns SPA HTML', async () => {
    const origWindow = globalThis.window;
    try {
      configureHuyApi(null);
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          location: {
            hostname: 'staging.example.vn',
            origin: 'https://staging.example.vn',
            search: '',
          },
        },
      });
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      });

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/shows') {
          return new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          });
        }
        if (url === '/api/v1/shows') {
          return jsonResponse({
            success: true,
            data: [
              {
                id: '01a29830-71f4-7bbb-b891-7cafe954c8e9',
                slug: 'upcoming-live-show',
                title: 'Live Admin Show',
                subtitle: null,
                eventId: 'ev-1',
                eventTitle: 'Mơ Màng Show',
                venue: {
                  id: 'v-1',
                  slug: 'tam-dao',
                  name: 'Mơ Màng Coffee & Show',
                  address: 'Tam Đảo',
                  timezone: 'Asia/Ho_Chi_Minh',
                },
                artists: [],
                startsAt: '2027-03-01T13:00:00.000Z',
                endsAt: '2027-03-01T15:30:00.000Z',
                checkinOpensAt: '2027-03-01T11:00:00.000Z',
                status: 'ON_SALE',
                holdDurationSeconds: 600,
                maxSeatsPerOrder: 8,
                isDemo: false,
                posterUrl: null,
                tiers: [
                  { id: 't1', code: 'VIP', name: 'VIP', colorHex: '#E72D35', priceVnd: 199000, beverageQuantity: 1 },
                ],
                availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
              },
            ],
          });
        }
        return new Response('', { status: 404 });
      });

      const shows = await fetchLiveShows();
      expect(shows?.length).toBe(1);
      expect(shows?.[0].title).toBe('Live Admin Show');
      expect(getHuyApiBaseUrl()).toBe('/api/v1');
      expect(isHuyBackendActive()).toBe(true);
    } finally {
      configureHuyApi(null);
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: origWindow,
      });
    }
  });

  it('automatically hides ended shows in showLifecycle and useVenueStore (both on refresh and as time passes)', async () => {
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const soonIso = new Date(Date.now() + 60_000).toISOString();
    const futureIso = new Date(Date.now() + 3_600_000).toISOString();

    const endedWithOpenFlag = mapHuyShowToShowEvent({
      id: 'show-ended-1',
      slug: 'ended-show',
      title: 'Đêm nhạc đã kết thúc',
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show',
      venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
      artists: [],
      startsAt: new Date(Date.now() - 7_200_000).toISOString(),
      endsAt: pastIso,
      checkinOpensAt: new Date(Date.now() - 9_000_000).toISOString(),
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: null,
      tiers: [],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });

    const soonEndingShow = mapHuyShowToShowEvent({
      id: 'show-soon-2',
      slug: 'soon-show',
      title: 'Đêm nhạc sắp kết thúc',
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show',
      venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
      artists: [],
      startsAt: new Date(Date.now() - 3_600_000).toISOString(),
      endsAt: soonIso,
      checkinOpensAt: new Date(Date.now() - 5_400_000).toISOString(),
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: null,
      tiers: [],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });

    const futureShow = mapHuyShowToShowEvent({
      id: 'show-future-3',
      slug: 'future-show',
      title: 'Đêm nhạc sắp diễn ra',
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show',
      venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
      artists: [],
      startsAt: new Date(Date.now() + 1_800_000).toISOString(),
      endsAt: futureIso,
      checkinOpensAt: new Date(Date.now() + 600_000).toISOString(),
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: null,
      tiers: [],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });

    // Even when backend status was previously 'ON_SALE' (effectiveStatus='open'), past endAtIso is detected as ended
    expect(isShowEnded(endedWithOpenFlag)).toBe(true);
    expect(getShowLifecycle(endedWithOpenFlag).effectiveStatus).toBe('ended');
    expect(filterVisiblePublicShows([endedWithOpenFlag, soonEndingShow, futureShow]).map((s) => s.id)).toEqual([
      'show-soon-2',
      'show-future-3',
    ]);

    // Store refresh filters out ended shows immediately
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/shows')) {
        return jsonResponse({
          success: true,
          data: [
            {
              id: 'show-ended-1',
              slug: 'ended-show',
              title: 'Đêm nhạc đã kết thúc',
              eventId: 'ev-1',
              eventTitle: 'Mơ Màng Show',
              venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
              artists: [],
              startsAt: new Date(Date.now() - 7_200_000).toISOString(),
              endsAt: pastIso,
              checkinOpensAt: new Date(Date.now() - 9_000_000).toISOString(),
              status: 'ON_SALE',
              holdDurationSeconds: 600,
              maxSeatsPerOrder: 8,
              isDemo: false,
              posterUrl: null,
              tiers: [],
              availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
            },
            {
              id: 'show-soon-2',
              slug: 'soon-show',
              title: 'Đêm nhạc sắp kết thúc',
              eventId: 'ev-1',
              eventTitle: 'Mơ Màng Show',
              venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
              artists: [],
              startsAt: new Date(Date.now() - 3_600_000).toISOString(),
              endsAt: soonIso,
              checkinOpensAt: new Date(Date.now() - 5_400_000).toISOString(),
              status: 'ON_SALE',
              holdDurationSeconds: 600,
              maxSeatsPerOrder: 8,
              isDemo: false,
              posterUrl: null,
              tiers: [],
              availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
            },
            {
              id: 'show-future-3',
              slug: 'future-show',
              title: 'Đêm nhạc sắp diễn ra',
              eventId: 'ev-1',
              eventTitle: 'Mơ Màng Show',
              venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
              artists: [],
              startsAt: new Date(Date.now() + 1_800_000).toISOString(),
              endsAt: futureIso,
              checkinOpensAt: new Date(Date.now() + 600_000).toISOString(),
              status: 'ON_SALE',
              holdDurationSeconds: 600,
              maxSeatsPerOrder: 8,
              isDemo: false,
              posterUrl: null,
              tiers: [],
              availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
            },
          ],
        });
      }
      return jsonResponse({ success: true, data: { show: { id: 'show-soon-2' }, zones: [], tiers: [], seats: [], serverTime: new Date().toISOString() } });
    });

    await useVenueStore.getState().refreshShowsFromServer();
    expect(useVenueStore.getState().shows.map((s) => s.id)).toEqual(['show-soon-2', 'show-future-3']);
    expect(useVenueStore.getState().selectedShowId).toBe('show-soon-2');

    // When time passes show-soon-2's endsAt, pruneEndedShows() hides it and auto-switches to show-future-3
    useVenueStore.getState().pruneEndedShows(Date.parse(soonIso) + 1_000);
    expect(useVenueStore.getState().shows.map((s) => s.id)).toEqual(['show-future-3']);
    expect(useVenueStore.getState().selectedShowId).toBe('show-future-3');
  });

  it('tracks configured activeTiers & true min/max price range for 2-tier Admin shows without leaking fallback VVIP/Economy prices', () => {
    const twoTierShow = mapHuyShowToShowEvent({
      id: '01a29830-71f4-7bbb-b891-7cafe954c8e9',
      slug: '21-12-quang-minh-thanh-la-999m',
      title: '21.12: QUANG MINH - THANH LA',
      subtitle: null,
      eventId: 'ev-1',
      eventTitle: 'Mơ Màng Show',
      venue: { id: 'v-1', slug: 'td', name: 'Mơ Màng', address: 'Tam Đảo', timezone: 'Asia/Ho_Chi_Minh' },
      artists: [],
      startsAt: '2026-12-21T13:00:00.000Z',
      endsAt: '2026-12-21T15:30:00.000Z',
      checkinOpensAt: '2026-12-21T08:00:00.000Z',
      status: 'ON_SALE',
      holdDurationSeconds: 600,
      maxSeatsPerOrder: 8,
      isDemo: false,
      posterUrl: 'https://momangshow.vn/api/v1/media/posters/01a2982f-916e-72ec-b6fa-e8d89fd389c7.jpg',
      tiers: [
        { id: 't1', code: 'VIP', name: 'VIP', colorHex: '#E72D35', priceVnd: 199000, beverageQuantity: 1 },
        { id: 't2', code: 'Standard', name: 'Tiêu chuẩn', colorHex: '#244DFF', priceVnd: 149000, beverageQuantity: 1 },
      ],
      availability: { totalSeats: 869, availableSeats: 869, heldSeats: 0, soldSeats: 0 },
    });

    expect(getShowActiveTiers(twoTierShow)).toEqual(['VIP', 'Standard']);
    expect(getShowPriceRange(twoTierShow)).toEqual({ min: 149000, max: 199000 });

    const a1Override = {
      'A1-01': { seat_id: 'A1-01', status: 'available' as const, tier_override: 'VIP' as const, price_override: null },
    };
    const eff = getEffectiveSeatPricing(twoTierShow, { id: 'A1-01', tier: 'VVIP' }, a1Override);
    expect(eff.tier).toBe('VIP');
    expect(eff.price).toBe(199000);
  });

  it('auto-applies eligible group promotion (>=10 seats), exposes upcomingHint below threshold, and maps single order beverageVoucher', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;

      if (url.endsWith(`/shows/${MOCK_SHOW_ID}/seat-map`) && method === 'GET') {
        const seats = Array.from({ length: 10 }, (_, idx) => ({
          id: `01950000-0000-7000-8000-0000000002${String(idx + 1).padStart(2, '0')}`,
          seatCode: `A1-${String(idx + 1).padStart(2, '0')}`,
          groupCode: 'A1',
          zoneLabel: 'A1',
          section: 'A',
          rowIndex: 0,
          seatNumber: idx + 1,
          defaultTier: 'VVIP',
          capacity: 1,
          showSeatId: `ss-bulk-${idx + 1}`,
          tierCode: 'VVIP',
          priceVnd: 550000,
          status: 'AVAILABLE',
        }));
        return jsonResponse({
          success: true,
          data: {
            show: { id: MOCK_SHOW_ID },
            zones: [{ id: 'z-a1', code: 'A1', label: 'A1', section: 'A', sortOrder: 1 }],
            tiers: [{ id: 't1', code: 'VVIP', name: 'VVIP', colorHex: '#EC008C', priceVnd: 550000, beverageQuantity: 1 }],
            seats,
            serverTime: new Date().toISOString(),
          },
        });
      }

      if (url.endsWith('/promotions/auto-apply') && method === 'POST') {
        const seatCount = Array.isArray(body?.seats) ? body.seats.length : 0;
        if (seatCount >= 10) {
          return jsonResponse({
            success: true,
            data: {
              matched: true,
              promotion: {
                valid: true,
                promotionId: 'promo-bulk-10',
                code: 'DOAN10',
                name: 'Ưu đãi đoàn từ 10 vé giảm 10%',
                discountType: 'PERCENT',
                discountValue: 10,
                minSeats: 10,
                autoApply: true,
                subtotalVnd: 5500000,
                discountVnd: 550000,
                taxableSubtotalVnd: 4950000,
                vatVnd: 0,
                vatRatePercent: 0,
                totalVnd: 4950000,
                message: 'Tự động áp dụng ưu đãi "Ưu đãi đoàn từ 10 vé giảm 10%" (DOAN10)',
              },
              upcomingHint: null,
            },
          });
        }
        return jsonResponse({
          success: true,
          data: {
            matched: false,
            promotion: null,
            upcomingHint: {
              code: 'DOAN10',
              name: 'Ưu đãi đoàn từ 10 vé giảm 10%',
              minSeats: 10,
              remainingSeats: 10 - seatCount,
              discountType: 'PERCENT',
              discountValue: 10,
            },
          },
        });
      }

      if (url.endsWith('/orders/lookup') && method === 'POST') {
        return jsonResponse({
          success: true,
          data: {
            order: {
              id: 'ord-bulk-2',
              orderNumber: 'MM-20261222-GRP002',
              showId: MOCK_SHOW_ID,
              showTitle: 'Show Test',
              showStartsAt: '2026-12-22T13:00:00.000Z',
              channel: 'ONLINE',
              status: 'PAID',
              guestName: 'Trần Văn Khách',
              subtotalVnd: 1100000,
              discountVnd: 0,
              vatVnd: 0,
              totalVnd: 1100000,
              paidVnd: 1100000,
              refundedVnd: 0,
              createdAt: new Date().toISOString(),
              itemCount: 2,
            },
            items: [
              { id: 'oi-1', showSeatId: 'ss-1', seatId: SEAT_UUID_A1_01, seatCodeSnapshot: 'A1-01', zoneLabelSnapshot: 'A1', tierNameSnapshot: 'VVIP', seatCapacitySnapshot: 1, beverageAllowanceSnapshot: 1, unitPriceVnd: 550000, discountAllocatedVnd: 0, netPriceVnd: 550000, status: 'ACTIVE' },
              { id: 'oi-2', showSeatId: 'ss-2', seatId: SEAT_UUID_A1_02, seatCodeSnapshot: 'A1-02', zoneLabelSnapshot: 'A1', tierNameSnapshot: 'VVIP', seatCapacitySnapshot: 1, beverageAllowanceSnapshot: 1, unitPriceVnd: 550000, discountAllocatedVnd: 0, netPriceVnd: 550000, status: 'ACTIVE' },
            ],
            tickets: [
              { ticketId: 't1', ticketCode: 'MMS-GRP002-A1-01', seatCode: 'A1-01', zoneLabel: 'A1', tierName: 'VVIP', admitCount: 1, beverageTotal: 1, beverageRemaining: 1, status: 'ACTIVE', pdfUrl: '/p1', pngUrl: '/i1' },
              { ticketId: 't2', ticketCode: 'MMS-GRP002-A1-02', seatCode: 'A1-02', zoneLabel: 'A1', tierName: 'VVIP', admitCount: 1, beverageTotal: 1, beverageRemaining: 1, status: 'ACTIVE', pdfUrl: '/p2', pngUrl: '/i2' },
            ],
            beverageVoucher: {
              orderId: 'ord-bulk-2',
              orderNumber: 'MM-20261222-GRP002',
              voucherCode: 'DRK-MM-20261222-GRP002',
              scanToken: 'MMSDO1.mock_order_drink_token',
              totalQuantity: 2,
              redeemedQuantity: 0,
              remainingQuantity: 2,
              status: 'ACTIVE',
              redeemedAt: null,
              redeemedCounter: null,
              seatCodes: ['A1-01', 'A1-02'],
              pdfUrl: '/api/v1/orders/MM-20261222-GRP002/tickets/download?format=beverage-pdf&sig=x',
              k80Url: '/api/v1/orders/MM-20261222-GRP002/tickets/download?format=beverage-k80&sig=x',
            },
            orderA4DownloadUrl: '/a4',
          },
        });
      }

      return jsonResponse({ success: false, error: { code: 'NOT_FOUND', message: url } }, 404);
    });

    const eightSeats = Array.from({ length: 8 }, (_, i) => `A1-${String(i + 1).padStart(2, '0')}`);
    const belowRes = await huyAutoApplyPromotion({ showId: MOCK_SHOW_ID, seatCodes: eightSeats });
    expect(belowRes.ok).toBe(true);
    expect(belowRes.matched).toBe(false);
    expect(belowRes.upcomingHint?.remainingSeats).toBe(2);
    expect(belowRes.upcomingHint?.message).toContain('Chọn thêm 2 vé');

    const tenSeats = Array.from({ length: 10 }, (_, i) => `A1-${String(i + 1).padStart(2, '0')}`);
    const bulkRes = await huyAutoApplyPromotion({ showId: MOCK_SHOW_ID, seatCodes: tenSeats });
    expect(bulkRes.ok).toBe(true);
    expect(bulkRes.matched).toBe(true);
    expect(bulkRes.voucherCode).toBe('DOAN10');
    expect(bulkRes.discount).toBe(550000);
    expect(bulkRes.total).toBe(4950000);

    const lookedUp = await huyLookupOrder({ orderNumber: 'MM-20261222-GRP002', phoneOrEmail: '0912345678' });
    expect(lookedUp.ok).toBe(true);
    expect(lookedUp.order?.tickets?.length).toBe(2);
    expect(lookedUp.order?.beverageVoucher?.voucherCode).toBe('DRK-MM-20261222-GRP002');
    expect(lookedUp.order?.beverageVoucher?.totalQuantity).toBe(2);
    expect(lookedUp.order?.beverageVoucher?.seatCount).toBe(2);
    expect(lookedUp.order?.beverageVoucher?.scanToken).toBe('MMSDO1.mock_order_drink_token');
    expect(lookedUp.order?.beverageVoucher?.pdfUrl).toContain('format=beverage-pdf');
  });
});
