import { useCallback, useEffect, useState } from 'react';
import { Copy, Lock, Plus, ShieldCheck, Unlock, UserPlus, Users } from 'lucide-react';
import { adminApi } from '@/services/adminApi';
import type { AdminUser, UserRole } from '@/types/venue';

const ROLE_META: Record<UserRole, { label: string; color: string }> = {
  admin: { label: 'Quản trị (Admin)', color: 'bg-[#E8B951]/25 text-[#F9DE91] border-[#E8B951]/50' },
  agency: { label: 'Đại lý (Agency)', color: 'bg-purple-500/20 text-purple-200 border-purple-400/45' },
  sales: { label: 'NV Kinh doanh', color: 'bg-sky-500/20 text-sky-200 border-sky-400/45' },
  ctv: { label: 'Cộng tác viên (CTV)', color: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45' },
  checkin: { label: 'Soát vé / App Huy', color: 'bg-amber-500/20 text-amber-200 border-amber-400/45' },
};

export function AgentsTab({ user, liveTick }: { user: AdminUser; liveTick: number }) {
  const [agents, setAgents] = useState<AdminUser[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const allowedNewRoles: UserRole[] =
    user.role === 'admin'
      ? ['agency', 'sales', 'ctv', 'checkin']
      : user.role === 'agency'
        ? ['sales', 'ctv']
        : user.role === 'sales'
          ? ['ctv']
          : [];

  const [form, setForm] = useState({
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

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    const res = await adminApi.getAgents();
    if (res.ok) setAgents(res.agents);
  }, []);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const copyRefLink = (refCode: string) => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(refCode)}`;
    void navigator.clipboard?.writeText(url);
    flash(`Đã copy link bán vé: ${url}`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApi.createAgent({
      username: form.username,
      password: form.password,
      fullName: form.fullName,
      phone: form.phone,
      email: form.email,
      role: form.role,
      parentId: form.parentId ? Number(form.parentId) : user.id,
      refCode: form.refCode || undefined,
      commissionRate: Number(form.commissionRate),
    });
    if (res.ok) {
      flash(`Đã tạo tài khoản ${res.agent?.username} (${res.agent?.refCode}) thành công!`);
      setFormOpen(false);
      setForm((f) => ({ ...f, username: '', password: '', fullName: '', phone: '', email: '', refCode: '' }));
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const myRefUrl = `${window.location.origin}/?ref=${encodeURIComponent(user.refCode || user.username.toUpperCase())}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#F9DE91]">04. Phân tầng Đại lý, NV Kinh doanh &amp; CTV</h2>
          <p className="text-xs text-white/60">
            Cây phân quyền 4 cấp: Admin → Đại lý → Nhân viên kinh doanh → CTV (+ tài khoản Soát vé App Huy). Mọi đơn hàng tự động ghi nhận theo người bán.
          </p>
        </div>
        {allowedNewRoles.length > 0 && (
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" /> Tạo tài khoản cấp dưới
          </button>
        )}
      </div>

      {/* My Personal Referral Link Card */}
      <div className="rounded-2xl p-4 bg-gradient-to-r from-[#17130E] via-[#0F1726] to-[#0D1522] border border-[#E8B951]/40 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10.5px] uppercase tracking-wider text-[#E8B951] font-bold">
            Link bán vé cá nhân của bạn ({ROLE_META[user.role].label})
          </div>
          <div className="font-mono text-xs text-white mt-1 truncate">{myRefUrl}</div>
          <div className="text-[11px] text-white/55 mt-0.5">
            Gửi link này cho khách hàng đặt vé online — hệ thống tự động ghi nhận đơn &amp; hoa hồng ({user.commissionRate}%) cho tài khoản của bạn.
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

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* Create Sub-Account Form */}
      {formOpen && (
        <form onSubmit={handleCreate} className="rounded-2xl p-4 bg-[#0D1522] border border-[#E8B951]/45 space-y-3">
          <div className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Tạo tài khoản đại lý / nhân sự mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Họ tên / Tên đại lý *"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            />
            <input
              required
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              placeholder="Tên đăng nhập *"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            />
            <input
              required
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Mật khẩu *"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            />
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            >
              {allowedNewRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
            <input
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="Số điện thoại"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            />
            <input
              value={form.refCode}
              onChange={(e) => setForm((f) => ({ ...f, refCode: e.target.value.toUpperCase() }))}
              placeholder="Mã giới thiệu (VD: CTV-NAM)"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-[#F9DE91] font-mono"
            />
            <input
              type="number"
              min={0}
              max={user.role === 'admin' ? 50 : user.commissionRate}
              step={0.5}
              value={form.commissionRate}
              onChange={(e) => setForm((f) => ({ ...f, commissionRate: Number(e.target.value) }))}
              placeholder="% Hoa hồng"
              className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
            />
            {user.role === 'admin' && (form.role === 'sales' || form.role === 'ctv') && (
              <select
                value={form.parentId}
                onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white"
              >
                <option value={user.id}>Trực thuộc Admin</option>
                {agents
                  .filter((a) => (form.role === 'sales' ? a.role === 'agency' : a.role === 'agency' || a.role === 'sales'))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      Trực thuộc: {a.fullName} ({a.role})
                    </option>
                  ))}
              </select>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3.5 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
            >
              Đóng
            </button>
            <button type="submit" className="gold-cta px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
              Lưu tài khoản
            </button>
          </div>
        </form>
      )}

      {/* Hierarchy Table */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-x-auto">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#E8B951]" /> Danh sách tài khoản &amp; Doanh số ({agents.length})
          </div>
          <span className="text-[11px] text-white/50 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Phân quyền RBAC chặt chẽ
          </span>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
            <tr>
              <th className="px-3.5 py-2.5">Tài khoản</th>
              <th className="px-3 py-2.5">Vai trò / Cấp quản lý</th>
              <th className="px-3 py-2.5">Mã Ref / Link bán</th>
              <th className="px-3 py-2.5 text-right">Vé bán</th>
              <th className="px-3 py-2.5 text-right">Doanh thu</th>
              <th className="px-3 py-2.5 text-right">Hoa hồng</th>
              <th className="px-3.5 py-2.5 text-right">Trạng thái</th>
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
                    {ROLE_META[ag.role].label}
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
                <td className="px-3 py-2.5 text-right font-semibold text-white">{ag.ticketsSold ?? 0}</td>
                <td className="px-3 py-2.5 text-right">
                  <div className="font-bold text-[#F9DE91]">
                    {Math.round(ag.revenue ?? 0).toLocaleString('vi-VN')}đ
                  </div>
                  {typeof ag.directRevenue === 'number' && ag.directRevenue !== (ag.revenue ?? 0) && (
                    <div className="text-[9.5px] text-white/50">
                      Trực tiếp: {Math.round(ag.directRevenue).toLocaleString('vi-VN')}đ
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right text-emerald-300">
                  {Math.round(ag.commission ?? 0).toLocaleString('vi-VN')}đ
                  <span className="text-[10px] text-white/45 ml-1">({ag.commissionRate}%)</span>
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  {user.role === 'admin' && ag.id !== user.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.updateAgent(ag.id, { active: !ag.active });
                        void load();
                      }}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        ag.active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {ag.active ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {ag.active ? 'Hoạt động' : 'Đã khóa'}
                    </button>
                  ) : (
                    <span className="text-[10.5px] text-emerald-300">Hoạt động</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
