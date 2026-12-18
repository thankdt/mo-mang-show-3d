import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Armchair,
  Banknote,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Layers,
  Percent,
  RefreshCw,
  Smartphone,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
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

const CHANNEL_META: Record<string, { label: string; color: string }> = {
  direct: { label: 'Khách tự đặt (Direct)', color: '#E8B951' },
  agency: { label: 'Đại lý (Agency)', color: '#A855F7' },
  sales: { label: 'NV Kinh doanh', color: '#38BDF8' },
  ctv: { label: 'Cộng tác viên (CTV)', color: '#10B981' },
};

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtVnd(n: number) {
  return `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;
}

function fmtCompactVnd(n: number) {
  const v = Math.round(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}tỷ`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}tr`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return `${v}đ`;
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
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [chartMetric, setChartMetric] = useState<'revenue' | 'tickets'>('revenue');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.getAnalytics>> | null>(null);

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      const today = toLocalYmd(now);
      setFromDate(today);
      setToDate(today);
    } else if (preset === '7d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setFromDate(toLocalYmd(start));
      setToDate(toLocalYmd(now));
    } else if (preset === '30d') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      setFromDate(toLocalYmd(start));
      setToDate(toLocalYmd(now));
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getAnalytics({
      showId: selectedShowId,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    });
    if (res.ok) setData(res);
    setLoading(false);
  }, [selectedShowId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load, liveTick]);

  const kpi = data?.kpi;
  const dailySeries = useMemo(() => data?.dailySeries ?? [], [data?.dailySeries]);
  const channelBreakdown = useMemo(() => data?.channelBreakdown ?? [], [data?.channelBreakdown]);

  const maxChartVal = useMemo(() => {
    if (dailySeries.length === 0) return 1;
    return Math.max(
      1,
      ...dailySeries.map((d) => (chartMetric === 'revenue' ? d.revenue : d.tickets))
    );
  }, [dailySeries, chartMetric]);

  const totalChannelRev = useMemo(
    () => channelBreakdown.reduce((s, c) => s + (c.revenue || 0), 0),
    [channelBreakdown]
  );

  const occupancyPct =
    (kpi?.capacity ?? 0) > 0
      ? Math.min(100, Math.round(((kpi?.soldTickets ?? 0) / Math.max(1, kpi?.capacity ?? 1)) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Header & Show/Date Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-[#F9DE91]">Tổng quan &amp; Báo cáo Doanh thu</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE SYNC
              </span>
            </div>
            <p className="text-xs text-white/60 mt-0.5">
              Theo dõi thực thu ròng sau Voucher &amp; Hoa hồng phân tầng, tốc độ bán vé theo ngày và lượt vào cửa trực tiếp từ App Huy.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

        {/* Date Range Quick Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#0D1522] border border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-white/55 flex items-center gap-1 mr-1">
              <CalendarRange className="w-3.5 h-3.5 text-[#E8B951]" /> Kỳ báo cáo:
            </span>
            {(
              [
                ['all', 'Toàn bộ'],
                ['today', 'Hôm nay'],
                ['7d', '7 ngày'],
                ['30d', '30 ngày'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  datePreset === key
                    ? 'bg-[#E8B951] text-[#141008]'
                    : 'bg-white/[0.05] text-white/75 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setDatePreset('custom');
              }}
              aria-label="Từ ngày"
              className="px-2.5 py-1 rounded-lg bg-black/45 border border-white/15 text-[11px] text-white focus:border-[#E8B951] outline-none"
            />
            <span className="text-white/40 text-[11px]">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setDatePreset('custom');
              }}
              aria-label="Đến ngày"
              className="px-2.5 py-1 rounded-lg bg-black/45 border border-white/15 text-[11px] text-white focus:border-[#E8B951] outline-none"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="text-[11px] text-white/55 hover:text-[#F9DE91] cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-[#16130B] via-[#0F1726] to-[#0D1522] border border-[#E8B951]/40">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span>Doanh thu thu vào</span>
            <Banknote className="w-4 h-4 text-[#E8B951]" />
          </div>
          <div className="text-2xl font-bold text-[#F9DE91] mt-2">{fmtVnd(kpi?.paidRevenue ?? 0)}</div>
          <div className="text-[11px] text-white/55 mt-1">
            {kpi?.paidOrders ?? 0} đơn đã thu • Chờ PayOS: <span className="text-amber-300">{fmtVnd(kpi?.pendingRevenue ?? 0)}</span>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-emerald-500/35">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span>Thực thu ròng (Sau HH)</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-300 mt-2">{fmtVnd(kpi?.netRevenue ?? 0)}</div>
          <div className="text-[11px] text-white/55 mt-1">
            Voucher: <span className="text-pink-300">-{fmtVnd(kpi?.totalVoucherDiscount ?? 0)}</span> • HH:{' '}
            <span className="text-amber-300">-{fmtVnd(kpi?.totalCommission ?? 0)}</span>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span>Vé bán &amp; Lấp đầy</span>
            <Ticket className="w-4 h-4 text-pink-400" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-2xl font-bold text-white">{kpi?.soldTickets ?? 0}</span>
            <span className="text-xs text-white/45">/ {kpi?.capacity ?? 876} ({occupancyPct}%)</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#E8B951] to-pink-500 transition-all duration-500"
              style={{ width: `${occupancyPct}%` }}
            />
          </div>
          <div className="text-[10.5px] text-white/55 mt-1.5 flex items-center justify-between">
            <span>Còn trống: <strong className="text-sky-300">{kpi?.availableSeats ?? 0}</strong></span>
            <span>Đang giữ: <strong className="text-amber-300">{kpi?.lockedSeats ?? 0}</strong></span>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#0D1522] border border-sky-500/30">
          <div className="flex items-center justify-between text-xs text-white/65">
            <span>Lượt vào cửa (Check-in)</span>
            <CheckCircle2 className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-sky-300 mt-2">
            {kpi?.checkedInTickets ?? 0}
            <span className="text-xs font-normal text-white/55 ml-1.5">({kpi?.checkinRatePct ?? 0}%)</span>
          </div>
          <div className="text-[11px] text-white/55 mt-1 flex items-center gap-1">
            <Armchair className="w-3 h-3 text-sky-400" /> Đồng bộ trực tiếp App Huy &amp; Quầy Web
          </div>
        </div>
      </div>

      {/* Financial Waterfall Summary Strip */}
      <div className="rounded-2xl p-3.5 bg-[#0D1522] border border-white/10">
        <div className="text-[11px] font-bold uppercase tracking-wider text-white/55 mb-2.5 flex items-center gap-1.5">
          <Percent className="w-3.5 h-3.5 text-[#E8B951]" /> Dòng tiền đối soát (Giá gốc → Voucher → Hoa hồng ĐL/CTV → Thực thu ròng)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="rounded-xl p-2.5 bg-black/35 border border-white/8">
            <div className="text-[10px] text-white/50">1. Tổng giá vé gốc</div>
            <div className="font-bold text-white text-sm mt-0.5">{fmtVnd(kpi?.grossSubtotal ?? 0)}</div>
          </div>
          <div className="rounded-xl p-2.5 bg-black/35 border border-pink-500/20">
            <div className="text-[10px] text-pink-300/80">2. Trừ Voucher KM</div>
            <div className="font-bold text-pink-300 text-sm mt-0.5">-{fmtVnd(kpi?.totalVoucherDiscount ?? 0)}</div>
          </div>
          <div className="rounded-xl p-2.5 bg-black/35 border border-[#E8B951]/25">
            <div className="text-[10px] text-[#F9DE91]/80">3. Doanh thu khách trả</div>
            <div className="font-bold text-[#F9DE91] text-sm mt-0.5">{fmtVnd(kpi?.paidRevenue ?? 0)}</div>
          </div>
          <div className="rounded-xl p-2.5 bg-black/35 border border-amber-500/20">
            <div className="text-[10px] text-amber-300/80">4. Trừ Hoa hồng (TT + Override)</div>
            <div className="font-bold text-amber-300 text-sm mt-0.5">-{fmtVnd(kpi?.totalCommission ?? 0)}</div>
            <div className="text-[9.5px] text-white/45">
              TT: {fmtCompactVnd(kpi?.sellerCommission ?? 0)} • ĐL: {fmtCompactVnd(kpi?.agencyOverrideCommission ?? 0)}
            </div>
          </div>
          <div className="rounded-xl p-2.5 bg-emerald-500/12 border border-emerald-400/35 col-span-2 sm:col-span-1">
            <div className="text-[10px] text-emerald-300">5. Thực thu ròng Show</div>
            <div className="font-bold text-emerald-300 text-sm mt-0.5">{fmtVnd(kpi?.netRevenue ?? 0)}</div>
          </div>
        </div>
      </div>

      {/* 2-Column Visual Analytics: Daily Revenue/Tickets Bar Chart + Sales Channel Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl p-4 bg-[#0D1522] border border-white/10 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#E8B951]" /> Biểu đồ bán vé theo ngày
            </div>
            <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10 text-[11px]">
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  chartMetric === 'revenue' ? 'bg-[#E8B951] text-[#141008]' : 'text-white/65 hover:text-white'
                }`}
              >
                Doanh thu
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('tickets')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  chartMetric === 'tickets' ? 'bg-[#E8B951] text-[#141008]' : 'text-white/65 hover:text-white'
                }`}
              >
                Số vé
              </button>
            </div>
          </div>

          {dailySeries.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-white/45 rounded-xl bg-black/25 border border-dashed border-white/10">
              Chưa có đơn hàng đã thanh toán trong khoảng thời gian đã chọn.
            </div>
          ) : (
            <div className="h-48 pt-4 px-2 pb-1 rounded-xl bg-black/25 border border-white/5 flex items-end gap-2 overflow-x-auto">
              {dailySeries.map((pt) => {
                const val = chartMetric === 'revenue' ? pt.revenue : pt.tickets;
                const pct = Math.max(8, Math.round((val / maxChartVal) * 100));
                const shortDay = pt.date.slice(5); // MM-DD
                return (
                  <div
                    key={pt.date}
                    className="flex-1 min-w-[38px] max-w-[68px] h-full flex flex-col items-center justify-end gap-1 group"
                    title={`${pt.date}: ${fmtVnd(pt.revenue)} • ${pt.tickets} vé (${pt.orders} đơn) • Ròng: ${fmtVnd(pt.netRevenue)}`}
                  >
                    <div className="text-[9.5px] font-bold text-[#F9DE91] opacity-85 group-hover:opacity-100 whitespace-nowrap">
                      {chartMetric === 'revenue' ? fmtCompactVnd(pt.revenue) : `${pt.tickets}v`}
                    </div>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className="w-full max-w-[34px] rounded-t-lg bg-gradient-to-t from-[#B88628] via-[#E8B951] to-[#F9DE91] group-hover:brightness-115 transition-all duration-300 shadow-[0_0_12px_rgba(232,185,81,0.25)]"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[9.5px] font-mono text-white/55">{shortDay}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Channel Mix Breakdown */}
        <div className="lg:col-span-5 rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E8B951]" /> Tỷ trọng theo Kênh bán
            </div>
            <span className="text-[10.5px] text-white/50">{fmtVnd(totalChannelRev)}</span>
          </div>

          <div className="space-y-2.5">
            {(['direct', 'agency', 'sales', 'ctv'] as const).map((chKey) => {
              const row = channelBreakdown.find((c) => c.channel === chKey);
              const rev = row?.revenue ?? 0;
              const tickets = row?.tickets ?? 0;
              const orders = row?.orders ?? 0;
              const pct = totalChannelRev > 0 ? Math.round((rev / totalChannelRev) * 100) : 0;
              const meta = CHANNEL_META[chKey];
              return (
                <div key={chKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-white/85 font-medium">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-bold text-[#F9DE91]">
                      {fmtVnd(rev)} <span className="text-white/50 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/8 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: meta.color }}
                    />
                  </div>
                  <div className="text-[10px] text-white/45 flex justify-between">
                    <span>{orders} đơn hàng</span>
                    <span>{tickets} vé</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4-Tier Revenue & Check-in Breakdown */}
      <div className="rounded-2xl p-4 bg-[#0D1522] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Ticket className="w-4 h-4 text-[#E8B951]" /> Phân bổ doanh thu &amp; vé bán theo 4 hạng ghế
          </div>
          <span className="text-[11px] text-white/50">Tổng {kpi?.soldTickets ?? 0} vé đã phát hành</span>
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

      {/* Show Breakdown Table V2 (with Voucher, Commission & Net Revenue!) */}
      <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <TrendingUp className="w-4 h-4 text-[#E8B951]" /> Thống kê tài chính theo từng suất diễn
          </div>
          <span className="text-[11px] text-white/50">876 ghế/suất</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-black/30 text-white/60 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-2.5">Suất diễn</th>
                <th className="px-3 py-2.5 text-right">Doanh thu</th>
                <th className="px-3 py-2.5 text-right">Voucher</th>
                <th className="px-3 py-2.5 text-right">Hoa hồng</th>
                <th className="px-3 py-2.5 text-right">Thực thu ròng</th>
                <th className="px-3 py-2.5 text-right">Vé / Vào cửa</th>
                <th className="px-3 py-2.5 text-right">Trống</th>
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
                  <td className="px-3 py-2.5 text-right text-pink-300">
                    {row.discount > 0 ? `-${fmtVnd(row.discount)}` : '0đ'}
                  </td>
                  <td className="px-3 py-2.5 text-right text-amber-300">
                    {row.commission > 0 ? `-${fmtVnd(row.commission)}` : '0đ'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-300">{fmtVnd(row.netRevenue)}</td>
                  <td className="px-3 py-2.5 text-right">
                    <span className="font-semibold text-white">{row.soldTickets}</span>
                    <span className="text-emerald-300 text-[10.5px] ml-1">/ {row.checkedInTickets}</span>
                  </td>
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

      {/* 2-Column Bottom: Agency Performance Leaderboard (Direct + Override!) + Live Gate Check-in Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0D1522] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Users className="w-4 h-4 text-[#E8B951]" /> Kết quả bán vé Đại lý / Sales / CTV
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
                  <th className="px-3 py-2 text-right">HH (TT + Override)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(data?.agentPerformance ?? []).map((ag) => (
                  <tr key={ag.id} className="hover:bg-white/[0.03]">
                    <td className="px-3.5 py-2">
                      <div className="font-semibold text-white">{ag.fullName}</div>
                      <div className="text-[10px] text-white/50">
                        {ROLE_LABELS[ag.role] || ag.role} (Mặc định {ag.commissionRate}%)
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
                    <td className="px-3 py-2 text-right">
                      <div className="font-bold text-emerald-300">{fmtVnd(ag.commission ?? 0)}</div>
                      {(ag.overrideCommission ?? 0) > 0 && (
                        <div className="text-[9.5px] text-purple-300">
                          TT {fmtCompactVnd(ag.directCommission ?? 0)} + Override {fmtCompactVnd(ag.overrideCommission ?? 0)}
                        </div>
                      )}
                    </td>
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
          <div className="divide-y divide-white/5 max-h-[340px] overflow-y-auto">
            {(data?.recentCheckins ?? []).length === 0 ? (
              <div className="p-6 text-center text-xs text-white/45">
                Chưa có lượt quét QR nào — khi quầy web hoặc Mobile App của anh Huy quét vé sẽ xuất hiện tại đây ngay lập tức.
              </div>
            ) : (
              (data?.recentCheckins ?? []).map((log) => {
                const isOk = log.result === 'success';
                const isMobileApp =
                  String(log.device_id || '').toLowerCase().includes('mobile') ||
                  String(log.device_id || '').toLowerCase().includes('huy');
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
