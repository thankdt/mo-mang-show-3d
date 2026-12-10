import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Calendar,
  Clock,
  Compass,
  Info,
  MapPin,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, SEAT_GROUPS } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { BookingOrder } from '@/types/venue';

function TicketOrderCard({ order }: { order: BookingOrder }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(order.qrPayload, { width: 140, margin: 1 }).then(setQrUrl);
  }, [order.qrPayload]);

  return (
    <div className="rounded-2xl p-4 bg-[#0D1521] border border-[#E8B951]/35 flex flex-col sm:flex-row items-center gap-4">
      {qrUrl && (
        <div className="p-2 rounded-xl bg-white shrink-0">
          <img src={qrUrl} alt={order.orderCode} className="w-28 h-28" />
        </div>
      )}
      <div className="flex-1 text-left space-y-1 text-xs w-full">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono font-bold text-[#F9DE91] text-sm">{order.orderCode}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
            Vé Demo Hợp Lệ
          </span>
        </div>
        <div className="text-sm font-bold text-white">{order.showTitle}</div>
        <div className="text-[#A1A8B3]">
          {order.showDateLabel} • {order.showTimeLabel}
        </div>
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[#E5E7EB]">
          <span>
            Ghế: <strong className="text-[#F9DE91]">{order.seatIds.join(', ')}</strong>
          </span>
          <span className="font-bold text-white">{order.total.toLocaleString('vi-VN')}đ</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Overlay Panels for Trang chủ / Lịch diễn / Vé của tôi / Giới thiệu
 * while keeping the live 3D Digital Twin engine warm in the background!
 */
export function SecondaryViews() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const orders = useVenueStore((s) => s.orders);
  const setCameraMode = useVenueStore((s) => s.setCameraMode);

  if (activeNav === 'seats') return null;

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 bg-[#070B10]/85 backdrop-blur-lg overflow-y-auto p-4 md:p-8 flex justify-center">
      <div className="w-full max-w-4xl my-auto">
        <div className="glass-panel rounded-2xl border border-[#E8B951]/35 overflow-hidden shadow-2xl">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#0A1018]/90">
            <h2 className="text-lg font-bold text-[#F9DE91] flex items-center gap-2">
              {activeNav === 'home' && <Sparkles className="w-5 h-5" />}
              {activeNav === 'schedule' && <Calendar className="w-5 h-5" />}
              {activeNav === 'my-tickets' && <Ticket className="w-5 h-5" />}
              {activeNav === 'about' && <Info className="w-5 h-5" />}
              {activeNav === 'home' && 'Mơ Màng Show Tam Đảo — Digital Twin 3D Experience'}
              {activeNav === 'schedule' && 'Lịch diễn dự kiến (Dữ liệu mẫu)'}
              {activeNav === 'my-tickets' && `Vé của tôi (${orders.length})`}
              {activeNav === 'about' && 'Về nền tảng Digital Twin 3D Mơ Màng Show'}
            </h2>
            <button
              type="button"
              onClick={() => setActiveNav('seats')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
            >
              <X className="w-4 h-4" /> Quay lại sân khấu 3D
            </button>
          </div>

          <div className="p-6">
            {activeNav === 'home' && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8B951]/15 border border-[#E8B951]/40 text-xs font-semibold text-[#F9DE91]">
                    <MapPin className="w-3.5 h-3.5" /> Đỉnh núi Tam Đảo • Vĩnh Phúc
                  </div>
                  <h1 className="font-display text-3xl md:text-4xl font-bold text-white leading-tight">
                    Bước vào không gian âm nhạc giữa mây ngàn — trước khi bạn đặt vé.
                  </h1>
                  <p className="text-sm text-[#C4CAD4] max-w-2xl leading-relaxed">
                    Khám phá trọn vẹn sân khấu gỗ cong, cây thông ánh đèn vàng đặc trưng, khu lưới võng, ghế băng đệm B4 và khán đài bậc thang nhiều tầng ở góc xoay 360° thực thụ. Ngồi thử tại từng vị trí trong {ALL_SEATS.length} ghế mô phỏng và so sánh góc nhìn trực tiếp.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">{ALL_SEATS.length}</div>
                    <div className="font-semibold text-white mt-0.5">Mã ghế mô phỏng 3D</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Thuộc {SEAT_GROUPS.length} nhóm ghế (A1–A9, B1–B12, C, D1–D10, E0–E5, E7–E12) đồng bộ 2 chiều với sơ đồ 2D.
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">5 chế độ</div>
                    <div className="font-semibold text-white mt-0.5">Camera 360° & Ngồi thử</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Overview 360°, Tự do WASD, Đi bộ góc nhìn người thật, Seat View tầm mắt & Cinematic Tour.
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-white/[0.04] border border-white/10">
                    <div className="text-xl font-bold text-[#F9DE91]">3 thời điểm</div>
                    <div className="font-semibold text-white mt-0.5">Ánh sáng Tam Đảo</div>
                    <div className="text-[#A1A8B3] mt-1">
                      Chuyển mượt giữa Ban đêm đèn dây lung linh, Hoàng hôn mây tím và Ban ngày trong lành.
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveNav('seats')}
                    className="gold-cta px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2"
                  >
                    Khám phá sân khấu & Chọn ghế 3D <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setCameraMode('cinematic-tour');
                    }}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white flex items-center gap-2"
                  >
                    <Compass className="w-4 h-4 text-[#F9DE91]" /> Xem Cinematic Tour 360°
                  </button>
                </div>
              </div>
            )}

            {activeNav === 'schedule' && (
              <div className="space-y-4">
                <p className="text-xs text-[#A1A8B3]">
                  Chọn đêm diễn để cập nhật trạng thái ghế và bảng giá tương ứng (dữ liệu lịch diễn & giá vé mẫu phục vụ trình diễn hệ thống).
                </p>
                <div className="space-y-3">
                  {DEMO_SHOWS.map((sh) => {
                    const isSelected = sh.id === selectedShowId;
                    return (
                      <div
                        key={sh.id}
                        className={`rounded-2xl p-4 border transition flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                          isSelected
                            ? 'bg-[#E8B951]/10 border-[#E8B951]/60'
                            : 'bg-[#0D1521] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-white">{sh.title}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/10 text-[#D1D5DB]">
                              {sh.genre}
                            </span>
                            {isSelected && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#E8B951] text-[#141008] font-bold">
                                Đang xem
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 text-xs text-[#C5CBD5]">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[#E8B951]" /> {sh.dateLabel}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#E8B951]" /> {sh.timeLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#A1A8B3]">{sh.description}</p>
                          <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                            {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier) => (
                              <span
                                key={tier}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.06]"
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: TIER_META[tier].color }}
                                />
                                <span className="text-[#CBD5E1]">{tier}:</span>
                                <strong className="text-[#F9DE91]">
                                  {sh.tierPrices[tier].toLocaleString('vi-VN')}đ
                                </strong>
                              </span>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            selectShow(sh.id);
                            setActiveNav('seats');
                          }}
                          className="gold-cta shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold"
                        >
                          Chọn ghế đêm này
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeNav === 'my-tickets' && (
              <div className="space-y-4">
                {orders.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <Ticket className="w-10 h-10 text-[#E8B951]/50 mx-auto" />
                    <div className="text-sm font-semibold text-white">Bạn chưa có đơn đặt vé nào</div>
                    <p className="text-xs text-[#A1A8B3]">
                      Hãy chọn vị trí ghế trên sân khấu 3D và hoàn tất quy trình đặt vé mẫu để nhận mã QR.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveNav('seats')}
                      className="gold-cta px-5 py-2.5 rounded-xl text-xs font-bold"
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
              <div className="space-y-4 text-xs text-[#CBD5E1] leading-relaxed">
                <p>
                  <strong className="text-[#F9DE91]">Mơ Màng Show — Digital Twin 3D Experience (V2.0)</strong> là nền tảng tham quan không gian biểu diễn ngoài trời tại Tam Đảo được dựng hoàn toàn bằng môi trường 3D WebGL 2 thực thụ (Three.js + React Three Fiber + mô hình GLB PBR), không sử dụng ảnh nền tĩnh giả lập 360°.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl p-3.5 bg-white/[0.04] border border-white/10 space-y-1">
                    <div className="font-bold text-white">Nguồn dữ liệu đã đối chiếu</div>
                    <ul className="list-disc list-inside space-y-1 text-[#A1A8B3]">
                      <li>Video tham quan thực tế các khu ghế Mơ Màng Show Tam Đảo (A1–A9, B1–B12, C, D1–D10, E0–E5, E7–E12).</li>
                      <li>Ảnh thiết kế giao diện 3D mục tiêu ban đêm làm chuẩn ánh sáng, bố cục và nhận diện ghế.</li>
                      <li>5 dòng tài sản ghế GLB riêng biệt: ghế nhựa cam cong, ghế sắt trắng hoa văn, ghế xếp A7–A9, gối lười lưới võng và đệm hoa văn B4.</li>
                    </ul>
                  </div>
                  <div className="rounded-xl p-3.5 bg-amber-500/8 border border-amber-400/25 space-y-1">
                    <div className="font-bold text-amber-200">Minh bạch dữ liệu mô phỏng</div>
                    <ul className="list-disc list-inside space-y-1 text-amber-100/80">
                      <li>Kích thước mét, cao độ từng tầng, khoảng cách tới sân khấu và phân tích vật cản là ước lượng mô phỏng kỹ thuật (chi tiết trong <code>docs/ASSUMPTIONS.md</code>).</li>
                      <li>868 mã ghế thuộc 44 nhóm là bộ dữ liệu số hóa mô phỏng, cần đối chiếu sơ đồ đo đạc chính thức trước khi mở bán thương mại.</li>
                      <li>Lịch diễn, giá vé và quy trình thanh toán QR là dữ liệu mẫu demo.</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
