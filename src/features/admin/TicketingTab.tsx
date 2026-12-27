import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Mail,
  RefreshCw,
  Save,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { SEATS_BY_ID } from '@/data/seatsData';
import { AdminSeatMap2D } from '@/features/admin/AdminSeatMap2D';
import { Code128BarcodeSvg, MoMangETicketCard } from '@/features/tickets/MoMangETicketCard';
import { adminApi } from '@/services/adminApi';
import { AdminModalPortal } from './AdminModalPortal';
import { fetchShowSeatStates, validateVoucherApi } from '@/services/bookingApi';
import { getTicketBeverageCode } from '@/utils/code128';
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

function csvSafeCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function AdminSeatQrCard({
  ticket,
  onOpenFullTicket,
}: {
  ticket: IssuedTicket;
  onOpenFullTicket?: (t: IssuedTicket) => void;
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<'entry' | 'drink' | null>(null);
  const beverageCode = getTicketBeverageCode(ticket.ticketCode, ticket.beverageCode);
  const beverageTotal = ticket.beverageTotal ?? 1;
  const beverageRemaining = ticket.beverageRemaining ?? Math.max(0, beverageTotal - (ticket.beverageRedeemed ?? 0));

  useEffect(() => {
    void QRCode.toDataURL(ticket.qrPayload, {
      width: 220,
      margin: 2,
      color: { dark: '#1D1D1F', light: '#FFFFFF' },
    }).then(setQrUrl);
  }, [ticket.qrPayload]);

  return (
    <div className="rounded-2xl p-4 bg-[#FAFAFB] border border-black/[0.07] space-y-2.5 text-center">
      <div className="flex items-center justify-between gap-1 text-[12px]">
        <span className="font-semibold text-[#1D1D1F]">Ghế {ticket.seatId}</span>
        <span
          className="px-2 py-0.5 rounded-full text-white font-semibold text-[10.5px]"
          style={{ backgroundColor: TIER_META[ticket.tier]?.color || '#1D1D1F' }}
        >
          {ticket.tier}
        </span>
      </div>
      {qrUrl && (
        <div className="inline-block p-2 rounded-xl bg-white border border-black/[0.06]">
          <img src={qrUrl} alt={ticket.ticketCode} className="w-28 h-28" />
        </div>
      )}
      <div className="rounded-lg bg-white border border-black/[0.06] px-2 py-1.5">
        <Code128BarcodeSvg value={ticket.ticketCode} height={30} fgColor="#0F172A" />
        <div className="font-mono text-[10px] font-semibold text-[#334155] mt-1 truncate">{ticket.ticketCode}</div>
      </div>
      <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-2 py-1.5 space-y-1">
        <div className="flex items-center justify-between text-[10px] font-bold text-amber-900">
          <span className="inline-flex items-center gap-1">
            <Coffee className="w-3 h-3" /> Vé nước
          </span>
          <span className={beverageRemaining > 0 ? 'text-emerald-700' : 'text-rose-700'}>
            {beverageRemaining > 0 ? `Còn ${beverageRemaining}/${beverageTotal}` : 'Đã đổi'}
          </span>
        </div>
        <div className="font-mono text-[9.5px] font-bold text-amber-900 truncate">{beverageCode}</div>
      </div>
      <div>
        {ticket.status === 'checked_in' ? (
          <span className="px-2.5 py-0.5 rounded-full bg-[#EAF8EE] text-[#248A3D] text-[11px] font-medium">
            Đã vào cửa ({ticket.gateName || 'Cổng'})
          </span>
        ) : ticket.status === 'cancelled' ? (
          <span className="px-2.5 py-0.5 rounded-full bg-[#FFECEC] text-[#D70015] text-[11px] font-medium">
            Đã hủy
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full bg-[#EAF4FF] text-[#0071E3] text-[11px] font-medium">
            Hợp lệ
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {onOpenFullTicket && (
          <button
            type="button"
            onClick={() => onOpenFullTicket(ticket)}
            className="w-full apple-btn-primary py-1.5 text-[11.5px] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Eye className="w-3 h-3" /> Xem / In thẻ vé chuẩn
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(ticket.ticketCode);
            setCopied('entry');
            setTimeout(() => setCopied(null), 1800);
          }}
          className="flex-1 apple-btn-secondary py-1.5 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Copy className="w-3 h-3" /> {copied === 'entry' ? 'Đã copy' : 'Mã vé'}
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(beverageCode);
            setCopied('drink');
            setTimeout(() => setCopied(null), 1800);
          }}
          className="flex-1 apple-btn-secondary py-1.5 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Coffee className="w-3 h-3 text-amber-700" /> {copied === 'drink' ? 'Đã copy' : 'Mã nước'}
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

  const [selectedOrder, setSelectedOrder] = useState<BookingOrder | null>(null);
  const [previewAdminTicket, setPreviewAdminTicket] = useState<IssuedTicket | null>(null);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editCustForm, setEditCustForm] = useState({ name: '', phone: '', email: '', notes: '' });
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapStatuses, setSwapStatuses] = useState<Record<string, SeatStatus>>({});
  const [swapOverrides, setSwapOverrides] = useState<Record<string, SeatOverrideRecord>>({});
  const [swapNewSeats, setSwapNewSeats] = useState<string[]>([]);
  const [swapping, setSwapping] = useState(false);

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
        if (ov.seat_id) ovMap[ov.seat_id] = ov;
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
      flash('Đã cập nhật thông tin khách hàng.');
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
        if (ov.seat_id) ovMap[ov.seat_id] = ov;
      }
      setSwapOverrides(ovMap);
    }
    setSwapNewSeats([]);
    setSwapModalOpen(true);
  };

  const handleConfirmSeatSwap = async () => {
    if (!selectedOrder) return;
    if (swapNewSeats.length !== selectedOrder.seatIds.length) {
      flash(`Vui lòng chọn đúng ${selectedOrder.seatIds.length} ghế mới.`);
      return;
    }
    setSwapping(true);
    const res = await adminApi.changeOrderSeats(selectedOrder.orderCode, swapNewSeats);
    setSwapping(false);
    if (res.ok && res.order) {
      setSelectedOrder(res.order);
      setSwapModalOpen(false);
      flash(`Đã đổi sang ghế ${swapNewSeats.join(', ')} và tái cấp mã QR mới.`);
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
    a.download = `don-hang-mo-mang-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash(`Đã xuất ${rowsToExport.length} đơn hàng ra file CSV.`);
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
      flash('Vui lòng chọn ít nhất 1 ghế trống trên sơ đồ.');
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
        flash(`Đã tạo đơn PayOS ${res.order.orderCode}.`);
      } else {
        flash(`Đã phát hành vé cho đơn ${res.order.orderCode}.`);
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Đơn hàng &amp; Đặt vé hộ</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Tra cứu đơn hàng, xuất CSV, sửa thông tin khách, đổi ghế tái cấp QR và đặt vé trực tiếp trên sơ đồ 2D.
          </p>
        </div>

        <div className="apple-segmented">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`apple-segment ${subTab === 'orders' ? 'apple-segment-active' : ''}`}
          >
            Danh sách đơn ({pagination.total})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('manual')}
            className={`apple-segment ${subTab === 'manual' ? 'apple-segment-active' : ''}`}
          >
            <span className="sm:hidden">Đặt vé hộ 2D</span>
            <span className="hidden sm:inline">Đặt vé hộ trên sơ đồ 2D</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* SUB-TAB 1: ORDERS */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="apple-card p-3.5 sm:p-4 grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 text-[13px]">
            <div className="relative w-full sm:flex-1 sm:min-w-[210px]">
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm mã đơn, tên khách, SĐT, mã ghế..."
                className="w-full pl-9 pr-3 py-2"
              />
            </div>

            <select
              value={filterShow}
              onChange={(e) => {
                setFilterShow(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-3 py-2"
            >
              <option value="ALL">Tất cả suất diễn</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} ({s.dateLabel})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 sm:contents gap-2">
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto px-3 py-2"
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
                  className="w-full sm:w-auto px-3 py-2"
                >
                  <option value="ALL">Người bán</option>
                  {agents
                    .filter((a) => a.role !== 'checkin')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName} ({a.refCode})
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Từ ngày"
                className="w-full sm:w-auto px-2.5 sm:px-3 py-2 text-[13px]"
              />
              <span className="hidden sm:inline text-[#475569] font-semibold">→</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Đến ngày"
                className="w-full sm:w-auto px-2.5 sm:px-3 py-2 text-[13px]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="apple-btn-secondary px-3 py-2 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Làm mới"
              >
                <RefreshCw className={`w-4 h-4 text-[#334155] ${loadingOrders ? 'animate-spin' : ''}`} strokeWidth={2} />
                <span className="sm:hidden text-[12.5px]">Làm mới</span>
              </button>

              <button
                type="button"
                disabled={exportingCsv}
                onClick={() => void handleExportOrdersCsv()}
                className="apple-btn-ink flex-1 sm:flex-none px-3.5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" /> {exportingCsv ? 'Đang xuất...' : 'Xuất CSV'}
              </button>
            </div>
          </div>

          <div className="apple-card overflow-hidden">
            {/* Mobile Stacked Order Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {orders.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                  Chưa có đơn hàng nào khớp bộ lọc.
                </div>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.orderCode}
                    onClick={() => openOrderDetail(o)}
                    className="p-3.5 space-y-2.5 active:bg-[#F8FAFC] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[14px] text-[#0F172A]">{o.orderCode}</span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              o.paymentStatus === 'paid'
                                ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                : o.paymentStatus === 'pending'
                                  ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                  : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                            }`}
                          >
                            {o.paymentStatus === 'paid'
                              ? 'Đã thu'
                              : o.paymentStatus === 'pending'
                                ? 'Chờ PayOS'
                                : 'Đã hủy'}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#64748B] mt-0.5">
                          {new Date(o.createdAt).toLocaleDateString('vi-VN')}{' '}
                          {new Date(o.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-[14.5px] text-[#0F172A] tabular-nums">{fmtVnd(o.total)}</div>
                        <div className="text-[11px] font-semibold text-[#047857] tabular-nums">
                          HH {fmtVnd(o.commissionAmount ?? 0)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 space-y-1 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F172A] truncate">{o.customerName}</span>
                        <a
                          href={`tel:${o.customerPhone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono font-semibold text-[#0071E3] shrink-0"
                        >
                          {o.customerPhone}
                        </a>
                      </div>
                      <div className="text-[12px] text-[#334155] truncate">{o.showTitle}</div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="font-mono font-semibold text-[#0F172A] truncate">
                          Ghế: {o.seatIds.join(', ')} ({o.seatIds.length})
                        </span>
                        <span className="text-[#475569] shrink-0">{o.seller?.fullName || 'Trực tiếp'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openOrderDetail(o)}
                        className="apple-btn-secondary flex-1 py-2 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0071E3]" /> Xem chi tiết &amp; QR
                      </button>
                      {isAdmin && o.paymentStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.markOrderPaid(o.orderCode);
                            flash(`Đã xác nhận thu tiền đơn ${o.orderCode}`);
                            void loadOrders();
                          }}
                          className="apple-btn-primary px-3.5 py-2 text-[12.5px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Thu tiền
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Orders Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[12.5px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-3 py-3">Mã đơn</th>
                    <th className="px-2.5 py-3">Khách hàng</th>
                    <th className="px-2.5 py-3">Suất diễn &amp; Ghế</th>
                    <th className="px-2.5 py-3 text-right">Thanh toán / HH</th>
                    <th className="px-2.5 py-3">Người bán</th>
                    <th className="px-2.5 py-3 text-center">Trạng thái</th>
                    <th className="px-3 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-[#475569] font-medium">
                        Chưa có đơn hàng nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.orderCode} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#0F172A]">{o.orderCode}</div>
                          <div className="text-[11px] font-medium text-[#475569]">
                            {new Date(o.createdAt).toLocaleDateString('vi-VN')}{' '}
                            {new Date(o.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>
                        <td className="px-2.5 py-3">
                          <div className="font-bold text-[#0F172A] truncate max-w-[135px]" title={o.customerName}>
                            {o.customerName}
                          </div>
                          <div className="text-[11.5px] font-medium text-[#475569]">{o.customerPhone}</div>
                        </td>
                        <td className="px-2.5 py-3">
                          <div className="text-[#0F172A] font-semibold truncate max-w-[175px]" title={o.showTitle}>
                            {o.showTitle}
                          </div>
                          <div className="text-[11.5px] text-[#334155] font-mono font-semibold truncate max-w-[175px]">
                            {o.seatIds.join(', ')} ({o.seatIds.length})
                          </div>
                        </td>
                        <td className="px-2.5 py-3 text-right whitespace-nowrap">
                          <div className="font-bold text-[#0F172A]">{fmtVnd(o.total)}</div>
                          <div className="text-[11px] font-semibold text-[#047857]">
                            HH {fmtVnd(o.commissionAmount ?? 0)}
                            {o.discount > 0 ? ` • −${fmtVnd(o.discount)}` : ''}
                          </div>
                        </td>
                        <td className="px-2.5 py-3">
                          <div className="font-semibold text-[#0F172A] truncate max-w-[125px]" title={o.seller?.fullName || 'Khách trực tiếp'}>
                            {o.seller?.fullName || 'Khách trực tiếp'}
                          </div>
                          {o.refCode && <div className="text-[11px] font-mono font-medium text-[#475569]">{o.refCode}</div>}
                        </td>
                        <td className="px-2.5 py-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border whitespace-nowrap ${
                              o.paymentStatus === 'paid'
                                ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                : o.paymentStatus === 'pending'
                                  ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                  : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                o.paymentStatus === 'paid'
                                  ? 'bg-[#10B981]'
                                  : o.paymentStatus === 'pending'
                                    ? 'bg-[#F59E0B]'
                                    : 'bg-[#EF4444]'
                              }`}
                            />
                            {o.paymentStatus === 'paid'
                              ? 'Đã thu'
                              : o.paymentStatus === 'pending'
                                ? 'Chờ PayOS'
                                : 'Đã hủy'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openOrderDetail(o)}
                              className="apple-btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#334155] shrink-0" /> Chi tiết
                            </button>
                            {isAdmin && o.paymentStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Xác nhận đã thu tiền đơn ${o.orderCode} và phát hành QR?`)) return;
                                  const r = await adminApi.markOrderPaid(o.orderCode);
                                  if (r.ok) {
                                    flash(`Đã xác nhận thanh toán đơn ${o.orderCode}.`);
                                    void loadOrders();
                                  } else flash(`Lỗi: ${r.error}`);
                                }}
                                className="p-1.5 rounded-lg text-[#047857] hover:bg-[#ECFDF5] cursor-pointer"
                                title="Xác nhận thu tiền"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            {isAdmin && o.paymentStatus !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Hủy đơn ${o.orderCode} và mở lại các ghế ${o.seatIds.join(', ')}?`))
                                    return;
                                  const r = await adminApi.cancelOrder(o.orderCode);
                                  if (r.ok) {
                                    flash(`Đã hủy đơn ${o.orderCode}.`);
                                    void loadOrders();
                                    onShowsChanged();
                                  } else flash(`Lỗi: ${r.error}`);
                                }}
                                className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                title="Hủy đơn"
                              >
                                <XCircle className="w-4 h-4" />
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

            <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#CBD5E1] flex items-center justify-between text-[13px]">
              <span className="text-[#475569] font-medium tabular-nums">
                Trang <strong className="text-[#0F172A]">{pagination.page}</strong> / {pagination.totalPages} ({pagination.total} đơn)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="apple-btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="apple-btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  Sau <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MANUAL BOOKING */}
      {subTab === 'manual' && selectedSeatShow && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 space-y-3.5">
            <div className="apple-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                <span className="text-[12px] sm:text-[13px] text-[#334155] font-semibold shrink-0">Suất diễn</span>
                <select
                  value={seatShowId}
                  onChange={(e) => {
                    setSeatShowId(e.target.value);
                    setPickedSeats([]);
                    setManualVoucherInfo(null);
                  }}
                  className="w-full sm:flex-1 sm:max-w-[340px] px-3 py-2 sm:py-1.5 min-w-0 font-semibold"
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
                className="apple-btn-secondary w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#334155]" /> Cập nhật ghế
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
              maxSelected={9999}
            />
          </div>

          <form onSubmit={handleManualBooking} className="xl:col-span-4 apple-card p-5 space-y-4 text-[13px] h-fit">
            <div className="text-[15px] font-semibold text-[#1D1D1F]">
              Thông tin đơn đặt hộ ({pickedSeats.length} ghế)
            </div>

            {pickedSeats.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAFAFB] border border-black/[0.06] text-center text-[12.5px] text-[#86868B]">
                Chọn các ghế còn trống trên sơ đồ bên trái.
              </div>
            ) : (
              <div className="max-h-28 overflow-y-auto p-3 rounded-xl bg-[#FAFAFB] border border-black/[0.06] space-y-1.5">
                {pickedSeats.map((id) => {
                  const s = SEATS_BY_ID[id];
                  const eff = s ? getEffectiveSeatPricing(selectedSeatShow, s, seatOverrides) : null;
                  return (
                    <div key={id} className="flex items-center justify-between text-[12.5px]">
                      <span className="font-mono font-semibold text-[#1D1D1F]">
                        {id} <span className="text-[#86868B] font-sans font-normal">({eff?.tier})</span>
                      </span>
                      <span className="font-semibold text-[#1D1D1F] tabular-nums">{fmtVnd(eff?.price || 0)}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[12.5px] font-semibold text-[#334155] block">Mã giảm giá</label>
              <div className="flex gap-2">
                <input
                  value={manualVoucher}
                  onChange={(e) => setManualVoucher(e.target.value.toUpperCase())}
                  placeholder="Nhập mã Voucher..."
                  className="min-w-0 flex-1 px-3 py-2 font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleValidateManualVoucher()}
                  className="apple-btn-secondary px-3.5 py-2 text-[12.5px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Áp dụng
                </button>
              </div>
              {manualVoucherInfo && (
                <div className="text-[12px] text-[#248A3D]">
                  Đã áp mã {manualVoucherInfo.code} — giảm {fmtVnd(manualVoucherInfo.discount)}
                </div>
              )}
              {manualVoucherErr && <div className="text-[12px] text-[#D70015]">{manualVoucherErr}</div>}
            </div>

            <div className="space-y-2.5">
              <input
                required
                value={manualCust.name}
                onChange={(e) => setManualCust((c) => ({ ...c, name: e.target.value }))}
                placeholder="Họ tên khách hàng *"
                className="w-full px-3 py-2"
              />
              <input
                required
                value={manualCust.phone}
                onChange={(e) => setManualCust((c) => ({ ...c, phone: e.target.value }))}
                placeholder="Số điện thoại *"
                className="w-full px-3 py-2"
              />
              <input
                type="email"
                value={manualCust.email}
                onChange={(e) => setManualCust((c) => ({ ...c, email: e.target.value }))}
                placeholder="Email nhận vé QR"
                className="w-full px-3 py-2"
              />
              <input
                value={manualCust.note}
                onChange={(e) => setManualCust((c) => ({ ...c, note: e.target.value }))}
                placeholder="Ghi chú đơn hàng"
                className="w-full px-3 py-2"
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-black/[0.06]">
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Hình thức thanh toán</label>
                <select
                  value={manualPaymentMethod}
                  onChange={(e) =>
                    setManualPaymentMethod(
                      e.target.value as 'cash_counter' | 'bank_transfer' | 'complimentary_vip' | 'payos'
                    )
                  }
                  className="w-full px-3 py-2"
                >
                  {isAdmin && <option value="cash_counter">Thu tiền mặt tại quầy (Xuất QR ngay)</option>}
                  {isAdmin && <option value="bank_transfer">Chuyển khoản trực tiếp (Xuất QR ngay)</option>}
                  {isAdmin && <option value="complimentary_vip">Vé mời ngoại giao / VIP 0đ (Xuất QR ngay)</option>}
                  <option value="payos">Tạo mã VietQR PayOS (Gửi khách thanh toán)</option>
                </select>
              </div>

              {isAdmin && agents.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[12px] text-[#515154] block">Ghi nhận doanh số cho đối tác</label>
                  <select
                    value={manualSellerId}
                    onChange={(e) => setManualSellerId(e.target.value)}
                    className="w-full px-3 py-2"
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

            <div className="p-3.5 rounded-xl bg-[#FAFAFB] border border-black/[0.06] space-y-1.5">
              <div className="flex justify-between text-[#6E6E73]">
                <span>Tạm tính</span>
                <span className="tabular-nums">{fmtVnd(pickedSubtotal)}</span>
              </div>
              {manualVoucherInfo && manualPaymentMethod !== 'complimentary_vip' && (
                <div className="flex justify-between text-[#248A3D]">
                  <span>Voucher ({manualVoucherInfo.code})</span>
                  <span className="tabular-nums">−{fmtVnd(manualVoucherInfo.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[15px] font-semibold text-[#1D1D1F] pt-1.5 border-t border-black/[0.06]">
                <span>Tổng thanh toán</span>
                <span className="tabular-nums">{fmtVnd(manualFinalTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingManual || pickedSeats.length === 0}
              className="apple-btn-primary w-full py-2.5 text-[13.5px] disabled:opacity-45 cursor-pointer"
            >
              {creatingManual
                ? 'Đang xử lý...'
                : manualPaymentMethod === 'payos'
                  ? 'Tạo mã VietQR PayOS'
                  : 'Xuất vé QR ngay'}
            </button>
          </form>
        </div>
      )}

      {/* ORDER DETAIL MODAL — Full-Size iOS Bottom Sheet on Mobile */}
      {selectedOrder && (
        <AdminModalPortal onClose={() => setSelectedOrder(null)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setSelectedOrder(null)}
            />
            <div className="admin-sheet-enter relative z-10 w-full sm:max-w-3xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden h-[92dvh] sm:h-auto sm:max-h-[90vh] flex flex-col">
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[16px] font-bold text-[#0F172A] truncate">Chi tiết đơn {selectedOrder.orderCode}</h3>
                  <p className="text-[12px] text-[#475569] truncate">
                    {selectedOrder.showTitle} • {selectedOrder.showDateLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-4 sm:space-y-5 text-[13px]">
                <div className="rounded-xl p-3.5 sm:p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A]">Thông tin khách hàng &amp; Giao dịch</span>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setEditingCustomer((v) => !v)}
                          className="apple-btn-secondary flex-1 sm:flex-initial min-h-[36px] px-2.5 py-1 text-[12px] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> {editingCustomer ? 'Đóng sửa' : 'Sửa thông tin'}
                        </button>
                      )}
                      {isAdmin && selectedOrder.paymentStatus === 'paid' && (
                        <button
                          type="button"
                          onClick={() => void handleOpenSeatSwap()}
                          className="apple-btn-secondary flex-1 sm:flex-initial min-h-[36px] px-2.5 py-1 text-[12px] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" /> Đổi ghế (QR mới)
                        </button>
                      )}
                    </div>
                  </div>

                  {editingCustomer ? (
                    <form onSubmit={handleSaveCustomerInfo} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <input
                        required
                        value={editCustForm.name}
                        onChange={(e) => setEditCustForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Họ tên"
                        className="px-3 py-2"
                      />
                      <input
                        required
                        value={editCustForm.phone}
                        onChange={(e) => setEditCustForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="Số điện thoại"
                        className="px-3 py-2"
                      />
                      <input
                        type="email"
                        value={editCustForm.email}
                        onChange={(e) => setEditCustForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="Email"
                        className="px-3 py-2"
                      />
                      <input
                        value={editCustForm.notes}
                        onChange={(e) => setEditCustForm((f) => ({ ...f, notes: e.target.value }))}
                        placeholder="Ghi chú"
                        className="px-3 py-2"
                      />
                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="submit"
                          className="apple-btn-primary w-full sm:w-auto min-h-[42px] sm:min-h-0 px-4 py-1.5 text-[13px] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" /> Lưu thay đổi
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#475569]">
                      <div>
                        Khách hàng: <strong className="text-[#0F172A]">{selectedOrder.customerName}</strong>
                      </div>
                      <div>
                        Số điện thoại: <strong className="font-mono text-[#0F172A]">{selectedOrder.customerPhone}</strong>
                      </div>
                      <div className="truncate">
                        Email: <strong className="text-[#0F172A]">{selectedOrder.customerEmail || '—'}</strong>
                      </div>
                      <div>
                        Thanh toán:{' '}
                        <strong className="text-[#0F172A] tabular-nums">
                          {fmtVnd(selectedOrder.total)}
                          {selectedOrder.voucherCode ? ` (${selectedOrder.voucherCode})` : ''}
                        </strong>
                      </div>
                      <div>
                        Người bán: <strong className="text-[#0F172A]">{selectedOrder.seller?.fullName || 'Khách trực tiếp'}</strong>
                      </div>
                      <div>
                        Hoa hồng:{' '}
                        <strong className="text-[#047857] tabular-nums">
                          {fmtVnd(selectedOrder.sellerCommissionAmount ?? selectedOrder.commissionAmount ?? 0)}
                        </strong>
                        {(selectedOrder.agencyOverrideAmount ?? 0) > 0 && (
                          <span className="text-[#4338CA] ml-1 tabular-nums">
                            (+ ĐL {fmtVnd(selectedOrder.agencyOverrideAmount ?? 0)})
                          </span>
                        )}
                      </div>
                      {selectedOrder.commissionRuleSummary && (
                        <div className="sm:col-span-2 text-[12px] text-[#64748B]">
                          Quy tắc áp dụng: {selectedOrder.commissionRuleSummary}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {selectedOrder.paymentStatus === 'paid' && (
                  <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await adminApi.resendTickets(selectedOrder.orderCode, null);
                        flash(r.ok ? 'Đã gửi lại vé QR qua Gmail & Zalo OA.' : `Lỗi: ${r.error}`);
                      }}
                      className="apple-btn-primary min-h-[42px] sm:min-h-0 px-3.5 py-2 text-[13px] sm:text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Gửi lại vé Gmail &amp; Zalo OA
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await adminApi.resendTickets(selectedOrder.orderCode, 'gmail');
                        flash(r.ok ? 'Đã gửi lại vé qua Gmail.' : `Lỗi: ${r.error}`);
                      }}
                      className="apple-btn-secondary min-h-[42px] sm:min-h-0 px-3.5 py-2 text-[13px] sm:text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#475569]" /> Chỉ gửi Gmail
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {(selectedOrder.tickets || []).map((t) => (
                    <AdminSeatQrCard
                      key={t.ticketCode}
                      ticket={t}
                      onOpenFullTicket={(tk) => setPreviewAdminTicket(tk)}
                    />
                  ))}
                </div>
              </div>

              <div className="px-4 sm:px-6 pt-3 pb-safe sm:py-3.5 bg-[#F8FAFC] border-t border-[#CBD5E1] flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="apple-btn-secondary w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Đóng chi tiết
                </button>
              </div>
            </div>
          </div>
        </AdminModalPortal>
      )}

      {/* SEAT SWAP MODAL — Maximized Full-Screen Bottom Sheet (z-[110] above Order Detail) */}
      {swapModalOpen && selectedOrder && swapShowObj && (
        <AdminModalPortal onClose={() => setSwapModalOpen(false)} zIndexClass="z-[110]">
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/55 backdrop-blur-[2px]"
              onClick={() => setSwapModalOpen(false)}
            />
            <div className="admin-sheet-enter relative z-10 w-full sm:max-w-4xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden h-[95dvh] sm:h-auto sm:max-h-[92vh] flex flex-col">
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[16px] font-bold text-[#0F172A] truncate">Đổi ghế đơn {selectedOrder.orderCode}</h3>
                  <p className="text-[12px] sm:text-[12.5px] text-[#475569]">
                    Ghế cũ: <strong className="text-[#0F172A]">{selectedOrder.seatIds.join(', ')}</strong> • Chọn đúng{' '}
                    <strong className="text-[#0071E3]">{selectedOrder.seatIds.length} ghế mới</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSwapModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-3 sm:p-5">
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

              <div className="px-4 sm:px-6 pt-3 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px] shrink-0">
                <div className="text-[#475569]">
                  Đã chọn ({swapNewSeats.length}/{selectedOrder.seatIds.length}):{' '}
                  <strong className="font-mono text-[#0F172A]">{swapNewSeats.join(', ') || 'Chưa chọn'}</strong>
                </div>
                <div className="grid grid-cols-2 sm:flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSwapModalOpen(false)}
                    className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={swapping || swapNewSeats.length !== selectedOrder.seatIds.length}
                    onClick={() => void handleConfirmSeatSwap()}
                    className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] disabled:opacity-40 cursor-pointer"
                  >
                    {swapping ? 'Đang đổi ghế...' : 'Xác nhận đổi ghế'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </AdminModalPortal>
      )}

      {/* PAYOS VIETQR MODAL — Full-Size iOS Bottom Sheet */}
      {manualPayosModal && (
        <AdminModalPortal onClose={() => setManualPayosModal(null)} zIndexClass="z-[105]">
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setManualPayosModal(null)}
            />
            <div className="admin-sheet-enter relative z-10 w-full sm:max-w-md bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col text-[13px]">
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
                <h3 className="text-[16px] font-bold text-[#0F172A] truncate">
                  VietQR PayOS — {manualPayosModal.order.orderCode}
                </h3>
                <button
                  type="button"
                  onClick={() => setManualPayosModal(null)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-4">
                <div className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] text-center">
                  <img src={manualPayosModal.payment.qrImageUrl} alt="VietQR PayOS" className="w-56 max-w-full mx-auto rounded-lg" />
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#475569]">Số tiền</span>
                    <strong className="text-[#0F172A] tabular-nums">{fmtVnd(manualPayosModal.payment.bankInfo.amount)}</strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#475569]">Nội dung CK</span>
                    <strong className="font-mono text-[#0F172A]">{manualPayosModal.payment.bankInfo.transferContent}</strong>
                  </div>
                </div>
              </div>
              <div className="px-4 sm:px-6 pt-3 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] space-y-2 shrink-0">
                {manualPayosModal.payment.checkoutUrl && (
                  <a
                    href={manualPayosModal.payment.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="apple-btn-primary w-full min-h-[44px] py-2.5 text-[13.5px] inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" /> Mở link thanh toán PayOS
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setManualPayosModal(null)}
                  className="apple-btn-secondary w-full min-h-[42px] py-2 text-[13px] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </AdminModalPortal>
      )}
      {previewAdminTicket && selectedOrder && (
        <AdminModalPortal onClose={() => setPreviewAdminTicket(null)} zIndexClass="z-[120]">
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/55 backdrop-blur-[2px]"
              onClick={() => setPreviewAdminTicket(null)}
            />
            <div className="admin-sheet-enter relative z-10 w-full sm:max-w-2xl bg-[#F8FAFC] rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
              <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-bold text-[#0F172A] truncate">
                    Thẻ Vé Điện Tử Chuẩn — Ghế {previewAdminTicket.seatId}
                  </h3>
                  <p className="text-[12px] text-[#475569] truncate">
                    Bao gồm QR chống giả, mã vạch vào cửa (Code 128) &amp; Cuống Vé Nước riêng cho Quầy Bar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAdminTicket(null)}
                  className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 overflow-y-auto flex-1">
                {(() => {
                  const sh = shows.find((x) => x.id === selectedOrder.showId);
                  return (
                    <MoMangETicketCard
                      ticket={previewAdminTicket}
                      showTitle={selectedOrder.showTitle}
                      showDate={selectedOrder.showDateLabel}
                      showTime={selectedOrder.showTimeLabel}
                      venue={sh?.venue}
                      posterImage={sh?.posterImage}
                      showTerms
                      theme="light"
                    />
                  );
                })()}
              </div>
            </div>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
