import {
  Calendar,
  Cpu,
  Eye,
  Home,
  Info,
  Layers,
  MapPin,
  SlidersHorizontal,
  Ticket,
  User,
  Armchair,
} from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { useVenueStore } from '@/store/useVenueStore';
import type { GraphicsQuality, NavSection } from '@/types/venue';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'schedule', label: 'Lịch diễn', icon: Calendar },
  { id: 'seats', label: 'Chọn ghế', icon: Armchair },
  { id: 'my-tickets', label: 'Vé của tôi', icon: Ticket },
  { id: 'about', label: 'Giới thiệu', icon: Info },
];

export function TopNavBar() {
  const activeNav = useVenueStore((s) => s.activeNav);
  const setActiveNav = useVenueStore((s) => s.setActiveNav);
  const renderViewMode = useVenueStore((s) => s.renderViewMode);
  const setRenderViewMode = useVenueStore((s) => s.setRenderViewMode);
  const graphicsQuality = useVenueStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useVenueStore((s) => s.setGraphicsQuality);
  const ordersCount = useVenueStore((s) => s.orders.length);
  const cartCount = useVenueStore((s) => s.cartSeatIds.length);
  const setMobileDrawerOpen = useVenueStore((s) => s.setMobileDrawerOpen);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);

  if (isZenFullscreen) return null;

  const cycleQuality = () => {
    const order: GraphicsQuality[] = ['ULTRA', 'HIGH', 'MOBILE'];
    const next = order[(order.indexOf(graphicsQuality) + 1) % order.length];
    setGraphicsQuality(next);
  };

  return (
    <header className="h-14 shrink-0 z-30 px-3 lg:px-5 flex items-center justify-between gap-2 bg-gradient-to-b from-[#070B10]/98 via-[#0A1018]/92 to-[#0A1018]/80 border-b border-[#E8B951]/18 backdrop-blur-xl">
      {/* Left: Brand Cloud Logo */}
      <button
        type="button"
        onClick={() => setActiveNav('seats')}
        className="flex items-center hover:opacity-95 transition shrink-0"
      >
        <MoMangLogo compact={false} />
      </button>

      {/* Center: Main Navigation Pills */}
      <nav className="hidden md:flex items-center gap-1 lg:gap-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-[13px] font-medium transition-all ${
                active
                  ? 'gold-tab-active font-semibold'
                  : 'text-[#C8CDD6] hover:text-white hover:bg-white/[0.06] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.id === 'my-tickets' && ordersCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#E8B951] text-[#141008]">
                  {ordersCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Realistic/Ticket Mode, Graphics Quality, Venue Location Pill & Account */}
      <div className="flex items-center gap-2">
        {/* Realistic vs Ticket View Switcher */}
        <div
          className="hidden xl:flex items-center rounded-full p-0.5 bg-[#0D1520] border border-white/12 text-[11px]"
          title="Chuyển giữa màu ghế thực tế và lớp màu phân hạng vé"
        >
          <button
            type="button"
            onClick={() => setRenderViewMode('realistic')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition ${
              renderViewMode === 'realistic'
                ? 'bg-[#E8B951]/25 text-[#F9DE91] font-semibold'
                : 'text-[#A1A8B3] hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" /> Chân thực
          </button>
          <button
            type="button"
            onClick={() => setRenderViewMode('ticket')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full transition ${
              renderViewMode === 'ticket'
                ? 'bg-[#EC008C]/30 text-pink-200 font-semibold'
                : 'text-[#A1A8B3] hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" /> Hạng vé
          </button>
        </div>

        {/* Graphics Quality Preset Cycle Pill */}
        <button
          type="button"
          onClick={cycleQuality}
          title="Đổi cấu hình đồ họa (ULTRA / HIGH / MOBILE)"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-[11px] font-semibold text-[#D6DCE6] transition"
        >
          <Cpu className="w-3.5 h-3.5 text-[#E8B951]" />
          <span>{graphicsQuality}</span>
        </button>

        {/* Venue Badge Pill matching reference screenshot */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0E1622] border border-white/15 text-xs text-[#E5E7EB]">
          <MapPin className="w-3.5 h-3.5 text-[#F9DE91]" />
          <span>Mơ Màng Show - Tam Đảo</span>
        </div>

        {/* Mobile Quick Sidebar/Map Drawer Toggle */}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-full glass-pill text-xs font-semibold text-[#F9DE91]"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Sơ đồ</span>
          {cartCount > 0 && (
            <span className="px-1.5 rounded-full bg-[#E8B951] text-[#141008] text-[10px] font-bold">
              {cartCount}
            </span>
          )}
        </button>

        {/* Account / My Tickets Avatar Button */}
        <button
          type="button"
          onClick={() => setActiveNav('my-tickets')}
          title="Tài khoản & Vé của tôi"
          className="relative w-9 h-9 rounded-full bg-[#111A27] hover:bg-[#1A2738] border border-white/20 flex items-center justify-center text-[#E5E7EB] hover:text-[#F9DE91] transition"
        >
          <User className="w-4 h-4" />
          {ordersCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#E8B951] text-[#141008] text-[9px] font-bold flex items-center justify-center">
              {ordersCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
