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
import type {
  AdminUser,
  CommissionPayoutRecord,
  CommissionRuleRecord,
  ShowEvent,
  TicketTier,
  UserRole,
} from '@/types/venue';

const ROLE_META: Record<UserRole, { label: string; pill: string }> = {
  admin: { label: 'Quản trị', pill: 'bg-[#1D1D1F] text-white' },
  agency: { label: 'Đại lý', pill: 'bg-[#F0EBFF] text-[#5856D6]' },
  sales: { label: 'Kinh doanh', pill: 'bg-[#EAF4FF] text-[#0071E3]' },
  ctv: { label: 'CTV', pill: 'bg-[#EAF8EE] text-[#248A3D]' },
  checkin: { label: 'Soát vé', pill: 'bg-[#FFF4E5] text-[#B25000]' },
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
          <h1 className="text-[24px] font-semibold text-[#1D1D1F]">Đại lý &amp; Chiết khấu</h1>
          <p className="text-[13px] text-[#6E6E73] mt-0.5">
            Quản lý cây phân tầng đại lý, chính sách % theo suất diễn/ngày và sổ quyết toán hoa hồng đa tầng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="apple-btn-secondary px-3 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#6E6E73] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Làm mới
          </button>
          {subTab === 'accounts' && allowedNewRoles.length > 0 && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" strokeWidth={1.75} /> Thêm tài khoản
            </button>
          )}
          {subTab === 'rules' && isAdmin && (
            <button
              type="button"
              onClick={openCreateRule}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2} /> Thêm chính sách %
            </button>
          )}
        </div>
      </div>

      {/* Apple Segmented Sub-Tabs */}
      <div className="apple-segmented">
        {(
          [
            ['accounts', `Tài khoản & Cây phân tầng (${agents.length})`],
            ['rules', `Chính sách % theo Show / Ngày (${rules.length})`],
            ['payouts', `Đối soát & Quyết toán (${payouts.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`apple-segment ${subTab === id ? 'apple-segment-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#1D1D1F] text-white text-[13px] font-medium shadow-md">
          {toast}
        </div>
      )}

      {/* SUB-TAB 1: ACCOUNTS */}
      {subTab === 'accounts' && (
        <div className="space-y-4">
          <div className="apple-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="text-[12px] font-medium text-[#6E6E73] flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" /> Liên kết giới thiệu cá nhân ({ROLE_META[user.role].label} • Mặc định{' '}
                {user.commissionRate}%)
              </div>
              <div className="font-mono text-[13px] font-medium text-[#1D1D1F] truncate">{myRefUrl}</div>
            </div>
            <button
              type="button"
              onClick={() => copyRefLink(user.refCode || user.username.toUpperCase())}
              className="apple-btn-secondary px-3.5 py-2 text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5 text-[#6E6E73]" /> Sao chép liên kết
            </button>
          </div>

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="px-3 py-2 text-[13px]"
            >
              <option value="ALL">Doanh số: Tất cả suất diễn</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} — {s.dateLabel}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-2 text-[12.5px]"
            />
            <span className="text-[#86868B] text-[12.5px]">đến</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-2 text-[12.5px]"
            />
            {(filterShowId !== 'ALL' || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFilterShowId('ALL');
                  setFromDate('');
                  setToDate('');
                }}
                className="text-[12.5px] font-medium text-[#0071E3] hover:underline cursor-pointer"
              >
                Đặt lại
              </button>
            )}
          </div>

          <div className="apple-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
                  <tr>
                    <th className="px-5 py-3">Tài khoản</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Mã Ref</th>
                    <th className="px-3 py-3 text-right">Vé</th>
                    <th className="px-4 py-3 text-right">Doanh số</th>
                    <th className="px-4 py-3 text-right">HH Trực tiếp</th>
                    <th className="px-4 py-3 text-right">HH Override</th>
                    <th className="px-4 py-3 text-right">Còn phải trả</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {agents.map((ag) => (
                    <tr key={ag.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#1D1D1F]">{ag.fullName}</div>
                        <div className="text-[12px] text-[#86868B]">
                          @{ag.username} {ag.phone ? `• ${ag.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${ROLE_META[ag.role].pill}`}>
                          {ROLE_META[ag.role].label} ({ag.commissionRate}%)
                        </span>
                        {ag.parentName && (
                          <div className="text-[11.5px] text-[#86868B] mt-1">Thuộc: {ag.parentName}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-[12.5px] font-medium text-[#1D1D1F]">{ag.refCode}</span>
                          {ag.role !== 'checkin' && (
                            <button
                              type="button"
                              onClick={() => copyRefLink(ag.refCode)}
                              className="p-1 rounded-md text-[#86868B] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-medium text-[#1D1D1F]">{ag.ticketsSold ?? 0}</td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#1D1D1F]">{fmtVnd(ag.revenue ?? 0)}</td>
                      <td className="px-4 py-3.5 text-right text-[#248A3D] font-medium">
                        {fmtVnd(ag.directCommission ?? 0)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-[#5856D6] font-medium">
                        {fmtVnd(ag.overrideCommission ?? 0)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="font-semibold text-[#1D1D1F]">{fmtVnd(ag.balanceDue ?? 0)}</div>
                        {(ag.paidOut ?? 0) > 0 && (
                          <div className="text-[11px] text-[#86868B]">Đã chi {fmtVnd(ag.paidOut ?? 0)}</div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(isAdmin || (user.role === 'agency' && ag.parentId === user.id)) && ag.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => openEditAgent(ag)}
                              className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={1.75} />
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
                                  ? 'text-[#248A3D] hover:bg-[#EAF8EE]'
                                  : 'text-[#D70015] hover:bg-[#FFF2F2]'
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
            <div className="px-5 py-4 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="text-[15px] font-semibold text-[#1D1D1F]">Chính sách % chiết khấu động</div>
              <span className="text-[12px] text-[#86868B]">
                Ưu tiên: Cá nhân → Vai trò • Show cụ thể → Tất cả • Hạng ghế → Tất cả
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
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
                <tbody className="divide-y divide-black/[0.05]">
                  {rules.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="p-10 text-center text-[#86868B]">
                        Chưa có chính sách riêng. Hệ thống đang áp dụng mức % mặc định của từng tài khoản.
                      </td>
                    </tr>
                  ) : (
                    rules.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAFAFB]">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#1D1D1F]">{r.name}</div>
                          {r.notes && <div className="text-[12px] text-[#86868B]">{r.notes}</div>}
                        </td>
                        <td className="px-4 py-3.5">
                          {r.targetUserName ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F2F2F7] text-[#1D1D1F] text-[12px] font-medium">
                              <User className="w-3 h-3 text-[#6E6E73]" /> {r.targetUserName} ({r.targetUserRef})
                            </span>
                          ) : r.targetRole && r.targetRole !== 'all' ? (
                            <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${ROLE_META[r.targetRole].pill}`}>
                              Nhóm {ROLE_META[r.targetRole].label}
                            </span>
                          ) : (
                            <span className="text-[#6E6E73]">Tất cả đối tác</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-[#1D1D1F] font-medium">
                            {r.showId && r.showId !== 'ALL' ? showNameMap.get(r.showId) || r.showId : 'Tất cả suất diễn'}
                          </div>
                          <div className="text-[12px] text-[#86868B]">
                            {r.tier && r.tier !== 'ALL' ? `Hạng ${r.tier}` : 'Mọi hạng ghế'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[12.5px] text-[#515154] tabular-nums">
                          {r.validFrom || 'Mọi lúc'} → {r.validTo || 'Không giới hạn'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="text-[16px] font-semibold text-[#1D1D1F] tabular-nums">{r.ratePercent}%</div>
                          <div className="text-[11px] text-[#86868B]">Ưu tiên {r.priority}</div>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateCommissionRule(r.id, { active: !r.active });
                                void load();
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                                r.active ? 'bg-[#EAF8EE] text-[#248A3D]' : 'bg-[#F2F2F7] text-[#6E6E73]'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${r.active ? 'bg-[#34C759]' : 'bg-[#8E8E93]'}`} />
                              {r.active ? 'Hiệu lực' : 'Tắt'}
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#248A3D]">{r.active ? 'Hiệu lực' : 'Tắt'}</span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditRule(r)}
                                className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Xóa chính sách "${r.name}"?`)) return;
                                  await adminApi.deleteCommissionRule(r.id);
                                  void load();
                                }}
                                className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#D70015] hover:bg-[#FFF2F2] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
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

          {/* Live Commission Simulator */}
          <div className="apple-card p-5 space-y-4">
            <div>
              <div className="text-[15px] font-semibold text-[#1D1D1F]">Tính thử chiết khấu &amp; Override Đại lý</div>
              <div className="text-[12.5px] text-[#6E6E73]">
                Kiểm tra ngay mức hoa hồng thực tế sẽ áp dụng cho một đơn hàng theo người bán, suất diễn, hạng ghế và ngày.
              </div>
            </div>
            <form onSubmit={handleRunSimulator} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <select
                value={simForm.userId}
                onChange={(e) => setSimForm((f) => ({ ...f, userId: e.target.value }))}
                className="px-3 py-2"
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
              <select
                value={simForm.showId}
                onChange={(e) => setSimForm((f) => ({ ...f, showId: e.target.value }))}
                className="px-3 py-2"
              >
                {shows.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.artist} ({s.dateLabel})
                  </option>
                ))}
              </select>
              <select
                value={simForm.tier}
                onChange={(e) => setSimForm((f) => ({ ...f, tier: e.target.value as TicketTier }))}
                className="px-3 py-2"
              >
                <option value="VVIP">Hạng VVIP</option>
                <option value="VIP">Hạng VIP</option>
                <option value="Standard">Hạng Standard</option>
                <option value="Economy">Hạng Economy</option>
              </select>
              <input
                type="date"
                value={simForm.date}
                onChange={(e) => setSimForm((f) => ({ ...f, date: e.target.value }))}
                className="px-3 py-2"
              />
              <input
                type="number"
                min={10000}
                step={50000}
                value={simForm.ticketPrice}
                onChange={(e) => setSimForm((f) => ({ ...f, ticketPrice: Number(e.target.value) }))}
                placeholder="Giá trị đơn"
                className="px-3 py-2 tabular-nums"
              />
              <button type="submit" className="apple-btn-primary py-2 text-[13px] cursor-pointer">
                Tính thử
              </button>
            </form>

            {simResult?.ok && simResult.simulation && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2">
                <div className="p-4 rounded-xl bg-[#FAFAFB] border border-black/[0.06] space-y-1">
                  <div className="text-[12px] text-[#6E6E73]">
                    Người bán trực tiếp ({simResult.simulation.userName})
                  </div>
                  <div className="text-[20px] font-semibold text-[#248A3D] tabular-nums">
                    {simResult.simulation.sellerRate}% = {fmtVnd(simResult.simulation.sellerAmount)}
                  </div>
                  <div className="text-[11.5px] text-[#86868B]">{simResult.simulation.sellerRuleName}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#FAFAFB] border border-black/[0.06] space-y-1">
                  <div className="text-[12px] text-[#6E6E73]">
                    Override Đại lý {simResult.simulation.agencyName ? `(${simResult.simulation.agencyName})` : ''}
                  </div>
                  <div className="text-[20px] font-semibold text-[#5856D6] tabular-nums">
                    {simResult.simulation.agencyOverrideRate}% = {fmtVnd(simResult.simulation.agencyOverrideAmount)}
                  </div>
                  <div className="text-[11.5px] text-[#86868B]">
                    {simResult.simulation.agencyTotalRate != null
                      ? `ĐL ${simResult.simulation.agencyTotalRate}% − NV/CTV ${simResult.simulation.sellerRate}%`
                      : 'Không có đại lý cấp trên'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#FAFAFB] border border-black/[0.06] space-y-1">
                  <div className="text-[12px] text-[#6E6E73]">Tổng chi hoa hồng &amp; Thực thu</div>
                  <div className="text-[20px] font-semibold text-[#1D1D1F] tabular-nums">
                    {fmtVnd(simResult.simulation.totalCommissionAmount)}
                  </div>
                  <div className="text-[11.5px] text-[#6E6E73] tabular-nums">
                    Show thực thu: <strong className="text-[#1D1D1F]">{fmtVnd(simForm.ticketPrice - simResult.simulation.totalCommissionAmount)}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PAYOUTS */}
      {subTab === 'payouts' && (
        <div className="space-y-5">
          <div className="apple-card overflow-hidden">
            <div className="px-5 py-4 border-b border-black/[0.06] text-[15px] font-semibold text-[#1D1D1F]">
              Công nợ hoa hồng theo tài khoản
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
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
                <tbody className="divide-y divide-black/[0.05]">
                  {agents
                    .filter((a) => a.role !== 'checkin')
                    .map((ag) => (
                      <tr key={ag.id} className="hover:bg-[#FAFAFB]">
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#1D1D1F]">{ag.fullName}</div>
                          <div className="text-[12px] text-[#86868B]">
                            {ROLE_META[ag.role].label} • {ag.refCode}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#248A3D]">{fmtVnd(ag.directCommission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right text-[#5856D6]">{fmtVnd(ag.overrideCommission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#1D1D1F]">{fmtVnd(ag.commission ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right text-[#6E6E73]">{fmtVnd(ag.paidOut ?? 0)}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#B25000]">{fmtVnd(ag.balanceDue ?? 0)}</td>
                        {isAdmin && (
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => openPayoutModal(ag)}
                              className="apple-btn-secondary px-3 py-1.5 text-[12px] cursor-pointer"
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
            <div className="px-5 py-4 border-b border-black/[0.06] text-[15px] font-semibold text-[#1D1D1F]">
              Lịch sử phiếu chi ({payouts.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left">
                <thead className="bg-[#FAFAFB] text-[#86868B] uppercase text-[11px] font-medium tracking-[0.04em] border-b border-black/[0.06]">
                  <tr>
                    <th className="px-5 py-2.5">Thời gian</th>
                    <th className="px-4 py-2.5">Người nhận</th>
                    <th className="px-4 py-2.5">Kỳ đối soát</th>
                    <th className="px-4 py-2.5 text-right">Số tiền</th>
                    <th className="px-4 py-2.5">Mã giao dịch</th>
                    <th className="px-5 py-2.5">Người duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {payouts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#86868B]">
                        Chưa có phiếu quyết toán hoa hồng nào.
                      </td>
                    </tr>
                  ) : (
                    payouts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAFAFB]">
                        <td className="px-5 py-3 text-[#6E6E73]">{new Date(p.paidAt).toLocaleString('vi-VN')}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#1D1D1F]">{p.userName}</div>
                          <div className="text-[11.5px] font-mono text-[#86868B]">{p.userRef}</div>
                        </td>
                        <td className="px-4 py-3 text-[#515154]">{p.periodLabel || '—'}</td>
                        <td className="px-4 py-3 text-right font-semibold text-[#248A3D]">{fmtVnd(p.amount)}</td>
                        <td className="px-4 py-3 text-[#515154]">
                          <span className="font-mono text-[12px]">{p.referenceCode || '—'}</span>
                          {p.notes && <div className="text-[11.5px] text-[#86868B]">{p.notes}</div>}
                        </td>
                        <td className="px-5 py-3 text-[#6E6E73]">{p.paidByName || 'Admin'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE ACCOUNT */}
      {createOpen && (
        <div className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAgent}
            className="w-full max-w-xl bg-white rounded-2xl border border-black/[0.08] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">Thêm tài khoản đối tác / nhân sự</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[13px]">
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
                <label className="text-[12px] text-[#6E6E73] block">% Hoa hồng mặc định</label>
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
                  <label className="text-[12px] text-[#6E6E73] block">Trực thuộc cấp trên</label>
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
            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-black/[0.06] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="apple-btn-primary px-5 py-2 text-[13px] cursor-pointer">
                Lưu tài khoản
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: EDIT ACCOUNT */}
      {editingAgent && (
        <div className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditAgent}
            className="w-full max-w-lg bg-white rounded-2xl border border-black/[0.08] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">Chỉnh sửa @{editingAgent.username}</h3>
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[13px]">
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Họ tên / Tên đại lý *</label>
                <input
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Số điện thoại</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Mã Ref</label>
                <input
                  value={editForm.refCode}
                  onChange={(e) => setEditForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
                  className="w-full px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">% Hoa hồng mặc định</label>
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
                <label className="text-[12px] text-[#515154] block">Đặt lại mật khẩu mới</label>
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
                  <label className="text-[12px] text-[#515154] block">Nhánh quản lý cấp trên</label>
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
            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-black/[0.06] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="apple-btn-primary px-5 py-2 text-[13px] cursor-pointer">
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: COMMISSION RULE */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRule}
            className="w-full max-w-xl bg-white rounded-2xl border border-black/[0.08] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">
                {editingRuleId ? 'Sửa chính sách chiết khấu' : 'Thêm chính sách % chiết khấu'}
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5 text-[13px]">
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Tên chính sách *</label>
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
                  <label className="text-[12px] text-[#515154] block">Suất diễn</label>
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
                  <label className="text-[12px] text-[#515154] block">Hạng ghế</label>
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
                  <label className="text-[12px] text-[#515154] block">Nhóm vai trò</label>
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
                  <label className="text-[12px] text-[#515154] block">Hoặc cá nhân cụ thể</label>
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
                  <label className="text-[12px] text-[#515154] block">Từ ngày</label>
                  <input
                    type="date"
                    value={ruleForm.validFrom}
                    onChange={(e) => setRuleForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] text-[#515154] block">Đến hết ngày</label>
                  <input
                    type="date"
                    value={ruleForm.validTo}
                    onChange={(e) => setRuleForm((f) => ({ ...f, validTo: e.target.value }))}
                    className="w-full px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[#1D1D1F] block">% Chiết khấu *</label>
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
                  <label className="text-[12px] text-[#515154] block">Độ ưu tiên</label>
                  <input
                    type="number"
                    value={ruleForm.priority}
                    onChange={(e) => setRuleForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Ghi chú nội bộ</label>
                <input
                  value={ruleForm.notes}
                  onChange={(e) => setRuleForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-black/[0.06] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="apple-btn-primary px-5 py-2 text-[13px] cursor-pointer">
                {editingRuleId ? 'Lưu cập nhật' : 'Tạo chính sách'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: PAYOUT */}
      {payoutAgent && (
        <div className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePayout}
            className="w-full max-w-md bg-white rounded-2xl border border-black/[0.08] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">Quyết toán — {payoutAgent.fullName}</h3>
              <button
                type="button"
                onClick={() => setPayoutAgent(null)}
                className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5 text-[13px]">
              <div className="p-3.5 rounded-xl bg-[#FAFAFB] border border-black/[0.06] flex justify-between">
                <span className="text-[#6E6E73]">Số dư còn phải trả</span>
                <span className="font-semibold text-[#1D1D1F] tabular-nums">{fmtVnd(payoutAgent.balanceDue ?? 0)}</span>
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Số tiền chi (VNĐ) *</label>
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
                <label className="text-[12px] text-[#515154] block">Kỳ đối soát</label>
                <input
                  value={payoutForm.periodLabel}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, periodLabel: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Mã tham chiếu ngân hàng</label>
                <input
                  value={payoutForm.referenceCode}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, referenceCode: e.target.value }))}
                  placeholder="VD: FT2612098412"
                  className="w-full px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#515154] block">Ghi chú</label>
                <input
                  value={payoutForm.notes}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAFB] border-t border-black/[0.06] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayoutAgent(null)}
                className="apple-btn-secondary px-4 py-2 text-[13px] cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="apple-btn-primary px-5 py-2 text-[13px] cursor-pointer">
                Xác nhận đã chi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
