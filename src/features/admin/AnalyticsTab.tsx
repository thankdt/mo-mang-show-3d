import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Armchair,
  Banknote,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { adminApi } from '@/services/adminApi';
import type { AdminUser, ShowEvent, TicketTier } from '@/types/venue';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  agency: 'Đại lý',
  sales: 'NV Kinh doanh',
  ctv: 'Cộng tác viên',
  checkin: 'Soát vé',
};

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

export function AnalyticsTab({
  shows,
  liveTick,
  user,
}: {
  shows: ShowEvent[];
  liveTick: number;
  user: AdminUser;
}) {
  const [selectedShowId, setSelectedShowId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.getAnalytics>> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getAnalytics(selectedShowId);
    if (res.ok) setData(res);
    setLoading(false);
  }, [selectedShowId]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const kpi = data?.kpi;

  return (
    <div className="space-y-5">
      {/* Header & Show Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[#F9DE91]">05. Giám sát hoạt động thời gian thực</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE SYNC
            </span>
          </div>
          <p className="text-xs text-white/60 mt-0.5">
            Tự động cập nhật khi PayOS báo thanh toán hoặc Mobile App quét QR của anh Huy xác nhận khách vào cửa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedShowId}
            onChange={(e) => setSelectedShowId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0D1522] border border-white/15 text-xs text-white focus:border-[#E8B951] outline-none"
          >
            <option value="ALL">Tất cả suất diễn ({shows.length})</option>
            {shows.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.artist} — {sh.dateLabel}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs text-[#F9DE91] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        </div>
      </div>

      {/* 4 Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl p-4 bg-[#0D1522] border border-[#E8B951]/35">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Doanh thu đã thu</span>
            <Banknote className="w-4 h-4 text-[#E8B951]" />
          </div>
          <div className="text-2xl font-bold text-[#F9DE91] mt-2">{fmtVnd(kpi?.paidRevenue ?? 0)}</div>
          <div className="text-[11px] text-white/55 mt-1">
            {kpi?.paidOrders ?? 0} đơn đã thanh toán • Chờ thu: {fmtVnd(kpi?.pendingRevenue ?? 0)}
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Vé đã bán</span>
            <Ticket className="w-4 h-4 text-pink-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-2">
            {kpi?.soldTickets ?? 0}
            <span className="text-xs font-normal text-white/45 ml-1">/ {kpi?.capacity ?? 876}</span>
          </div>
          <div className="text-[11px] text-white/55 mt-1">
            Hoa hồng phân tầng: <strong className="text-amber-300">{fmtVnd(kpi?.totalCommission ?? 0)}</strong>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-emerald-500/35">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Lượt vào cửa (Check-in)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-300 mt-2">
            {kpi?.checkedInTickets ?? 0}
            <span className="text-xs font-normal text-white/50 ml-1">
              ({kpi?.checkinRatePct ?? 0}%)
            </span>
          </div>
          <div className="text-[11px] text-emerald-200/70 mt-1">
            Đồng bộ trực tiếp từ Quầy Web &amp; App QR anh Huy
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Ghế còn trống</span>
            <Armchair className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-sky-300 mt-2">{kpi?.availableSeats ?? 0}</div>
          <div className="text-[11px] text-white/55 mt-1">
            Đang giữ chỗ PayOS: <strong className="text-amber-300">{kpi?.lockedSeats ?? 0} ghế</strong>
          </div>
        </div>
      </div>

      {/* UX-8 FIX: 4-Tier Revenue & Check-in Breakdown (VVIP / VIP / Standard / Economy) */}
      <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Ticket className="w-4 h-4 text-[#E8B951]" /> Phân bổ doanh thu &amp; vé bán theo 4 hạng ghế
          </div>
          <span className="text-[11px] text-white/50">
            Tổng {kpi?.soldTickets ?? 0} vé đã phát hành
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((tier) => {
            const row = (data?.tierBreakdown ?? []).find((t) => t.tier === tier);
            const sold = row?.soldTickets ?? 0;
            const rev = row?.revenue ?? 0;
            const checked = row?.checkedInTickets ?? 0;
            const sharePct =
              (kpi?.soldTickets ?? 0) > 0 ? Math.round((sold / Math.max(1, kpi?.soldTickets ?? 1)) * 100) : 0;
            const meta = TIER_META[tier];
            return (
              <div key={tier} className="rounded-xl p-3 bg-black/35 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    {meta.label}
                  </span>
                  <span className="text-[10.5px] font-semibold text-white/60">{sharePct}%</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-base font-bold text-[#F9DE91]">{fmtVnd(rev)}</span>
                  <span className="text-[11px] text-white/75 font-semibold">{sold} vé</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, sharePct)}%`, backgroundColor: meta.color }}
                  />
                </div>
                <div className="text-[10px] text-emerald-300/80">
                  Đã vào cửa: <b>{checked}</b> / {sold} vé
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Show Breakdown Table */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <TrendingUp className="w-4 h-4 text-[#E8B951]" /> Thống kê theo từng suất diễn
          </div>
          <span className="text-[11px] text-white/50">876 ghế/suất</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Suất diễn</th>
                <th className="px-3 py-2.5 text-right">Doanh thu</th>
                <th className="px-3 py-2.5 text-right">Vé bán</th>
                <th className="px-3 py-2.5 text-right">Đã vào cửa</th>
                <th className="px-3 py-2.5 text-right">Còn trống</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(data?.showBreakdown ?? []).map((row) => (
                <tr key={row.showId} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-white">{row.artist}</div>
                    <div className="text-[10.5px] text-white/50">{row.dateLabel}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#F9DE91]">{fmtVnd(row.revenue)}</td>
                  <td className="px-3 py-2.5 text-right text-white font-semibold">{row.soldTickets}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-300 font-semibold">{row.checkedInTickets}</td>
                  <td className="px-3 py-2.5 text-right text-sky-300">{row.availableSeats}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        row.status === 'open'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : row.status === 'paused'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-white/10 text-white/50'
                      }`}
                    >
                      {row.status === 'open' ? 'Đang mở bán' : row.status === 'paused' ? 'Tạm dừng' : 'Kết thúc'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2-Column Bottom: Agency Performance Leaderboard + Live Gate Check-in Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Users className="w-4 h-4 text-[#E8B951]" /> Kết quả bán vé theo Đại lý / Sales / CTV
            </div>
            <span className="text-[10px] text-white/50">Phạm vi: {ROLE_LABELS[user.role]}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
                <tr>
                  <th className="px-3.5 py-2">Người bán</th>
                  <th className="px-2.5 py-2">Mã Ref</th>
                  <th className="px-2.5 py-2 text-right">Vé</th>
                  <th className="px-3 py-2 text-right">Doanh thu</th>
                  <th className="px-3 py-2 text-right">Hoa hồng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(data?.agentPerformance ?? []).map((ag) => (
                  <tr key={ag.id} className="hover:bg-white/[0.03]">
                    <td className="px-3.5 py-2">
                      <div className="font-semibold text-white">{ag.fullName}</div>
                      <div className="text-[10px] text-white/50">
                        {ROLE_LABELS[ag.role] || ag.role} ({ag.commissionRate}%)
                      </div>
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-[#F9DE91]">{ag.refCode}</td>
                    <td className="px-2.5 py-2 text-right font-semibold text-white">{ag.ticketsSold ?? 0}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="font-bold text-[#F9DE91]">{fmtVnd(ag.revenue ?? 0)}</div>
                      {typeof ag.directRevenue === 'number' && ag.directRevenue !== (ag.revenue ?? 0) && (
                        <div className="text-[9.5px] text-white/50">Trực tiếp: {fmtVnd(ag.directRevenue)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-emerald-300">{fmtVnd(ag.commission ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Activity className="w-4 h-4 text-emerald-400" /> Luồng soát vé vào cửa gần nhất
            </div>
            <span className="text-[10px] text-emerald-300 flex items-center gap-1">
              <Smartphone className="w-3 h-3" /> App Huy + Quầy Web
            </span>
          </div>
          <div className="divide-y divide-white/5 max-h-[320px] overflow-y-auto">
            {(data?.recentCheckins ?? []).length === 0 ? (
              <div className="p-6 text-center text-xs text-white/45">
                Chưa có lượt quét QR nào — khi quầy web hoặc Mobile App của anh Huy quét vé sẽ xuất hiện tại đây ngay lập tức.
              </div>
            ) : (
              (data?.recentCheckins ?? []).map((log) => {
                const isOk = log.result === 'success';
                const isMobileApp = String(log.device_id || '').toLowerCase().includes('mobile') || String(log.device_id || '').toLowerCase().includes('huy');
                return (
                  <div key={log.id} className="px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                            isOk
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : log.result === 'already_checked_in'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {isOk ? 'VÀO CỬA' : log.result}
                        </span>
                        {log.seat_id && <span className="font-bold text-white">Ghế {log.seat_id}</span>}
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-white/75">
                          {isMobileApp ? '📱 App Huy' : '💻 Quầy Web'} • {log.gate_name}
                        </span>
                      </div>
                      <div className="text-[11px] text-white/65 mt-0.5 truncate">{log.message}</div>
                    </div>
                    <div className="text-right shrink-0 text-[10px] text-white/45">
                      <div>{new Date(log.scanned_at).toLocaleTimeString('vi-VN')}</div>
                      <div className="truncate max-w-[90px]">{log.staff_name}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
