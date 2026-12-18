import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, Clock, Download, MapPin, Ticket, User } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/bookingSelectors';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder } from '@/types/venue';

function DigitalTicketCard({ order }: { order: BookingOrder }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(order.qrPayload, {
      width: 220,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    }).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [order.qrPayload]);

  return (
    <article className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center gap-5">
      {/* QR Code Block */}
      <div className="bg-white rounded-[8px] p-2.5 shrink-0 self-center md:self-auto">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt={`Mã QR vé ${order.orderCode}`}
            className="w-32 h-32 block"
          />
        ) : (
          <div className="w-32 h-32 flex items-center justify-center text-[12px] text-[#18181B] font-medium">
            Đang tạo QR...
          </div>
        )}
      </div>

      {/* Ticket Details */}
      <div className="flex-1 min-w-0 w-full space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono font-bold text-white text-[15px] tracking-wide">
            {order.orderCode}
          </span>
          <span className="px-2.5 py-1 rounded-[6px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-[12px] font-semibold">
            Vé Demo — Hợp lệ kiểm thử
          </span>
        </div>

        <h2 className="text-[18px] font-bold text-white leading-snug">{order.showTitle}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[13.5px] text-[#B8B8C0]">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
            <span>
              {order.showDateLabel} • <span className="tabular-nums">{order.showTimeLabel}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
            <span>Soát vé: 18:00 – 20:00</span>
          </div>
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {order.customerName} • <span className="tabular-nums">{order.customerPhone}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
            <span className="truncate">{OFFICIAL_BRAND_INFO.name}</span>
          </div>
        </div>

        <div className="pt-3 border-t border-[#4B4B50] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[13.5px] text-[#B8B8C0]">
              Vị trí ghế:{' '}
              <strong className="text-white font-semibold">{order.seatIds.join(', ')}</strong>
            </div>
            <div className="text-[17px] font-bold text-[#2DC275] tabular-nums">
              {formatVnd(order.total)}
            </div>
          </div>

          {qrUrl && (
            <a
              href={qrUrl}
              download={`Ve-MoMangShow-${order.orderCode}.png`}
              className="h-10 px-4 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors motion-reduce:transition-none"
            >
              <Download className="w-4 h-4 text-[#2DC275]" aria-hidden="true" />
              <span>Tải mã QR</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function MyTicketsPage() {
  const orders = useVenueStore((s) => s.orders);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#27272A] text-white">
      <SiteHeader activeScreen="my-tickets" />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-6 lg:py-10 pb-24 lg:pb-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] lg:text-[28px] font-bold text-white tracking-tight">
              Vé của tôi
            </h1>
            <p className="text-[14px] text-[#B8B8C0] mt-1">
              {orders.length > 0
                ? `${orders.length} vé điện tử đã lưu trên trình duyệt này`
                : 'Quản lý mã vé QR và lịch trình soát vé đêm nhạc'}
            </p>
          </div>
          {orders.length > 0 && (
            <a
              href={ROUTES.home()}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.home());
              }}
              className="h-10 px-4 rounded-[8px] bg-[#38383D] hover:bg-[#45454A] border border-[#48484E] text-[13.5px] font-semibold text-white inline-flex items-center gap-2 transition-colors motion-reduce:transition-none"
            >
              <span>Đặt thêm vé</span>
            </a>
          )}
        </div>

        {orders.length === 0 ? (
          <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] py-14 px-6 text-center max-w-xl mx-auto space-y-4">
            <div className="w-14 h-14 rounded-[10px] bg-[#424247] border border-[#48484E] flex items-center justify-center mx-auto text-[#2DC275]">
              <Ticket className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[18px] font-bold text-white">Bạn chưa có vé điện tử nào</h2>
              <p className="text-[14px] text-[#B8B8C0] leading-relaxed">
                Chọn đêm nhạc sắp diễn ra, chọn vị trí ngồi trên sơ đồ 2D và hoàn tất đặt vé để
                nhận mã QR ngay tại đây.
              </p>
            </div>
            <div className="pt-1">
              <a
                href={ROUTES.home()}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(ROUTES.home());
                }}
                className="h-11 px-6 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[14.5px] inline-flex items-center justify-center transition-colors motion-reduce:transition-none"
              >
                Khám phá đêm nhạc
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <DigitalTicketCard key={order.orderCode} order={order} />
            ))}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
