import { memo, startTransition, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Contact2,
  Layers,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { AgentsTab } from '@/features/admin/AgentsTab';
import { AnalyticsTab } from '@/features/admin/AnalyticsTab';
import { CheckinTab } from '@/features/admin/CheckinTab';
import { CustomersTab } from '@/features/admin/CustomersTab';
import { IntegrationsTab } from '@/features/admin/IntegrationsTab';
import { ShowsPricingTab } from '@/features/admin/ShowsPricingTab';
import { TicketingTab } from '@/features/admin/TicketingTab';
import { VouchersTab } from '@/features/admin/VouchersTab';
import { adminApi, getAdminToken, setAdminToken } from '@/services/adminApi';
import { connectSeatSyncSocket, isStaticDemoHost } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import type { AdminUser, ShowEvent } from '@/types/venue';

type AdminSection =
  | 'analytics'
  | 'shows'
  | 'orders'
  | 'vouchers'
  | 'agents'
  | 'customers'
  | 'checkin'
  | 'integrations';

interface NavItem {
  id: AdminSection;
  label: string;
  icon: typeof Activity;
  group: 'operations' | 'partners' | 'system';
  roles: AdminUser['role'][];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'analytics', label: 'Tổng quan', icon: Activity, group: 'operations', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'shows', label: 'Suất diễn & Giá vé', icon: CalendarDays, group: 'operations', roles: ['admin'] },
  { id: 'orders', label: 'Đơn hàng & Đặt hộ', icon: Ticket, group: 'operations', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'customers', label: 'Khách hàng (CRM)', icon: Contact2, group: 'operations', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'vouchers', label: 'Mã giảm giá', icon: Tag, group: 'operations', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'agents', label: 'Đại lý & Chiết khấu', icon: Users, group: 'partners', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'checkin', label: 'Soát vé & Vé nước', icon: QrCode, group: 'partners', roles: ['admin', 'checkin', 'agency', 'sales'] },
  { id: 'integrations', label: 'Cấu hình & Nhật ký', icon: Settings, group: 'system', roles: ['admin'] },
];

const GROUP_TITLES: Record<NavItem['group'], string> = {
  operations: 'Kinh doanh',
  partners: 'Đối tác & Vận hành',
  system: 'Hệ thống',
};

const ROLE_LABELS: Record<AdminUser['role'], string> = {
  admin: 'Quản trị viên',
  agency: 'Đại lý',
  sales: 'Kinh doanh',
  ctv: 'Cộng tác viên',
  checkin: 'Soát vé',
};

const DEMO_ACCOUNTS = [
  { label: 'Admin', u: 'admin', p: 'admin123' },
  { label: 'Đại lý', u: 'daily1', p: '123456' },
  { label: 'Kinh doanh', u: 'sales1', p: '123456' },
  { label: 'CTV', u: 'ctv1', p: '123456' },
  { label: 'Soát vé', u: 'soatve1', p: '123456' },
];

const MemoAnalyticsTab = memo(AnalyticsTab);
const MemoShowsPricingTab = memo(ShowsPricingTab);
const MemoTicketingTab = memo(TicketingTab);
const MemoVouchersTab = memo(VouchersTab);
const MemoAgentsTab = memo(AgentsTab);
const MemoCustomersTab = memo(CustomersTab);
const MemoCheckinTab = memo(CheckinTab);
const MemoIntegrationsTab = memo(IntegrationsTab);

