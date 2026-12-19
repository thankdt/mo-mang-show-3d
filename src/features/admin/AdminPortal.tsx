import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Contact2,
  KeyRound,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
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
  shortLabel: string;
  icon: typeof Activity;
  group: 'operations' | 'partners' | 'system';
  roles: AdminUser['role'][];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'analytics',
    label: 'Tổng quan & Báo cáo',
    shortLabel: 'Tổng quan',
    icon: Activity,
    group: 'operations',
    roles: ['admin', 'agency', 'sales', 'ctv'],
  },
  {
    id: 'shows',
    label: 'Suất diễn & Bảng giá',
    shortLabel: 'Suất diễn',
    icon: CalendarDays,
    group: 'operations',
    roles: ['admin'],
  },
  {
    id: 'orders',
    label: 'Đơn hàng & Đặt vé hộ',
    shortLabel: 'Đơn hàng',
    icon: Ticket,
    group: 'operations',
    roles: ['admin', 'agency', 'sales', 'ctv'],
  },
  {
    id: 'vouchers',
    label: 'Khuyến mãi & Voucher',
    shortLabel: 'Voucher',
    icon: Tag,
    group: 'operations',
    roles: ['admin', 'agency', 'sales', 'ctv'],
  },
  {
    id: 'agents',
    label: 'Đại lý & Chiết khấu',
    shortLabel: 'Đại lý',
    icon: Users,
    group: 'partners',
    roles: ['admin', 'agency', 'sales', 'ctv'],
  },
  {
    id: 'customers',
    label: 'Khách hàng CRM',
    shortLabel: 'Khách hàng',
    icon: Contact2,
    group: 'partners',
    roles: ['admin', 'agency', 'sales', 'ctv'],
  },
  {
    id: 'checkin',
    label: 'Soát vé & App Huy',
    shortLabel: 'Soát vé',
    icon: QrCode,
    group: 'partners',
    roles: ['admin', 'checkin', 'agency', 'sales'],
  },
  {
    id: 'integrations',
    label: 'Cấu hình & Nhật ký',
    shortLabel: 'Cấu hình',
    icon: Settings,
    group: 'system',
    roles: ['admin'],
  },
];

const GROUP_TITLES: Record<NavItem['group'], string> = {
  operations: 'Vận hành & Kinh doanh',
  partners: 'Đối tác & Khách hàng',
  system: 'Hệ thống',
};

const ROLE_LABELS: Record<AdminUser['role'], string> = {
  admin: 'Chủ show (Admin)',
  agency: 'Đại lý',
  sales: 'NV Kinh doanh',
  ctv: 'Cộng tác viên',
  checkin: 'Soát vé',
};

