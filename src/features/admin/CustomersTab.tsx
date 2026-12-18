import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import type { BookingOrder } from '@/types/venue';

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

export function CustomersTab({ liveTick }: { liveTick: number }) {
  const [customers, setCustomers] = useState<
    Array<{
      id: number;
      full_name: string;
      phone: string;
      email: string;
      total_orders: number;
      total_spent: number;
      last_order_at: string;
    }>
  >([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Customer Order History Drawer
  const [selectedCustomer, setSelectedCustomer] = useState<{
    id: number;
    full_name: string;
    phone: string;
    email: string;
    total_orders: number;
    total_spent: number;
  } | null>(null);
  const [customerOrders, setCustomerOrders] = useState<BookingOrder[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getCustomers({ q: search.trim() || undefined, page, pageSize: 25 });
    if (res.ok) {
      setCustomers(res.customers);
      setPagination({
        page: res.page || 1,
        pageSize: res.pageSize || 25,
        total: res.totalCount || 0,
        totalPages: res.totalPages || 1,
      });
    }
    setLoading(false);
  }, [search, page]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const openHistory = async (c: (typeof customers)[number]) => {
    setSelectedCustomer(c);
    setLoadingHistory(true);
    const res = await adminApi.getCustomerOrders(c.id);
    if (res.ok && res.orders) setCustomerOrders(res.orders);
    else setCustomerOrders([]);
    setLoadingHistory(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Khách hàng CRM &amp; Lịch sử Mua vé</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Tra cứu hồ sơ khách hàng, số lần quay lại xem show, tổng chi tiêu và bấm vào từng khách để xem toàn bộ lịch sử đơn hàng &amp; ghế đã ngồi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
        </button>
      </div>

      {/* Search & Table */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên khách, SĐT hoặc Email..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white w-72 focus:border-[#E8B951] outline-none"
            />
          </div>
          <div className="text-xs text-white/55 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#E8B951]" /> Tổng cộng: <strong className="text-white">{pagination.total}</strong> khách hàng
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Khách hàng</th>
                <th className="px-3 py-2.5">Số điện thoại</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5 text-right">Đơn đã mua</th>
                <th className="px-3 py-2.5 text-right">Tổng chi tiêu</th>
                <th className="px-4 py-2.5 text-right">Lịch sử</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-white/45">
                    Chưa có dữ liệu khách hàng phù hợp tìm kiếm.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => void openHistory(c)}
                    className="hover:bg-white/[0.04] cursor-pointer"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        {c.full_name}
                        {c.total_orders >= 2 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E8B951]/20 text-[#F9DE91] text-[9px] font-bold">
                            VIP THÂN THIẾT
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-white/45">
                        Đơn gần nhất: {c.last_order_at ? new Date(c.last_order_at).toLocaleDateString('vi-VN') : '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-white/85">{c.phone}</td>
                    <td className="px-3 py-2.5 text-white/70">{c.email || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-white">{c.total_orders}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#F9DE91]">{fmtVnd(c.total_spent)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openHistory(c);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#E8B951]/25 text-[11px] text-[#F9DE91] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Xem đơn
                      </button>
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
            Trang <strong className="text-white">{pagination.page}</strong> / {pagination.totalPages} ({pagination.total} khách)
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

      {/* Customer History Drawer Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-xl bg-[#0B1220] border-l border-[#E8B951]/40 h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 bg-[#070C15] border-b border-white/10 flex items-start justify-between gap-3">
              <div>
                <div className="text-base font-bold text-[#F9DE91]">{selectedCustomer.full_name}</div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-white/65 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#E8B951]" /> {selectedCustomer.phone}
                  </span>
                  {selectedCustomer.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-sky-400" /> {selectedCustomer.email}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 grid grid-cols-2 gap-2.5 border-b border-white/10 text-center text-xs">
              <div className="rounded-xl p-2.5 bg-black/35 border border-white/10">
                <div className="text-[10px] text-white/50">Tổng số đơn hàng</div>
                <div className="text-base font-bold text-white mt-0.5">{selectedCustomer.total_orders}</div>
              </div>
              <div className="rounded-xl p-2.5 bg-black/35 border border-[#E8B951]/30">
                <div className="text-[10px] text-[#F9DE91]/75">Tổng chi tiêu</div>
                <div className="text-base font-bold text-[#F9DE91] mt-0.5">{fmtVnd(selectedCustomer.total_spent)}</div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="text-xs font-bold text-white/75 flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-[#E8B951]" /> Lịch sử đơn hàng ({customerOrders.length})
              </div>
              {loadingHistory ? (
                <div className="p-6 text-center text-xs text-white/50">Đang tải lịch sử...</div>
              ) : customerOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-white/45">Khách hàng chưa có đơn hàng nào.</div>
              ) : (
                customerOrders.map((o) => (
                  <div key={o.orderCode} className="rounded-xl p-3.5 bg-white/[0.04] border border-white/10 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#F9DE91]">{o.orderCode}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          o.paymentStatus === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : o.paymentStatus === 'pending'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {o.paymentStatus === 'paid' ? 'Đã thanh toán' : o.paymentStatus === 'pending' ? 'Chờ thanh toán' : 'Đã hủy'}
                      </span>
                    </div>
                    <div className="text-white font-semibold">{o.showTitle}</div>
                    <div className="text-[11px] text-white/60">
                      {o.showDateLabel} • Ghế: <strong className="text-white">{o.seatIds.join(', ')}</strong>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[11px]">
                      <span className="text-white/50">{new Date(o.createdAt).toLocaleString('vi-VN')}</span>
                      <span className="font-bold text-[#F9DE91]">
                        {fmtVnd(o.total)}
                        {o.voucherCode ? ` (Mã: ${o.voucherCode})` : ''}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
