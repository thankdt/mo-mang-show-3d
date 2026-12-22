/**
 * Standard ISO/IEC 15417 Code 128 (Code Set B) 1D Barcode Generator & Parser
 *
 * Encodes all printable ASCII characters (32..126: A-Z, a-z, 0-9, '-', '_', '.', etc.)
 * with exact Start Code B (104), Mod-103 weighted check symbol, Stop pattern (106),
 * and standard 10-module quiet zones on both sides so any USB/Bluetooth 1D laser/CCD
 * barcode gun or camera BarcodeDetector reads it reliably on the first scan.
 */

// Official ISO/IEC 15417 bar/space width patterns for Code 128 symbols 0..106.
// Symbols 0..105 each have 6 elements (B S B S B S) summing to 11 modules.
// Symbol 106 (Stop) has 7 elements (B S B S B S B) summing to 13 modules.
export const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', // 0..7
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', // 8..15
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', // 16..23
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', // 24..31
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 32..39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', // 40..47
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', // 48..55
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', // 56..63
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', // 64..71
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 72..79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', // 80..87
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', // 88..95
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', // 96..103 (103=StartA)
  '211214', '211232', '2331112',                                                   // 104=StartB, 105=StartC, 106=Stop
];

const START_B = 104;
const STOP_CODE = 106;
export const BEVERAGE_BARCODE_PREFIX = 'DRK-';

export interface Code128Bar {
  /** Module offset from left edge (including quietZone) */
  x: number;
  /** Bar width in modules */
  w: number;
}

export interface Code128Encoded {
  value: string;
  codes: number[];
  checksum: number;
  quietZone: number;
  totalModules: number;
  bars: Code128Bar[];
  /** Raw alternating bar/space widths starting with Start B bar (excluding quiet zones) */
  pattern: string;
}

/** Normalize raw string to clean printable ASCII suitable for Code 128B */
export function sanitizeCode128Text(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^\x20-\x7E]/g, '');
  return cleaned || 'MOMANG';
}

/** Encodes a string into ISO/IEC 15417 Code 128B bar coordinates. */
export function encodeCode128B(rawValue: string, quietZone = 10): Code128Encoded {
  const value = sanitizeCode128Text(rawValue);
  const codes: number[] = [START_B];
  let sum = START_B;

  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i) - 32;
    codes.push(code);
    sum += code * (i + 1);
  }

  const checksum = sum % 103;
  codes.push(checksum);
  codes.push(STOP_CODE);

  const pattern = codes.map((c) => CODE128_PATTERNS[c]).join('');
  const bars: Code128Bar[] = [];
  let cursor = quietZone;

  for (let i = 0; i < pattern.length; i++) {
    const width = Number(pattern[i]);
    if (i % 2 === 0) {
      bars.push({ x: cursor, w: width });
    }
    cursor += width;
  }

  return {
    value,
    codes,
    checksum,
    quietZone,
    totalModules: cursor + quietZone,
    bars,
    pattern,
  };
}

/**
 * Decodes a Code 128B bar/space pattern string (verification utility & test oracle).
 * Returns decoded text if start/stop/checksum are all valid, otherwise null.
 */
export function decodeCode128BPattern(pattern: string): { value: string; checksum: number } | null {
  if (!pattern || pattern.length < 6 + 6 + 7) return null;
  if (!pattern.endsWith(CODE128_PATTERNS[STOP_CODE])) return null;
  const body = pattern.slice(0, -7);
  if (body.length % 6 !== 0) return null;

  const lookup = new Map<string, number>();
  for (let i = 0; i <= 105; i++) lookup.set(CODE128_PATTERNS[i], i);

  const codes: number[] = [];
  for (let i = 0; i < body.length; i += 6) {
    const sym = lookup.get(body.slice(i, i + 6));
    if (sym === undefined) return null;
    codes.push(sym);
  }
  if (codes.length < 2 || codes[0] !== START_B) return null;

  const checkSymbol = codes[codes.length - 1];
  const dataCodes = codes.slice(1, -1);
  let sum = START_B;
  let value = '';
  for (let i = 0; i < dataCodes.length; i++) {
    const c = dataCodes[i];
    if (c < 0 || c > 94) return null;
    sum += c * (i + 1);
    value += String.fromCharCode(c + 32);
  }
  if (sum % 103 !== checkSymbol) return null;
  return { value, checksum: checkSymbol };
}

/** Deterministic single order-level Beverage Voucher code derived from orderNumber: DRK-{orderNumber} */
export function getOrderBeverageCode(
  orderCode: string,
  explicitVoucherCode?: string | null
): string {
  const custom = explicitVoucherCode?.trim();
  if (custom) return custom.toUpperCase();
  const base = String(orderCode || '').trim().toUpperCase();
  if (!base) return `${BEVERAGE_BARCODE_PREFIX}MOMANG`;
  return base.startsWith(BEVERAGE_BARCODE_PREFIX) ? base : `${BEVERAGE_BARCODE_PREFIX}${base}`;
}

