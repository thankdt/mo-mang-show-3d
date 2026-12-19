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
          <h1 className="text-[24px] font-bold text-[#0F172A]">Khách hàng</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Hồ sơ khách hàng, tổng chi tiêu và lịch sử đặt vé qua từng suất diễn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="apple-btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-[#334155] ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
          Làm mới
        </button>
      </div>

      <div className="apple-card overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên khách, SĐT hoặc Email..."
              className="pl-9 pr-3 py-2 w-72"
            />
          </div>
          <span className="text-[13px] font-medium text-[#475569] tabular-nums">
            Tổng <strong className="text-[#0F172A]">{pagination.total}</strong> khách hàng
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px] text-left">
            <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
              <tr>
                <th className="px-5 py-3">Khách hàng</th>
                <th className="px-4 py-3">Số điện thoại</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-right">Đơn hàng</th>
                <th className="px-4 py-3 text-right">Tổng chi tiêu</th>
                <th className="px-5 py-3 text-right">Lịch sử</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-[#475569] font-medium">
                    Chưa có dữ liệu khách hàng phù hợp tìm kiếm.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} onClick={() => void openHistory(c)} className="hover:bg-[#F8FAFC] cursor-pointer">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-[#0F172A] flex items-center gap-2">
                        {c.full_name}
                        {c.total_orders >= 2 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#0F172A] text-white text-[10.5px] font-bold">
                            Thân thiết
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] font-medium text-[#475569]">
                        Đơn gần nhất: {c.last_order_at ? new Date(c.last_order_at).toLocaleDateString('vi-VN') : '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-semibold text-[#0F172A]">{c.phone}</td>
                    <td className="px-4 py-3.5 text-[#334155]">{c.email || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#0F172A]">{c.total_orders}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#047857]">{fmtVnd(c.total_spent)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openHistory(c);
                        }}
                        className="apple-btn-secondary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#334155]" /> Xem đơn
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#CBD5E1] flex items-center justify-between text-[13px]">
          <span className="text-[#475569] font-medium tabular-nums">
            Trang <strong className="text-[#0F172A]">{pagination.page}</strong> / {pagination.totalPages}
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

      {selectedCustomer && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-xl bg-white border-l border-[#CBD5E1] h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-start justify-between gap-3">
              <div>
                <div className="text-[19px] font-bold text-[#0F172A]">{selectedCustomer.full_name}</div>
                <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium text-[#475569] mt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0071E3]" /> {selectedCustomer.phone}
                  </span>
                  {selectedCustomer.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#0071E3]" /> {selectedCustomer.email}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-full text-[#334155] hover:bg-[#E2E8F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-2 gap-3 border-b border-[#E2E8F0]">
              <div className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1]">
                <div className="text-[12px] font-semibold text-[#475569]">Tổng số đơn hàng</div>
                <div className="text-[22px] font-bold text-[#0F172A] tabular-nums mt-0.5">
                  {selectedCustomer.total_orders}
                </div>
              </div>
              <div className="rounded-xl p-4 bg-[#ECFDF5] border border-[#86EFAC]">
                <div className="text-[12px] font-semibold text-[#065F46]">Tổng chi tiêu</div>
                <div className="text-[22px] font-bold text-[#047857] tabular-nums mt-0.5">
                  {fmtVnd(selectedCustomer.total_spent)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="text-[14px] font-bold text-[#0F172A]">
                Lịch sử đơn hàng ({customerOrders.length})
              </div>
              {loadingHistory ? (
                <div className="p-8 text-center text-[13px] font-medium text-[#475569]">Đang tải lịch sử...</div>
              ) : customerOrders.length === 0 ? (
                <div className="p-8 text-center text-[13px] font-medium text-[#475569]">Chưa có đơn hàng nào.</div>
              ) : (
                customerOrders.map((o) => (
                  <div key={o.orderCode} className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0F172A]">{o.orderCode}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                          o.paymentStatus === 'paid'
                            ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                            : o.paymentStatus === 'pending'
                              ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                              : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                        }`}
                      >
                        {o.paymentStatus === 'paid' ? 'Đã thanh toán' : o.paymentStatus === 'pending' ? 'Chờ thanh toán' : 'Đã hủy'}
                      </span>
                    </div>
                    <div className="font-bold text-[#0F172A]">{o.showTitle}</div>
                    <div className="text-[12.5px] text-[#475569]">
                      {o.showDateLabel} • Ghế: <strong className="text-[#0F172A]">{o.seatIds.join(', ')}</strong>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-[12px]">
                      <span className="text-[#475569] font-medium">{new Date(o.createdAt).toLocaleString('vi-VN')}</span>
                      <span className="font-bold text-[#0F172A] tabular-nums">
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
