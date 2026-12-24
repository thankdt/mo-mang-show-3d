import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Link2,
  LogIn,
  LogOut,
  Percent,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Ticket,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getSavedSellerSession,
  sellerFetchMyKpi,
  sellerLogin,
  sellerLogout,
  type SellerMyKpiData,
  type SellerPartnerType,
} from '@/services/sellerPortalApi';
import { useVenueStore } from '@/store/useVenueStore';

const PARTNER_LABEL: Record<SellerPartnerType, string> = {
  SALES: 'Sales nhà',
  CTV: 'CTV ngoài (CTV)',
  AGENCY: 'Đại Lý The Q',
};

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function formatPct(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function formatViDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SellerPortalModal() {
  const setSellerPortalOpen = useVenueStore((s) => s.setSellerPortalOpen);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const applySellerReferral = useVenueStore((s) => s.applySellerReferral);
  const clearSellerReferral = useVenueStore((s) => s.clearSellerReferral);
  const setToast = useVenueStore((s) => s.setToast);
  const liveShows = useVenueStore((s) => s.shows);

  const [kpi, setKpi] = useState<SellerMyKpiData | null>(null);
  const [loading, setLoading] = useState(() => Boolean(getSavedSellerSession()));
  const [refreshing, setRefreshing] = useState(false);

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Logged-in UI state
  const [activeTab, setActiveTab] = useState<'shows' | 'orders'>('shows');
  const [selectedAffiliateSlug, setSelectedAffiliateSlug] = useState<string>('HOME');
  const [copiedRef, setCopiedRef] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const activeAffiliateUrl = (() => {
    const base = kpi?.seller?.referralUrl || '';
    if (!base || !kpi?.seller?.code) return base;
    if (selectedAffiliateSlug === 'HOME') return base;
    try {
      const origin = new URL(base).origin;
      return `${origin}/${encodeURIComponent(selectedAffiliateSlug)}?ref=${encodeURIComponent(kpi.seller.code)}`;
    } catch {
      return `https://momangshow.vn/${encodeURIComponent(selectedAffiliateSlug)}?ref=${encodeURIComponent(kpi.seller.code)}`;
    }
  })();

  const syncSellerRefToStore = useCallback(
    (data: SellerMyKpiData) => {
      if (data.seller && data.seller.isActive) {
        applySellerReferral(
          data.seller.code,
          data.seller.name,
          PARTNER_LABEL[data.seller.agencyType],
        );
      }
    },
    [applySellerReferral],
  );

  const loadKpi = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await sellerFetchMyKpi();
      if (res.ok && res.kpi) {
        setKpi(res.kpi);
        syncSellerRefToStore(res.kpi);
      } else {
        setKpi(null);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [syncSellerRefToStore],
  );

  useEffect(() => {
    if (getSavedSellerSession()) {
      void loadKpi(false);
    }
  }, [loadKpi]);

  // Lazy-generate QR code for referral link only when toggled open
  useEffect(() => {
    if (!showQr || !activeAffiliateUrl) return;
    let cancelled = false;
    void import('qrcode').then((QRCode) =>
      QRCode.toDataURL(activeAffiliateUrl, {
        width: 280,
        margin: 2,
        color: { dark: '#141008', light: '#FFFFFF' },
      }).then((url) => {
        if (!cancelled) setQrDataUrl(url);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [showQr, activeAffiliateUrl]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setLoginError(null);
    setSubmitting(true);
    const res = await sellerLogin(username, password);
    setSubmitting(false);
    if (!res.ok || !res.kpi) {
      setLoginError(res.error || 'Đăng nhập thất bại.');
      return;
    }
    setKpi(res.kpi);
    setPassword('');
    syncSellerRefToStore(res.kpi);
    setToast(
      res.kpi.seller
        ? `Chào ${res.kpi.user.fullName} — đã gắn sẵn mã bán vé ${res.kpi.seller.code}`
        : `Đăng nhập thành công: ${res.kpi.user.fullName}`,
    );
  };

  const handleLogout = async () => {
    await sellerLogout();
    setKpi(null);
    setQrDataUrl(null);
    setShowQr(false);
    clearSellerReferral();
    setToast('Đã đăng xuất tài khoản Sale / CTV');
  };

  const copyReferralLink = async () => {
    if (!activeAffiliateUrl) return;
    try {
      await navigator.clipboard.writeText(activeAffiliateUrl);
      setCopiedRef(true);
      setToast('Đã sao chép Link Affiliate cá nhân!');
      setTimeout(() => setCopiedRef(false), 2200);
    } catch {
      setToast('Không thể sao chép tự động');
    }
  };

  const downloadAffiliateQr = () => {
    if (!qrDataUrl || !kpi?.seller?.code) return;
    const link = document.createElement('a');
    link.download = `qr-affiliate-${kpi.seller.code.toLowerCase()}.png`;
    link.href = qrDataUrl;
    link.click();
    setToast('Đã tải ảnh QR Affiliate!');
  };

  const isCtv = kpi?.seller?.agencyType === 'CTV';
  const isTheQ = kpi?.seller?.agencyType === 'AGENCY';
  const isSales = kpi?.seller?.agencyType === 'SALES';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060913]/88 backdrop-blur-xl flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Cổng đăng nhập và KPI Sales nhà / CTV ngoài / Đại Lý The Q"
    >
      <div className="relative w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-[24px] bg-gradient-to-b from-[#13192B] to-[#0B101D] border border-[#E8B951]/35 shadow-[0_24px_80px_rgba(0,0,0,0.75)] text-white">
        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#111728]/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8B951]/15 border border-[#E8B951]/45 flex items-center justify-center shrink-0">
              {kpi ? (
                <TrendingUp className="w-4.5 h-4.5 text-[#F9DE91]" />
              ) : (
                <UserCheck className="w-4.5 h-4.5 text-[#F9DE91]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#F9DE91] truncate">
                {kpi
                  ? isCtv
                    ? 'Cổng CTV ngoài — Doanh số & Hoa hồng theo Show'
                    : isTheQ
                      ? 'Cổng Đại Lý The Q — Chiết khấu ưu đãi & Doanh số'
                      : 'Cổng Sales nhà — Thống kê KPI theo Show'
                  : 'Đăng nhập Sales nhà / CTV ngoài / Đại Lý The Q'}
              </h2>
              <p className="text-[11px] text-white/60 truncate">
                {kpi
                  ? `${kpi.user.fullName} · ${kpi.user.email}`
                  : 'Theo dõi KPI, số lượng vé bán, chiết khấu từng show và link giới thiệu.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {kpi && (
              <>
                <button
                  type="button"
                  onClick={() => void loadKpi(true)}
                  disabled={refreshing}
                  title="Cập nhật số liệu mới nhất"
                  className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/15 text-white/80 hover:text-white transition cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Đăng xuất"
                  className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-xs font-semibold text-red-200 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setSellerPortalOpen(false)}
              aria-label="Đóng"
              className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/15 text-white/75 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5">
          {loading ? (
            <div className="py-16 text-center space-y-2">
              <RefreshCw className="w-7 h-7 text-[#E8B951] animate-spin mx-auto" />
              <div className="text-xs text-white/70">Đang tải dữ liệu KPI &amp; hoa hồng...</div>
            </div>
          ) : !kpi ? (
            /* LOGIN VIEW */
            <form onSubmit={handleLogin} className="max-w-md mx-auto py-4 space-y-4">
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 text-xs text-white/75 space-y-1.5">
                <div className="font-semibold text-[#F9DE91] flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> Dành cho Sales nhà, CTV ngoài &amp; Đại Lý The Q
                </div>
                <p className="leading-relaxed">
                  Đăng nhập bằng tài khoản được Quản trị viên cấp để tự động gắn mã giới thiệu khi
                  đặt vé hộ khách, theo dõi KPI theo thời gian thực và xem mức chiết khấu từng show
                  (dành cho CTV ngoài &amp; Đại Lý The Q).
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="seller-username" className="block text-xs font-medium text-white/80">
                  Tài khoản hoặc Email
                </label>
                <input
                  id="seller-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="VD: trang.nt hoặc ctv.nam@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-sm text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="seller-password" className="block text-xs font-medium text-white/80">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="seller-password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-black/45 border border-white/15 text-sm text-white placeholder:text-white/35 focus:border-[#E8B951] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white cursor-pointer"
                    aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-500/15 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-200"
                >
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full gold-cta py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {submitting ? 'Đang đăng nhập...' : 'Đăng nhập & Xem KPI'}
              </button>
            </form>
          ) : !kpi.linked || !kpi.seller ? (
            <div className="py-10 text-center space-y-3 max-w-md mx-auto">
              <UserCheck className="w-10 h-10 text-[#E8B951] mx-auto" />
              <div className="text-base font-bold text-white">
                Tài khoản chưa gắn mã Sales nhà / CTV / Đại Lý The Q
              </div>
              <p className="text-xs text-white/70 leading-relaxed">
                Tài khoản <strong>{kpi.user.email}</strong> đã đăng nhập thành công nhưng chưa được
                gắn hồ sơ bán hàng. Vui lòng liên hệ Quản trị viên để gán chức danh{' '}
                <strong>Sales nhà</strong>, <strong>Cộng tác viên (CTV)</strong> hoặc{' '}
                <strong>Đại Lý The Q</strong>.
              </p>
            </div>
          ) : (
            /* LOGGED-IN KPI & REFERRAL DASHBOARD */
            <div className="space-y-4">
              {/* Seller Profile & Referral Link Strip */}
              <div className="rounded-2xl bg-gradient-to-r from-[#E8B951]/15 via-[#E8B951]/8 to-emerald-500/10 border border-[#E8B951]/35 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                        isCtv
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : isTheQ
                            ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/50'
                            : 'bg-[#E8B951]/25 text-[#F9DE91] border border-[#E8B951]/50'
                      }`}
                    >
                      {PARTNER_LABEL[kpi.seller.agencyType]}
                    </span>
                    <span className="font-mono text-sm font-bold text-white px-2.5 py-0.5 rounded-lg bg-black/40 border border-white/15">
                      {kpi.seller.code}
                    </span>
                    {isSales ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/10 text-white/80 border border-white/15">
                        Lương cứng · 0% chiết khấu · QR thu đủ 100%
                      </span>
                    ) : isCtv ? (
                      <span className="text-xs text-white/75">
                        Đặt hộ trừ thẳng QR · Link <code className="text-[#F9DE91]">?ref</code> nhận CK cuối tháng · Mặc định:{' '}
                        <strong className="text-[#F9DE91]">
                          {formatPct(kpi.seller.defaultCommissionRateBps)}
                        </strong>
                      </span>
                    ) : (
                      <span className="text-xs text-white/75">
                        QR thu đủ 100% · Hoa hồng đối soát CK cuối tháng · Mặc định:{' '}
                        <strong className="text-[#F9DE91]">
                          {formatPct(kpi.seller.defaultCommissionRateBps)}
                        </strong>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNav('seats');
                      setSellerPortalOpen(false);
                      setToast(
                        isSales
                          ? `Đang đặt vé với mã ${kpi.seller!.code} — đơn sẽ tự động ghi nhận KPI của bạn`
                          : `Đang đặt vé với mã ${kpi.seller!.code} — đơn sẽ tự động tính doanh số & hoa hồng của bạn`,
                      );
                    }}
                    className="gold-cta px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" /> Đặt vé hộ khách ngay
                  </button>
                </div>

                <div className="space-y-2 rounded-xl bg-black/40 border border-white/10 px-3 py-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                    <div className="text-[10px] uppercase tracking-wider text-white/60 inline-flex items-center gap-1 font-semibold">
                      <Link2 className="w-3 h-3 text-[#F9DE91]" /> Link Affiliate cá nhân (lưu 30 ngày)
                    </div>
                    <select
                      aria-label="Chọn show tạo Link Affiliate"
                      value={selectedAffiliateSlug}
                      onChange={(e) => setSelectedAffiliateSlug(e.target.value)}
                      className="rounded-lg bg-[#0D1424] border border-white/15 px-2.5 py-1 text-[11px] text-white/90 outline-none focus:border-[#E8B951] max-w-full sm:max-w-[260px]"
                    >
                      <option value="HOME">Trang chủ (tất cả show)</option>
                      {liveShows
                        .filter((s) => Boolean(s.slug))
                        .map((s) => (
                          <option key={s.id} value={s.slug!}>
                            Show: {s.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1 min-w-0 font-mono text-xs text-[#F9DE91] truncate">
                      {activeAffiliateUrl}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void copyReferralLink()}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedRef ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQr((v) => !v)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#F9DE91]" />
                        {showQr ? 'Ẩn QR' : 'QR'}
                      </button>
                    </div>
                  </div>
                </div>

                {showQr && qrDataUrl && (
                  <div className="flex flex-col items-center gap-2 pt-1">
                    <img
                      src={qrDataUrl}
                      alt={`QR bán vé ${kpi.seller.code}`}
                      className="w-40 h-40 rounded-xl bg-white p-2 shadow-lg"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="text-[11px] text-white/65">
                        Khách quét QR để đặt vé theo mã{' '}
                        <strong className="text-[#F9DE91]">{kpi.seller.code}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={downloadAffiliateQr}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#F9DE91] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Tải QR PNG
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* KPI Summary Cards */}
              <div
                className={`grid gap-2.5 ${
                  isSales ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
                }`}
              >
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] text-white/60 flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5 text-emerald-400" />
                    {isSales ? 'Vé đã chốt (KPI)' : 'Số lượng vé bán'}
                  </div>
                  <div className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
                    {kpi.summary.ticketsSoldCount} <span className="text-xs font-medium">vé</span>
                  </div>
                  <div className="text-[11px] text-white/50 tabular-nums mt-0.5">
                    {kpi.summary.paidOrdersCount} đơn thành công
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] text-white/60 flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5 text-[#E8B951]" />
                    {isSales ? 'Tổng doanh số (KPI)' : 'Tổng doanh số'}
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-white tabular-nums">
                    {formatVnd(kpi.summary.grossRevenueVnd)}
                  </div>
                  <div className="text-[11px] text-white/50 tabular-nums mt-0.5">
                    {kpi.summary.pendingOrdersCount > 0
                      ? `+${kpi.summary.pendingOrdersCount} đơn chờ TT`
                      : 'Đã đối soát thanh toán'}
                  </div>
                </div>

                {isSales ? (
                  <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                    <div className="text-[11px] text-white/60 flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#F9DE91]" />
                      Chính sách lương
                    </div>
                    <div className="mt-1 text-base sm:text-lg font-bold text-white">
                      Lương cứng
                    </div>
                    <div className="text-[11px] text-white/55 mt-0.5">
                      Không áp dụng chiết khấu %
                    </div>
                  </div>
                ) : isCtv ? (
                  <>
                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                      <div className="text-[11px] text-white/60 flex items-center gap-1">
                        <Percent className="w-3.5 h-3.5 text-emerald-400" />
                        Đã trừ thẳng trên QR
                      </div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-300 tabular-nums">
                        {formatVnd(kpi.summary.upfrontDeductedCommissionVnd ?? 0)}
                      </div>
                      <div className="text-[11px] text-white/50 tabular-nums mt-0.5">
                        Đặt hộ khi đăng nhập · Công nợ CK = 0đ
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                      <div className="text-[11px] text-white/60">Chờ CK cuối tháng (?ref)</div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-amber-300 tabular-nums">
                        {formatVnd(kpi.summary.accruedCommissionVnd)}
                      </div>
                      <div className="text-[11px] text-emerald-300/85 tabular-nums mt-0.5">
                        Đã tất toán CK: {formatVnd(kpi.summary.bankSettledCommissionVnd ?? kpi.summary.settledCommissionVnd)}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                      <div className="text-[11px] text-white/60 flex items-center gap-1">
                        <Percent className="w-3.5 h-3.5 text-[#F9DE91]" />
                        Chờ CK cuối tháng
                      </div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-amber-300 tabular-nums">
                        {formatVnd(kpi.summary.accruedCommissionVnd)}
                      </div>
                      <div className="text-[11px] text-white/50 tabular-nums mt-0.5">
                        QR thu đủ 100% · Chờ đối soát cuối tháng
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
                      <div className="text-[11px] text-white/60">Đã tất toán CK</div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-300 tabular-nums">
                        {formatVnd(kpi.summary.bankSettledCommissionVnd ?? kpi.summary.settledCommissionVnd)}
                      </div>
                      <div className="text-[11px] text-white/50 tabular-nums mt-0.5">
                        Tổng hoa hồng: {formatVnd(kpi.summary.totalCommissionVnd)}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Sub-tabs: Per-Show Commission & KPI vs Recent Orders */}
              <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('shows')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    activeTab === 'shows'
                      ? 'bg-[#E8B951]/20 text-[#F9DE91] border border-[#E8B951]/45'
                      : 'text-white/65 hover:text-white bg-white/[0.04]'
                  }`}
                >
                  {isSales
                    ? `KPI theo từng Show (${kpi.byShow.length})`
                    : `Hoa hồng & Doanh số theo Show (${kpi.byShow.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    activeTab === 'orders'
                      ? 'bg-[#E8B951]/20 text-[#F9DE91] border border-[#E8B951]/45'
                      : 'text-white/65 hover:text-white bg-white/[0.04]'
                  }`}
                >
                  Đơn hàng đã bán ({kpi.recentOrders.length})
                </button>
              </div>

              {activeTab === 'shows' ? (
                <div className="space-y-2">
                  {kpi.byShow.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 py-8 text-center text-xs text-white/55">
                      Hiện chưa có suất diễn mở bán nào.
                    </div>
                  ) : (
                    kpi.byShow.map((sh) => (
                      <div
                        key={sh.showId}
                        className="rounded-2xl bg-white/[0.035] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-semibold text-white truncate">
                            {sh.showTitle}
                          </div>
                          <div className="text-[11px] text-white/55 tabular-nums mt-0.5">
                            {formatViDate(sh.showStartsAt)}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs tabular-nums">
                          {!isSales && (
                            <div className="text-right">
                              <div className="text-[10px] text-white/50">Mức HH show</div>
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#E8B951]/20 text-[#F9DE91] font-bold">
                                {formatPct(sh.effectiveRateBps)}
                              </span>
                            </div>
                          )}
                          <div className="text-right">
                            <div className="text-[10px] text-white/50">Số vé bán</div>
                            <div className="font-bold text-emerald-300">{sh.ticketsSoldCount} vé</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] text-white/50">Doanh số</div>
                            <div className="font-semibold text-white">{formatVnd(sh.revenueVnd)}</div>
                          </div>
                          {!isSales && (
                            <div className="text-right min-w-[82px]">
                              <div className="text-[10px] text-white/50">Hoa hồng</div>
                              <div className="font-bold text-[#F9DE91]">
                                {formatVnd(sh.commissionVnd)}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {kpi.recentOrders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 py-8 text-center text-xs text-white/55">
                      Chưa có đơn hàng nào phát sinh từ mã{' '}
                      <strong className="text-[#F9DE91]">{kpi.seller.code}</strong>. Hãy chia sẻ
                      link bán vé hoặc bấm <strong>Đặt vé hộ khách ngay</strong>!
                    </div>
                  ) : (
                    kpi.recentOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-2xl bg-white/[0.035] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#F9DE91]">
                              {ord.orderNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                ord.orderStatus === 'PAID'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : ord.orderStatus === 'PENDING'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-white/10 text-white/60'
                              }`}
                            >
                              {ord.orderStatus === 'PAID'
                                ? 'Đã thanh toán'
                                : ord.orderStatus === 'PENDING'
                                  ? 'Chờ thanh toán'
                                  : ord.orderStatus}
                            </span>
                          </div>
                          <div className="text-white/85 font-medium truncate mt-0.5">
                            {ord.showTitle}
                          </div>
                          <div className="text-[11px] text-white/55 mt-0.5">
                            Khách: {ord.guestName} · {ord.seatsCount} ghế (
                            {ord.seatCodes.join(', ')}) · {formatViDate(ord.paidAt || ord.createdAt)}
                          </div>
                        </div>
                        <div className="text-right tabular-nums space-y-0.5">
                          <div className="font-semibold text-white">{formatVnd(ord.totalVnd)}</div>
                          {!isSales && (
                            <>
                              <div className="text-[11px] text-[#F9DE91] font-bold">
                                +{formatVnd(ord.commissionVnd)} ({formatPct(ord.appliedRateBps)})
                              </div>
                              <div>
                                {ord.commissionStatus === 'DEDUCTED_UPFRONT' || ord.isUpfrontDeducted ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-semibold">
                                    Đã trừ thẳng trên QR
                                  </span>
                                ) : ord.commissionStatus === 'SETTLED' ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
                                    Đã tất toán CK{ord.settlementReference ? ` · ${ord.settlementReference}` : ''}
                                  </span>
                                ) : ord.commissionStatus === 'VOIDED' || ord.commissionStatus === 'REVERSED' ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-semibold">
                                    Đã hủy / hoàn vé
                                  </span>
                                ) : ord.commissionStatus === 'ACCRUED' ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-semibold">
                                    Chờ CK cuối tháng
                                  </span>
                                ) : null}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
