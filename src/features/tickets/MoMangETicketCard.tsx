import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Clock,
  Coffee,
  Copy,
  Download,
  FileText,
  MapPin,
  Printer,
  Scissors,
  ShieldAlert,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { formatDisplayZoneLabel, getSeatZoneInfo } from '@/data/zoneDescriptions';
import { assetUrl } from '@/utils/assetUrl';
import {
  canvasToJpegBlob,
  saveImageBlobToPhotos,
  type PreparedJpegPhoto,
} from '@/utils/saveImageToPhotos';
import {
  buildCode128SvgString,
  drawCode128OnCanvas,
  encodeCode128B,
  getTicketBeverageCode,
} from '@/utils/code128';
import type { IssuedTicket, OrderBeverageVoucher } from '@/types/venue';

export interface MoMangETicketCardProps {
  ticket: IssuedTicket;
  showTitle: string;
  showDate: string;
  showTime?: string;
  venue?: string;
  posterImage?: string;
  showTerms?: boolean;
  compact?: boolean;
  theme?: 'dark' | 'light';
  /** When true, hides the per-ticket drink coupon (using 1 single order-level OrderBeverageVoucherCard instead). */
  hidePerTicketDrinkStub?: boolean;
  /** When true, skips eager 1080×1160 canvas JPEG pre-rendering on mount (prevents mobile Safari OOM on bulk 20–100+ ticket orders). */
  disableAutoPreRender?: boolean;
  /** Optional summary of the shared order-level beverage voucher shown as a subtle footer note. */
  orderBeverageSummary?: {
    voucherCode: string;
    totalQuantity: number;
    seatCount: number;
  } | null;
}

export interface OrderBeverageVoucherCardProps {
  voucher: OrderBeverageVoucher;
  showTitle: string;
  showDate: string;
  showTime?: string;
  customerName: string;
  venue?: string;
  theme?: 'dark' | 'light';
  compact?: boolean;
}

/** Splits seatId such as "A1-10" or "E0-15" into { row: "A1", seat: "10" } */
export function parseSeatRowAndNumber(seatId: string): { row: string; seat: string } {
  const cleaned = String(seatId || '').trim();
  const dashIdx = cleaned.lastIndexOf('-');
  if (dashIdx > 0 && dashIdx < cleaned.length - 1) {
    return {
      row: cleaned.slice(0, dashIdx),
      seat: cleaned.slice(dashIdx + 1),
    };
  }
  const m = cleaned.match(/^([A-Za-z]+\d*)(\d+)$/);
  if (m) return { row: m[1], seat: m[2] };
  return { row: cleaned || '—', seat: '—' };
}

/** Inline crisp React SVG for standard ISO/IEC 15417 Code 128B 1D Barcode */
export function Code128BarcodeSvg({
  value,
  height = 48,
  fgColor = '#0F172A',
  className = 'w-full h-auto',
}: {
  value: string;
  height?: number;
  fgColor?: string;
  className?: string;
}) {
  const encoded = useMemo(() => encodeCode128B(value, 10), [value]);
  return (
    <svg
      viewBox={`0 0 ${encoded.totalModules} ${height}`}
      preserveAspectRatio="none"
      className={className}
      style={{ height: `${height}px` }}
      role="img"
      aria-label={`Mã vạch Code 128 ${encoded.value}`}
    >
      <rect width={encoded.totalModules} height={height} fill="#FFFFFF" />
      {encoded.bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={height} fill={fgColor} />
      ))}
    </svg>
  );
}

