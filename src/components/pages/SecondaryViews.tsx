import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Calendar,
  Clock,
  Coffee,
  Compass,
  Download,
  Eye,
  FileText,
  Info,
  Mail,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { SmartPosterImage } from '@/components/ui/SmartPosterImage';
import { ALL_SEATS, SEAT_GROUPS } from '@/data/seatsData';
import { OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { MoMangETicketCard, OrderBeverageVoucherCard } from '@/features/tickets/MoMangETicketCard';
import { isHuyBackendActive, lookupOrderApi, resendOrderTicketsApi } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import { getOrderBeverageCode, getTicketBeverageCode } from '@/utils/code128';
import { getShowActiveTiers, getShowTierColor } from '@/utils/seatPricing';
import { filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
import {
  extractShowMonths,
  filterShowsByCriteria,
  type ShowCategoryFilter,
} from '@/utils/showFilter';
import type { BookingOrder, IssuedTicket, OrderBeverageVoucher, ShowEvent } from '@/types/venue';

function MiniTicketQr({
  ticket,
  hasOrderBeverageVoucher,
  onOpenFullTicket,
}: {
  ticket: IssuedTicket;
  hasOrderBeverageVoucher: boolean;
  onOpenFullTicket: (t: IssuedTicket) => void;
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [pngFailed, setPngFailed] = useState(false);

  useEffect(() => {
    void QRCode.toDataURL(ticket.qrPayload, { width: 160, margin: 1 }).then(setQrUrl);
  }, [ticket.qrPayload]);

  const hasHuyDownloads = Boolean(ticket.pdfUrl || ticket.pngUrl || ticket.k80Url);
  const beverageCode = getTicketBeverageCode(ticket.ticketCode, ticket.beverageCode);
  const beverageTotal = ticket.beverageTotal ?? 1;
  const beverageRemaining = ticket.beverageRemaining ?? Math.max(0, beverageTotal - (ticket.beverageRedeemed ?? 0));

  return (
    <div className="rounded-xl p-2.5 bg-black/35 border border-white/10 flex items-center gap-3">
      {ticket.pngUrl && !pngFailed ? (
        <div className="p-1 rounded-lg bg-white shrink-0">
          <img
            src={ticket.pngUrl}
            alt={ticket.ticketCode}
            onError={() => setPngFailed(true)}
            className="w-20 h-20 object-contain"
          />
        </div>
      ) : qrUrl ? (
        <div className="p-1.5 rounded-lg bg-white shrink-0">
          <img src={qrUrl} alt={ticket.ticketCode} className="w-20 h-20" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1 text-xs space-y-1">
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="font-bold text-white">Ghế {ticket.seatId}</span>
          <span
            className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold text-white"
            style={{ backgroundColor: TIER_META[ticket.tier].color }}
          >
            {ticket.tier}
          </span>
          {ticket.status === 'checked_in' && (
            <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/20 text-emerald-300">
              Đã check-in
            </span>
          )}
          {ticket.status === 'cancelled' && (
            <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-red-500/20 text-red-300">
              Đã hủy
            </span>
          )}
        </div>
        <div className="text-[10.5px] text-white/60 flex items-center flex-wrap gap-2">
          <span>Khu {ticket.zoneLabel}</span>
          {hasOrderBeverageVoucher ? (
            <span className="text-sky-300/90 font-semibold">Vé vào cổng (quét 01 lần)</span>
          ) : (
            <span
              className={`inline-flex items-center gap-0.5 font-semibold ${
                beverageRemaining > 0 ? 'text-[#F9DE91]' : 'text-rose-300'
              }`}
            >
              <Coffee className="w-3 h-3" />{' '}
              {beverageRemaining > 0 ? `${beverageRemaining}/${beverageTotal} đồ uống` : 'Đã đổi nước'}
            </span>
          )}
        </div>
        <div className="font-mono text-[10px] text-[#F9DE91] truncate">{ticket.ticketCode}</div>
        {!hasOrderBeverageVoucher && (
          <div className="font-mono text-[9.5px] text-amber-300/80 truncate">Vé nước: {beverageCode}</div>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[10.5px]">
          <button
            type="button"
            onClick={() => onOpenFullTicket(ticket)}
            className="px-2 py-0.5 rounded-md bg-[#E8B951]/20 hover:bg-[#E8B951]/35 border border-[#E8B951]/45 text-[#F9DE91] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="w-3 h-3" /> {hasOrderBeverageVoucher ? 'Xem vé cổng' : 'Xem vé & Barcode'}
          </button>
          {hasHuyDownloads ? (
            <>
              {ticket.pdfUrl && (
                <a
                  href={ticket.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#F9DE91] hover:underline font-semibold"
                >
                  <FileText className="w-3 h-3" /> PDF
                </a>
              )}
              {ticket.pngUrl && (
                <a
                  href={ticket.pngUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={`Ve-MoMang-${ticket.seatId}-${ticket.ticketCode}.png`}
                  className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                >
                  <Download className="w-3 h-3" /> PNG
                </a>
              )}
              {ticket.k80Url && (
                <a
                  href={ticket.k80Url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-white/75 hover:underline"
                >
                  <Printer className="w-3 h-3" /> K80
                </a>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TicketOrderCard({
  order,
  show,
  onOpenFullTicket,
  onOpenBeverageVoucher,
}: {
  order: BookingOrder;
  show?: ShowEvent;
  onOpenFullTicket: (payload: {
    ticket: IssuedTicket;
    showTitle: string;
    showDate: string;
    showTime: string;
    venue?: string;
    posterImage?: string;
    orderBeverageSummary?: { voucherCode: string; totalQuantity: number; seatCount: number } | null;
  }) => void;
  onOpenBeverageVoucher: (payload: {
    voucher: OrderBeverageVoucher;
    showTitle: string;
    showDate: string;
    showTime: string;
    customerName: string;
    venue?: string;
  }) => void;
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const tickets = order.tickets && order.tickets.length > 0 ? order.tickets : null;
  const beverageVoucher: OrderBeverageVoucher | null = useMemo(() => {
    if (order.beverageVoucher) return order.beverageVoucher;
    if (!tickets || tickets.length === 0) return null;
    const active = tickets.filter((t) => t.status !== 'cancelled');
    const totalDrinks = active.reduce((s, t) => s + (t.beverageTotal ?? 1), 0);
    if (totalDrinks <= 0) return null;
    const remainingDrinks = active.reduce((s, t) => s + (t.beverageRemaining ?? 1), 0);
    return {
      orderNumber: order.orderCode,
      voucherCode: getOrderBeverageCode(order.orderCode),
      scanToken: null,
      totalQuantity: totalDrinks,
      redeemedQuantity: Math.max(0, totalDrinks - remainingDrinks),
      remainingQuantity: remainingDrinks,
      status: remainingDrinks <= 0 ? 'REDEEMED' : 'ACTIVE',
      redeemedAt: null,
      redeemedCounter: null,
      seatCount: active.length,
      seatCodes: active.map((t) => t.seatId),
      pdfUrl: null,
      k80Url: null,
    };
  }, [order.beverageVoucher, order.orderCode, tickets]);

  useEffect(() => {
    if (tickets) return;
    void QRCode.toDataURL(order.qrPayload, { width: 140, margin: 1 }).then(setQrUrl);
  }, [order.qrPayload, tickets]);

  const handleResend = async () => {
    setResending(true);
    setResendMsg(null);
    const res = await resendOrderTicketsApi(order.orderCode, {
      lookupToken: order.lookupToken || order.viewToken,
      phoneOrEmail: order.customerEmail || order.customerPhone || undefined,
    });
    setResending(false);
    setResendMsg(res.ok ? res.message || 'Đã gửi lại email vé điện tử.' : res.error || 'Không thể gửi lại email.');
  };

  return (
    <div className="rounded-2xl p-4 bg-[#0D1521] border border-[#E8B951]/35 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-mono font-bold text-[#F9DE91] text-sm">{order.orderCode}</span>
          <div className="text-sm font-bold text-white mt-0.5">{order.showTitle}</div>
          <div className="text-[#A1A8B3]">
            {order.showDateLabel} • {order.showTimeLabel}
          </div>
        </div>
        <div className="text-right">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
            {order.isDemoOrder ? 'Vé Demo Hợp Lệ' : 'Đã thanh toán PayOS'}
          </span>
          <div className="font-bold text-[#F9DE91] text-sm mt-1">
            {order.total.toLocaleString('vi-VN')}đ
          </div>
        </div>
      </div>

      {/* Single Order-Level Beverage Voucher Strip */}
      {beverageVoucher && beverageVoucher.totalQuantity > 0 && (
        <div className="rounded-xl p-3 bg-amber-500/12 border border-amber-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-amber-500 text-[#1C1206] flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4" />
            </span>
            <div className="min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-[#F9DE91]">
                  VÉ NƯỚC TỔNG: {String(beverageVoucher.totalQuantity).padStart(2, '0')} LY NƯỚC
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    beverageVoucher.remainingQuantity > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {beverageVoucher.remainingQuantity > 0 ? 'Chưa đổi (01 lần)' : 'Đã đổi đủ nước'}
                </span>
              </div>
              <div className="text-[11px] text-amber-200/85 mt-0.5">
                Mã <strong className="font-mono text-white">{beverageVoucher.voucherCode}</strong> • Quét riêng tại Quầy Nước (<code>cafe.momangshow.vn</code>)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenBeverageVoucher({
                  voucher: beverageVoucher,
                  showTitle: order.showTitle,
                  showDate: order.showDateLabel,
                  showTime: order.showTimeLabel,
                  customerName: order.customerName,
                  venue: show?.venue,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#1C1206] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> Mở mã Vé Nước ({beverageVoucher.totalQuantity} ly)
            </button>
            {beverageVoucher.pdfUrl && (
              <a
                href={beverageVoucher.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F9DE91] text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <FileText className="w-3 h-3" /> PDF
              </a>
            )}
          </div>
        </div>
      )}

      {tickets ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {tickets.map((t) => (
            <MiniTicketQr
              key={t.ticketCode}
              ticket={t}
              hasOrderBeverageVoucher={Boolean(beverageVoucher)}
              onOpenFullTicket={(selectedTicket) =>
                onOpenFullTicket({
                  ticket: selectedTicket,
                  showTitle: order.showTitle,
                  showDate: order.showDateLabel,
                  showTime: order.showTimeLabel,
                  venue: show?.venue,
                  posterImage: show?.posterImage,
                  orderBeverageSummary: beverageVoucher
                    ? {
                        voucherCode: beverageVoucher.voucherCode,
                        totalQuantity: beverageVoucher.totalQuantity,
                        seatCount: beverageVoucher.seatCount,
                      }
                    : null,
                })
              }
            />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {qrUrl && (
            <div className="p-2 rounded-xl bg-white shrink-0">
              <img src={qrUrl} alt={order.orderCode} className="w-24 h-24" />
            </div>
          )}
          <div className="text-xs text-[#E5E7EB]">
            Ghế: <strong className="text-[#F9DE91]">{order.seatIds.join(', ')}</strong>
          </div>
        </div>
      )}

      {(order.orderA4DownloadUrl || order.backendSource === 'huy') && (
        <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {order.orderA4DownloadUrl && (
              <a
                href={order.orderA4DownloadUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-[#E8B951]/18 hover:bg-[#E8B951]/28 border border-[#E8B951]/45 text-[#F9DE91] font-semibold inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> Tải trọn bộ A4 (PDF)
              </a>
            )}
            {order.backendSource === 'huy' && (
              <button
                type="button"
                disabled={resending}
                onClick={() => void handleResend()}
                className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {resending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 text-[#F9DE91]" />}
                {resending ? 'Đang gửi...' : 'Gửi lại Email vé'}
              </button>
            )}
          </div>
          {resendMsg && <span className="text-[11px] text-emerald-300">{resendMsg}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * Overlay Panels for Trang chủ / Lịch diễn (5 official momangshow.vn shows + posters!)
 * / Vé của tôi / Giới thiệu (official gallery & venue policies).
 */
export function SecondaryViews() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const orders = useVenueStore((s) => s.orders);
  const mergeLookupOrder = useVenueStore((s) => s.mergeLookupOrder);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);

  const [lookupOrderCode, setLookupOrderCode] = useState('');
  const [lookupContact, setLookupContact] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupFeedback, setLookupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [previewTicketModal, setPreviewTicketModal] = useState<{
    ticket: IssuedTicket;
    showTitle: string;
    showDate: string;
    showTime: string;
    venue?: string;
    posterImage?: string;
    isSample?: boolean;
    orderBeverageSummary?: { voucherCode: string; totalQuantity: number; seatCount: number } | null;
  } | null>(null);
  const [previewBeverageModal, setPreviewBeverageModal] = useState<{
    voucher: OrderBeverageVoucher;
    showTitle: string;
    showDate: string;
    showTime: string;
    customerName: string;
    venue?: string;
  } | null>(null);
  const [showQuery, setShowQuery] = useState('');
  const [showCategory, setShowCategory] = useState<ShowCategoryFilter>('ALL');
  const [showMonthKey, setShowMonthKey] = useState<string>('ALL');
  const visibleShows = useMemo(() => filterVisiblePublicShows(shows), [shows]);
  const showMonths = useMemo(() => extractShowMonths(visibleShows), [visibleShows]);
  const specialCount = useMemo(
    () => visibleShows.filter((sh) => sh.showType === 'SPECIAL').length,
    [visibleShows],
  );
  const filteredShows = useMemo(
    () =>
      filterShowsByCriteria(visibleShows, {
        query: showQuery,
        category: showCategory,
        monthKey: showMonthKey,
      }),
    [visibleShows, showQuery, showCategory, showMonthKey],
  );
  const hasShowFilter =
    showQuery.trim().length > 0 ||
    showCategory !== 'ALL' ||
    showMonthKey !== 'ALL';
  const resetShowFilters = () => {
    setShowQuery('');
    setShowCategory('ALL');
    setShowMonthKey('ALL');
  };

  const openSampleTicketPreview = () => {
    const sampleShow =
      shows.find((s) => s.id === selectedShowId) ?? visibleShows[0] ?? shows[0];
    const sampleTicketCode = 'TKT-MM27-A110-8F4K9';
    const sampleOrderCode = 'MM27-791868';
    const sampleTicket: IssuedTicket = {
      ticketCode: sampleTicketCode,
      beverageCode: getTicketBeverageCode(sampleTicketCode),
      orderCode: sampleOrderCode,
      showId: sampleShow?.id || 'demo-show',
      seatId: 'A1-10',
      zoneLabel: 'A1 (Chính diện sân khấu)',
      tier: 'VVIP',
      price: sampleShow?.tierPrices.VVIP ?? 1350000,
      beverageTotal: 1,
      beverageRedeemed: 0,
      beverageRemaining: 1,
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0912345678',
      customerEmail: 'khachhang@momangshow.vn',
      qrPayload: JSON.stringify({
        v: 1,
        t: sampleTicketCode,
        o: sampleOrderCode,
        s: sampleShow?.id || 'demo-show',
        st: 'A1-10',
        sig: 'sample-preview',
      }),
      qrSignature: 'sample-preview',
      status: 'valid',
      checkedInAt: null,
      checkedInByName: null,
      checkedInDevice: null,
      gateName: null,
      createdAt: new Date().toISOString(),
    };
    setPreviewTicketModal({
      ticket: sampleTicket,
      showTitle: sampleShow?.title || '01.01.2027 - KHẮC VIỆT + NAM EM',
      showDate: sampleShow?.dateLabel || 'Thứ Sáu, 01/01/2027',
      showTime: sampleShow?.timeLabel || '20:00 – 22:30',
      venue: sampleShow?.venue || OFFICIAL_BRAND_INFO.address,
      posterImage: sampleShow?.posterImage,
      isSample: true,
    });
  };

  const handleOrderLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = lookupOrderCode.trim().toUpperCase();
    const contact = lookupContact.trim();
    if (!code) {
      setLookupFeedback({ ok: false, text: 'Vui lòng nhập mã đơn hàng (VD: MM-20261219-ABC123).' });
      return;
    }
    setLookupBusy(true);
    setLookupFeedback(null);
    const res = await lookupOrderApi({
      orderNumber: code,
      phoneOrEmail: contact || undefined,
    });
    setLookupBusy(false);
    if (!res.ok || !res.order) {
      setLookupFeedback({
        ok: false,
        text: res.error || 'Không tìm thấy đơn hàng hoặc SĐT/Email không khớp.',
      });
      return;
    }
    mergeLookupOrder(res.order);
    setLookupFeedback({
      ok: true,
      text: `Đã tải đơn ${res.order.orderCode} (${res.order.tickets?.length ?? res.order.seatIds.length} vé) kèm liên kết tải PDF/PNG mới nhất.`,
    });
  };

  if (activeNav === 'seats' || activeNav === 'admin') return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveNav('seats');
      }}
      className="fixed inset-x-0 top-below-mobile-header lg:top-14 bottom-0 z-30 bg-[#050912]/14 overflow-y-auto p-3 sm:p-4 md:p-8 pb-safe flex justify-center"
    >
      <div className="w-full max-w-5xl my-auto">
        <div className="rounded-2xl bg-[#080E1B]/72 backdrop-blur-xl border border-[#E8B951]/42 overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.62)]">
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0A1120]/68">
            <h2 className="text-sm sm:text-lg font-bold text-[#F9DE91] flex items-center gap-2 min-w-0 truncate">
              {activeNav === 'home' && <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              {activeNav === 'schedule' && <Calendar className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              {activeNav === 'my-tickets' && <Ticket className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              {activeNav === 'about' && <Info className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
              <span className="truncate">
                {activeNav === 'home' && 'Mơ Màng Coffee & Show — Digital Twin 3D'}
                {activeNav === 'schedule' && `Lịch diễn (${visibleShows.length} đêm nhạc)`}
                {activeNav === 'my-tickets' && `Vé của tôi (${orders.length})`}
                {activeNav === 'about' && 'Về Mơ Màng Show — Tam Đảo'}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveNav('seats')}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white shrink-0"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Quay lại sân khấu 3D</span>
              <span className="sm:hidden">Đóng</span>
            </button>
          </div>

          <div className="p-4 sm:p-6">
            {activeNav === 'home' && (
              <div className="space-y-6">
                {/* Featured Upcoming Show Banner */}
                <div className="relative rounded-2xl overflow-hidden border border-[#E8B951]/35 bg-[#0A111C]">
                  <img
                    src={assetUrl(visibleShows[0]?.posterImage || 'images/official/gallery-05-twilight-wide.webp')}
                    alt={visibleShows[0]?.title || 'Mơ Màng Show'}
                    className="w-full h-44 sm:h-60 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070B10] via-[#070B10]/45 to-transparent flex flex-col justify-end p-5">
                    <div className="inline-flex items-center gap-1.5 w-fit px-2.5 py-0.5 rounded-full bg-[#E8B951]/25 border border-[#E8B951]/55 text-[11px] font-semibold text-[#F9DE91] mb-2">
                      <MapPin className="w-3.5 h-3.5" /> {OFFICIAL_BRAND_INFO.address}
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                      Tận hưởng đêm nhạc giữa biển mây Tam Đảo — Ngồi thử 360° trước khi chọn ghế.
                    </h1>
                  </div>
                </div>

                {/* Quick Upcoming Shows Strip + Search/Filter */}
                {visibleShows.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#F9DE91]">
                        {hasShowFilter
                          ? `${filteredShows.length}/${visibleShows.length} Đêm Nhạc Phù Hợp`
                          : `${visibleShows.length} Đêm Nhạc Sắp Diễn Ra Tại Mơ Màng Show`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveNav('schedule')}
                        className="text-xs text-[#93C5FD] hover:underline cursor-pointer"
                      >
                        Xem chi tiết lịch diễn →
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                      <div className="relative flex-1 min-w-[200px]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F9DE91]/75" />
                        <input
                          type="search"
                          value={showQuery}
                          onChange={(e) => setShowQuery(e.target.value)}
                          placeholder="Tìm ca sĩ, tên show, ngày diễn..."
                          className="w-full h-9 pl-9 pr-8 rounded-xl bg-[#0D1521] border border-white/15 focus:border-[#E8B951]/70 focus:outline-none text-xs text-white placeholder:text-white/45"
                        />
                        {showQuery && (
                          <button
                            type="button"
                            onClick={() => setShowQuery('')}
                            aria-label="Xóa từ khóa"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={resetShowFilters}
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                            !hasShowFilter
                              ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                              : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          Tất cả
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setShowCategory(showCategory === 'SPECIAL' ? 'ALL' : 'SPECIAL')
                          }
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                            showCategory === 'SPECIAL'
                              ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                              : 'bg-white/[0.06] text-[#F9DE91] border-[#E8B951]/35 hover:bg-[#E8B951]/15'
                          }`}
                        >
                          ⭐ Đặc biệt{specialCount > 0 ? ` (${specialCount})` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setShowCategory(showCategory === 'REGULAR' ? 'ALL' : 'REGULAR')
                          }
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                            showCategory === 'REGULAR'
                              ? 'bg-white text-[#141008] border-white'
                              : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          Show Thường Ngày
                        </button>
                        {showMonths.map((m) => (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() =>
                              setShowMonthKey(showMonthKey === m.key ? 'ALL' : m.key)
                            }
                            className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                              showMonthKey === m.key
                                ? 'bg-sky-300 text-[#0A1320] border-sky-200'
                                : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredShows.length === 0 ? (
                      <div className="rounded-xl p-6 bg-[#0D1521] border border-white/10 text-center space-y-2">
                        <div className="text-xs text-white/75">Không tìm thấy đêm nhạc khớp bộ lọc.</div>
                        <button
                          type="button"
                          onClick={resetShowFilters}
                          className="px-3.5 py-1.5 rounded-lg bg-[#E8B951]/20 border border-[#E8B951]/45 text-xs font-semibold text-[#F9DE91] cursor-pointer"
                        >
                          Xóa bộ lọc
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {filteredShows.map((sh) => {
                          const isSpecial = sh.showType === 'SPECIAL';
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              onClick={() => {
                                selectShow(sh.id);
                                setActiveNav('seats');
                              }}
                              className={`group text-left rounded-xl overflow-hidden bg-[#0D1521] border transition cursor-pointer ${
                                isSpecial
                                  ? 'border-[#E8B951]/70 shadow-[0_6px_20px_rgba(232,185,81,0.16)]'
                                  : 'border-white/10 hover:border-[#E8B951]/60'
                              }`}
                            >
                              <SmartPosterImage
                                src={assetUrl(sh.posterImage)}
                                alt={sh.artist}
                                fallbackTitle={sh.artist}
                                fallbackDate={sh.dateLabel}
                                className="w-full aspect-[4/5]"
                                overlay={
                                  isSpecial ? (
                                    <span className="absolute top-1.5 left-1.5 z-[2] px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-[#E8B951] text-[#141008] shadow">
                                      ⭐ Đặc biệt
                                    </span>
                                  ) : undefined
                                }
                              />
                              <div className="p-2">
                                <div className="text-[11px] font-bold text-white truncate">{sh.artist}</div>
                                <div className="text-[10px] text-[#F9DE91] truncate">{sh.dateLabel}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">{ALL_SEATS.length}</div>
                    <div className="font-semibold text-white mt-0.5">Mã ghế chuẩn sơ đồ gốc</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Đủ đúng {SEAT_GROUPS.length} nhóm (A1–A9, B1–B12, C, D1–D10, E0–E5, E7–E12) đồng bộ 2 chiều 3D ↔ 2D.
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">3 Cánh • 3 Tầng</div>
                    <div className="font-semibold text-white mt-0.5">Hiệu chỉnh từ 53 ảnh thực địa</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Sân khấu mái kính tròn treo mây, bậc sóng LED, khán đài D/E/B/A bố trí đúng thực tế không che khuất.
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">5 Chế Độ</div>
                    <div className="font-semibold text-white mt-0.5">Ngồi thử & So sánh 2 ghế</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Xoay 360°, đi bộ góc nhìn người thật, ngồi thử từng vị trí tầm mắt & so sánh song song.
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNav('seats')}
                    className="gold-cta px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2"
                  >
                    Khám phá sân khấu & Chọn ghế 3D <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setCameraMode('cinematic-tour');
                    }}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white flex items-center gap-2"
                  >
                    <Compass className="w-4 h-4 text-[#F9DE91]" /> Xem Cinematic Tour 360°
                  </button>
                </div>
              </div>
            )}

            {activeNav === 'schedule' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A8B3]">
                  <span>
                    Lịch diễn cập nhật trực tiếp từ <strong className="text-[#F9DE91]">momangshow.vn</strong> • Giá vé đã bao gồm 01 đồ uống.
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#F9DE91] font-semibold">
                    <Phone className="w-3.5 h-3.5" /> Hotline/Zalo: {OFFICIAL_BRAND_INFO.hotline}
                  </span>
                </div>

                {visibleShows.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#F9DE91]/75" />
                      <input
                        type="search"
                        value={showQuery}
                        onChange={(e) => setShowQuery(e.target.value)}
                        placeholder="Tìm ca sĩ, tên show, ngày diễn..."
                        className="w-full h-9 pl-9 pr-8 rounded-xl bg-[#0D1521] border border-white/15 focus:border-[#E8B951]/70 focus:outline-none text-xs text-white placeholder:text-white/45"
                      />
                      {showQuery && (
                        <button
                          type="button"
                          onClick={() => setShowQuery('')}
                          aria-label="Xóa từ khóa"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={resetShowFilters}
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          !hasShowFilter
                            ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                            : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        Tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setShowCategory(showCategory === 'SPECIAL' ? 'ALL' : 'SPECIAL')
                        }
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          showCategory === 'SPECIAL'
                            ? 'bg-[#E8B951] text-[#141008] border-[#E8B951]'
                            : 'bg-white/[0.06] text-[#F9DE91] border-[#E8B951]/35 hover:bg-[#E8B951]/15'
                        }`}
                      >
                        ⭐ Đặc biệt{specialCount > 0 ? ` (${specialCount})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setShowCategory(showCategory === 'REGULAR' ? 'ALL' : 'REGULAR')
                        }
                        className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          showCategory === 'REGULAR'
                            ? 'bg-white text-[#141008] border-white'
                            : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        Show Thường Ngày
                      </button>
                      {showMonths.map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() =>
                            setShowMonthKey(showMonthKey === m.key ? 'ALL' : m.key)
                          }
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                            showMonthKey === m.key
                              ? 'bg-sky-300 text-[#0A1320] border-sky-200'
                              : 'bg-white/[0.06] text-white/80 border-white/15 hover:bg-white/10'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {visibleShows.length === 0 ? (
                    <div className="py-12 px-4 rounded-2xl border border-white/10 bg-[#0B1220]/65 text-center space-y-2">
                      <Calendar className="w-9 h-9 text-[#E8B951]/55 mx-auto" />
                      <div className="text-sm font-semibold text-white">Hiện chưa có đêm nhạc sắp diễn ra</div>
                      <p className="text-xs text-[#A1A8B3]">
                        Các đêm nhạc đã kết thúc được tự động ẩn đi. Lịch diễn mới sẽ xuất hiện trực tiếp ngay khi Ban tổ chức mở bán.
                      </p>
                    </div>
                  ) : filteredShows.length === 0 ? (
                    <div className="py-10 px-4 rounded-2xl border border-white/10 bg-[#0B1220]/65 text-center space-y-2.5">
                      <Search className="w-8 h-8 text-[#E8B951]/65 mx-auto" />
                      <div className="text-sm font-semibold text-white">Không tìm thấy đêm nhạc phù hợp</div>
                      <button
                        type="button"
                        onClick={resetShowFilters}
                        className="px-4 py-1.5 rounded-lg bg-[#E8B951]/20 border border-[#E8B951]/45 text-xs font-semibold text-[#F9DE91] cursor-pointer"
                      >
                        Xóa bộ lọc
                      </button>
                    </div>
                  ) : (
                    filteredShows.map((sh) => {
                      const isSelected = sh.id === selectedShowId;
                      const isSpecial = sh.showType === 'SPECIAL';
                      const lc = getShowLifecycle(sh);
                      return (
                        <div
                          key={sh.id}
                          className={`rounded-2xl overflow-hidden border transition flex flex-col md:flex-row ${
                            isSelected
                              ? 'bg-[#E8B951]/14 border-[#E8B951]/65'
                              : isSpecial
                                ? 'bg-[#1D1610]/75 border-[#E8B951]/55 hover:border-[#E8B951]/80'
                                : 'bg-[#0B1220]/68 border-white/12 hover:border-white/25'
                          }`}
                        >
                          <div className="w-full md:w-[196px] shrink-0 bg-[#080D14]">
                            <SmartPosterImage
                              src={assetUrl(sh.posterImage)}
                              alt={sh.title}
                              fallbackTitle={sh.artist}
                              fallbackDate={sh.dateLabel}
                              className="w-full h-[180px] md:h-full"
                            />
                          </div>
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-bold text-white">{sh.title}</span>
                                {isSpecial && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F9DE91] text-[#141008]">
                                    ⭐ Show đặc biệt
                                  </span>
                                )}
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lc.darkBadgeClass}`}>
                                  {lc.shortBadge}
                                </span>
                                {isSelected && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#E8B951] text-[#141008] font-bold">
                                    Đang xem trên 3D
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-4 text-xs text-[#C5CBD5]">
                                <span className="inline-flex items-center gap-1 text-[#F9DE91] font-semibold">
                                  <Calendar className="w-3.5 h-3.5" /> {sh.dateLabel}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-[#E8B951]" /> {sh.timeLabel}
                                </span>
                                <span className="text-[11px] text-[#94A3B8]">Check-in: {sh.checkInLabel}</span>
                              </div>
                              <p className="text-xs text-[#A1A8B3]">{sh.description}</p>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <div className="flex flex-wrap gap-1.5 text-[11px]">
                                {getShowActiveTiers(sh).map((tier) => (
                                  <span
                                    key={tier}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06]"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: getShowTierColor(sh, tier) }}
                                    />
                                    <span className="text-[#CBD5E1]">{tier}:</span>
                                    <strong className="text-[#F9DE91]">
                                      {sh.tierPrices[tier].toLocaleString('vi-VN')}đ
                                    </strong>
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  selectShow(sh.id);
                                  setActiveNav('seats');
                                }}
                                className={
                                  lc.isBookable
                                    ? 'gold-cta shrink-0 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer'
                                    : 'shrink-0 px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white/80 border border-white/15 cursor-pointer'
                                }
                              >
                                {lc.isBookable
                                  ? 'Chọn ghế đêm này'
                                  : lc.effectiveStatus === 'sold_out'
                                    ? 'Hết vé — Xem sơ đồ 3D'
                                    : `${lc.label} — Xem 3D`}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {activeNav === 'my-tickets' && (
              <div className="space-y-4">
                {/* Step 11: Guest Order Lookup Form (POST /api/v1/orders/lookup) */}
                <form
                  onSubmit={handleOrderLookup}
                  className="rounded-2xl p-4 bg-white/[0.04] border border-[#E8B951]/30 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#F9DE91] flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5" /> Tra cứu vé điện tử đã đặt
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openSampleTicketPreview}
                        className="px-2.5 py-1 rounded-lg bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Xem mẫu vé Barcode &amp; Vé Nước
                      </button>
                      {isHuyBackendActive() && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-300 text-[10px] font-semibold">
                          Kết nối Live API /api/v1
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      value={lookupOrderCode}
                      onChange={(e) => setLookupOrderCode(e.target.value)}
                      placeholder="Mã đơn hàng (VD: MM-20261219-ABC123)"
                      className="sm:col-span-5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/45 border border-white/15 text-[14px] sm:text-xs text-white placeholder:text-white/40 focus:border-[#E8B951] outline-none font-mono"
                    />
                    <input
                      value={lookupContact}
                      onChange={(e) => setLookupContact(e.target.value)}
                      placeholder="SĐT hoặc Email đã đặt vé"
                      className="sm:col-span-5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/45 border border-white/15 text-[14px] sm:text-xs text-white placeholder:text-white/40 focus:border-[#E8B951] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={lookupBusy}
                      className="sm:col-span-2 gold-cta px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {lookupBusy ? 'Đang tìm...' : 'Tra cứu'}
                    </button>
                  </div>
                  {lookupFeedback && (
                    <div className={`text-[11px] ${lookupFeedback.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                      {lookupFeedback.text}
                    </div>
                  )}
                </form>

                {orders.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <Ticket className="w-10 h-10 text-[#E8B951]/50 mx-auto" />
                    <div className="text-sm font-semibold text-white">Bạn chưa có đơn đặt vé nào</div>
                    <p className="text-xs text-[#A1A8B3]">
                      Hãy chọn vị trí ghế trên sân khấu 3D hoặc nhập mã đơn ở trên để tải vé PDF/PNG.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setActiveNav('seats')}
                        className="gold-cta px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Chọn ghế ngay
                      </button>
                      <button
                        type="button"
                        onClick={openSampleTicketPreview}
                        className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-[#F9DE91] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Xem mẫu vé chuẩn (Barcode + Vé Nước)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <TicketOrderCard
                        key={order.orderCode}
                        order={order}
                        show={shows.find((s) => s.id === order.showId)}
                        onOpenFullTicket={(payload) => setPreviewTicketModal(payload)}
                        onOpenBeverageVoucher={(payload) => setPreviewBeverageModal(payload)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeNav === 'about' && (
              <div className="space-y-4 text-xs text-[#CBD5E1] leading-relaxed">
                <p>
                  <strong className="text-[#F9DE91]">{OFFICIAL_BRAND_INFO.name}</strong> tọa lạc tại{' '}
                  <strong className="text-white">{OFFICIAL_BRAND_INFO.address}</strong> — không gian âm nhạc ngoài trời giữa mây ngàn Tam Đảo với hệ thống âm thanh L-Acoustics đẳng cấp.
                </p>

                {/* Official Venue Photo Gallery from momangshow.vn (8 master venue photos) */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  {[
                    'gallery-05-twilight-wide.webp',
                    'gallery-06-night-bowl.webp',
                    'gallery-07-audience-3tier.webp',
                    'gallery-08-glass-canopy.webp',
                    'gallery-01.webp',
                    'gallery-02.webp',
                    'gallery-03.webp',
                    'gallery-04.webp',
                  ].map((g, i) => (
                    <div key={g} className="rounded-xl overflow-hidden border border-white/10 aspect-[4/3]">
                      <img
                        src={assetUrl(`images/official/${g}`)}
                        alt={`Không gian thực tế Mơ Màng Show ${i + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl p-3.5 bg-white/[0.04] border border-white/10 space-y-1.5">
                    <div className="font-bold text-white">Quy định & Trải nghiệm chính thức</div>
                    <ul className="list-disc list-inside space-y-1 text-[#A1A8B3]">
                      {OFFICIAL_BRAND_INFO.policies.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl p-3.5 bg-white/[0.04] border border-[#E8B951]/25 space-y-1.5">
                    <div className="font-bold text-[#F9DE91]">Kênh liên hệ chính thức & Minh bạch 3D</div>
                    <ul className="list-disc list-inside space-y-1 text-[#A1A8B3]">
                      <li>
                        Hotline / Zalo: <strong className="text-white">{OFFICIAL_BRAND_INFO.hotline}</strong>
                      </li>
                      <li>
                        Website: <strong className="text-white">{OFFICIAL_BRAND_INFO.website}</strong> • Email:{' '}
                        <strong className="text-white">{OFFICIAL_BRAND_INFO.email}</strong>
                      </li>
                      <li>
                        Môi trường 3D Digital Twin V3.0 được hiệu chỉnh từ 53 ảnh thực địa & sơ đồ {ALL_SEATS.length} ghế tương tác (bao gồm khu Lưới võng trung tâm A2).
                      </li>
                      <li>
                        Khoảng cách mét & phân tích vật cản là thông số mô phỏng tham khảo; giá vé hiển thị mang tính tham khảo cho bản trải nghiệm đặt vé demo.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Official E-Ticket Modal (QR + Entry Code 128 Barcode + Vé Nước Barcode + Print PDF / PNG) */}
      {previewTicketModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTicketModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#0A1018] border border-[#E8B951]/45 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col my-auto">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0F1724]">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F9DE91] flex items-center gap-2 truncate">
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {previewTicketModal.isSample
                      ? 'Mẫu Vé Điện Tử Chuẩn Mơ Màng Show (Barcode + Vé Nước)'
                      : `Vé Điện Tử — Ghế ${previewTicketModal.ticket.seatId}`}
                  </span>
                </div>
                <div className="text-[11px] text-white/60 truncate">
                  Gồm QR chống giả, mã vạch vào cửa (Code 128) &amp; cuống Vé Nước riêng cho Quầy Bar
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTicketModal(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                aria-label="Đóng thẻ vé"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <MoMangETicketCard
                ticket={previewTicketModal.ticket}
                showTitle={previewTicketModal.showTitle}
                showDate={previewTicketModal.showDate}
                showTime={previewTicketModal.showTime}
                venue={previewTicketModal.venue}
                posterImage={previewTicketModal.posterImage}
                showTerms
                hidePerTicketDrinkStub={Boolean(previewTicketModal.orderBeverageSummary)}
                orderBeverageSummary={previewTicketModal.orderBeverageSummary}
              />
            </div>
          </div>
        </div>
      )}

      {/* Order-Level Beverage Voucher Modal (1 code for the entire order showing exact cup count) */}
      {previewBeverageModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewBeverageModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#0A1018] border border-amber-400/50 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col my-auto">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0F1724]">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F9DE91] flex items-center gap-2 truncate">
                  <Coffee className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>
                    Vé Nước Tổng — {String(previewBeverageModal.voucher.totalQuantity).padStart(2, '0')} Ly Nước (Đơn {previewBeverageModal.voucher.orderNumber})
                  </span>
                </div>
                <div className="text-[11px] text-white/60 truncate">
                  Quét 01 lần duy nhất tại Quầy Nước (cafe.momangshow.vn) — Không quét tại cổng Check-in
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewBeverageModal(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                aria-label="Đóng thẻ vé nước"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <OrderBeverageVoucherCard
                voucher={previewBeverageModal.voucher}
                showTitle={previewBeverageModal.showTitle}
                showDate={previewBeverageModal.showDate}
                showTime={previewBeverageModal.showTime}
                customerName={previewBeverageModal.customerName}
                venue={previewBeverageModal.venue}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
