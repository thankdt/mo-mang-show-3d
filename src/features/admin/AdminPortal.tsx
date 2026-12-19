import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Contact2,
  LogOut,
  Menu,
  QrCode,
  Settings,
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
  { id: 'vouchers', label: 'Mã giảm giá', icon: Tag, group: 'operations', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'agents', label: 'Đại lý & Chiết khấu', icon: Users, group: 'partners', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'customers', label: 'Khách hàng', icon: Contact2, group: 'partners', roles: ['admin', 'agency', 'sales', 'ctv'] },
  { id: 'checkin', label: 'Soát vé tại cổng', icon: QrCode, group: 'partners', roles: ['admin', 'checkin', 'agency', 'sales'] },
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
      <div className="admin-apple-ui fixed inset-0 z-50 flex items-center justify-center text-[13px] text-[#6E6E73]">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  // =========================================================================
  // APPLE-STYLE MINIMALIST LOGIN GATE
  // =========================================================================
  if (!user) {
    return (
      <div className="admin-apple-ui fixed inset-0 z-50 overflow-y-auto flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-[400px] apple-card p-8 space-y-6">
          <div className="flex items-center justify-between">
            <MoMangLogo compact variant="light" />
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="text-[12.5px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] inline-flex items-center gap-1 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} /> Trang đặt vé
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-[22px] font-semibold text-[#1D1D1F]">Đăng nhập quản trị</h1>
            <p className="text-[13px] text-[#6E6E73] leading-relaxed">
              Hệ thống vận hành vé, đại lý và soát vé Mơ Màng Show.
            </p>
          </div>

          {isStaticDemoHost() && (
            <div className="p-3.5 rounded-xl bg-[#FFF8EB] border border-[#F5DFB0] text-[12px] text-[#8A5A00] leading-relaxed">
              Link GitHub Pages chỉ chạy bản xem trước tĩnh 2D/3D. Để đăng nhập dữ liệu thật (SQLite / PayOS / App Huy), mở trên máy chủ Node hoặc VPS.
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#3A3A3C] block">Tên đăng nhập</label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full px-3.5 py-2.5"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#3A3A3C] block">Mật khẩu</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full px-3.5 py-2.5"
              />
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-[#FFF2F2] border border-[#FFD6D6] text-[12.5px] text-[#D70015]">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="apple-btn-primary w-full py-2.5 text-[13.5px] cursor-pointer disabled:opacity-50"
            >
              {loggingIn ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          {showDemoQuickFill && (
            <div className="pt-4 border-t border-black/[0.06] space-y-2.5">
              <div className="text-[11.5px] text-[#86868B] font-medium">Tài khoản thử nghiệm nhanh</div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.u}
                    type="button"
                    onClick={() => {
                      setUsername(acc.u);
                      setPassword(acc.p);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[12px] font-medium border transition cursor-pointer ${
                      username === acc.u
                        ? 'bg-[#1D1D1F] text-white border-[#1D1D1F]'
                        : 'bg-[#F5F5F7] text-[#3A3A3C] border-transparent hover:bg-[#E8E8ED]'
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
    );
  }

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const groups: NavItem['group'][] = ['operations', 'partners', 'system'];
  const currentItem = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];
  const userInitials = user.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const renderSidebarNav = (collapsed: boolean, onPicked?: () => void) => (
    <div className="flex flex-col h-full bg-[#FBFBFD]">
      {/* Brand Row */}
      <div className="h-14 px-4 border-b border-black/[0.06] flex items-center justify-between gap-2 shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <MoMangLogo compact variant="light" />
          </div>
        )}
        <button
          type="button"
          onClick={() => (onPicked ? onPicked() : setSidebarCollapsed((c) => !c))}
          className="p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition cursor-pointer mx-auto lg:mx-0"
          title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
        >
          {onPicked ? (
            <X className="w-4 h-4" strokeWidth={1.75} />
          ) : collapsed ? (
            <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      </div>

      {/* macOS-Style Grouped Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((grp) => {
          const items = visibleItems.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp} className="space-y-0.5">
              {!collapsed && (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-[0.02em] text-[#86868B]">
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
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[13px] transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-black/[0.065] text-[#1D1D1F] font-semibold'
                        : 'text-[#515154] hover:text-[#1D1D1F] hover:bg-black/[0.035] font-medium'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                  >
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-[#1D1D1F]' : 'text-[#86868B]'}`}
                      strokeWidth={active ? 2 : 1.7}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Subtle Bottom Profile & Navigation Footer */}
      <div className="p-3 border-t border-black/[0.06] space-y-1.5 shrink-0">
        {!collapsed && (
          <div className="px-2.5 py-2 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#1D1D1F] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-[#1D1D1F] truncate">{user.fullName}</div>
              <div className="text-[11px] text-[#86868B] truncate">{ROLE_LABELS[user.role]}</div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleBackToStorefront}
          title="Về trang đặt vé 2D/3D"
          className={`w-full py-2 px-2.5 rounded-[9px] text-[12.5px] font-medium text-[#515154] hover:text-[#1D1D1F] hover:bg-black/[0.04] flex items-center gap-2 transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <ArrowLeft className="w-4 h-4 shrink-0 text-[#86868B]" strokeWidth={1.75} />
          {!collapsed && <span className="truncate">Về trang bán vé</span>}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          title="Đăng xuất"
          className={`w-full py-2 px-2.5 rounded-[9px] text-[12.5px] font-medium text-[#D70015] hover:bg-[#FFF2F2] flex items-center gap-2 transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          {!collapsed && <span className="truncate">Đăng xuất</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-apple-ui fixed inset-0 z-50 flex overflow-hidden">
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-black/[0.07] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {renderSidebarNav(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden flex">
          <div className="fixed inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl border-r border-black/[0.08]">
            {renderSidebarNav(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#F5F5F7]">
        {/* Translucent Hairline Top Navigation Bar */}
        <header className="shrink-0 h-14 px-5 sm:px-8 bg-white/85 backdrop-blur-xl border-b border-black/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#1D1D1F] hover:bg-black/[0.05] cursor-pointer"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="text-[#86868B] hidden sm:inline">Mơ Màng Show</span>
              <span className="text-[#C7C7CC] hidden sm:inline">/</span>
              <span className="font-semibold text-[#1D1D1F] truncate">{currentItem?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[#6E6E73]">
              <span className="w-2 h-2 rounded-full bg-[#34C759]" />
              <span>Đồng bộ trực tiếp</span>
            </div>
            <button
              type="button"
              onClick={handleBackToStorefront}
              className="lg:hidden apple-btn-secondary px-2.5 py-1.5 text-[12px] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 3D
            </button>
          </div>
        </header>

        {/* Scrollable Workspace with Generous Breathing Room */}
        <main className="flex-1 min-h-0 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
          <div className="max-w-[1360px] mx-auto">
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
