import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Mail,
  Phone,
  RefreshCw,
  Search,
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold text-[#1D1D1F]">Khách hàng</h1>
          <p className="text-[13px] text-[#6E6E73] mt-0.5">
            Hồ sơ khách hàng, tổng chi tiêu và lịch sử đặt vé qua từng suất diễn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="apple-btn-secondary px-3 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#6E6E73] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
          Làm mới
        </button>
      </div>

      <div className="apple-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên khách, SĐT hoặc Email..."
              className="pl-9 pr-3 py-1.5 w-72"
            />
          </div>
          <span className="text-[12.5px] text-[#6E6E73] tabular-nums">
            Tổng <strong className="text-[#1D1D1F]">{pagination.total}</strong> khách hàng
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] text-left">
            <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
              <tr>
                <th className="px-5 py-3">Khách hàng</th>
                <th className="px-4 py-3">Số điện thoại</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-right">Đơn hàng</th>
                <th className="px-4 py-3 text-right">Tổng chi tiêu</th>
                <th className="px-5 py-3 text-right">Lịch sử</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-[#86868B]">
                    Chưa có dữ liệu khách hàng phù hợp tìm kiếm.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} onClick={() => void openHistory(c)} className="hover:bg-[#FAFAFB] cursor-pointer">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#1D1D1F] flex items-center gap-2">
                        {c.full_name}
                        {c.total_orders >= 2 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#1D1D1F] text-white text-[10px] font-medium">
                            Thân thiết
                          </span>
                        )}
                      </div>
                      <div className="text-[11.5px] text-[#86868B]">
                        Đơn gần nhất: {c.last_order_at ? new Date(c.last_order_at).toLocaleDateString('vi-VN') : '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#1D1D1F]">{c.phone}</td>
                    <td className="px-4 py-3.5 text-[#515154]">{c.email || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-medium text-[#1D1D1F]">{c.total_orders}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#1D1D1F]">{fmtVnd(c.total_spent)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openHistory(c);
                        }}
                        className="apple-btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#6E6E73]" /> Xem đơn
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-[#FAFAFB] border-t border-black/[0.06] flex items-center justify-between text-[12.5px]">
          <span className="text-[#6E6E73] tabular-nums">
            Trang <strong className="text-[#1D1D1F]">{pagination.page}</strong> / {pagination.totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="apple-btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Trước
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="apple-btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              Sau <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {selectedCustomer && (
        <div className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-xl bg-white border-l border-black/[0.08] h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-black/[0.06] flex items-start justify-between gap-3">
              <div>
                <div className="text-[18px] font-semibold text-[#1D1D1F]">{selectedCustomer.full_name}</div>
                <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[#6E6E73] mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> {selectedCustomer.phone}
                  </span>
                  {selectedCustomer.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" /> {selectedCustomer.email}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-2 gap-3 border-b border-black/[0.06]">
              <div className="rounded-xl p-3.5 bg-[#FAFAFB] border border-black/[0.06]">
                <div className="text-[11.5px] text-[#86868B]">Tổng số đơn hàng</div>
                <div className="text-[20px] font-semibold text-[#1D1D1F] tabular-nums mt-0.5">
                  {selectedCustomer.total_orders}
                </div>
              </div>
              <div className="rounded-xl p-3.5 bg-[#FAFAFB] border border-black/[0.06]">
                <div className="text-[11.5px] text-[#86868B]">Tổng chi tiêu</div>
                <div className="text-[20px] font-semibold text-[#1D1D1F] tabular-nums mt-0.5">
                  {fmtVnd(selectedCustomer.total_spent)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="text-[13px] font-semibold text-[#1D1D1F]">
                Lịch sử đơn hàng ({customerOrders.length})
              </div>
              {loadingHistory ? (
                <div className="p-8 text-center text-[13px] text-[#86868B]">Đang tải lịch sử...</div>
              ) : customerOrders.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#86868B]">Chưa có đơn hàng nào.</div>
              ) : (
                customerOrders.map((o) => (
                  <div key={o.orderCode} className="rounded-xl p-4 bg-[#FAFAFB] border border-black/[0.06] space-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#1D1D1F]">{o.orderCode}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          o.paymentStatus === 'paid'
                            ? 'bg-[#EAF8EE] text-[#248A3D]'
                            : o.paymentStatus === 'pending'
                              ? 'bg-[#FFF4E5] text-[#B25000]'
                              : 'bg-[#FFECEC] text-[#D70015]'
                        }`}
                      >
                        {o.paymentStatus === 'paid' ? 'Đã thanh toán' : o.paymentStatus === 'pending' ? 'Chờ thanh toán' : 'Đã hủy'}
                      </span>
                    </div>
                    <div className="font-medium text-[#1D1D1F]">{o.showTitle}</div>
                    <div className="text-[12px] text-[#6E6E73]">
                      {o.showDateLabel} • Ghế: <strong className="text-[#1D1D1F]">{o.seatIds.join(', ')}</strong>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-black/[0.05] text-[12px]">
                      <span className="text-[#86868B]">{new Date(o.createdAt).toLocaleString('vi-VN')}</span>
                      <span className="font-semibold text-[#1D1D1F] tabular-nums">
                        {fmtVnd(o.total)}
                        {o.voucherCode ? ` (${o.voucherCode})` : ''}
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