const DEMO_ACCOUNTS = [
  { label: 'Chủ show (Admin)', u: 'admin', p: 'admin123' },
  { label: 'Đại lý (Agency)', u: 'daily1', p: '123456' },
  { label: 'NV Kinh doanh', u: 'sales1', p: '123456' },
  { label: 'CTV bán vé', u: 'ctv1', p: '123456' },
  { label: 'Soát vé / App Huy', u: 'soatve1', p: '123456' },
];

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shows, setShows] = useState<Array<ShowEvent & { status?: string }>>(storeShows);
  const [liveTick, setLiveTick] = useState(0);
  const liveTickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        setActiveTab(res.user.role === 'checkin' ? 'checkin' : 'analytics');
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
        setLiveTick((t) => t + 1);
      }, 350);
    };
    const disconnect = connectSeatSyncSocket((msg) => {
      if (
        [
          'checkin_update',
          'order_update',
          'seat_update',
          'shows_update',
          'notification_update',
          'vouchers_update',
          'commission_rules_update',
          'payouts_update',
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
    setActiveTab(res.user.role === 'checkin' ? 'checkin' : 'analytics');
  };

  const handleLogout = () => {
    setAdminToken(null);
    setUser(null);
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
      <div className="admin-light-theme fixed inset-0 z-50 bg-white flex items-center justify-center text-sm font-medium text-slate-700">
        Đang kiểm tra phiên đăng nhập quản trị...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="admin-light-theme fixed inset-0 z-50 bg-slate-50 overflow-y-auto flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <MoMangLogo compact variant="light" />
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Về trang đặt vé
            </button>
          </div>

          <div>
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#E8B951] font-bold">
              Admin Portal V2 • Đại Lý • Soát Vé
            </div>
            <h1 className="text-xl font-bold text-white mt-1">Đăng nhập hệ thống Mơ Màng Show</h1>
            <p className="text-xs text-white/60 mt-1">
              Dành cho Chủ show (Admin), Đại lý, Nhân viên kinh doanh, CTV và Nhân viên soát vé tại cổng.
            </p>
          </div>

          {isStaticDemoHost() && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200 leading-relaxed">
              Bạn đang xem trên link tĩnh GitHub Pages (chỉ chạy giao diện frontend 2D/3D). Để đăng nhập trang quản trị thật &amp; đồng bộ DB SQLite / PayOS / App Huy, hãy mở trên máy chủ Node/VPS (VD: <code>http://127.0.0.1:5173/admin</code>).
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="text-[11px] text-white/70 block mb-1">Tên đăng nhập</label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white focus:border-[#E8B951] outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] text-white/70 block mb-1">Mật khẩu</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-xs text-white focus:border-[#E8B951] outline-none"
              />
            </div>

            {authError && (
              <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-400/40 text-xs text-red-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="gold-cta w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" /> {loggingIn ? 'Đang xác thực...' : 'Đăng nhập quản trị'}
            </button>
          </form>

          {showDemoQuickFill && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-[10.5px] text-white/55 font-semibold">
                Chọn nhanh tài khoản demo theo phân quyền (chỉ hiện ở môi trường Demo/Sandbox):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.u}
                    type="button"
                    onClick={() => {
                      setUsername(acc.u);
                      setPassword(acc.p);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-[#E8B951]/20 border border-white/10 hover:border-[#E8B951]/50 text-[10.5px] text-white/85 cursor-pointer"
                  >
                    {acc.label} <span className="text-[#F9DE91] font-mono">({acc.u})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const groups: NavItem['group'][] = ['operations', 'partners', 'system'];
  const currentItem = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];

  const renderSidebarNav = (collapsed: boolean, onPicked?: () => void) => (
    <div className="flex flex-col h-full">
      {/* Sidebar Brand Header */}
      <div className="px-3.5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <MoMangLogo compact variant="light" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#F9DE91] truncate flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Admin V2
              </div>
              <div className="text-[9.5px] text-white/45 truncate">Commercial Ops</div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => (onPicked ? onPicked() : setSidebarCollapsed((c) => !c))}
          className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-white/75 cursor-pointer mx-auto lg:mx-0"
          title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        >
          {onPicked ? (
            <X className="w-4 h-4" />
          ) : collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Grouped Navigation Links */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((grp) => {
          const items = visibleItems.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp} className="space-y-1">
              {!collapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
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
                    onClick={() => {
                      setActiveTab(item.id);
                      onPicked?.();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#E8B951] to-[#D4A035] text-[#141008] font-bold shadow-[0_4px_16px_rgba(232,185,81,0.28)]'
                        : 'text-white/75 hover:text-white hover:bg-white/[0.07]'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#141008]' : 'text-[#E8B951]/85'}`} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Sidebar User Profile & Actions Footer */}
      <div className="p-3 border-t border-white/10 bg-black/25 space-y-2">
        {!collapsed && (
          <div className="px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/8">
            <div className="text-xs font-bold text-white truncate">{user.fullName}</div>
            <div className="text-[10px] text-[#F9DE91] flex items-center justify-between gap-1 mt-0.5">
              <span>{ROLE_LABELS[user.role]}</span>
              <span className="font-mono text-white/55">{user.refCode}</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleBackToStorefront}
          title="Về trang đặt vé 2D/3D"
          className={`w-full py-2 px-3 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer ${
            collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#F9DE91] shrink-0" />
          {!collapsed && <span className="truncate">Trang đặt vé 2D/3D</span>}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          title="Đăng xuất"
          className={`w-full py-2 px-3 rounded-xl bg-red-500/12 hover:bg-red-500/22 border border-red-400/30 text-xs font-semibold text-red-200 flex items-center gap-2 cursor-pointer ${
            collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span className="truncate">Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-light-theme fixed inset-0 z-50 bg-[#F8FAFC] text-slate-900 flex overflow-hidden">
      {/* Desktop Sticky Collapsible Luxury Vertical Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#0A111D] border-r border-white/10 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarNav(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden flex">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0A111D] border-r border-[#E8B951]/35 h-full shadow-2xl">
            {renderSidebarNav(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Compact Top Context Header */}
        <header className="shrink-0 h-14 px-4 sm:px-6 bg-[#090F1A]/95 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/8 hover:bg-white/15 text-white cursor-pointer"
              aria-label="Mở menu quản trị"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                {currentItem?.label}
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-400/35 text-emerald-300 text-[9.5px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> ONLINE
                </span>
              </div>
              <div className="text-[10.5px] text-white/50 truncate">
                Mơ Màng Show Tam Đảo • {user.fullName} ({ROLE_LABELS[user.role]})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="lg:hidden px-2.5 py-1.5 rounded-xl bg-white/8 text-[11px] font-semibold text-[#F9DE91] flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 3D
            </button>
          </div>
        </header>

        {/* Scrollable Active Workspace */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-[1440px] mx-auto">
            {activeTab === 'analytics' && <AnalyticsTab shows={shows} liveTick={liveTick} user={user} />}
            {activeTab === 'shows' && (
              <ShowsPricingTab shows={shows} onShowsChanged={loadShows} liveTick={liveTick} user={user} />
            )}
            {activeTab === 'orders' && (
              <TicketingTab shows={shows} onShowsChanged={loadShows} liveTick={liveTick} user={user} />
            )}
            {activeTab === 'vouchers' && <VouchersTab shows={shows} liveTick={liveTick} user={user} />}
            {activeTab === 'agents' && <AgentsTab user={user} shows={shows} liveTick={liveTick} />}
            {activeTab === 'customers' && <CustomersTab liveTick={liveTick} />}
            {activeTab === 'checkin' && <CheckinTab shows={shows} liveTick={liveTick} user={user} />}
            {activeTab === 'integrations' && <IntegrationsTab user={user} liveTick={liveTick} />}
          </div>
        </main>
      </div>
    </div>
  );
}
