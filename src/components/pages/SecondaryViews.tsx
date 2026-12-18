import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Compass,
  Download,
  MapPin,
  Phone,
  Ticket,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ALL_SEATS, SEAT_GROUPS } from '@/data/seatsData';
import { DEMO_SHOWS, OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { formatVnd, TIER_DESIGN_2D, TIER_ORDER } from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { BookingOrder } from '@/types/venue';

function TicketOrderCard({ order }: { order: BookingOrder }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(order.qrPayload, {
      width: 168,
      margin: 2,
      color: { dark: '#153D33', light: '#FFFFFF' },
    }).then(setQrUrl);
  }, [order.qrPayload]);

  return (
    <div className="rounded-2xl p-4 sm:p-5 bg-white border border-[#E5E8E5] shadow-card flex flex-col sm:flex-row items-center gap-4">
      {qrUrl && (
        <div className="p-2.5 rounded-xl bg-[#FAFBF9] border border-[#E5E8E5] shrink-0">
          <img src={qrUrl} alt={order.orderCode} className="w-28 h-28" />
        </div>
      )}
      <div className="flex-1 text-left space-y-2 text-[13px] w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono font-bold text-[#171B19] text-sm tracking-wide">
            {order.orderCode}
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-[#E9F1ED] text-[#153D33] text-xs font-semibold">
            Vé điện tử hợp lệ (Demo)
          </span>
        </div>
        <div className="font-editorial text-[18px] font-semibold text-[#171B19]">
          {order.showTitle}
        </div>
        <div className="text-[#5B6661]">
          {order.showDateLabel} • {order.showTimeLabel}
        </div>
        <div className="pt-2 border-t border-[#E5E8E5] flex flex-wrap items-center justify-between gap-2 text-[#5B6661]">
          <span>
            Vị trí ghế:{' '}
            <strong className="text-[#153D33] font-semibold">{order.seatIds.join(', ')}</strong>
          </span>
          <div className="flex items-center gap-3">
            <span className="font-bold text-[#171B19] tabular-nums text-[15px]">
              {formatVnd(order.total)}
            </span>
            {qrUrl && (
              <a
                href={qrUrl}
                download={`Ve-MoMangShow-${order.orderCode}.png`}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#153D33]" />
                <span>Tải QR</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Editorial Secondary Pages Overlay:
 * - Lịch diễn (5 official Mơ Màng Show concerts)
 * - Giới thiệu (Tam Đảo pine forest amphitheater gallery & policies)
 * - Vé của tôi (Saved QR E-Tickets)
 */
export function SecondaryViews() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const experienceMode = useVenueStore((s) => s.experienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const orders = useVenueStore((s) => s.orders);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);

  useEffect(() => {
    if (activeNav === 'seats') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveNav('seats');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeNav, setActiveNav]);

  if (activeNav === 'seats') return null;

  const is2D = experienceMode === '2d';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveNav('seats');
      }}
      className={`fixed inset-x-0 bottom-0 z-30 p-3 sm:p-5 md:p-6 pb-safe flex items-center justify-center bg-[#171B19]/35 backdrop-blur-[2px] ${
        is2D ? 'top-16' : 'top-[58px] lg:top-14'
      }`}
    >
      <div className="w-full max-w-5xl max-h-full bg-[#F7F7F4] border border-[#E5E8E5] rounded-2xl shadow-2xl flex flex-col overflow-hidden mm-popover-anim">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E8E5] bg-white flex items-center justify-between gap-3 shrink-0">
          <h2 className="font-editorial text-[22px] sm:text-[24px] font-semibold text-[#171B19] truncate">
            {activeNav === 'home' && 'Mơ Màng Coffee & Show Tam Đảo'}
            {activeNav === 'schedule' && 'Lịch biểu diễn sắp tới'}
            {activeNav === 'my-tickets' && `Vé của tôi (${orders.length})`}
            {activeNav === 'about' && 'Không gian âm nhạc giữa mây ngàn Tam Đảo'}
          </h2>
          <button
            type="button"
            onClick={() => setActiveNav('seats')}
            className="btn-secondary flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-[13px] font-semibold shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">
              {is2D ? 'Quay lại đặt vé' : 'Quay lại sân khấu 3D'}
            </span>
            <span className="sm:hidden">Đóng</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
          {activeNav === 'home' && (
            <div className="space-y-6">
              <div className="rounded-2xl overflow-hidden border border-[#E5E8E5] bg-white shadow-card">
                <div className="relative h-48 sm:h-60 bg-[#ECEEE9]">
                  <img
                    src={assetUrl(DEMO_SHOWS[0].posterImage)}
                    alt={DEMO_SHOWS[0].title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 sm:p-6 bg-white space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#876128]">
                    <MapPin className="w-3.5 h-3.5 text-[#153D33]" />
                    <span>{OFFICIAL_BRAND_INFO.address}</span>
                  </div>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171B19] leading-tight">
                    Trải nghiệm âm nhạc sống động giữa rừng thông và sương mờ Tam Đảo
                  </h1>
                  <p className="text-[14px] text-[#5B6661] leading-relaxed">
                    Chọn vị trí ngồi trực tiếp trên sơ đồ sân khấu tương tác và xem trước góc nhìn
                    thực tế 360° từ từng ghế.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-[13px]">
                <div className="rounded-xl p-4 bg-white border border-[#E5E8E5]">
                  <div className="text-xl font-bold text-[#153D33] tabular-nums">
                    {ALL_SEATS.length} vị trí
                  </div>
                  <div className="font-semibold text-[#171B19] mt-0.5">
                    {SEAT_GROUPS.length} nhóm ghế thực tế
                  </div>
                  <div className="text-[#5B6661] mt-1 leading-relaxed">
                    Đồng bộ chính xác mặt bằng sân khấu, khu lưới võng, nhà kính Khu C và các tầng
                    khán đài.
                  </div>
                </div>
                <div className="rounded-xl p-4 bg-white border border-[#E5E8E5]">
                  <div className="text-xl font-bold text-[#153D33]">Góc nhìn 360°</div>
                  <div className="font-semibold text-[#171B19] mt-0.5">
                    Xem trước tầm mắt ngồi thực tế
                  </div>
                  <div className="text-[#5B6661] mt-1 leading-relaxed">
                    Kiểm tra khoảng cách tới sân khấu, độ cao và mái che trước khi xác nhận đặt vé.
                  </div>
                </div>
                <div className="rounded-xl p-4 bg-white border border-[#E5E8E5]">
                  <div className="text-xl font-bold text-[#153D33]">L-Acoustics</div>
                  <div className="font-semibold text-[#171B19] mt-0.5">
                    Âm thanh ngoài trời cao cấp
                  </div>
                  <div className="text-[#5B6661] mt-1 leading-relaxed">
                    Giá vé đã bao gồm 01 đồ uống và dịch vụ đón tiếp chu đáo tại Mơ Màng Coffee.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveNav('seats')}
                  className="btn-primary px-5 h-11 rounded-xl font-semibold text-[14px] flex items-center gap-2 cursor-pointer"
                >
                  <span>Chọn vị trí ngồi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('seats');
                    setCameraMode('cinematic-tour');
                  }}
                  className="btn-secondary px-5 h-11 rounded-xl text-[14px] font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#153D33]" />
                  <span>Tham quan không gian 3D</span>
                </button>
              </div>
            </div>
          )}

          {activeNav === 'schedule' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5B6661] bg-white border border-[#E5E8E5] rounded-xl px-4 py-3">
                <span>
                  Lịch biểu diễn chính thức tại{' '}
                  <strong className="text-[#171B19] font-semibold">Mơ Màng Show Tam Đảo</strong> •
                  Giá vé đã bao gồm 01 đồ uống.
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#153D33] font-semibold tabular-nums">
                  <Phone className="w-3.5 h-3.5" />
                  <span>{OFFICIAL_BRAND_INFO.hotline}</span>
                </span>
              </div>

              <div className="space-y-3.5">
                {DEMO_SHOWS.map((sh) => {
                  const isSelected = sh.id === selectedShowId;
                  return (
                    <div
                      key={sh.id}
                      className={`rounded-2xl overflow-hidden border transition flex flex-col md:flex-row ${
                        isSelected
                          ? 'bg-[#E9F1ED]/55 border-[#153D33]'
                          : 'bg-white border-[#E5E8E5] hover:border-[#153D33]/40'
                      }`}
                    >
                      <div className="md:w-[256px] aspect-[16/9] md:aspect-auto shrink-0 bg-[#ECEEE9]">
                        <img
                          src={assetUrl(sh.posterImage)}
                          alt={sh.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-editorial text-[20px] font-semibold text-[#171B19]">
                              {sh.title}
                            </h3>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs bg-[#153D33] text-white font-medium">
                                <Check className="w-3 h-3" />
                                <span>Đang chọn</span>
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#5B6661]">
                            <span className="inline-flex items-center gap-1.5 text-[#171B19] font-medium">
                              <Calendar className="w-3.5 h-3.5 text-[#153D33]" />
                              <span>{sh.dateLabel}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#87918C]" />
                              <span>{sh.timeLabel}</span>
                            </span>
                            <span className="text-xs text-[#87918C]">
                              Đón khách: {sh.checkInLabel}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#5B6661] leading-relaxed">
                            {sh.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E8E5]">
                          <div className="flex flex-wrap gap-2 text-xs">
                            {TIER_ORDER.map((tier) => {
                              const td = TIER_DESIGN_2D[tier];
                              return (
                                <span
                                  key={tier}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFBF9] border border-[#E5E8E5]"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                                    style={{ backgroundColor: td.fill }}
                                  />
                                  <span className="text-[#5B6661]">{td.shortLabel}:</span>
                                  <strong className="text-[#171B19] tabular-nums">
                                    {formatVnd(sh.tierPrices[tier])}
                                  </strong>
                                </span>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              selectShow(sh.id);
                              setActiveNav('seats');
                            }}
                            className="btn-primary shrink-0 px-4 h-10 rounded-xl text-[13px] font-semibold cursor-pointer"
                          >
                            Chọn ghế đêm này
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeNav === 'my-tickets' && (
            <div className="space-y-4">
              {orders.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E5E8E5] py-12 px-4 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#F7F7F4] border border-[#E5E8E5] flex items-center justify-center mx-auto">
                    <Ticket className="w-5 h-5 text-[#153D33]" strokeWidth={1.6} />
                  </div>
                  <div className="text-[16px] font-semibold text-[#171B19]">
                    Bạn chưa có vé điện tử nào
                  </div>
                  <p className="text-[13.5px] text-[#5B6661] max-w-md mx-auto leading-relaxed">
                    Hãy chọn vị trí ngồi trên sơ đồ sân khấu và hoàn tất xác nhận để nhận mã vé QR
                    ngay tại đây.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveNav('seats')}
                    className="btn-primary px-5 h-11 rounded-xl text-[13.5px] font-semibold cursor-pointer"
                  >
                    Chọn vị trí ngồi
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {orders.map((order) => (
                    <TicketOrderCard key={order.orderCode} order={order} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeNav === 'about' && (
            <div className="space-y-5 text-[13.5px] text-[#5B6661] leading-relaxed">
              <div className="rounded-2xl p-5 bg-white border border-[#E5E8E5] space-y-2">
                <p className="text-[14.5px] text-[#171B19]">
                  <strong className="font-semibold text-[#153D33]">
                    {OFFICIAL_BRAND_INFO.name}
                  </strong>{' '}
                  tọa lạc tại{' '}
                  <strong className="font-semibold">{OFFICIAL_BRAND_INFO.address}</strong> — không
                  gian âm nhạc sống giữa rừng thông, mây mù và ánh đèn vàng ấm áp của vùng núi Tam
                  Đảo.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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
                  <div
                    key={g}
                    className="rounded-xl overflow-hidden border border-[#E5E8E5] bg-white aspect-[4/3]"
                  >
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-2xl p-5 bg-white border border-[#E5E8E5] space-y-2.5">
                  <div className="text-[15px] font-semibold text-[#171B19]">
                    Lưu ý dành cho khán giả
                  </div>
                  <ul className="list-disc list-inside space-y-1.5 text-[13px]">
                    {OFFICIAL_BRAND_INFO.policies.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl p-5 bg-white border border-[#E5E8E5] space-y-2.5">
                  <div className="text-[15px] font-semibold text-[#171B19]">
                    Liên hệ &amp; Thông tin sơ đồ
                  </div>
                  <ul className="list-disc list-inside space-y-1.5 text-[13px]">
                    <li>
                      Hotline / Zalo:{' '}
                      <strong className="text-[#171B19] tabular-nums">
                        {OFFICIAL_BRAND_INFO.hotline}
                      </strong>
                    </li>
                    <li>
                      Website: <strong className="text-[#171B19]">{OFFICIAL_BRAND_INFO.website}</strong>
                    </li>
                    <li>
                      Sơ đồ gồm{' '}
                      <strong className="text-[#171B19] tabular-nums">{ALL_SEATS.length}</strong> vị
                      trí ngồi trên 45 nhóm ghế, tích hợp mô hình không gian 3D &amp; góc nhìn 360°.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-[#E5E8E5] bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6661] shrink-0">
          <div className="flex items-center gap-2.5">
            <MoMangLogo compact tone="dark" />
            <span className="text-[#D0D7D2]">•</span>
            <span>Thôn 2, Xã Tam Đảo</span>
          </div>
          <span className="tabular-nums font-medium text-[#171B19]">
            Hotline: 092 900 9999
          </span>
        </div>
      </div>
    </div>
  );
}
