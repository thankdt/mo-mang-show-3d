import { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Edit3,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import { AdminModalPortal } from './AdminModalPortal';
import type {
  AdminUser,
  CommissionPayoutRecord,
  CommissionRuleRecord,
  ShowEvent,
  TicketTier,
  UserRole,
} from '@/types/venue';

const ROLE_META: Record<UserRole, { label: string; pill: string }> = {
  admin: { label: 'Quản trị', pill: 'bg-[#0F172A] text-white' },
  agency: { label: 'Đại lý', pill: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]' },
  sales: { label: 'Kinh doanh', pill: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  ctv: { label: 'CTV', pill: 'bg-[#ECFDF5] text-[#047857] border-[#86EFAC]' },
  checkin: { label: 'Soát vé', pill: 'bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]' },
};

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

type AgentSubTab = 'accounts' | 'rules' | 'payouts';

export function AgentsTab({
  user,
  shows,
  liveTick,
}: {
  user: AdminUser;
  shows: ShowEvent[];
  liveTick: number;
}) {
  const isAdmin = user.role === 'admin';
  const [subTab, setSubTab] = useState<AgentSubTab>('accounts');
  const [agents, setAgents] = useState<AdminUser[]>([]);
  const [rules, setRules] = useState<CommissionRuleRecord[]>([]);
  const [payouts, setPayouts] = useState<CommissionPayoutRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [filterShowId, setFilterShowId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const [createOpen, setCreateOpen] = useState(false);
  const allowedNewRoles: UserRole[] =
    user.role === 'admin'
      ? ['agency', 'sales', 'ctv', 'checkin']
      : user.role === 'agency'
        ? ['sales', 'ctv']
        : user.role === 'sales'
          ? ['ctv']
          : [];

  const [createForm, setCreateForm] = useState({
    username: '',
    password: '',
    fullName: '',
    phone: '',
    email: '',
    role: (allowedNewRoles[0] || 'ctv') as UserRole,
    parentId: String(user.id),
    refCode: '',
    commissionRate: 8,
  });

  const [editingAgent, setEditingAgent] = useState<AdminUser | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    refCode: '',
    commissionRate: 10,
    parentId: '',
    password: '',
    active: true,
  });

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleForm, setRuleForm] = useState({
    name: '',
    showId: 'ALL',
    targetRole: 'agency' as 'all' | 'agency' | 'sales' | 'ctv',
    targetUserId: '',
    tier: 'ALL' as 'ALL' | TicketTier,
    validFrom: '',
    validTo: '',
    ratePercent: 15,
    priority: 10,
    notes: '',
    active: true,
  });

  const [simForm, setSimForm] = useState({
    userId: '',
    showId: shows[0]?.id || '',
    tier: 'VVIP' as TicketTier,
    date: new Date().toISOString().slice(0, 10),
    ticketPrice: 1000000,
  });
  const [simResult, setSimResult] = useState<Awaited<ReturnType<typeof adminApi.simulateCommission>> | null>(null);

  const [payoutAgent, setPayoutAgent] = useState<AdminUser | null>(null);
  const [payoutForm, setPayoutForm] = useState({
    amount: 0,
    periodLabel: `Kỳ tháng ${new Date().getMonth() + 1}/${new Date().getFullYear()}`,
    referenceCode: '',
    notes: '',
  });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3800);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const [aRes, rRes, pRes] = await Promise.all([
      adminApi.getAgents({
        showId: filterShowId,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
      adminApi.getCommissionRules(),
      adminApi.getPayouts(),
    ]);
    if (aRes.ok) {
      setAgents(aRes.agents);
      setSimForm((prev) => {
        if (prev.userId) return prev;
        const firstSeller = aRes.agents.find((x) => x.role === 'ctv' || x.role === 'sales' || x.role === 'agency');
        return { ...prev, userId: firstSeller ? String(firstSeller.id) : '' };
      });
    }
    if (rRes.ok) setRules(rRes.rules);
    if (pRes.ok) setPayouts(pRes.history);
    setLoading(false);
  }, [filterShowId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const copyRefLink = (refCode: string) => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(refCode)}`;
    void navigator.clipboard?.writeText(url);
    flash(`Đã sao chép link: ${url}`);
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApi.createAgent({
      username: createForm.username,
      password: createForm.password,
      fullName: createForm.fullName,
      phone: createForm.phone,
      email: createForm.email,
      role: createForm.role,
      parentId: createForm.parentId ? Number(createForm.parentId) : user.id,
      refCode: createForm.refCode || undefined,
      commissionRate: Number(createForm.commissionRate),
    });
    if (res.ok) {
      flash(`Đã tạo tài khoản ${res.agent?.username} (${res.agent?.refCode}).`);
      setCreateOpen(false);
      setCreateForm((f) => ({ ...f, username: '', password: '', fullName: '', phone: '', email: '', refCode: '' }));
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const openEditAgent = (ag: AdminUser) => {
    setEditingAgent(ag);
    setEditForm({
      fullName: ag.fullName,
      phone: ag.phone || '',
      email: ag.email || '',
      refCode: ag.refCode,
      commissionRate: ag.commissionRate,
      parentId: ag.parentId != null ? String(ag.parentId) : '',
      password: '',
      active: ag.active,
    });
  };

  const handleSaveEditAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAgent) return;
    const res = await adminApi.updateAgent(editingAgent.id, {
      fullName: editForm.fullName.trim(),
      phone: editForm.phone.trim(),
      email: editForm.email.trim(),
      refCode: editForm.refCode.trim().toUpperCase(),
      commissionRate: Number(editForm.commissionRate),
      parentId: editForm.parentId ? Number(editForm.parentId) : null,
      password: editForm.password.trim() || undefined,
      active: editForm.active,
    });
    if (res.ok) {
      flash(`Đã lưu cập nhật tài khoản ${editingAgent.username}.`);
      setEditingAgent(null);
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const openCreateRule = () => {
    setEditingRuleId(null);
    setRuleForm({
      name: '',
      showId: 'ALL',
      targetRole: 'agency',
      targetUserId: '',
      tier: 'ALL',
      validFrom: '',
      validTo: '',
      ratePercent: 15,
      priority: 10,
      notes: '',
      active: true,
    });
    setRuleModalOpen(true);
  };

  const openEditRule = (r: CommissionRuleRecord) => {
    setEditingRuleId(r.id);
    setRuleForm({
      name: r.name,
      showId: r.showId || 'ALL',
      targetRole: r.targetRole || 'all',
      targetUserId: r.targetUserId != null ? String(r.targetUserId) : '',
      tier: r.tier || 'ALL',
      validFrom: r.validFrom || '',
      validTo: r.validTo || '',
      ratePercent: r.ratePercent,
      priority: r.priority,
      notes: r.notes || '',
      active: r.active,
    });
    setRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: ruleForm.name.trim(),
      showId: ruleForm.showId || 'ALL',
      targetRole: ruleForm.targetUserId ? 'all' : ruleForm.targetRole || 'all',
      targetUserId: ruleForm.targetUserId ? Number(ruleForm.targetUserId) : null,
      tier: ruleForm.tier || 'ALL',
      validFrom: ruleForm.validFrom || null,
      validTo: ruleForm.validTo || null,
      ratePercent: Number(ruleForm.ratePercent),
      priority: Number(ruleForm.priority) || 0,
      notes: ruleForm.notes.trim(),
      active: ruleForm.active,
    };
    const res = editingRuleId
      ? await adminApi.updateCommissionRule(editingRuleId, payload)
      : await adminApi.createCommissionRule(payload);
    if (res.ok) {
      flash(editingRuleId ? 'Đã cập nhật chính sách chiết khấu.' : 'Đã thêm chính sách chiết khấu mới.');
      setRuleModalOpen(false);
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const handleRunSimulator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simForm.userId) return;
    const res = await adminApi.simulateCommission({
      userId: Number(simForm.userId),
      showId: simForm.showId || shows[0]?.id || '',
      tier: simForm.tier,
      date: simForm.date,
      ticketPrice: Number(simForm.ticketPrice) || 1000000,
    });
    if (res.ok) setSimResult(res);
    else flash(`Lỗi mô phỏng: ${res.error}`);
  };

  const openPayoutModal = (ag: AdminUser) => {
    setPayoutAgent(ag);
    setPayoutForm({
      amount: Math.max(0, Math.round(ag.balanceDue ?? 0)),
      periodLabel: `Kỳ tháng ${new Date().getMonth() + 1}/${new Date().getFullYear()}`,
      referenceCode: '',
      notes: '',
    });
  };

  const handleCreatePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutAgent) return;
    const res = await adminApi.createPayout({
      userId: payoutAgent.id,
      amount: Number(payoutForm.amount),
      periodLabel: payoutForm.periodLabel.trim(),
      referenceCode: payoutForm.referenceCode.trim(),
      notes: payoutForm.notes.trim(),
    });
    if (res.ok) {
      flash(`Đã ghi nhận quyết toán ${fmtVnd(Number(payoutForm.amount))} cho ${payoutAgent.fullName}.`);
      setPayoutAgent(null);
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const myRefUrl = `${window.location.origin}/?ref=${encodeURIComponent(user.refCode || user.username.toUpperCase())}`;
  const showNameMap = new Map(shows.map((s) => [s.id, `${s.artist} (${s.dateLabel})`]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Đại lý &amp; Chiết khấu</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Quản lý cây phân tầng đại lý, chính sách % theo suất diễn/ngày và sổ quyết toán hoa hồng đa tầng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="apple-btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-[#334155] ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            Làm mới
          </button>
          {subTab === 'accounts' && allowedNewRoles.length > 0 && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" strokeWidth={2} /> Thêm tài khoản
            </button>
          )}
          {subTab === 'rules' && isAdmin && (
            <button
              type="button"
              onClick={openCreateRule}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} /> Thêm chính sách %
            </button>
          )}
        </div>
      </div>

      {/* Apple Segmented Sub-Tabs (Compact crisp labels on Mobile, full on Desktop) */}
      <div className="apple-segmented">
        {(
          [
            ['accounts', `Đại lý (${agents.length})`, `Tài khoản & Cây phân tầng (${agents.length})`],
            ['rules', `Chính sách % (${rules.length})`, `Chính sách % theo Show / Ngày (${rules.length})`],
            ['payouts', `Quyết toán (${payouts.length})`, `Đối soát & Quyết toán (${payouts.length})`],
          ] as const
        ).map(([id, shortLabel, fullLabel]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`apple-segment ${subTab === id ? 'apple-segment-active' : ''}`}
          >
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{fullLabel}</span>
          </button>
        ))}
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* SUB-TAB 1: ACCOUNTS */}
      {subTab === 'accounts' && (
        <div className="space-y-4">
          <div className="apple-card p-5 bg-gradient-to-r from-[#F8FAFC] to-white flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="text-[12.5px] font-semibold text-[#475569] flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-[#0071E3]" /> Liên kết giới thiệu cá nhân ({ROLE_META[user.role].label} • Mặc định{' '}
                {user.commissionRate}%)
              </div>
              <div className="font-mono text-[13.5px] font-bold text-[#0F172A] truncate">{myRefUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => copyRefLink(user.refCode || user.username.toUpperCase())}
              className="apple-btn-secondary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Copy className="w-4 h-4 text-[#334155]" /> Sao chép liên kết
            </button>
          </div>

          {/* Filter Strip */}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 text-[13px]">
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-[13px]"
            >
              <option value="ALL">Doanh số: Tất cả suất diễn</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} — {s.dateLabel}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Từ ngày"
                className="w-full sm:w-auto px-2.5 sm:px-3 py-2 text-[13px]"
              />
              <span className="hidden sm:inline text-[#475569] font-medium text-[13px]">đến</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="Đến ngày"
                className="w-full sm:w-auto px-2.5 sm:px-3 py-2 text-[13px]"
              />
            </div>
            {(filterShowId !== 'ALL' || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFilterShowId('ALL');
                  setFromDate('');
                  setToDate('');
                }}
                className="text-[13px] font-semibold text-[#0071E3] hover:underline cursor-pointer text-left"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>

          <div className="apple-card overflow-hidden">
            {/* Mobile Partner Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {agents.map((ag) => (
                <div key={ag.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[14px] text-[#0F172A] truncate">{ag.fullName}</div>
                      <div className="text-[12px] text-[#475569] truncate">
                        @{ag.username} {ag.phone ? `• ${ag.phone}` : ''}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border border-black/10 ${ROLE_META[ag.role].pill}`}>
                          {ROLE_META[ag.role].label} ({ag.commissionRate}%)
                        </span>
                        <span className="font-mono text-[11.5px] font-bold text-[#0F172A] bg-[#F1F5F9] px-2 py-0.5 rounded">
                          {ag.refCode}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-[14px] text-[#0F172A] tabular-nums">{fmtVnd(ag.revenue ?? 0)}</div>
                      <div className="text-[11px] text-[#475569] tabular-nums">{ag.ticketsSold ?? 0} vé</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-[12px]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">Hoa hồng tổng</div>
                      <div className="font-bold text-[#047857] tabular-nums">{fmtVnd(ag.commission ?? 0)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[#64748B]">Còn phải trả</div>
                      <div className="font-bold text-[#B45309] tabular-nums">{fmtVnd(ag.balanceDue ?? 0)}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyRefLink(ag.refCode || ag.username)}
                      className="apple-btn-secondary flex-1 py-2 text-[12px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Link Ref
                    </button>
                    {isAdmin && (ag.balanceDue ?? 0) > 0 && ag.role !== 'admin' && ag.role !== 'checkin' && (
                      <button
                        type="button"
                        onClick={() => openPayoutModal(ag)}
                        className="apple-btn-primary px-3 py-2 text-[12px] cursor-pointer"
                      >
                        Quyết toán
                      </button>
                    )}
                    {(isAdmin || (user.role === 'agency' && ag.id !== user.id)) && (
                      <button
                        type="button"
                        onClick={() => openEditAgent(ag)}
                        className="apple-btn-secondary px-3 py-2 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Sửa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-3.5 py-3">Tài khoản</th>
                    <th className="px-3 py-3">Vai trò</th>
                    <th className="px-3 py-3">Mã Ref</th>
                    <th className="px-2.5 py-3 text-right">Vé</th>
                    <th className="px-3 py-3 text-right">Doanh số</th>
                    <th className="px-3 py-3 text-right">Hoa hồng (TT / ĐL)</th>
                    <th className="px-3 py-3 text-right">Còn phải trả</th>
                    <th className="px-3.5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {agents.map((ag) => (
                    <tr key={ag.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-[#0F172A] truncate max-w-[165px]" title={ag.fullName}>
                          {ag.fullName}
                        </div>
                        <div className="text-[11.5px] font-medium text-[#475569] truncate max-w-[165px]">
                          @{ag.username} {ag.phone ? `• ${ag.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border border-black/10 ${ROLE_META[ag.role].pill}`}>
                          {ROLE_META[ag.role].label} ({ag.commissionRate}%)
                        </span>
                        {ag.parentName && (
                          <div className="text-[11px] font-medium text-[#475569] mt-1 truncate max-w-[150px]">
                            Thuộc: {ag.parentName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-mono text-[12px] font-bold text-[#0F172A]">{ag.refCode}</span>
                          {ag.role !== 'checkin' && (
                            <button
                              type="button"
                              onClick={() => copyRefLink(ag.refCode)}
                              className="p-1 rounded-md text-[#475569] hover:text-[#0071E3] hover:bg-[#EFF6FF] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-right font-bold text-[#0F172A] whitespace-nowrap">
                        {ag.ticketsSold ?? 0}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-[#0F172A] whitespace-nowrap">
                        {fmtVnd(ag.revenue ?? 0)}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="text-[#047857] font-bold">{fmtVnd(ag.commission ?? 0)}</div>
                        <div className="text-[11px] font-medium text-[#475569]">
                          TT {fmtVnd(ag.directCommission ?? 0)} • ĐL{' '}
                          <span className="text-[#4338CA]">{fmtVnd(ag.overrideCommission ?? 0)}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="font-bold text-[#0F172A]">{fmtVnd(ag.balanceDue ?? 0)}</div>
                        {(ag.paidOut ?? 0) > 0 && (
                          <div className="text-[11px] font-medium text-[#475569]">Đã chi {fmtVnd(ag.paidOut ?? 0)}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(isAdmin || (user.role === 'agency' && ag.parentId === user.id)) && ag.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => openEditAgent(ag)}
                              className="p-1.5 rounded-lg text-[#334155] hover:text-[#0071E3] hover:bg-[#EFF6FF] cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={2} />
                            </button>
                          )}
                          {isAdmin && ag.id !== user.id && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateAgent(ag.id, { active: !ag.active });
                                void load();
                              }}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                ag.active
                                  ? 'text-[#047857] hover:bg-[#ECFDF5]'
                                  : 'text-[#DC2626] hover:bg-[#FEF2F2]'
                              }`}
                              title={ag.active ? 'Đang hoạt động — bấm để khóa' : 'Đang khóa — bấm để mở'}
                            >
                              {ag.active ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: COMMISSION RULES + SIMULATOR */}
      {subTab === 'rules' && (
        <div className="space-y-5">
          <div className="apple-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
              <div className="text-[15px] sm:text-[15.5px] font-bold text-[#0F172A]">Chính sách % chiết khấu động</div>
              <span className="text-[11.5px] sm:text-[12px] font-semibold text-[#475569]">
                Ưu tiên: Cá nhân → Vai trò • Show cụ thể → Tất cả • Hạng ghế → Tất cả
              </span>
            </div>

            {/* Mobile Commission Rule Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {rules.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                  Chưa có chính sách riêng. Hệ thống đang áp dụng mức % mặc định của từng tài khoản.
                </div>
              ) : (
                rules.map((r) => (
                  <div key={r.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[14px] text-[#0F172A] leading-snug">{r.name}</div>
                        {r.notes && <div className="text-[12px] text-[#475569] mt-0.5">{r.notes}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[17px] font-bold text-[#0066CC] tabular-nums">{r.ratePercent}%</div>
                        <div className="text-[11px] font-medium text-[#64748B]">Ưu tiên {r.priority}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      {r.targetUserName ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] font-semibold">
                          <User className="w-3 h-3 text-[#475569]" /> {r.targetUserName}
                        </span>
                      ) : r.targetRole && r.targetRole !== 'all' ? (
                        <span className={`px-2 py-0.5 rounded-full font-semibold border border-black/10 ${ROLE_META[r.targetRole].pill}`}>
                          Nhóm {ROLE_META[r.targetRole].label}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] font-semibold">Tất cả đối tác</span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-semibold">
                        {r.showId && r.showId !== 'ALL' ? showNameMap.get(r.showId) || r.showId : 'Mọi show'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] font-semibold">
                        {r.tier && r.tier !== 'ALL' ? `Hạng ${r.tier}` : 'Mọi hạng'}
                      </span>
                    </div>

                    <div className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                      Hiệu lực: {r.validFrom || 'Mọi lúc'} → {r.validTo || 'Không giới hạn'}
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateCommissionRule(r.id, { active: !r.active });
                            void load();
                          }}
                          className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-[10px] text-[12px] font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            r.active
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                              : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${r.active ? 'bg-[#10B981]' : 'bg-[#64748B]'}`} />
                          {r.active ? 'Đang hiệu lực' : 'Đã tắt'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditRule(r)}
                          className="apple-btn-secondary min-h-[38px] px-3 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Sửa
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Xóa chính sách "${r.name}"?`)) return;
                            await adminApi.deleteCommissionRule(r.id);
                            void load();
                          }}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-[10px] bg-[#FEF2F2] border border-[#FCA5A5] text-[#DC2626] cursor-pointer"
                          aria-label="Xóa chính sách"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13.5px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-5 py-3">Chính sách</th>
                    <th className="px-4 py-3">Đối tượng</th>
                    <th className="px-4 py-3">Show &amp; Hạng vé</th>
                    <th className="px-4 py-3">Hiệu lực</th>
                    <th className="px-4 py-3 text-right">Mức %</th>
                    <th className="px-4 py-3 text-center">Trạng thái</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {rules.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="p-10 text-center text-[#475569] font-medium">
                        Chưa có chính sách riêng. Hệ thống đang áp dụng mức % mặc định của từng tài khoản.
                      </td>
                    </tr>
                  ) : (
                    rules.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-[#0F172A]">{r.name}</div>
                          {r.notes && <div className="text-[12px] font-medium text-[#475569]">{r.notes}</div>}
                        </td>
                        <td className="px-4 py-3.5">
                          {r.targetUserName ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] text-[#0F172A] text-[12px] font-semibold">
                              <User className="w-3.5 h-3.5 text-[#475569]" /> {r.targetUserName} ({r.targetUserRef})
                            </span>
                          ) : r.targetRole && r.targetRole !== 'all' ? (
                            <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold border border-black/10 ${ROLE_META[r.targetRole].pill}`}>
                              Nhóm {ROLE_META[r.targetRole].label}
                            </span>
                          ) : (
                            <span className="text-[#334155] font-medium">Tất cả đối tác</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-[#0F172A] font-semibold">
                            {r.showId && r.showId !== 'ALL' ? showNameMap.get(r.showId) || r.showId : 'Tất cả suất diễn'}
                          </div>
                          <div className="text-[12px] font-medium text-[#475569]">
                            {r.tier && r.tier !== 'ALL' ? `Hạng ${r.tier}` : 'Mọi hạng ghế'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[12.5px] font-medium text-[#334155] tabular-nums">
                          {r.validFrom || 'Mọi lúc'} → {r.validTo || 'Không giới hạn'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="text-[16px] font-bold text-[#0066CC] tabular-nums">{r.ratePercent}%</div>
                          <div className="text-[11.5px] font-medium text-[#475569]">Ưu tiên {r.priority}</div>
                        </td>
                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateCommissionRule(r.id, { active: !r.active });
                                void load();
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border cursor-pointer ${
                                r.active
                                  ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                                  : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${r.active ? 'bg-[#10B981]' : 'bg-[#64748B]'}`} />
                              {r.active ? 'Hiệu lực' : 'Tắt'}
                            </button>
                          ) : (
                            <span className="text-[12.5px] font-semibold text-[#047857]">{r.active ? 'Hiệu lực' : 'Tắt'}</span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditRule(r)}
                                className="p-1.5 rounded-lg text-[#334155] hover:text-[#0071E3] hover:bg-[#EFF6FF] cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Xóa chính sách "${r.name}"?`)) return;
                                  await adminApi.deleteCommissionRule(r.id);
                                  void load();
                                }}
                                className="p-1.5 rounded-lg text-[#334155] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={2} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Commission Simulator — Properly Labeled 12-Col Grid */}
          <div className="apple-card overflow-hidden">
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1]">
              <div className="text-[15.5px] font-bold text-[#0F172A]">Tính thử chiết khấu &amp; Override Đại lý</div>
              <div className="text-[12.5px] text-[#475569] mt-0.5">
                Kiểm tra ngay mức hoa hồng thực tế sẽ áp dụng cho một đơn hàng theo người bán, suất diễn, hạng ghế và ngày.
              </div>
            </div>
            <div className="p-5 space-y-4">
              <form onSubmit={handleRunSimulator} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-3 space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Người bán</label>
                  <select
                    value={simForm.userId}
                    onChange={(e) => setSimForm((f) => ({ ...f, userId: e.target.value }))}
                    className="w-full px-3 py-2"
                  >
                    <option value="">Chọn người bán...</option>
                    {agents
                      .filter((a) => a.role !== 'checkin')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({ROLE_META[a.role].label})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="lg:col-span-3 space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Suất diễn</label>
                  <select
                    value={simForm.showId}
                    onChange={(e) => setSimForm((f) => ({ ...f, showId: e.target.value }))}
                    className="w-full px-3 py-2"
                  >
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.artist} ({s.dateLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Hạng vé</label>
                  <select
                    value={simForm.tier}
                    onChange={(e) => setSimForm((f) => ({ ...f, tier: e.target.value as TicketTier }))}
                    className="w-full px-3 py-2"
                  >
                    <option value="VVIP">Hạng VVIP</option>
                    <option value="VIP">Hạng VIP</option>
                    <option value="Standard">Hạng Standard</option>
                    <option value="Economy">Hạng Economy</option>
                  </select>
                </div>
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Ngày đặt</label>
                  <input
                    type="date"
                    value={simForm.date}
                    onChange={(e) => setSimForm((f) => ({ ...f, date: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Giá trị đơn (VNĐ)</label>
                  <input
                    type="number"
                    min={10000}
                    step={50000}
                    value={simForm.ticketPrice}
                    onChange={(e) => setSimForm((f) => ({ ...f, ticketPrice: Number(e.target.value) }))}
                    placeholder="Giá trị đơn"
                    className="w-full px-3 py-2 tabular-nums font-semibold"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-12 flex justify-end pt-1">
                  <button type="submit" className="apple-btn-primary px-6 py-2.5 text-[13.5px] cursor-pointer">
                    Tính thử chiết khấu
                  </button>
                </div>
              </form>

              {simResult?.ok && simResult.simulation && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2">
                  <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] space-y-1">
                    <div className="text-[12px] font-semibold text-[#065F46]">
                      Người bán trực tiếp ({simResult.simulation.userName})
                    </div>
                    <div className="text-[20px] font-bold text-[#047857] tabular-nums">
                      {simResult.simulation.sellerRate}% = {fmtVnd(simResult.simulation.sellerAmount)}
                    </div>
                    <div className="text-[12px] font-medium text-[#065F46]">{simResult.simulation.sellerRuleName}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] space-y-1">
                    <div className="text-[12px] font-semibold text-[#3730A3]">
                      Override Đại lý {simResult.simulation.agencyName ? `(${simResult.simulation.agencyName})` : ''}
                    </div>
                    <div className="text-[20px] font-bold text-[#4338CA] tabular-nums">
                      {simResult.simulation.agencyOverrideRate}% = {fmtVnd(simResult.simulation.agencyOverrideAmount)}
                    </div>
                    <div className="text-[12px] font-medium text-[#3730A3]">
                      {simResult.simulation.agencyTotalRate != null
                        ? `ĐL ${simResult.simulation.agencyTotalRate}% − NV/CTV ${simResult.simulation.sellerRate}%`
                        : 'Không có đại lý cấp trên'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] space-y-1">
                    <div className="text-[12px] font-semibold text-[#334155]">Tổng chi hoa hồng &amp; Thực thu</div>
                    <div className="text-[20px] font-bold text-[#0F172A] tabular-nums">
                      {fmtVnd(simResult.simulation.totalCommissionAmount)}
                    </div>
                    <div className="text-[12px] font-semibold text-[#334155] tabular-nums">
                      Show thực thu: <strong className="text-[#047857]">{fmtVnd(simForm.ticketPrice - simResult.simulation.totalCommissionAmount)}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PAYOUTS */}
      {subTab === 'payouts' && (
        <div className="space-y-5">
          <div className="apple-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] text-[15px] sm:text-[15.5px] font-bold text-[#0F172A]">
              Công nợ hoa hồng theo tài khoản
            </div>

            {/* Mobile Payout Balance Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {agents
                .filter((a) => a.role !== 'checkin')
                .map((ag) => (
                  <div key={ag.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[14px] text-[#0F172A] truncate">{ag.fullName}</div>
                        <div className="text-[12px] font-medium text-[#475569]">
                          {ROLE_META[ag.role].label} • {ag.refCode}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[11px] text-[#64748B]">Còn phải trả</div>
                        <div className="font-bold text-[14.5px] text-[#B45309]">{fmtVnd(ag.balanceDue ?? 0)}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-[11.5px] tabular-nums">
                      <div>
                        <div className="text-[#64748B]">TT / ĐL</div>
                        <div className="font-bold text-[#047857]">{fmtVnd(ag.directCommission ?? 0)}</div>
                        {(ag.overrideCommission ?? 0) > 0 && (
                          <div className="text-[10.5px] text-[#4338CA] font-semibold">+{fmtVnd(ag.overrideCommission ?? 0)}</div>
                        )}
                      </div>
                      <div>
                        <div className="text-[#64748B]">Tổng HH</div>
                        <div className="font-bold text-[#0F172A]">{fmtVnd(ag.commission ?? 0)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[#64748B]">Đã chi</div>
                        <div className="font-semibold text-[#475569]">{fmtVnd(ag.paidOut ?? 0)}</div>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openPayoutModal(ag)}
                        className={`w-full min-h-[40px] py-2 text-[12.5px] cursor-pointer ${
                          (ag.balanceDue ?? 0) > 0 ? 'apple-btn-primary' : 'apple-btn-secondary'
                        }`}
                      >
                        {(ag.balanceDue ?? 0) > 0 ? 'Lập phiếu quyết toán' : 'Ghi nhận phiếu chi'}
                      </button>
                    )}
                  </div>
                ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13.5px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-5 py-3">Đối tác</th>
                    <th className="px-4 py-3 text-right">HH Trực tiếp</th>
                    <th className="px-4 py-3 text-right">HH Override</th>
                    <th className="px-4 py-3 text-right">Tổng kiếm được</th>
                    <th className="px-4 py-3 text-right">Đã quyết toán</th>
                    <th className="px-4 py-3 text-right">Còn phải trả</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {agents
                    .filter((a) => a.role !== 'checkin')
                    .map((ag) => (
                      <tr key={ag.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-[#0F172A]">{ag.fullName}</div>
                          <div className="text-[12px] font-medium text-[#475569]">
                            {ROLE_META[ag.role].label} • {ag.refCode}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#047857]">{fmtVnd(ag.directCommission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#4338CA]">{fmtVnd(ag.overrideCommission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#0F172A]">{fmtVnd(ag.commission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#475569]">{fmtVnd(ag.paidOut ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#B45309]">{fmtVnd(ag.balanceDue ?? 0)}</td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openPayoutModal(ag)}
                              className="apple-btn-secondary px-3 py-1.5 text-[12.5px] cursor-pointer"
                            >
                              Quyết toán
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="apple-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] text-[15px] sm:text-[15.5px] font-bold text-[#0F172A]">
              Lịch sử phiếu chi ({payouts.length})
            </div>

            {/* Mobile Payout History Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {payouts.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
                  Chưa có phiếu quyết toán hoa hồng nào.
                </div>
              ) : (
                payouts.map((p) => (
                  <div key={p.id} className="p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[14px] text-[#0F172A] truncate">{p.userName}</div>
                        <div className="text-[11.5px] font-mono text-[#475569]">{p.userRef} • {p.periodLabel || '—'}</div>
                      </div>
                      <div className="font-bold text-[14.5px] text-[#047857] tabular-nums shrink-0">{fmtVnd(p.amount)}</div>
                    </div>
                    <div className="flex items-center justify-between text-[11.5px] text-[#64748B]">
                      <span className="font-mono font-semibold text-[#334155]">GD: {p.referenceCode || '—'}</span>
                      <span>{new Date(p.paidAt).toLocaleString('vi-VN')}</span>
                    </div>
                    {p.notes && <div className="text-[12px] text-[#475569]">{p.notes}</div>}
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13.5px] text-left">
                <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                  <tr>
                    <th className="px-5 py-2.5">Thời gian</th>
                    <th className="px-4 py-2.5">Người nhận</th>
                    <th className="px-4 py-2.5">Kỳ đối soát</th>
                    <th className="px-4 py-2.5 text-right">Số tiền</th>
                    <th className="px-4 py-2.5">Mã giao dịch</th>
                    <th className="px-5 py-2.5">Người duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {payouts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#475569] font-medium">
                        Chưa có phiếu quyết toán hoa hồng nào.
                      </td>
                    </tr>
                  ) : (
                    payouts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3 text-[#475569] font-medium">{new Date(p.paidAt).toLocaleString('vi-VN')}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#0F172A]">{p.userName}</div>
                          <div className="text-[11.5px] font-mono text-[#475569]">{p.userRef}</div>
                        </td>
                        <td className="px-4 py-3 text-[#334155] font-medium">{p.periodLabel || '—'}</td>
                        <td className="px-4 py-3 text-right font-bold text-[#047857]">{fmtVnd(p.amount)}</td>
                        <td className="px-4 py-3 text-[#334155]">
                          <span className="font-mono font-semibold text-[12.5px]">{p.referenceCode || '—'}</span>
                          {p.notes && <div className="text-[11.5px] text-[#475569]">{p.notes}</div>}
                        </td>
                        <td className="px-5 py-3 text-[#475569] font-medium">{p.paidByName || 'Admin'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE ACCOUNT — Full-Size iOS Bottom Sheet */}
      {createOpen && (
        <AdminModalPortal onClose={() => setCreateOpen(false)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setCreateOpen(false)}
            />
            <form
              onSubmit={handleCreateAgent}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16px] font-bold text-[#0F172A]">Thêm tài khoản đối tác / nhân sự</h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[13px]">
                <input
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="Họ tên / Tên đại lý *"
                  className="px-3 py-2"
                />
                <input
                  required
                  value={createForm.username}
                  onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder="Tên đăng nhập *"
                  className="px-3 py-2"
                />
                <input
                  required
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Mật khẩu *"
                  className="px-3 py-2"
                />
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value as UserRole }))}
                  className="px-3 py-2"
                >
                  {allowedNewRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
                <input
                  value={createForm.phone}
                  onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Số điện thoại"
                  className="px-3 py-2"
                />
                <input
                  value={createForm.refCode}
                  onChange={(e) => setCreateForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
                  placeholder="Mã Ref (VD: CTV-NAM)"
                  className="px-3 py-2 font-mono"
                />
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">% Hoa hồng mặc định</label>
                  <input
                    type="number"
                    min={0}
                    max={isAdmin ? 50 : user.commissionRate}
                    step={0.5}
                    value={createForm.commissionRate}
                    onChange={(e) => setCreateForm((f) => ({ ...f, commissionRate: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums"
                  />
                </div>
                {isAdmin && (createForm.role === 'sales' || createForm.role === 'ctv') && (
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Trực thuộc cấp trên</label>
                    <select
                      value={createForm.parentId}
                      onChange={(e) => setCreateForm((f) => ({ ...f, parentId: e.target.value }))}
                      className="w-full px-3 py-2"
                    >
                      <option value={user.id}>Trực thuộc Admin</option>
                      {agents
                        .filter((a) =>
                          createForm.role === 'sales' ? a.role === 'agency' : a.role === 'agency' || a.role === 'sales'
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.fullName} ({ROLE_META[a.role].label})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer">
                  Lưu tài khoản
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}

      {/* MODAL 2: EDIT ACCOUNT — Full-Size iOS Bottom Sheet */}
      {editingAgent && (
        <AdminModalPortal onClose={() => setEditingAgent(null)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setEditingAgent(null)}
            />
            <form
              onSubmit={handleSaveEditAgent}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-lg bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16px] font-bold text-[#0F172A]">Chỉnh sửa @{editingAgent.username}</h3>
                <button
                  type="button"
                  onClick={() => setEditingAgent(null)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[13px]">
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Họ tên / Tên đại lý *</label>
                  <input
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Số điện thoại</label>
                  <input
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Email</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Mã Ref</label>
                  <input
                    value={editForm.refCode}
                    onChange={(e) => setEditForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">% Hoa hồng mặc định</label>
                  <input
                    type="number"
                    min={0}
                    max={isAdmin ? 50 : user.commissionRate}
                    step={0.5}
                    value={editForm.commissionRate}
                    onChange={(e) => setEditForm((f) => ({ ...f, commissionRate: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Đặt lại mật khẩu mới</label>
                  <input
                    type="password"
                    value={editForm.password}
                    onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Để trống nếu giữ nguyên"
                    className="w-full px-3 py-2"
                  />
                </div>
                {isAdmin && (editingAgent.role === 'sales' || editingAgent.role === 'ctv') && (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Nhánh quản lý cấp trên</label>
                    <select
                      value={editForm.parentId}
                      onChange={(e) => setEditForm((f) => ({ ...f, parentId: e.target.value }))}
                      className="w-full px-3 py-2"
                    >
                      <option value="">Trực thuộc Admin</option>
                      {agents
                        .filter((a) => a.id !== editingAgent.id && (a.role === 'agency' || a.role === 'sales'))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.fullName} ({ROLE_META[a.role].label})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingAgent(null)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer">
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}

      {/* MODAL 3: COMMISSION RULE — Full-Size iOS Bottom Sheet */}
      {ruleModalOpen && (
        <AdminModalPortal onClose={() => setRuleModalOpen(false)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setRuleModalOpen(false)}
            />
            <form
              onSubmit={handleSaveRule}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16px] font-bold text-[#0F172A]">
                  {editingRuleId ? 'Sửa chính sách chiết khấu' : 'Thêm chính sách % chiết khấu'}
                </h3>
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-3.5 text-[13px]">
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Tên chính sách *</label>
                  <input
                    required
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="VD: Thưởng 15% cho CTV bán vé VVIP dịp lễ"
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Suất diễn</label>
                    <select
                      value={ruleForm.showId}
                      onChange={(e) => setRuleForm((f) => ({ ...f, showId: e.target.value }))}
                      className="w-full px-3 py-2"
                    >
                      <option value="ALL">Tất cả suất diễn</option>
                      {shows.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.artist} — {s.dateLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Hạng ghế</label>
                    <select
                      value={ruleForm.tier}
                      onChange={(e) => setRuleForm((f) => ({ ...f, tier: e.target.value as 'ALL' | TicketTier }))}
                      className="w-full px-3 py-2"
                    >
                      <option value="ALL">Mọi hạng ghế</option>
                      <option value="VVIP">VVIP</option>
                      <option value="VIP">VIP</option>
                      <option value="Standard">Standard</option>
                      <option value="Economy">Economy</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Nhóm vai trò</label>
                    <select
                      value={ruleForm.targetRole}
                      disabled={Boolean(ruleForm.targetUserId)}
                      onChange={(e) =>
                        setRuleForm((f) => ({ ...f, targetRole: e.target.value as 'all' | 'agency' | 'sales' | 'ctv' }))
                      }
                      className="w-full px-3 py-2 disabled:opacity-45"
                    >
                      <option value="all">Mọi cấp</option>
                      <option value="agency">Đại lý</option>
                      <option value="sales">Kinh doanh</option>
                      <option value="ctv">CTV</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Hoặc cá nhân cụ thể</label>
                    <select
                      value={ruleForm.targetUserId}
                      onChange={(e) => setRuleForm((f) => ({ ...f, targetUserId: e.target.value }))}
                      className="w-full px-3 py-2"
                    >
                      <option value="">Không chỉ định</option>
                      {agents
                        .filter((a) => a.role !== 'admin' && a.role !== 'checkin')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.fullName} ({ROLE_META[a.role].label})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Từ ngày</label>
                    <input
                      type="date"
                      value={ruleForm.validFrom}
                      onChange={(e) => setRuleForm((f) => ({ ...f, validFrom: e.target.value }))}
                      className="w-full px-3 py-2"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Đến hết ngày</label>
                    <input
                      type="date"
                      value={ruleForm.validTo}
                      onChange={(e) => setRuleForm((f) => ({ ...f, validTo: e.target.value }))}
                      className="w-full px-3 py-2"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-bold text-[#0F172A] block">% Chiết khấu *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      value={ruleForm.ratePercent}
                      onChange={(e) => setRuleForm((f) => ({ ...f, ratePercent: Number(e.target.value) }))}
                      className="w-full px-3 py-2 tabular-nums font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[#334155] block">Độ ưu tiên</label>
                    <input
                      type="number"
                      value={ruleForm.priority}
                      onChange={(e) => setRuleForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                      className="w-full px-3 py-2 tabular-nums"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Ghi chú nội bộ</label>
                  <input
                    value={ruleForm.notes}
                    onChange={(e) => setRuleForm((f) => ({ ...f, notes: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
              </div>
              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer">
                  {editingRuleId ? 'Lưu cập nhật' : 'Tạo chính sách'}
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}

      {/* MODAL 4: PAYOUT — Full-Size iOS Bottom Sheet */}
      {payoutAgent && (
        <AdminModalPortal onClose={() => setPayoutAgent(null)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setPayoutAgent(null)}
            />
            <form
              onSubmit={handleCreatePayout}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-md bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16px] font-bold text-[#0F172A] truncate">Quyết toán — {payoutAgent.fullName}</h3>
                <button
                  type="button"
                  onClick={() => setPayoutAgent(null)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-3.5 text-[13px]">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex justify-between">
                  <span className="text-[#475569] font-medium">Số dư còn phải trả</span>
                  <span className="font-bold text-[#B45309] tabular-nums">{fmtVnd(payoutAgent.balanceDue ?? 0)}</span>
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Số tiền chi (VNĐ) *</label>
                  <input
                    required
                    type="number"
                    min={1000}
                    step={1000}
                    value={payoutForm.amount}
                    onChange={(e) => setPayoutForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Kỳ đối soát</label>
                  <input
                    value={payoutForm.periodLabel}
                    onChange={(e) => setPayoutForm((f) => ({ ...f, periodLabel: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Mã tham chiếu ngân hàng</label>
                  <input
                    value={payoutForm.referenceCode}
                    onChange={(e) => setPayoutForm((f) => ({ ...f, referenceCode: e.target.value }))}
                    placeholder="VD: FT2612098412"
                    className="w-full px-3 py-2 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#334155] block">Ghi chú</label>
                  <input
                    value={payoutForm.notes}
                    onChange={(e) => setPayoutForm((f) => ({ ...f, notes: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
              </div>
              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPayoutAgent(null)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer">
                  Xác nhận đã chi
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
