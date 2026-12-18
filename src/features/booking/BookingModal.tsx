import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Info,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  computeOrderPricing,
  formatCountdown,
  formatVnd,
  validateCustomerInfo,
} from '@/features/booking-2d/bookingSelectors';
import { TIER_DESIGN_2D } from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder } from '@/types/venue';

export function BookingModal() {
  const isOpen = useVenueStore((s) => s.isBookingModalOpen);
  const setOpen = useVenueStore((s) => s.setBookingModalOpen);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const appliedVoucher = useVenueStore((s) => s.appliedVoucher);
  const checkoutCustomer = useVenueStore((s) => s.checkoutCustomer);

  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const setCheckoutCustomer = useVenueStore((s) => s.setCheckoutCustomer);
  const completeDemoCheckout = useVenueStore((s) => s.completeDemoCheckout);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);

  const submitLockRef = useRef(false);

  const [name, setName] = useState(() => checkoutCustomer?.name ?? '');
  const [phone, setPhone] = useState(() => checkoutCustomer?.phone ?? '');
  const [email, setEmail] = useState(() => checkoutCustomer?.email ?? '');
  const [touched, setTouched] = useState<{ name?: boolean; phone?: boolean; email?: boolean }>({});
  const [voucherExpanded, setVoucherExpanded] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherMsg, setVoucherMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<BookingOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) {
      submitLockRef.current = false;
      setCompletedOrder(null);
      setQrDataUrl(null);
      setErrorMsg(null);
      setSubmitting(false);
      return;
    }
    if (checkoutCustomer) {
      setName((prev) => prev || checkoutCustomer.name);
      setPhone((prev) => prev || checkoutCustomer.phone);
      setEmail((prev) => prev || checkoutCustomer.email);
    }
    const timer = setInterval(() => {
      setNow(Date.now());
      if (holdExpiresAt !== null) {
        expireHoldIfNeeded();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, checkoutCustomer, holdExpiresAt, expireHoldIfNeeded]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, setOpen]);

  useEffect(() => {
    if (!completedOrder) return;
    let cancelled = false;
    void QRCode.toDataURL(completedOrder.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [completedOrder]);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const { subtotal, discount, finalTotal } = useMemo(
    () => computeOrderPricing(cartSeatIds, show, appliedVoucher),
    [cartSeatIds, show, appliedVoucher]
  );

  const validation = useMemo(
    () => validateCustomerInfo({ name, phone, email }),
    [name, phone, email]
  );

  if (!isOpen) return null;

  const holdRemainingMs = holdExpiresAt ? Math.max(0, holdExpiresAt - now) : 0;
  const isHoldUrgent = holdExpiresAt !== null && holdRemainingMs > 0 && holdRemainingMs <= 120_000;

  const handleApplyVoucher = () => {
    const res = applyVoucherCode(voucherInput);
    setVoucherMsg({ ok: res.ok, text: res.message });
  };

  const handleClearVoucher = () => {
    const res = applyVoucherCode('');
    setVoucherInput('');
    setVoucherMsg({ ok: res.ok, text: res.message });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setErrorMsg(null);
    setTouched({ name: true, phone: true, email: true });
    if (!validation.valid) {
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    const trimmedCustomer = {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
    };
    setCheckoutCustomer({
      ...trimmedCustomer,
      paymentMethod: checkoutCustomer?.paymentMethod ?? 'qr-demo',
    });

    const res = await completeDemoCheckout(trimmedCustomer);
    submitLockRef.current = false;
    setSubmitting(false);

    if (!res.ok || !res.order) {
      setErrorMsg(res.error || 'Không thể hoàn tất xác nhận đơn đặt vé mẫu. Vui lòng thử lại.');
      return;
    }
    setCompletedOrder(res.order);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-6"
    >
      <div className="bg-[#38383D] border border-[#48484E] text-white w-full max-w-2xl rounded-t-[10px] sm:rounded-[10px] overflow-hidden max-h-[92dvh] flex flex-col tb-sheet-anim">
        {/* Modal Header & Flow Progress */}
        <div className="px-5 sm:px-6 pt-4 pb-3.5 bg-[#18181B] border-b border-[#48484E] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[18px] sm:text-[20px] font-bold text-white leading-tight truncate">
                {completedOrder ? 'Xác nhận vé điện tử (Demo)' : 'Thông tin đặt vé'}
              </h2>
              <p className="text-[12.5px] text-[#B8B8C0] truncate mt-0.5">
                {show.title} • {show.dateLabel} ({show.timeLabel})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-10 h-10 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Đóng cửa sổ đặt vé"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Stage Stepper */}
          <div className="flex items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 text-[#2DC275] font-semibold">
              <span className="w-5 h-5 rounded-full bg-[#2DC275] text-[#18181B] flex items-center justify-center">
                <Check className="w-3 h-3 stroke-[2.8]" />
              </span>
              <span>Chọn ghế</span>
            </div>
            <div className="flex-1 h-px bg-[#4B4B50]" />
            <div className="inline-flex items-center gap-1.5 font-semibold text-[#2DC275]">
              <span className="w-5 h-5 rounded-full bg-[#2DC275] text-[#18181B] flex items-center justify-center text-[11px] font-bold">
                {completedOrder ? <Check className="w-3 h-3 stroke-[2.8]" /> : '2'}
              </span>
              <span>Thông tin &amp; Xác nhận</span>
            </div>
            <div className="flex-1 h-px bg-[#4B4B50]" />
            <div
              className={`inline-flex items-center gap-1.5 ${
                completedOrder ? 'text-[#2DC275] font-semibold' : 'text-[#92929D]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  completedOrder
                    ? 'bg-[#2DC275] text-[#18181B]'
                    : 'bg-[#27272A] border border-[#48484E] text-[#92929D]'
                }`}
              >
                3
              </span>
              <span>Hoàn tất</span>
            </div>
          </div>
        </div>

        {/* Body */}
        {completedOrder ? (
          <div className="flex flex-col flex-1 min-h-0 bg-[#27272A]">
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="flex flex-col items-center text-center space-y-3.5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[8px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-[12.5px] font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Đặt vé mẫu thành công — Đã lưu vào mục Vé của tôi</span>
                </div>

                {/* Dark E-Ticket Card */}
                <div className="w-full max-w-md rounded-[10px] bg-[#38383D] border border-[#48484E] overflow-hidden">
                  <div className="h-1.5 w-full bg-[#2DC275]" />
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#4B4B50]">
                      <MoMangLogo compact tone="light" />
                      <span className="px-2.5 py-1 rounded-[6px] bg-[#27272A] border border-[#48484E] text-[#2DC275] text-[11px] font-semibold">
                        Vé điện tử (Demo)
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="text-[17px] font-bold text-white leading-snug">
                        {completedOrder.showTitle}
                      </div>
                      <div className="text-[12.5px] text-[#2DC275] font-medium mt-0.5">
                        {completedOrder.showDateLabel} • {completedOrder.showTimeLabel}
                      </div>
                    </div>

                    {qrDataUrl && (
                      <div className="my-3.5 inline-flex p-2.5 rounded-[8px] bg-white">
                        <img
                          src={qrDataUrl}
                          alt={`QR vé ${completedOrder.orderCode}`}
                          className="w-36 h-36 sm:w-40 sm:h-40"
                        />
                      </div>
                    )}

                    <div>
                      <span className="inline-block px-3.5 py-1 rounded-[6px] bg-[#27272A] border border-[#48484E] text-[12.5px] font-mono font-bold text-[#2DC275] tracking-wider">
                        {completedOrder.orderCode}
                      </span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-dashed border-[#4B4B50] text-left text-[12.5px] space-y-1.5 text-[#B8B8C0]">
                      <div className="flex justify-between gap-3">
                        <span>Người nhận vé</span>
                        <span className="font-semibold text-white text-right">
                          {completedOrder.customerName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Số điện thoại</span>
                        <span className="tabular-nums font-medium text-white">
                          {completedOrder.customerPhone}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="shrink-0">Vị trí ghế</span>
                        <span className="font-semibold text-[#2DC275] text-right">
                          {completedOrder.seatIds.join(', ')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 pt-2 border-t border-[#4B4B50]">
                        <span className="font-medium text-white">Tổng thanh toán (Demo)</span>
                        <span className="font-bold text-[#2DC275] tabular-nums text-[15px]">
                          {formatVnd(completedOrder.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-[#18181B] border-t border-[#48484E] pb-safe sm:pb-4 shrink-0 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-11 px-4 rounded-[8px] tb-btn-secondary text-[13.5px] font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <div className="flex items-center gap-2.5 flex-1 sm:flex-none justify-end">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`Ve-MoMangShow-${completedOrder.orderCode}.png`}
                    className="tb-btn-secondary h-11 px-4 rounded-[8px] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4 text-[#2DC275]" />
                    <span>Tải mã QR</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setActiveNav('my-tickets');
                  }}
                  className="tb-btn-primary h-11 px-5 rounded-[8px] text-[13.5px] font-bold text-[#18181B] inline-flex items-center justify-center cursor-pointer"
                >
                  Xem trong Vé của tôi
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} noValidate className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-[#27272A]">
              {/* Hold Countdown Banner */}
              {holdExpiresAt && cartSeatIds.length > 0 && (
                <div
                  className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-[8px] border text-[13px] ${
                    isHoldUrgent
                      ? 'bg-[#FF5757]/15 border-[#FF5757]/45 text-[#FF5757]'
                      : 'bg-[#FFB547]/15 border-[#FFB547]/45 text-[#FFB547]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Vị trí ngồi của bạn đang được giữ trong</span>
                  </span>
                  <span className="font-mono font-bold text-[14px] tabular-nums shrink-0">
                    {formatCountdown(holdRemainingMs)}
                  </span>
                </div>
              )}

              {/* Order Summary Seats */}
              <div className="rounded-[10px] bg-[#38383D] border border-[#48484E] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-semibold text-white tabular-nums">
                    Tóm tắt vị trí đã chọn ({cartSeatIds.length} ghế)
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="text-xs font-semibold text-[#2DC275] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Quay lại chọn ghế</span>
                  </button>
                </div>

                {cartSeatIds.length === 0 ? (
                  <div className="text-[13px] text-[#B8B8C0] py-2">
                    Chưa có ghế nào trong giỏ. Bạn có thể quay lại sơ đồ để chọn vị trí ngồi.
                  </div>
                ) : (
                  <div className="divide-y divide-[#4B4B50]">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      const td = TIER_DESIGN_2D[seat.tier];
                      return (
                        <div
                          key={id}
                          className="py-2 flex items-center justify-between gap-2 text-[13.5px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-[4px] shrink-0"
                              style={{ backgroundColor: td.fill }}
                            />
                            <span className="font-bold text-white">Ghế {seat.id}</span>
                            <span className="text-[#B8B8C0] text-[12.5px] truncate">
                              Khu {seat.zoneLabel} • {td.shortLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-semibold text-white tabular-nums">
                              {formatVnd(show.tierPrices[seat.tier])}
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="p-1.5 rounded-[6px] text-[#92929D] hover:text-[#FF5757] hover:bg-[#FF5757]/15 transition cursor-pointer"
                              aria-label={`Xóa ghế ${id}`}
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

              {/* Customer Information Form */}
              <div className="rounded-[10px] bg-[#38383D] border border-[#48484E] p-4 space-y-3.5">
                <h3 className="text-[14px] font-bold text-white">Thông tin người đặt vé</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="booking-name"
                      className="block text-[13px] font-medium text-white mb-1.5"
                    >
                      Họ và tên <span className="text-[#FF5757]">*</span>
                    </label>
                    <input
                      id="booking-name"
                      name="customerName"
                      type="text"
                      value={name}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nhập họ và tên người tham dự"
                      aria-invalid={Boolean(touched.name && validation.errors.name)}
                      className={`w-full h-[46px] rounded-[8px] tb-input px-3.5 text-[14px] ${
                        touched.name && validation.errors.name
                          ? 'border-[#FF5757] focus:border-[#FF5757]'
                          : ''
                      }`}
                    />
                    {touched.name && validation.errors.name && (
                      <p className="mt-1 text-xs text-[#FF5757]">{validation.errors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-phone"
                      className="block text-[13px] font-medium text-white mb-1.5"
                    >
                      Số điện thoại <span className="text-[#FF5757]">*</span>
                    </label>
                    <input
                      id="booking-phone"
                      name="customerPhone"
                      type="tel"
                      value={phone}
                      onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ví dụ: 0912345678"
                      aria-invalid={Boolean(touched.phone && validation.errors.phone)}
                      className={`w-full h-[46px] rounded-[8px] tb-input px-3.5 text-[14px] tabular-nums ${
                        touched.phone && validation.errors.phone
                          ? 'border-[#FF5757] focus:border-[#FF5757]'
                          : ''
                      }`}
                    />
                    {touched.phone && validation.errors.phone && (
                      <p className="mt-1 text-xs text-[#FF5757]">{validation.errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-email"
                      className="block text-[13px] font-medium text-white mb-1.5"
                    >
                      Email nhận vé điện tử <span className="text-[#FF5757]">*</span>
                    </label>
                    <input
                      id="booking-email"
                      name="customerEmail"
                      type="email"
                      value={email}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ten@email.com"
                      aria-invalid={Boolean(touched.email && validation.errors.email)}
                      className={`w-full h-[46px] rounded-[8px] tb-input px-3.5 text-[14px] ${
                        touched.email && validation.errors.email
                          ? 'border-[#FF5757] focus:border-[#FF5757]'
                          : ''
                      }`}
                    />
                    {touched.email && validation.errors.email && (
                      <p className="mt-1 text-xs text-[#FF5757]">{validation.errors.email}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible Voucher Section */}
              <div className="rounded-[10px] bg-[#38383D] border border-[#48484E] p-3.5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setVoucherExpanded((v) => !v)}
                  className="w-full flex items-center justify-between text-[13.5px] font-medium text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#2DC275]" />
                    <span>Mã ưu đãi</span>
                    {appliedVoucher && (
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-xs font-semibold">
                        {appliedVoucher}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#B8B8C0] transition-transform ${
                      voucherExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {(voucherExpanded || Boolean(appliedVoucher)) && (
                  <div className="space-y-2 pt-1">
                    {appliedVoucher && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[#2DC275]/10 border border-[#2DC275]/35 text-xs">
                        <span className="text-[#E4E4E7] font-medium">
                          Đang áp dụng:{' '}
                          <span className="font-bold text-[#2DC275]">{appliedVoucher}</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleClearVoucher}
                          className="px-2.5 py-1 rounded-[6px] bg-[#27272A] hover:bg-[#45454A] border border-[#48484E] text-[#E4E4E7] hover:text-white font-semibold shrink-0 cursor-pointer transition"
                        >
                          Gỡ mã
                        </button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        id="booking-voucher"
                        name="voucherCode"
                        type="text"
                        value={voucherInput}
                        onChange={(e) => setVoucherInput(e.target.value)}
                        placeholder="Nhập mã (VD: MOMANG10, TAMDAO50K, VVIP2026)"
                        className="flex-1 min-w-0 h-11 rounded-[8px] tb-input px-3.5 text-[13.5px] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        className="tb-btn-secondary h-11 px-4 rounded-[8px] text-[13px] font-semibold shrink-0 cursor-pointer"
                      >
                        Áp dụng
                      </button>
                    </div>
                    {voucherMsg && (
                      <p
                        className={`text-xs font-medium ${
                          voucherMsg.ok ? 'text-[#2DC275]' : 'text-[#FF5757]'
                        }`}
                      >
                        {voucherMsg.text}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Payment Summary */}
              {cartSeatIds.length > 0 && (
                <div className="rounded-[10px] bg-[#38383D] border border-[#48484E] p-4 text-[13.5px] space-y-2">
                  <div className="flex justify-between text-[#B8B8C0]">
                    <span className="tabular-nums">Tạm tính ({cartSeatIds.length} ghế)</span>
                    <span className="tabular-nums font-medium text-white">
                      {formatVnd(subtotal)}
                    </span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#2DC275] font-medium">
                      <span>Giảm giá ({appliedVoucher})</span>
                      <span className="tabular-nums">-{formatVnd(discount)}</span>
                    </div>
                  )}
                  <div className="pt-2.5 border-t border-[#4B4B50] flex justify-between items-baseline">
                    <span className="text-[15px] font-semibold text-white">Tổng thanh toán</span>
                    <span className="text-[20px] font-bold text-[#2DC275] tabular-nums">
                      {formatVnd(finalTotal)}
                    </span>
                  </div>
                </div>
              )}

              {/* Honest Demo Notice */}
              <div className="flex items-start gap-2.5 rounded-[8px] p-3.5 bg-[#38383D] border border-[#48484E] text-xs leading-relaxed text-[#B8B8C0]">
                <Info className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold text-white">Chế độ đặt vé Demo:</strong> Đơn
                  hàng minh họa quy trình giữ ghế và phát hành vé điện tử QR, không phát sinh giao
                  dịch thu tiền thực tế.
                </span>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-[8px] p-3 bg-[#FF5757]/15 border border-[#FF5757]/45 text-[13px] text-[#FF5757] font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Sticky Footer Actions */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#18181B] border-t border-[#48484E] pb-safe sm:pb-4 shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-[48px] px-4 rounded-[8px] tb-btn-secondary text-[14px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Chọn thêm ghế</span>
              </button>

              <button
                type="submit"
                disabled={submitting || cartSeatIds.length === 0}
                className="tb-btn-primary flex-1 h-[48px] px-5 rounded-[8px] font-bold text-[15px] text-[#18181B] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Ticket className="w-4 h-4" />
                <span>{submitting ? 'Đang tạo vé điện tử...' : 'Xác nhận đặt vé (Demo)'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
