import { useCallback, useEffect, useState } from 'react';
import {
  Calculator,
  Calendar,
  Copy,
  Edit3,
  Lock,
  Percent,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Wallet,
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

const ROLE_META: Record<UserRole, { label: string; color: string }> = {
  admin: { label: 'Quản trị (Admin)', color: 'bg-[#E8B951]/25 text-[#F9DE91] border-[#E8B951]/50' },
  agency: { label: 'Đại lý (Agency)', color: 'bg-purple-500/20 text-purple-200 border-purple-400/45' },
  sales: { label: 'NV Kinh doanh', color: 'bg-sky-500/20 text-sky-200 border-sky-400/45' },
  ctv: { label: 'Cộng tác viên (CTV)', color: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45' },
  checkin: { label: 'Soát vé / App Huy', color: 'bg-amber-500/20 text-amber-200 border-amber-400/45' },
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

  // Filters for Accounts metrics
  const [filterShowId, setFilterShowId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Create Sub-Account Modal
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

  // Edit Agent Modal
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

  // Commission Rule Modal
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

  // Live Commission Simulator State
  const [simForm, setSimForm] = useState({
    userId: '',
    showId: shows[0]?.id || '',
    tier: 'VVIP' as TicketTier,
    date: new Date().toISOString().slice(0, 10),
    ticketPrice: 1000000,
  });
  const [simResult, setSimResult] = useState<Awaited<ReturnType<typeof adminApi.simulateCommission>> | null>(null);

  // Payout Settlement Modal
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
    flash(`Đã copy link bán vé: ${url}`);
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
      flash(`Đã tạo tài khoản ${res.agent?.username} (${res.agent?.refCode}) thành công!`);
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
      flash(`Đã cập nhật tài khoản ${editingAgent.username}!`);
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
      flash(editingRuleId ? 'Đã cập nhật chính sách chiết khấu!' : 'Đã thêm chính sách chiết khấu mới!');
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
      flash(`Đã ghi nhận quyết toán ${fmtVnd(Number(payoutForm.amount))} cho ${payoutAgent.fullName}!`);
      setPayoutAgent(null);
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const myRefUrl = `${window.location.origin}/?ref=${encodeURIComponent(user.refCode || user.username.toUpperCase())}`;
  const showNameMap = new Map(shows.map((s) => [s.id, `${s.artist} (${s.dateLabel})`]));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Đại lý, Chính sách % Chiết khấu &amp; Quyết toán</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Quản trị cây phân tầng (Đại lý → Sales → CTV), cài % hoa hồng linh hoạt theo Show / Ngày / Hạng ghế, tách chuẩn Hoa hồng trực tiếp &amp; Override Đại lý.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
          {subTab === 'accounts' && allowedNewRoles.length > 0 && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Tạo tài khoản cấp dưới
            </button>
          )}
          {subTab === 'rules' && isAdmin && (
            <button
              type="button"
              onClick={openCreateRule}
              className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm chính sách % chiết khấu
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {(
          [
            ['accounts', `Tài khoản & Cây phân tầng (${agents.length})`, Users],
            ['rules', `Chính sách % theo Show / Ngày (${rules.length})`, Percent],
            ['payouts', `Đối soát & Quyết toán (${payouts.length})`, Wallet],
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

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 1: ACCOUNTS, HIERARCHY & DIRECT + OVERRIDE EARNINGS
         ===================================================================== */}
      {subTab === 'accounts' && (
        <div className="space-y-4">
          {/* My Referral Link */}
          <div className="rounded-2xl p-4 bg-gradient-to-r from-[#17130E] via-[#0F1726] to-[#0D1522] border border-[#E8B951]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[#E8B951] font-bold">
                Link bán vé cá nhân của bạn ({ROLE_META[user.role].label})
              </div>
              <div className="font-mono text-xs text-white mt-1 truncate">{myRefUrl}</div>
              <div className="text-[11px] text-white/55 mt-0.5">
                Mức mặc định: <strong className="text-[#F9DE91]">{user.commissionRate}%</strong> — Tự động áp dụng chính sách % theo Show / Ngày cao nhất nếu có.
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyRefLink(user.refCode || user.username.toUpperCase())}
              className="px-3.5 py-2 rounded-xl bg-[#E8B951]/20 hover:bg-[#E8B951]/30 border border-[#E8B951]/50 text-xs font-bold text-[#F9DE91] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Link bán vé
            </button>
          </div>

          {/* Filter Bar by Show & Date */}
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-[#0D1522] border border-white/10 text-xs">
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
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
              className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            />
            <span className="text-white/40">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/15 text-white"
            />
            {(filterShowId !== 'ALL' || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFilterShowId('ALL');
                  setFromDate('');
                  setToDate('');
                }}
                className="text-[11px] text-[#F9DE91] hover:underline cursor-pointer ml-1"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>

          {/* Hierarchy Table */}
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#E8B951]" /> Danh sách tài khoản &amp; Hoa hồng phân tầng ({agents.length})
              </div>
              <span className="text-[11px] text-white/50 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Tự động tách Trực tiếp + Override ĐL
              </span>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-3.5 py-2.5">Tài khoản</th>
                  <th className="px-3 py-2.5">Vai trò / Cấp trên</th>
                  <th className="px-3 py-2.5">Mã Ref</th>
                  <th className="px-2.5 py-2.5 text-right">Vé</th>
                  <th className="px-3 py-2.5 text-right">Doanh số</th>
                  <th className="px-3 py-2.5 text-right">HH Trực tiếp</th>
                  <th className="px-3 py-2.5 text-right">HH Override</th>
                  <th className="px-3 py-2.5 text-right">Còn phải trả</th>
                  <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {agents.map((ag) => (
                  <tr key={ag.id} className="hover:bg-white/[0.03]">
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-white">{ag.fullName}</div>
                      <div className="text-[10.5px] text-white/50">
                        @{ag.username} {ag.phone ? `• ${ag.phone}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ROLE_META[ag.role].color}`}>
                        {ROLE_META[ag.role].label} ({ag.commissionRate}%)
                      </span>
                      {ag.parentName && <div className="text-[10px] text-white/45 mt-0.5">Cấp trên: {ag.parentName}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[#F9DE91] font-semibold">{ag.refCode}</span>
                        {ag.role !== 'checkin' && (
                          <button
                            type="button"
                            onClick={() => copyRefLink(ag.refCode)}
                            className="p-1 rounded bg-white/8 hover:bg-white/18 text-white/75 cursor-pointer"
                            title="Copy link giới thiệu"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold text-white">{ag.ticketsSold ?? 0}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#F9DE91]">{fmtVnd(ag.revenue ?? 0)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300 font-semibold">
                      {fmtVnd(ag.directCommission ?? 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-purple-300 font-semibold">
                      {fmtVnd(ag.overrideCommission ?? 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="font-bold text-amber-300">{fmtVnd(ag.balanceDue ?? 0)}</div>
                      {(ag.paidOut ?? 0) > 0 && (
                        <div className="text-[9.5px] text-white/45">Đã chi: {fmtVnd(ag.paidOut ?? 0)}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {(isAdmin || (user.role === 'agency' && ag.parentId === user.id)) && ag.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => openEditAgent(ag)}
                            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/85 cursor-pointer"
                            title="Sửa tài khoản / Đổi % mặc định / Reset mật khẩu"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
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
                              ag.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                            }`}
                            title={ag.active ? 'Đang hoạt động — bấm để khóa' : 'Đang khóa — bấm để mở'}
                          >
                            {ag.active ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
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
      )}

      {/* =====================================================================
          SUB-TAB 2: DYNAMIC COMMISSION RULES (SHOW / DATE / TIER / ROLE / USER) + SIMULATOR
         ===================================================================== */}
      {subTab === 'rules' && (
        <div className="space-y-4">
          {/* Rules Table */}
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <Percent className="w-4 h-4 text-[#E8B951]" /> Bảng Chính sách % Chiết khấu động ({rules.length})
              </div>
              <span className="text-[11px] text-white/55">
                Ưu tiên khớp: <b>Cá nhân &gt; Vai trò</b> • <b>Show cụ thể &gt; Tất cả</b> • <b>Hạng ghế &gt; Tất cả</b> • <b>Khung ngày &gt; Mặc định</b>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Tên chính sách</th>
                    <th className="px-3 py-2.5">Đối tượng áp dụng</th>
                    <th className="px-3 py-2.5">Show / Hạng vé</th>
                    <th className="px-3 py-2.5">Khung ngày bán</th>
                    <th className="px-3 py-2.5 text-right">% Chiết khấu</th>
                    <th className="px-3 py-2.5 text-center">Trạng thái</th>
                    {isAdmin && <th className="px-4 py-2.5 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rules.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="p-8 text-center text-white/45">
                        Chưa có chính sách % chiết khấu động nào — hệ thống đang áp dụng % mặc định của từng tài khoản. Bấm &quot;Thêm chính sách % chiết khấu&quot; để cài mức riêng cho từng Show, ngày lễ hoặc CTV VIP!
                      </td>
                    </tr>
                  ) : (
                    rules.map((r) => (
                      <tr key={r.id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-white">{r.name}</div>
                          {r.notes && <div className="text-[10.5px] text-white/50">{r.notes}</div>}
                        </td>
                        <td className="px-3 py-2.5">
                          {r.targetUserName ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[10.5px] font-bold">
                              👤 {r.targetUserName} ({r.targetUserRef})
                            </span>
                          ) : r.targetRole && r.targetRole !== 'all' ? (
                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${ROLE_META[r.targetRole].color}`}>
                              Nhóm: {ROLE_META[r.targetRole].label}
                            </span>
                          ) : (
                            <span className="text-white/65">Tất cả Đại lý/CTV</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 space-y-1">
                          <div className="text-white/90 font-medium">
                            {r.showId && r.showId !== 'ALL' ? showNameMap.get(r.showId) || r.showId : 'Tất cả suất diễn'}
                          </div>
                          <div className="text-[10.5px] text-[#F9DE91]">
                            {r.tier && r.tier !== 'ALL' ? `Hạng ${r.tier}` : 'Mọi hạng ghế'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-white/70">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#E8B951]" />
                            {r.validFrom || 'Mọi lúc'} → {r.validTo || 'Không giới hạn'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className="text-base font-bold text-[#F9DE91]">{r.ratePercent}%</span>
                          <div className="text-[9.5px] text-white/45">Ưu tiên: {r.priority}</div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateCommissionRule(r.id, { active: !r.active });
                                void load();
                              }}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                r.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/50'
                              }`}
                            >
                              <Power className="w-3 h-3" /> {r.active ? 'Đang bật' : 'Tắt'}
                            </button>
                          ) : (
                            <span className="text-[10.5px] text-emerald-300">{r.active ? 'Hiệu lực' : 'Tắt'}</span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditRule(r)}
                                className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/85 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Xóa chính sách "${r.name}"?`)) return;
                                  await adminApi.deleteCommissionRule(r.id);
                                  void load();
                                }}
                                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          <div className="rounded-2xl p-4 bg-gradient-to-br from-[#131926] to-[#0B1220] border border-[#E8B951]/35 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F9DE91]">
              <Calculator className="w-4 h-4" /> Công cụ Tính thử Chiết khấu &amp; Override Đại lý (Live Simulator)
            </div>
            <form onSubmit={handleRunSimulator} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <select
                value={simForm.userId}
                onChange={(e) => setSimForm((f) => ({ ...f, userId: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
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
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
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
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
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
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                type="number"
                min={10000}
                step={50000}
                value={simForm.ticketPrice}
                onChange={(e) => setSimForm((f) => ({ ...f, ticketPrice: Number(e.target.value) }))}
                placeholder="Giá trị đơn (đ)"
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
              />
              <button type="submit" className="gold-cta py-2 rounded-xl font-bold cursor-pointer">
                Tính thử ngay
              </button>
            </form>

            {simResult?.ok && simResult.simulation && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35">
                  <div className="text-[10.5px] text-emerald-200/80">
                    1. Người bán trực tiếp ({simResult.simulation.userName})
                  </div>
                  <div className="text-lg font-bold text-emerald-300 mt-1">
                    {simResult.simulation.sellerRate}% = {fmtVnd(simResult.simulation.sellerAmount)}
                  </div>
                  <div className="text-[10px] text-white/60 mt-0.5">
                    Nguồn áp dụng: {simResult.simulation.sellerRuleName}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-400/35">
                  <div className="text-[10.5px] text-purple-200/80">
                    2. Override Đại lý cấp trên{' '}
                    {simResult.simulation.agencyName ? `(${simResult.simulation.agencyName})` : '(Không có)'}
                  </div>
                  <div className="text-lg font-bold text-purple-300 mt-1">
                    {simResult.simulation.agencyOverrideRate}% = {fmtVnd(simResult.simulation.agencyOverrideAmount)}
                  </div>
                  <div className="text-[10px] text-white/60 mt-0.5">
                    {simResult.simulation.agencyTotalRate != null
                      ? `Mức ĐL ${simResult.simulation.agencyTotalRate}% (${simResult.simulation.agencyRuleName || 'Mặc định'}) − NV/CTV ${simResult.simulation.sellerRate}%`
                      : 'Người bán không trực thuộc Đại lý cấp trên'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#E8B951]/12 border border-[#E8B951]/40">
                  <div className="text-[10.5px] text-[#F9DE91]/85">3. Tổng chi Hoa hồng &amp; Thực thu Show</div>
                  <div className="text-lg font-bold text-[#F9DE91] mt-1">
                    HH: {fmtVnd(simResult.simulation.totalCommissionAmount)}
                  </div>
                  <div className="text-[10.5px] text-white/75 mt-0.5">
                    Show thực thu: <b>{fmtVnd(simForm.ticketPrice - simResult.simulation.totalCommissionAmount)}</b>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: PAYOUT RECONCILIATION LEDGER
         ===================================================================== */}
      {subTab === 'payouts' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#E8B951]" /> Bảng Đối soát Công nợ Hoa hồng theo tài khoản
              </div>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Đại lý / Sales / CTV</th>
                  <th className="px-3 py-2.5 text-right">HH Trực tiếp</th>
                  <th className="px-3 py-2.5 text-right">HH Override</th>
                  <th className="px-3 py-2.5 text-right">Tổng HH kiếm được</th>
                  <th className="px-3 py-2.5 text-right">Đã quyết toán</th>
                  <th className="px-3 py-2.5 text-right">Còn phải trả</th>
                  {isAdmin && <th className="px-4 py-2.5 text-right">Quyết toán</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {agents
                  .filter((a) => a.role !== 'checkin')
                  .map((ag) => (
                    <tr key={ag.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-white">{ag.fullName}</div>
                        <div className="text-[10px] text-white/50">
                          {ROLE_META[ag.role].label} • {ag.refCode}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-300">{fmtVnd(ag.directCommission ?? 0)}</td>
                      <td className="px-3 py-2.5 text-right text-purple-300">{fmtVnd(ag.overrideCommission ?? 0)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-white">{fmtVnd(ag.commission ?? 0)}</td>
                      <td className="px-3 py-2.5 text-right text-sky-300">{fmtVnd(ag.paidOut ?? 0)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-300">{fmtVnd(ag.balanceDue ?? 0)}</td>
                      {isAdmin && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openPayoutModal(ag)}
                            className="px-3 py-1.5 rounded-lg bg-[#E8B951]/20 hover:bg-[#E8B951]/35 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] cursor-pointer"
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

          {/* Payout History Table */}
          <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
            <div className="px-4 py-3 border-b border-white/10 text-sm font-bold text-white">
              Lịch sử Phiếu chi Quyết toán ({payouts.length})
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2">Thời gian</th>
                  <th className="px-3 py-2">Người nhận</th>
                  <th className="px-3 py-2">Kỳ đối soát</th>
                  <th className="px-3 py-2 text-right">Số tiền đã chi</th>
                  <th className="px-3 py-2">Mã giao dịch CK / Ghi chú</th>
                  <th className="px-4 py-2">Người duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-white/45">
                      Chưa có phiếu quyết toán hoa hồng nào.
                    </td>
                  </tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5 text-white/65">{new Date(p.paidAt).toLocaleString('vi-VN')}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-white">{p.userName}</div>
                        <div className="text-[10px] text-[#F9DE91] font-mono">{p.userRef}</div>
                      </td>
                      <td className="px-3 py-2.5 text-white/80">{p.periodLabel || '—'}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-300">{fmtVnd(p.amount)}</td>
                      <td className="px-3 py-2.5 text-white/65">
                        <span className="font-mono text-[#F9DE91]">{p.referenceCode || '—'}</span>
                        {p.notes && <div className="text-[10.5px] text-white/50">{p.notes}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-white/60">{p.paidByName || 'Admin'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: CREATE SUB-ACCOUNT
         ===================================================================== */}
      {createOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAgent}
            className="w-full max-w-xl rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" /> Tạo tài khoản Đại lý / Nhân sự mới
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                value={createForm.fullName}
                onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Họ tên / Tên đại lý *"
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                required
                value={createForm.username}
                onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="Tên đăng nhập *"
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                required
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Mật khẩu *"
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value as UserRole }))}
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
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
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
              />
              <input
                value={createForm.refCode}
                onChange={(e) => setCreateForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
                placeholder="Mã giới thiệu (VD: CTV-NAM)"
                className="px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
              />
              <div>
                <label className="text-[10px] text-white/55 block mb-1">% Hoa hồng mặc định</label>
                <input
                  type="number"
                  min={0}
                  max={isAdmin ? 50 : user.commissionRate}
                  step={0.5}
                  value={createForm.commissionRate}
                  onChange={(e) => setCreateForm((f) => ({ ...f, commissionRate: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              {isAdmin && (createForm.role === 'sales' || createForm.role === 'ctv') && (
                <div>
                  <label className="text-[10px] text-white/55 block mb-1">Trực thuộc cấp trên</label>
                  <select
                    value={createForm.parentId}
                    onChange={(e) => setCreateForm((f) => ({ ...f, parentId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value={user.id}>Trực thuộc Admin</option>
                    {agents
                      .filter((a) =>
                        createForm.role === 'sales' ? a.role === 'agency' : a.role === 'agency' || a.role === 'sales'
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({a.role})
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Đóng
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                Lưu tài khoản
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: FULL EDIT AGENT (Name, Phone, Ref, %, Parent, Reset Password)
         ===================================================================== */}
      {editingAgent && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditAgent}
            className="w-full max-w-lg rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91]">
                Sửa tài khoản @{editingAgent.username} ({ROLE_META[editingAgent.role].label})
              </h3>
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Họ tên / Tên Đại lý *</label>
                <input
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Số điện thoại</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Mã giới thiệu (Ref Code)</label>
                <input
                  value={editForm.refCode}
                  onChange={(e) => setEditForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">% Hoa hồng mặc định</label>
                <input
                  type="number"
                  min={0}
                  max={isAdmin ? 50 : user.commissionRate}
                  step={0.5}
                  value={editForm.commissionRate}
                  onChange={(e) => setEditForm((f) => ({ ...f, commissionRate: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Đặt lại mật khẩu mới (bỏ trống nếu giữ nguyên)</label>
                <input
                  type="password"
                  value={editForm.password}
                  onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              {isAdmin && (editingAgent.role === 'sales' || editingAgent.role === 'ctv') && (
                <div className="sm:col-span-2">
                  <label className="text-[10.5px] text-white/60 block mb-1">Đổi nhánh quản lý cấp trên</label>
                  <select
                    value={editForm.parentId}
                    onChange={(e) => setEditForm((f) => ({ ...f, parentId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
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
            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                Lưu cập nhật
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: CREATE / EDIT DYNAMIC COMMISSION RULE
         ===================================================================== */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRule}
            className="w-full max-w-xl rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />{' '}
                {editingRuleId ? 'Sửa chính sách % chiết khấu' : 'Thêm chính sách % chiết khấu theo Show / Ngày'}
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Tên chính sách *</label>
                <input
                  required
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="VD: Thưởng 15% cho CTV bán vé VVIP show Thùy Chi dịp lễ 30/4"
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Áp dụng theo Show</label>
                  <select
                    value={ruleForm.showId}
                    onChange={(e) => setRuleForm((f) => ({ ...f, showId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="ALL">Tất cả suất diễn</option>
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.artist} — {s.dateLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Áp dụng theo Hạng ghế</label>
                  <select
                    value={ruleForm.tier}
                    onChange={(e) => setRuleForm((f) => ({ ...f, tier: e.target.value as 'ALL' | TicketTier }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="ALL">Mọi hạng ghế</option>
                    <option value="VVIP">Chỉ hạng VVIP</option>
                    <option value="VIP">Chỉ hạng VIP</option>
                    <option value="Standard">Chỉ hạng Standard</option>
                    <option value="Economy">Chỉ hạng Economy</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Đối tượng theo Nhóm vai trò</label>
                  <select
                    value={ruleForm.targetRole}
                    disabled={Boolean(ruleForm.targetUserId)}
                    onChange={(e) =>
                      setRuleForm((f) => ({ ...f, targetRole: e.target.value as 'all' | 'agency' | 'sales' | 'ctv' }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white disabled:opacity-40"
                  >
                    <option value="all">Mọi cấp (Đại lý/Sales/CTV)</option>
                    <option value="agency">Chỉ cấp Đại lý (Agency)</option>
                    <option value="sales">Chỉ NV Kinh doanh (Sales)</option>
                    <option value="ctv">Chỉ Cộng tác viên (CTV)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Hoặc chỉ định 1 Cá nhân cụ thể</label>
                  <select
                    value={ruleForm.targetUserId}
                    onChange={(e) => setRuleForm((f) => ({ ...f, targetUserId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="">Không chỉ định cá nhân</option>
                    {agents
                      .filter((a) => a.role !== 'admin' && a.role !== 'checkin')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({ROLE_META[a.role].label})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Hiệu lực từ ngày</label>
                  <input
                    type="date"
                    value={ruleForm.validFrom}
                    onChange={(e) => setRuleForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Đến hết ngày</label>
                  <input
                    type="date"
                    value={ruleForm.validTo}
                    onChange={(e) => setRuleForm((f) => ({ ...f, validTo: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-[#F9DE91] font-bold block mb-1">% Chiết khấu áp dụng *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={ruleForm.ratePercent}
                    onChange={(e) => setRuleForm((f) => ({ ...f, ratePercent: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-[#E8B951]/50 text-[#F9DE91] font-mono font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Độ ưu tiên (số cao thắng khi trùng)</label>
                  <input
                    type="number"
                    value={ruleForm.priority}
                    onChange={(e) => setRuleForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Ghi chú nội bộ</label>
                <input
                  value={ruleForm.notes}
                  onChange={(e) => setRuleForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="VD: Chính sách kích cầu bán sớm cuối tuần"
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                {editingRuleId ? 'Lưu cập nhật' : 'Tạo chính sách'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: RECORD PAYOUT SETTLEMENT
         ===================================================================== */}
      {payoutAgent && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePayout}
            className="w-full max-w-md rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91]">Quyết toán Hoa hồng — {payoutAgent.fullName}</h3>
              <button
                type="button"
                onClick={() => setPayoutAgent(null)}
                className="p-1.5 rounded-full bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-black/35 border border-white/10 flex justify-between">
                <span className="text-white/60">Số dư hoa hồng còn phải trả:</span>
                <span className="font-bold text-amber-300">{fmtVnd(payoutAgent.balanceDue ?? 0)}</span>
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Số tiền chi quyết toán (VNĐ) *</label>
                <input
                  required
                  type="number"
                  min={1000}
                  step={1000}
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, amount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-[#E8B951]/45 text-[#F9DE91] font-mono font-bold text-sm"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Kỳ đối soát</label>
                <input
                  value={payoutForm.periodLabel}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, periodLabel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Mã tham chiếu ngân hàng (UNC / FT...)</label>
                <input
                  value={payoutForm.referenceCode}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, referenceCode: e.target.value }))}
                  placeholder="VD: FT2612098412"
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10.5px] text-white/60 block mb-1">Ghi chú</label>
                <input
                  value={payoutForm.notes}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Chuyển khoản thanh toán hoa hồng đợt 1"
                  className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayoutAgent(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                Xác nhận đã chi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
