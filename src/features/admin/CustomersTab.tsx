import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  HeartHandshake,
  Mail,
  MessageCircle,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Ticket,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { adminApi } from '@/services/adminApi';
import { AdminModalPortal } from './AdminModalPortal';
import type {
  BookingOrder,
  CustomerCareChannel,
  CustomerCareLog,
  CustomerCareStatus,
  CustomerCrmRecord,
  CustomerCrmSummary,
  ShowEvent,
  UserRole,
} from '@/types/venue';

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

function csvSafeCell(v: unknown): string {
  const raw = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function normalizePhoneForZalo(phone: string): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  if (digits.startsWith('84') && digits.length >= 10) return `0${digits.slice(2)}`;
  return digits;
}

const CARE_STATUS_META: Record<
  CustomerCareStatus,
  { label: string; badge: string; dot: string; selectText: string }
> = {
  new: {
    label: 'Chưa chăm sóc',
    badge: 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]',
    dot: 'bg-[#F59E0B]',
    selectText: '!text-[#B45309]',
  },
  follow_up: {
    label: 'Cần gọi lại',
    badge: 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]',
    dot: 'bg-[#EF4444]',
    selectText: '!text-[#B91C1C]',
  },
  contacted: {
    label: 'Đã liên hệ',
    badge: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
    dot: 'bg-[#2563EB]',
    selectText: '!text-[#1D4ED8]',
  },
  vip: {
    label: 'Khách VIP',
    badge: 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]',
    dot: 'bg-[#10B981]',
    selectText: '!text-[#047857]',
  },
  do_not_disturb: {
    label: 'Không làm phiền',
    badge: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]',
    dot: 'bg-[#64748B]',
    selectText: '!text-[#475569]',
  },
};

const CARE_CHANNEL_META: Record<CustomerCareChannel, { label: string; pill: string }> = {
  call: { label: 'Gọi điện', pill: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]' },
  zalo: { label: 'Nhắn Zalo', pill: 'bg-[#ECFEFF] border-[#A5F3FC] text-[#0E7490]' },
  email: { label: 'Gửi Email', pill: 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]' },
  invite_show: { label: 'Mời show mới', pill: 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]' },
  note: { label: 'Ghi chú nội bộ', pill: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]' },
};

const QUICK_TAGS = [
  'Khách VIP',
  'Đi theo nhóm',
  'Thích hàng đầu A1-A2',
  'Fan Acoustic',
  'Mời show mới',
  'Khách doanh nghiệp',
];

type DrawerTab = 'history' | 'care' | 'profile';

