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
import { TIER_META, VOUCHERS } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder } from '@/types/venue';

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
      color: { dark: '#0B121D', light: '#FFFDF7' },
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-6">
      <div className="glass-panel w-full max-w-2xl rounded-t-[28px] sm:rounded-2xl overflow-hidden border border-[#E8B951]/40 shadow-2xl max-h-[90dvh] flex flex-col pb-safe sm:pb-0">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0A1018] border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Ticket className="w-5 h-5 text-[#E8B951] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#F9DE91] truncate">
                {completedOrder ? 'Vé điện tử QR Code (Demo)' : 'Xác nhận giữ chỗ & Đặt vé'}
              </h2>
              <p className="text-[10.5px] sm:text-[11px] text-[#A1A8B3] truncate">
                {show.title} • {show.dateLabel} ({show.timeLabel})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-2 rounded-full bg-white/8 hover:bg-white/15 text-[#A1A8B3] hover:text-white shrink-0"
            aria-label="Đóng cửa sổ đặt vé"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {completedOrder ? (
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Đặt vé mẫu thành công — Vé đã lưu vào "Vé của tôi"
              </div>

              <div className="w-full max-w-md rounded-2xl bg-gradient-to-b from-[#131D2B] to-[#0B121D] border border-[#E8B951]/45 p-5 shadow-gold">
                <div className="text-[11px] uppercase tracking-widest text-[#E8B951] font-semibold">
                  Mơ Màng Show — Tam Đảo (DEMO E-TICKET)
                </div>
                <div className="text-lg font-bold text-white mt-1">{completedOrder.showTitle}</div>
                <div className="text-xs text-[#A1A8B3]">
                  {completedOrder.showDateLabel} • {completedOrder.showTimeLabel}
                </div>

                {qrDataUrl && (
                  <div className="my-4 inline-block p-2.5 rounded-xl bg-[#FFFDF7] shadow-lg">
                    <img
                      src={qrDataUrl}
                      alt={`QR vé ${completedOrder.orderCode}`}
                      className="w-44 h-44"
                    />
                  </div>
                )}

                <div className="text-sm font-mono font-bold text-[#F9DE91] tracking-wider">
                  {completedOrder.orderCode}
                </div>

                <div className="mt-3 pt-3 border-t border-white/10 text-left text-xs space-y-1.5 text-[#D1D5DB]">
                  <div className="flex justify-between">
                    <span className="text-[#A1A8B3]">Khách hàng:</span>
                    <span className="font-semibold text-white">{completedOrder.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A8B3]">Số điện thoại:</span>
                    <span>{completedOrder.customerPhone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A8B3]">Ghế đã đặt:</span>
                    <span className="font-bold text-[#F9DE91]">{completedOrder.seatIds.join(', ')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A1A8B3]">Tổng tiền mẫu:</span>
                    <span className="font-bold text-white">
                      {completedOrder.total.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`Ve-MoMangShow-${completedOrder.orderCode}.png`}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white border border-white/15 transition"
                  >
                    <Download className="w-4 h-4 text-[#F9DE91]" /> Tải ảnh QR
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setActiveNav('my-tickets');
                  }}
                  className="gold-cta px-5 py-2 rounded-xl text-xs font-bold"
                >
                  Xem trong Vé của tôi
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {/* Hold countdown banner */}
              {holdExpiresAt && (
                <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs">
                  <span className="text-amber-200 flex items-center gap-1.5 font-medium">
                    <Clock className="w-4 h-4 text-amber-400" /> Đang giữ chỗ chống trùng ghế cho bạn
                  </span>
                  <span className="font-mono font-bold text-[#F9DE91] text-sm">
                    {formatTimer(holdExpiresAt - now)}
                  </span>
                </div>
              )}

              {/* Selected seats list */}
              <div className="rounded-xl bg-[#0D1520] border border-white/10 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-[#F9DE91]">
                  Ghế đã chọn ({cartSeatIds.length})
                </div>
                {cartSeatIds.length === 0 ? (
                  <div className="text-xs text-[#A1A8B3] py-2">
                    Chưa có ghế nào trong giỏ. Hãy đóng cửa sổ này và chọn ghế trên mô hình 3D hoặc sơ đồ 2D.
                  </div>
                ) : (
                  <div className="divide-y divide-white/8">
                    {cartSeatIds.map((id) => {
                      const seat = SEATS_BY_ID[id];
                      if (!seat) return null;
                      return (
                        <div key={id} className="py-2 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: TIER_META[seat.tier].color }}
                            />
                            <span className="font-bold text-white">{seat.id}</span>
                            <span className="text-[#A1A8B3]">
                              Khu {seat.zoneLabel} • {seat.tier}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-[#F9DE91]">
                              {show.tierPrices[seat.tier].toLocaleString('vi-VN')}đ
                            </span>
                            <button
                              type="button"
                              onClick={() => void removeSeatFromCart(id)}
                              className="text-[#A1A8B3] hover:text-red-400"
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
                  className="text-xs text-[#A1A8B3] flex items-center gap-1"
                >
                  <Tag className="w-3.5 h-3.5 text-[#E8B951]" /> Mã ưu đãi mẫu (MOMANG10, TAMDAO50K, VVIP2026)
                </label>
                <div className="flex gap-2">
                  <input
                    id="booking-voucher"
                    name="voucherCode"
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="Nhập mã voucher..."
                    className="flex-1 rounded-xl bg-[#0E1622] border border-white/15 px-3 py-2 text-xs text-white uppercase outline-none focus:border-[#E8B951]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyVoucher}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#F9DE91]"
                  >
                    Áp dụng
                  </button>
                </div>
                {voucherMsg && (
                  <p className={`text-[11px] ${voucherMsg.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {voucherMsg.text}
                  </p>
                )}
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="booking-name" className="block text-xs text-[#A1A8B3] mb-1">
                    Họ và tên khách hàng
                  </label>
                  <input
                    id="booking-name"
                    name="customerName"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl bg-[#0E1622] border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-[#E8B951]"
                  />
                </div>
                <div>
                  <label htmlFor="booking-phone" className="block text-xs text-[#A1A8B3] mb-1">
                    Số điện thoại
                  </label>
                  <input
                    id="booking-phone"
                    name="customerPhone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl bg-[#0E1622] border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-[#E8B951]"
                  />
                </div>
                <div>
                  <label htmlFor="booking-email" className="block text-xs text-[#A1A8B3] mb-1">
                    Email nhận vé QR
                  </label>
                  <input
                    id="booking-email"
                    name="customerEmail"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl bg-[#0E1622] border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-[#E8B951]"
                  />
                </div>
              </div>

              {/* Price Summary */}
              <div className="rounded-xl bg-[#0C131E] border border-white/10 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between text-[#A1A8B3]">
                  <span>Tạm tính ({cartSeatIds.length} ghế):</span>
                  <span>{subtotal.toLocaleString('vi-VN')}đ</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Giảm giá ({appliedVoucher}):</span>
                    <span>-{discount.toLocaleString('vi-VN')}đ</span>
                  </div>
                )}
                <div className="pt-2 border-t border-white/10 flex justify-between items-center text-sm font-bold">
                  <span className="text-white">Tổng thanh toán (mẫu):</span>
                  <span className="text-lg text-[#F9DE91]">{total.toLocaleString('vi-VN')}đ</span>
                </div>
              </div>

              {/* Honest Demo Payment Notice per Section 20 & 21 */}
              <div className="flex items-start gap-2.5 rounded-xl p-3 bg-sky-500/10 border border-sky-400/30 text-[11px] text-sky-100">
                <ShieldAlert className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <span>
                  <strong>Chế độ Demo Checkout:</strong> Giá vé và đơn hàng chỉ mang tính minh họa kỹ thuật. Hệ thống không thu tiền thật, không kết nối cổng thanh toán thương mại chưa xác thực và không lưu trữ thông tin thẻ thanh toán.
                </span>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-xl p-2.5 bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || cartSeatIds.length === 0}
                className="gold-cta w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Ticket className="w-4 h-4" />
                {submitting ? 'Đang tạo vé QR...' : 'Xác nhận đặt vé mẫu & Nhận mã QR'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
