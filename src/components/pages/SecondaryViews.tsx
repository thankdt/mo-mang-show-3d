import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Calendar,
  Clock,
  Compass,
  Download,
  Info,
  MapPin,
  Phone,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { ALL_SEATS, SEAT_GROUPS } from '@/data/seatsData';
import { DEMO_SHOWS, OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { BookingOrder, TicketTier } from '@/types/venue';

const TIER_DOT_COLORS: Record<TicketTier, string> = {
  VVIP: '#C0267D',
  VIP: '#DC2626',
  Standard: '#2563EB',
  Economy: '#B45309',
};

function TicketOrderCard({ order }: { order: BookingOrder }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(order.qrPayload, {
      width: 160,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then(setQrUrl);
  }, [order.qrPayload]);

  return (
    <div className="rounded-2xl p-4 bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-4">
      {qrUrl && (
        <div className="p-2 rounded-xl bg-white border border-slate-200 shrink-0">
          <img src={qrUrl} alt={order.orderCode} className="w-28 h-28" />
        </div>
      )}
      <div className="flex-1 text-left space-y-1.5 text-xs w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono font-bold text-slate-900 text-sm tracking-wide">
            {order.orderCode}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
            Vé Demo Hợp Lệ
          </span>
        </div>
        <div className="text-sm font-semibold text-slate-900">{order.showTitle}</div>
        <div className="text-slate-500">
          {order.showDateLabel} • {order.showTimeLabel}
        </div>
        <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-slate-700">
          <span>
            Ghế: <strong className="text-[#B45309] font-semibold">{order.seatIds.join(', ')}</strong>
          </span>
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-900 tabular-nums text-sm">
              {order.total.toLocaleString('vi-VN')}đ
            </span>
            {qrUrl && (
              <a
                href={qrUrl}
                download={`Ve-MoMangShow-${order.orderCode}.png`}
                className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
              >
                <Download className="w-3 h-3 text-[#B45309]" /> Tải QR
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Overlay Panels for Trang chủ / Lịch diễn (5 official momangshow.vn shows + posters)
 * / Vé của tôi / Giới thiệu (official gallery & venue policies).
 */
export function SecondaryViews() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const experienceMode = useVenueStore((s) => s.experienceMode);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const orders = useVenueStore((s) => s.orders);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);

  if (activeNav === 'seats') return null;

  const is2D = experienceMode === '2d';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setActiveNav('seats');
      }}
      className={`fixed inset-x-0 bottom-0 z-30 p-3 sm:p-4 md:p-6 pb-safe flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] ${
        is2D ? 'top-[56px]' : 'top-[58px] lg:top-14'
      }`}
    >
      <div className="w-full max-w-5xl max-h-full bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              {activeNav === 'home' && <Sparkles className="w-4 h-4 text-[#B45309]" />}
              {activeNav === 'schedule' && <Calendar className="w-4 h-4 text-[#B45309]" />}
              {activeNav === 'my-tickets' && <Ticket className="w-4 h-4 text-[#B45309]" />}
              {activeNav === 'about' && <Info className="w-4 h-4 text-[#B45309]" />}
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {activeNav === 'home' &&
                (is2D ? 'Mơ Màng Coffee & Show — Đặt vé Sơ đồ 2D' : 'Mơ Màng Coffee & Show — Digital Twin 3D')}
              {activeNav === 'schedule' && `Lịch diễn (${DEMO_SHOWS.length} đêm nhạc)`}
              {activeNav === 'my-tickets' && `Vé của tôi (${orders.length})`}
              {activeNav === 'about' && 'Về Mơ Màng Show — Tam Đảo'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('seats')}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {is2D ? 'Quay lại sơ đồ 2D' : 'Quay lại sân khấu 3D'}
            </span>
            <span className="sm:hidden">Đóng</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 bg-white">
          {activeNav === 'home' && (
            <div className="space-y-6">
              {/* Featured Upcoming Show Banner — Clean Photo + Crisp White Editorial Body */}
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-card">
                <div className="relative h-44 sm:h-56 bg-slate-100">
                  <img
                    src={assetUrl(DEMO_SHOWS[0].posterImage)}
                    alt={DEMO_SHOWS[0].title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 sm:p-5 bg-white border-t border-slate-200 space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-[#92400E]">
                    <MapPin className="w-3.5 h-3.5 text-[#B45309]" /> {OFFICIAL_BRAND_INFO.address}
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                    Tận hưởng đêm nhạc giữa biển mây Tam Đảo — Ngồi thử 360° trước khi chọn ghế.
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Đặt vé nhanh trên sơ đồ 2D kiến trúc hoặc khám phá sân khấu ngoài trời 3D trực quan trước khi thanh toán.
                  </p>
                </div>
              </div>

              {/* Quick 5 Upcoming Shows Strip */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    5 Đêm Nhạc Sắp Diễn Ra Tại Mơ Màng Show
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveNav('schedule')}
                    className="text-xs font-semibold text-[#B45309] hover:underline"
                  >
                    Xem chi tiết lịch diễn →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {DEMO_SHOWS.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        selectShow(sh.id);
                        setActiveNav('seats');
                      }}
                      className="group text-left rounded-xl overflow-hidden bg-white border border-slate-200 hover:border-[#B45309] hover:shadow-sm transition"
                    >
                      <div className="aspect-[16/9] overflow-hidden bg-slate-100">
                        <img
                          src={assetUrl(sh.posterImage)}
                          alt={sh.artist}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="text-[11.5px] font-semibold text-slate-900 truncate">
                          {sh.artist}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">{sh.dateLabel}</div>
                        <div className="text-[11px] font-semibold text-[#B45309] tabular-nums">
                          Từ {sh.tierPrices.Economy.toLocaleString('vi-VN')}đ
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Venue Highlight Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl p-4 bg-slate-50 border border-slate-200">
                  <div className="text-xl font-bold text-slate-900 tabular-nums">
                    {ALL_SEATS.length}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">Mã ghế chuẩn sơ đồ gốc</div>
                  <div className="text-slate-600 mt-1 leading-relaxed">
                    Đủ đúng {SEAT_GROUPS.length} nhóm (A1–A9, B1–B12, C, D1–D10, E0–E5, E7–E12) đồng bộ 2 chiều 3D ↔ 2D.
                  </div>
                </div>
                <div className="rounded-xl p-4 bg-slate-50 border border-slate-200">
                  <div className="text-xl font-bold text-slate-900">3 Cánh • 3 Tầng</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Hiệu chỉnh từ 53 ảnh thực địa</div>
                  <div className="text-slate-600 mt-1 leading-relaxed">
                    Sân khấu mái kính tròn treo mây, bậc sóng LED, khán đài D/E/B/A bố trí đúng thực tế không che khuất.
                  </div>
                </div>
                <div className="rounded-xl p-4 bg-slate-50 border border-slate-200">
                  <div className="text-xl font-bold text-slate-900">5 Chế Độ</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Ngồi thử &amp; So sánh 2 ghế</div>
                  <div className="text-slate-600 mt-1 leading-relaxed">
                    Xoay 360°, đi bộ góc nhìn người thật, ngồi thử từng vị trí tầm mắt &amp; so sánh song song.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveNav('seats')}
                  className="btn-primary px-5 py-2.5 min-h-[42px] rounded-xl font-semibold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    {is2D ? 'Chọn ghế trên sơ đồ 2D' : 'Khám phá sân khấu & Chọn ghế 3D'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNav('seats');
                    setCameraMode('cinematic-tour');
                  }}
                  className="btn-secondary px-5 py-2.5 min-h-[42px] rounded-xl text-sm font-semibold flex items-center gap-2"
                >
                  <Compass className="w-4 h-4 text-[#B45309]" /> Xem Cinematic Tour 360°
                </button>
              </div>
            </div>
          )}

          {activeNav === 'schedule' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <span>
                  Lịch diễn cập nhật từ <strong className="text-slate-900">momangshow.vn</strong> • Giá vé đã bao gồm 01 đồ uống.
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-900 font-semibold tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-[#B45309]" /> Hotline/Zalo: {OFFICIAL_BRAND_INFO.hotline}
                </span>
              </div>
              <div className="space-y-3">
                {DEMO_SHOWS.map((sh) => {
                  const isSelected = sh.id === selectedShowId;
                  return (
                    <div
                      key={sh.id}
                      className={`rounded-2xl overflow-hidden border transition flex flex-col md:flex-row ${
                        isSelected
                          ? 'bg-amber-50/40 border-amber-500 ring-1 ring-amber-500/20'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="md:w-[240px] shrink-0 bg-slate-100">
                        <img
                          src={assetUrl(sh.posterImage)}
                          alt={sh.title}
                          className="w-full h-40 md:h-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-slate-900">{sh.title}</span>
                            {isSelected && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] bg-[#B45309] text-white font-semibold">
                                {is2D ? 'Đang chọn vé' : 'Đang xem trên 3D'}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 text-slate-900 font-semibold">
                              <Calendar className="w-3.5 h-3.5 text-[#B45309]" /> {sh.dateLabel}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#B45309]" /> {sh.timeLabel}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Check-in: {sh.checkInLabel}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{sh.description}</p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier) => (
                              <span
                                key={tier}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200"
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: TIER_DOT_COLORS[tier] }}
                                />
                                <span className="text-slate-600">{tier}:</span>
                                <strong className="text-slate-900 tabular-nums">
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
                            className="btn-primary shrink-0 px-4 py-2 min-h-[38px] rounded-xl text-xs font-semibold"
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
                <div className="rounded-2xl bg-slate-50 border border-slate-200 py-10 px-4 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mx-auto shadow-sm">
                    <Ticket className="w-6 h-6 text-[#B45309]" />
                  </div>
                  <div className="text-sm font-semibold text-slate-900">Bạn chưa có đơn đặt vé nào</div>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    {is2D
                      ? 'Hãy chọn vị trí ghế trên sơ đồ 2D hoặc trải nghiệm 3D và hoàn tất quy trình đặt vé để nhận mã QR.'
                      : 'Hãy chọn vị trí ghế trên sân khấu 3D và hoàn tất quy trình đặt vé để nhận mã QR.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveNav('seats')}
                    className="btn-primary px-5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold"
                  >
                    Chọn ghế ngay
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <TicketOrderCard key={order.orderCode} order={order} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeNav === 'about' && (
            <div className="space-y-5 text-xs text-slate-600 leading-relaxed">
              <p className="text-xs sm:text-sm text-slate-700">
                <strong className="text-slate-900 font-semibold">{OFFICIAL_BRAND_INFO.name}</strong> tọa lạc tại{' '}
                <strong className="text-slate-900 font-semibold">{OFFICIAL_BRAND_INFO.address}</strong> — không gian âm nhạc ngoài trời giữa mây ngàn Tam Đảo với hệ thống âm thanh L-Acoustics đẳng cấp.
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
                  <div
                    key={g}
                    className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]"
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl p-4 bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-900">Quy định &amp; Trải nghiệm chính thức</div>
                  <ul className="list-disc list-inside space-y-1.5 text-slate-600">
                    {OFFICIAL_BRAND_INFO.policies.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl p-4 bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-900">
                    Kênh liên hệ chính thức &amp; Minh bạch 3D
                  </div>
                  <ul className="list-disc list-inside space-y-1.5 text-slate-600">
                    <li>
                      Hotline / Zalo:{' '}
                      <strong className="text-slate-900 tabular-nums">{OFFICIAL_BRAND_INFO.hotline}</strong>
                    </li>
                    <li>
                      Website: <strong className="text-slate-900">{OFFICIAL_BRAND_INFO.website}</strong> • Email:{' '}
                      <strong className="text-slate-900">{OFFICIAL_BRAND_INFO.email}</strong>
                    </li>
                    <li>
                      Môi trường 3D Digital Twin V3.0 được hiệu chỉnh từ 53 ảnh thực địa &amp; sơ đồ{' '}
                      <span className="tabular-nums font-medium text-slate-800">{ALL_SEATS.length}</span> ghế tương tác (bao gồm khu Lưới võng trung tâm LV).
                    </li>
                    <li>
                      Khoảng cách mét &amp; phân tích vật cản là thông số mô phỏng tham khảo; giá vé hiển thị mang tính tham khảo cho bản trải nghiệm đặt vé demo.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Restrained Brand Footer Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 shrink-0">
          <div className="flex items-center gap-2.5">
            <MoMangLogo compact tone="dark" />
            <span className="text-slate-400">•</span>
            <span className="font-medium text-slate-700">
              Mơ Màng Coffee &amp; Show • Tam Đảo
            </span>
          </div>
          <span className="tabular-nums font-medium text-slate-700">
            Hotline: 092 900 9999
          </span>
        </div>
      </div>
    </div>
  );
}