export function AdminPortal() {
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const refreshShowsFromServer = useVenueStore((s) => s.refreshShowsFromServer);
  const storeShows = useVenueStore((s) => s.shows);

  const [user, setUser] = useState<AdminUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showDemoQuickFill, setShowDemoQuickFill] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminSection>('analytics');
  const [visitedTabs, setVisitedTabs] = useState<AdminSection[]>(['analytics']);
  // Per-tab liveTick: ONLY updates the active tab so hidden keep-alive tabs fire ZERO background requests!
  const [tabLiveTicks, setTabLiveTicks] = useState<Record<AdminSection, number>>({
    analytics: 0,
    shows: 0,
    orders: 0,
    vouchers: 0,
    agents: 0,
    customers: 0,
    checkin: 0,
    integrations: 0,
  });
  const latestGlobalTickRef = useRef(0);
  const activeTabRef = useRef<AdminSection>('analytics');
  const mainScrollRef = useRef<HTMLElement | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shows, setShows] = useState<Array<ShowEvent & { status?: string }>>(storeShows);
  const liveTickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pre-warm tab invisibly when cursor hovers sidebar button (80-150ms before click -> 1-frame instant open!)
  const warmTab = useCallback((target: AdminSection) => {
    startTransition(() => {
      setVisitedTabs((prev) => (prev.includes(target) ? prev : [...prev, target]));
    });
  }, []);

  const switchTab = useCallback((next: AdminSection) => {
    if (activeTabRef.current === next) return;
    activeTabRef.current = next;
    setActiveTab(next);
    setVisitedTabs((prev) => (prev.includes(next) ? prev : [...prev, next]));
    // If real-time WebSocket data arrived while this tab was sleeping, silently sync it now!
    const globalTick = latestGlobalTickRef.current;
    setTabLiveTicks((prev) => (prev[next] === globalTick ? prev : { ...prev, [next]: globalTick }));
    // Smoothly reset workspace scroll to top without blocking paint
    if (mainScrollRef.current && mainScrollRef.current.scrollTop > 0) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  const loadShows = useCallback(async () => {
    const res = await adminApi.getShows();
    if (res.ok && res.shows) {
      setShows(res.shows);
      void refreshShowsFromServer();
    }
  }, [refreshShowsFromServer]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!isStaticDemoHost()) {
        const health = await adminApi.getHealth();
        if (active && health.ok) {
          const isDemoEnv = health.env !== 'production' && health.payosMode !== 'live';
          setShowDemoQuickFill(isDemoEnv);
          if (isDemoEnv) {
            setUsername((u) => u || 'admin');
            setPassword((p) => p || 'admin123');
          }
        }
      }
      if (isStaticDemoHost() || !getAdminToken()) {
        if (active) setCheckingAuth(false);
        return;
      }
      const res = await adminApi.me();
      if (active && res.ok && res.user) {
        setUser(res.user);
        const startTab: AdminSection = res.user.role === 'checkin' ? 'checkin' : 'analytics';
        activeTabRef.current = startTab;
        setActiveTab(startTab);
        setVisitedTabs([startTab]);
      }
      if (active) setCheckingAuth(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.role !== 'checkin') {
      void loadShows();
    } else {
      setShows(storeShows);
    }
    const scheduleLiveTick = () => {
      if (liveTickTimerRef.current) clearTimeout(liveTickTimerRef.current);
      liveTickTimerRef.current = setTimeout(() => {
        latestGlobalTickRef.current += 1;
        const gTick = latestGlobalTickRef.current;
        const curr = activeTabRef.current;
        setTabLiveTicks((prev) => ({ ...prev, [curr]: gTick }));
      }, 350);
    };
    const disconnect = connectSeatSyncSocket((msg) => {
      if (
        [
          'checkin_update',
          'beverage_update',
          'order_update',
          'seat_update',
          'shows_update',
          'notification_update',
          'vouchers_update',
          'commission_rules_update',
          'payouts_update',
          'customers_update',
        ].includes(msg.type)
      ) {
        scheduleLiveTick();
        if (msg.type === 'shows_update' && user.role !== 'checkin') {
          void loadShows();
        }
      }
    }, getAdminToken());
    return () => {
      if (liveTickTimerRef.current) clearTimeout(liveTickTimerRef.current);
      disconnect();
    };
  }, [user, loadShows, storeShows]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    const res = await adminApi.login(username, password);
    setLoggingIn(false);
    if (!res.ok || !res.token || !res.user) {
      setAuthError(res.error || 'Không thể kết nối máy chủ quản trị.');
      return;
    }
    setAdminToken(res.token);
    setUser(res.user);
    const startTab: AdminSection = res.user.role === 'checkin' ? 'checkin' : 'analytics';
    activeTabRef.current = startTab;
    setActiveTab(startTab);
    setVisitedTabs([startTab]);
  };

  const handleLogout = () => {
    setAdminToken(null);
    setUser(null);
    setVisitedTabs(['analytics']);
  };

  const handleBackToStorefront = () => {
    if (window.location.pathname === '/admin') {
      window.history.replaceState({}, '', '/');
    }
    if (window.location.hash === '#admin') {
      window.location.hash = '';
    }
    setActiveNav('seats');
  };

  if (checkingAuth) {
    return (
      <div className="admin-apple-ui fixed inset-0 z-50 flex items-center justify-center text-[14px] font-medium text-[#334155]">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  // =========================================================================
  // APPLE PRO / EXECUTIVE SPLIT-SCREEN LOGIN GATE
  // =========================================================================
  if (!user) {
    return (
      <div className="admin-apple-ui fixed inset-0 z-50 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-8 bg-[#E6ECF3]">
        <div className="w-full max-w-[880px] bg-white border border-[#CBD5E1] rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.14)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Executive Brand Panel */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between p-8 bg-gradient-to-br from-[#0B1220] via-[#111C30] to-[#0F2442] text-white relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#0071E3]/25 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-[#E8B951]/20 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              <div className="flex items-center justify-between">
                <MoMangLogo compact variant="dark" />
                <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-[10.5px] font-bold tracking-wider uppercase text-[#F9DE91]">
                  Admin V2
                </span>
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7DD3FC]">
                  Mơ Màng Show • Tam Đảo
                </div>
                <h2 className="text-[24px] font-bold leading-snug !text-white tracking-tight">
                  Trung tâm điều hành bán vé &amp; đối soát
                </h2>
                <p className="text-[13px] text-slate-300 leading-relaxed">
                  Quản trị suất diễn, định giá động 3 lớp, đại lý đa tầng và soát vé QR thời gian thực.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.06] border border-white/10">
                  <Layers className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" strokeWidth={2} />
                  <div>
                    <div className="text-[12.5px] font-semibold text-white">Sơ đồ 869 ghế đồng bộ 2D / 3D</div>
                    <div className="text-[11.5px] text-slate-300">Khóa ghế &amp; đổi giá từng vị trí tức thì</div>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.06] border border-white/10">
                  <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" strokeWidth={2} />
                  <div>
                    <div className="text-[12.5px] font-semibold text-white">PayOS VietQR &amp; Vé QR bảo mật</div>
                    <div className="text-[11.5px] text-slate-300">Tự động phát hành &amp; gửi Gmail / Zalo OA</div>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.06] border border-white/10">
                  <Sparkles className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" strokeWidth={2} />
                  <div>
                    <div className="text-[12.5px] font-semibold text-white">Hoa hồng đa tầng &amp; Check-in App</div>
                    <div className="text-[11.5px] text-slate-300">Tách hoa hồng trực tiếp + Override Đại lý</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-6 border-t border-white/10 flex items-center justify-between text-[11.5px] text-slate-400">
              <span>Mơ Màng Show Digital Twin</span>
              <span className="text-emerald-400 font-semibold">● Hệ thống sẵn sàng</span>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7 p-7 sm:p-9 flex flex-col justify-center space-y-6 bg-white">
            <div className="flex items-center justify-between">
              <div className="md:hidden">
                <MoMangLogo compact variant="light" />
              </div>
              <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[11.5px] font-semibold text-[#1D4ED8]">
                Cổng quản trị nội bộ
              </div>
              <button
                type="button"
                onClick={handleBackToStorefront}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-[13px] font-semibold text-[#334155] hover:text-[#0071E3] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={2} /> Về trang đặt vé
              </button>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[26px] font-bold text-[#0F172A]">Đăng nhập quản trị</h1>
              <p className="text-[13.5px] text-[#475569] leading-relaxed">
                Nhập tài khoản được cấp để truy cập bảng điều hành Mơ Màng Show.
              </p>
            </div>

            {isStaticDemoHost() && (
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] text-[12.5px] font-medium text-[#92400E] leading-relaxed">
                Link GitHub Pages chỉ chạy bản xem trước tĩnh 2D/3D. Để đăng nhập dữ liệu thật (SQLite / PayOS / App Huy), mở trên máy chủ Node hoặc VPS.
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#1E293B] block">Tên đăng nhập</label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  placeholder="Nhập tên tài khoản..."
                  className="w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#1E293B] block">Mật khẩu</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu..."
                  className="w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-[13px] font-medium text-[#B91C1C]">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="apple-btn-primary w-full py-3 text-[14px] cursor-pointer disabled:opacity-50"
              >
                {loggingIn ? 'Đang đăng nhập...' : 'Đăng nhập hệ thống'}
              </button>
            </form>

            {showDemoQuickFill && (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
                <div className="text-[12px] text-[#475569] font-semibold">Chọn nhanh tài khoản thử nghiệm (Demo)</div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.u}
                      type="button"
                      onClick={() => {
                        setUsername(acc.u);
                        setPassword(acc.p);
                      }}
                      className={`py-2.5 px-2 rounded-lg text-[12px] font-semibold border text-center transition cursor-pointer whitespace-nowrap ${
                        username === acc.u
                          ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                          : 'bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:bg-[#EDF2F7] hover:border-[#94A3B8]'
                      }`}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const groups: NavItem['group'][] = ['operations', 'partners', 'system'];
  const currentItem = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];

  // Mobile Bottom Tab Bar: 4 primary quick tabs based on role + 5th "Thêm" button opening the full drawer
  const mobileQuickOrder: AdminSection[] =
    user.role === 'checkin'
      ? ['checkin']
      : user.role === 'admin'
        ? ['analytics', 'orders', 'customers', 'shows']
        : ['analytics', 'orders', 'customers', 'agents'];
  const mobileQuickItems = mobileQuickOrder
    .map((id) => visibleItems.find((item) => item.id === id))
    .filter((item): item is NavItem => Boolean(item));
  const isOverflowTabActive = !mobileQuickItems.some((item) => item.id === activeTab);

  const MOBILE_SHORT_LABELS: Record<AdminSection, string> = {
    analytics: 'Tổng quan',
    shows: 'Suất diễn',
    orders: 'Đơn hàng',
    customers: 'Khách',
    vouchers: 'Ưu đãi',
    agents: 'Đại lý',
    checkin: 'Soát vé',
    integrations: 'Cấu hình',
  };
  const userInitials = user.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const renderSidebarNav = (collapsed: boolean, onPicked?: () => void) => (
    <div className="flex flex-col h-full bg-white">
      {/* Crisp Brand Header */}
      <div className="h-[60px] px-4 border-b border-[#CBD5E1] flex items-center justify-between gap-2 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <MoMangLogo compact variant="light" />
            <span className="px-1.5 py-0.5 rounded-md bg-[#0F172A] text-white text-[10px] font-bold tracking-wider uppercase shrink-0">
              Admin
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => (onPicked ? onPicked() : setSidebarCollapsed((c) => !c))}
          className="p-1.5 rounded-lg text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9] border border-transparent hover:border-[#CBD5E1] transition cursor-pointer mx-auto lg:mx-0"
          title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        >
          {onPicked ? (
            <X className="w-4 h-4" strokeWidth={2} />
          ) : collapsed ? (
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          ) : (
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          )}
        </button>
      </div>

      {/* High-Contrast Structured Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp, gIdx) => {
          const items = visibleItems.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp} className={gIdx > 0 ? 'pt-4 border-t border-[#E2E8F0] space-y-1' : 'space-y-1'}>
              {!collapsed && (
                <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#475569]">
                  {GROUP_TITLES[grp]}
                </div>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => warmTab(item.id)}
                    onFocus={() => warmTab(item.id)}
                    onClick={() => {
                      switchTab(item.id);
                      onPicked?.();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`admin-nav-btn relative w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13.5px] cursor-pointer ${
                      active
                        ? 'bg-[#0F172A] text-white font-semibold shadow-[0_2px_8px_rgba(15,23,42,0.22)]'
                        : 'text-[#1E293B] hover:text-[#0F172A] hover:bg-[#F1F5F9] font-medium'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                  >
                    {active && !collapsed && (
                      <span className="admin-nav-indicator absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#38BDF8]" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                        active ? 'text-[#38BDF8]' : 'text-[#475569]'
                      }`}
                      strokeWidth={active ? 2.15 : 1.85}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Crisp Footer User Card & Controls */}
      <div className="p-3 border-t border-[#CBD5E1] bg-[#F8FAFC] space-y-2 shrink-0">
        {!collapsed && (
          <div className="p-2.5 rounded-xl bg-white border border-[#CBD5E1] flex items-center gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="w-9 h-9 rounded-full bg-[#0071E3] text-white text-[12px] font-bold flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-[#0F172A] truncate">{user.fullName}</div>
              <div className="text-[11.5px] font-semibold text-[#475569] truncate">{ROLE_LABELS[user.role]}</div>
            </div>
          </div>
        )}
        <div className={collapsed ? 'space-y-1.5' : 'grid grid-cols-2 gap-1.5'}>
          <button
            type="button"
            onClick={handleBackToStorefront}
            title="Về trang đặt vé 2D/3D"
            className="py-2 px-2.5 rounded-lg bg-white border border-[#CBD5E1] text-[12px] font-semibold text-[#1E293B] hover:bg-[#F1F5F9] hover:border-[#94A3B8] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0 text-[#334155]" strokeWidth={2} />
            {!collapsed && <span className="whitespace-nowrap">Bán vé</span>}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className="py-2 px-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[12px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] hover:border-[#FCA5A5] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
            {!collapsed && <span className="truncate">Đăng xuất</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="admin-apple-ui fixed inset-0 z-50 flex overflow-hidden">
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#CBD5E1] shadow-[1px_0_4px_rgba(15,23,42,0.04)] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarNav(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer (smooth GPU slide + backdrop fade) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden flex">
          <div
            className="admin-backdrop-enter fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="admin-drawer-enter relative z-10 w-[276px] max-w-[84vw] h-full shadow-2xl border-r border-[#CBD5E1]">
            {renderSidebarNav(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#EDF2F7]">
        {/* Sharp High-Contrast Top Bar (compact 54px on Mobile, 60px on Desktop) */}
        <header className="shrink-0 h-[54px] lg:h-[60px] px-3.5 sm:px-6 lg:px-8 bg-white border-b border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 -ml-1 rounded-xl text-[#0F172A] hover:bg-[#F1F5F9] active:scale-95 flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" strokeWidth={2.1} />
            </button>
            <div className="flex items-center gap-2 text-[14px] lg:text-[13.5px] min-w-0">
              <span className="text-[#475569] font-medium hidden sm:inline">Mơ Màng Show</span>
              <span className="text-[#94A3B8] hidden sm:inline">/</span>
              <span
                key={activeTab}
                className="admin-crumb-enter font-bold text-[#0F172A] truncate"
              >
                {currentItem?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#6EE7B7] text-[11px] sm:text-[12px] font-semibold text-[#047857]">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" />
              <span className="hidden sm:inline">Đồng bộ trực tiếp</span>
              <span className="sm:hidden">Live</span>
            </div>
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="lg:hidden apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 3D
            </button>
          </div>
        </header>

        {/* Scrollable Workspace — Extra bottom clearance on mobile for Bottom Tab Bar! */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain px-3.5 pt-4 pb-24 sm:px-6 sm:pt-5 lg:px-8 lg:py-7"
        >
          <div className="max-w-[1380px] mx-auto">
            {visitedTabs.includes('analytics') && (
              <div
                className={activeTab === 'analytics' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'analytics'}
              >
                <MemoAnalyticsTab shows={shows} liveTick={tabLiveTicks.analytics} user={user} />
              </div>
            )}
            {visitedTabs.includes('shows') && (
              <div
                className={activeTab === 'shows' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'shows'}
              >
                <MemoShowsPricingTab
                  shows={shows}
                  onShowsChanged={loadShows}
                  liveTick={tabLiveTicks.shows}
                  user={user}
                />
              </div>
            )}
            {visitedTabs.includes('orders') && (
              <div
                className={activeTab === 'orders' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'orders'}
              >
                <MemoTicketingTab
                  shows={shows}
                  onShowsChanged={loadShows}
                  liveTick={tabLiveTicks.orders}
                  user={user}
                />
              </div>
            )}
            {visitedTabs.includes('vouchers') && (
              <div
                className={activeTab === 'vouchers' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'vouchers'}
              >
                <MemoVouchersTab shows={shows} liveTick={tabLiveTicks.vouchers} user={user} />
              </div>
            )}
            {visitedTabs.includes('agents') && (
              <div
                className={activeTab === 'agents' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'agents'}
              >
                <MemoAgentsTab user={user} shows={shows} liveTick={tabLiveTicks.agents} />
              </div>
            )}
            {visitedTabs.includes('customers') && (
              <div
                className={activeTab === 'customers' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'customers'}
              >
                <MemoCustomersTab shows={shows} liveTick={tabLiveTicks.customers} />
              </div>
            )}
            {visitedTabs.includes('checkin') && (
              <div
                className={activeTab === 'checkin' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'checkin'}
              >
                <MemoCheckinTab shows={shows} liveTick={tabLiveTicks.checkin} user={user} />
              </div>
            )}
            {visitedTabs.includes('integrations') && (
              <div
                className={activeTab === 'integrations' ? 'admin-tab-pane-active' : 'admin-tab-pane-hidden'}
                aria-hidden={activeTab !== 'integrations'}
              >
                <MemoIntegrationsTab user={user} liveTick={tabLiveTicks.integrations} />
              </div>
            )}
          </div>
        </main>

        {/* Native iOS-Style Sticky Mobile Bottom Tab Bar (< 1024px) */}
        {visibleItems.length > 1 && (
          <nav
            aria-label="Điều hướng nhanh quản trị"
            className="admin-mobile-tabbar lg:hidden fixed bottom-0 inset-x-0 z-40 px-2 pt-1.5"
          >
            <div className="grid grid-cols-5 gap-1 max-w-lg mx-auto">
              {mobileQuickItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition active:scale-95 cursor-pointer min-h-[48px] ${
                      active
                        ? 'text-[#0071E3] bg-[#EFF6FF]'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={active ? 2.3 : 1.85} />
                    <span className={`text-[10px] min-[380px]:text-[10.5px] leading-tight truncate max-w-full ${active ? 'font-bold' : 'font-medium'}`}>
                      {MOBILE_SHORT_LABELS[item.id]}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition active:scale-95 cursor-pointer min-h-[48px] ${
                  isOverflowTabActive || mobileMenuOpen
                    ? 'text-[#0071E3] bg-[#EFF6FF]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Menu className="w-[19px] h-[19px] shrink-0" strokeWidth={isOverflowTabActive ? 2.3 : 1.85} />
                <span className={`text-[10px] min-[380px]:text-[10.5px] leading-tight ${isOverflowTabActive ? 'font-bold' : 'font-medium'}`}>
                  Thêm
                </span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