export const TICKET_TERMS: readonly string[] = [
  'Mỗi vé vào cổng chỉ có giá trị sử dụng một (01) lần cho một (01) người tham dự đúng suất diễn, thời gian và vị trí ghế ghi trên vé.',
  'Quý khách xuất trình mã QR hoặc mã vạch (Barcode) trên vé vào cổng tại khu vực Check-in (soatve.momangshow.vn) — không quét vé nước tại cổng check-in.',
  'Cả đơn hàng dùng chung MỘT (01) mã Vé Nước riêng ghi rõ tổng số ly nước — chỉ quét 01 lần duy nhất tại Quầy Nước (cafe.momangshow.vn).',
  'Vé đã mua không hỗ trợ hoàn/hủy vì bất kỳ lý do nào, trừ trường hợp chương trình bị hủy hoặc thay đổi từ Ban Tổ Chức.',
  `Quý khách có trách nhiệm bảo mật mã QR và mã vạch trên vé. Mọi hỗ trợ vui lòng liên hệ Hotline/Zalo: ${OFFICIAL_BRAND_INFO.hotline}.`,
  'Riêng cuối tuần & ngày lễ Quý khách vui lòng chủ động tìm bãi đậu xe phù hợp.',
];

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = String(text || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Renders the full Ticketbox-style official Mơ Màng Show E-Ticket + Entry Code 128 Barcode +
 * Vé Nước (Beverage Voucher) Code 128 Barcode + Terms onto a crisp high-DPI PNG data URL.
 */
async function buildOfficialTicketJpeg(params: {
  ticket: IssuedTicket;
  showTitle: string;
  showDate: string;
  showTime: string;
  venue: string;
  posterImage?: string;
  entryQrUrl: string;
  drinkQrUrl: string;
  hidePerTicketDrinkStub?: boolean;
  orderBeverageSummary?: { voucherCode: string; totalQuantity: number; seatCount: number } | null;
}): Promise<PreparedJpegPhoto> {
  const {
    ticket,
    showTitle,
    showDate,
    showTime,
    venue,
    posterImage,
    entryQrUrl,
    drinkQrUrl,
    hidePerTicketDrinkStub = false,
    orderBeverageSummary = null,
  } = params;
  const beverageCode = getTicketBeverageCode(ticket.ticketCode, ticket.beverageCode);
  const beverageTotal = ticket.beverageTotal ?? 1;
  const beverageRemaining = ticket.beverageRemaining ?? Math.max(0, beverageTotal - (ticket.beverageRedeemed ?? 0));
  const { row, seat } = parseSeatRowAndNumber(ticket.seatId);
  const tierColor = TIER_META[ticket.tier]?.color || '#EA580C';

  const W = 1080;
  const pad = 44;
  const cardW = W - pad * 2;
  const card1Y = 36;
  const card1H = 620;
  const expectedCard3Y = hidePerTicketDrinkStub
    ? card1Y + card1H + 22 + 88 + 22
    : card1Y + card1H + 30 + 28 + 330 + 28;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Measure Terms & Conditions height dynamically so the last bullet NEVER clips at bottom
  ctx.font = '500 17px Inter, Arial, sans-serif';
  const wrappedTerms = TICKET_TERMS.map((rule) =>
    wrapTextLines(ctx, `•  ${rule}`, cardW - 56, 3)
  );
  const measuredTermsContentH = wrappedTerms.reduce(
    (acc, lines) => acc + lines.length * 26 + 12,
    0
  );
  const minCard3H = Math.max(336, 78 + measuredTermsContentH + 16);
  const H = Math.max(hidePerTicketDrinkStub ? 1160 : 1540, expectedCard3Y + minCard3H + 36);
  canvas.height = H;

  // Outer light paper backdrop
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  // =========================================================================
  // 1. MAIN ENTRY E-TICKET CARD (Ticketbox-inspired layout with Mơ Màng Brand)
  // =========================================================================
  const headerH = 148;

  ctx.save();
  drawRoundedRect(ctx, pad, card1Y, cardW, card1H, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Warm orange-cream header band
  ctx.fillStyle = '#FFF7ED';
  ctx.fillRect(pad, card1Y, cardW, headerH);
  ctx.restore();

  // Outer brand border
  drawRoundedRect(ctx, pad, card1Y, cardW, card1H, 22);
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Brand logo tile (top-left)
  const logoBoxX = pad + 26;
  const logoBoxY = card1Y + 22;
  const logoBoxS = 104;
  drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxS, logoBoxS, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#FDBA74';
  ctx.lineWidth = 2;
  ctx.stroke();

  const [logoImg, entryQrImg, drinkQrImg, posterImg] = await Promise.all([
    loadImageSafe(assetUrl('images/brand/logo-momang.png')),
    loadImageSafe(entryQrUrl),
    loadImageSafe(drinkQrUrl),
    posterImage ? loadImageSafe(assetUrl(posterImage)) : Promise.resolve(null),
  ]);

  if (logoImg) {
    const ratio = Math.min((logoBoxS - 14) / logoImg.width, (logoBoxS - 14) / logoImg.height);
    const dw = logoImg.width * ratio;
    const dh = logoImg.height * ratio;
    ctx.drawImage(logoImg, logoBoxX + (logoBoxS - dw) / 2, logoBoxY + (logoBoxS - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#EA580C';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MƠ MÀNG', logoBoxX + logoBoxS / 2, logoBoxY + 60);
    ctx.textAlign = 'left';
  }

  // Header text (Show Title + Venue + Time/Date)
  const hdrTextX = logoBoxX + logoBoxS + 24;
  const hdrTextMaxW = pad + cardW - hdrTextX - 24;
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 24px Inter, Arial, sans-serif';
  const titleLines = wrapTextLines(ctx, showTitle.toUpperCase(), hdrTextMaxW, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, hdrTextX, card1Y + 46 + i * 30);
  });

  const metaStartY = card1Y + (titleLines.length > 1 ? 104 : 84);
  ctx.fillStyle = '#334155';
  ctx.font = '600 17px Inter, Arial, sans-serif';
  ctx.fillText(`Địa điểm: ${venue}`, hdrTextX, metaStartY, hdrTextMaxW);
  ctx.fillStyle = '#C2410C';
  ctx.font = '700 17px Inter, Arial, sans-serif';
  ctx.fillText(`Thời gian: ${showTime ? `${showTime}, ` : ''}${showDate}`, hdrTextX, metaStartY + 26, hdrTextMaxW);

  // Ticketbox perforated dashed line + semicircular notches
  const perfY = card1Y + headerH;
  ctx.save();
  ctx.setLineDash([9, 7]);
  ctx.strokeStyle = '#FDBA74';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 18, perfY);
  ctx.lineTo(pad + cardW - 18, perfY);
  ctx.stroke();
  ctx.restore();

  // Left & Right semicircular cutouts
  for (const cx of [pad, pad + cardW]) {
    ctx.beginPath();
    ctx.arc(cx, perfY, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, perfY, 15, cx === pad ? -Math.PI / 2 : Math.PI / 2, cx === pad ? Math.PI / 2 : (Math.PI * 3) / 2);
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Middle 3-column Ticket Body
  const bodyY = perfY + 24;
  // Left: Entry QR
  const qrX = pad + 28;
  const qrSize = 210;
  if (entryQrImg) {
    ctx.drawImage(entryQrImg, qrX, bodyY, qrSize, qrSize);
    // Subtle center brand badge inside Level-H QR
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(qrX + qrSize / 2, bodyY + qrSize / 2, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(qrX + qrSize / 2, bodyY + qrSize / 2, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M', qrX + qrSize / 2, bodyY + qrSize / 2 + 6);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#334155';
  ctx.font = '700 15px Consolas, ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.ticketCode, qrX + qrSize / 2, bodyY + qrSize + 24);
  ctx.textAlign = 'left';

  // Vertical hairline separating QR and Details
  const sepX = qrX + qrSize + 24;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sepX, bodyY + 6);
  ctx.lineTo(sepX, bodyY + qrSize + 28);
  ctx.stroke();

  // Middle: Ticketbox-style Details
  const detX = sepX + 24;
  const detW = 420;
  const drawDetailRow = (label: string, val: string, yPos: number, valColor = '#0F172A') => {
    ctx.fillStyle = '#EA580C';
    ctx.font = '600 18px Inter, Arial, sans-serif';
    ctx.fillText(label, detX, yPos);
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = valColor;
    ctx.font = '800 19px Inter, Arial, sans-serif';
    ctx.fillText(val, detX + lw + 8, yPos, detW - lw - 10);
  };

  drawDetailRow('Loại vé:', ticket.tier, bodyY + 32, tierColor);
  drawDetailRow('Khu vực:', ticket.zoneLabel, bodyY + 70);
  drawDetailRow('Hàng:', `${row}  |  Ghế: ${seat}`, bodyY + 108);
  drawDetailRow('Mã đơn hàng:', ticket.orderCode, bodyY + 146);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(detX, bodyY + 190);
  ctx.lineTo(detX + detW, bodyY + 190);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '600 17px Inter, Arial, sans-serif';
  ctx.fillText(`Được đặt bởi ${ticket.customerName}`, detX, bodyY + 224, detW);

  // Right: Show Poster Thumbnail
  const postW = 188;
  const postH = 232;
  const postX = pad + cardW - postW - 26;
  ctx.save();
  drawRoundedRect(ctx, postX, bodyY + 2, postW, postH, 14);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.clip();
  if (posterImg) {
    const scale = Math.max(postW / posterImg.width, postH / posterImg.height);
    const dw = posterImg.width * scale;
    const dh = posterImg.height * scale;
    ctx.drawImage(posterImg, postX + (postW - dw) / 2, bodyY + 2 + (postH - dh) / 2, dw, dh);
  }
  ctx.restore();

  // Bottom Entry Code 128 Barcode Band (inside Main Card)
  const bar1SepY = bodyY + 266;
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad + 24, bar1SepY);
  ctx.lineTo(pad + cardW - 24, bar1SepY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#64748B';
  ctx.font = '700 14px Inter, Arial, sans-serif';
  ctx.fillText('MÃ VẠCH SOÁT VÉ VÀO CỬA (CODE 128)', pad + 28, bar1SepY + 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 15px Consolas, ui-monospace, monospace';
  ctx.fillText(ticket.ticketCode, pad + cardW - 28, bar1SepY + 26);
  ctx.textAlign = 'left';

  drawCode128OnCanvas(ctx, ticket.ticketCode, pad + 36, bar1SepY + 38, cardW - 72, 96, {
    fgColor: '#0F172A',
    bgColor: '#FFFFFF',
  });
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px Consolas, ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.ticketCode, W / 2, bar1SepY + 156);
  ctx.textAlign = 'left';

  // =========================================================================
  // 2 & 3. EITHER ORDER-LEVEL BEVERAGE CALLOUT OR LEGACY PER-TICKET DRINK STUB
  // =========================================================================
  let card3Y: number;

  if (hidePerTicketDrinkStub) {
    const noteY = card1Y + card1H + 22;
    const noteH = 88;
    drawRoundedRect(ctx, pad, noteY, cardW, noteH, 16);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = '800 17px Inter, Arial, sans-serif';
    const noteHeading = orderBeverageSummary
      ? `VÉ NƯỚC DÙNG CHUNG CẢ ĐƠN: ${orderBeverageSummary.voucherCode} (${String(orderBeverageSummary.totalQuantity).padStart(2, '0')} LY NƯỚC)`
      : 'VÉ NƯỚC ĐƯỢC CẤP RIÊNG 01 MÃ DUY NHẤT CHO TOÀN ĐƠN HÀNG';
    ctx.fillText(noteHeading, pad + 24, noteY + 34, cardW - 48);
    ctx.fillStyle = '#B45309';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.fillText(
      'Vé này chỉ quét 01 lần tại cổng Check-in. Quét mã Vé Nước riêng tại Quầy Nước (cafe.momangshow.vn).',
      pad + 24,
      noteY + 64,
      cardW - 48
    );
    card3Y = noteY + noteH + 22;
  } else {
    const tearY = card1Y + card1H + 30;
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, tearY);
    ctx.lineTo(pad + cardW, tearY);
    ctx.stroke();
    ctx.restore();

    const tearLabel = '  CUỐNG VÉ ĐỒ UỐNG (NHÂN VIÊN QUẦY BAR QUÉT BARCODE)  ';
    ctx.font = '700 14px Inter, Arial, sans-serif';
    const tlW = ctx.measureText(tearLabel).width;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(W / 2 - tlW / 2 - 8, tearY - 12, tlW + 16, 24);
    ctx.fillStyle = '#B45309';
    ctx.textAlign = 'center';
    ctx.fillText(tearLabel, W / 2, tearY + 5);
    ctx.textAlign = 'left';

    const card2Y = tearY + 28;
    const card2H = 330;

    ctx.save();
    drawRoundedRect(ctx, pad, card2Y, cardW, card2H, 22);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(pad, card2Y, cardW, 74);
    ctx.restore();

    drawRoundedRect(ctx, pad, card2Y, cardW, card2H, 22);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#92400E';
    ctx.font = '800 22px Inter, Arial, sans-serif';
    ctx.fillText('VÉ ĐỒ UỐNG MIỄN PHÍ — MƠ MÀNG BAR', pad + 28, card2Y + 46);

    const drinkStatusText =
      beverageRemaining > 0
        ? `CÒN ${beverageRemaining}/${beverageTotal} ĐỒ UỐNG • HỢP LỆ`
        : 'ĐÃ ĐỔI ĐỒ UỐNG';
    ctx.font = '800 14px Inter, Arial, sans-serif';
    const pillW = ctx.measureText(drinkStatusText).width + 32;
    const pillX = pad + cardW - pillW - 24;
    drawRoundedRect(ctx, pillX, card2Y + 20, pillW, 34, 17);
    ctx.fillStyle = beverageRemaining > 0 ? '#DCFCE7' : '#FEE2E2';
    ctx.fill();
    ctx.fillStyle = beverageRemaining > 0 ? '#166534' : '#991B1B';
    ctx.textAlign = 'center';
    ctx.fillText(drinkStatusText, pillX + pillW / 2, card2Y + 42);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#334155';
    ctx.font = '600 17px Inter, Arial, sans-serif';
    ctx.fillText(
      `Ghế ${ticket.seatId} (Hạng ${ticket.tier})  •  Đơn ${ticket.orderCode}  •  Khách: ${ticket.customerName}`,
      pad + 28,
      card2Y + 112,
      cardW - 56
    );

    const drinkBarX = pad + 28;
    const drinkBarY = card2Y + 132;
    const drinkBarW = cardW - 230;
    drawCode128OnCanvas(ctx, beverageCode, drinkBarX, drinkBarY, drinkBarW, 118, {
      fgColor: '#78350F',
      bgColor: '#FFFFFF',
    });
    ctx.fillStyle = '#78350F';
    ctx.font = '800 18px Consolas, ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(beverageCode, drinkBarX + drinkBarW / 2, drinkBarY + 144);
    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px Inter, Arial, sans-serif';
    ctx.fillText('Quét mã vạch vé nước tại Quầy Bar để nhận 01 đồ uống miễn phí', drinkBarX + drinkBarW / 2, drinkBarY + 168);
    ctx.textAlign = 'left';

    if (drinkQrImg) {
      const dqrSize = 148;
      const dqrX = pad + cardW - dqrSize - 28;
      const dqrY = card2Y + 128;
      ctx.drawImage(drinkQrImg, dqrX, dqrY, dqrSize, dqrSize);
      ctx.fillStyle = '#92400E';
      ctx.font = '700 12px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QR ĐỔI NƯỚC', dqrX + dqrSize / 2, dqrY + dqrSize + 18);
      ctx.textAlign = 'left';
    }

    card3Y = card2Y + card2H + 28;
  }

  // =========================================================================
  // 4. ĐIỀU KHOẢN VÀ ĐIỀU KIỆN (Matching Ticketbox B20.pdf gray box)
  // =========================================================================
  const card3H = H - card3Y - 36;
  drawRoundedRect(ctx, pad, card3Y, cardW, card3H, 18);
  ctx.fillStyle = '#F1F5F9';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 20px Inter, Arial, sans-serif';
  ctx.fillText('ĐIỀU KHOẢN VÀ ĐIỀU KIỆN', pad + 28, card3Y + 42);

  let ty = card3Y + 78;
  ctx.fillStyle = '#334155';
  ctx.font = '500 17px Inter, Arial, sans-serif';
  for (const lines of wrappedTerms) {
    for (const line of lines) {
      ctx.fillText(line, pad + 28, ty);
      ty += 26;
    }
    ty += 12;
  }

  return canvasToJpegBlob(
    canvas,
    0.95,
    `Ve-MoMang-${ticket.seatId}-${ticket.ticketCode}.jpg`
  );
}

/** Opens a crisp Ticketbox-style printable A4 HTML window with vector Code 128 barcodes & QR codes */
function openPrintableTicketPdf(params: {
  ticket: IssuedTicket;
  showTitle: string;
  showDate: string;
  showTime: string;
  venue: string;
  posterImage?: string;
  entryQrUrl: string;
  drinkQrUrl: string;
  hidePerTicketDrinkStub?: boolean;
  orderBeverageSummary?: { voucherCode: string; totalQuantity: number; seatCount: number } | null;
}) {
  const {
    ticket,
    showTitle,
    showDate,
    showTime,
    venue,
    posterImage,
    entryQrUrl,
    drinkQrUrl,
    hidePerTicketDrinkStub = false,
    orderBeverageSummary = null,
  } = params;
  const beverageCode = getTicketBeverageCode(ticket.ticketCode, ticket.beverageCode);
  const beverageTotal = ticket.beverageTotal ?? 1;
  const beverageRemaining = ticket.beverageRemaining ?? Math.max(0, beverageTotal - (ticket.beverageRedeemed ?? 0));
  const { row, seat } = parseSeatRowAndNumber(ticket.seatId);
  const tierColor = TIER_META[ticket.tier]?.color || '#EA580C';
  const entryBarcodeSvg = buildCode128SvgString(ticket.ticketCode, {
    barHeight: 56,
    moduleWidth: 2,
    fgColor: '#0F172A',
    showText: true,
    fontSize: 13,
  });
  const drinkBarcodeSvg = buildCode128SvgString(beverageCode, {
    barHeight: 56,
    moduleWidth: 2,
    fgColor: '#78350F',
    showText: true,
    fontSize: 13,
  });
  const logoSrc = new URL(assetUrl('images/brand/logo-momang.png'), window.location.href).href;
  const posterSrc = posterImage ? new URL(assetUrl(posterImage), window.location.href).href : '';

  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Ve-MoMang-${esc(ticket.seatId)}-${esc(ticket.ticketCode)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: #F8FAFC; color: #0F172A; padding: 16px; }
    .sheet { max-width: 760px; margin: 0 auto; }
    .ticket { background: #FFF; border: 2px solid #EA580C; border-radius: 16px; overflow: hidden; }
    .hdr { background: #FFF7ED; padding: 16px 20px; display: flex; align-items: center; gap: 16px; border-bottom: 1.5px dashed #FDBA74; }
    .logo { width: 68px; height: 68px; border-radius: 12px; background: #FFF; border: 1px solid #FDBA74; display: flex; align-items: center; justify-content: center; padding: 6px; flex-shrink: 0; }
    .logo img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .title { font-size: 16px; font-weight: 800; text-transform: uppercase; margin: 0 0 6px; }
    .meta { font-size: 12.5px; color: #334155; line-height: 1.5; }
    .body { padding: 18px 20px; display: grid; grid-template-columns: 156px 1fr 124px; gap: 16px; align-items: center; }
    .qr-col { text-align: center; border-right: 1px solid #E2E8F0; padding-right: 14px; }
    .qr-col img { width: 132px; height: 132px; display: block; margin: 0 auto; }
    .code { font-family: Consolas, monospace; font-size: 11px; font-weight: 700; margin-top: 6px; color: #334155; }
    .rows { font-size: 13px; line-height: 1.8; }
    .lbl { color: #EA580C; font-weight: 600; }
    .val { font-weight: 800; }
    .buyer { margin-top: 10px; padding-top: 8px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #475569; }
    .poster { width: 124px; height: 156px; border-radius: 10px; overflow: hidden; border: 1px solid #E2E8F0; }
    .poster img { width: 100%; height: 100%; object-fit: cover; }
    .bar-band { border-top: 1.5px dashed #E2E8F0; padding: 12px 20px 14px; text-align: center; }
    .bar-lbl { font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; color: #64748B; text-transform: uppercase; margin-bottom: 6px; }
    .bar-band svg { max-width: 100%; height: 74px; }
    .tear { margin: 16px 0; text-align: center; border-top: 2px dashed #94A3B8; position: relative; height: 14px; }
    .tear span { position: relative; top: -10px; background: #F8FAFC; padding: 0 12px; font-size: 11px; font-weight: 700; color: #B45309; text-transform: uppercase; }
    .drink { background: #FFF; border: 2px solid #D97706; border-radius: 16px; overflow: hidden; }
    .drink-hdr { background: #FFFBEB; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #FDE68A; }
    .drink-title { font-size: 14px; font-weight: 800; color: #92400E; }
    .pill { padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: ${beverageRemaining > 0 ? '#DCFCE7' : '#FEE2E2'}; color: ${beverageRemaining > 0 ? '#166534' : '#991B1B'}; }
    .drink-body { padding: 14px 20px; display: flex; align-items: center; gap: 16px; }
    .drink-bar { flex: 1; text-align: center; }
    .drink-bar svg { max-width: 100%; height: 74px; }
    .drink-qr { width: 88px; text-align: center; flex-shrink: 0; }
    .drink-qr img { width: 82px; height: 82px; display: block; margin: 0 auto; }
    .terms { margin-top: 16px; background: #F1F5F9; border: 1px solid #E2E8F0; border-radius: 14px; padding: 16px 20px; }
    .terms h3 { margin: 0 0 10px; font-size: 13px; font-weight: 800; }
    .terms ul { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.65; color: #334155; }
    .terms li { margin-bottom: 4px; }
    @media print { body { background: #FFF; padding: 0; } .tear span { background: #FFF; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="ticket">
      <div class="hdr">
        <div class="logo"><img src="${logoSrc}" alt="Mơ Màng Show" /></div>
        <div>
          <h1 class="title">${esc(showTitle)}</h1>
          <div class="meta">📍 ${esc(venue)}</div>
          <div class="meta" style="color:#C2410C;font-weight:700;">🕒 ${esc(showTime ? `${showTime}, ` : '')}${esc(showDate)}</div>
        </div>
      </div>
      <div class="body">
        <div class="qr-col">
          <img src="${entryQrUrl}" alt="QR ${esc(ticket.ticketCode)}" />
          <div class="code">${esc(ticket.ticketCode)}</div>
        </div>
        <div class="rows">
          <div><span class="lbl">Loại vé:</span> <span class="val" style="color:${tierColor};">${esc(ticket.tier)}</span></div>
          <div><span class="lbl">Khu vực:</span> <span class="val">${esc(ticket.zoneLabel)}</span></div>
          <div><span class="lbl">Hàng:</span> <span class="val">${esc(row)}</span> &nbsp;|&nbsp; <span class="lbl">Ghế:</span> <span class="val">${esc(seat)}</span></div>
          <div><span class="lbl">Mã đơn hàng:</span> <span class="val" style="font-family:Consolas,monospace;">${esc(ticket.orderCode)}</span></div>
          <div class="buyer">Được đặt bởi <strong>${esc(ticket.customerName)}</strong></div>
        </div>
        <div class="poster">${posterSrc ? `<img src="${posterSrc}" alt="Poster" />` : ''}</div>
      </div>
      <div class="bar-band">
        <div class="bar-lbl">Mã vạch soát vé vào cửa (Code 128)</div>
        ${entryBarcodeSvg}
      </div>
    </div>

    ${
      hidePerTicketDrinkStub
        ? `<div style="margin-top:14px;background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:14px;padding:12px 16px;">
      <div style="font-size:12.5px;font-weight:800;color:#92400E;">☕ ${
        orderBeverageSummary
          ? `VÉ NƯỚC DÙNG CHUNG CẢ ĐƠN: ${esc(orderBeverageSummary.voucherCode)} (${String(orderBeverageSummary.totalQuantity).padStart(2, '0')} LY NƯỚC)`
          : 'VÉ NƯỚC ĐƯỢC CẤP RIÊNG 01 MÃ CHO TOÀN ĐƠN HÀNG'
      }</div>
      <div style="font-size:11.5px;color:#B45309;margin-top:4px;">Vé này chỉ quét 01 lần tại cổng Check-in. Quét mã Vé Nước riêng tại Quầy Nước (cafe.momangshow.vn).</div>
    </div>`
        : `<div class="tear"><span>✂ Cuống vé đồ uống — Quét mã vạch tại Quầy Bar</span></div>

    <div class="drink">
      <div class="drink-hdr">
        <div class="drink-title">☕ VÉ ĐỒ UỐNG MIỄN PHÍ — MƠ MÀNG BAR</div>
        <span class="pill">${beverageRemaining > 0 ? `Còn ${beverageRemaining}/${beverageTotal} đồ uống • Hợp lệ` : 'Đã đổi đồ uống'}</span>
      </div>
      <div class="drink-body">
        <div class="drink-bar">
          <div style="font-size:12px;color:#475569;margin-bottom:6px;">
            Ghế <strong>${esc(ticket.seatId)}</strong> (${esc(ticket.tier)}) • Đơn <strong>${esc(ticket.orderCode)}</strong> • Khách: <strong>${esc(ticket.customerName)}</strong>
          </div>
          ${drinkBarcodeSvg}
        </div>
        <div class="drink-qr">
          <img src="${drinkQrUrl}" alt="QR Vé Nước ${esc(beverageCode)}" />
          <div style="font-size:9.5px;font-weight:700;color:#92400E;margin-top:3px;">QR ĐỔI NƯỚC</div>
        </div>
      </div>
    </div>`
    }

    <div class="terms">
      <h3>ĐIỀU KHOẢN VÀ ĐIỀU KIỆN</h3>
      <ul>
        ${TICKET_TERMS.map((t) => `<li>${esc(t)}</li>`).join('')}
      </ul>
    </div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=860,height=980');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

/**
 * Official Ticketbox-style Mơ Màng Show E-Ticket Card:
 * 1. Main Entry Ticket (Brand Logo, Show Title, Venue, Time, Level-H QR, Seat/Row/Zone/Order, Poster + Standard Code 128 Barcode)
 * 2. Tear-off Dedicated Beverage Voucher ("Vé Nước") with its own scannable Code 128 Barcode (`DRK-{ticketCode}`) + Drink QR
 * 3. Terms & Conditions + 1-tap High-DPI PNG Download & Printable A4 PDF export
 */
export function MoMangETicketCard({
  ticket,
  showTitle,
  showDate,
  showTime = '20:00 – 22:30',
  venue = OFFICIAL_BRAND_INFO.address,
  posterImage,
  showTerms = true,
  compact = false,
  theme = 'dark',
  hidePerTicketDrinkStub = false,
  disableAutoPreRender = false,
  orderBeverageSummary = null,
}: MoMangETicketCardProps) {
  const isLightSurface = theme === 'light';
  const [entryQrUrl, setEntryQrUrl] = useState<string | null>(null);
  const [drinkQrUrl, setDrinkQrUrl] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'entry' | 'drink' | null>(null);
  const preparedTicketRef = useRef<PreparedJpegPhoto | null>(null);

  const beverageCode = useMemo(
    () => getTicketBeverageCode(ticket.ticketCode, ticket.beverageCode),
    [ticket.ticketCode, ticket.beverageCode]
  );
  const beverageTotal = ticket.beverageTotal ?? 1;
  const beverageRedeemed = ticket.beverageRedeemed ?? Math.max(0, beverageTotal - (ticket.beverageRemaining ?? beverageTotal));
  const beverageRemaining = ticket.beverageRemaining ?? Math.max(0, beverageTotal - beverageRedeemed);
  const { row, seat } = useMemo(() => parseSeatRowAndNumber(ticket.seatId), [ticket.seatId]);
  const tierColor = TIER_META[ticket.tier]?.color || '#EA580C';

  useEffect(() => {
    let active = true;
    const entryPromise = QRCode.toDataURL(ticket.qrPayload || ticket.ticketCode, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
    const drinkPromise = hidePerTicketDrinkStub
      ? Promise.resolve('')
      : QRCode.toDataURL(beverageCode, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#78350F', light: '#FFFFFF' },
        });
    void Promise.all([entryPromise, drinkPromise]).then(([eq, dq]) => {
      if (!active) return;
      setEntryQrUrl(eq);
      setDrinkQrUrl(dq);
    });
    return () => {
      active = false;
    };
  }, [ticket.qrPayload, ticket.ticketCode, beverageCode, hidePerTicketDrinkStub]);

  const buildTicketPhoto = useCallback(async (): Promise<PreparedJpegPhoto | null> => {
    if (!entryQrUrl) return null;
    const resolvedDrinkQr =
      drinkQrUrl ||
      (hidePerTicketDrinkStub
        ? ''
        : await QRCode.toDataURL(beverageCode, {
            width: 240,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: { dark: '#78350F', light: '#FFFFFF' },
          }));
    return buildOfficialTicketJpeg({
      ticket,
      showTitle,
      showDate,
      showTime,
      venue,
      posterImage,
      entryQrUrl,
      drinkQrUrl: resolvedDrinkQr,
      hidePerTicketDrinkStub,
      orderBeverageSummary,
    });
  }, [
    ticket,
    showTitle,
    showDate,
    showTime,
    venue,
    posterImage,
    entryQrUrl,
    drinkQrUrl,
    beverageCode,
    hidePerTicketDrinkStub,
    orderBeverageSummary,
  ]);

  // Pre-render ticket JPEG ahead of time ONLY for small orders (<= 4 tickets) so iOS Safari
  // never allocates 60× 1080×1160 canvas bitmaps simultaneously (~300MB RAM OOM on bulk orders!).
  useEffect(() => {
    let active = true;
    preparedTicketRef.current = null;
    if (disableAutoPreRender || !entryQrUrl || (!hidePerTicketDrinkStub && !drinkQrUrl)) return;
    void buildTicketPhoto()
      .then((photo) => {
        if (active && photo) {
          preparedTicketRef.current = photo;
        }
      })
      .catch(() => {
        // Fallback renders on click if pre-render fails
      });
    return () => {
      active = false;
    };
  }, [disableAutoPreRender, entryQrUrl, drinkQrUrl, hidePerTicketDrinkStub, buildTicketPhoto]);

  const handleDownloadPng = async () => {
    if (!entryQrUrl || (!hidePerTicketDrinkStub && !drinkQrUrl) || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const prepared = preparedTicketRef.current ?? (await buildTicketPhoto());
      if (!prepared) return;
      preparedTicketRef.current = prepared;
      const saved = await saveImageBlobToPhotos({
        blob: prepared.blob,
        dataUrl: prepared.dataUrl,
        file: prepared.file,
        fileName: `Ve-MoMang-${ticket.seatId}-${ticket.ticketCode}.jpg`,
        title: `Vé Mơ Màng Show — Ghế ${ticket.seatId}`,
        text: `Vé vào cổng Mơ Màng Show · Ghế ${ticket.seatId} (${ticket.ticketCode})`,
      });
      if (saved.method === 'preview') {
        setPreviewPhotoUrl(saved.dataUrl);
      } else if (saved.method === 'share') {
        setSaveFeedback('Chọn "Lưu hình ảnh" để lưu thẳng vé vào thư mục Ảnh');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      } else if (saved.method === 'download') {
        setSaveFeedback('Đã lưu ảnh vé (.jpg) về máy / Thư viện Ảnh');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      }
    } finally {
      setDownloadingPng(false);
    }
  };

  const handlePrintPdf = () => {
    if (!entryQrUrl || (!hidePerTicketDrinkStub && !drinkQrUrl)) return;
    openPrintableTicketPdf({
      ticket,
      showTitle,
      showDate,
      showTime,
      venue,
      posterImage,
      entryQrUrl,
      drinkQrUrl: drinkQrUrl || '',
      hidePerTicketDrinkStub,
      orderBeverageSummary,
    });
  };

  const copyCode = (val: string, kind: 'entry' | 'drink') => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(kind);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-3 text-left text-slate-900 select-text">
      {/* =====================================================================
          CARD 1: VÉ ĐIỆN TỬ VÀO CỬA (TICKETBOX LAYOUT + STANDARD CODE 128)
         ===================================================================== */}
      <div className="relative rounded-2xl bg-white border-2 border-[#EA580C] shadow-[0_12px_36px_rgba(0,0,0,0.22)] overflow-hidden">
        {/* Header Band */}
        <div className="bg-[#FFF7ED] px-3.5 sm:px-4 py-3 flex items-center gap-3">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white border border-[#FDBA74] shadow-sm flex items-center justify-center p-1.5 shrink-0">
            <img
              src={assetUrl('images/brand/logo-momang.png')}
              alt="Mơ Màng Show"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[13px] sm:text-[14.5px] font-extrabold text-slate-900 uppercase leading-snug line-clamp-2">
              {showTitle}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-600 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              <span className="truncate">{venue}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#C2410C]">
              <Clock className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              <span className="truncate">
                {showTime ? `${showTime}, ` : ''}
                {showDate}
              </span>
            </div>
          </div>
        </div>

        {/* Ticketbox Perforated Notch Divider */}
        <div className="relative h-0 border-t-[1.5px] border-dashed border-[#FDBA74]">
          <span
            aria-hidden="true"
            className={`absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full border-r-2 border-[#EA580C] ${
              isLightSurface ? 'bg-[#F8FAFC]' : 'bg-[#0A1018]'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full border-l-2 border-[#EA580C] ${
              isLightSurface ? 'bg-[#F8FAFC]' : 'bg-[#0A1018]'
            }`}
          />
        </div>

        {/* Ticket Body (QR + Structured Fields + Show Poster) */}
        <div
          className={`p-3.5 sm:p-4 grid gap-3.5 items-center ${
            compact
              ? 'grid-cols-1 sm:grid-cols-[124px_1fr_92px]'
              : 'grid-cols-1 sm:grid-cols-[136px_1fr_108px]'
          }`}
        >
          {/* Left: Entry QR + Code */}
          <div className="flex flex-col items-center sm:border-r sm:border-slate-200 sm:pr-3">
            <div className="relative inline-block p-1.5 rounded-xl bg-white border border-slate-200 shadow-sm">
              {entryQrUrl ? (
                <>
                  <img
                    src={entryQrUrl}
                    alt={`QR ${ticket.ticketCode}`}
                    className={compact ? 'w-24 h-24' : 'w-28 h-28'}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 m-auto w-6 h-6 rounded-full bg-[#EA580C] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white shadow"
                  >
                    M
                  </span>
                </>
              ) : (
                <div className="w-28 h-28 bg-slate-100 animate-pulse rounded" />
              )}
            </div>
            <div className="mt-1.5 font-mono text-[10px] font-bold text-slate-700 text-center break-all">
              {ticket.ticketCode}
            </div>
          </div>

          {/* Middle: Ticketbox-style Key-Value Details */}
          <div className="space-y-1 text-xs sm:text-[13px]">
            <div className="flex items-center flex-wrap gap-1.5">
              <span className="text-[#EA580C] font-semibold">Loại vé:</span>
              <span
                className="px-2 py-0.5 rounded-full text-white text-[11px] font-extrabold"
                style={{ backgroundColor: tierColor }}
              >
                {ticket.tier}
              </span>
              {ticket.status === 'checked_in' ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                  Đã vào cửa
                </span>
              ) : ticket.status === 'cancelled' ? (
                <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10.5px] font-bold">
                  Đã hủy
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10.5px] font-bold">
                  Hợp lệ
                </span>
              )}
            </div>
            <div>
              <span className="text-[#EA580C] font-semibold">Khu vực:</span>{' '}
              <strong className="text-slate-900">{formatDisplayZoneLabel(ticket.zoneLabel)}</strong>
              <div className="text-[10px] leading-snug text-slate-500 mt-0.5">
                {getSeatZoneInfo(ticket.seatId, ticket.tier).compactLine}
              </div>
            </div>
            <div>
              <span className="text-[#EA580C] font-semibold">Hàng:</span>{' '}
              <strong className="text-slate-900">{row}</strong>
              <span className="mx-1.5 text-slate-300">|</span>
              <span className="text-[#EA580C] font-semibold">Ghế:</span>{' '}
              <strong className="text-slate-900">{seat}</strong>
            </div>
            <div>
              <span className="text-[#EA580C] font-semibold">Mã đơn hàng:</span>{' '}
              <strong className="font-mono text-slate-900">{ticket.orderCode}</strong>
            </div>
            <div className="pt-1.5 mt-1.5 border-t border-slate-200 text-[11.5px] text-slate-600">
              Được đặt bởi <strong className="text-slate-800">{ticket.customerName}</strong>
            </div>
          </div>

          {/* Right: Show Poster Thumbnail */}
          <div className="hidden sm:block">
            <div className="w-full aspect-[3/4] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-sm">
              {posterImage ? (
                <img
                  src={assetUrl(posterImage)}
                  alt={showTitle}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-2 bg-gradient-to-br from-[#0F172A] to-[#1E293B]">
                  <img
                    src={assetUrl('images/brand/logo-momang.png')}
                    alt="Mơ Màng"
                    className="w-14 object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Standard 1D Entry Barcode Strip (Code 128) */}
        <div className="border-t border-dashed border-slate-200 bg-slate-50/70 px-3.5 sm:px-5 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            <span>Mã vạch soát vé vào cửa (Code 128)</span>
            <span className="font-mono text-slate-700 normal-case tracking-normal">{ticket.ticketCode}</span>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex flex-col items-center">
            <Code128BarcodeSvg value={ticket.ticketCode} height={compact ? 42 : 52} fgColor="#0F172A" />
            <div className="mt-1 font-mono text-[11px] font-bold tracking-[0.14em] text-slate-800">
              {ticket.ticketCode}
            </div>
          </div>
        </div>
      </div>

      {hidePerTicketDrinkStub ? (
        <div className="rounded-xl bg-amber-50 border border-amber-300/90 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] text-amber-950">
          <Coffee className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">
              {orderBeverageSummary
                ? `Vé nước dùng chung cho cả đơn (${String(orderBeverageSummary.totalQuantity).padStart(2, '0')} ly nước · Mã ${orderBeverageSummary.voucherCode})`
                : 'Vé nước được cấp riêng 01 mã duy nhất cho cả đơn hàng'}
            </div>
            <div className="text-[10.5px] text-amber-800 mt-0.5">
              Vé này chỉ quét <strong>01 lần tại cổng Check-in</strong>. Quét mã Vé Nước riêng tại{' '}
              <strong>Quầy Nước (cafe.momangshow.vn)</strong>.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* =====================================================================
              TEAR-OFF SCISSORS DIVIDER
             ===================================================================== */}
          <div className="relative flex items-center justify-center py-0.5">
            <div className="absolute inset-x-2 border-t-2 border-dashed border-amber-400/70" />
            <span
              className={`relative inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                isLightSurface
                  ? 'bg-amber-50 border border-amber-300 text-amber-800'
                  : 'bg-amber-500/20 border border-amber-400/50 text-[#F9DE91]'
              }`}
            >
              <Scissors className="w-3 h-3" /> Cuống Vé Nước • Nhân viên Quầy Bar quét Barcode
            </span>
          </div>

          {/* =====================================================================
              CARD 2: VÉ ĐỒ UỐNG (BEVERAGE VOUCHER WITH SCANNABLE CODE 128 BARCODE)
             ===================================================================== */}
          <div className="rounded-2xl bg-white border-2 border-[#D97706] shadow-[0_10px_28px_rgba(0,0,0,0.18)] overflow-hidden">
            <div className="bg-[#FFFBEB] px-3.5 sm:px-4 py-2.5 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#92400E] font-extrabold text-xs sm:text-[13px]">
                <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Coffee className="w-4 h-4" />
                </span>
                <div>
                  <div>VÉ ĐỒ UỐNG MIỄN PHÍ • MƠ MÀNG BAR</div>
                  <div className="text-[10.5px] font-medium text-amber-800/80">
                    Áp dụng 01 đồ uống tự chọn • Ghế {ticket.seatId} ({ticket.tier})
                  </div>
                </div>
              </div>

              {beverageRemaining > 0 ? (
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10.5px] font-extrabold">
                  Còn {beverageRemaining}/{beverageTotal} đồ uống • Hợp lệ
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[10.5px] font-extrabold">
                  Đã đổi đồ uống
                  {ticket.beverageRedeemedAt
                    ? ` (${new Date(ticket.beverageRedeemedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`
                    : ''}
                </span>
              )}
            </div>

            <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row items-center gap-3.5">
              {/* Drink Code 128 1D Barcode */}
              <div className="flex-1 w-full rounded-xl bg-[#FFFDF8] border border-amber-200/90 px-3 py-2.5 flex flex-col items-center">
                <div className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-800/80 mb-1.5">
                  <span>Barcode Vé Nước (Code 128)</span>
                  <span>Quét để trừ nước</span>
                </div>
                <Code128BarcodeSvg value={beverageCode} height={compact ? 42 : 52} fgColor="#78350F" />
                <div className="mt-1.5 font-mono text-[11.5px] font-extrabold tracking-[0.12em] text-[#78350F]">
                  {beverageCode}
                </div>
                {ticket.beverageRedeemedByName && beverageRemaining === 0 && (
                  <div className="mt-1 text-[10.5px] text-rose-700 font-medium">
                    Xác nhận bởi {ticket.beverageRedeemedByName} ({ticket.beverageStation || 'Quầy Bar'})
                  </div>
                )}
              </div>

              {/* Mini Drink QR for Mobile Camera Backup */}
              {drinkQrUrl && (
                <div className="shrink-0 flex flex-col items-center p-2 rounded-xl bg-white border border-amber-200">
                  <img src={drinkQrUrl} alt={`QR Vé nước ${beverageCode}`} className="w-20 h-20" />
                  <span className="mt-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#92400E]">
                    QR Đổi Nước
                  </span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* =====================================================================
          CARD 3: ĐIỀU KHOẢN VÀ ĐIỀU KIỆN (MATCHING TICKETBOX B20.PDF)
         ===================================================================== */}
      {showTerms && (
        <div className="rounded-xl bg-[#F1F5F9] border border-slate-200 p-3.5 space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
            Điều khoản và điều kiện
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed text-slate-700">
            {TICKET_TERMS.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
        </div>
      )}

      {/* =====================================================================
          ACTION TOOLBAR (PNG / PRINT PDF / COPY CODES / SERVER PDF-K80)
         ===================================================================== */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          disabled={downloadingPng || !entryQrUrl}
          onClick={() => void handleDownloadPng()}
          className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-[#E8B951] hover:bg-[#F2C864] text-[#141008] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          {downloadingPng ? 'Đang xuất ảnh...' : 'Lưu ảnh vé vào Ảnh'}
        </button>

        <button
          type="button"
          disabled={!entryQrUrl}
          onClick={handlePrintPdf}
          className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
            isLightSurface
              ? 'bg-slate-900 hover:bg-slate-800 text-white'
              : 'bg-white/12 hover:bg-white/20 border border-white/20 text-white'
          }`}
        >
          <Printer className="w-3.5 h-3.5 text-[#F9DE91]" /> In / Lưu PDF
        </button>

        <button
          type="button"
          onClick={() => copyCode(ticket.ticketCode, 'entry')}
          className={`py-2 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
            isLightSurface
              ? 'bg-white hover:bg-slate-100 border border-slate-300 text-slate-800'
              : 'bg-white/10 hover:bg-white/18 border border-white/15 text-white'
          }`}
          title="Sao chép mã vé vào cửa"
        >
          {copiedKey === 'entry' ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className={`w-3.5 h-3.5 ${isLightSurface ? 'text-slate-600' : 'text-[#F9DE91]'}`} />
          )}
          <span>{copiedKey === 'entry' ? 'Đã copy' : 'Mã vé'}</span>
        </button>

        {!hidePerTicketDrinkStub && (
          <button
            type="button"
            onClick={() => copyCode(beverageCode, 'drink')}
            className={`py-2 px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
              isLightSurface
                ? 'bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900'
                : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[#F9DE91]'
            }`}
            title="Sao chép mã Barcode vé nước để quét tại Quầy Bar"
          >
            {copiedKey === 'drink' ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Coffee className="w-3.5 h-3.5" />
            )}
            <span>{copiedKey === 'drink' ? 'Đã copy' : 'Mã vé nước'}</span>
          </button>
        )}

        {ticket.pdfUrl && (
          <a
            href={ticket.pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-[#F9DE91] inline-flex items-center gap-1"
            title="Tải PDF gốc từ máy chủ"
          >
            <FileText className="w-3.5 h-3.5" /> PDF Server
          </a>
        )}
        {ticket.k80Url && (
          <a
            href={ticket.k80Url}
            target="_blank"
            rel="noreferrer"
            className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white/85 inline-flex items-center gap-1"
            title="Bản in nhiệt K80"
          >
            <Printer className="w-3.5 h-3.5" /> K80
          </a>
        )}
      </div>

      {saveFeedback && (
        <p className={`text-[11px] font-semibold ${isLightSurface ? 'text-emerald-700' : 'text-emerald-300'}`}>
          {saveFeedback}
        </p>
      )}

      {previewPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-4 text-center text-slate-900 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Lưu ảnh vé vào Thư viện Ảnh</span>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] font-semibold text-amber-900">
              Nhấn giữ trực tiếp vào ảnh vé bên dưới → chọn <strong>&quot;Lưu vào Ảnh&quot;</strong>.
            </div>
            <img
              src={previewPhotoUrl}
              alt={`Ảnh vé ghế ${ticket.seatId}`}
              className="mx-auto max-h-[62dvh] w-auto rounded-xl border border-slate-200 shadow-sm"
            />
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Builds a high-DPI JPEG image of the single order-level Beverage Voucher showing exact cup count. */
async function buildOrderBeverageVoucherJpeg(params: {
  voucher: OrderBeverageVoucher;
  showTitle: string;
  showDate: string;
  showTime: string;
  customerName: string;
  venue: string;
  qrUrl: string;
}): Promise<PreparedJpegPhoto> {
  const { voucher, showTitle, showDate, showTime, customerName, venue, qrUrl } = params;
  const W = 1080;
  const H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#FFFBEB';
  ctx.fillRect(0, 0, W, H);

  const pad = 44;
  const cardW = W - pad * 2;
  const cardH = H - pad * 2;

  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Warm amber header banner
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(pad, pad, cardW, 138);
  ctx.restore();

  drawRoundedRect(ctx, pad, pad, cardW, cardH, 28);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4;
  ctx.stroke();

  const [logoImg, qrImg] = await Promise.all([
    loadImageSafe(assetUrl('images/brand/logo-momang.png')),
    loadImageSafe(qrUrl),
  ]);

  if (logoImg) {
    drawRoundedRect(ctx, pad + 26, pad + 20, 96, 96, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    const ratio = Math.min(84 / logoImg.width, 84 / logoImg.height);
    const dw = logoImg.width * ratio;
    const dh = logoImg.height * ratio;
    ctx.drawImage(logoImg, pad + 26 + (96 - dw) / 2, pad + 20 + (96 - dh) / 2, dw, dh);
  }

  ctx.fillStyle = '#92400E';
  ctx.font = '900 28px Inter, Arial, sans-serif';
  ctx.fillText('VÉ NƯỚC TỔNG — QUẦY NƯỚC MƠ MÀNG', pad + 144, pad + 60, cardW - 180);
  ctx.fillStyle = '#B45309';
  ctx.font = '700 18px Inter, Arial, sans-serif';
  ctx.fillText(`Đơn hàng: ${voucher.orderNumber}  •  Khách: ${customerName}`, pad + 144, pad + 94, cardW - 180);
  ctx.fillStyle = '#475569';
  ctx.font = '600 16px Inter, Arial, sans-serif';
  ctx.fillText(`${showTitle}  •  ${showTime ? `${showTime}, ` : ''}${showDate}`, pad + 144, pad + 122, cardW - 180);

  // Giant Cup Count Box
  const heroY = pad + 164;
  const heroH = 190;
  drawRoundedRect(ctx, pad + 28, heroY, cardW - 56, heroH, 22);
  ctx.fillStyle = '#FFFBEB';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.stroke();

  const paddedCount = String(voucher.totalQuantity).padStart(2, '0');
  ctx.fillStyle = '#B45309';
  ctx.font = '800 18px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TỔNG SỐ LY NƯỚC ĐƯỢC ĐỔI (QUÉT 01 LẦN DUY NHẤT)', W / 2, heroY + 38);

  ctx.fillStyle = '#92400E';
  ctx.font = '900 84px Inter, Arial, sans-serif';
  ctx.fillText(`${paddedCount} LY NƯỚC`, W / 2, heroY + 126);

  const seatsPreview =
    voucher.seatCodes.length > 0
      ? `Áp dụng cho ${voucher.seatCount} ghế: ${voucher.seatCodes.slice(0, 14).join(', ')}${voucher.seatCodes.length > 14 ? ` (+${voucher.seatCodes.length - 14} ghế)` : ''}`
      : `Áp dụng cho toàn bộ đơn hàng ${voucher.orderNumber}`;
  ctx.fillStyle = '#475569';
  ctx.font = '600 17px Inter, Arial, sans-serif';
  ctx.fillText(seatsPreview, W / 2, heroY + 166, cardW - 96);
  ctx.textAlign = 'left';

  // Middle: Barcode + QR
  const codeY = heroY + heroH + 34;
  const qrSize = 230;
  const qrX = pad + cardW - qrSize - 36;
  const barX = pad + 32;
  const barW = qrX - barX - 30;

  ctx.fillStyle = '#78350F';
  ctx.font = '800 16px Inter, Arial, sans-serif';
  ctx.fillText('MÃ VẠCH VÉ NƯỚC (CODE 128 — QUÉT 01 LẦN)', barX, codeY + 20);
  drawCode128OnCanvas(ctx, voucher.voucherCode, barX, codeY + 36, barW, 138, {
    fgColor: '#78350F',
    bgColor: '#FFFFFF',
  });
  ctx.fillStyle = '#78350F';
  ctx.font = '800 22px Consolas, ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(voucher.voucherCode, barX + barW / 2, codeY + 206);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px Inter, Arial, sans-serif';
  ctx.fillText(venue, barX + barW / 2, codeY + 236, barW);
  ctx.textAlign = 'left';

  if (qrImg) {
    drawRoundedRect(ctx, qrX - 8, codeY - 4, qrSize + 16, qrSize + 44, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.drawImage(qrImg, qrX, codeY + 4, qrSize, qrSize);
    ctx.fillStyle = '#92400E';
    ctx.font = '800 14px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QR QUẦY NƯỚC', qrX + qrSize / 2, codeY + qrSize + 28);
    ctx.textAlign = 'left';
  }

  // Strict Warning Banner at bottom
  const warnY = codeY + 276;
  drawRoundedRect(ctx, pad + 28, warnY, cardW - 56, 98, 16);
  ctx.fillStyle = '#FEF2F2';
  ctx.fill();
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#991B1B';
  ctx.font = '900 19px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KHÔNG QUÉT TẠI CỔNG CHECK-IN VÀO CỬA!', W / 2, warnY + 38);
  ctx.fillStyle = '#B91C1C';
  ctx.font = '600 16px Inter, Arial, sans-serif';
  ctx.fillText(
    'Mã này chỉ dành cho nhân viên Quầy Nước (cafe.momangshow.vn) quét 01 lần duy nhất để giao đủ đồ uống.',
    W / 2,
    warnY + 72,
    cardW - 92
  );
  ctx.textAlign = 'left';

  return canvasToJpegBlob(
    canvas,
    0.95,
    `Ve-Nuoc-${voucher.orderNumber}-${voucher.totalQuantity}ly.jpg`
  );
}

/**
 * Single Order-Level Beverage Voucher Card ("01 mã nước duy nhất cho cả đơn hàng").
 * Clearly prints exact cup count (e.g. "02 LY NƯỚC", "20 LY NƯỚC"), 1-time scan badge,
 * Code 128 barcode + QR code, and strict notice that it CANNOT be scanned at gate check-in.
 */
export function OrderBeverageVoucherCard({
  voucher,
  showTitle,
  showDate,
  showTime = '20:00 – 22:30',
  customerName,
  venue = OFFICIAL_BRAND_INFO.address,
  theme = 'dark',
  compact = false,
}: OrderBeverageVoucherCardProps) {
  const isLightSurface = theme === 'light';
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const preparedVoucherRef = useRef<PreparedJpegPhoto | null>(null);

  const qrPayload = voucher.scanToken || voucher.voucherCode;
  const paddedDrinks = String(voucher.totalQuantity).padStart(2, '0');
  const isRedeemed = voucher.status === 'REDEEMED' || voucher.remainingQuantity <= 0;
  const isCancelled = voucher.status === 'CANCELLED' || voucher.status === 'REFUNDED' || voucher.status === 'VOID';

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(qrPayload, {
      width: 300,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#78350F', light: '#FFFFFF' },
    }).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const buildVoucherPhoto = useCallback(async (): Promise<PreparedJpegPhoto | null> => {
    if (!qrUrl) return null;
    return buildOrderBeverageVoucherJpeg({
      voucher,
      showTitle,
      showDate,
      showTime,
      customerName,
      venue,
      qrUrl,
    });
  }, [voucher, showTitle, showDate, showTime, customerName, venue, qrUrl]);

  // Pre-render beverage voucher JPEG ahead of time for instant iOS Save-to-Photos Share Sheet
  useEffect(() => {
    let active = true;
    preparedVoucherRef.current = null;
    if (!qrUrl) return;
    void buildVoucherPhoto()
      .then((photo) => {
        if (active && photo) {
          preparedVoucherRef.current = photo;
        }
      })
      .catch(() => {
        // Fallback renders on click
      });
    return () => {
      active = false;
    };
  }, [qrUrl, buildVoucherPhoto]);

  const handleDownloadPng = async () => {
    if (!qrUrl || downloading) return;
    setDownloading(true);
    try {
      const prepared = preparedVoucherRef.current ?? (await buildVoucherPhoto());
      if (!prepared) return;
      preparedVoucherRef.current = prepared;
      const saved = await saveImageBlobToPhotos({
        blob: prepared.blob,
        dataUrl: prepared.dataUrl,
        file: prepared.file,
        fileName: `Ve-Nuoc-${voucher.orderNumber}-${voucher.totalQuantity}ly.jpg`,
        title: `Vé Nước Mơ Màng Show (${voucher.totalQuantity} ly)`,
        text: `Mã Vé Nước đơn ${voucher.orderNumber} (${voucher.totalQuantity} ly — quét 01 lần tại Quầy Nước)`,
      });
      if (saved.method === 'preview') {
        setPreviewPhotoUrl(saved.dataUrl);
      } else if (saved.method === 'share') {
        setSaveFeedback('Chọn "Lưu hình ảnh" để lưu thẳng Vé Nước vào thư mục Ảnh');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      } else if (saved.method === 'download') {
        setSaveFeedback('Đã lưu ảnh Vé Nước (.jpg) về máy / Thư viện Ảnh');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = () => {
    void navigator.clipboard?.writeText(voucher.voucherCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-2.5 text-left text-slate-900 select-text">
      <div className="rounded-2xl bg-white border-2 border-[#D97706] shadow-[0_14px_38px_rgba(217,119,6,0.25)] overflow-hidden">
        {/* Amber Header */}
        <div className="bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFFBEB] px-4 py-3 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Coffee className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black uppercase tracking-wide text-[#92400E] truncate">
                VÉ NƯỚC TỔNG — DÙNG CHUNG CẢ ĐƠN
              </div>
              <div className="text-[11px] font-semibold text-amber-800/85 truncate">
                Đơn <span className="font-mono font-bold">{voucher.orderNumber}</span> • 01 mã duy nhất • Quét 01 lần
              </div>
            </div>
          </div>

          {isCancelled ? (
            <span className="px-2.5 py-1 rounded-full bg-red-100 border border-red-300 text-red-800 text-[11px] font-extrabold">
              Đã hủy / vô hiệu
            </span>
          ) : isRedeemed ? (
            <span className="px-2.5 py-1 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-extrabold">
              Đã đổi đủ {voucher.redeemedQuantity} ly nước
              {voucher.redeemedAt
                ? ` (${new Date(voucher.redeemedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`
                : ''}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold">
              Chưa đổi • Hợp lệ 01 lần
            </span>
          )}
        </div>

        {/* GIANT CUP COUNT HERO */}
        <div className="px-4 pt-4 pb-3">
          <div className="rounded-2xl bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7]/70 border-2 border-amber-400/80 px-4 py-3.5 text-center">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-amber-800">
              Số lượng đồ uống in trên vé
            </div>
            <div className="mt-0.5 text-3xl sm:text-4xl font-black tracking-tight text-[#92400E]">
              {paddedDrinks} LY NƯỚC
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-700">
              Áp dụng cho <strong>{voucher.seatCount} ghế</strong>:{' '}
              <span className="font-mono font-bold text-[#92400E]">
                {voucher.seatCodes.slice(0, 12).join(', ')}
                {voucher.seatCodes.length > 12 ? ` (+${voucher.seatCodes.length - 12} ghế)` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Barcode + QR */}
        <div className="px-4 pb-3.5 flex flex-col sm:flex-row items-center gap-3.5">
          <div className="flex-1 w-full rounded-xl bg-[#FFFDF8] border border-amber-200 px-3 py-2.5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-800/80 mb-1.5">
              <span>Barcode Vé Nước (Code 128)</span>
              <span>Quầy nước cafe.momangshow.vn</span>
            </div>
            <Code128BarcodeSvg
              value={voucher.voucherCode}
              height={compact ? 46 : 56}
              fgColor="#78350F"
            />
            <div className="mt-1.5 font-mono text-xs sm:text-[13px] font-black tracking-[0.12em] text-[#78350F]">
              {voucher.voucherCode}
            </div>
          </div>

          {qrUrl && (
            <div className="shrink-0 flex flex-col items-center p-2 rounded-xl bg-white border border-amber-200 shadow-xs">
              <img
                src={qrUrl}
                alt={`QR Vé nước ${voucher.voucherCode}`}
                className={compact ? 'w-24 h-24' : 'w-28 h-28'}
              />
              <span className="mt-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#92400E]">
                QR Quầy Nước
              </span>
            </div>
          )}
        </div>

        {/* Strict Separation Warning */}
        <div className="mx-4 mb-3.5 rounded-xl bg-red-50 border border-red-300/90 px-3 py-2 flex items-start gap-2 text-[11px] text-red-900">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>
            <strong>KHÔNG quét tại cổng Check-in!</strong> Mã vé nước này chỉ do nhân viên Quầy Nước quét{' '}
            <strong>01 lần duy nhất</strong> tại <strong>cafe.momangshow.vn</strong> để nhận đủ{' '}
            <strong>{voucher.totalQuantity} ly nước</strong>.
          </span>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={downloading || !qrUrl}
          onClick={() => void handleDownloadPng()}
          className="flex-1 min-w-[150px] py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1C1206] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          {downloading ? 'Đang xuất ảnh...' : `Lưu ảnh Vé Nước (${voucher.totalQuantity} ly)`}
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className={`py-2 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
            isLightSurface
              ? 'bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900'
              : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-[#F9DE91]'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Đã copy mã' : 'Copy mã nước'}</span>
        </button>

        {voucher.pdfUrl && (
          <a
            href={voucher.pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-[#F9DE91] inline-flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" /> PDF Vé Nước
          </a>
        )}
        {voucher.k80Url && (
          <a
            href={voucher.k80Url}
            target="_blank"
            rel="noreferrer"
            className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white/85 inline-flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5" /> In K80 Nước
          </a>
        )}
      </div>

      {saveFeedback && (
        <p className={`text-[11px] font-semibold ${isLightSurface ? 'text-emerald-700' : 'text-emerald-300'}`}>
          {saveFeedback}
        </p>
      )}

      {previewPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-4 text-center text-slate-900 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Lưu ảnh Vé Nước vào Thư viện Ảnh</span>
              <button
                type="button"
                onClick={() => setPreviewPhotoUrl(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] font-semibold text-amber-900">
              Nhấn giữ trực tiếp vào ảnh Vé Nước bên dưới → chọn <strong>&quot;Lưu vào Ảnh&quot;</strong>.
            </div>
            <img
              src={previewPhotoUrl}
              alt={`Ảnh Vé Nước ${voucher.voucherCode}`}
              className="mx-auto max-h-[62dvh] w-auto rounded-xl border border-slate-200 shadow-sm"
            />
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
