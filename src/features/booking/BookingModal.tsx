import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coffee,
  FileText,
  Gift,
  Mail,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PayosVietQrCard } from '@/features/booking/PayosVietQrCard';
import {
  detectEmailDomainTypo,
  SmartEmailInput,
} from '@/features/booking/SmartEmailInput';
import {
  MoMangETicketCard,
  OrderBeverageVoucherCard,
} from '@/features/tickets/MoMangETicketCard';
import { VOUCHERS } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { formatDisplayZoneLabel, getSeatZoneInfo } from '@/data/zoneDescriptions';
import {
  autoApplyVoucherApi,
  cancelPendingOrderApi,
  connectOrderPaymentSocket,
  createPayOSOrderApi,
  expirePayosQrApi,
  fetchOrderStatusApi,
  isHuyBackendActive,
  resendOrderTicketsApi,
  simulatePayOSPaidApi,
  validateVoucherApi,
  type AutoApplyVoucherResult,
  type PartnerDiscountInfo,
} from '@/services/bookingApi';
import { getSavedSellerSession } from '@/services/sellerPortalApi';
import { useVenueStore } from '@/store/useVenueStore';
import { getOrderBeverageCode } from '@/utils/code128';
import { getEffectiveSeatPricing, getShowTierColor } from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW } from '@/utils/showLifecycle';
import type {
  BookingOrder,
  IssuedTicket,
  NotificationLogRecord,
  OrderBeverageVoucher,
} from '@/types/venue';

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
  const [sellerAccountEmail, setSellerAccountEmail] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState('');
  const [manualVoucherCode, setManualVoucherCode] = useState<string | null>(null);
  const [upcomingPromoHint, setUpcomingPromoHint] = useState<
    AutoApplyVoucherResult['upcomingHint'] | null
  >(null);
  const [partnerDiscount, setPartnerDiscount] = useState<PartnerDiscountInfo | null>(null);
  const [serverTotals, setServerTotals] = useState<{
    subtotal: number;
    promoDiscount: number;
    partnerDiscountVnd: number;
    discount: number;
    vatVnd: number;
    vatRatePercent: number;
    total: number;
  } | null>(null);
  const [voucherMsg, setVoucherMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [simulatingPay, setSimulatingPay] = useState(false);
  const [cancellingPending, setCancellingPending] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [completedOrder, setCompletedOrder] = useState<BookingOrder | null>(null);
  const [visibleTicketCount, setVisibleTicketCount] = useState(6);
  const [ticketSeatFilter, setTicketSeatFilter] = useState('');
  const [now, setNow] = useState(Date.now());
  const expiredQrTriggeredRef = useRef<string | null>(null);

  const pendingOrder = pendingCheckout?.order ?? null;
  const paymentInfo = pendingCheckout?.payment ?? null;

  // Dual-Timer Stage 1 trigger on Web: the exact second QR hits 00:00, call backend to immediately close PayOS VA (VQRQ...)!
  useEffect(() => {
    if (!isOpen || !pendingOrder || !paymentInfo || completedOrder) return;
    if (now < paymentInfo.expiresAt) return;
    if (expiredQrTriggeredRef.current === pendingOrder.orderCode) return;
    expiredQrTriggeredRef.current = pendingOrder.orderCode;

    void expirePayosQrApi(
      pendingOrder.orderCode,
      pendingOrder.lookupToken || pendingOrder.viewToken
    ).then(async (res) => {
      if (res.ok && res.status === 'PAID') {
        const st = await fetchOrderStatusApi(
          pendingOrder.orderCode,
          pendingOrder.lookupToken || pendingOrder.viewToken
        );
        if (st.ok && st.order && st.order.paymentStatus === 'paid') {
          recordPaidOrder(st.order);
          setCompletedOrder(st.order);
        }
      }
    });
  }, [isOpen, pendingOrder, paymentInfo, completedOrder, now, recordPaidOrder]);

  useEffect(() => {
    if (!isOpen) {
      setCompletedOrder(null);
      setErrorMsg(null);
      setUpcomingPromoHint(null);
      setPartnerDiscount(null);
      setServerTotals(null);
      return;
    }
    const savedSeller = getSavedSellerSession();
    const sEmail = savedSeller?.email?.trim() || null;
    setSellerAccountEmail(sEmail);
    if (sEmail) {
      setEmail((prev) => (prev.trim() ? prev : sEmail));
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

  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? EMPTY_UPCOMING_SHOW;
  const showOverrides = seatOverridesByShow[show.id];

  // Reset manual voucher override cleanly whenever show changes or order finishes
  useEffect(() => {
    setManualVoucherCode(null);
    setVoucherInput('');
    setVoucherMsg(null);
    setUpcomingPromoHint(null);
  }, [show.id]);

  useEffect(() => {
    if (completedOrder) {
      setManualVoucherCode(null);
      setVoucherInput('');
      setVoucherMsg(null);
      setUpcomingPromoHint(null);
      setVisibleTicketCount(6);
      setTicketSeatFilter('');
    }
  }, [completedOrder]);

  // 1) Auto-apply best group/bulk promotion (e.g. >= 10 tickets) AND logged-in CTV / Đại Lý The Q chiết khấu
  //    whenever customer/partner selects seats and has NOT manually entered a different voucher code.
  useEffect(() => {
    if (!isOpen || !show.id || cartSeatIds.length === 0 || pendingOrder || completedOrder) return;
    if (manualVoucherCode) return;

    let cancelled = false;
    void autoApplyVoucherApi({
      showId: show.id,
      seatIds: cartSeatIds,
    }).then((res) => {
      if (cancelled || !res.ok) return;
      // Only apply upfront partner discount when backend explicitly returns partnerDiscount > 0 (logged-in CTV JWT only!)
      const pd = res.partnerDiscount && res.partnerDiscount.discountVnd > 0 ? res.partnerDiscount : null;
      setPartnerDiscount(pd);
      if (typeof res.total === 'number' && typeof res.subtotal === 'number') {
        const pdAmt = pd?.discountVnd ?? 0;
        const promoAmt = res.promoDiscount ?? Math.max(0, (res.discount || 0) - pdAmt);
        setServerTotals({
          subtotal: res.subtotal,
          promoDiscount: promoAmt,
          partnerDiscountVnd: pdAmt,
          discount: res.discount || 0,
          vatVnd: res.vatVnd ?? 0,
          vatRatePercent: res.vatRatePercent ?? 0,
          total: res.total,
        });
      } else {
        setServerTotals(null);
      }

      if (res.matched && res.voucherCode) {
        const pdAmt = pd?.discountVnd ?? 0;
        const promoAmt = res.promoDiscount ?? Math.max(0, (res.discount || 0) - pdAmt);
        setUpcomingPromoHint(null);
        setAppliedVoucherInfo({
          code: res.voucherCode,
          label: res.voucherLabel || res.voucherCode,
          discount: promoAmt,
          vatVnd: res.vatVnd ?? 0,
          vatRatePercent: res.vatRatePercent ?? 0,
          total: res.total ?? 0,
          autoApplied: true,
        });
        setVoucherMsg({
          ok: true,
          text: `Tự động áp dụng ưu đãi ${res.voucherCode} (${res.voucherLabel || 'Ưu đãi đoàn'}) — Giảm ${promoAmt.toLocaleString('vi-VN')}đ trước khi tạo QR thanh toán!`,
        });
      } else {
        setUpcomingPromoHint(res.upcomingHint ?? null);
        // If seats dropped below threshold, clear any previously auto-applied promo
        const currentInfo = useVenueStore.getState().appliedVoucherInfo;
        if (currentInfo?.autoApplied) {
          setAppliedVoucherInfo(null);
          setVoucherMsg(null);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    show.id,
    cartSeatIds,
    manualVoucherCode,
    pendingOrder,
    completedOrder,
    activeRefCode,
    activeRefSeller,
    setAppliedVoucherInfo,
  ]);

  // 2) Re-validate a manually applied voucher live when cart seats change
  useEffect(() => {
    if (!isOpen || !show.id || !manualVoucherCode || cartSeatIds.length === 0 || pendingOrder || completedOrder) {
      return;
    }
    let cancelled = false;
    void validateVoucherApi({
      showId: show.id,
      seatIds: cartSeatIds,
      voucherCode: manualVoucherCode,
      customerPhone: phone.trim(),
    }).then((res) => {
      if (cancelled || res.offlineFallback) return;
      const pd = res.partnerDiscount && res.partnerDiscount.discountVnd > 0 ? res.partnerDiscount : null;
      setPartnerDiscount(pd);
      if (typeof res.total === 'number' && typeof res.subtotal === 'number') {
        const pdAmt = pd?.discountVnd ?? 0;
        const promoAmt = res.promoDiscount ?? Math.max(0, (res.discount || 0) - pdAmt);
        setServerTotals({
          subtotal: res.subtotal,
          promoDiscount: promoAmt,
          partnerDiscountVnd: pdAmt,
          discount: res.discount || 0,
          vatVnd: res.vatVnd ?? 0,
          vatRatePercent: res.vatRatePercent ?? 0,
          total: res.total,
        });
      }
      if (res.ok && res.valid && res.voucherCode) {
        const pdAmt = pd?.discountVnd ?? 0;
        const promoAmt = res.promoDiscount ?? Math.max(0, (res.discount || 0) - pdAmt);
        setAppliedVoucherInfo({
          code: res.voucherCode,
          label: res.voucherLabel || res.voucherCode,
          discount: promoAmt,
          vatVnd: res.vatVnd ?? 0,
          vatRatePercent: res.vatRatePercent ?? 0,
          total: res.total ?? 0,
          autoApplied: false,
        });
      } else {
        setManualVoucherCode(null);
        setAppliedVoucherInfo(null);
        setVoucherMsg({ ok: false, text: res.error || 'Mã ưu đãi không còn hợp lệ với danh sách ghế hiện tại.' });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    show.id,
    cartSeatIds,
    manualVoucherCode,
    phone,
    pendingOrder,
    completedOrder,
    activeRefCode,
    activeRefSeller,
    setAppliedVoucherInfo,
  ]);

  const { subtotal, promoDiscount, partnerDiscountVnd, vatVnd, vatRatePercent, total } =
    useMemo(() => {
      const sub = cartSeatIds.reduce((sum, id) => {
        const seat = SEATS_BY_ID[id];
        return sum + (seat ? getEffectiveSeatPricing(show, seat, showOverrides).price : 0);
      }, 0);

      if (serverTotals && serverTotals.subtotal === sub) {
        return {
          subtotal: serverTotals.subtotal,
          promoDiscount: serverTotals.promoDiscount,
          partnerDiscountVnd: serverTotals.partnerDiscountVnd,
          vatVnd: serverTotals.vatVnd,
          vatRatePercent: serverTotals.vatRatePercent,
          total: serverTotals.total,
        };
      }

      let pDisc = 0;
      let vat = 0;
      let vatRate = 0;
      if (appliedVoucherInfo && appliedVoucherInfo.code === appliedVoucher) {
        pDisc = appliedVoucherInfo.discount;
        vat = appliedVoucherInfo.vatVnd ?? 0;
        vatRate = appliedVoucherInfo.vatRatePercent ?? 0;
      } else if (appliedVoucher && VOUCHERS[appliedVoucher]) {
        const v = VOUCHERS[appliedVoucher];
        pDisc = v.type === 'percent' ? Math.round((sub * v.value) / 100) : v.value;
      }
      const pdVnd =
        partnerDiscount && partnerDiscount.discountVnd > 0
          ? Math.floor((Math.max(0, sub - pDisc) * partnerDiscount.rateBps) / 10000)
          : 0;
      const clampedDisc = Math.min(sub, pDisc + pdVnd);
      return {
        subtotal: sub,
        promoDiscount: pDisc,
        partnerDiscountVnd: pdVnd,
        vatVnd: vat,
        vatRatePercent: vatRate,
        total: Math.max(0, sub - clampedDisc) + vat,
      };
    }, [cartSeatIds, show, showOverrides, appliedVoucher, appliedVoucherInfo, partnerDiscount, serverTotals]);

  if (!isOpen) return null;

  const handleApplyVoucher = async () => {
    const trimmed = voucherInput.trim().toUpperCase();
    if (!trimmed) {
      if (manualVoucherCode) {
        setManualVoucherCode(null);
        setAppliedVoucherInfo(null);
        setVoucherMsg({ ok: true, text: 'Đã gỡ mã ưu đãi thủ công.' });
      }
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
      if (fallback.ok) setManualVoucherCode(trimmed);
      setVoucherMsg({ ok: fallback.ok, text: fallback.message });
      return;
    }
    if (!res.ok || !res.valid || !res.voucherCode) {
      const pd = res.partnerDiscount && res.partnerDiscount.discountVnd > 0 ? res.partnerDiscount : null;
      setPartnerDiscount(pd);
      if (typeof res.subtotal === 'number' && typeof res.total === 'number') {
        const pdAmt = pd?.discountVnd ?? 0;
        setServerTotals({
          subtotal: res.subtotal,
          promoDiscount: 0,
          partnerDiscountVnd: pdAmt,
          discount: pdAmt,
          vatVnd: res.vatVnd ?? 0,
          vatRatePercent: res.vatRatePercent ?? 0,
          total: res.total,
        });
      }
      setManualVoucherCode(null);
      setAppliedVoucherInfo(null);
      setVoucherMsg({ ok: false, text: res.error || 'Mã ưu đãi không hợp lệ cho suất diễn này.' });
      return;
    }
    const pd = res.partnerDiscount && res.partnerDiscount.discountVnd > 0 ? res.partnerDiscount : null;
    setPartnerDiscount(pd);
    const pdAmt = pd?.discountVnd ?? 0;
    const promoAmt = res.promoDiscount ?? Math.max(0, (res.discount || 0) - pdAmt);
    const finalTotal = res.total ?? Math.max(0, subtotal - (res.discount || 0));
    if (typeof res.subtotal === 'number') {
      setServerTotals({
        subtotal: res.subtotal,
        promoDiscount: promoAmt,
        partnerDiscountVnd: pdAmt,
        discount: res.discount || 0,
        vatVnd: res.vatVnd ?? 0,
        vatRatePercent: res.vatRatePercent ?? 0,
        total: finalTotal,
      });
    }
    setManualVoucherCode(res.voucherCode);
    setUpcomingPromoHint(null);
    setAppliedVoucherInfo({
      code: res.voucherCode,
      label: res.voucherLabel || res.voucherCode,
      discount: promoAmt,
      vatVnd: res.vatVnd ?? 0,
      vatRatePercent: res.vatRatePercent ?? 0,
      total: finalTotal,
      autoApplied: false,
    });
    setVoucherMsg({
      ok: true,
      text: `Áp dụng thành công ${res.voucherCode} (${res.voucherLabel || 'Ưu đãi'}) — Giảm ${promoAmt.toLocaleString('vi-VN')}đ`,
    });
  };

  const handleCreatePayOSOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = name.trim();
    const cleanPhone = phone.replace(/[\s.-]/g, '').trim();
    const cleanEmail = email.trim();
    if (!/^(0|\+84)\d{9,10}$/.test(cleanPhone)) {
      setErrorMsg('Vui lòng nhập số điện thoại hợp lệ (VD: 0912345678 hoặc +84912345678).');
      return;
    }
    if (cleanName.length > 0 && cleanName.length < 2) {
      setErrorMsg('Họ và tên cần tối thiểu 2 ký tự (hoặc để trống).');
      return;
    }
    if (cleanEmail.length > 0) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        setErrorMsg('Địa chỉ Email không hợp lệ — vui lòng kiểm tra lại hoặc để trống nếu không dùng Email.');
        return;
      }
      const emailTypo = detectEmailDomainTypo(cleanEmail);
      if (emailTypo) {
        setErrorMsg(
          `Email có vẻ bị gõ nhầm đuôi "@${emailTypo.wrongDomain}" — bạn muốn nhập "${emailTypo.suggestedEmail}" đúng không? Vui lòng kiểm tra lại để nhận được vé.`,
        );
        return;
      }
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
  const completedBeverageVoucher: OrderBeverageVoucher | null = completedOrder
    ? (completedOrder.beverageVoucher ??
      (issuedTickets.length > 0
        ? {
            orderNumber: completedOrder.orderCode,
            voucherCode: getOrderBeverageCode(completedOrder.orderCode),
            scanToken: null,
            totalQuantity: issuedTickets.reduce((s, t) => s + (t.beverageTotal ?? 1), 0),
            redeemedQuantity: issuedTickets.reduce((s, t) => s + (t.beverageRedeemed ?? 0), 0),
            remainingQuantity: issuedTickets.reduce((s, t) => s + (t.beverageRemaining ?? 1), 0),
            status: 'ACTIVE',
            redeemedAt: null,
            redeemedCounter: null,
            seatCount: issuedTickets.length,
            seatCodes: issuedTickets.map((t) => t.seatId),
            pdfUrl: null,
            k80Url: null,
          }
        : null))
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-6">
      <div
        className={`glass-panel w-full ${
          completedOrder ? 'max-w-3xl' : pendingOrder && paymentInfo ? 'max-w-[740px]' : 'max-w-2xl'
        } rounded-t-[28px] sm:rounded-2xl overflow-hidden border border-[#E8B951]/40 shadow-2xl max-h-[92dvh] flex flex-col pb-safe sm:pb-0`}
      >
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
                    return completedOrder.customerEmail ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        <span className="px-2 py-0.5 rounded-full inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-200">
                          <Mail className="w-3 h-3" /> Email vé: Đã xếp hàng gửi
                        </span>
                      </div>
                    ) : null;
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

              <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-3.5 py-2.5 text-xs text-white/85 text-center space-y-1">
                <div>
                  Đơn hàng gồm{' '}
                  <strong className="text-[#F9DE91]">
                    {issuedTickets.length || completedOrder.seatIds.length} Vé vào cổng riêng biệt
                  </strong>{' '}
                  (mỗi vé quét 01 lần tại cổng Check-in) và{' '}
                  <strong className="text-amber-300">
                    01 Mã Vé Nước dùng chung ({completedBeverageVoucher?.totalQuantity ?? completedOrder.seatIds.length} ly nước)
                  </strong>{' '}
                  quét 01 lần tại Quầy Nước (<code>cafe.momangshow.vn</code>).
                </div>
              </div>

              <div className="space-y-5 max-w-2xl mx-auto">
                {/* 1 SINGLE ORDER-LEVEL BEVERAGE VOUCHER CARD */}
                {completedBeverageVoucher && completedBeverageVoucher.totalQuantity > 0 && (
                  <OrderBeverageVoucherCard
                    voucher={completedBeverageVoucher}
                    showTitle={completedOrder.showTitle}
                    showDate={completedOrder.showDateLabel}
                    showTime={completedOrder.showTimeLabel}
                    customerName={completedOrder.customerName}
                    venue={(shows.find((s) => s.id === completedOrder.showId) ?? show)?.venue}
                  />
                )}

                {/* N INDIVIDUAL GATE ENTRY TICKETS (paginated + searchable so 60–100+ ticket orders stay silky-smooth on mobile Safari!) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F9DE91]">
                    <Ticket className="w-4 h-4 shrink-0" />
                    <span>
                      Danh sách {issuedTickets.length} Vé Vào Cổng (mỗi khách 01 vé · quét 01 lần)
                    </span>
                  </div>
                  {completedOrder.orderA4DownloadUrl && issuedTickets.length > 4 && (
                    <a
                      href={completedOrder.orderA4DownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-[#E8B951]/25 hover:bg-[#E8B951]/35 border border-[#E8B951]/55 text-[11px] font-bold text-[#F9DE91] inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" /> Tải trọn bộ {issuedTickets.length} vé A4 (PDF)
                    </a>
                  )}
                </div>

                {issuedTickets.length > 8 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={ticketSeatFilter}
                      onChange={(e) => {
                        setTicketSeatFilter(e.target.value);
                        setVisibleTicketCount(12);
                      }}
                      placeholder="Tìm nhanh theo mã ghế (VD: A1-05, B4, E0)..."
                      className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-xs text-white placeholder:text-white/40 focus:border-[#E8B951] outline-none"
                    />
                    <span className="text-[11px] text-white/65 shrink-0">
                      Khuyên dùng nút <strong>Tải trọn bộ vé A4 (PDF)</strong> cho đơn đoàn lớn.
                    </span>
                  </div>
                )}

                {(() => {
                  const q = ticketSeatFilter.trim().toLowerCase();
                  const filteredTickets = q
                    ? issuedTickets.filter(
                        (t) =>
                          t.seatId.toLowerCase().includes(q) ||
                          t.ticketCode.toLowerCase().includes(q) ||
                          t.zoneLabel.toLowerCase().includes(q)
                      )
                    : issuedTickets;
                  const slicedTickets = filteredTickets.slice(0, visibleTicketCount);
                  const remaining = Math.max(0, filteredTickets.length - slicedTickets.length);
                  const matchedShow = shows.find((s) => s.id === completedOrder.showId) ?? show;
                  const isBulkOrder = issuedTickets.length > 4;

                  return (
                    <>
                      {slicedTickets.map((t) => (
                        <MoMangETicketCard
                          key={t.ticketCode}
                          ticket={t}
                          showTitle={completedOrder.showTitle}
                          showDate={completedOrder.showDateLabel}
                          showTime={completedOrder.showTimeLabel}
                          venue={matchedShow?.venue}
                          posterImage={matchedShow?.posterImage}
                          showTerms={issuedTickets.length === 1}
                          hidePerTicketDrinkStub={Boolean(completedBeverageVoucher)}
                          disableAutoPreRender={isBulkOrder}
                          orderBeverageSummary={
                            completedBeverageVoucher
                              ? {
                                  voucherCode: completedBeverageVoucher.voucherCode,
                                  totalQuantity: completedBeverageVoucher.totalQuantity,
                                  seatCount: completedBeverageVoucher.seatCount,
                                }
                              : null
                          }
                        />
                      ))}

                      {filteredTickets.length === 0 && (
                        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-center text-xs text-white/65">
                          Không tìm thấy vé nào khớp với &ldquo;{ticketSeatFilter}&rdquo;.
                        </div>
                      )}

                      {remaining > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setVisibleTicketCount((c) => c + 10)}
                            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-[#F9DE91] cursor-pointer"
                          >
                            Xem thêm {Math.min(10, remaining)} vé (còn {remaining} vé)
                          </button>
                          {remaining <= 20 && (
                            <button
                              type="button"
                              onClick={() => setVisibleTicketCount(filteredTickets.length)}
                              className="px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-white/80 cursor-pointer"
                            >
                              Hiện tất cả ({filteredTickets.length})
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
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
                {completedOrder.backendSource === 'huy' && completedOrder.customerEmail && (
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
               STEP 2: OFFICIAL PAYOS BRANDED VIETQR PAYMENT SCREEN
               ============================================================== */
            <div className="space-y-3">
              <PayosVietQrCard
                order={pendingOrder}
                payment={paymentInfo}
                remainingTimer={formatTimer(paymentInfo.expiresAt - now)}
                remainingMs={Math.max(0, paymentInfo.expiresAt - now)}
                cancelling={cancellingPending}
                simulating={simulatingPay}
                onCancel={() => void handleCancelPendingOrder()}
                onSimulatePaid={() => void handleSimulatePayOSPaid()}
              />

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
                    Mã giới thiệu: <strong className="font-mono text-white">{activeRefCode}</strong>
                    {activeRefSeller
                      ? ` (${activeRefSeller.fullName} · ${activeRefSeller.role})`
                      : ''}
                  </span>
                </div>
              )}

              {/* Selected Seats */}
              <div className="rounded-xl p-3 bg-white/[0.03] border border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F9DE91]">
                    Ghế đã chọn ({cartSeatIds.length}) — {cartSeatIds.length} vé vào cổng + 01 mã nước ({cartSeatIds.length} ly)
                  </span>
                  {cartSeatIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[10.5px] font-semibold text-amber-200">
                      <Coffee className="w-3 h-3" /> {cartSeatIds.length} ly nước (01 mã)
                    </span>
                  )}
                </div>
                {cartSeatIds.length === 0 ? (
                  <div className="text-xs text-[#A1A8B3]">Chưa có ghế nào trong giỏ vé.</div>
                ) : (
                  <div
                    className={`divide-y divide-white/5 ${
                      cartSeatIds.length > 6 ? 'max-h-[210px] sm:max-h-[240px] overflow-y-auto pr-1' : ''
                    }`}
                  >
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      const eff = getEffectiveSeatPricing(show, seat, showOverrides);
                      const zi = getSeatZoneInfo(seat, eff.tier);
                      return (
                        <div key={id} className="py-1.5 flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: getShowTierColor(show, eff.tier) }}
                              />
                              <span className="font-bold text-white">{seat.id}</span>
                              <span className="text-[#A1A8B3]">
                                Khu {formatDisplayZoneLabel(seat.zoneLabel)} • {eff.tier}
                              </span>
                              {eff.hasCustomPrice && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F9DE91] text-[9.5px] font-semibold">
                                  Giá riêng
                                </span>
                              )}
                            </div>
                            <div
                              className={`text-[10px] leading-snug mt-0.5 pl-4 ${
                                zi.limitedSightline ? 'text-amber-200/85' : 'text-white/50'
                              }`}
                            >
                              {zi.compactLine}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0 pt-0.5">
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

              {/* Logged-in CTV Upfront Chiết Khấu Banner (ONLY shown when backend returns partnerDiscount > 0 for CTV JWT) */}
              {partnerDiscount && partnerDiscountVnd > 0 && (
                <div className="rounded-xl p-3 bg-emerald-500/18 border border-emerald-400/50 space-y-1.5 text-xs text-emerald-100">
                  <div className="flex items-start gap-2.5">
                    <UserCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-emerald-200">
                        Tự động áp dụng {partnerDiscount.label} ·{' '}
                        <span className="font-mono text-white">{partnerDiscount.agencyCode}</span>
                      </div>
                      <div className="text-[11px] text-emerald-100/90 mt-0.5">
                        Đã trừ thẳng{' '}
                        <strong className="text-white">-{partnerDiscountVnd.toLocaleString('vi-VN')}đ</strong>{' '}
                        vào mã VietQR PayOS (đối soát cuối tháng = 0đ).
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg bg-amber-500/20 border border-amber-400/45 px-2.5 py-1.5 text-[11px] text-amber-100 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>
                      <strong>Lưu ý quan trọng:</strong> Mã QR này đã trừ chiết khấu dành riêng cho CTV tự thanh toán hộ —{' '}
                      <strong className="text-amber-200 underline">KHÔNG gửi ảnh QR chiết khấu này cho khách lẻ</strong>. Muốn gửi khách tự CK 100% giá niêm yết, hãy gửi <strong>Link Affiliate (?ref)</strong>.
                    </span>
                  </div>
                </div>
              )}

              {/* Auto-Applied Bulk Promotion Banner or Upcoming Threshold Hint */}
              {appliedVoucherInfo?.autoApplied && promoDiscount > 0 && (
                <div className="rounded-xl p-3 bg-emerald-500/15 border border-emerald-400/45 flex items-start gap-2.5 text-xs text-emerald-100">
                  <Gift className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-emerald-200">
                      Tự động áp dụng ưu đãi đoàn: <span className="font-mono text-white">{appliedVoucherInfo.code}</span>
                    </div>
                    <div className="text-[11px] text-emerald-100/90 mt-0.5">
                      {appliedVoucherInfo.label} — đã tự động giảm{' '}
                      <strong className="text-white">-{promoDiscount.toLocaleString('vi-VN')}đ</strong> trước khi sinh mã VietQR PayOS.
                    </div>
                  </div>
                </div>
              )}

              {!appliedVoucher && upcomingPromoHint && (
                <div className="rounded-xl px-3 py-2 bg-amber-500/12 border border-amber-400/35 flex items-center gap-2 text-[11.5px] text-amber-200">
                  <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{upcomingPromoHint.message}</span>
                </div>
              )}

              {/* Voucher */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#A1A8B3] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#E8B951]" />
                  {isHuyBackendActive()
                    ? 'Mã giảm giá / Ưu đãi (ưu đãi đoàn tự động áp dụng khi đủ điều kiện)'
                    : 'Mã ưu đãi (thử: MOMANG10, TAMDAO50K, VVIP2026)'}
                </label>
                <div className="flex gap-2">
                  <input
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="Nhập mã giảm giá khác nếu có..."
                    className="flex-1 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/40 border border-white/15 text-[14px] sm:text-xs text-white focus:border-[#E8B951] outline-none uppercase"
                  />
                  <button
                    type="button"
                    disabled={validatingVoucher}
                    onClick={() => void handleApplyVoucher()}
                    className="px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F9DE91] cursor-pointer disabled:opacity-50"
                  >
                    {validatingVoucher ? 'Đang kiểm tra...' : manualVoucherCode && !voucherInput.trim() ? 'Gỡ mã' : 'Áp dụng'}
                  </button>
                </div>
                {voucherMsg && !appliedVoucherInfo?.autoApplied && (
                  <div className={`text-[11px] ${voucherMsg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                    {voucherMsg.text}
                  </div>
                )}
              </div>

              {/* Customer Details — Name on LEFT (natural Vietnamese order), Phone (required) on RIGHT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#A1A8B3] block mb-1">Họ và tên (tùy chọn)</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Nguyễn Văn An (không bắt buộc)"
                    autoComplete="name"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/40 border border-white/15 text-[14px] sm:text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#A1A8B3] block mb-1">
                    Số điện thoại (nhận vé Zalo OA) <span className="text-[#F9DE91]">*</span>
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912 345 678"
                    autoComplete="tel"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl bg-black/40 border border-[#E8B951]/45 text-[14px] sm:text-xs text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <SmartEmailInput
                    id="booking-email"
                    required={false}
                    value={email}
                    onChange={setEmail}
                  />
                  {sellerAccountEmail && (
                    <p className="mt-1 text-[10.5px] leading-snug text-emerald-300/90">
                      {email.trim().toLowerCase() === sellerAccountEmail.toLowerCase()
                        ? `Đang điền sẵn email tài khoản CTV (${sellerAccountEmail}) để tự động nhận vé — bạn có thể đổi sang email khách hàng nếu muốn.`
                        : !email.trim()
                          ? `Nếu để trống ô Email, vé điện tử sẽ tự động gửi về email tài khoản CTV (${sellerAccountEmail}).`
                          : `Vé sẽ gửi về email vừa nhập (${email.trim()}).`}
                    </p>
                  )}
                </div>
              </div>

              {/* Pricing Summary — ALWAYS 100% customer payable amount (partner commission reconciled at month-end) */}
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
                {promoDiscount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>
                      Giảm giá ({appliedVoucher}
                      {appliedVoucherInfo?.autoApplied ? ' · Tự động' : ''}):
                    </span>
                    <span>-{promoDiscount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
                {partnerDiscount && partnerDiscountVnd > 0 && (
                  <div className="flex justify-between text-emerald-300 font-semibold">
                    <span>
                      {partnerDiscount.label} ({partnerDiscount.agencyCode}):
                    </span>
                    <span>-{partnerDiscountVnd.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
                {vatVnd > 0 && (
                  <div className="flex justify-between text-[#A1A8B3]">
                    <span>Thuế VAT ({vatRatePercent}%):</span>
                    <span>+{vatVnd.toLocaleString('vi-VN')}đ</span>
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

              <div className="sticky bottom-0 z-10 -mx-4 px-4 pt-2.5 pb-1 bg-gradient-to-t from-[#090F1A] via-[#090F1A]/95 to-transparent sm:static sm:mx-0 sm:px-0 sm:pt-0 sm:pb-0 sm:bg-none">
                <button
                  type="submit"
                  disabled={submitting || cartSeatIds.length === 0}
                  className="gold-cta w-full py-3 rounded-xl font-bold text-sm disabled:opacity-45 cursor-pointer flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {submitting ? 'Đang khởi tạo mã VietQR PayOS...' : 'Tạo mã VietQR thanh toán PayOS'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
