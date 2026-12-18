import { useCallback, useEffect, useState } from 'react';
import {
  Armchair,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Ticket,
  Unlock,
  Users,
  XCircle,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { adminApi } from '@/services/adminApi';
import { fetchShowSeatStates } from '@/services/bookingApi';
import type { AdminUser, BookingOrder, SeatStatus, ShowEvent } from '@/types/venue';

type SubTab = 'orders' | 'shows' | 'seats' | 'customers';

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

export function TicketingTab({
  shows,
  onShowsChanged,
  liveTick,
  user,
}: {
  shows: Array<ShowEvent & { status?: string }>;
  onShowsChanged: () => void;
  liveTick: number;
  user: AdminUser;
}) {
  const isAdmin = user.role === 'admin';
  const [subTab, setSubTab] = useState<SubTab>('orders');
  const [orders, setOrders] = useState<BookingOrder[]>([]);
  const [customers, setCustomers] = useState<
    Array<{ id: number; full_name: string; phone: string; email: string; total_orders: number; total_spent: number; last_order_at: string }>
  >([]);
  const [filterShowId, setFilterShowId] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Show edit / create state
  const [editingShow, setEditingShow] = useState<(ShowEvent & { status?: string }) | null>(null);
  const [newShowOpen, setNewShowOpen] = useState(false);
  const [showForm, setShowForm] = useState({
    title: '',
    artist: '',
    subtitle: '',
    dateLabel: '',
    timeLabel: '20:00 – 22:30',
    genre: 'Live Acoustic',
    priceVvip: 650000,
    priceVip: 520000,
    priceStandard: 390000,
    priceEconomy: 280000,
    status: 'open',
  });

  // Admin seat map / manual booking state
  const [seatShowId, setSeatShowId] = useState(shows[0]?.id || '');
  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>({});
  const [pickedSeats, setPickedSeats] = useState<string[]>([]);
  const [seatZoneFilter, setSeatZoneFilter] = useState('A1');
  const [manualCustomer, setManualCustomer] = useState({ name: '', phone: '', email: '', notes: '' });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getOrders({ showId: filterShowId, status: filterStatus, q: query });
    if (res.ok) setOrders(res.orders);
    setLoading(false);
  }, [filterShowId, filterStatus, query]);

  const loadCustomers = useCallback(async () => {
    const res = await adminApi.getCustomers(query);
    if (res.ok) setCustomers(res.customers);
  }, [query]);

  const loadSeatStatuses = useCallback(async () => {
    if (!seatShowId) return;
    const res = await fetchShowSeatStates(seatShowId);
    if (res?.statuses) setSeatStatuses(res.statuses);
  }, [seatShowId]);

  useEffect(() => {
    if (subTab === 'orders') void loadOrders();
    else if (subTab === 'customers') void loadCustomers();
    else if (subTab === 'seats') void loadSeatStatuses();
  }, [subTab, loadOrders, loadCustomers, loadSeatStatuses, liveTick]);

  useEffect(() => {
    if (!seatShowId && shows[0]?.id) setSeatShowId(shows[0].id);
  }, [shows, seatShowId]);

  const handleSaveShow = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: showForm.title,
      artist: showForm.artist,
      subtitle: showForm.subtitle,
      dateLabel: showForm.dateLabel,
      timeLabel: showForm.timeLabel,
      genre: showForm.genre,
      status: showForm.status,
      tierPrices: {
        VVIP: Number(showForm.priceVvip),
        VIP: Number(showForm.priceVip),
        Standard: Number(showForm.priceStandard),
        Economy: Number(showForm.priceEconomy),
      },
    };
    const res = editingShow
      ? await adminApi.updateShow(editingShow.id, payload)
      : await adminApi.createShow(payload);
    if (res.ok) {
      flash(editingShow ? 'Đã cập nhật suất diễn & giá vé thành công!' : 'Đã thêm suất diễn mới!');
      setEditingShow(null);
      setNewShowOpen(false);
      onShowsChanged();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleSeatOverride = async (status: 'unavailable' | 'available') => {
    if (pickedSeats.length === 0) return;
    const res = await adminApi.updateSeatOverrides(seatShowId, {
      seatIds: pickedSeats,
      status,
      note: status === 'unavailable' ? 'Khóa ghế nội bộ từ Admin' : '',
    });
    if (res.ok) {
      flash(
        status === 'unavailable'
          ? `Đã khóa ${pickedSeats.length} ghế (${pickedSeats.join(', ')}) trên toàn hệ thống 2D/3D!`
          : `Đã mở lại ${pickedSeats.length} ghế thành trống!`
      );
      setPickedSeats([]);
      void loadSeatStatuses();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pickedSeats.length === 0) {
      flash('Hãy chọn ít nhất 1 ghế trống trên lưới ghế bên trái.');
      return;
    }
    const res = await adminApi.createManualOrder({
      showId: seatShowId,
      seatIds: pickedSeats,
      customerName: manualCustomer.name,
      customerPhone: manualCustomer.phone,
      customerEmail: manualCustomer.email,
      notes: manualCustomer.notes,
      markAsPaid: true,
    });
    if (res.ok && res.order) {
      flash(
        `Đã xuất đơn ${res.order.orderCode} (${res.order.tickets?.length || pickedSeats.length} vé QR riêng) + kích hoạt gửi Gmail/Zalo OA!`
      );
      setPickedSeats([]);
      setManualCustomer({ name: '', phone: '', email: '', notes: '' });
      void loadSeatStatuses();
      void loadOrders();
    } else {
      flash(`Lỗi đặt vé hộ: ${res.error}`);
    }
  };

  const exportOrdersCsv = () => {
    const header = ['MaDon', 'SuatDien', 'KhachHang', 'SDT', 'Email', 'Ghe', 'SoVe', 'TongTien', 'TrangThai', 'NguoiBan', 'MaRef', 'NgayTao'];
    const rows = orders.map((o) => [
      o.orderCode,
      `"${(o.showTitle || '').replace(/"/g, '""')}"`,
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      `="${o.customerPhone}"`,
      o.customerEmail || '',
      `"${o.seatIds.join(' ')}"`,
      o.seatIds.length,
      o.total,
      o.paymentStatus || '',
      `"${o.seller?.fullName || 'Khách trực tiếp'}"`,
      o.refCode || '',
      o.createdAt,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `momang-don-hang-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const zoneNames = Array.from(new Set(ALL_SEATS.map((s) => s.zoneLabel)));
  const zoneSeats = ALL_SEATS.filter((s) => s.zoneLabel === seatZoneFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#F9DE91]">03. Quản trị bán vé, suất diễn &amp; sơ đồ ghế</h2>
          <p className="text-xs text-white/60">
            Quản lý đơn hàng, khách hàng, đặt vé hộ ghi nhận doanh số người bán, điều chỉnh suất diễn/giá vé &amp; khóa ghế nội bộ.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1522] border border-white/10">
          {(
            [
              { id: 'orders', label: 'Đơn đặt vé', icon: Ticket },
              { id: 'seats', label: 'Sơ đồ ghế & Đặt hộ', icon: Armchair },
              ...(isAdmin ? [{ id: 'shows' as SubTab, label: 'Suất diễn & Giá', icon: Calendar }] : []),
              { id: 'customers', label: 'Khách hàng', icon: Users },
            ] as Array<{ id: SubTab; label: string; icon: typeof Ticket }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  subTab === t.id ? 'bg-[#E8B951] text-[#141008]' : 'text-white/70 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* SUB-TAB 1: ORDERS LIST */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mã đơn, tên khách, SĐT, mã ghế, mã Ref..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white focus:border-[#E8B951] outline-none"
              />
            </div>
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white outline-none"
            >
              <option value="ALL">Mọi suất diễn</option>
              {shows.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.artist}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white outline-none"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="paid">Đã thanh toán</option>
              <option value="pending">Chờ thanh toán</option>
              <option value="cancelled">Đã hủy</option>
              <option value="expired">Hết hạn giữ ghế</option>
            </select>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Tải lại
            </button>
            <button
              type="button"
              onClick={exportOrdersCsv}
              className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel (CSV)
            </button>
          </div>

          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-3.5 py-2.5">Mã đơn / Thời gian</th>
                  <th className="px-3 py-2.5">Khách hàng</th>
                  <th className="px-3 py-2.5">Suất diễn &amp; Vé QR riêng</th>
                  <th className="px-3 py-2.5">Người bán / Đại lý</th>
                  <th className="px-3 py-2.5 text-right">Tổng tiền</th>
                  <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-white/45">
                      Chưa có đơn hàng nào khớp bộ lọc. Hãy thử đặt 1 đơn ở trang chủ hoặc sang tab &quot;Sơ đồ ghế &amp; Đặt hộ&quot;!
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.orderCode} className="hover:bg-white/[0.03] align-top">
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono font-bold text-[#F9DE91]">{o.orderCode}</div>
                        <div className="text-[10px] text-white/45">
                          {new Date(o.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{o.customerName}</div>
                        <div className="text-[10.5px] text-white/65">{o.customerPhone}</div>
                        {o.customerEmail && <div className="text-[10px] text-white/45">{o.customerEmail}</div>}
                      </td>
                      <td className="px-3 py-2.5 max-w-[260px]">
                        <div className="font-medium text-white truncate">{o.showTitle}</div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(o.tickets && o.tickets.length > 0 ? o.tickets : o.seatIds.map((id) => ({ seatId: id, ticketCode: '', status: 'valid' as const }))).map(
                            (t) => (
                              <span
                                key={`${o.orderCode}-${t.seatId}`}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                                  t.status === 'checked_in'
                                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                    : 'bg-white/[0.06] border-white/15 text-[#F9DE91]'
                                }`}
                                title={t.ticketCode || t.seatId}
                              >
                                {t.seatId}
                                {t.status === 'checked_in' ? ' ✓' : ''}
                              </span>
                            )
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {o.seller ? (
                          <div>
                            <div className="text-white font-medium">{o.seller.fullName}</div>
                            <div className="text-[10px] text-[#F9DE91]">
                              Ref: {o.refCode || o.seller.refCode}
                              {o.commissionAmount ? ` • HH: ${fmtVnd(o.commissionAmount)}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-white/45">Khách mua trực tiếp</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#F9DE91]">{fmtVnd(o.total)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.paymentStatus === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : o.paymentStatus === 'pending'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {o.paymentStatus === 'paid'
                            ? 'Đã thanh toán'
                            : o.paymentStatus === 'pending'
                              ? 'Chờ PayOS'
                              : o.paymentStatus === 'cancelled'
                                ? 'Đã hủy'
                                : 'Hết hạn'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          {isAdmin && o.paymentStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await adminApi.markOrderPaid(o.orderCode);
                                flash(r.ok ? `Đã xác nhận thu tiền & phát hành QR cho đơn ${o.orderCode}` : `Lỗi: ${r.error}`);
                                void loadOrders();
                              }}
                              title="Xác nhận đã thanh toán & xuất QR"
                              className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {o.paymentStatus === 'paid' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await adminApi.resendTickets(o.orderCode, null);
                                flash(r.ok ? `Đã kích hoạt gửi lại vé Gmail & Zalo OA cho đơn ${o.orderCode}!` : `Lỗi: ${r.error}`);
                              }}
                              title="Gửi lại vé qua Gmail & Zalo OA"
                              className="p-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && o.paymentStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Hủy đơn ${o.orderCode} và mở lại các ghế này?`)) return;
                                const r = await adminApi.cancelOrder(o.orderCode);
                                flash(r.ok ? `Đã hủy đơn ${o.orderCode} & trả lại ghế trống.` : `Lỗi: ${r.error}`);
                                void loadOrders();
                              }}
                              title="Hủy đơn & hoàn ghế"
                              className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: SEAT MAP MANAGEMENT & AGENT MANUAL BOOKING */}
      {subTab === 'seats' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={seatShowId}
                onChange={(e) => {
                  setSeatShowId(e.target.value);
                  setPickedSeats([]);
                }}
                className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none"
              >
                {shows.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.artist} — {sh.dateLabel}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 flex-wrap">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={pickedSeats.length === 0}
                      onClick={() => void handleSeatOverride('unavailable')}
                      className="px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 text-[11px] font-semibold text-red-200 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" /> Khóa ghế ({pickedSeats.length})
                    </button>
                    <button
                      type="button"
                      disabled={pickedSeats.length === 0}
                      onClick={() => void handleSeatOverride('available')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" /> Mở khóa
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Zone Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {zoneNames.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSeatZoneFilter(z)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                    seatZoneFilter === z
                      ? 'bg-[#E8B951] text-[#141008] border-[#F9DE91]'
                      : 'bg-white/[0.05] text-white/75 border-white/10'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>

            {/* Interactive Seat Grid */}
            <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1.5 max-h-[360px] overflow-y-auto p-2 rounded-xl bg-black/35 border border-white/10">
              {zoneSeats.map((s) => {
                const st = seatStatuses[s.id] ?? 'available';
                const selected = pickedSeats.includes(s.id);
                const disabled = st === 'sold';
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setPickedSeats((prev) =>
                        prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                      )
                    }
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                      selected
                        ? 'bg-[#E8B951] text-[#141008] border-white ring-2 ring-[#F9DE91]/60'
                        : st === 'sold'
                          ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed line-through'
                          : st === 'unavailable'
                            ? 'bg-red-950/80 text-red-300 border-red-500/50'
                            : st === 'reserved'
                              ? 'bg-amber-900/60 text-amber-200 border-amber-500/50'
                              : 'bg-white/[0.06] text-white border-white/15 hover:border-[#E8B951]'
                    }`}
                    title={`${s.id} (${s.tier}) — ${st}`}
                  >
                    {s.id}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-white/60">
              <span>🟡 Đang chọn</span>
              <span>⬜ Trống</span>
              <span className="text-red-300">🟥 Admin khóa nội bộ</span>
              <span className="text-amber-300">🟧 Đang giữ chỗ PayOS</span>
              <span className="text-slate-400">⬛ Đã bán</span>
            </div>
          </div>

          {/* Right: Quick Manual / Agent Booking Form */}
          <form
            onSubmit={handleManualOrder}
            className="rounded-2xl p-4 bg-[#0D1522] border border-[#E8B951]/35 space-y-3 h-fit"
          >
            <div>
              <h3 className="text-sm font-bold text-[#F9DE91]">Đặt vé hộ khách / Xuất vé tại quầy</h3>
              <p className="text-[11px] text-white/55 mt-0.5">
                Đơn sẽ tự ghi nhận doanh số cho: <strong className="text-white">{user.fullName}</strong> ({user.refCode}).
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-xs">
              <div className="text-white/55 text-[10.5px]">Ghế đã chọn ({pickedSeats.length}):</div>
              <div className="font-mono font-bold text-[#F9DE91] mt-0.5">
                {pickedSeats.length > 0 ? pickedSeats.join(', ') : 'Chưa chọn ghế nào bên trái'}
              </div>
            </div>
            <input
              required
              value={manualCustomer.name}
              onChange={(e) => setManualCustomer((c) => ({ ...c, name: e.target.value }))}
              placeholder="Họ tên khách hàng *"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[#E8B951]"
            />
            <input
              required
              value={manualCustomer.phone}
              onChange={(e) => setManualCustomer((c) => ({ ...c, phone: e.target.value }))}
              placeholder="Số điện thoại (nhận Zalo OA) *"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[#E8B951]"
            />
            <input
              type="email"
              value={manualCustomer.email}
              onChange={(e) => setManualCustomer((c) => ({ ...c, email: e.target.value }))}
              placeholder="Email Gmail nhận vé QR"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[#E8B951]"
            />
            <input
              value={manualCustomer.notes}
              onChange={(e) => setManualCustomer((c) => ({ ...c, notes: e.target.value }))}
              placeholder="Ghi chú (VD: Đã CK trực tiếp, khách VIP...)"
              className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[#E8B951]"
            />
            <button
              type="submit"
              disabled={pickedSeats.length === 0}
              className="gold-cta w-full py-2.5 rounded-xl text-xs font-bold disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" /> Xuất vé QR ngay &amp; Gửi Gmail/Zalo
            </button>
          </form>
        </div>
      )}

      {/* SUB-TAB 3: SHOWS & TIER PRICING CRUD (ADMIN ONLY) */}
      {subTab === 'shows' && isAdmin && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingShow(null);
                setShowForm({
                  title: '',
                  artist: '',
                  subtitle: '',
                  dateLabel: '',
                  timeLabel: '20:00 – 22:30',
                  genre: 'Live Acoustic',
                  priceVvip: 650000,
                  priceVip: 520000,
                  priceStandard: 390000,
                  priceEconomy: 280000,
                  status: 'open',
                });
                setNewShowOpen(true);
              }}
              className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm suất diễn mới
            </button>
          </div>

          {(newShowOpen || editingShow) && (
            <form
              onSubmit={handleSaveShow}
              className="rounded-2xl p-4 bg-[#0D1522] border border-[#E8B951]/45 space-y-3"
            >
              <div className="text-sm font-bold text-[#F9DE91]">
                {editingShow ? `Chỉnh sửa suất diễn: ${editingShow.title}` : 'Tạo suất diễn mới'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <input
                  required
                  value={showForm.title}
                  onChange={(e) => setShowForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Tên chương trình *"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <input
                  required
                  value={showForm.artist}
                  onChange={(e) => setShowForm((f) => ({ ...f, artist: e.target.value }))}
                  placeholder="Ca sĩ / Nghệ sĩ *"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <input
                  required
                  value={showForm.dateLabel}
                  onChange={(e) => setShowForm((f) => ({ ...f, dateLabel: e.target.value }))}
                  placeholder="Ngày diễn (VD: Thứ Bảy, 20/03/2027) *"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <input
                  value={showForm.timeLabel}
                  onChange={(e) => setShowForm((f) => ({ ...f, timeLabel: e.target.value }))}
                  placeholder="Khung giờ"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <input
                  value={showForm.subtitle}
                  onChange={(e) => setShowForm((f) => ({ ...f, subtitle: e.target.value }))}
                  placeholder="Mô tả ngắn"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                />
                <select
                  value={showForm.status}
                  onChange={(e) => setShowForm((f) => ({ ...f, status: e.target.value }))}
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
                >
                  <option value="open">Đang mở bán</option>
                  <option value="paused">Tạm dừng bán</option>
                  <option value="ended">Đã kết thúc</option>
                </select>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                {(
                  [
                    ['priceVvip', 'Giá VVIP', TIER_META.VVIP.color],
                    ['priceVip', 'Giá VIP', TIER_META.VIP.color],
                    ['priceStandard', 'Giá Standard', TIER_META.Standard.color],
                    ['priceEconomy', 'Giá Economy', TIER_META.Economy.color],
                  ] as const
                ).map(([key, label, color]) => (
                  <label key={key} className="space-y-1">
                    <span className="flex items-center gap-1.5 text-[11px] text-white/75">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} /> {label}
                    </span>
                    <input
                      type="number"
                      step={10000}
                      value={showForm[key]}
                      onChange={(e) => setShowForm((f) => ({ ...f, [key]: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-[#F9DE91] font-bold"
                    />
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingShow(null);
                    setNewShowOpen(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="gold-cta px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Lưu suất diễn
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shows.map((sh) => (
              <div key={sh.id} className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-white text-sm">{sh.title}</div>
                    <div className="text-xs text-[#F9DE91]">
                      {sh.dateLabel} • {sh.timeLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingShow(sh);
                      setNewShowOpen(false);
                      setShowForm({
                        title: sh.title,
                        artist: sh.artist,
                        subtitle: sh.subtitle,
                        dateLabel: sh.dateLabel,
                        timeLabel: sh.timeLabel,
                        genre: sh.genre,
                        priceVvip: sh.tierPrices.VVIP,
                        priceVip: sh.tierPrices.VIP,
                        priceStandard: sh.tierPrices.Standard,
                        priceEconomy: sh.tierPrices.Economy,
                        status: sh.status || 'open',
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#F9DE91] cursor-pointer"
                  >
                    Sửa giá / lịch
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[10.5px]">
                  {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier) => (
                    <div key={tier} className="p-2 rounded-xl bg-black/35 border border-white/10">
                      <div className="text-white/55">{tier}</div>
                      <div className="font-bold text-[#F9DE91]">{fmtVnd(sh.tierPrices[tier])}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CUSTOMERS CRM */}
      {subTab === 'customers' && (
        <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Số điện thoại</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5 text-right">Số đơn</th>
                <th className="px-3 py-2.5 text-right">Tổng chi tiêu</th>
                <th className="px-4 py-2.5 text-right">Đặt gần nhất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-white/45">
                    Chưa có dữ liệu khách hàng.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-2.5 font-semibold text-white">{c.full_name}</td>
                    <td className="px-3 py-2.5 font-mono text-[#F9DE91]">{c.phone}</td>
                    <td className="px-3 py-2.5 text-white/70 flex items-center gap-1">
                      <Mail className="w-3 h-3 text-white/40" /> {c.email || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-white font-semibold">{c.total_orders}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300 font-bold">{fmtVnd(c.total_spent)}</td>
                    <td className="px-4 py-2.5 text-right text-white/50">
                      {c.last_order_at ? new Date(c.last_order_at).toLocaleString('vi-VN') : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
