import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  Edit3,
  Percent,
  Plus,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { adminApi } from '@/services/adminApi';
import type { AdminUser, ShowEvent, TicketTier, VoucherRecord } from '@/types/venue';

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

export function VouchersTab({
  shows,
  liveTick,
  user,
}: {
  shows: ShowEvent[];
  liveTick: number;
  user: AdminUser;
}) {
  const isAdmin = user.role === 'admin';
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [agents, setAgents] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [filterShowId, setFilterShowId] = useState<string>('ALL');
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    code: '',
    label: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 10,
    maxDiscountAmount: '',
    minOrderAmount: 0,
    minSeats: 1,
    allShows: true,
    showIds: [] as string[],
    applicableTiers: [] as TicketTier[],
    validFrom: '',
    validTo: '',
    maxUses: '',
    maxUsesPerPhone: '',
    affiliateUserId: '',
    active: true,
  });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const [vRes, aRes] = await Promise.all([
      adminApi.getVouchers(),
      isAdmin ? adminApi.getAgents() : Promise.resolve({ ok: false, agents: [] as AdminUser[] }),
    ]);
    if (vRes.ok) setVouchers(vRes.vouchers);
    if (aRes.ok) setAgents(aRes.agents);
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const showMap = useMemo(() => new Map(shows.map((s) => [s.id, s])), [shows]);

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toUpperCase();
    return vouchers.filter((v) => {
      if (filterShowId !== 'ALL') {
        const applies = v.showIds.length === 0 || v.showIds.includes(filterShowId);
        if (!applies) return false;
      }
      if (q && !v.code.toUpperCase().includes(q) && !v.label.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [vouchers, search, filterShowId]);

  const summary = useMemo(() => {
    let active = 0;
    let totalUses = 0;
    let totalDiscount = 0;
    let totalRevenue = 0;
    for (const v of vouchers) {
      if (v.active) active++;
      totalUses += v.usedCount || 0;
      totalDiscount += v.totalDiscountGiven || 0;
      totalRevenue += v.totalRevenueDriven || 0;
    }
    return { active, totalUses, totalDiscount, totalRevenue };
  }, [vouchers]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      code: '',
      label: '',
      discountType: 'percent',
      discountValue: 10,
      maxDiscountAmount: '',
      minOrderAmount: 0,
      minSeats: 1,
      allShows: true,
      showIds: [],
      applicableTiers: [],
      validFrom: '',
      validTo: '',
      maxUses: '',
      maxUsesPerPhone: '',
      affiliateUserId: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (v: VoucherRecord) => {
    setEditingId(v.id);
    setForm({
      code: v.code,
      label: v.label,
      discountType: v.discountType,
      discountValue: v.discountValue,
      maxDiscountAmount: v.maxDiscountAmount != null ? String(v.maxDiscountAmount) : '',
      minOrderAmount: v.minOrderAmount || 0,
      minSeats: v.minSeats || 1,
      allShows: v.showIds.length === 0,
      showIds: [...v.showIds],
      applicableTiers: [...v.applicableTiers],
      validFrom: v.validFrom || '',
      validTo: v.validTo || '',
      maxUses: v.maxUses != null ? String(v.maxUses) : '',
      maxUsesPerPhone: v.maxUsesPerPhone != null ? String(v.maxUsesPerPhone) : '',
      affiliateUserId: v.affiliateUserId != null ? String(v.affiliateUserId) : '',
      active: v.active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      code: form.code.trim().toUpperCase(),
      label: form.label.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      maxDiscountAmount: form.maxDiscountAmount.trim() ? Number(form.maxDiscountAmount) : null,
      minOrderAmount: Number(form.minOrderAmount) || 0,
      minSeats: Number(form.minSeats) || 1,
      showIds: form.allShows ? [] : form.showIds,
      applicableTiers: form.applicableTiers,
      validFrom: form.validFrom || null,
      validTo: form.validTo || null,
      maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
      maxUsesPerPhone: form.maxUsesPerPhone.trim() ? Number(form.maxUsesPerPhone) : null,
      affiliateUserId: form.affiliateUserId ? Number(form.affiliateUserId) : null,
      active: form.active,
    };

    const res = editingId
      ? await adminApi.updateVoucher(editingId, payload)
      : await adminApi.createVoucher(payload);

    if (res.ok) {
      flash(editingId ? `Đã cập nhật mã ${payload.code}!` : `Đã tạo mã ưu đãi ${payload.code} thành công!`);
      setModalOpen(false);
      void load();
    } else {
      flash(`Lỗi: ${res.error}`);
    }
  };

  const toggleTier = (tier: TicketTier) => {
    setForm((f) => ({
      ...f,
      applicableTiers: f.applicableTiers.includes(tier)
        ? f.applicableTiers.filter((t) => t !== tier)
        : [...f.applicableTiers, tier],
    }));
  };

  const toggleShowId = (showId: string) => {
    setForm((f) => ({
      ...f,
      showIds: f.showIds.includes(showId) ? f.showIds.filter((s) => s !== showId) : [...f.showIds, showId],
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F9DE91]">Khuyến mãi &amp; Mã giảm giá (Voucher)</h2>
          <p className="text-xs text-white/60 mt-0.5">
            Tạo mã giảm % hoặc VNĐ giới hạn theo từng suất diễn, hạng ghế, khung ngày, số lượt tối đa và gắn mã Affiliate KOL/Đại lý.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="gold-cta px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tạo mã giảm giá mới
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl p-3.5 bg-[#0D1522] border border-white/10">
          <div className="text-[11px] text-white/55">Mã đang bật</div>
          <div className="text-xl font-bold text-emerald-300 mt-1">
            {summary.active} <span className="text-xs text-white/45 font-normal">/ {vouchers.length} mã</span>
          </div>
        </div>
        <div className="rounded-2xl p-3.5 bg-[#0D1522] border border-white/10">
          <div className="text-[11px] text-white/55">Tổng lượt sử dụng</div>
          <div className="text-xl font-bold text-white mt-1">{summary.totalUses} lượt</div>
        </div>
        <div className="rounded-2xl p-3.5 bg-[#0D1522] border border-pink-500/25">
          <div className="text-[11px] text-pink-200/75">Tổng tiền đã giảm</div>
          <div className="text-xl font-bold text-pink-300 mt-1">{fmtVnd(summary.totalDiscount)}</div>
        </div>
        <div className="rounded-2xl p-3.5 bg-[#0D1522] border border-[#E8B951]/35">
          <div className="text-[11px] text-[#F9DE91]/75">Doanh thu từ Voucher</div>
          <div className="text-xl font-bold text-[#F9DE91] mt-1">{fmtVnd(summary.totalRevenue)}</div>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E8B951]/20 border border-[#E8B951]/50 text-xs font-semibold text-[#F9DE91]">
          {toast}
        </div>
      )}

      {/* Filters & Table */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã voucher hoặc mô tả..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white w-56 focus:border-[#E8B951] outline-none"
              />
            </div>
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white"
            >
              <option value="ALL">Lọc theo tất cả show</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} ({s.dateLabel})
                </option>
              ))}
            </select>
          </div>
          <span className="text-[11px] text-white/50">Đồng bộ trực tiếp với cổng đặt vé khách hàng</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Mã &amp; Mô tả</th>
                <th className="px-3 py-2.5">Mức giảm</th>
                <th className="px-3 py-2.5">Áp dụng Show &amp; Hạng ghế</th>
                <th className="px-3 py-2.5">Hiệu lực &amp; Điều kiện</th>
                <th className="px-3 py-2.5 text-right">Đã dùng</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                {isAdmin && <th className="px-4 py-2.5 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="p-8 text-center text-white/45">
                    Chưa có mã giảm giá nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#F9DE91] text-sm">{v.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(v.code);
                            flash(`Đã copy mã ${v.code}`);
                          }}
                          className="p-1 rounded bg-white/8 hover:bg-white/18 text-white/70 cursor-pointer"
                          title="Copy mã"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[11px] text-white/65 mt-0.5">{v.label}</div>
                      {v.affiliateName && (
                        <div className="inline-flex items-center gap-1 text-[10px] text-emerald-300 mt-1">
                          <UserCheck className="w-3 h-3" /> Gắn KOL/ĐL: {v.affiliateName} ({v.affiliateRefCode})
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <div className="font-bold text-white flex items-center gap-1">
                        {v.discountType === 'percent' ? (
                          <>
                            <Percent className="w-3.5 h-3.5 text-pink-400" /> -{v.discountValue}%
                          </>
                        ) : (
                          <>
                            <Tag className="w-3.5 h-3.5 text-emerald-400" /> -{fmtVnd(v.discountValue)}
                          </>
                        )}
                      </div>
                      {v.maxDiscountAmount != null && v.discountType === 'percent' && (
                        <div className="text-[10px] text-white/50">Tối đa {fmtVnd(v.maxDiscountAmount)}</div>
                      )}
                    </td>

                    <td className="px-3 py-3 space-y-1">
                      <div className="flex flex-wrap gap-1">
                        {v.showIds.length === 0 ? (
                          <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-200 text-[10px] font-semibold">
                            Tất cả suất diễn
                          </span>
                        ) : (
                          v.showIds.map((sid) => (
                            <span
                              key={sid}
                              className="px-2 py-0.5 rounded-md bg-[#E8B951]/15 text-[#F9DE91] text-[10px] font-semibold"
                            >
                              {showMap.get(sid)?.artist || sid}
                            </span>
                          ))
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {v.applicableTiers.length === 0 ? (
                          <span className="text-[10px] text-white/50">Mọi hạng ghế</span>
                        ) : (
                          v.applicableTiers.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-bold text-white"
                              style={{ backgroundColor: TIER_META[t].color }}
                            >
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-[11px] text-white/65 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#E8B951]" />
                        {v.validFrom || 'Ngay'} → {v.validTo || 'Không giới hạn'}
                      </div>
                      <div className="text-[10px] text-white/50">
                        {v.minSeats > 1 ? `Từ ${v.minSeats} ghế` : 'Từ 1 ghế'}
                        {v.minOrderAmount > 0 ? ` • Đơn ≥ ${fmtVnd(v.minOrderAmount)}` : ''}
                        {v.maxUsesPerPhone ? ` • ${v.maxUsesPerPhone} lần/SĐT` : ''}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right">
                      <div className="font-bold text-white">
                        {v.usedCount}
                        <span className="text-white/45 font-normal"> / {v.maxUses && v.maxUses > 0 ? v.maxUses : '∞'}</span>
                      </div>
                      {(v.totalDiscountGiven ?? 0) > 0 && (
                        <div className="text-[10px] text-pink-300">-{fmtVnd(v.totalDiscountGiven ?? 0)}</div>
                      )}
                    </td>

                    <td className="px-3 py-3 text-center">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateVoucher(v.id, { active: !v.active });
                            void load();
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                            v.active
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                              : 'bg-white/10 text-white/50 border border-white/10'
                          }`}
                        >
                          <Power className="w-3 h-3" /> {v.active ? 'Đang bật' : 'Tạm tắt'}
                        </button>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            v.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/50'
                          }`}
                        >
                          {v.active ? 'Đang bật' : 'Tạm tắt'}
                        </span>
                      )}
                    </td>

                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/80 cursor-pointer"
                            title="Sửa mã"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Xóa mã ưu đãi ${v.code}?`)) return;
                              const res = await adminApi.deleteVoucher(v.id);
                              if (res.ok) {
                                flash(`Đã xóa mã ${v.code}.`);
                                void load();
                              } else {
                                flash(`Lỗi: ${res.error}`);
                              }
                            }}
                            className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 cursor-pointer"
                            title="Xóa mã"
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

      {/* CREATE / EDIT VOUCHER MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl rounded-2xl bg-[#0D1522] border border-[#E8B951]/45 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 bg-[#080E18] border-b border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F9DE91] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> {editingId ? `Sửa mã ${form.code}` : 'Tạo mã giảm giá mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Mã Voucher * (viết liền, không dấu)</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/\s+/g, '') }))}
                    placeholder="VD: THUYCHI20, SUMMER50K"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Mô tả ưu đãi *</label>
                  <input
                    required
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="VD: Giảm 20% show Thùy Chi (tối đa 200k)"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Kiểu giảm</label>
                  <select
                    value={form.discountType}
                    onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as 'percent' | 'fixed' }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="percent">Giảm theo phần trăm (%)</option>
                    <option value="fixed">Giảm tiền cố định (VNĐ)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">
                    Giá trị giảm ({form.discountType === 'percent' ? '%' : 'VNĐ'}) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={form.discountType === 'percent' ? 100 : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm((f) => ({ ...f, discountValue: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-[#F9DE91] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Trần giảm tối đa (VNĐ, tùy chọn)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    disabled={form.discountType === 'fixed'}
                    value={form.maxDiscountAmount}
                    onChange={(e) => setForm((f) => ({ ...f, maxDiscountAmount: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-3 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Per-Show Multi-Select */}
              <div className="rounded-xl p-3 bg-black/30 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Phạm vi suất diễn áp dụng</span>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#F9DE91] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allShows}
                      onChange={(e) => setForm((f) => ({ ...f, allShows: e.target.checked }))}
                    />
                    Áp dụng tất cả show
                  </label>
                </div>
                {!form.allShows && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {shows.map((sh) => {
                      const checked = form.showIds.includes(sh.id);
                      return (
                        <label
                          key={sh.id}
                          className={`px-2.5 py-2 rounded-lg border flex items-center gap-2 cursor-pointer ${
                            checked
                              ? 'bg-[#E8B951]/15 border-[#E8B951]/50 text-[#F9DE91]'
                              : 'bg-black/30 border-white/10 text-white/75'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleShowId(sh.id)}
                          />
                          <span className="truncate">
                            <b>{sh.artist}</b> — {sh.dateLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Per-Tier Chips */}
              <div className="rounded-xl p-3 bg-black/30 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">Hạng ghế áp dụng</span>
                  <span className="text-[10.5px] text-white/50">Bỏ chọn hết = áp dụng mọi hạng</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => {
                    const selected = form.applicableTiers.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTier(t)}
                        className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                          selected
                            ? 'text-white border-white/60 shadow'
                            : 'bg-black/40 text-white/60 border-white/12 hover:text-white'
                        }`}
                        style={selected ? { backgroundColor: TIER_META[t].color } : undefined}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date Window & Quotas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Từ ngày</label>
                  <input
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Đến hết ngày</label>
                  <input
                    type="date"
                    value={form.validTo}
                    onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Tổng lượt tối đa</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUses}
                    onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Tối đa / SĐT</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUsesPerPhone}
                    onChange={(e) => setForm((f) => ({ ...f, maxUsesPerPhone: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Đơn tối thiểu (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={form.minOrderAmount}
                    onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Số ghế tối thiểu</label>
                  <input
                    type="number"
                    min={1}
                    value={form.minSeats}
                    onChange={(e) => setForm((f) => ({ ...f, minSeats: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-white/60 block mb-1">Gắn Affiliate Đại lý / KOL</label>
                  <select
                    value={form.affiliateUserId}
                    onChange={(e) => setForm((f) => ({ ...f, affiliateUserId: e.target.value }))}
                    className="w-full px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-white"
                  >
                    <option value="">Không gắn (Mã chung)</option>
                    {agents
                      .filter((a) => a.role !== 'checkin')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({a.refCode})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#080E18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs text-white cursor-pointer"
              >
                Hủy
              </button>
              <button type="submit" className="gold-cta px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                {editingId ? 'Lưu cập nhật' : 'Tạo mã ưu đãi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
