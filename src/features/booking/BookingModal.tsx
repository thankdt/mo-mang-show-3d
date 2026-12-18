import { useEffect, useMemo, useState } from 'react';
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
import { VOUCHERS } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { formatVnd, TIER_DESIGN_2D } from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder } from '@/types/venue';

function formatTimer(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function validateCustomerFields(values: { name: string; phone: string; email: string }) {
  const errors: { name?: string; phone?: string; email?: string } = {};
  if (!values.name.trim() || values.name.trim().length < 2) {
    errors.name = 'Vui lòng nhập họ và tên người nhận vé.';
  }
  const cleanPhone = values.phone.replace(/[\s.-]/g, '');
  if (!cleanPhone) {
    errors.phone = 'Vui lòng nhập số điện thoại liên hệ.';
  } else if (!/^\+?\d{9,12}$/.test(cleanPhone)) {
    errors.phone = 'Số điện thoại chưa đúng định dạng (9–11 chữ số).';
  }
  if (!values.email.trim()) {
    errors.email = 'Vui lòng nhập địa chỉ email nhận vé điện tử.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Địa chỉ email chưa đúng định dạng (ví dụ: ten@email.com).';
  }
  return errors;
}

export function BookingModal() {
  const isOpen = useVenueStore((s) => s.isBookingModalOpen);
  const setOpen = useVenueStore((s) => s.setBookingModalOpen);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const appliedVoucher = useVenueStore((s) => s.appliedVoucher);

  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const applyVoucherCode = useVenueStore((s) => s.applyVoucherCode);
  const completeDemoCheckout = useVenueStore((s) => s.completeDemoCheckout);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);

  const [name, setName] = useState('Nguyễn Minh Anh');
  const [phone, setPhone] = useState('0912345678');
  const [email, setEmail] = useState('khachhang@momangshow.vn');
  const [touched, setTouched] = useState<{ name?: boolean; phone?: boolean; email?: boolean }>({});
  const [voucherExpanded, setVoucherExpanded] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherMsg, setVoucherMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<BookingOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!isOpen) {
      setCompletedOrder(null);
      setQrDataUrl(null);
      setErrorMsg(null);
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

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
    void QRCode.toDataURL(completedOrder.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#153D33', light: '#FFFFFF' },
    }).then(setQrDataUrl);
  }, [completedOrder]);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const { subtotal, discount, total } = useMemo(() => {
    const sub = cartSeatIds.reduce((sum, id) => {
      const seat = SEATS_BY_ID[id];
      return sum + (seat ? show.tierPrices[seat.tier] : 0);
    }, 0);
    let disc = 0;
    if (sub > 0 && appliedVoucher && VOUCHERS[appliedVoucher]) {
      const v = VOUCHERS[appliedVoucher];
      disc = v.type === 'percent' ? Math.round((sub * v.value) / 100) : v.value;
    }
    return { subtotal: sub, discount: disc, total: Math.max(0, sub - disc) };
  }, [cartSeatIds, show, appliedVoucher]);

  const fieldErrors = useMemo(
    () => validateCustomerFields({ name, phone, email }),
    [name, phone, email]
  );

  if (!isOpen) return null;

  const holdRemainingMs = holdExpiresAt ? Math.max(0, holdExpiresAt - now) : 0;
  const isHoldUrgent = holdExpiresAt !== null && holdRemainingMs > 0 && holdRemainingMs <= 120_000;

  const handleApplyVoucher = () => {
    const res = applyVoucherCode(voucherInput);
    setVoucherMsg({ ok: res.ok, text: res.message });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setTouched({ name: true, phone: true, email: true });
    if (fieldErrors.name || fieldErrors.phone || fieldErrors.email) {
      return;
    }
    setSubmitting(true);
    const res = await completeDemoCheckout({
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
    });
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#171B19]/40 backdrop-blur-[2px] p-0 sm:p-6"
    >
      <div className="bg-white border border-[#E5E8E5] w-full max-w-2xl rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col mm-sheet-anim">
        {/* Modal Header & Flow Progress */}
        <div className="px-5 sm:px-6 pt-4 pb-3.5 bg-white border-b border-[#E5E8E5] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-editorial text-[20px] sm:text-[22px] font-semibold text-[#171B19] leading-tight truncate">
                {completedOrder ? 'Xác nhận vé điện tử' : 'Thông tin đặt vé'}
              </h2>
              <p className="text-[12.5px] text-[#5B6661] truncate mt-0.5">
                {show.title} • {show.dateLabel} ({show.timeLabel})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-10 h-10 rounded-xl bg-[#F2F4F0] hover:bg-[#E5E8E5] text-[#5B6661] hover:text-[#171B19] flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Đóng cửa sổ đặt vé"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Clean 3-Stage Stepper Matching Actual Flow */}
          <div className="flex items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 text-[#153D33] font-medium">
              <span className="w-5 h-5 rounded-full bg-[#E9F1ED] text-[#153D33] flex items-center justify-center">
                <Check className="w-3 h-3 stroke-[2.6]" />
              </span>
              <span>Chọn ghế</span>
            </div>
            <div className="flex-1 h-px bg-[#E5E8E5]" />
            <div
              className={`inline-flex items-center gap-1.5 font-semibold ${
                completedOrder ? 'text-[#153D33]' : 'text-[#171B19]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                  completedOrder
                    ? 'bg-[#E9F1ED] text-[#153D33]'
                    : 'bg-[#153D33] text-white'
                }`}
              >
                {completedOrder ? <Check className="w-3 h-3 stroke-[2.6]" /> : '2'}
              </span>
              <span>Thông tin &amp; Xác nhận</span>
            </div>
            <div className="flex-1 h-px bg-[#E5E8E5]" />
            <div
              className={`inline-flex items-center gap-1.5 ${
                completedOrder ? 'text-[#153D33] font-semibold' : 'text-[#87918C]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                  completedOrder
                    ? 'bg-[#153D33] text-white'
                    : 'bg-[#F2F4F0] text-[#87918C]'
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
          <div className="flex flex-col flex-1 min-h-0 bg-[#F7F7F4]">
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="flex flex-col items-center text-center space-y-3">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#E9F1ED] text-[#153D33] text-[12.5px] font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#24835C] shrink-0" />
                  <span>Đặt vé mẫu thành công — Vé đã được lưu vào mục Vé của tôi</span>
                </div>

                {/* Quiet-Luxury E-Ticket Card */}
                <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E8E5] shadow-card overflow-hidden">
                  <div className="h-1.5 w-full bg-[#153D33]" />
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E8E5]">
                      <MoMangLogo compact tone="dark" />
                      <span className="px-2.5 py-1 rounded-md bg-[#F8F3EA] text-[#876128] text-[11px] font-semibold">
                        Vé điện tử (Demo)
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="font-editorial text-[18px] font-semibold text-[#171B19] leading-snug">
                        {completedOrder.showTitle}
                      </div>
                      <div className="text-[12.5px] text-[#5B6661] mt-0.5">
                        {completedOrder.showDateLabel} • {completedOrder.showTimeLabel}
                      </div>
                    </div>

                    {qrDataUrl && (
                      <div className="my-3 inline-flex p-2.5 rounded-2xl bg-[#FAFBF9] border border-[#E5E8E5]">
                        <img
                          src={qrDataUrl}
                          alt={`QR vé ${completedOrder.orderCode}`}
                          className="w-36 h-36 sm:w-40 sm:h-40"
                        />
                      </div>
                    )}

                    <div>
                      <span className="inline-block px-3.5 py-1 rounded-lg bg-[#F2F4F0] text-[12.5px] font-mono font-bold text-[#171B19] tracking-wider">
                        {completedOrder.orderCode}
                      </span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-dashed border-[#D0D7D2] text-left text-[12.5px] space-y-1.5 text-[#5B6661]">
                      <div className="flex justify-between gap-3">
                        <span>Người nhận vé</span>
                        <span className="font-semibold text-[#171B19] text-right">
                          {completedOrder.customerName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Số điện thoại</span>
                        <span className="tabular-nums font-medium text-[#171B19]">
                          {completedOrder.customerPhone}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="shrink-0">Vị trí ghế</span>
                        <span className="font-semibold text-[#153D33] text-right">
                          {completedOrder.seatIds.join(', ')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 pt-2 border-t border-[#E5E8E5]">
                        <span className="font-medium text-[#171B19]">Tổng thanh toán (Demo)</span>
                        <span className="font-bold text-[#153D33] tabular-nums text-[15px]">
                          {formatVnd(completedOrder.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-[#E5E8E5] pb-safe sm:pb-4 shrink-0 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-11 px-4 rounded-xl btn-secondary text-[13.5px] font-medium cursor-pointer"
              >
                Đóng
              </button>
              <div className="flex items-center gap-2.5 flex-1 sm:flex-none justify-end">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`Ve-MoMangShow-${completedOrder.orderCode}.png`}
                    className="btn-secondary h-11 px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4 text-[#153D33]" />
                    <span>Tải mã QR</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setActiveNav('my-tickets');
                  }}
                  className="btn-primary h-11 px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center cursor-pointer"
                >
                  Xem trong Vé của tôi
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} noValidate className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
              {/* Hold Countdown Banner */}
              {holdExpiresAt && cartSeatIds.length > 0 && (
                <div
                  className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-[13px] ${
                    isHoldUrgent
                      ? 'bg-[#FDF3F2] border-[#F3C7C4] text-[#C94B45]'
                      : 'bg-[#F3F7F5] border-[#DCE8E2] text-[#153D33]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Vị trí ngồi của bạn đang được giữ trong</span>
                  </span>
                  <span className="font-mono font-bold text-[14px] tabular-nums shrink-0">
                    {formatTimer(holdRemainingMs)}
                  </span>
                </div>
              )}

              {/* Order Summary Seats */}
              <div className="rounded-xl bg-[#FAFBF9] border border-[#E5E8E5] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-semibold text-[#171B19] tabular-nums">
                    Tóm tắt vị trí đã chọn ({cartSeatIds.length} ghế)
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="text-xs font-semibold text-[#153D33] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Quay lại chọn ghế</span>
                  </button>
                </div>

                {cartSeatIds.length === 0 ? (
                  <div className="text-[13px] text-[#5B6661] py-2">
                    Chưa có ghế nào trong giỏ. Bạn có thể quay lại sơ đồ để chọn vị trí ngồi.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E8E5]">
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
                            <span className="font-bold text-[#171B19]">Ghế {seat.id}</span>
                            <span className="text-[#5B6661] text-[12.5px] truncate">
                              Khu {seat.zoneLabel} • {td.shortLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-semibold text-[#171B19] tabular-nums">
                              {formatVnd(show.tierPrices[seat.tier])}
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="p-1.5 rounded-lg text-[#87918C] hover:text-[#C94B45] hover:bg-[#FDF3F2] transition cursor-pointer"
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

              {/* Customer Information Form (Labels above inputs, inline Vietnamese validation) */}
              <div className="space-y-3.5">
                <h3 className="text-[14px] font-semibold text-[#171B19]">
                  Thông tin người đặt vé
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="booking-name"
                      className="block text-[13px] font-medium text-[#171B19] mb-1.5"
                    >
                      Họ và tên <span className="text-[#C94B45]">*</span>
                    </label>
                    <input
                      id="booking-name"
                      name="customerName"
                      type="text"
                      value={name}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nhập họ và tên người tham dự"
                      aria-invalid={Boolean(touched.name && fieldErrors.name)}
                      className={`w-full h-[46px] rounded-xl mm-input px-3.5 text-[14px] ${
                        touched.name && fieldErrors.name ? 'border-[#C94B45]' : ''
                      }`}
                    />
                    {touched.name && fieldErrors.name && (
                      <p className="mt-1 text-xs text-[#C94B45]">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-phone"
                      className="block text-[13px] font-medium text-[#171B19] mb-1.5"
                    >
                      Số điện thoại <span className="text-[#C94B45]">*</span>
                    </label>
                    <input
                      id="booking-phone"
                      name="customerPhone"
                      type="tel"
                      value={phone}
                      onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0912 345 678"
                      aria-invalid={Boolean(touched.phone && fieldErrors.phone)}
                      className={`w-full h-[46px] rounded-xl mm-input px-3.5 text-[14px] tabular-nums ${
                        touched.phone && fieldErrors.phone ? 'border-[#C94B45]' : ''
                      }`}
                    />
                    {touched.phone && fieldErrors.phone && (
                      <p className="mt-1 text-xs text-[#C94B45]">{fieldErrors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-email"
                      className="block text-[13px] font-medium text-[#171B19] mb-1.5"
                    >
                      Email nhận vé điện tử <span className="text-[#C94B45]">*</span>
                    </label>
                    <input
                      id="booking-email"
                      name="customerEmail"
                      type="email"
                      value={email}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ten@email.com"
                      aria-invalid={Boolean(touched.email && fieldErrors.email)}
                      className={`w-full h-[46px] rounded-xl mm-input px-3.5 text-[14px] ${
                        touched.email && fieldErrors.email ? 'border-[#C94B45]' : ''
                      }`}
                    />
                    {touched.email && fieldErrors.email && (
                      <p className="mt-1 text-xs text-[#C94B45]">{fieldErrors.email}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible Voucher Section */}
              <div className="rounded-xl border border-[#E5E8E5] p-3.5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setVoucherExpanded((v) => !v)}
                  className="w-full flex items-center justify-between text-[13.5px] font-medium text-[#171B19] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#B58A4A]" />
                    <span>Mã ưu đãi</span>
                    {appliedVoucher && (
                      <span className="px-2 py-0.5 rounded-md bg-[#E9F1ED] text-[#153D33] text-xs font-semibold">
                        {appliedVoucher}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#5B6661] transition-transform ${
                      voucherExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {(voucherExpanded || Boolean(appliedVoucher)) && (
                  <div className="space-y-2 pt-1">
                    <div className="flex gap-2">
                      <input
                        id="booking-voucher"
                        name="voucherCode"
                        type="text"
                        value={voucherInput}
                        onChange={(e) => setVoucherInput(e.target.value)}
                        placeholder="Nhập mã (VD: MOMANG10, TAMDAO50K, VVIP2026)"
                        className="flex-1 h-11 rounded-xl mm-input px-3.5 text-[13.5px] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        className="btn-secondary h-11 px-4 rounded-xl text-[13px] font-semibold shrink-0 cursor-pointer"
                      >
                        Áp dụng
                      </button>
                    </div>
                    {voucherMsg && (
                      <p
                        className={`text-xs font-medium ${
                          voucherMsg.ok ? 'text-[#24835C]' : 'text-[#C94B45]'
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
                <div className="rounded-xl bg-[#FAFBF9] border border-[#E5E8E5] p-4 text-[13.5px] space-y-2">
                  <div className="flex justify-between text-[#5B6661]">
                    <span className="tabular-nums">Tạm tính ({cartSeatIds.length} ghế)</span>
                    <span className="tabular-nums font-medium text-[#171B19]">
                      {formatVnd(subtotal)}
                    </span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#24835C] font-medium">
                      <span>Giảm giá ({appliedVoucher})</span>
                      <span className="tabular-nums">-{formatVnd(discount)}</span>
                    </div>
                  )}
                  <div className="pt-2.5 border-t border-[#E5E8E5] flex justify-between items-baseline">
                    <span className="text-[15px] font-semibold text-[#171B19]">
                      Tổng thanh toán
                    </span>
                    <span className="text-[20px] font-bold text-[#153D33] tabular-nums">
                      {formatVnd(total)}
                    </span>
                  </div>
                </div>
              )}

              {/* Honest Demo Notice */}
              <div className="flex items-start gap-2.5 rounded-xl p-3.5 bg-[#F2F4F0] text-xs leading-relaxed text-[#5B6661]">
                <Info className="w-4 h-4 text-[#153D33] shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold text-[#171B19]">Chế độ đặt vé Demo:</strong> Đơn
                  hàng minh họa quy trình giữ ghế và phát hành vé điện tử QR, không phát sinh giao
                  dịch thu tiền thực tế.
                </span>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-xl p-3 bg-[#FDF3F2] border border-[#F3C7C4] text-[13px] text-[#C94B45] font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Sticky Footer Actions */}
            <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-[#E5E8E5] pb-safe sm:pb-4 shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-[50px] px-4 rounded-xl btn-secondary text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Chọn thêm ghế</span>
              </button>

              <button
                type="submit"
                disabled={submitting || cartSeatIds.length === 0}
                className="btn-primary flex-1 h-[50px] px-5 rounded-xl font-semibold text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Ticket className="w-4 h-4" />
                <span>{submitting ? 'Đang tạo vé điện tử...' : 'Xác nhận đặt vé'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