/** Deterministic Beverage Voucher Barcode derived 1:1 from ticketCode: DRK-{ticketCode} */
export function getTicketBeverageCode(ticketCode: string, explicitBeverageCode?: string | null): string {
  const custom = explicitBeverageCode?.trim();
  if (custom) return custom.toUpperCase();
  const base = String(ticketCode || '').trim().toUpperCase();
  if (!base) return `${BEVERAGE_BARCODE_PREFIX}MOMANG`;
  return base.startsWith(BEVERAGE_BARCODE_PREFIX) ? base : `${BEVERAGE_BARCODE_PREFIX}${base}`;
}

/** Parses any scanned string from a USB barcode gun or camera into Gate Ticket vs Beverage Voucher */
export function classifyScannedCode(raw: string): {
  kind: 'beverage' | 'ticket';
  orderLevel?: boolean;
  raw: string;
  ticketCode: string;
  beverageCode: string | null;
} {
  const trimmed = String(raw || '').trim();
  const upper = trimmed.toUpperCase();
  if (/^MMSDO1\./i.test(trimmed)) {
    return {
      kind: 'beverage',
      orderLevel: true,
      raw: trimmed,
      ticketCode: '',
      beverageCode: trimmed,
    };
  }
  if (/^MMSD1\./i.test(trimmed)) {
    return {
      kind: 'beverage',
      orderLevel: false,
      raw: trimmed,
      ticketCode: '',
      beverageCode: trimmed,
    };
  }
  if (upper.startsWith('DRINK-MM-') || upper.startsWith('DRK-MM-')) {
    const orderNumber = upper.replace(/^(?:DRINK|DRK)-/, '');
    return {
      kind: 'beverage',
      orderLevel: true,
      raw: trimmed,
      ticketCode: orderNumber,
      beverageCode: upper,
    };
  }
  if (upper.startsWith('DRINK-')) {
    const ticketCode = upper.slice('DRINK-'.length);
    return {
      kind: 'beverage',
      orderLevel: false,
      raw: trimmed,
      ticketCode,
      beverageCode: upper,
    };
  }
  if (upper.startsWith(BEVERAGE_BARCODE_PREFIX)) {
    const ticketCode = upper.slice(BEVERAGE_BARCODE_PREFIX.length);
    return {
      kind: 'beverage',
      orderLevel: false,
      raw: trimmed,
      ticketCode,
      beverageCode: upper,
    };
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { t?: string; drink?: boolean; b?: string };
      const t = String(parsed.t || '').trim().toUpperCase();
      if (parsed.drink || parsed.b) {
        return {
          kind: 'beverage',
          raw: trimmed,
          ticketCode: t,
          beverageCode: parsed.b ? String(parsed.b).trim().toUpperCase() : getTicketBeverageCode(t),
        };
      }
      return {
        kind: 'ticket',
        raw: trimmed,
        ticketCode: t || trimmed,
        beverageCode: null,
      };
    } catch {
      // fall through
    }
  }
  return {
    kind: 'ticket',
    raw: trimmed,
    ticketCode: upper,
    beverageCode: null,
  };
}

/** Builds a standalone crisp SVG string for Code 128B (suitable for print/PDF/email/img data URI). */
export function buildCode128SvgString(
  rawValue: string,
  opts: {
    barHeight?: number;
    moduleWidth?: number;
    fgColor?: string;
    bgColor?: string;
    showText?: boolean;
    fontSize?: number;
  } = {}
): string {
  const {
    barHeight = 52,
    moduleWidth = 2,
    fgColor = '#0F172A',
    bgColor = '#FFFFFF',
    showText = true,
    fontSize = 12,
  } = opts;

  const encoded = encodeCode128B(rawValue, 10);
  const width = encoded.totalModules * moduleWidth;
  const textArea = showText ? fontSize + 8 : 0;
  const height = barHeight + textArea + 8;

  const rects = encoded.bars
    .map((b) => `<rect x="${b.x * moduleWidth}" y="4" width="${b.w * moduleWidth}" height="${barHeight}" fill="${fgColor}"/>`)
    .join('');

  const safeText = encoded.value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const label = showText
    ? `<text x="${width / 2}" y="${barHeight + fontSize + 7}" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="${fontSize}" font-weight="700" letter-spacing="1.2" fill="${fgColor}">${safeText}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Code 128 barcode ${safeText}"><rect width="${width}" height="${height}" fill="${bgColor}"/>${rects}${label}</svg>`;
}

/** Draws a pixel-sharp Code 128B barcode onto a CanvasRenderingContext2D (for high-DPI PNG ticket export). */
export function drawCode128OnCanvas(
  ctx: CanvasRenderingContext2D,
  rawValue: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: { fgColor?: string; bgColor?: string } = {}
): Code128Encoded {
  const { fgColor = '#0F172A', bgColor = '#FFFFFF' } = opts;
  const encoded = encodeCode128B(rawValue, 10);

  if (bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, width, height);
  }

  const unit = width / encoded.totalModules;
  ctx.fillStyle = fgColor;
  for (const bar of encoded.bars) {
    const bx = x + bar.x * unit;
    const bw = Math.max(1, bar.w * unit);
    ctx.fillRect(bx, y, bw, height);
  }

  return encoded;
}
