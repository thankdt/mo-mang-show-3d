import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Home,
  MapPin,
  Ticket,
  User,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ThemeToggle2D } from '@/components/ui/ThemeToggle2D';
import { SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS, OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/bookingSelectors';
import { TIER_DESIGN_2D } from '@/features/booking-2d/designTokens2D';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

interface ConfirmationPageProps {
  orderCode: string;
}

export function ConfirmationPage({ orderCode }: ConfirmationPageProps) {
  const orders = useVenueStore((s) => s.orders);
  const lastCompletedOrder = useVenueStore((s) => s.lastCompletedOrder);

  const order = useMemo(() => {
    if (lastCompletedOrder?.orderCode === orderCode) return lastCompletedOrder;
    return orders.find((o) => o.orderCode === orderCode) ?? null;
  }, [lastCompletedOrder, orders, orderCode]);

  const show = useMemo(
    () => (order ? DEMO_SHOWS.find((x) => x.id === order.showId) ?? null : null),
    [order]
  );

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!order) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(order.qrPayload, {
      width: 240,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [order]);

  return (
    <div className="min-h-[100dvh] bg-[#27272A] text-white flex flex-col">
      {/* Dark Confirmation Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#18181B] border-b border-[#48484E] shrink-0">
        <div className="max-w-[1280px] mx-auto h-full px-4 lg:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateTo(ROUTES.home())}
            className="inline-flex items-center cursor-pointer"
            aria-label="Về trang chủ Mơ Màng Show"
          >
            <MoMangLogo compact tone="light" />
          </button>

          <div className="flex items-center gap-2.5">
            <ThemeToggle2D variant="surface" />
            <button
              type="button"
              onClick={() => navigateTo(ROUTES.myTickets())}
              className="h-10 px-4 rounded-[8px] tb-btn-secondary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Ticket className="w-4 h-4 text-[#2DC275]" />
              <span>Vé của tôi</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-8 lg:py-10">
        {!order ? (
          <div className="max-w-lg mx-auto bg-[#38383D] border border-[#48484E] rounded-[10px] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-[10px] bg-[#27272A] border border-[#48484E] flex items-center justify-center mx-auto">
              <Ticket className="w-6 h-6 text-[#92929D]" />
            </div>
            <h1 className="text-[20px] font-bold text-white">Không tìm thấy thông tin đơn vé</h1>
            <p className="text-[14px] text-[#B8B8C0] leading-relaxed">
              Mã đơn <span className="font-mono font-semibold text-white">{orderCode}</span> không
              tồn tại trong lịch sử đặt vé demo trên trình duyệt này.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
              <button
                type="button"
                onClick={() => navigateTo(ROUTES.myTickets())}
                className="tb-btn-primary h-11 px-5 rounded-[8px] text-[14px] font-bold text-[#18181B] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Ticket className="w-4 h-4" />
                <span>Xem Vé của tôi</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo(ROUTES.home())}
                className="tb-btn-secondary h-11 px-5 rounded-[8px] text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về trang chủ</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Success Status Banner */}
            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-[6px] bg-[#2DC275] text-[#18181B] text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Đặt vé thành công (Demo)</span>
                </span>
                <h1 className="text-[22px] sm:text-[26px] font-bold text-white leading-tight">
                  Vé điện tử của bạn đã sẵn sàng
                </h1>
                <p className="text-[13.5px] text-[#B8B8C0]">
                  Vé mẫu đã được lưu vào mục <strong className="text-white">Vé của tôi</strong>{' '}
                  trên thiết bị này.
                </p>
              </div>
              <div className="bg-[#27272A] border border-[#48484E] rounded-[8px] px-4 py-3 shrink-0">
                <div className="text-[11.5px] text-[#B8B8C0]">Mã đặt vé</div>
                <div className="font-mono text-[16px] font-bold text-[#2DC275] tracking-wider mt-0.5">
                  {order.orderCode}
                </div>
              </div>
            </div>

            {/* Ticket Detail + QR Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Event & Customer Summary */}
              <div className="lg:col-span-7 bg-[#38383D] border border-[#48484E] rounded-[10px] overflow-hidden">
                {show && (
                  <div className="aspect-[16/9] w-full bg-[#18181B] overflow-hidden">
                    <img
                      src={assetUrl(show.posterImage)}
                      alt={order.showTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-5 sm:p-6 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-[19px] font-bold text-white leading-snug">
                      {order.showTitle}
                    </h2>
                    <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px] text-[#B8B8C0]">
                      <span className="inline-flex items-center gap-1.5 text-[#2DC275] font-medium">
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>{order.showDateLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-4 h-4 text-[#B8B8C0] shrink-0" />
                        <span>{order.showTimeLabel}</span>
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 text-[13px] text-[#B8B8C0]">
                      <MapPin className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" />
                      <span>
                        {show?.venue ?? `${OFFICIAL_BRAND_INFO.name} — ${OFFICIAL_BRAND_INFO.address}`}
                      </span>
                    </div>
                  </div>

                  {/* Seats */}
                  <div className="pt-4 border-t border-[#4B4B50] space-y-2.5">
                    <div className="text-[13.5px] font-semibold text-white">
                      Vị trí ghế ({order.seatIds.length} ghế)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {order.seatIds.map((id) => {
                        const seat = SEATS_BY_ID[id];
                        const td = seat ? TIER_DESIGN_2D[seat.tier] : null;
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#27272A] border border-[#48484E] text-[13px] font-semibold text-white"
                          >
                            {td && (
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: td.fill }}
                              />
                            )}
                            <span>{id}</span>
                            {seat && (
                              <span className="text-xs font-normal text-[#B8B8C0]">
                                ({seat.tier})
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Customer Info */}
                  <div className="pt-4 border-t border-[#4B4B50] space-y-2 text-[13.5px]">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <User className="w-4 h-4 text-[#2DC275]" />
                      <span>Thông tin người nhận vé</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px]">
                      <div className="bg-[#27272A] border border-[#48484E] rounded-[8px] px-3.5 py-2.5">
                        <div className="text-xs text-[#B8B8C0]">Họ và tên</div>
                        <div className="font-semibold text-white mt-0.5">{order.customerName}</div>
                      </div>
                      <div className="bg-[#27272A] border border-[#48484E] rounded-[8px] px-3.5 py-2.5">
                        <div className="text-xs text-[#B8B8C0]">Số điện thoại</div>
                        <div className="font-semibold text-white tabular-nums mt-0.5">
                          {order.customerPhone}
                        </div>
                      </div>
                      <div className="sm:col-span-2 bg-[#27272A] border border-[#48484E] rounded-[8px] px-3.5 py-2.5">
                        <div className="text-xs text-[#B8B8C0]">Email nhận vé điện tử</div>
                        <div className="font-semibold text-white break-all mt-0.5">
                          {order.customerEmail}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Payment Totals */}
                  <div className="pt-4 border-t border-[#4B4B50] space-y-1.5 text-[13.5px]">
                    <div className="flex justify-between text-[#B8B8C0]">
                      <span>Tạm tính</span>
                      <span className="tabular-nums font-medium text-white">
                        {formatVnd(order.subtotal)}
                      </span>
                    </div>
                    {order.discount > 0 && (
                      <div className="flex justify-between text-[#2DC275]">
                        <span>Giảm giá ({order.voucherCode})</span>
                        <span className="tabular-nums">-{formatVnd(order.discount)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-[#4B4B50] flex items-baseline justify-between">
                      <span className="font-bold text-white text-[15px]">
                        Tổng thanh toán (Demo)
                      </span>
                      <span className="text-[20px] font-bold text-[#2DC275] tabular-nums">
                        {formatVnd(order.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: QR Ticket & Actions */}
              <div className="lg:col-span-5 bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
                <div className="w-full flex items-center justify-between gap-2 pb-3 border-b border-[#4B4B50]">
                  <span className="text-sm font-bold text-white">Mã QR soát vé (Demo)</span>
                  <span className="px-2.5 py-0.5 rounded-[6px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-xs font-semibold">
                    Hợp lệ (Demo)
                  </span>
                </div>

                <div className="bg-white p-3.5 rounded-[10px] inline-flex items-center justify-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR vé ${order.orderCode}`}
                      className="w-48 h-48"
                    />
                  ) : (
                    <div className="w-48 h-48 flex items-center justify-center text-xs text-[#18181B]">
                      Đang tạo mã QR...
                    </div>
                  )}
                </div>

                <div className="text-xs text-[#B8B8C0] leading-relaxed">
                  {show?.checkInLabel ?? '18:00 – 20:00 (Soát vé & An ninh)'}
                </div>

                <div className="w-full space-y-2.5 pt-2">
                  {qrDataUrl && (
                    <a
                      href={qrDataUrl}
                      download={`Ve-MoMangShow-${order.orderCode}.png`}
                      className="w-full h-11 px-4 rounded-[8px] tb-btn-secondary text-[14px] font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4 text-[#2DC275]" />
                      <span>Tải mã QR</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => navigateTo(ROUTES.myTickets())}
                    className="w-full h-12 px-5 rounded-[8px] tb-btn-primary text-[14.5px] font-bold text-[#18181B] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>Xem trong Vé của tôi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo(ROUTES.home())}
                    className="w-full h-11 px-5 rounded-[8px] tb-btn-secondary text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                    <span>Về trang chủ</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