export function CustomersTab({ shows, liveTick }: { shows: ShowEvent[]; liveTick: number }) {
  const [customers, setCustomers] = useState<CustomerCrmRecord[]>([]);
  const [summary, setSummary] = useState<CustomerCrmSummary | null>(null);
  const [staffOptions, setStaffOptions] = useState<Array<{ id: number; fullName: string; role: UserRole }>>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [showFilter, setShowFilter] = useState('ALL');
  const [segmentFilter, setSegmentFilter] = useState('ALL');
  const [careStatusFilter, setCareStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('last_order');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // 360° Customer Drawer
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerCrmRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('history');
  const [customerOrders, setCustomerOrders] = useState<BookingOrder[]>([]);
  const [careLogs, setCareLogs] = useState<CustomerCareLog[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState(false);

  // Care Log form
  const [careForm, setCareForm] = useState<{
    channel: CustomerCareChannel;
    content: string;
    outcomeStatus: CustomerCareStatus | '';
    nextFollowUpAt: string;
  }>({
    channel: 'call',
    content: '',
    outcomeStatus: 'contacted',
    nextFollowUpAt: '',
  });
  const [savingCareLog, setSavingCareLog] = useState(false);

  // Profile Edit form inside Drawer
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    careStatus: 'new' as CustomerCareStatus,
    assignedToUserId: '' as string,
    nextFollowUpAt: '',
    tags: '',
    careNotes: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Create Customer Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    careStatus: 'new' as CustomerCareStatus,
    assignedToUserId: '',
    nextFollowUpAt: '',
    tags: '',
    careNotes: '',
  });
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getCustomers({
      q: search.trim() || undefined,
      showId: showFilter,
      segment: segmentFilter,
      careStatus: careStatusFilter,
      sortBy,
      page,
      pageSize: 25,
    });
    if (res.ok) {
      setCustomers(res.customers);
      if (res.summary) setSummary(res.summary);
      if (res.staffOptions) setStaffOptions(res.staffOptions);
      setPagination({
        page: res.page || 1,
        pageSize: res.pageSize || 25,
        total: res.totalCount || 0,
        totalPages: res.totalPages || 1,
      });
    }
    setLoading(false);
  }, [search, showFilter, segmentFilter, careStatusFilter, sortBy, page]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const syncProfileForm = (c: CustomerCrmRecord) => {
    setProfileForm({
      fullName: c.full_name,
      phone: c.phone,
      email: c.email || '',
      careStatus: c.care_status || 'new',
      assignedToUserId: c.assigned_to_user_id != null ? String(c.assigned_to_user_id) : '',
      nextFollowUpAt: c.next_follow_up_at || '',
      tags: c.tags || '',
      careNotes: c.care_notes || '',
    });
  };

  const openCustomerDrawer = async (c: CustomerCrmRecord, initialTab: DrawerTab = 'history') => {
    setSelectedCustomer(c);
    setDrawerTab(initialTab);
    syncProfileForm(c);
    setCareForm({
      channel: 'call',
      content: '',
      outcomeStatus: c.care_status === 'new' ? 'contacted' : c.care_status,
      nextFollowUpAt: c.next_follow_up_at || '',
    });
    setLoadingDrawer(true);
    const res = await adminApi.getCustomerOrders(c.id);
    if (res.ok) {
      if (res.customer) {
        setSelectedCustomer(res.customer);
        syncProfileForm(res.customer);
      }
      setCustomerOrders(res.orders || []);
      setCareLogs(res.careLogs || []);
    } else {
      setCustomerOrders([]);
      setCareLogs([]);
    }
    setLoadingDrawer(false);
  };

  const handleQuickStatusChange = async (c: CustomerCrmRecord, nextStatus: CustomerCareStatus) => {
    const res = await adminApi.updateCustomer(c.id, { careStatus: nextStatus });
    if (res.ok && res.customer) {
      setCustomers((prev) => prev.map((row) => (row.id === c.id ? res.customer! : row)));
      if (selectedCustomer?.id === c.id) {
        setSelectedCustomer(res.customer);
        syncProfileForm(res.customer);
      }
      flash(`Đã chuyển trạng thái "${c.full_name}" → ${CARE_STATUS_META[nextStatus].label}.`);
      void load();
    } else {
      flash(`Lỗi cập nhật: ${res.error}`);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setSavingProfile(true);
    const res = await adminApi.updateCustomer(selectedCustomer.id, {
      fullName: profileForm.fullName.trim(),
      phone: profileForm.phone.trim(),
      email: profileForm.email.trim(),
      careStatus: profileForm.careStatus,
      assignedToUserId: profileForm.assignedToUserId ? Number(profileForm.assignedToUserId) : null,
      nextFollowUpAt: profileForm.nextFollowUpAt || null,
      tags: profileForm.tags.trim(),
      careNotes: profileForm.careNotes.trim(),
    });
    setSavingProfile(false);
    if (res.ok && res.customer) {
      setSelectedCustomer(res.customer);
      syncProfileForm(res.customer);
      flash(`Đã lưu hồ sơ chăm sóc khách "${res.customer.full_name}".`);
      void load();
    } else {
      flash(`Lỗi lưu hồ sơ: ${res.error}`);
    }
  };

  const handleAddCareLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !careForm.content.trim()) return;
    setSavingCareLog(true);
    const res = await adminApi.addCustomerCareLog(selectedCustomer.id, {
      channel: careForm.channel,
      content: careForm.content.trim(),
      outcomeStatus: careForm.outcomeStatus,
      nextFollowUpAt: careForm.nextFollowUpAt || null,
    });
    setSavingCareLog(false);
    if (res.ok) {
      if (res.log) setCareLogs((prev) => [res.log!, ...prev]);
      if (res.customer) {
        setSelectedCustomer(res.customer);
        syncProfileForm(res.customer);
      }
      setCareForm((f) => ({ ...f, content: '' }));
      flash('Đã lưu nhật ký chăm sóc khách hàng.');
      void load();
    } else {
      flash(`Lỗi lưu nhật ký: ${res.error}`);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCustomer(true);
    const res = await adminApi.createCustomer({
      fullName: createForm.fullName.trim(),
      phone: createForm.phone.trim(),
      email: createForm.email.trim(),
      careStatus: createForm.careStatus,
      assignedToUserId: createForm.assignedToUserId ? Number(createForm.assignedToUserId) : null,
      nextFollowUpAt: createForm.nextFollowUpAt || null,
      tags: createForm.tags.trim(),
      careNotes: createForm.careNotes.trim(),
    });
    setCreatingCustomer(false);
    if (res.ok) {
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        phone: '',
        email: '',
        careStatus: 'new',
        assignedToUserId: '',
        nextFollowUpAt: '',
        tags: '',
        careNotes: '',
      });
      flash(`Đã thêm hồ sơ khách hàng "${res.customer?.full_name}".`);
      void load();
    } else {
      flash(`Lỗi thêm khách: ${res.error}`);
    }
  };

  const handleExportCustomersCsv = async () => {
    setExportingCsv(true);
    const res = await adminApi.getCustomers({
      q: search.trim() || undefined,
      showId: showFilter,
      segment: segmentFilter,
      careStatus: careStatusFilter,
      sortBy,
      exportAll: true,
    });
    setExportingCsv(false);
    const list = res.ok ? res.customers : customers;
    const headers = [
      'Họ tên khách hàng',
      'Số điện thoại',
      'Email',
      'Số lần mua thành công',
      'Tổng số đơn (gồm chờ/hủy)',
      'Tổng số vé đã mua',
      'Số vé đã vào cửa',
      'Số show đã mua',
      'Danh sách Show đã mua',
      'Hạng ghế ưa thích',
      'Tổng chi tiêu (VNĐ)',
      'Trạng thái chăm sóc',
      'Nhân sự phụ trách',
      'Nhãn / Phân nhóm',
      'Ngày hẹn gọi lại',
      'Lần chăm sóc gần nhất',
      'Ghi chú CSKH',
      'Đơn gần nhất',
    ];
    const rows = list.map((c) => [
      c.full_name,
      c.phone,
      c.email || '',
      c.total_orders,
      c.total_orders_all,
      c.total_tickets,
      c.checked_in_tickets,
      c.shows_count,
      c.shows_bought
        .map((s) => `${s.artist} (${s.paidOrders > 0 ? `${s.tickets} vé` : 'chưa TT'})`)
        .join(' | '),
      c.favorite_tier || '',
      c.total_spent,
      CARE_STATUS_META[c.care_status]?.label || c.care_status,
      c.assigned_to_name || '',
      c.tags || '',
      c.next_follow_up_at || '',
      c.last_contacted_at ? new Date(c.last_contacted_at).toLocaleString('vi-VN') : '',
      c.care_notes || '',
      c.last_order_at ? new Date(c.last_order_at).toLocaleString('vi-VN') : '',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvSafeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khach-hang-cskh-mo-mang-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flash(`Đã xuất ${list.length} hồ sơ khách hàng ra file Excel (.csv) cho đội CSKH.`);
  };

  const toggleQuickTag = (tag: string, target: 'profile' | 'create') => {
    const current = target === 'profile' ? profileForm.tags : createForm.tags;
    const parts = current
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = parts.includes(tag) ? parts.filter((p) => p !== tag) : [...parts, tag];
    if (target === 'profile') setProfileForm((f) => ({ ...f, tags: next.join(', ') }));
    else setCreateForm((f) => ({ ...f, tags: next.join(', ') }));
  };

  const repeatPct =
    summary && summary.paidCustomers > 0
      ? Math.round((summary.repeatCustomers / summary.paidCustomers) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold text-[#0F172A]">Khách hàng &amp; Chăm sóc (CRM)</h1>
          <p className="text-[13px] text-[#475569] mt-0.5">
            Lưu toàn bộ SĐT, Email, các show khách đã mua, số lần mua vé và lịch sử chăm sóc lại cho đội ngũ CSKH.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            className="apple-btn-secondary flex-1 sm:flex-initial min-h-[38px] px-2.5 sm:px-3 py-2 text-[12.5px] sm:text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#334155] ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            Làm mới
          </button>
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCustomersCsv()}
            className="apple-btn-ink flex-1 sm:flex-initial min-h-[38px] px-2.5 sm:px-3.5 py-2 text-[12.5px] sm:text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> {exportingCsv ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="apple-btn-primary w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3.5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} /> Thêm khách hàng
          </button>
        </div>
      </div>

      {/* 4 Interactive CRM KPI Cards (2x2 compact grid on Mobile!) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => {
            setSegmentFilter('ALL');
            setCareStatusFilter('ALL');
            setPage(1);
          }}
          className="apple-card p-3 sm:p-4 text-left hover:border-[#0071E3] transition cursor-pointer space-y-1 sm:space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#334155] leading-tight">Tổng khách hàng</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[21px] sm:text-[26px] font-bold text-[#0F172A]">{summary?.totalCustomers ?? 0}</div>
          <div className="text-[11px] sm:text-[12px] font-medium text-[#475569] tabular-nums">
            Mua <strong className="text-[#047857]">{summary?.paidCustomers ?? 0}</strong> • Lead{' '}
            <strong className="text-[#B45309]">{summary?.leadCustomers ?? 0}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSegmentFilter('repeat');
            setCareStatusFilter('ALL');
            setPage(1);
          }}
          className="apple-card p-3 sm:p-4 text-left hover:border-[#0071E3] transition cursor-pointer space-y-1 sm:space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#334155] leading-tight">Khách quay lại</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] flex items-center justify-center shrink-0">
              <Repeat className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="kpi-value text-[21px] sm:text-[26px] font-bold text-[#047857]">{summary?.repeatCustomers ?? 0}</span>
            <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[10px] sm:text-[11px] font-bold text-[#047857] tabular-nums">
              {repeatPct}%
            </span>
          </div>
          <div className="text-[11px] sm:text-[12px] font-medium text-[#475569] tabular-nums">
            Khách VIP: <strong className="text-[#0F172A]">{summary?.vipCustomers ?? 0}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSegmentFilter('paid');
            setCareStatusFilter('ALL');
            setPage(1);
          }}
          className="apple-card p-3 sm:p-4 text-left hover:border-[#0071E3] transition cursor-pointer space-y-1 sm:space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#334155] leading-tight">Tổng vé &amp; Chi tiêu</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EEF2FF] border border-[#C7D2FE] text-[#4338CA] flex items-center justify-center shrink-0">
              <Ticket className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[21px] sm:text-[26px] font-bold text-[#0F172A]">
            {summary?.totalPaidTickets ?? 0} <span className="text-[12px] sm:text-[14px] font-semibold text-[#475569]">vé</span>
          </div>
          <div className="text-[11px] sm:text-[12px] font-medium text-[#475569] tabular-nums truncate">
            Chi: <strong className="text-[#047857]">{fmtVnd(summary?.totalSpentAll ?? 0)}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSegmentFilter('ALL');
            setCareStatusFilter('need_care');
            setPage(1);
          }}
          className="apple-card p-3 sm:p-4 text-left hover:border-[#0071E3] transition cursor-pointer space-y-1 sm:space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#334155] leading-tight">Cần chăm sóc</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-[#B45309] flex items-center justify-center shrink-0">
              <HeartHandshake className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[21px] sm:text-[26px] font-bold text-[#B45309]">{summary?.needCareCount ?? 0}</div>
          <div className="text-[11px] sm:text-[12px] font-medium text-[#475569] tabular-nums">
            Hẹn gọi:{' '}
            <strong className={(summary?.overdueFollowUpCount ?? 0) > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}>
              {summary?.overdueFollowUpCount ?? 0}
            </strong>
          </div>
        </button>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* Main CRM Table Card */}
      <div className="apple-card overflow-hidden">
        {/* Multi-Dimensional Telesales Filter Bar */}
        <div className="p-3.5 bg-[#F8FAFC] border-b border-[#CBD5E1] space-y-2">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm họ tên, SĐT, Email, show đã mua..."
                className="w-full pl-9 pr-3 py-1.5 text-[13px]"
              />
            </div>

            <select
              value={showFilter}
              onChange={(e) => {
                setShowFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto px-2.5 py-1.5 text-[13px] sm:max-w-[215px]"
            >
              <option value="ALL">Lọc theo Show: Tất cả</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  Show {s.artist} ({s.dateLabel})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 sm:contents gap-2">
              <select
                value={segmentFilter}
                onChange={(e) => {
                  setSegmentFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
              >
                <option value="ALL">Mọi nhóm</option>
                <option value="paid">Đã mua (≥ 1)</option>
                <option value="repeat">Quay lại (≥ 2)</option>
                <option value="vip">Khách VIP</option>
                <option value="lead">Lead chưa TT</option>
              </select>

              <select
                value={careStatusFilter}
                onChange={(e) => {
                  setCareStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="need_care">Cần chăm sóc</option>
                <option value="new">Chưa chăm sóc</option>
                <option value="follow_up">Cần gọi lại</option>
                <option value="contacted">Đã liên hệ</option>
                <option value="vip">Khách VIP</option>
                <option value="do_not_disturb">Không làm phiền</option>
              </select>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
            >
              <option value="last_order">Sắp xếp: Mới nhất</option>
              <option value="orders_desc">Số lần mua nhiều nhất</option>
              <option value="tickets_desc">Tổng vé nhiều nhất</option>
              <option value="spent_desc">Tổng chi tiêu cao nhất</option>
              <option value="follow_up">Hẹn gọi lại sớm nhất</option>
            </select>
          </div>
        </div>

        {/* Mobile Telesales CSKH Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {customers.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
              Chưa có hồ sơ khách hàng nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            customers.map((c) => {
              const statusMeta = CARE_STATUS_META[c.care_status] || CARE_STATUS_META.new;
              const zaloPhone = normalizePhoneForZalo(c.phone);
              return (
                <div
                  key={c.id}
                  onClick={() => void openCustomerDrawer(c, 'history')}
                  className="p-3.5 space-y-2.5 active:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[14px] text-[#0F172A] truncate">{c.full_name}</span>
                        {c.total_orders >= 3 || c.total_spent >= 3_000_000 || c.care_status === 'vip' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#FDE68A] text-[10px] font-bold">VIP</span>
                        ) : c.total_orders >= 2 ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[10px] font-bold">
                            Quay lại
                          </span>
                        ) : c.total_orders === 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FCD34D] text-[#B45309] text-[10px] font-bold">
                            Lead
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[12.5px] font-mono font-semibold text-[#334155] mt-0.5">{c.phone}</div>
                      {c.email && <div className="text-[11.5px] text-[#64748B] truncate">{c.email}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-[14px] text-[#047857] tabular-nums">{fmtVnd(c.total_spent)}</div>
                      <div className="text-[11.5px] font-semibold text-[#334155] tabular-nums">
                        {c.total_orders} lần • {c.total_tickets} vé
                      </div>
                    </div>
                  </div>

                  {c.shows_bought.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {c.shows_bought.slice(0, 3).map((sh) => (
                        <span
                          key={sh.showId}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            sh.paidOrders > 0
                              ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569]'
                          }`}
                        >
                          {sh.artist} {sh.paidOrders > 0 ? `(${sh.tickets}v)` : '(chưa TT)'}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={c.care_status}
                      onChange={(e) => void handleQuickStatusChange(c, e.target.value as CustomerCareStatus)}
                      className={`w-full px-3 py-2 text-[13px] font-semibold ${statusMeta.selectText}`}
                    >
                      <option value="new">Trạng thái: Chưa chăm sóc</option>
                      <option value="contacted">Trạng thái: Đã liên hệ</option>
                      <option value="follow_up">Trạng thái: Cần gọi lại</option>
                      <option value="vip">Trạng thái: Khách VIP</option>
                      <option value="do_not_disturb">Trạng thái: Không làm phiền</option>
                    </select>
                    <div className="grid grid-cols-3 gap-2">
                      <a
                        href={`tel:${c.phone}`}
                        className="apple-btn-secondary min-h-[40px] px-2 py-2 text-[12.5px] inline-flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#047857]" /> Gọi điện
                      </a>
                      <a
                        href={`https://zalo.me/${zaloPhone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[40px] px-2 py-2 rounded-[10px] bg-[#ECFEFF] border border-[#67E8F9] text-[#0E7490] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Zalo
                      </a>
                      <button
                        type="button"
                        onClick={() => void openCustomerDrawer(c, 'care')}
                        className="apple-btn-primary min-h-[40px] px-2 py-2 text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <HeartHandshake className="w-3.5 h-3.5" /> CSKH
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Full-Width High-Contrast CRM Table (Desktop md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-[12.5px] text-left">
            <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
              <tr>
                <th className="px-3.5 py-3">Khách hàng &amp; Liên hệ</th>
                <th className="px-3 py-3">Các show đã mua</th>
                <th className="px-2.5 py-3 text-right">Số lần mua / Vé</th>
                <th className="px-2.5 py-3 text-right">Chi tiêu</th>
                <th className="px-2.5 py-3">Trạng thái CSKH</th>
                <th className="px-3.5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-[#475569] font-medium">
                    Chưa có hồ sơ khách hàng nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const statusMeta = CARE_STATUS_META[c.care_status] || CARE_STATUS_META.new;
                  const zaloPhone = normalizePhoneForZalo(c.phone);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => void openCustomerDrawer(c, 'history')}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      {/* Customer & Contact */}
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-[#0F172A] text-[13px] truncate max-w-[155px]" title={c.full_name}>
                            {c.full_name}
                          </span>
                          {c.total_orders >= 3 || c.total_spent >= 3_000_000 || c.care_status === 'vip' ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#FDE68A] text-[10px] font-bold">
                              VIP
                            </span>
                          ) : c.total_orders >= 2 ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#86EFAC] text-[#047857] text-[10px] font-bold">
                              Quay lại
                            </span>
                          ) : c.total_orders === 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FCD34D] text-[#B45309] text-[10px] font-bold">
                              Lead
                            </span>
                          ) : null}
                        </div>
                        <div
                          className="flex items-center gap-1.5 mt-0.5 text-[12px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="font-mono font-semibold text-[#1E293B]">{c.phone}</span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(c.phone);
                              flash(`Đã sao chép SĐT ${c.phone}`);
                            }}
                            className="p-0.5 rounded text-[#64748B] hover:text-[#0071E3]"
                            title="Sao chép SĐT"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <a
                            href={`https://zalo.me/${zaloPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-1.5 py-0.2 rounded bg-[#ECFEFF] border border-[#A5F3FC] text-[#0E7490] text-[10px] font-bold hover:bg-[#CFFAFE]"
                            title="Mở chat Zalo với khách"
                          >
                            Zalo
                          </a>
                        </div>
                        {c.email && (
                          <div className="text-[11px] font-medium text-[#475569] truncate max-w-[205px]" title={c.email}>
                            {c.email}
                          </div>
                        )}
                      </td>

                      {/* Shows Purchased */}
                      <td className="px-3 py-3 max-w-[215px]">
                        {c.shows_bought.length === 0 ? (
                          <span className="text-[11.5px] font-medium text-[#64748B]">Chưa có đơn suất diễn</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {c.shows_bought.slice(0, 2).map((sh) => (
                              <span
                                key={sh.showId}
                                title={`${sh.title} (${sh.dateLabel})`}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border truncate max-w-[195px] ${
                                  sh.paidOrders > 0
                                    ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                                    : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569]'
                                }`}
                              >
                                <span className="truncate">{sh.artist}</span>
                                <span className="shrink-0 opacity-85">
                                  {sh.paidOrders > 0 ? `• ${sh.tickets}v` : '• chưa TT'}
                                </span>
                              </span>
                            ))}
                            {c.shows_bought.length > 2 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[10.5px] font-bold text-[#334155]">
                                +{c.shows_bought.length - 2} show
                              </span>
                            )}
                          </div>
                        )}
                        {c.tags && (
                          <div className="text-[11px] text-[#475569] mt-1 truncate" title={c.tags}>
                            Tag: <span className="font-semibold text-[#1E293B]">{c.tags}</span>
                          </div>
                        )}
                      </td>

                      {/* Purchase Count & Tickets */}
                      <td className="px-2.5 py-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-[#0F172A] text-[13px]">
                          {c.total_orders} lần mua
                        </div>
                        <div className="text-[11.5px] font-semibold text-[#334155] flex items-center justify-end gap-1.5 mt-0.5">
                          <span>{c.total_tickets} vé</span>
                          {c.favorite_tier && (
                            <span
                              className="px-1.5 py-0.2 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: TIER_META[c.favorite_tier].color }}
                            >
                              {c.favorite_tier}
                            </span>
                          )}
                        </div>
                        {c.total_orders_all > c.total_orders && (
                          <div className="text-[10.5px] font-medium text-[#B45309]">
                            +{c.total_orders_all - c.total_orders} đơn chưa TT/hủy
                          </div>
                        )}
                      </td>

                      {/* Total Spend */}
                      <td className="px-2.5 py-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-[#047857] text-[13px]">{fmtVnd(c.total_spent)}</div>
                        <div className="text-[11px] font-medium text-[#475569]">
                          {c.last_order_at ? new Date(c.last_order_at).toLocaleDateString('vi-VN') : '—'}
                        </div>
                      </td>

                      {/* Inline Care Status */}
                      <td className="px-2.5 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={c.care_status || 'new'}
                          onChange={(e) => void handleQuickStatusChange(c, e.target.value as CustomerCareStatus)}
                          className={`excel-cell-input !py-1 !px-2 !text-[11.5px] !w-[138px] ${statusMeta.selectText}`}
                        >
                          {(Object.keys(CARE_STATUS_META) as CustomerCareStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {CARE_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                        <div className="text-[10.5px] font-medium text-[#475569] mt-1 flex items-center gap-1.5">
                          {c.next_follow_up_at ? (
                            <span className="text-[#B91C1C] font-semibold">Hẹn: {c.next_follow_up_at}</span>
                          ) : c.care_logs_count > 0 ? (
                            <span>Đã CSKH {c.care_logs_count} lần</span>
                          ) : (
                            <span>Chưa ghi nhật ký</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openCustomerDrawer(c, 'care');
                          }}
                          className="apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <HeartHandshake className="w-3.5 h-3.5 text-[#0071E3] shrink-0" /> Chăm sóc
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#CBD5E1] flex items-center justify-between text-[12.5px]">
          <span className="text-[#475569] font-medium tabular-nums">
            Trang <strong className="text-[#0F172A]">{pagination.page}</strong> / {pagination.totalPages} (
            <strong className="text-[#0F172A]">{pagination.total}</strong> khách khớp bộ lọc)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="apple-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Trước
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="apple-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              Sau <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 360° CUSTOMER PROFILE & CSKH CARE DRAWER                            */}
      {/* =================================================================== */}
      {selectedCustomer && (
        <AdminModalPortal onClose={() => setSelectedCustomer(null)}>
          <div className="fixed inset-0 flex justify-end">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setSelectedCustomer(null)}
            />
            <div className="admin-drawer-right-enter relative z-10 w-full sm:max-w-2xl bg-white sm:border-l border-[#CBD5E1] h-[100dvh] flex flex-col shadow-2xl">
              {/* Drawer Header */}
              <div className="px-4 sm:px-6 pt-4 pb-3.5 bg-[#F8FAFC] border-b border-[#CBD5E1] space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[18px] sm:text-[19px] font-bold text-[#0F172A] truncate">{selectedCustomer.full_name}</h2>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                          (CARE_STATUS_META[selectedCustomer.care_status] || CARE_STATUS_META.new).badge
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            (CARE_STATUS_META[selectedCustomer.care_status] || CARE_STATUS_META.new).dot
                          }`}
                        />
                        {(CARE_STATUS_META[selectedCustomer.care_status] || CARE_STATUS_META.new).label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-medium text-[#475569] mt-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[#0F172A] font-semibold">
                        <Phone className="w-3.5 h-3.5 text-[#0071E3]" /> {selectedCustomer.phone}
                      </span>
                      {selectedCustomer.email && (
                        <span className="inline-flex items-center gap-1.5 truncate max-w-full">
                          <Mail className="w-3.5 h-3.5 text-[#0071E3] shrink-0" /> {selectedCustomer.email}
                        </span>
                      )}
                      {selectedCustomer.assigned_to_name && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-[#047857]" /> Phụ trách: {selectedCustomer.assigned_to_name}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Đóng hồ sơ"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 1-Click CSKH Quick Contact Buttons */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <a
                    href={`tel:${selectedCustomer.phone}`}
                    className="apple-btn-primary min-h-[38px] px-3 py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Gọi điện ngay
                  </a>
                  <a
                    href={`https://zalo.me/${normalizePhoneForZalo(selectedCustomer.phone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-[10px] bg-[#ECFEFF] border border-[#67E8F9] text-[#0E7490] hover:bg-[#CFFAFE] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Nhắn Zalo
                  </a>
                  {selectedCustomer.email && (
                    <a
                      href={`mailto:${selectedCustomer.email}?subject=${encodeURIComponent('Mơ Màng Show Tam Đảo — Ưu đãi đêm nhạc sắp tới')}`}
                      className="col-span-2 sm:col-span-1 apple-btn-secondary min-h-[38px] px-3 py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#334155]" /> Gửi Email
                    </a>
                  )}
                </div>
              </div>

              {/* 4 Mini Stats Strip (2x2 clean grid on mobile, 4-col on sm+) */}
              <div className="px-4 sm:px-6 py-3 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 border-b border-[#E2E8F0] bg-white shrink-0">
                <div className="rounded-xl p-2.5 bg-[#F8FAFC] border border-[#CBD5E1]">
                  <div className="text-[11px] font-semibold text-[#475569]">Số lần mua</div>
                  <div className="text-[18px] sm:text-[19px] font-bold text-[#0F172A] tabular-nums">{selectedCustomer.total_orders}</div>
                </div>
                <div className="rounded-xl p-2.5 bg-[#F8FAFC] border border-[#CBD5E1]">
                  <div className="text-[11px] font-semibold text-[#475569]">Tổng số vé</div>
                  <div className="text-[18px] sm:text-[19px] font-bold text-[#0071E3] tabular-nums">{selectedCustomer.total_tickets}</div>
                </div>
                <div className="rounded-xl p-2.5 bg-[#F8FAFC] border border-[#CBD5E1]">
                  <div className="text-[11px] font-semibold text-[#475569]">Số show đã mua</div>
                  <div className="text-[18px] sm:text-[19px] font-bold text-[#4338CA] tabular-nums">{selectedCustomer.shows_count}</div>
                </div>
                <div className="rounded-xl p-2.5 bg-[#ECFDF5] border border-[#86EFAC]">
                  <div className="text-[11px] font-semibold text-[#065F46]">Tổng chi tiêu</div>
                  <div className="text-[16px] sm:text-[17px] font-bold text-[#047857] tabular-nums truncate">{fmtVnd(selectedCustomer.total_spent)}</div>
                </div>
              </div>

              {/* Drawer Segmented Sub-Tabs */}
              <div className="px-4 sm:px-6 py-2.5 bg-[#F8FAFC] border-b border-[#CBD5E1] shrink-0">
                <div className="apple-segmented">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('history')}
                    className={`apple-segment !py-1.5 !text-[12.5px] ${drawerTab === 'history' ? 'apple-segment-active' : ''}`}
                  >
                    <span className="sm:hidden">Đơn ({customerOrders.length})</span>
                    <span className="hidden sm:inline">Lịch sử Show &amp; Đơn ({customerOrders.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('care')}
                    className={`apple-segment !py-1.5 !text-[12.5px] ${drawerTab === 'care' ? 'apple-segment-active' : ''}`}
                  >
                    <span className="sm:hidden">CSKH ({careLogs.length})</span>
                    <span className="hidden sm:inline">Nhật ký CSKH ({careLogs.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('profile')}
                    className={`apple-segment !py-1.5 !text-[12.5px] ${drawerTab === 'profile' ? 'apple-segment-active' : ''}`}
                  >
                    <span className="sm:hidden">Hồ sơ</span>
                    <span className="hidden sm:inline">Hồ sơ &amp; Phân công</span>
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 pb-safe space-y-5">
              {/* TAB 1: SHOWS ATTENDED + ORDER HISTORY */}
              {drawerTab === 'history' && (
                <div className="space-y-5">
                  {selectedCustomer.shows_bought.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[13.5px] font-bold text-[#0F172A]">
                        Tổng hợp các show khách đã quan tâm / mua vé
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {selectedCustomer.shows_bought.map((sh) => (
                          <div
                            key={sh.showId}
                            className="p-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#0F172A] text-[13px] truncate">{sh.artist}</div>
                              <div className="text-[11.5px] text-[#475569]">{sh.dateLabel}</div>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-[12.5px] font-bold text-[#0071E3]">
                                {sh.paidOrders > 0 ? `${sh.paidOrders} lần • ${sh.tickets} vé` : 'Chưa thanh toán'}
                              </div>
                              <div className="text-[11.5px] font-semibold text-[#047857]">{fmtVnd(sh.spent)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div className="text-[13.5px] font-bold text-[#0F172A]">
                      Chi tiết toàn bộ đơn hàng ({customerOrders.length})
                    </div>
                    {loadingDrawer ? (
                      <div className="p-8 text-center text-[13px] font-medium text-[#475569]">Đang tải lịch sử...</div>
                    ) : customerOrders.length === 0 ? (
                      <div className="p-8 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-[13px] font-medium text-[#475569]">
                        Khách hàng này chưa phát sinh đơn đặt vé nào.
                      </div>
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
                              {o.paymentStatus === 'paid'
                                ? 'Đã thanh toán'
                                : o.paymentStatus === 'pending'
                                  ? 'Chờ thanh toán'
                                  : 'Đã hủy'}
                            </span>
                          </div>
                          <div className="font-bold text-[#0F172A]">{o.showTitle}</div>
                          <div className="text-[12.5px] text-[#475569]">
                            {o.showDateLabel} • Ghế:{' '}
                            <strong className="text-[#0F172A] font-mono">{o.seatIds.join(', ')}</strong> ({o.seatIds.length} vé)
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-[12px]">
                            <span className="text-[#475569] font-medium">
                              {new Date(o.createdAt).toLocaleString('vi-VN')}
                            </span>
                            <span className="font-bold text-[#047857] tabular-nums">
                              {fmtVnd(o.total)}
                              {o.voucherCode ? ` (${o.voucherCode})` : ''}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: CSKH CARE LOGS & FOLLOW-UP TIMELINE */}
              {drawerTab === 'care' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddCareLog}
                    className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-3 text-[13px]"
                  >
                    <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#0071E3]" /> Ghi nhận lần chăm sóc / gọi mời show mới
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11.5px] font-semibold text-[#334155] block">Kênh liên hệ</label>
                        <select
                          value={careForm.channel}
                          onChange={(e) => setCareForm((f) => ({ ...f, channel: e.target.value as CustomerCareChannel }))}
                          className="w-full px-2.5 py-1.5 text-[12.5px]"
                        >
                          <option value="call">Gọi điện thoại</option>
                          <option value="zalo">Nhắn tin Zalo</option>
                          <option value="invite_show">Mời show sắp tới</option>
                          <option value="email">Gửi Email ưu đãi</option>
                          <option value="note">Ghi chú nội bộ</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11.5px] font-semibold text-[#334155] block">Trạng thái sau CSKH</label>
                        <select
                          value={careForm.outcomeStatus}
                          onChange={(e) =>
                            setCareForm((f) => ({ ...f, outcomeStatus: e.target.value as CustomerCareStatus | '' }))
                          }
                          className="w-full px-2.5 py-1.5 text-[12.5px]"
                        >
                          <option value="">Giữ nguyên</option>
                          {(Object.keys(CARE_STATUS_META) as CustomerCareStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {CARE_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11.5px] font-semibold text-[#334155] block">Hẹn gọi lại ngày</label>
                        <input
                          type="date"
                          value={careForm.nextFollowUpAt}
                          onChange={(e) => setCareForm((f) => ({ ...f, nextFollowUpAt: e.target.value }))}
                          className="w-full px-2.5 py-1.5 text-[12.5px]"
                        />
                      </div>
                    </div>

                    <textarea
                      required
                      rows={3}
                      value={careForm.content}
                      onChange={(e) => setCareForm((f) => ({ ...f, content: e.target.value }))}
                      placeholder="VD: Đã gọi mời show Quốc Thiên Mùng 6 Tết, khách thích ngồi dãy A1, hẹn cuối tuần chốt 4 vé..."
                      className="w-full px-3 py-2 text-[13px]"
                    />

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingCareLog}
                        className="apple-btn-primary px-4 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" /> {savingCareLog ? 'Đang lưu...' : 'Lưu nhật ký chăm sóc'}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2.5">
                    <div className="text-[13.5px] font-bold text-[#0F172A]">
                      Lịch sử chăm sóc khách hàng ({careLogs.length})
                    </div>
                    {careLogs.length === 0 ? (
                      <div className="p-8 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-[13px] font-medium text-[#475569]">
                        Chưa có lịch sử gọi/nhắn chăm sóc khách này. Hãy ghi nhận ngay sau khi liên hệ.
                      </div>
                    ) : (
                      careLogs.map((log) => {
                        const chMeta = CARE_CHANNEL_META[log.channel] || CARE_CHANNEL_META.note;
                        return (
                          <div key={log.id} className="rounded-xl p-3.5 bg-white border border-[#CBD5E1] space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${chMeta.pill}`}>
                                  {chMeta.label}
                                </span>
                                <span className="text-[12px] font-bold text-[#0F172A]">{log.staff_name}</span>
                              </div>
                              <span className="text-[11.5px] font-medium text-[#475569] tabular-nums">
                                {new Date(log.created_at).toLocaleString('vi-VN')}
                              </span>
                            </div>
                            <div className="text-[13px] text-[#1E293B] leading-relaxed">{log.content}</div>
                            {log.next_follow_up_at && (
                              <div className="text-[11.5px] font-semibold text-[#B91C1C] inline-flex items-center gap-1">
                                <CalendarClock className="w-3.5 h-3.5" /> Hẹn chăm sóc lại: {log.next_follow_up_at}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: PROFILE, TAGS, ASSIGNEE & NOTES */}
              {drawerTab === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-4 text-[13px]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Họ tên khách hàng *</label>
                      <input
                        required
                        value={profileForm.fullName}
                        onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                        className="w-full px-3 py-2"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Số điện thoại *</label>
                      <input
                        required
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full px-3 py-2 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Email</label>
                      <input
                        type="email"
                        value={profileForm.email}
                        onChange={(e) => setProfileForm((f) => ({ ...f, email: e.target.value }))}
                        className="w-full px-3 py-2"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Trạng thái CSKH</label>
                      <select
                        value={profileForm.careStatus}
                        onChange={(e) =>
                          setProfileForm((f) => ({ ...f, careStatus: e.target.value as CustomerCareStatus }))
                        }
                        className="w-full px-3 py-2"
                      >
                        {(Object.keys(CARE_STATUS_META) as CustomerCareStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {CARE_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Nhân sự phụ trách CSKH</label>
                      <select
                        value={profileForm.assignedToUserId}
                        onChange={(e) => setProfileForm((f) => ({ ...f, assignedToUserId: e.target.value }))}
                        className="w-full px-3 py-2"
                      >
                        <option value="">Chưa phân công</option>
                        {staffOptions.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} ({st.role})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[#334155] block">Ngày hẹn gọi lại</label>
                      <input
                        type="date"
                        value={profileForm.nextFollowUpAt}
                        onChange={(e) => setProfileForm((f) => ({ ...f, nextFollowUpAt: e.target.value }))}
                        className="w-full px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold text-[#334155] block">Nhãn phân nhóm (Tags)</label>
                    <input
                      value={profileForm.tags}
                      onChange={(e) => setProfileForm((f) => ({ ...f, tags: e.target.value }))}
                      placeholder="VD: Khách VIP, Fan Acoustic, Đi theo nhóm"
                      className="w-full px-3 py-2"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {QUICK_TAGS.map((tg) => (
                        <button
                          key={tg}
                          type="button"
                          onClick={() => toggleQuickTag(tg, 'profile')}
                          className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[11.5px] font-semibold text-[#334155] hover:border-[#0071E3] hover:text-[#0071E3] cursor-pointer"
                        >
                          + {tg}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] flex items-center gap-1.5">
                      <StickyNote className="w-3.5 h-3.5 text-[#0071E3]" /> Ghi chú sở thích / lưu ý khách hàng
                    </label>
                    <textarea
                      rows={4}
                      value={profileForm.careNotes}
                      onChange={(e) => setProfileForm((f) => ({ ...f, careNotes: e.target.value }))}
                      placeholder="VD: Khách hay đi cuối tuần cùng gia đình 4 người, thích ngồi khu A1 không bị che cây..."
                      className="w-full px-3 py-2"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="apple-btn-primary px-5 py-2.5 text-[13px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" /> {savingProfile ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
                    </button>
                  </div>
                </form>
              )}
            </div>
            </div>
          </div>
        </AdminModalPortal>
      )}

      {/* =================================================================== */}
      {/* CREATE CUSTOMER MODAL (Full-Size iOS Bottom Sheet on Mobile)        */}
      {/* =================================================================== */}
      {createOpen && (
        <AdminModalPortal onClose={() => setCreateOpen(false)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setCreateOpen(false)}
            />
            <form
              onSubmit={handleCreateCustomer}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16.5px] font-bold text-[#0F172A]">Thêm hồ sơ khách hàng mới</h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-3.5 text-[13px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Họ tên khách hàng *</label>
                    <input
                      required
                      value={createForm.fullName}
                      onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="Nguyễn Văn A"
                      className="w-full px-3 py-2"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Số điện thoại *</label>
                    <input
                      required
                      value={createForm.phone}
                      onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="09xxxxxxxx"
                      className="w-full px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Email</label>
                    <input
                      type="email"
                      value={createForm.email}
                      onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="email@domain.com"
                      className="w-full px-3 py-2"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Trạng thái CSKH</label>
                    <select
                      value={createForm.careStatus}
                      onChange={(e) => setCreateForm((f) => ({ ...f, careStatus: e.target.value as CustomerCareStatus }))}
                      className="w-full px-3 py-2"
                    >
                      {(Object.keys(CARE_STATUS_META) as CustomerCareStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {CARE_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Phân công CSKH</label>
                    <select
                      value={createForm.assignedToUserId}
                      onChange={(e) => setCreateForm((f) => ({ ...f, assignedToUserId: e.target.value }))}
                      className="w-full px-3 py-2"
                    >
                      <option value="">Mặc định (Tôi phụ trách)</option>
                      {staffOptions.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName} ({st.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Ngày hẹn chăm sóc</label>
                    <input
                      type="date"
                      value={createForm.nextFollowUpAt}
                      onChange={(e) => setCreateForm((f) => ({ ...f, nextFollowUpAt: e.target.value }))}
                      className="w-full px-3 py-2"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Nhãn phân nhóm</label>
                  <input
                    value={createForm.tags}
                    onChange={(e) => setCreateForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="VD: Khách VIP, Fan Acoustic"
                    className="w-full px-3 py-2"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {QUICK_TAGS.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => toggleQuickTag(tg, 'create')}
                        className="px-2.5 py-1 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[11.5px] font-semibold text-[#334155] hover:border-[#0071E3] cursor-pointer"
                      >
                        + {tg}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Ghi chú chăm sóc</label>
                  <textarea
                    rows={2}
                    value={createForm.careNotes}
                    onChange={(e) => setCreateForm((f) => ({ ...f, careNotes: e.target.value }))}
                    placeholder="Ghi chú nhu cầu, show quan tâm..."
                    className="w-full px-3 py-2"
                  />
                </div>
              </div>
              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creatingCustomer}
                  className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer disabled:opacity-50"
                >
                  {creatingCustomer ? 'Đang lưu...' : 'Lưu khách hàng'}
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
