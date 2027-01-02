import { describe, expect, it } from 'vitest';
import {
  CODE128_PATTERNS,
  buildCode128SvgString,
  classifyScannedCode,
  decodeCode128BPattern,
  encodeCode128B,
  getOrderBeverageCode,
  getTicketBeverageCode,
} from '@/utils/code128';
import { parseSeatRowAndNumber, TICKET_TERMS } from '@/features/tickets/MoMangETicketCard';
// @ts-expect-error Node ESM server module without .d.ts
import { CODE128_PATTERNS as SERVER_PATTERNS, encodeCode128B as serverEncodeCode128B, renderCode128SvgBuffer } from '../server/code128.mjs';

describe('ISO/IEC 15417 Code 128B Barcode & Vé Nước System', () => {
  it('has a valid, collision-free 107-symbol Code 128 pattern table', () => {
    expect(CODE128_PATTERNS.length).toBe(107);
    expect(SERVER_PATTERNS).toEqual([...CODE128_PATTERNS]);

    const seen = new Set<string>();
    for (let i = 0; i <= 105; i++) {
      const p = CODE128_PATTERNS[i];
      expect(p).toMatch(/^[1-4]{6}$/);
      const sum = [...p].reduce((acc, ch) => acc + Number(ch), 0);
      expect(sum).toBe(11);
      expect(seen.has(p)).toBe(false);
      seen.add(p);
    }

    const stop = CODE128_PATTERNS[106];
    expect(stop).toBe('2331112');
    const stopSum = [...stop].reduce((acc, ch) => acc + Number(ch), 0);
    expect(stopSum).toBe(13);
  });

  it('encodes & round-trip decodes entry tickets and beverage barcodes with exact Mod-103 checksum', () => {
    const samples = [
      'TKT-MM27-A110-8F4K9',
      'DRK-TKT-MM27-A110-8F4K9',
      'MM27-791868',
      'A2-12',
      'Wikipedia',
    ];

    for (const sample of samples) {
      const enc = encodeCode128B(sample, 10);
      const serverEnc = serverEncodeCode128B(sample, 10);
      expect(enc.pattern).toBe(serverEnc.pattern);
      expect(enc.checksum).toBe(serverEnc.checksum);
      expect(enc.bars[0].x).toBe(10); // 10-module left quiet zone
      const lastBar = enc.bars[enc.bars.length - 1];
      expect(lastBar.x + lastBar.w).toBe(enc.totalModules - 10); // 10-module right quiet zone

      const decoded = decodeCode128BPattern(enc.pattern);
      expect(decoded).not.toBeNull();
      expect(decoded?.value).toBe(sample);
      expect(decoded?.checksum).toBe(enc.checksum);
    }

    // Known ISO/IEC 15417 Code 128B reference vectors:
    // "Wikipedia": (104 + 55*1 + 73*2 + 75*3 + 73*4 + 80*5 + 69*6 + 68*7 + 73*8 + 65*9) % 103 = 3281 % 103 = 88
    expect(encodeCode128B('Wikipedia').checksum).toBe(88);
    // "PJJ123C": (104 + 48*1 + 42*2 + 42*3 + 17*4 + 18*5 + 19*6 + 35*7) % 103 = 879 % 103 = 55
    expect(encodeCode128B('PJJ123C').checksum).toBe(55);
  });

  it('generates valid SVG barcodes for both frontend and email server', () => {
    const svg = buildCode128SvgString('DRK-TKT-MM27-A110-8F4K9');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('DRK-TKT-MM27-A110-8F4K9');
    expect(svg).toContain('<rect');

    const buf = renderCode128SvgBuffer('DRK-TKT-MM27-A110-8F4K9');
    expect(buf.toString('utf8')).toContain('<svg');
    expect(buf.toString('utf8')).toContain('DRK-TKT-MM27-A110-8F4K9');
  });

  it('derives beverage codes, classifies gate vs drink scans, and parses seat row/number cleanly', () => {
    const bev = getTicketBeverageCode('TKT-MM27-A110-8F4K9');
    expect(bev).toBe('DRK-TKT-MM27-A110-8F4K9');
    expect(getTicketBeverageCode(bev)).toBe('DRK-TKT-MM27-A110-8F4K9');

    const drinkScan = classifyScannedCode('drk-tkt-mm27-a110-8f4k9');
    expect(drinkScan.kind).toBe('beverage');
    expect(drinkScan.ticketCode).toBe('TKT-MM27-A110-8F4K9');
    expect(drinkScan.beverageCode).toBe('DRK-TKT-MM27-A110-8F4K9');

    const gateScan = classifyScannedCode('TKT-MM27-A110-8F4K9');
    expect(gateScan.kind).toBe('ticket');
    expect(gateScan.ticketCode).toBe('TKT-MM27-A110-8F4K9');
    expect(gateScan.beverageCode).toBeNull();

    expect(parseSeatRowAndNumber('A1-10')).toEqual({ row: 'A1', seat: '10' });
    expect(parseSeatRowAndNumber('E0-28')).toEqual({ row: 'E0', seat: '28' });
    expect(parseSeatRowAndNumber('A2-12')).toEqual({ row: 'A2', seat: '12' });
  });

  it('derives single order-level beverage code and separates order/legacy drink codes from gate tickets', () => {
    expect(getOrderBeverageCode('MM-20261222-ABCDEF')).toBe('DRK-MM-20261222-ABCDEF');
    expect(getOrderBeverageCode('DRK-MM-20261222-ABCDEF')).toBe('DRK-MM-20261222-ABCDEF');

    const orderDrinkToken = classifyScannedCode('MMSDO1.abc123token');
    expect(orderDrinkToken.kind).toBe('beverage');
    expect(orderDrinkToken.orderLevel).toBe(true);

    const orderDrinkCode = classifyScannedCode('drk-mm-20261222-abcdef');
    expect(orderDrinkCode.kind).toBe('beverage');
    expect(orderDrinkCode.orderLevel).toBe(true);
    expect(orderDrinkCode.beverageCode).toBe('DRK-MM-20261222-ABCDEF');

    const legacyDrinkToken = classifyScannedCode('MMSD1.legacy123');
    expect(legacyDrinkToken.kind).toBe('beverage');
    expect(legacyDrinkToken.orderLevel).toBe(false);

    const gateTicket = classifyScannedCode('MMS-ABCDEF-A1-01');
    expect(gateTicket.kind).toBe('ticket');
    expect(gateTicket.beverageCode).toBeNull();
  });

  it('includes the weekend & holiday parking notice as the final line of TICKET_TERMS', () => {
    expect(TICKET_TERMS[TICKET_TERMS.length - 1]).toBe(
      'Riêng cuối tuần & ngày lễ Quý khách vui lòng chủ động tìm bãi đậu xe phù hợp.'
    );
  });
});
