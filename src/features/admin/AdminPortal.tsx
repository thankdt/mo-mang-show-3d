import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  KeyRound,
  LogOut,
  QrCode,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { AgentsTab } from '@/features/admin/AgentsTab';
import { AnalyticsTab } from '@/features/admin/AnalyticsTab';
import { CheckinTab } from '@/features/admin/CheckinTab';
import { IntegrationsTab } from '@/features/admin/IntegrationsTab';
import { TicketingTab } from '@/features/admin/TicketingTab';
import { adminApi, getAdminToken, setAdminToken } from '@/services/adminApi';
import { connectSeatSyncSocket, isStaticDemoHost } from '@/services/bookingApi';
import { useVenueStore } from '@/store/useVenueStore';
import type { AdminUser, ShowEvent } from '@/types/venue';

type AdminTab = 'analytics' | 'ticketing' | 'agents' | 'checkin' | 'integrations';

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

  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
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

  // Check server environment (hide demo quick-fill pills automatically in Production / Live PayOS!) & restore JWT session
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

  // Authenticated Staff WebSocket + 350ms debounced liveTick so burst check-ins never spam Analytics API!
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
        ['checkin_update', 'order_update', 'seat_update', 'shows_update', 'notification_update'].includes(msg.type)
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

  // =========================================================================
  // LOGIN GATE
  // =========================================================================
  if (checkingAuth) {
    return (
      <div className="fixed inset-0 z-50 bg-[#060A12] flex items-center justify-center text-sm text-[#F9DE91]">
        Đang kiểm tra phiên đăng nhập quản trị...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#060A12] via-[#0B1220] to-[#060910] overflow-y-auto flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-[#0D1522]/95 border border-[#E8B951]/40 p-6 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <MoMangLogo compact />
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
              Cổng Quản Trị • Đại Lý • Soát Vé
            </div>
            <h1 className="text-xl font-bold text-white mt-1">Đăng nhập hệ thống Mơ Màng Show</h1>
            <p className="text-xs text-white/60 mt-1">
              Dành cho Chủ show (Admin), Đại lý, Nhân viên kinh doanh, CTV và Nhân viên soát vé tại cổng.
            </p>
          </div>

          {isStaticDemoHost() && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200 leading-relaxed">
              Bạn đang xem trên link tĩnh GitHub Pages (chỉ chạy giao diện frontend 2D/3D). Để đăng nhập trang quản trị thật &amp; đồng bộ DB SQLite / PayOS / App Huy, hãy mở trên bản máy chủ Node/VPS (VD: <code>http://127.0.0.1:5173/admin</code>).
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

          {/* 1-Click Demo Role Fillers (automatically hidden in Production / Live PayOS!) */}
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

  // =========================================================================
  // AUTHENTICATED ADMIN / AGENCY / CHECK-IN PORTAL
  // =========================================================================
  const navTabs: Array<{ id: AdminTab; label: string; icon: typeof Activity; roles: AdminUser['role'][] }> = [
    { id: 'analytics', label: '05. Giám sát hoạt động', icon: Activity, roles: ['admin', 'agency', 'sales', 'ctv'] },
    { id: 'ticketing', label: '03. Quản trị bán vé', icon: Ticket, roles: ['admin', 'agency', 'sales', 'ctv'] },
    { id: 'agents', label: '04. Phân tầng đại lý', icon: Users, roles: ['admin', 'agency', 'sales', 'ctv'] },
    { id: 'checkin', label: '09. Kiểm soát vé & App Huy', icon: QrCode, roles: ['admin', 'checkin', 'agency', 'sales'] },
    { id: 'integrations', label: '06 & 08. PayOS / Gmail / Zalo OA', icon: Settings, roles: ['admin', 'agency', 'sales'] },
  ];
  const visibleTabs = navTabs.filter((t) => t.roles.includes(user.role));

  return (
    <div className="fixed inset-0 z-50 bg-[#060A12] text-white flex flex-col overflow-hidden">
      {/* Sticky Top Bar */}
      <header className="shrink-0 px-4 py-2.5 bg-[#0A111D] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MoMangLogo compact />
          <div className="hidden sm:block h-6 w-px bg-white/15" />
          <div className="hidden sm:block">
            <div className="text-xs font-bold text-[#F9DE91] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Hệ thống Quản trị Mơ Màng Show
            </div>
            <div className="text-[10.5px] text-white/55">
              {user.fullName} • <span className="uppercase text-[#F9DE91]">{user.role}</span> • Ref: {user.refCode}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBackToStorefront}
            className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F9DE91]" /> Trang bán vé 2D/3D
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/35 text-xs font-semibold text-red-200 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Đăng xuất
          </button>
        </div>
      </header>

      {/* Horizontal Tab Bar */}
      <nav className="shrink-0 px-4 py-2 bg-[#080E18] border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-[#E8B951] text-[#141008] shadow-[0_4px_16px_rgba(232,185,81,0.3)]'
                  : 'bg-white/[0.04] text-white/75 hover:text-white hover:bg-white/10 border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Active Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
          {activeTab === 'analytics' && <AnalyticsTab shows={shows} liveTick={liveTick} user={user} />}
          {activeTab === 'ticketing' && (
            <TicketingTab shows={shows} onShowsChanged={loadShows} liveTick={liveTick} user={user} />
          )}
          {activeTab === 'agents' && <AgentsTab user={user} liveTick={liveTick} />}
          {activeTab === 'checkin' && <CheckinTab shows={shows} liveTick={liveTick} user={user} />}
          {activeTab === 'integrations' && <IntegrationsTab user={user} liveTick={liveTick} />}
        </div>
      </main>
    </div>
  );
}
