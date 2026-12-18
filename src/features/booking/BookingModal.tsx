import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ShieldAlert,
  Tag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { VOUCHERS } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder, TicketTier } from '@/types/venue';

const TIER_DOT_COLORS: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

function formatTimer(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
    if (!completedOrder) return;
    void QRCode.toDataURL(completedOrder.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then(setQrDataUrl);
  }, [completedOrder]);

  const show = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];

  const { subtotal, discount, total } = useMemo(() => {
    const sub = cartSeatIds.reduce((sum, id) => {
      const seat = SEATS_BY_ID[id];
      return sum + (seat ? show.tierPrices[seat.tier] : 0);
    }, 0);
    let disc = 0;
    if (appliedVoucher && VOUCHERS[appliedVoucher]) {
      const v = VOUCHERS[appliedVoucher];
      disc = v.type === 'percent' ? Math.round((sub * v.value) / 100) : v.value;
    }
    return { subtotal: sub, discount: disc, total: Math.max(0, sub - disc) };
  }, [cartSeatIds, show, appliedVoucher]);

  if (!isOpen) return null;

  const handleApplyVoucher = () => {
    const res = applyVoucherCode(voucherInput);
    setVoucherMsg({ ok: res.ok, text: res.message });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !phone.trim() || !email.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên, số điện thoại và email nhận vé.');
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
      setErrorMsg(res.error || 'Có lỗi xảy ra khi xác nhận đơn đặt vé mẫu.');
      return;
    }
    setCompletedOrder(res.order);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-6"
    >
      <div className="bg-white border border-slate-200 w-full max-w-2xl rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4 text-[#B45309]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                {completedOrder ? 'Vé điện tử QR Code (Demo)' : 'Xác nhận giữ chỗ & Đặt vé'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {show.title} • {show.dateLabel} ({show.timeLabel})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
            aria-label="Đóng cửa sổ đặt vé"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body + Sticky Actions */}
        {completedOrder ? (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Đặt vé mẫu thành công — Đã lưu vào Vé của tôi</span>
                </div>

                {/* Crisp White E-Ticket Card */}
                <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-card overflow-hidden">
                  <div className="h-1.5 w-full bg-[#B45309]" />
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <MoMangLogo compact tone="dark" />
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10.5px] font-semibold text-[#92400E] uppercase tracking-wide">
                        Demo E-Ticket
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                        {completedOrder.showTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {completedOrder.showDateLabel} • {completedOrder.showTimeLabel}
                      </div>
                    </div>

                    {qrDataUrl && (
                      <div className="my-3.5 inline-flex p-2.5 rounded-xl bg-white border border-slate-200 shadow-sm">
                        <img
                          src={qrDataUrl}
                          alt={`QR vé ${completedOrder.orderCode}`}
                          className="w-40 h-40 sm:w-44 sm:h-44"
                        />
                      </div>
                    )}

                    <div>
                      <span className="inline-block px-3 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs sm:text-sm font-mono font-bold text-slate-900 tracking-wider">
                        {completedOrder.orderCode}
                      </span>
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-dashed border-slate-200 text-left text-xs space-y-2 text-slate-700">
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Khách hàng</span>
                        <span className="font-semibold text-slate-900 text-right">
                          {completedOrder.customerName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Số điện thoại</span>
                        <span className="tabular-nums font-medium text-slate-900">
                          {completedOrder.customerPhone}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500 shrink-0">Ghế đã đặt</span>
                        <span className="font-semibold text-[#B45309] text-right">
                          {completedOrder.seatIds.join(', ')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3 pt-1.5 border-t border-slate-100">
                        <span className="text-slate-600 font-medium">Tổng tiền mẫu</span>
                        <span className="font-bold text-slate-900 tabular-nums text-sm">
                          {completedOrder.total.toLocaleString('vi-VN')}đ
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Footer Actions for QR Screen */}
            <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 pb-safe sm:pb-3.5 shrink-0 flex flex-wrap items-center justify-center gap-2.5">
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`Ve-MoMangShow-${completedOrder.orderCode}.png`}
                  className="btn-secondary flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  <Download className="w-4 h-4 text-[#B45309]" /> Tải ảnh QR
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setActiveNav('my-tickets');
                }}
                className="btn-primary flex-1 sm:flex-none min-h-[42px] inline-flex items-center justify-center px-5 py-2 rounded-xl text-xs font-semibold"
              >
                Xem trong Vé của tôi
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="flex flex-col flex-1 min-h-0">
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              {/* Hold countdown banner */}
              {holdExpiresAt && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                  <span className="text-amber-900 flex items-center gap-1.5 font-medium">
                    <Clock className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span>Đang giữ chỗ chống trùng ghế cho bạn</span>
                  </span>
                  <span className="font-mono font-bold text-[#B45309] text-sm tabular-nums shrink-0">
                    {formatTimer(holdExpiresAt - now)}
                  </span>
                </div>
              )}

              {/* Selected seats list */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-slate-900 tabular-nums">
                  Ghế đã chọn ({cartSeatIds.length})
                </div>
                {cartSeatIds.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2">
                    Chưa có ghế nào trong giỏ. Hãy đóng cửa sổ này và chọn ghế trên sơ đồ 2D hoặc mô hình 3D.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      return (
                        <div key={id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: TIER_DOT_COLORS[seat.tier] }}
                            />
                            <span className="font-semibold text-slate-900">{seat.id}</span>
                            <span className="text-slate-500 truncate">
                              Khu {seat.zoneLabel} • {seat.tier}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {show.tierPrices[seat.tier].toLocaleString('vi-VN')}đ
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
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

              {/* Voucher Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="booking-voucher"
                  className="text-xs font-medium text-slate-700 flex items-center gap-1.5"
                >
                  <Tag className="w-3.5 h-3.5 text-[#B45309]" />
                  <span>Mã ưu đãi mẫu (MOMANG10, TAMDAO50K, VVIP2026)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="booking-voucher"
                    name="voucherCode"
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="Nhập mã voucher..."
                    className="flex-1 rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 uppercase outline-none focus:border-slate-900 transition"
                  />
                  <button
                    type="button"
                    onClick={handleApplyVoucher}
                    className="btn-secondary px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
                  >
                    Áp dụng
                  </button>
                </div>
                {voucherMsg && (
                  <p
                    className={`text-[11px] font-medium ${
                      voucherMsg.ok ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {voucherMsg.text}
                  </p>
                )}
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="booking-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Họ và tên khách hàng
                  </label>
                  <input
                    id="booking-name"
                    name="customerName"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 transition"
                  />
                </div>
                <div>
                  <label htmlFor="booking-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    id="booking-phone"
                    name="customerPhone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 tabular-nums outline-none focus:border-slate-900 transition"
                  />
                </div>
                <div>
                  <label htmlFor="booking-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email nhận vé QR
                  </label>
                  <input
                    id="booking-email"
                    name="customerEmail"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 transition"
                  />
                </div>
              </div>

              {/* Price Summary */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span className="tabular-nums">Tạm tính ({cartSeatIds.length} ghế)</span>
                  <span className="tabular-nums font-medium text-slate-900">
                    {subtotal.toLocaleString('vi-VN')}đ
                  </span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Giảm giá ({appliedVoucher})</span>
                    <span className="tabular-nums">-{discount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-semibold">
                  <span className="text-slate-900">Tổng thanh toán (mẫu)</span>
                  <span className="text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                    {total.toLocaleString('vi-VN')}đ
                  </span>
                </div>
              </div>

              {/* Honest Demo Payment Notice */}
              <div className="flex items-start gap-2.5 rounded-xl p-3 bg-sky-50 border border-sky-200 text-[11px] leading-relaxed text-sky-900">
                <ShieldAlert className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold">Chế độ Demo Checkout:</strong> Giá vé và đơn hàng chỉ mang tính minh họa kỹ thuật. Hệ thống không thu tiền thật, không kết nối cổng thanh toán thương mại chưa xác thực và không lưu trữ thông tin thẻ thanh toán.
                </span>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-xl p-2.5 bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Sticky Footer Confirm Button */}
            <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 pb-safe sm:pb-3.5 shrink-0">
              <button
                type="submit"
                disabled={submitting || cartSeatIds.length === 0}
                className="btn-primary w-full min-h-[44px] py-2.5 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Ticket className="w-4 h-4" />
                <span>{submitting ? 'Đang tạo vé QR...' : 'Xác nhận đặt vé mẫu & Nhận mã QR'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
