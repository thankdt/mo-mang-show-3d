import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Monitor,
  QrCode,
  RefreshCw,
  Smartphone,
  Ticket,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { adminApi } from '@/services/adminApi';
import type { AdminUser, ShowEvent, TicketTier } from '@/types/venue';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị viên',
  agency: 'Đại lý',
  sales: 'Kinh doanh',
  ctv: 'Cộng tác viên',
  checkin: 'Soát vé',
};

const CHANNEL_META: Record<string, { label: string; color: string }> = {
  direct: { label: 'Khách đặt trực tiếp', color: '#1D1D1F' },
  agency: { label: 'Đại lý phân phối', color: '#0071E3' },
  sales: { label: 'Nhân viên kinh doanh', color: '#5856D6' },
  ctv: { label: 'Cộng tác viên', color: '#34C759' },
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
    return Math.max(1, ...dailySeries.map((d) => (chartMetric === 'revenue' ? d.revenue : d.tickets)));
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
    <div className="space-y-4 sm:space-y-6">
      {/* Crisp Page Title & Controls Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-[24px] font-bold text-[#0F172A]">Tổng quan kinh doanh</h1>
          <p className="text-[12.5px] sm:text-[13.5px] text-[#475569] mt-0.5 sm:mt-1">
            Doanh thu thực thu sau khuyến mãi, chiết khấu đại lý và tình hình vào cửa theo thời gian thực.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
          <select
            value={selectedShowId}
            onChange={(e) => setSelectedShowId(e.target.value)}
            className="flex-1 lg:flex-none px-3 py-2 text-[13px] min-w-0 lg:min-w-[210px]"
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
            className="apple-btn-secondary px-3 sm:px-3.5 py-2 text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#334155] ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </div>

      {/* Period Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="apple-segmented">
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
              className={`apple-segment ${datePreset === key ? 'apple-segment-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 text-[13px] w-full sm:w-auto">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setDatePreset('custom');
            }}
            aria-label="Từ ngày"
            className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 text-[13px]"
          />
          <span className="hidden sm:inline text-[#475569] font-medium">đến</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setDatePreset('custom');
            }}
            aria-label="Đến ngày"
            className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 text-[13px]"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="col-span-2 sm:col-span-1 text-[13px] font-semibold text-[#0071E3] hover:underline cursor-pointer text-left sm:ml-1"
            >
              Đặt lại ngày
            </button>
          )}
        </div>
      </div>

      {/* 4 High-Contrast Executive KPI Cards (2×2 compact grid on Mobile!) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="apple-card p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155] leading-tight">Doanh thu đã thu</span>
            <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[19px] sm:text-[28px] font-bold tracking-[-0.03em] text-[#0F172A] truncate">
            {fmtVnd(kpi?.paidRevenue ?? 0)}
          </div>
          <div className="text-[11px] sm:text-[12.5px] text-[#475569] font-medium tabular-nums pt-1.5 sm:pt-2 border-t border-[#E2E8F0] leading-snug">
            {kpi?.paidOrders ?? 0} đơn • Chờ{' '}
            <span className="text-[#0F172A] font-semibold">{fmtVnd(kpi?.pendingRevenue ?? 0)}</span>
          </div>
        </div>

        <div className="apple-card p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155] leading-tight">Thực thu ròng</span>
            <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[19px] sm:text-[28px] font-bold tracking-[-0.03em] text-[#047857] truncate">
            {fmtVnd(kpi?.netRevenue ?? 0)}
          </div>
          <div className="text-[11px] sm:text-[12.5px] text-[#475569] font-medium tabular-nums pt-1.5 sm:pt-2 border-t border-[#E2E8F0] leading-snug">
            KM −{fmtVnd(kpi?.totalVoucherDiscount ?? 0)} • HH −{fmtVnd(kpi?.totalCommission ?? 0)}
          </div>
        </div>

        <div className="apple-card p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155] leading-tight">Vé phát hành</span>
            <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[#4338CA] flex items-center justify-center shrink-0">
              <Ticket className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <div className="kpi-value text-[19px] sm:text-[28px] font-bold tracking-[-0.03em] text-[#0F172A] truncate">
              {kpi?.soldTickets ?? 0}
              <span className="text-[11.5px] sm:text-[15px] font-semibold text-[#64748B] ml-1">/ {kpi?.capacity ?? 874}</span>
            </div>
            <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-[#EEF2FF] border border-[#C7D2FE] text-[11px] sm:text-[12px] font-bold text-[#4338CA] tabular-nums shrink-0">
              {occupancyPct}%
            </span>
          </div>
          <div className="w-full h-1.5 sm:h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#4F46E5] transition-all duration-500"
              style={{ width: `${occupancyPct}%` }}
            />
          </div>
          <div className="text-[11px] sm:text-[12.5px] text-[#475569] font-medium tabular-nums leading-snug">
            Trống <strong className="text-[#0F172A]">{kpi?.availableSeats ?? 0}</strong> • Giữ{' '}
            <strong className="text-[#0F172A]">{kpi?.lockedSeats ?? 0}</strong>
          </div>
        </div>

        <div className="apple-card p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11.5px] sm:text-[13px] font-semibold text-[#334155] leading-tight">Khách vào cửa</span>
            <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <QrCode className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" strokeWidth={2} />
            </span>
          </div>
          <div className="kpi-value text-[19px] sm:text-[28px] font-bold tracking-[-0.03em] text-[#0F172A] truncate">
            {kpi?.checkedInTickets ?? 0}
            <span className="text-[12px] sm:text-[15px] font-bold text-[#047857] ml-1.5">({kpi?.checkinRatePct ?? 0}%)</span>
          </div>
          <div className="text-[11px] sm:text-[12.5px] text-[#475569] font-medium pt-1.5 sm:pt-2 border-t border-[#E2E8F0] leading-snug">
            Đồng bộ App quét QR &amp; Quầy
          </div>
        </div>
      </div>

      {/* Unified Horizontal Financial Reconciliation Strip */}
      <div className="apple-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div className="text-[14px] font-bold text-[#0F172A]">Đối soát dòng tiền</div>
          <span className="text-[11.5px] sm:text-[12px] font-medium text-[#475569]">Giá gốc − Voucher − Hoa hồng = Thực thu ròng</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
          <div className="p-4 sm:px-5">
            <div className="text-[12px] font-semibold text-[#475569]">Giá vé gốc</div>
            <div className="text-[18px] font-bold text-[#0F172A] tabular-nums mt-1">
              {fmtVnd(kpi?.grossSubtotal ?? 0)}
            </div>
          </div>
          <div className="p-4 sm:px-5">
            <div className="text-[12px] font-semibold text-[#475569]">Giảm Voucher</div>
            <div className="text-[18px] font-bold text-[#B45309] tabular-nums mt-1">
              −{fmtVnd(kpi?.totalVoucherDiscount ?? 0)}
            </div>
          </div>
          <div className="p-4 sm:px-5">
            <div className="text-[12px] font-semibold text-[#475569]">Khách thanh toán</div>
            <div className="text-[18px] font-bold text-[#0066CC] tabular-nums mt-1">
              {fmtVnd(kpi?.paidRevenue ?? 0)}
            </div>
          </div>
          <div className="p-4 sm:px-5">
            <div className="text-[12px] font-semibold text-[#475569]">Hoa hồng (TT + ĐL)</div>
            <div className="text-[18px] font-bold text-[#B91C1C] tabular-nums mt-1">
              −{fmtVnd(kpi?.totalCommission ?? 0)}
            </div>
            <div className="text-[11.5px] font-medium text-[#475569] tabular-nums mt-0.5">
              TT {fmtCompactVnd(kpi?.sellerCommission ?? 0)} • ĐL {fmtCompactVnd(kpi?.agencyOverrideCommission ?? 0)}
            </div>
          </div>
          <div className="p-4 sm:px-5 col-span-2 sm:col-span-1 bg-[#ECFDF5]/70">
            <div className="text-[12px] font-bold text-[#047857]">Thực thu ròng</div>
            <div className="text-[19px] font-extrabold text-[#047857] tabular-nums mt-1">
              {fmtVnd(kpi?.netRevenue ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Chart + Channel Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 apple-card p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[15.5px] font-bold text-[#0F172A]">Tiến độ bán vé theo ngày</div>
              <div className="text-[12.5px] text-[#475569]">Thống kê theo múi giờ Việt Nam (UTC+7)</div>
            </div>
            <div className="apple-segmented">
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`apple-segment min-h-[34px] sm:min-h-0 !py-1.5 sm:!py-1 !px-3 !text-[12.5px] ${
                  chartMetric === 'revenue' ? 'apple-segment-active' : ''
                }`}
              >
                Doanh thu
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('tickets')}
                className={`apple-segment min-h-[34px] sm:min-h-0 !py-1.5 sm:!py-1 !px-3 !text-[12.5px] ${
                  chartMetric === 'tickets' ? 'apple-segment-active' : ''
                }`}
              >
                Số vé
              </button>
            </div>
          </div>

          {dailySeries.length === 0 ? (
            <div className="h-52 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-center px-6 gap-2">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#CBD5E1] text-[#475569] flex items-center justify-center shadow-sm">
                <BarChart3 className="w-5 h-5" strokeWidth={1.85} />
              </div>
              <div className="text-[13.5px] font-bold text-[#1E293B]">Chưa có giao dịch trong kỳ báo cáo này</div>
              <div className="text-[12.5px] text-[#475569] max-w-sm">
                Biểu đồ cột doanh thu &amp; số vé sẽ tự động hiển thị ngay khi phát sinh đơn hàng đã thanh toán.
              </div>
            </div>
          ) : (
            <div className="h-52 pt-4 px-3 pb-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-end gap-2.5 overflow-x-auto">
              {dailySeries.map((pt) => {
                const val = chartMetric === 'revenue' ? pt.revenue : pt.tickets;
                const pct = Math.max(8, Math.round((val / maxChartVal) * 100));
                return (
                  <div
                    key={pt.date}
                    className="flex-1 min-w-[40px] max-w-[64px] h-full flex flex-col items-center justify-end gap-1.5 group"
                    title={`${pt.date}: ${fmtVnd(pt.revenue)} • ${pt.tickets} vé`}
                  >
                    <div className="text-[11px] font-semibold text-[#334155] group-hover:text-[#0066CC] tabular-nums whitespace-nowrap">
                      {chartMetric === 'revenue' ? fmtCompactVnd(pt.revenue) : `${pt.tickets}`}
                    </div>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className="w-full max-w-[32px] rounded-t-md bg-[#0071E3] group-hover:bg-[#0055AA] transition-colors duration-200"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-medium tabular-nums text-[#475569]">{pt.date.slice(5)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 apple-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <div className="text-[15.5px] font-bold text-[#0F172A]">Kênh phân phối</div>
              <div className="text-[12.5px] text-[#475569]">Tỷ trọng doanh thu theo nguồn bán</div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-[13px] font-bold text-[#0F172A] tabular-nums">
              {fmtVnd(totalChannelRev)}
            </span>
          </div>

          <div className="space-y-4">
            {(['direct', 'agency', 'sales', 'ctv'] as const).map((chKey) => {
              const row = channelBreakdown.find((c) => c.channel === chKey);
              const rev = row?.revenue ?? 0;
              const tickets = row?.tickets ?? 0;
              const orders = row?.orders ?? 0;
              const pct = totalChannelRev > 0 ? Math.round((rev / totalChannelRev) * 100) : 0;
              const meta = CHANNEL_META[chKey];
              return (
                <div key={chKey} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13.5px]">
                    <span className="flex items-center gap-2 text-[#0F172A] font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                      {meta.label}
                    </span>
                    <span className="tabular-nums font-bold text-[#0F172A]">
                      {fmtVnd(rev)}{' '}
                      <span className="text-[#475569] font-semibold text-[12px]">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: meta.color }}
                    />
                  </div>
                  <div className="text-[12px] font-medium text-[#475569] flex justify-between tabular-nums">
                    <span>{orders} đơn</span>
                    <span>{tickets} vé</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4-Tier Breakdown */}
      <div className="apple-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-[15.5px] font-bold text-[#0F172A]">Phân bổ theo 4 hạng ghế</div>
          <span className="text-[12.5px] font-semibold text-[#475569] tabular-nums">Tổng {kpi?.soldTickets ?? 0} vé</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((tier) => {
            const row = (data?.tierBreakdown ?? []).find((t) => t.tier === tier);
            const sold = row?.soldTickets ?? 0;
            const rev = row?.revenue ?? 0;
            const checked = row?.checkedInTickets ?? 0;
            const sharePct =
              (kpi?.soldTickets ?? 0) > 0 ? Math.round((sold / Math.max(1, kpi?.soldTickets ?? 1)) * 100) : 0;
            const meta = TIER_META[tier];
            return (
              <div key={tier} className="rounded-xl p-4 bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[13.5px] font-bold text-[#0F172A]">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: meta.color }} />
                    {meta.shortLabel}
                  </span>
                  <span className="text-[12px] font-bold text-[#334155] tabular-nums">{sharePct}%</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-[19px] font-bold text-[#0F172A] tabular-nums">{fmtVnd(rev)}</span>
                  <span className="text-[12.5px] font-semibold text-[#475569] tabular-nums">{sold} vé</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, sharePct)}%`, backgroundColor: meta.color }}
                  />
                </div>
                <div className="text-[12px] font-medium text-[#475569] tabular-nums">
                  Đã vào cửa: <strong className="text-[#0F172A]">{checked}</strong> / {sold}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Show Financial Breakdown — Mobile Cards + Desktop Table */}
      <div className="apple-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
          <div className="text-[14.5px] sm:text-[15.5px] font-bold text-[#0F172A]">Hiệu quả tài chính từng suất diễn</div>
          <span className="text-[11.5px] sm:text-[12.5px] font-semibold text-[#475569] shrink-0">874 ghế/suất</span>
        </div>

        {/* Mobile Show Financial Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {(data?.showBreakdown ?? []).length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#475569]">Chưa có dữ liệu suất diễn.</div>
          ) : (
            (data?.showBreakdown ?? []).map((row) => (
              <div key={row.showId} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[14px] text-[#0F172A] truncate">{row.artist}</div>
                    <div className="text-[12px] font-medium text-[#475569]">{row.dateLabel}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
                      row.status === 'open'
                        ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                        : row.status === 'paused'
                          ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                          : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        row.status === 'open'
                          ? 'bg-[#10B981]'
                          : row.status === 'paused'
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#64748B]'
                      }`}
                    />
                    {row.status === 'open' ? 'Đang mở bán' : row.status === 'paused' ? 'Tạm dừng' : 'Kết thúc'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-[12px] tabular-nums">
                  <div>
                    <div className="text-[11px] text-[#64748B]">Doanh thu</div>
                    <div className="font-bold text-[#0F172A]">{fmtVnd(row.revenue)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#64748B]">Thực thu ròng</div>
                    <div className="font-bold text-[#047857]">{fmtVnd(row.netRevenue)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Đã bán / Vào cửa</div>
                    <div className="font-semibold text-[#0F172A]">
                      {row.soldTickets} <span className="text-[#64748B]">/ {row.checkedInTickets}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#64748B]">Còn trống</div>
                    <div className="font-semibold text-[#334155]">{row.availableSeats} ghế</div>
                  </div>
                </div>
                {(row.discount > 0 || row.commission > 0) && (
                  <div className="flex items-center justify-between text-[11.5px] font-medium text-[#64748B] tabular-nums">
                    <span>Voucher: {row.discount > 0 ? `−${fmtVnd(row.discount)}` : '0đ'}</span>
                    <span>Hoa hồng: {row.commission > 0 ? `−${fmtVnd(row.commission)}` : '0đ'}</span>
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
                <th className="px-5 py-3">Suất diễn</th>
                <th className="px-4 py-3 text-right">Doanh thu</th>
                <th className="px-4 py-3 text-right">Voucher</th>
                <th className="px-4 py-3 text-right">Hoa hồng</th>
                <th className="px-4 py-3 text-right">Thực thu ròng</th>
                <th className="px-4 py-3 text-right">Đã bán / Vào cửa</th>
                <th className="px-4 py-3 text-right">Còn trống</th>
                <th className="px-5 py-3 text-right">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(data?.showBreakdown ?? []).map((row) => (
                <tr key={row.showId} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-bold text-[#0F172A]">{row.artist}</div>
                    <div className="text-[12px] font-medium text-[#475569]">{row.dateLabel}</div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#0F172A]">{fmtVnd(row.revenue)}</td>
                  <td className="px-4 py-3.5 text-right font-medium text-[#475569]">
                    {row.discount > 0 ? `−${fmtVnd(row.discount)}` : '0đ'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-medium text-[#475569]">
                    {row.commission > 0 ? `−${fmtVnd(row.commission)}` : '0đ'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#047857]">{fmtVnd(row.netRevenue)}</td>
                  <td className="px-4 py-3.5 text-right">
                    <span className="font-bold text-[#0F172A]">{row.soldTickets}</span>
                    <span className="text-[#475569] font-medium ml-1">/ {row.checkedInTickets}</span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-[#334155]">{row.availableSeats}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold border ${
                        row.status === 'open'
                          ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                          : row.status === 'paused'
                            ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                            : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          row.status === 'open'
                            ? 'bg-[#10B981]'
                            : row.status === 'paused'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#64748B]'
                        }`}
                      />
                      {row.status === 'open' ? 'Đang mở bán' : row.status === 'paused' ? 'Tạm dừng' : 'Kết thúc'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2-Column: Partner Leaderboard + Live Check-in Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="apple-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="text-[14.5px] sm:text-[15.5px] font-bold text-[#0F172A]">Hiệu suất Đại lý &amp; CTV</div>
            <span className="text-[11.5px] sm:text-[12px] font-semibold text-[#475569] shrink-0">{ROLE_LABELS[user.role]}</span>
          </div>

          {/* Mobile Agent Leaderboard Cards (< md) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {(data?.agentPerformance ?? []).length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#475569]">Chưa có dữ liệu đối tác.</div>
            ) : (
              (data?.agentPerformance ?? []).map((ag) => (
                <div key={ag.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-[13.5px] text-[#0F172A] truncate">{ag.fullName}</div>
                    <div className="text-[11.5px] font-medium text-[#475569] truncate">
                      {ROLE_LABELS[ag.role] || ag.role} • {ag.refCode} ({ag.commissionRate}%)
                    </div>
                    <div className="text-[11.5px] font-semibold text-[#334155] mt-1 tabular-nums">
                      {ag.ticketsSold ?? 0} vé • DS {fmtVnd(ag.revenue ?? 0)}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-[11px] text-[#64748B]">Hoa hồng</div>
                    <div className="font-bold text-[13.5px] text-[#047857]">{fmtVnd(ag.commission ?? 0)}</div>
                    {(ag.overrideCommission ?? 0) > 0 && (
                      <div className="text-[10.5px] text-[#4338CA] font-medium">
                        ĐL +{fmtCompactVnd(ag.overrideCommission ?? 0)}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13.5px] text-left">
              <thead className="bg-[#F1F5F9] text-[#334155] uppercase text-[11.5px] font-bold tracking-[0.04em] border-b border-[#CBD5E1] whitespace-nowrap">
                <tr>
                  <th className="px-5 py-2.5">Đối tác</th>
                  <th className="px-3 py-2.5 text-right">Vé</th>
                  <th className="px-4 py-2.5 text-right">Doanh số</th>
                  <th className="px-5 py-2.5 text-right">Hoa hồng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {(data?.agentPerformance ?? []).map((ag) => (
                  <tr key={ag.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3">
                      <div className="font-bold text-[#0F172A]">{ag.fullName}</div>
                      <div className="text-[12px] font-medium text-[#475569]">
                        {ROLE_LABELS[ag.role] || ag.role} • {ag.refCode} ({ag.commissionRate}%)
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-[#0F172A] font-bold">{ag.ticketsSold ?? 0}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#0F172A]">{fmtVnd(ag.revenue ?? 0)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="font-bold text-[#047857]">{fmtVnd(ag.commission ?? 0)}</div>
                      {(ag.overrideCommission ?? 0) > 0 && (
                        <div className="text-[11.5px] font-medium text-[#475569]">
                          TT {fmtCompactVnd(ag.directCommission ?? 0)} + ĐL {fmtCompactVnd(ag.overrideCommission ?? 0)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="apple-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#CBD5E1] flex items-center justify-between">
            <div className="text-[15.5px] font-bold text-[#0F172A] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0071E3]" strokeWidth={2} /> Soát vé gần đây
            </div>
            <span className="text-[12px] font-semibold text-[#475569]">App Huy &amp; Quầy Web</span>
          </div>
          <div className="divide-y divide-[#E2E8F0] max-h-[340px] overflow-y-auto">
            {(data?.recentCheckins ?? []).length === 0 ? (
              <div className="p-10 text-center text-[13.5px] font-medium text-[#475569]">
                Chưa có lượt quét QR nào. Lịch sử soát vé từ quầy và Mobile App sẽ hiển thị tức thì tại đây.
              </div>
            ) : (
              (data?.recentCheckins ?? []).map((log) => {
                const isOk = log.result === 'success';
                const isMobileApp =
                  String(log.device_id || '').toLowerCase().includes('mobile') ||
                  String(log.device_id || '').toLowerCase().includes('huy');
                return (
                  <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-3 text-[13px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                            isOk
                              ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#047857]'
                              : log.result === 'already_checked_in'
                                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                                : 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                          }`}
                        >
                          {isOk ? 'Hợp lệ' : log.result}
                        </span>
                        {log.seat_id && <span className="font-bold text-[#0F172A]">Ghế {log.seat_id}</span>}
                        <span className="text-[12px] font-medium text-[#475569] inline-flex items-center gap-1">
                          {isMobileApp ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
                          {isMobileApp ? 'App Huy' : 'Quầy Web'} • {log.gate_name}
                        </span>
                      </div>
                      <div className="text-[12.5px] text-[#334155] mt-0.5 truncate">{log.message}</div>
                    </div>
                    <div className="text-right shrink-0 text-[12px] font-medium text-[#475569] tabular-nums">
                      <div>{new Date(log.scanned_at).toLocaleTimeString('vi-VN')}</div>
                      <div className="truncate max-w-[100px]">{log.staff_name}</div>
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
