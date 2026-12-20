import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  Printer,
  RefreshCw,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { TIER_META, VOUCHERS } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import {
  cancelPendingOrderApi,
  connectOrderPaymentSocket,
  createPayOSOrderApi,
  fetchOrderStatusApi,
  resendOrderTicketsApi,
  simulatePayOSPaidApi,
  validateVoucherApi,
} from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import type { BookingOrder, IssuedTicket, NotificationLogRecord } from '@/types/venue';

function formatTimer(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function getNotifDisplay(
  channel: 'gmail' | 'zalo_oa',
  logs?: NotificationLogRecord[],
  isDemoOrder?: boolean
): { label: string; tone: string; title?: string } {
  const found = logs?.find((l) => l.channel === channel);
  if (!found) {
    return isDemoOrder
      ? { label: 'Demo Offline', tone: 'bg-white/10 text-white/75' }
      : { label: 'Đang gửi...', tone: 'bg-amber-500/20 text-amber-200' };
  }
  if (found.status === 'sent') {
    return { label: 'Đã gửi thật', tone: 'bg-emerald-500/20 text-emerald-200' };
  }
  if (found.status === 'simulated') {
    return {
      label: 'Sandbox Demo',
      tone: 'bg-sky-500/20 text-sky-200',
      title: 'Chưa cấu hình SMTP/Zalo OA thật — đã ghi nhận log sandbox',
    };
  }
  return {
    label: 'Lỗi gửi',
    tone: 'bg-red-500/20 text-red-200',
    title: found.error_message || found.errorMessage || 'Kiểm tra cấu hình trong Admin → Tích hợp',
  };
}

/** Standalone Per-Seat Individual QR E-Ticket Card (1 unique ticket per seat + Huy HMAC PDF/PNG/K80 downloads!) */
function SingleSeatQrCard({ ticket, showTitle, showDate }: { ticket: IssuedTicket; showTitle: string; showDate: string }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [pngFailed, setPngFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void QRCode.toDataURL(ticket.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0B121D', light: '#FFFDF7' },
    }).then(setQrUrl);
  }, [ticket.qrPayload]);

  const hasHuyDownloads = Boolean(ticket.pdfUrl || ticket.pngUrl || ticket.k80Url);

  return (
    <div className="rounded-2xl bg-gradient-to-b from-[#131D2B] to-[#0B121D] border border-[#E8B951]/45 p-4 text-center space-y-2.5 shadow-lg">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="uppercase tracking-widest text-[#E8B951] font-bold">VÉ RIÊNG • GHẾ {ticket.seatId}</span>
        <span
          className="px-2 py-0.5 rounded-full text-white font-bold"
          style={{ backgroundColor: TIER_META[ticket.tier].color }}
        >
          {ticket.tier}
        </span>
      </div>

      <div>
        <div className="text-sm font-bold text-white leading-tight">{showTitle}</div>
        <div className="text-[11px] text-[#A1A8B3] mt-0.5">{showDate}</div>
        <div className="text-xs font-semibold text-[#F9DE91] mt-1">
          Khu {ticket.zoneLabel} • Ghế {ticket.seatId}
        </div>
        {(ticket.beverageTotal || ticket.admitCount) && (
          <div className="flex items-center justify-center flex-wrap gap-1.5 mt-1.5 text-[10px]">
            {ticket.admitCount && ticket.admitCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/85">
                Sức chứa: {ticket.admitCount} người
              </span>
            )}
            {typeof ticket.beverageTotal === 'number' && ticket.beverageTotal > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[#F9DE91] inline-flex items-center gap-1">
                <Coffee className="w-3 h-3" /> Đồ uống: còn {ticket.beverageRemaining ?? ticket.beverageTotal}/{ticket.beverageTotal}
              </span>
            )}
          </div>
        )}
      </div>

      {ticket.pngUrl && !pngFailed ? (
        <div className="inline-block p-1.5 rounded-xl bg-[#FFFDF7] shadow-md max-w-full">
          <img
            src={ticket.pngUrl}
            alt={`Thẻ vé ${ticket.ticketCode}`}
            onError={() => setPngFailed(true)}
            className="max-h-52 w-auto mx-auto rounded-lg"
          />
        </div>
      ) : qrUrl ? (
        <div className="inline-block p-2 rounded-xl bg-[#FFFDF7] shadow-md">
          <img src={qrUrl} alt={`QR ${ticket.ticketCode}`} className="w-36 h-36" />
        </div>
      ) : null}

      <div className="font-mono text-[11px] font-bold text-[#F9DE91] bg-black/40 py-1 px-2 rounded-lg">
        {ticket.ticketCode}
      </div>

      {hasHuyDownloads ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {ticket.pdfUrl && (
            <a
              href={ticket.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 min-w-[78px] py-1.5 px-2 rounded-lg bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/45 text-[11px] font-semibold text-[#F9DE91] flex items-center justify-center gap-1"
            >
              <FileText className="w-3 h-3" /> Tải PDF
            </a>
          )}
          {ticket.pngUrl && (
            <a
              href={ticket.pngUrl}
              target="_blank"
              rel="noreferrer"
              download={`Ve-MoMang-${ticket.seatId}-${ticket.ticketCode}.png`}
              className="flex-1 min-w-[78px] py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3 text-[#F9DE91]" /> Tải PNG
            </a>
          )}
          {ticket.k80Url && (
            <a
              href={ticket.k80Url}
              target="_blank"
              rel="noreferrer"
              className="py-1.5 px-2 rounded-lg bg-white/8 hover:bg-white/18 text-[11px] text-white/85 flex items-center gap-1"
              title="Bản in nhiệt K80"
            >
              <Printer className="w-3 h-3" /> K80
            </a>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          {qrUrl && (
            <a
              href={qrUrl}
              download={`Ve-MoMang-${ticket.seatId}-${ticket.ticketCode}.png`}
              className="flex-1 py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3 text-[#F9DE91]" /> Tải ảnh QR
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(ticket.qrPayload);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="py-1.5 px-2.5 rounded-lg bg-white/8 hover:bg-white/18 text-[11px] text-[#F9DE91] flex items-center gap-1 cursor-pointer"
            title="Copy chuỗi QR để dán test trên trang Soát vé / App Huy"
          >
            <Copy className="w-3 h-3" /> {copied ? 'Đã copy' : 'Copy QR'}
          </button>
        </div>
      )}
    </div>
  );
}

export function BookingModal() {
  const isOpen = useVenueStore((s) => s.isBookingModalOpen);
  const setOpen = useVenueStore((s) => s.setBookingModalOpen);
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const appliedVoucher = useVenueStore((s) => s.appliedVoucher);
  const appliedVoucherInfo = useVenueStore((s) => s.appliedVoucherInfo);
  const seatOverridesByShow = useVenueStore((s) => s.seatOverridesByShow);
  const activeRefCode = useVenueStore((s) => s.activeRefCode);
  const activeRefSeller = useVenueStore((s) => s.activeRefSeller);
  const pendingCheckout = useVenueStore((s) => s.pendingCheckout);

  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const setAppliedVoucherInfo = useVenueStore((s) => s.setAppliedVoucherInfo);
  const completeDemoCheckout = useVenueStore((s) => s.completeDemoCheckout);
  const recordPaidOrder = useVenueStore((s) => s.recordPaidOrder);
  const setPendingCheckout = useVenueStore((s) => s.setPendingCheckout);
  const clearPendingCheckout = useVenueStore((s) => s.clearPendingCheckout);
  const clearCart = useVenueStore((s) => s.clearCart);
  const syncServerShowState = useVenueStore((s) => s.syncServerShowState);
  const setToast = useVenueStore((s) => s.setToast);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);

  // UX-1 FIX: Empty inputs with placeholders instead of fake prefilled demo info!
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherMsg, setVoucherMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [simulatingPay, setSimulatingPay] = useState(false);
  const [cancellingPending, setCancellingPending] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [completedOrder, setCompletedOrder] = useState<BookingOrder | null>(null);
  const [now, setNow] = useState(Date.now());

  const pendingOrder = pendingCheckout?.order ?? null;
  const paymentInfo = pendingCheckout?.payment ?? null;

  useEffect(() => {
    if (!isOpen) {
      setCompletedOrder(null);
      setErrorMsg(null);
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // Step 9: Realtime Socket.IO (order:paid / order:expired) + 3s Polling fallback while VietQR checkout is open!
  useEffect(() => {
    if (!isOpen || !pendingOrder || completedOrder) return;
    let cancelled = false;

    const verifyStatusFromServer = async () => {
      const res = await fetchOrderStatusApi(
        pendingOrder.orderCode,
        pendingOrder.lookupToken || pendingOrder.viewToken
      );
      if (cancelled || !res.ok || !res.order) return;
      if (res.order.paymentStatus === 'paid') {
        recordPaidOrder(res.order);
        setCompletedOrder(res.order);
      } else if (res.order.paymentStatus === 'expired' || res.order.paymentStatus === 'cancelled') {
        setErrorMsg('Đơn thanh toán đã hết hạn giữ ghế hoặc bị hủy.');
        clearPendingCheckout();
        void syncServerShowState(pendingOrder.showId, { lightweightResync: true });
      }
    };

    const disconnectOrderSocket = connectOrderPaymentSocket({
      showId: pendingOrder.showId,
      orderNumber: pendingOrder.orderCode,
      lookupToken: pendingOrder.lookupToken || pendingOrder.viewToken,
      onOrderPaid: () => {
        void verifyStatusFromServer();
      },
      onOrderExpired: () => {
        if (cancelled) return;
        setErrorMsg('Đơn thanh toán đã hết hạn giữ ghế — các ghế đã được giải phóng.');
        clearPendingCheckout();
        void syncServerShowState(pendingOrder.showId, { lightweightResync: true });
      },
      onReconnectResync: () => {
        void verifyStatusFromServer();
      },
    });

    const poll = setInterval(() => {
      void verifyStatusFromServer();
    }, 3000);

    return () => {
      cancelled = true;
      disconnectOrderSocket();
      clearInterval(poll);
    };
  }, [isOpen, pendingOrder, completedOrder, recordPaidOrder, clearPendingCheckout, syncServerShowState]);

  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0];
  const showOverrides = seatOverridesByShow[show.id];

  // Re-validate active voucher live when cart seats change so capped/per-tier/min-seat discounts stay exact
  useEffect(() => {
    if (!isOpen || !appliedVoucher || cartSeatIds.length === 0) return;
    let cancelled = false;
    void validateVoucherApi({
      showId: show.id,
      seatIds: cartSeatIds,
      voucherCode: appliedVoucher,
      customerPhone: phone.trim(),
    }).then((res) => {
      if (cancelled || res.offlineFallback) return;
      if (res.ok && res.valid && res.voucherCode) {
        setAppliedVoucherInfo({
          code: res.voucherCode,
          label: res.voucherLabel || res.voucherCode,
          discount: res.discount || 0,
          total: res.total ?? 0,
        });
      } else {
        setAppliedVoucherInfo(null);
        setVoucherMsg({ ok: false, text: res.error || 'Mã ưu đãi không còn hợp lệ với danh sách ghế hiện tại.' });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, show.id, cartSeatIds, appliedVoucher, phone, setAppliedVoucherInfo]);

  const { subtotal, discount, total } = useMemo(() => {
    const sub = cartSeatIds.reduce((sum, id) => {
      const seat = SEATS_BY_ID[id];
      return sum + (seat ? getEffectiveSeatPricing(show, seat, showOverrides).price : 0);
    }, 0);
    let disc = 0;
    if (appliedVoucherInfo && appliedVoucherInfo.code === appliedVoucher) {
      disc = appliedVoucherInfo.discount;
    } else if (appliedVoucher && VOUCHERS[appliedVoucher]) {
      const v = VOUCHERS[appliedVoucher];
      disc = v.type === 'percent' ? Math.round((sub * v.value) / 100) : v.value;
    }
    return { subtotal: sub, discount: disc, total: Math.max(0, sub - disc) };
  }, [cartSeatIds, show, showOverrides, appliedVoucher, appliedVoucherInfo]);

  if (!isOpen) return null;

  const copyField = (val: string, key: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleApplyVoucher = async () => {
    const trimmed = voucherInput.trim().toUpperCase();
    if (!trimmed) {
      setAppliedVoucherInfo(null);
      setVoucherMsg({ ok: true, text: 'Đã gỡ mã ưu đãi.' });
      return;
    }
    if (cartSeatIds.length === 0) {
      setVoucherMsg({ ok: false, text: 'Vui lòng chọn ít nhất 1 ghế trước khi áp mã.' });
      return;
    }
    setValidatingVoucher(true);
    const res = await validateVoucherApi({
      showId: show.id,
      seatIds: cartSeatIds,
      voucherCode: trimmed,
      customerPhone: phone.trim(),
    });
    setValidatingVoucher(false);

    if (res.offlineFallback) {
      const fallback = applyVoucherCode(trimmed);
      setVoucherMsg({ ok: fallback.ok, text: fallback.message });
      return;
    }
    if (!res.ok || !res.valid || !res.voucherCode) {
      setAppliedVoucherInfo(null);
      setVoucherMsg({ ok: false, text: res.error || 'Mã ưu đãi không hợp lệ cho suất diễn này.' });
      return;
    }
    setAppliedVoucherInfo({
      code: res.voucherCode,
      label: res.voucherLabel || res.voucherCode,
      discount: res.discount || 0,
      total: res.total ?? Math.max(0, subtotal - (res.discount || 0)),
    });
    setVoucherMsg({
      ok: true,
      text: `Áp dụng thành công ${res.voucherCode} (${res.voucherLabel || 'Ưu đãi'}) — Giảm ${(res.discount || 0).toLocaleString('vi-VN')}đ`,
    });
  };

  const handleCreatePayOSOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = name.trim();
    const cleanPhone = phone.replace(/[\s.-]/g, '').trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Vui lòng nhập họ và tên đầy đủ của người nhận vé.');
      return;
    }
    if (!/^(0|\+84)\d{9,10}$/.test(cleanPhone)) {
      setErrorMsg('Số điện thoại không hợp lệ (VD: 0912345678 hoặc +84912345678) để nhận vé Zalo OA.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMsg('Địa chỉ Email không hợp lệ — cần Email chính xác để nhận vé QR qua Gmail.');
      return;
    }
    setSubmitting(true);
    const res = await createPayOSOrderApi({
      showId: show.id,
      seatIds: cartSeatIds,
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerEmail: cleanEmail,
      voucherCode: appliedVoucher,
      refCode: activeRefCode,
    });
    setSubmitting(false);

    if (res.offlineFallback) {
      // Static GitHub Pages fallback -> instant per-seat demo e-tickets
      const demo = await completeDemoCheckout({
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
      });
      if (demo.ok && demo.order) {
        setCompletedOrder(demo.order);
      } else {
        setErrorMsg(demo.error || 'Không thể tạo vé demo.');
      }
      return;
    }

    if (!res.ok || !res.order) {
      setErrorMsg(res.error || 'Không thể khởi tạo giao dịch PayOS.');
      return;
    }
    if (res.instantPaid || res.order.paymentStatus === 'paid' || !res.payment) {
      recordPaidOrder(res.order);
      setCompletedOrder(res.order);
      return;
    }
    setPendingCheckout({ order: res.order, payment: res.payment });
  };

  const handleCancelPendingOrder = async () => {
    if (!pendingOrder) return;
    setCancellingPending(true);
    setErrorMsg(null);
    const res = await cancelPendingOrderApi(pendingOrder.orderCode, pendingOrder.viewToken || '');
    setCancellingPending(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Không thể hủy đơn đang giữ chỗ.');
      return;
    }
    clearPendingCheckout();
    await clearCart();
    await syncServerShowState(pendingOrder.showId);
    setToast(`Đã hủy giữ chỗ đơn ${pendingOrder.orderCode} — bạn có thể chọn lại ghế.`);
  };

  const handleSimulatePayOSPaid = async () => {
    if (!pendingOrder) return;
    setSimulatingPay(true);
    setErrorMsg(null);
    const res = await simulatePayOSPaidApi(pendingOrder.orderCode, pendingOrder.viewToken);
    setSimulatingPay(false);
    if (!res.ok || !res.order) {
      setErrorMsg(res.error || 'Không thể mô phỏng webhook PayOS.');
      return;
    }
    recordPaidOrder(res.order);
    setCompletedOrder(res.order);
  };

  const handleResendEmail = async () => {
    if (!completedOrder) return;
    setResendingEmail(true);
    setResendFeedback(null);
    const res = await resendOrderTicketsApi(completedOrder.orderCode, {
      lookupToken: completedOrder.lookupToken || completedOrder.viewToken,
      phoneOrEmail: completedOrder.customerEmail || completedOrder.customerPhone || undefined,
    });
    setResendingEmail(false);
    setResendFeedback(res.ok ? res.message || 'Đã gửi lại email vé điện tử.' : res.error || 'Không thể gửi lại email.');
  };

  const issuedTickets: IssuedTicket[] = completedOrder?.tickets ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-6">
      <div className="glass-panel w-full max-w-2xl rounded-t-[28px] sm:rounded-2xl overflow-hidden border border-[#E8B951]/40 shadow-2xl max-h-[92dvh] flex flex-col pb-safe sm:pb-0">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0A1018] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Ticket className="w-5 h-5 text-[#E8B951] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#F9DE91] truncate">
                {completedOrder
                  ? `Phát hành thành công ${issuedTickets.length || completedOrder.seatIds.length} Vé QR riêng biệt`
                  : pendingOrder
                    ? `Thanh toán tự động PayOS — Đơn ${pendingOrder.orderCode}`
                    : 'Xác nhận giữ chỗ & Thanh toán PayOS'}
              </h2>
              <p className="text-[10.5px] sm:text-[11px] text-[#A1A8B3] truncate">
                {completedOrder
                  ? `${completedOrder.showTitle} • ${completedOrder.showDateLabel} (${completedOrder.showTimeLabel})`
                  : pendingOrder
                    ? `${pendingOrder.showTitle} • ${pendingOrder.showDateLabel} (${pendingOrder.showTimeLabel})`
                    : `${show.title} • ${show.dateLabel} (${show.timeLabel})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-2 rounded-full bg-white/8 hover:bg-white/15 text-[#A1A8B3] hover:text-white shrink-0 cursor-pointer"
            aria-label="Đóng cửa sổ đặt vé"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {/* ==============================================================
              STEP 3: PAID -> INDIVIDUAL PER-SEAT QR E-TICKETS + GMAIL/ZALO OA STATUS
             ============================================================== */}
          {completedOrder ? (
            <div className="space-y-4">
              <div className="rounded-2xl p-3.5 bg-emerald-500/12 border border-emerald-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    Thanh toán thành công đơn <strong className="font-mono text-white">{completedOrder.orderCode}</strong> ({completedOrder.total.toLocaleString('vi-VN')}đ)
                  </span>
                </div>
                {(() => {
                  if (completedOrder.backendSource === 'huy') {
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        <span className="px-2 py-0.5 rounded-full inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-200">
                          <Mail className="w-3 h-3" /> Email vé: Đã xếp hàng gửi
                        </span>
                      </div>
                    );
                  }
                  const gmailInfo = getNotifDisplay('gmail', completedOrder.notifications, completedOrder.isDemoOrder);
                  const zaloInfo = getNotifDisplay('zalo_oa', completedOrder.notifications, completedOrder.isDemoOrder);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      <span
                        title={gmailInfo.title}
                        className={`px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${gmailInfo.tone}`}
                      >
                        <Mail className="w-3 h-3" /> Gmail: {gmailInfo.label}
                      </span>
                      <span
                        title={zaloInfo.title}
                        className={`px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${zaloInfo.tone}`}
                      >
                        <MessageSquare className="w-3 h-3" /> Zalo OA: {zaloInfo.label}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="text-xs text-white/75 text-center">
                Mỗi ghế được cấp <strong className="text-[#F9DE91]">01 mã QR độc lập có chữ ký chống giả</strong> — xuất trình trực tiếp cho nhân viên quét QR tại cổng (App Huy / Quầy Web).
              </div>

              <div className={`grid gap-3 ${issuedTickets.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-sm mx-auto'}`}>
                {issuedTickets.map((t) => (
                  <SingleSeatQrCard
                    key={t.ticketCode}
                    ticket={t}
                    showTitle={completedOrder.showTitle}
                    showDate={`${completedOrder.showDateLabel} • ${completedOrder.showTimeLabel}`}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {completedOrder.orderA4DownloadUrl && (
                  <a
                    href={completedOrder.orderA4DownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/50 text-xs font-bold text-[#F9DE91] inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> Tải trọn bộ vé A4 (PDF)
                  </a>
                )}
                {completedOrder.backendSource === 'huy' && (
                  <button
                    type="button"
                    disabled={resendingEmail}
                    onClick={() => void handleResendEmail()}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendingEmail ? 'animate-spin' : ''}`} />
                    {resendingEmail ? 'Đang gửi lại...' : 'Gửi lại Email vé'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setActiveNav('my-tickets');
                  }}
                  className="gold-cta px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Xem trong &quot;Vé của tôi&quot;
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  Tiếp tục khám phá sân khấu
                </button>
              </div>
              {resendFeedback && (
                <div className="text-center text-xs text-emerald-300">{resendFeedback}</div>
              )}
            </div>
          ) : pendingOrder && paymentInfo ? (
            /* ==============================================================
               STEP 2: PAYOS AUTOMATIC VIETQR PAYMENT SCREEN
               ============================================================== */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs">
                <span className="text-amber-200 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#E8B951]" />
                  Quét mã VietQR bằng ứng dụng Ngân hàng — tự động xuất vé sau 3–10 giây
                </span>
                <span className="font-mono font-bold text-[#F9DE91] flex items-center gap-1 shrink-0">
                  <Clock className="w-3.5 h-3.5" /> {formatTimer(paymentInfo.expiresAt - now)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                {/* VietQR Image */}
                <div className="rounded-2xl p-4 bg-white text-center shadow-xl flex flex-col items-center">
                  <img
                    src={paymentInfo.qrImageUrl}
                    alt={`VietQR PayOS ${pendingOrder.orderCode}`}
                    className="w-56 h-auto max-w-full rounded-lg"
                  />
                  <div className="mt-2 text-[11px] font-bold text-[#0B121D]">
                    PayOS VietQR • {paymentInfo.mode === 'live' ? 'LIVE' : 'DEMO SANDBOX'}
                  </div>
                </div>

                {/* Bank Transfer Info + Copy */}
                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-white/55">Ngân hàng:</span>
                      <span className="font-bold text-white">{paymentInfo.bankInfo.bankName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-white/55">Chủ tài khoản:</span>
                      <span className="font-semibold text-white text-right">{paymentInfo.bankInfo.accountName}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-white/55">Số tài khoản:</span>
                      <button
                        type="button"
                        onClick={() => copyField(paymentInfo.bankInfo.accountNumber, 'acc')}
                        className="font-mono font-bold text-[#F9DE91] flex items-center gap-1 cursor-pointer"
                      >
                        {paymentInfo.bankInfo.accountNumber}
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-white/55">Số tiền chính xác:</span>
                      <button
                        type="button"
                        onClick={() => copyField(String(paymentInfo.bankInfo.amount), 'amt')}
                        className="font-mono font-bold text-emerald-300 flex items-center gap-1 cursor-pointer"
                      >
                        {paymentInfo.bankInfo.amount.toLocaleString('vi-VN')}đ
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex justify-between items-center gap-2 pt-1 border-t border-white/10">
                      <span className="text-white/55">Nội dung CK:</span>
                      <button
                        type="button"
                        onClick={() => copyField(paymentInfo.bankInfo.transferContent, 'desc')}
                        className="font-mono font-bold text-[#F9DE91] bg-[#E8B951]/15 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer"
                      >
                        {paymentInfo.bankInfo.transferContent}
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    {copiedField && (
                      <div className="text-[10.5px] text-emerald-300 text-right">Đã sao chép vào clipboard!</div>
                    )}
                  </div>

                  {paymentInfo.checkoutUrl && (
                    <a
                      href={paymentInfo.checkoutUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#F9DE91]" /> Mở trang thanh toán PayOS
                    </a>
                  )}

                  {paymentInfo.allowSimulation && (
                    <button
                      type="button"
                      disabled={simulatingPay}
                      onClick={() => void handleSimulatePayOSPaid()}
                      className="gold-cta w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      {simulatingPay
                        ? 'Đang xử lý Webhook PayOS...'
                        : 'Mô phỏng PayOS báo đã thanh toán (Test tự động)'}
                    </button>
                  )}

                  <div className="text-[10.5px] text-white/50 text-center">
                    Hệ thống đang tự động kiểm tra giao dịch PayOS mỗi 2.5 giây... (Bạn có thể đóng tạm cửa sổ mà không mất mã QR)
                  </div>

                  <button
                    type="button"
                    disabled={cancellingPending}
                    onClick={() => void handleCancelPendingOrder()}
                    className="w-full py-2 rounded-xl bg-red-500/12 hover:bg-red-500/22 border border-red-400/35 text-[11px] font-semibold text-red-200 cursor-pointer disabled:opacity-50"
                  >
                    {cancellingPending ? 'Đang hủy giữ chỗ...' : 'Hủy giữ chỗ để chọn lại ghế khác'}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                </div>
              )}
            </div>
          ) : (
            /* ==============================================================
               STEP 1: CUSTOMER INFO, SEAT LIST, VOUCHER & PAYOS TRIGGER
               ============================================================== */
            <form onSubmit={handleCreatePayOSOrder} className="space-y-4">
              {holdExpiresAt && (
                <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#E8B951]/10 border border-[#E8B951]/35 text-xs">
                  <span className="text-[#F9DE91] font-medium flex items-center gap-1.5">
                    <Clock className="w-4 h-4" /> Thời gian giữ ghế còn lại
                  </span>
                  <span className="font-mono font-bold text-amber-300 text-sm">
                    {formatTimer(holdExpiresAt - now)}
                  </span>
                </div>
              )}

              {activeRefCode && (
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-200">
                  <UserCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>
                    Mã hỗ trợ đại lý / CTV: <strong className="font-mono text-white">{activeRefCode}</strong>
                    {activeRefSeller ? ` (${activeRefSeller.fullName})` : ''}
                  </span>
                </div>
              )}

              {/* Selected Seats */}
              <div className="rounded-xl p-3 bg-white/[0.03] border border-white/10 space-y-2">
                <div className="text-xs font-semibold text-[#F9DE91]">
                  Ghế đã chọn ({cartSeatIds.length}) — mỗi ghế sẽ có 01 mã QR riêng
                </div>
                {cartSeatIds.length === 0 ? (
                  <div className="text-xs text-[#A1A8B3]">Chưa có ghế nào trong giỏ vé.</div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      const eff = getEffectiveSeatPricing(show, seat, showOverrides);
                      return (
                        <div key={id} className="py-1.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: TIER_META[eff.tier].color }}
                            />
                            <span className="font-bold text-white">{seat.id}</span>
                            <span className="text-[#A1A8B3]">
                              Khu {seat.zoneLabel} • {eff.tier}
                            </span>
                            {eff.hasCustomPrice && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F9DE91] text-[9.5px] font-semibold">
                                Giá riêng
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-[#F9DE91]">
                              {eff.price.toLocaleString('vi-VN')}đ
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="text-red-400 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Voucher */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#A1A8B3] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#E8B951]" /> Mã ưu đãi (thử: MOMANG10, TAMDAO50K, VVIP2026)
                </label>
                <div className="flex gap-2">
                  <input
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="Nhập mã voucher..."
                    className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:border-[#E8B951] outline-none"
                  />
                  <button
                    type="button"
                    disabled={validatingVoucher}
                    onClick={() => void handleApplyVoucher()}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F9DE91] cursor-pointer disabled:opacity-50"
                  >
                    {validatingVoucher ? 'Đang kiểm tra...' : 'Áp dụng'}
                  </button>
                </div>
                {voucherMsg && (
                  <div className={`text-[11px] ${voucherMsg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                    {voucherMsg.text}
                  </div>
                )}
              </div>

              {/* Customer Details for Zalo OA & Gmail Auto Delivery */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#A1A8B3] block mb-1">Họ và tên *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Nguyễn Văn An"
                    autoComplete="name"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#A1A8B3] block mb-1">Số điện thoại (nhận vé Zalo OA) *</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912 345 678"
                    autoComplete="tel"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] text-[#A1A8B3] block mb-1">Email (nhận vé QR qua Gmail) *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: khachhang@gmail.com"
                    autoComplete="email"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                </div>
              </div>

              {/* Pricing Summary */}
              <div className="rounded-xl p-3 bg-black/35 border border-white/10 space-y-1 text-xs">
                {show.activePricePhase && (
                  <div className="flex justify-between text-[11px] text-amber-200/90 pb-1 border-b border-white/10">
                    <span>Đợt giá đang áp dụng:</span>
                    <span className="font-semibold">{show.activePricePhase.name}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#A1A8B3]">
                  <span>Tạm tính ({cartSeatIds.length} vé):</span>
                  <span>{subtotal.toLocaleString('vi-VN')}đ</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Giảm giá ({appliedVoucher}):</span>
                    <span>-{discount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-[#F9DE91] pt-1 border-t border-white/10">
                  <span>Tổng thanh toán PayOS:</span>
                  <span>{total.toLocaleString('vi-VN')}đ</span>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || cartSeatIds.length === 0}
                className="gold-cta w-full py-3 rounded-xl font-bold text-sm disabled:opacity-45 cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {submitting ? 'Đang khởi tạo mã VietQR PayOS...' : 'Tạo mã VietQR thanh toán PayOS'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
