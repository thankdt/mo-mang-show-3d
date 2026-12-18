import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Armchair,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Mail,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Send,
  Tag,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { AdminSeatMap2D } from '@/features/admin/AdminSeatMap2D';
import { adminApi } from '@/services/adminApi';
import { fetchShowSeatStates, validateVoucherApi } from '@/services/bookingApi';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import type {
  AdminUser,
  BookingOrder,
  IssuedTicket,
  PayOSPaymentInfo,
  SeatOverrideRecord,
  SeatStatus,
  ShowEvent,
} from '@/types/venue';

type SubTab = 'orders' | 'manual';

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

/** Neutralize Excel/Sheets CSV Formula Injection (=, +, -, @, TAB, CR) before quoting */
function csvSafeCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function AdminSeatQrCard({ ticket }: { ticket: IssuedTicket }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void QRCode.toDataURL(ticket.qrPayload, {
      width: 220,
      margin: 2,
      color: { dark: '#0B121D', light: '#FFFDF7' },
    }).then(setQrUrl);
  }, [ticket.qrPayload]);

  return (
    <div className="rounded-2xl p-3.5 bg-black/45 border border-white/12 space-y-2 text-center">
      <div className="flex items-center justify-between gap-1 text-[10.5px]">
        <span className="font-bold text-[#F9DE91]">Ghế {ticket.seatId}</span>
        <span
          className="px-2 py-0.5 rounded-full text-white font-bold text-[10px]"
          style={{ backgroundColor: TIER_META[ticket.tier]?.color || '#E8B951' }}
        >
          {ticket.tier}
        </span>
      </div>
      {qrUrl && (
        <div className="inline-block p-1.5 rounded-xl bg-[#FFFDF7]">
          <img src={qrUrl} alt={ticket.ticketCode} className="w-32 h-32" />
        </div>
      )}
      <div className="font-mono text-[10.5px] font-bold text-white">{ticket.ticketCode}</div>
      <div>
        {ticket.status === 'checked_in' ? (
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
            ✓ Đã vào cửa ({ticket.gateName || 'Cổng'})
          </span>
        ) : ticket.status === 'cancelled' ? (
          <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-[10px] font-bold">Đã hủy</span>
        ) : (
          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">Hợp lệ</span>
        )}
      </div>
      <div className="flex items-center gap-1.5 pt-1">
        {qrUrl && (
          <a
            href={qrUrl}
            download={`Ve-${ticket.seatId}-${ticket.ticketCode}.png`}
            className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] text-white font-semibold flex items-center justify-center gap-1"
          >
            <Download className="w-3 h-3 text-[#F9DE91]" /> Tải QR
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(ticket.qrPayload);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-[10.5px] text-[#F9DE91] flex items-center gap-1 cursor-pointer"
        >
          <Copy className="w-3 h-3" /> {copied ? 'Đã copy' : 'Copy'}
        </button>
      </div>
    </div>
  );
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
  const [toast, setToast] = useState<string | null>(null);

  // Orders Paginated State
  const [orders, setOrders] = useState<BookingOrder[]>([]);
  const [agents, setAgents] = useState<AdminUser[]>([]);
  const [filterShow, setFilterShow] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterSeller, setFilterSeller] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Order Detail Modal + Inline Edit Customer + Atomic Seat Swap
  const [selectedOrder, setSelectedOrder] = useState<BookingOrder | null>(null);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editCustForm, setEditCustForm] = useState({ name: '', phone: '', email: '', notes: '' });
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapStatuses, setSwapStatuses] = useState<Record<string, SeatStatus>>({});
  const [swapOverrides, setSwapOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [swapNewSeats, setSwapNewSeats] = useState<string[]>([]);
  const [swapping, setSwapping] = useState(false);

  // Manual Booking on 2D Map State
  const [seatShowId, setSeatShowId] = useState<string>(shows[0]?.id || '6b1285f4293eb55cec12f656');
  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>({});
  const [seatOverrides, setSeatOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [pickedSeats, setPickedSeats] = useState<string[]>([]);
  const [manualVoucher, setManualVoucher] = useState('');
  const [manualVoucherInfo, setManualVoucherInfo] = useState<{
    code: string;
    label: string;
    discount: number;
  } | null>(null);
  const [manualVoucherErr, setManualVoucherErr] = useState<string | null>(null);
  const [manualPaymentMethod, setManualPaymentMethod] = useState<
    'cash_counter' | 'bank_transfer' | 'complimentary_vip' | 'payos'
  >(isAdmin ? 'cash_counter' : 'payos');
  const [manualSellerId, setManualSellerId] = useState<string>('');
  const [manualCust, setManualCust] = useState({ name: '', phone: '', email: '', note: '' });
  const [creatingManual, setCreatingManual] = useState(false);
  const [manualPayosModal, setManualPayosModal] = useState<{ order: BookingOrder; payment: PayOSPaymentInfo } | null>(
    null
  );

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!seatShowId && shows[0]?.id) setSeatShowId(shows[0].id);
  }, [shows, seatShowId]);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    const res = await adminApi.getOrders({
      showId: filterShow,
      status: filterStatus,
      sellerId: filterSeller !== 'ALL' ? filterSeller : undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      q: search.trim() || undefined,
      page,
      pageSize: 20,
    });
    if (res.ok) {
      setOrders(res.orders);
      setPagination({
        page: res.page || 1,
        pageSize: res.pageSize || 20,
        total: res.totalCount || 0,
        totalPages: res.totalPages || 1,
      });
    }
    setLoadingOrders(false);
  }, [filterShow, filterStatus, filterSeller, fromDate, toDate, search, page]);

  useEffect(() => {
    if (subTab === 'orders') void loadOrders();
  }, [subTab, loadOrders, liveTick]);

  useEffect(() => {
    if (user.role === 'admin' || user.role === 'agency') {
      void adminApi.getAgents().then((r) => {
        if (r.ok) setAgents(r.agents);
      });
    }
  }, [user.role]);

  const loadSeatMap = useCallback(async () => {
    if (!seatShowId) return;
    const res = await fetchShowSeatStates(seatShowId);
    if (res) {
      setSeatStatuses(res.statuses || {});
      const ovMap: Record<string, SeatOverrideRecord> = {};
      for (const ov of res.overrides || []) {
        const key = ov.seat_id;
        if (key) ovMap[key] = ov;
      }
      setSeatOverrides(ovMap);
    }
  }, [seatShowId]);

  useEffect(() => {
    if (subTab === 'manual') void loadSeatMap();
  }, [subTab, loadSeatMap, liveTick]);

  const openOrderDetail = (ord: BookingOrder) => {
    setEditingCustomer(false);
    setSelectedOrder(ord);
    setEditCustForm({
      name: ord.customerName,
      phone: ord.customerPhone,
      email: ord.customerEmail || '',
      notes: ord.notes || '',
    });
  };

  const handleSaveCustomerInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const res = await adminApi.updateOrderCustomer(selectedOrder.orderCode, {
      customerName: editCustForm.name.trim(),
      customerPhone: editCustForm.phone.trim(),
      customerEmail: editCustForm.email.trim(),
      notes: editCustForm.notes.trim(),
    });
    if (res.ok && res.order) {
      setSelectedOrder(res.order);
      setEditingCustomer(false);
      flash('Đã cập nhật thông tin khách hàng cho đơn và tất cả vé!');
      void loadOrders();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleOpenSeatSwap = async () => {
    if (!selectedOrder) return;
    const st = await fetchShowSeatStates(selectedOrder.showId);
    if (st) {
      setSwapStatuses(st.statuses || {});
      const ovMap: Record<string, SeatOverrideRecord> = {};
      for (const ov of st.overrides || []) {
        const key = ov.seat_id;
        if (key) ovMap[key] = ov;
      }
      setSwapOverrides(ovMap);
    }
    setSwapNewSeats([]);
    setSwapModalOpen(true);
  };

  const handleConfirmSeatSwap = async () => {
    if (!selectedOrder) return;
    if (swapNewSeats.length !== selectedOrder.seatIds.length) {
      flash(`Vui lòng chọn đúng ${selectedOrder.seatIds.length} ghế mới để đổi ngang.`);
      return;
    }
    setSwapping(true);
    const res = await adminApi.changeOrderSeats(selectedOrder.orderCode, swapNewSeats);
    setSwapping(false);
    if (res.ok && res.order) {
      setSelectedOrder(res.order);
      setSwapModalOpen(false);
      flash(`Đã đổi ghế thành công sang ${swapNewSeats.join(', ')} và tái phát hành mã QR mới!`);
      void loadOrders();
      onShowsChanged();
    } else {
      flash(`Lỗi đổi ghế: ${res.error}`);
    }
  };

  const handleExportOrdersCsv = async () => {
    setExportingCsv(true);
    const res = await adminApi.getOrders({
      showId: filterShow,
      status: filterStatus,
      sellerId: filterSeller !== 'ALL' ? filterSeller : undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      q: search.trim() || undefined,
      exportAll: true,
    });
    setExportingCsv(false);
    const rowsToExport = res.ok ? res.orders : orders;
    const headers = [
      'Mã đơn',
      'Trạng thái',
      'Suất diễn',
      'Khách hàng',
      'SĐT',
      'Email',
      'Ghế',
      'Số vé',
      'Tạm tính',
      'Mã Voucher',
      'Giảm giá',
      'Thanh toán',
      'HH Trực tiếp',
      'HH Override ĐL',
      'Tổng Hoa hồng',
      'Người bán',
      'Phương thức',
      'Thời gian tạo',
    ];
    const rows = rowsToExport.map((o) => [
      o.orderCode,
      o.paymentStatus,
      o.showTitle,
      o.customerName,
      o.customerPhone,
      o.customerEmail,
      o.seatIds.join(' | '),
      o.seatIds.length,
      o.subtotal,
      o.voucherCode || '',
      o.discount,
      o.total,
      o.sellerCommissionAmount ?? 0,
      o.agencyOverrideAmount ?? 0,
      o.commissionAmount ?? 0,
      o.seller?.fullName || 'Khách trực tiếp',
      o.paymentMethod || 'payos',
      o.createdAt,
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvSafeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `don-hang-mo-mang-v2-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash(`Đã xuất đầy đủ ${rowsToExport.length} đơn hàng ra file CSV!`);
  };

  const selectedSeatShow = useMemo(
    () => shows.find((s) => s.id === seatShowId) ?? shows[0],
    [shows, seatShowId]
  );

  const pickedSubtotal = useMemo(() => {
    if (!selectedSeatShow) return 0;
    return pickedSeats.reduce((sum, id) => {
      const seat = SEATS_BY_ID[id];
      return sum + (seat ? getEffectiveSeatPricing(selectedSeatShow, seat, seatOverrides).price : 0);
    }, 0);
  }, [pickedSeats, selectedSeatShow, seatOverrides]);

  const handleValidateManualVoucher = async () => {
    setManualVoucherErr(null);
    if (!manualVoucher.trim()) {
      setManualVoucherInfo(null);
      return;
    }
    if (pickedSeats.length === 0) {
      setManualVoucherErr('Vui lòng chọn ghế trước khi áp mã.');
      return;
    }
    const res = await validateVoucherApi({
      showId: seatShowId,
      seatIds: pickedSeats,
      voucherCode: manualVoucher.trim().toUpperCase(),
      customerPhone: manualCust.phone.trim(),
    });
    if (res.ok && res.valid && res.voucherCode) {
      setManualVoucherInfo({
        code: res.voucherCode,
        label: res.voucherLabel || res.voucherCode,
        discount: res.discount || 0,
      });
    } else {
      setManualVoucherInfo(null);
      setManualVoucherErr(res.error || 'Mã giảm giá không hợp lệ.');
    }
  };

  const handleManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pickedSeats.length === 0) {
      flash('Vui lòng chọn ít nhất 1 ghế trống trên sơ đồ 2D.');
      return;
    }
    setCreatingManual(true);
    const issueNow = isAdmin && manualPaymentMethod !== 'payos';
    const res = await adminApi.createManualOrder({
      showId: seatShowId,
      seatIds: pickedSeats,
      customerName: manualCust.name.trim(),
      customerPhone: manualCust.phone.trim(),
      customerEmail: manualCust.email.trim(),
      voucherCode: manualVoucherInfo?.code || null,
      paymentMethod: manualPaymentMethod,
      sellerUserId: isAdmin && manualSellerId ? Number(manualSellerId) : null,
      notes: manualCust.note.trim(),
      markAsPaid: issueNow,
    });
    setCreatingManual(false);

    if (res.ok && res.order) {
      setPickedSeats([]);
      setManualCust({ name: '', phone: '', email: '', note: '' });
      setManualVoucher('');
      setManualVoucherInfo(null);
      void loadSeatMap();
      void loadOrders();
      onShowsChanged();

      if (res.payment) {
        setManualPayosModal({ order: res.order, payment: res.payment });
        flash(`Đã tạo đơn giữ chỗ PayOS ${res.order.orderCode} — Gửi mã VietQR cho khách thanh toán!`);
      } else {
        flash(`Đã xuất vé thành công cho đơn ${res.order.orderCode} (${res.order.tickets?.length} mã QR)!`);
        setSelectedOrder(res.order);
      }
    } else {
      flash(`Lỗi đặt vé hộ: ${res.error}`);
    }
  };

  const manualFinalTotal =
    manualPaymentMethod === 'complimentary_vip'
      ? 0
      : Math.max(0, pickedSubtotal - (manualVoucherInfo?.discount ?? 0));

  const swapShowObj = useMemo(
    () => shows.find((s) => s.id === selectedOrder?.showId) ?? shows[0],
    [shows, selectedOrder?.showId]
  );

  return (
    <div className="space-y-4">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Quản trị Đơn hàng &amp; Đặt vé hộ</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Quản lý toàn bộ đơn đặt vé, phân trang &amp; xuất CSV đầy đủ, sửa thông tin khách, đổi ghế tái cấp QR và đặt vé trực quan trên sơ đồ 2D.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['orders', `Danh sách Đơn hàng (${pagination.total})`, Ticket],
              ['manual', 'Đặt vé hộ trên Sơ đồ 2D', Armchair],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                subTab === id
                  ? 'bg-[#E8B951] text-[#141008]'
                  : 'bg-white/[0.05] text-white/75 hover:bg-white/10 border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 1: PAGINATED ORDERS TABLE + FULL CSV EXPORT
         ===================================================================== */}
      {subTab === 'orders' && (
        <div className="space-y-3">
          {/* Multi-Filter Bar */}
          <div className="p-3 rounded-2xl bg-[#0D1522] border border-white/10 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm mã đơn, tên khách, SĐT, mã ghế..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white focus:border-[#E8B951] outline-none"
              />
            </div>

            <select
              value={filterShow}
              onChange={(e) => {
                setFilterShow(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            >
              <option value="ALL">Tất cả suất diễn</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} ({s.dateLabel})
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="paid">Đã thanh toán</option>
              <option value="pending">Chờ PayOS</option>
              <option value="cancelled">Đã hủy / Hết hạn</option>
            </select>

            {(user.role === 'admin' || user.role === 'agency') && agents.length > 0 && (
              <select
                value={filterSeller}
                onChange={(e) => {
                  setFilterSeller(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
              >
                <option value="ALL">Tất cả người bán</option>
                {agents
                  .filter((a) => a.role !== 'checkin')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.refCode})
                    </option>
                  ))}
              </select>
            )}

            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            />
            <span className="text-white/40">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            />

            <button
              type="button"
              onClick={() => void loadOrders()}
              className="px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-[#F9DE91] cursor-pointer"
              title="Làm mới"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => void handleExportOrdersCsv()}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> {exportingCsv ? 'Đang xuất...' : 'Xuất Full CSV'}
            </button>
          </div>

          {/* Orders Table */}
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                  <tr>
                    <th className="px-3.5 py-2.5">Mã đơn &amp; Thời gian</th>
                    <th className="px-3 py-2.5">Khách hàng</th>
                    <th className="px-3 py-2.5">Suất diễn &amp; Ghế</th>
                    <th className="px-3 py-2.5 text-right">Thanh toán</th>
                    <th className="px-3 py-2.5 text-right">Hoa hồng</th>
                    <th className="px-3 py-2.5">Người bán</th>
                    <th className="px-3 py-2.5 text-center">Trạng thái</th>
                    <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-white/45">
                        Chưa có đơn hàng nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.orderCode} className="hover:bg-white/[0.03]">
                        <td className="px-3.5 py-2.5">
                          <div className="font-mono font-bold text-[#F9DE91]">{o.orderCode}</div>
                          <div className="text-[10px] text-white/45">
                            {new Date(o.createdAt).toLocaleString('vi-VN')}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-white">{o.customerName}</div>
                          <div className="text-[10.5px] text-white/55">{o.customerPhone}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-white/90 font-medium truncate max-w-[190px]">{o.showTitle}</div>
                          <div className="text-[10.5px] text-[#F9DE91] font-mono">
                            {o.seatIds.join(', ')} ({o.seatIds.length} ghế)
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="font-bold text-[#F9DE91]">{fmtVnd(o.total)}</div>
                          {o.discount > 0 && (
                            <div className="text-[10px] text-pink-300">
                              {o.voucherCode} (-{fmtVnd(o.discount)})
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="text-emerald-300 font-semibold">{fmtVnd(o.commissionAmount ?? 0)}</div>
                          {(o.agencyOverrideAmount ?? 0) > 0 && (
                            <div className="text-[9.5px] text-purple-300">
                              TT {fmtVnd(o.sellerCommissionAmount ?? 0)} + ĐL {fmtVnd(o.agencyOverrideAmount ?? 0)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-white/85">{o.seller?.fullName || 'Khách trực tiếp'}</div>
                          {o.refCode && <div className="text-[10px] font-mono text-[#F9DE91]">{o.refCode}</div>}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              o.paymentStatus === 'paid'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : o.paymentStatus === 'pending'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-red-500/20 text-red-300'
                            }`}
                          >
                            {o.paymentStatus === 'paid'
                              ? 'Đã thu'
                              : o.paymentStatus === 'pending'
                                ? 'Chờ PayOS'
                                : 'Đã hủy'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openOrderDetail(o)}
                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F9DE91] text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" /> QR
                            </button>
                            {isAdmin && o.paymentStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Xác nhận đã nhận tiền cho đơn ${o.orderCode} và phát hành QR?`))
                                    return;
                                  const r = await adminApi.markOrderPaid(o.orderCode);
                                  if (r.ok) {
                                    flash(`Đã xác nhận thanh toán & phát hành vé cho đơn ${o.orderCode}!`);
                                    void loadOrders();
                                  } else flash(`Lỗi: ${r.error}`);
                                }}
                                className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 cursor-pointer"
                                title="Xác nhận đã thu tiền"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdmin && o.paymentStatus !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Hủy đơn ${o.orderCode} và mở bán lại các ghế ${o.seatIds.join(', ')}?`))
                                    return;
                                  const r = await adminApi.cancelOrder(o.orderCode);
                                  if (r.ok) {
                                    flash(`Đã hủy đơn ${o.orderCode} và trả ghế về sơ đồ.`);
                                    void loadOrders();
                                    onShowsChanged();
                                  } else flash(`Lỗi: ${r.error}`);
                                }}
                                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 cursor-pointer"
                                title="Hủy đơn & giải phóng ghế"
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

            {/* Pagination Footer */}
            <div className="px-4 py-2.5 bg-black/25 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-white/55">
                Trang <strong className="text-white">{pagination.page}</strong> / {pagination.totalPages} (Tổng{' '}
                <strong className="text-[#F9DE91]">{pagination.total}</strong> đơn)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-35 text-white flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-35 text-white flex items-center gap-1 cursor-pointer"
                >
                  Sau <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: MANUAL BOOKING ON VISUAL 2D SEAT MAP + VOUCHER + VIP 0Đ
         ===================================================================== */}
      {subTab === 'manual' && selectedSeatShow && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#0D1522] border border-white/10 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-white/60 font-semibold">Suất diễn:</span>
                <select
                  value={seatShowId}
                  onChange={(e) => {
                    setSeatShowId(e.target.value);
                    setPickedSeats([]);
                    setManualVoucherInfo(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
                >
                  {shows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.artist} — {s.dateLabel}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void loadSeatMap()}
                className="px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 text-[#F9DE91] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Cập nhật ghế trống
              </button>
            </div>

            <AdminSeatMap2D
              show={selectedSeatShow}
              statuses={seatStatuses}
              overrides={seatOverrides}
              selectedSeatIds={pickedSeats}
              onToggleSeat={(id) => {
                setPickedSeats((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
                setManualVoucherInfo(null);
              }}
              onReplaceSelection={(ids) => {
                setPickedSeats(ids);
                setManualVoucherInfo(null);
              }}
              mode="booking"
              maxSelected={20}
            />
          </div>

          {/* Right Checkout Form */}
          <form
            onSubmit={handleManualBooking}
            className="xl:col-span-4 rounded-2xl p-4 bg-[#0D1522] border border-[#E8B951]/35 space-y-3 text-xs h-fit"
          >
            <div className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Tạo đơn đặt vé hộ ({pickedSeats.length} ghế)
            </div>

            {pickedSeats.length === 0 ? (
              <div className="p-4 rounded-xl bg-black/30 border border-dashed border-white/15 text-center text-white/45">
                Click vào các ghế còn trống trên sơ đồ 2D bên trái để chọn ghế cho khách.
              </div>
            ) : (
              <div className="max-h-28 overflow-y-auto p-2 rounded-xl bg-black/35 border border-white/10 space-y-1">
                {pickedSeats.map((id) => {
                  const s = SEATS_BY_ID[id];
                  const eff = s ? getEffectiveSeatPricing(selectedSeatShow, s, seatOverrides) : null;
                  return (
                    <div key={id} className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-white">
                        {id} <span className="text-white/50 font-sans">({eff?.tier})</span>
                      </span>
                      <span className="text-[#F9DE91] font-semibold">{fmtVnd(eff?.price || 0)}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Voucher code */}
            <div className="space-y-1">
              <label className="text-[10.5px] text-white/60 flex items-center gap-1">
                <Tag className="w-3 h-3 text-[#E8B951]" /> Mã giảm giá (tùy chọn)
              </label>
              <div className="flex gap-1.5">
                <input
                  value={manualVoucher}
                  onChange={(e) => setManualVoucher(e.target.value.toUpperCase())}
                  placeholder="Nhập mã Voucher..."
                  className="flex-1 px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleValidateManualVoucher()}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F9DE91] font-semibold cursor-pointer"
                >
                  Áp mã
                </button>
              </div>
              {manualVoucherInfo && (
                <div className="text-[10.5px] text-emerald-300">
                  ✓ {manualVoucherInfo.code}: giảm {fmtVnd(manualVoucherInfo.discount)}
                </div>
              )}
              {manualVoucherErr && <div className="text-[10.5px] text-red-300">{manualVoucherErr}</div>}
            </div>

            {/* Customer Info */}
            <div className="space-y-2">
              <input
                required
                value={manualCust.name}
                onChange={(e) => setManualCust((c) => ({ ...c, name: e.target.value }))}
                placeholder="Họ tên khách hàng *"
                className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                required
                value={manualCust.phone}
                onChange={(e) => setManualCust((c) => ({ ...c, phone: e.target.value }))}
                placeholder="Số điện thoại (Zalo OA) *"
                className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                type="email"
                value={manualCust.email}
                onChange={(e) => setManualCust((c) => ({ ...c, email: e.target.value }))}
                placeholder="Email nhận vé QR (Gmail)"
                className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                value={manualCust.note}
                onChange={(e) => setManualCust((c) => ({ ...c, note: e.target.value }))}
                placeholder="Ghi chú đơn (VD: Khách đặt qua hotline)"
                className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
            </div>

            {/* Payment Method & Seller Attribution */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Hình thức thanh toán</label>
                <select
                  value={manualPaymentMethod}
                  onChange={(e) =>
                    setManualPaymentMethod(
                      e.target.value as 'cash_counter' | 'bank_transfer' | 'complimentary_vip' | 'payos'
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                >
                  {isAdmin && <option value="cash_counter">Thu tiền mặt tại quầy (Xuất QR ngay)</option>}
                  {isAdmin && <option value="bank_transfer">Chuyển khoản trực tiếp (Xuất QR ngay)</option>}
                  {isAdmin && <option value="complimentary_vip">Vé mời ngoại giao / VIP 0đ (Xuất QR ngay)</option>}
                  <option value="payos">Tạo mã VietQR PayOS (Gửi khách chuyển khoản)</option>
                </select>
              </div>

              {isAdmin && agents.length > 0 && (
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Ghi nhận doanh số cho Đại lý / CTV (tùy chọn)</label>
                  <select
                    value={manualSellerId}
                    onChange={(e) => setManualSellerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="">Đơn trực tiếp của Admin</option>
                    {agents
                      .filter((a) => a.role !== 'checkin')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({a.refCode})
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1">
              <div className="flex justify-between text-white/60">
                <span>Tạm tính:</span>
                <span>{fmtVnd(pickedSubtotal)}</span>
              </div>
              {manualVoucherInfo && manualPaymentMethod !== 'complimentary_vip' && (
                <div className="flex justify-between text-emerald-300">
                  <span>Voucher ({manualVoucherInfo.code}):</span>
                  <span>-{fmtVnd(manualVoucherInfo.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#F9DE91] pt-1 border-t border-white/10">
                <span>Tổng cộng:</span>
                <span>{fmtVnd(manualFinalTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingManual || pickedSeats.length === 0}
              className="gold-cta w-full py-2.5 rounded-xl font-bold disabled:opacity-45 cursor-pointer"
            >
              {creatingManual
                ? 'Đang xử lý...'
                : manualPaymentMethod === 'payos'
                  ? 'Tạo mã VietQR PayOS cho khách'
                  : 'Xuất vé QR ngay lập tức'}
            </button>
          </form>
        </div>
      )}

      {/* =====================================================================
          ORDER DETAIL MODAL (QR CARDS + EDIT CUSTOMER + ATOMIC SEAT SWAP!)
         ===================================================================== */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#F9DE91] flex items-center gap-2">
                  <QrCode className="w-4 h-4" /> Chi tiết đơn {selectedOrder.orderCode}
                </h3>
                <p className="text-[11px] text-white/55">
                  {selectedOrder.showTitle} • {selectedOrder.showDateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
                  {/* Customer Info + Post-Sale Actions */}
                  <div className="rounded-xl p-3.5 bg-black/35 border border-white/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white">Thông tin khách hàng &amp; Giao dịch</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setEditingCustomer((v) => !v)}
                            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-[#F9DE91] flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> {editingCustomer ? 'Đóng sửa' : 'Sửa thông tin khách'}
                          </button>
                        )}
                        {isAdmin && selectedOrder.paymentStatus === 'paid' && (
                          <button
                            type="button"
                            onClick={() => void handleOpenSeatSwap()}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-[11px] text-sky-200 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3 h-3" /> Đổi ghế (Tái cấp QR)
                          </button>
                        )}
                      </div>
                    </div>

                    {editingCustomer ? (
                      <form onSubmit={handleSaveCustomerInfo} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <input
                          required
                          value={editCustForm.name}
                          onChange={(e) => setEditCustForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="Họ tên"
                          className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-white"
                        />
                        <input
                          required
                          value={editCustForm.phone}
                          onChange={(e) => setEditCustForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="Số điện thoại"
                          className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-white"
                        />
                        <input
                          type="email"
                          value={editCustForm.email}
                          onChange={(e) => setEditCustForm((f) => ({ ...f, email: e.target.value }))}
                          placeholder="Email"
                          className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-white"
                        />
                        <input
                          value={editCustForm.notes}
                          onChange={(e) => setEditCustForm((f) => ({ ...f, notes: e.target.value }))}
                          placeholder="Ghi chú"
                          className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-white"
                        />
                        <div className="sm:col-span-2 flex justify-end">
                          <button
                            type="submit"
                            className="gold-cta px-4 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" /> Lưu thông tin khách
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-white/80">
                        <div>
                          Khách: <strong className="text-white">{selectedOrder.customerName}</strong>
                        </div>
                        <div>
                          SĐT: <strong className="font-mono text-white">{selectedOrder.customerPhone}</strong>
                        </div>
                        <div>
                          Email: <strong className="text-white">{selectedOrder.customerEmail || '—'}</strong>
                        </div>
                        <div>
                          Tổng thanh toán:{' '}
                          <strong className="text-[#F9DE91]">
                            {fmtVnd(selectedOrder.total)}
                            {selectedOrder.voucherCode ? ` (Mã ${selectedOrder.voucherCode})` : ''}
                          </strong>
                        </div>
                        <div>
                          Người bán: <strong className="text-white">{selectedOrder.seller?.fullName || 'Khách trực tiếp'}</strong>
                        </div>
                        <div>
                          Hoa hồng:{' '}
                          <strong className="text-emerald-300">
                            {fmtVnd(selectedOrder.sellerCommissionAmount ?? selectedOrder.commissionAmount ?? 0)}
                          </strong>
                          {(selectedOrder.agencyOverrideAmount ?? 0) > 0 && (
                            <span className="text-purple-300 ml-1">
                              (+ Override ĐL {fmtVnd(selectedOrder.agencyOverrideAmount ?? 0)})
                            </span>
                          )}
                        </div>
                        {selectedOrder.commissionRuleSummary && (
                          <div className="sm:col-span-2 text-[10.5px] text-white/55">
                            Chính sách HH: {selectedOrder.commissionRuleSummary}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Resend Buttons */}
                  {selectedOrder.paymentStatus === 'paid' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await adminApi.resendTickets(selectedOrder.orderCode, null);
                          flash(r.ok ? 'Đã gửi lại vé QR qua Gmail & Zalo OA!' : `Lỗi: ${r.error}`);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/45 text-[#F9DE91] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Gửi lại vé Gmail &amp; Zalo OA
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await adminApi.resendTickets(selectedOrder.orderCode, 'gmail');
                          flash(r.ok ? 'Đã gửi lại vé qua Gmail!' : `Lỗi: ${r.error}`);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-sky-400" /> Chỉ gửi lại Gmail
                      </button>
                    </div>
                  )}

                  {/* Individual Per-Seat QR Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {(selectedOrder.tickets || []).map((t) => (
                      <AdminSeatQrCard key={t.ticketCode} ticket={t} />
                    ))}
                  </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ATOMIC SEAT SWAP MODAL (2D MAP PICKER)
         ===================================================================== */}
      {swapModalOpen && selectedOrder && swapShowObj && (
        <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-[#0D1522] border border-sky-400/50 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-sky-300 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-4 h-4" /> Đổi ghế cho đơn {selectedOrder.orderCode}
                </h3>
                <p className="text-[11px] text-white/60">
                  Ghế hiện tại: <strong className="text-white">{selectedOrder.seatIds.join(', ')}</strong> — Vui lòng chọn đúng{' '}
                  <strong className="text-[#F9DE91]">{selectedOrder.seatIds.length} ghế trống mới</strong> bên dưới.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <AdminSeatMap2D
                show={swapShowObj}
                statuses={swapStatuses}
                overrides={swapOverrides}
                selectedSeatIds={swapNewSeats}
                onToggleSeat={(id) =>
                  setSwapNewSeats((prev) =>
                    prev.includes(id)
                      ? prev.filter((x) => x !== id)
                      : prev.length < selectedOrder.seatIds.length
                        ? [...prev, id]
                        : prev
                  )
                }
                onReplaceSelection={setSwapNewSeats}
                mode="booking"
                maxSelected={selectedOrder.seatIds.length}
              />
            </div>

            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                Đã chọn ghế mới ({swapNewSeats.length}/{selectedOrder.seatIds.length}):{' '}
                <strong className="font-mono text-[#F9DE91]">{swapNewSeats.join(', ') || 'Chưa chọn'}</strong>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSwapModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/10 text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={swapping || swapNewSeats.length !== selectedOrder.seatIds.length}
                  onClick={() => void handleConfirmSeatSwap()}
                  className="gold-cta px-5 py-2 rounded-xl font-bold disabled:opacity-40 cursor-pointer"
                >
                  {swapping ? 'Đang đổi ghế & cấp QR mới...' : 'Xác nhận đổi ghế'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PAYOS VIETQR MODAL FOR AGENT / STAFF MANUAL BOOKING
         ===================================================================== */}
      {manualPayosModal && (
        <div className="fixed inset-0 z-[65] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" /> Mã VietQR PayOS — {manualPayosModal.order.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setManualPayosModal(null)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl p-3 bg-white text-center">
              <img src={manualPayosModal.payment.qrImageUrl} alt="VietQR PayOS" className="w-52 mx-auto" />
            </div>
            <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1">
              <div>
                Số tiền: <strong className="text-emerald-300">{fmtVnd(manualPayosModal.payment.bankInfo.amount)}</strong>
              </div>
              <div>
                Nội dung CK:{' '}
                <strong className="font-mono text-[#F9DE91]">{manualPayosModal.payment.bankInfo.transferContent}</strong>
              </div>
            </div>
            {manualPayosModal.payment.checkoutUrl && (
              <a
                href={manualPayosModal.payment.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#F9DE91]" /> Mở link thanh toán PayOS
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
