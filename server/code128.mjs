/**
 * Server-side ISO/IEC 15417 Code 128B SVG & Barcode helper (shared parity with src/utils/code128.ts).
 */

export const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

export const BEVERAGE_BARCODE_PREFIX = 'DRK-';

export function getTicketBeverageCode(ticketCode, explicitBeverageCode) {
  const custom = String(explicitBeverageCode || '').trim();
  if (custom) return custom.toUpperCase();
  const base = String(ticketCode || '').trim().toUpperCase();
  if (!base) return `${BEVERAGE_BARCODE_PREFIX}MOMANG`;
  return base.startsWith(BEVERAGE_BARCODE_PREFIX) ? base : `${BEVERAGE_BARCODE_PREFIX}${base}`;
}

export function encodeCode128B(rawValue, quietZone = 10) {
  const value = String(rawValue || '').trim().replace(/[^\x20-\x7E]/g, '') || 'MOMANG';
  const codes = [104];
  let sum = 104;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i) - 32;
    codes.push(code);
    sum += code * (i + 1);
  }
  const checksum = sum % 103;
  codes.push(checksum, 106);

  const pattern = codes.map((c) => CODE128_PATTERNS[c]).join('');
  const bars = [];
  let cursor = quietZone;
  for (let i = 0; i < pattern.length; i++) {
    const w = Number(pattern[i]);
    if (i % 2 === 0) bars.push({ x: cursor, w });
    cursor += w;
  }
  return { value, codes, checksum, quietZone, totalModules: cursor + quietZone, bars, pattern };
}

export function renderCode128SvgBuffer(rawValue, opts = {}) {
  const {
    barHeight = 54,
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
  const safeText = encoded.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const label = showText
    ? `<text x="${width / 2}" y="${barHeight + fontSize + 7}" text-anchor="middle" font-family="monospace" font-size="${fontSize}" font-weight="700" fill="${fgColor}">${safeText}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${bgColor}"/>${rects}${label}</svg>`;
  return Buffer.from(svg, 'utf8');
}
