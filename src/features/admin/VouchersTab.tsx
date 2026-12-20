import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgePercent,
  Copy,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { adminApi } from '@/services/adminApi';
import { AdminModalPortal } from './AdminModalPortal';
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
      maxUses: v.maxUses && v.maxUses > 0 ? String(v.maxUses) : '',
      maxUsesPerPhone: v.maxUsesPerPhone && v.maxUsesPerPhone > 0 ? String(v.maxUsesPerPhone) : '',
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
      maxUses: form.maxUses.trim() ? Number(form.maxUses) : 0,
      maxUsesPerPhone: form.maxUsesPerPhone.trim() ? Number(form.maxUsesPerPhone) : 0,
      affiliateUserId: form.affiliateUserId ? Number(form.affiliateUserId) : null,
      active: form.active,
    };

    const res = editingId
      ? await adminApi.updateVoucher(editingId, payload)
      : await adminApi.createVoucher(payload);

    if (res.ok) {
      flash(editingId ? `Đã cập nhật mã ${payload.code}.` : `Đã tạo mã ưu đãi ${payload.code}.`);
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A]">Mã giảm giá</h1>
          <p className="text-[13.5px] text-[#475569] mt-1">
            Thiết lập ưu đãi theo từng suất diễn, hạng ghế, khung ngày hiệu lực và gắn mã đối tác Affiliate.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="apple-btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-[#334155] ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            Làm mới
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="apple-btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} /> Tạo mã giảm giá
            </button>
          )}
        </div>
      </div>

      {/* 4 High-Contrast KPI Cards (2x2 compact grid on Mobile) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="apple-card p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155]">Đang hoạt động</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Tag className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[20px] sm:text-[26px] font-bold text-[#0F172A]">
            {summary.active}
            <span className="text-[12px] sm:text-[14px] font-semibold text-[#64748B] ml-1">/ {vouchers.length}</span>
          </div>
        </div>
        <div className="apple-card p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155]">Lượt áp dụng</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EEF2FF] border border-[#C7D2FE] text-[#4338CA] flex items-center justify-center shrink-0">
              <BadgePercent className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[20px] sm:text-[26px] font-bold text-[#0F172A]">{summary.totalUses}</div>
        </div>
        <div className="apple-card p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155]">Ngân sách giảm</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[19px] sm:text-[26px] font-bold text-[#B45309] truncate">{fmtVnd(summary.totalDiscount)}</div>
        </div>
        <div className="apple-card p-3.5 sm:p-5 space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155]">Doanh thu về</span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[19px] sm:text-[26px] font-bold text-[#047857] truncate">{fmtVnd(summary.totalRevenue)}</div>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-3 rounded-xl bg-[#0F172A] text-white text-[13px] font-semibold shadow-md">
          {toast}
        </div>
      )}

      {/* Table Card */}
      <div className="apple-card overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={2} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm mã hoặc mô tả..."
                className="w-full pl-9 pr-3 py-2 text-[13px]"
              />
            </div>
            <select
              value={filterShowId}
              onChange={(e) => setFilterShowId(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-[13px]"
            >
              <option value="ALL">Tất cả suất diễn</option>
              {shows.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.artist} ({s.dateLabel})
                </option>
              ))}
            </select>
          </div>
          <span className="text-[11.5px] sm:text-[12px] font-semibold text-[#475569]">Đồng bộ trực tiếp với cổng thanh toán</span>
        </div>

        {/* Mobile Voucher Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {filteredVouchers.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#475569] font-medium">
              Chưa có mã giảm giá nào phù hợp bộ lọc.
            </div>
          ) : (
            filteredVouchers.map((v) => (
              <div key={v.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-[15px] text-[#0F172A]">{v.code}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(v.code);
                          flash(`Đã sao chép mã ${v.code}`);
                        }}
                        className="w-8 h-8 rounded-lg text-[#475569] hover:text-[#0071E3] hover:bg-[#EFF6FF] inline-flex items-center justify-center cursor-pointer"
                        aria-label={`Sao chép mã ${v.code}`}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                          v.active
                            ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                            : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#64748B]'
                        }`}
                      >
                        {v.active ? 'Đang bật' : 'Tạm tắt'}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#475569] mt-0.5">{v.label}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-[15px] text-[#0071E3] tabular-nums">
                      {v.discountType === 'percent' ? `−${v.discountValue}%` : `−${fmtVnd(v.discountValue)}`}
                    </div>
                    <div className="text-[11px] font-medium text-[#475569] tabular-nums">
                      Dùng {v.usedCount}/{v.maxUses > 0 ? v.maxUses : '∞'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 text-[11px]">
                  {v.showIds.length === 0 ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] font-semibold">
                      Tất cả suất diễn
                    </span>
                  ) : (
                    v.showIds.map((sid) => (
                      <span key={sid} className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-semibold">
                        {showMap.get(sid)?.artist || sid}
                      </span>
                    ))
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] font-medium">
                    {v.validFrom || 'Ngay'} → {v.validTo || '∞'}
                  </span>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.updateVoucher(v.id, { active: !v.active });
                        void load();
                      }}
                      className="apple-btn-secondary flex-1 py-2 text-[12px] cursor-pointer"
                    >
                      {v.active ? 'Tạm tắt mã' : 'Bật lại mã'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="apple-btn-secondary px-3 py-2 text-[12px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Sửa
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Xóa mã giảm giá ${v.code}?`)) return;
                        await adminApi.deleteVoucher(v.id);
                        flash(`Đã xóa mã ${v.code}.`);
                        void load();
                      }}
                      className="px-3 py-2 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12px] cursor-pointer"
                      title="Xóa mã"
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
                <th className="px-5 py-3">Mã ưu đãi</th>
                <th className="px-4 py-3">Mức giảm</th>
                <th className="px-4 py-3">Phạm vi áp dụng</th>
                <th className="px-4 py-3">Hiệu lực &amp; Điều kiện</th>
                <th className="px-4 py-3 text-right">Đã dùng</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                {isAdmin && <th className="px-5 py-3 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="p-10 text-center text-[#475569] font-medium">
                    Chưa có mã giảm giá nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#0F172A] text-[14px]">{v.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(v.code);
                            flash(`Đã sao chép mã ${v.code}`);
                          }}
                          className="p-1 rounded-md text-[#475569] hover:text-[#0071E3] hover:bg-[#EFF6FF] cursor-pointer"
                          title="Sao chép mã"
                        >
                          <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>
                      <div className="text-[12.5px] text-[#475569] mt-0.5">{v.label}</div>
                      {v.affiliateName && (
                        <div className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0071E3] mt-1">
                          <UserCheck className="w-3.5 h-3.5" /> {v.affiliateName} ({v.affiliateRefCode})
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-bold text-[#0F172A] tabular-nums">
                        {v.discountType === 'percent' ? `−${v.discountValue}%` : `−${fmtVnd(v.discountValue)}`}
                      </div>
                      {v.maxDiscountAmount != null && v.discountType === 'percent' && (
                        <div className="text-[12px] font-medium text-[#475569] tabular-nums">
                          Tối đa {fmtVnd(v.maxDiscountAmount)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {v.showIds.length === 0 ? (
                          <span className="px-2.5 py-0.5 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[#1E293B] text-[11.5px] font-semibold">
                            Tất cả suất diễn
                          </span>
                        ) : (
                          v.showIds.map((sid) => (
                            <span
                              key={sid}
                              className="px-2.5 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11.5px] font-semibold"
                            >
                              {showMap.get(sid)?.artist || sid}
                            </span>
                          ))
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {v.applicableTiers.length === 0 ? (
                          <span className="text-[12px] font-medium text-[#475569]">Mọi hạng ghế</span>
                        ) : (
                          v.applicableTiers.map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white"
                              style={{ backgroundColor: TIER_META[t].color }}
                            >
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-[12.5px] text-[#334155] space-y-0.5">
                      <div className="tabular-nums font-semibold text-[#0F172A]">
                        {v.validFrom || 'Ngay lập tức'} → {v.validTo || 'Không giới hạn'}
                      </div>
                      <div className="text-[12px] font-medium text-[#475569]">
                        {v.minSeats > 1 ? `Từ ${v.minSeats} ghế` : 'Từ 1 ghế'}
                        {v.minOrderAmount > 0 ? ` • Đơn ≥ ${fmtVnd(v.minOrderAmount)}` : ''}
                        {v.maxUsesPerPhone > 0 ? ` • ${v.maxUsesPerPhone} lần/SĐT` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="font-bold text-[#0F172A] tabular-nums">
                        {v.usedCount}
                        <span className="text-[#475569] font-medium">
                          {' '}
                          / {v.maxUses && v.maxUses > 0 ? v.maxUses : '∞'}
                        </span>
                      </div>
                      {(v.totalDiscountGiven ?? 0) > 0 && (
                        <div className="text-[12px] font-medium text-[#475569] tabular-nums">
                          −{fmtVnd(v.totalDiscountGiven ?? 0)}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateVoucher(v.id, { active: !v.active });
                            void load();
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border cursor-pointer transition ${
                            v.active
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857] hover:bg-[#D1FAE5]'
                              : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] hover:bg-[#E2E8F0]'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${v.active ? 'bg-[#10B981]' : 'bg-[#64748B]'}`} />
                          {v.active ? 'Đang bật' : 'Tạm tắt'}
                        </button>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border ${
                            v.active
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                              : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                          }`}
                        >
                          {v.active ? 'Đang bật' : 'Tạm tắt'}
                        </span>
                      )}
                    </td>

                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            className="p-1.5 rounded-lg text-[#334155] hover:text-[#0071E3] hover:bg-[#EFF6FF] cursor-pointer"
                            title="Sửa mã"
                          >
                            <Edit3 className="w-4 h-4" strokeWidth={2} />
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
                            className="p-1.5 rounded-lg text-[#334155] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                            title="Xóa mã"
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

      {/* Create / Edit Voucher Modal — Full-Size iOS Bottom Sheet on Mobile */}
      {modalOpen && (
        <AdminModalPortal onClose={() => setModalOpen(false)}>
          <div className="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setModalOpen(false)}
            />
            <form
              onSubmit={handleSave}
              className="admin-sheet-enter relative z-10 w-full sm:max-w-2xl bg-white rounded-t-[26px] sm:rounded-2xl border-t sm:border border-[#CBD5E1] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            >
              <div className="sm:hidden pt-2.5 pb-1 bg-[#F8FAFC]">
                <div className="admin-sheet-handle" />
              </div>
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between shrink-0">
                <h3 className="text-[16.5px] font-bold text-[#0F172A]">
                  {editingId ? `Chỉnh sửa mã ${form.code}` : 'Tạo mã giảm giá mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#E2E8F0]/80 text-[#0F172A] hover:bg-[#CBD5E1] flex items-center justify-center cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto admin-scroll-body p-4 sm:p-6 space-y-4 text-[13px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Mã Voucher *</label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/\s+/g, '') }))}
                    placeholder="VD: MOMANG20"
                    className="w-full px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Mô tả ưu đãi *</label>
                  <input
                    required
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="VD: Giảm 20% tối đa 200k"
                    className="w-full px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Loại giảm</label>
                  <select
                    value={form.discountType}
                    onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as 'percent' | 'fixed' }))}
                    className="w-full px-3 py-2"
                  >
                    <option value="percent">Theo phần trăm (%)</option>
                    <option value="fixed">Số tiền cố định (VNĐ)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">
                    Giá trị ({form.discountType === 'percent' ? '%' : 'VNĐ'}) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={form.discountType === 'percent' ? 100 : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm((f) => ({ ...f, discountValue: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Trần giảm tối đa (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    disabled={form.discountType === 'fixed'}
                    value={form.maxDiscountAmount}
                    onChange={(e) => setForm((f) => ({ ...f, maxDiscountAmount: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-3 py-2 tabular-nums disabled:opacity-45"
                  />
                </div>
              </div>

              <div className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F172A]">Phạm vi suất diễn</span>
                  <label className="flex items-center gap-2 text-[12.5px] font-semibold text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allShows}
                      onChange={(e) => setForm((f) => ({ ...f, allShows: e.target.checked }))}
                    />
                    Áp dụng tất cả suất diễn
                  </label>
                </div>
                {!form.allShows && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {shows.map((sh) => {
                      const checked = form.showIds.includes(sh.id);
                      return (
                        <label
                          key={sh.id}
                          className={`px-3 py-2 rounded-lg border flex items-center gap-2 cursor-pointer text-[12.5px] ${
                            checked
                              ? 'bg-[#EFF6FF] border-[#0071E3] text-[#1D4ED8] font-bold'
                              : 'bg-white border-[#CBD5E1] text-[#334155] font-medium'
                          }`}
                        >
                          <input type="checkbox" checked={checked} onChange={() => toggleShowId(sh.id)} />
                          <span className="truncate">
                            {sh.artist} — {sh.dateLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F172A]">Hạng ghế áp dụng</span>
                  <span className="text-[12px] font-medium text-[#475569]">Bỏ chọn hết = mọi hạng</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => {
                    const selected = form.applicableTiers.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTier(t)}
                        className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold border transition cursor-pointer ${
                          selected
                            ? 'text-white border-transparent'
                            : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#94A3B8]'
                        }`}
                        style={selected ? { backgroundColor: TIER_META[t].color } : undefined}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Từ ngày</label>
                  <input
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
                    className="w-full px-2.5 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Đến hết ngày</label>
                  <input
                    type="date"
                    value={form.validTo}
                    onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))}
                    className="w-full px-2.5 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Tổng lượt tối đa</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUses}
                    onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-2.5 py-2 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Tối đa / SĐT</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUsesPerPhone}
                    onChange={(e) => setForm((f) => ({ ...f, maxUsesPerPhone: e.target.value }))}
                    placeholder="Không giới hạn"
                    className="w-full px-2.5 py-2 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Đơn tối thiểu (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={form.minOrderAmount}
                    onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Số ghế tối thiểu</label>
                  <input
                    type="number"
                    min={1}
                    value={form.minSeats}
                    onChange={(e) => setForm((f) => ({ ...f, minSeats: Number(e.target.value) }))}
                    className="w-full px-3 py-2 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[12.5px] font-semibold text-[#334155] block">Gắn đối tác Affiliate</label>
                  <select
                    value={form.affiliateUserId}
                    onChange={(e) => setForm((f) => ({ ...f, affiliateUserId: e.target.value }))}
                    className="w-full px-3 py-2"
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

              <div className="px-4 sm:px-6 pt-3.5 pb-safe sm:py-4 bg-[#F8FAFC] border-t border-[#CBD5E1] grid grid-cols-2 sm:flex sm:justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="apple-btn-secondary min-h-[44px] sm:min-h-0 px-4 py-2 text-[13.5px] sm:text-[13px] cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="apple-btn-primary min-h-[44px] sm:min-h-0 px-5 py-2 text-[13.5px] sm:text-[13px] cursor-pointer">
                  {editingId ? 'Lưu cập nhật' : 'Tạo mã ưu đãi'}
                </button>
              </div>
            </form>
          </div>
        </AdminModalPortal>
      )}
    </div>
  );
}
