import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, MessageCircleMore, Phone, X } from 'lucide-react';
import {
  DEFAULT_SUPPORT_WIDGET_CONFIG,
  huyFetchSupportWidgetConfig,
  type SupportWidgetConfig,
} from '@/services/huyApiClient';
import { useVenueStore } from '@/store/useVenueStore';

function toTelHref(rawPhone: string): string {
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

function toMessengerHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://m.me/${trimmed.replace(/^[@/]+/, '')}`;
}

function toZaloHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Normalize plain Vietnamese phone number (e.g. "092 900 9999" or "+84 929 009 999") -> https://zalo.me/0929009999
  if (/^[\d\s.+()-]{8,20}$/.test(trimmed)) {
    let digits = trimmed.replace(/[^\d]/g, '');
    if (digits.startsWith('84') && digits.length >= 10) {
      digits = `0${digits.slice(2)}`;
    }
    return `https://zalo.me/${digits}`;
  }
  return `https://zalo.me/${trimmed.replace(/^[@/]+/, '')}`;
}

function MessengerBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <defs>
        <linearGradient id="mmMessengerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00C6FF" />
          <stop offset="55%" stopColor="#0072FF" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
      </defs>
      <path
        fill="url(#mmMessengerGrad)"
        d="M12 2C6.477 2 2 6.145 2 11.26c0 2.91 1.454 5.504 3.726 7.202.194.145.31.373.318.615l.064 1.918a.75.75 0 0 0 1.052.66l2.14-.944a.78.78 0 0 1 .52-.037c.685.188 1.418.288 2.18.288 5.523 0 10-4.145 10-9.26S17.523 2 12 2Z"
      />
      <path
        fill="#FFFFFF"
        d="m17.004 8.81-2.94 4.666a1.5 1.5 0 0 1-2.17.4l-2.34-1.754a.6.6 0 0 0-.722 0l-3.16 2.398c-.421.32-.972-.185-.688-.635l2.94-4.666a1.5 1.5 0 0 1 2.17-.4l2.34 1.754a.6.6 0 0 0 .722 0l3.16-2.398c.421-.32.972.185.688.635Z"
      />
    </svg>
  );
}

function ZaloBrandIcon() {
  return (
    <span
      className="w-8 h-8 rounded-full bg-[#0068FF] text-white font-black text-[13px] tracking-tight flex items-center justify-center shadow-[0_3px_10px_rgba(0,104,255,0.4)] shrink-0"
      aria-hidden="true"
    >
      Z
    </span>
  );
}

/**
 * Luxury Mơ Màng Omnichannel Floating Support Widget (Mobile & Desktop PC):
 * - Dynamically configured from Admin Settings (`GET /api/v1/settings/support-widget/public`)
 * - Automatically repositions cleanly on Mobile Home vs Mobile 2D Seat Map vs Mobile 3D vs Desktop PC
 *   so it NEVER covers the "Đặt vé" CTA dock, 3x5 zone grid, Ticket Stub, or floorplan seats!
 */
export function FloatingSupportWidget({
  isMobileViewport,
  isPreviewRoute = false,
}: {
  isMobileViewport: boolean;
  isPreviewRoute?: boolean;
}) {
  const activeNav = useVenueStore((s) => s.activeNav);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const mobileViewMode = useVenueStore((s) => s.mobileViewMode);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);
  const isBookingModalOpen = useVenueStore((s) => s.isBookingModalOpen);
  const isCompareOpen = useVenueStore((s) => s.isCompareOpen);
  const isSellerPortalOpen = useVenueStore((s) => s.isSellerPortalOpen);
  const isMobileDrawerOpen = useVenueStore((s) => s.isMobileDrawerOpen);

  const [config, setConfig] = useState<SupportWidgetConfig>(DEFAULT_SUPPORT_WIDGET_CONFIG);
  const [open, setOpen] = useState(false);
  const lastFetchedRef = useRef<number>(0);

  const isCalibrateUrl = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      const flag = new URLSearchParams(window.location.search).get('calibrate');
      return flag === '1' || flag === 'true';
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncConfig = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastFetchedRef.current < 45_000) return;
      lastFetchedRef.current = now;
      const remote = await huyFetchSupportWidgetConfig();
      if (active && remote) {
        setConfig(remote);
      }
    };

    void syncConfig(true);

    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncConfig(false);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  // Close popup automatically on Escape or when navigating / opening modals
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (isBookingModalOpen || isCompareOpen || isSellerPortalOpen || isMobileDrawerOpen) {
      setOpen(false);
    }
  }, [isBookingModalOpen, isCompareOpen, isSellerPortalOpen, isMobileDrawerOpen]);

  const messengerHref = toMessengerHref(config.messengerUrl);
  const zalo1Href = toZaloHref(config.zalo1Url);
  const zalo2Href = toZaloHref(config.zalo2Url);
  const hasAnyChannel =
    config.hotlines.length > 0 || Boolean(messengerHref) || Boolean(zalo1Href) || Boolean(zalo2Href);

  const shouldHide =
    !config.enabled ||
    !hasAnyChannel ||
    isCalibrateUrl ||
    activeNav === 'admin' ||
    isZenFullscreen ||
    isBookingModalOpen ||
    isCompareOpen ||
    isSellerPortalOpen ||
    isMobileDrawerOpen;

  if (shouldHide) return null;

  // Smart context-aware anchoring:
  // - Mobile 2D seat map: floats cleanly in open top-right starry sky below slim header (opens DOWNWARD)
  //   -> ZERO overlap with "Đặt vé" button, 3x5 zone grid, Ticket Stub, or floorplan seats!
  // - Mobile 3D view: floats cleanly above the bottom 3D action pill (opens UPWARD)
  // - Mobile Home / Schedule / My-Tickets / About & Desktop PC: classic bottom-right FAB (opens UPWARD)
  const isMobileOn2DMap =
    isMobileViewport && hasPickedShow && activeNav === 'seats' && mobileViewMode === '2d';
  const isMobileOn3D =
    isMobileViewport && hasPickedShow && activeNav === 'seats' && mobileViewMode === '3d';

  const anchorClass = isMobileOn2DMap
    ? 'top-[calc(max(0.75rem,env(safe-area-inset-top))+3.55rem)] right-3'
    : isMobileOn3D || (isMobileViewport && isPreviewRoute)
      ? 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.9rem)] right-3.5'
      : isMobileViewport
        ? 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+0.65rem)] right-4'
        : 'bottom-6 right-5';

  const fabSizeClass = isMobileOn2DMap
    ? 'w-[42px] h-[42px]'
    : isMobileOn3D || (isMobileViewport && isPreviewRoute)
      ? 'w-[44px] h-[44px]'
      : 'w-[52px] h-[52px]';

  const cardPositionClass = isMobileOn2DMap
    ? 'top-[52px] right-0 origin-top-right'
    : isMobileOn3D || (isMobileViewport && isPreviewRoute)
      ? 'bottom-[54px] right-0 origin-bottom-right'
      : 'bottom-[64px] right-0 origin-bottom-right';

  const zIndexClass = isPreviewRoute ? 'z-[112]' : 'z-[60]';

  return (
    <>
      {/* Transparent tap-outside scrim when open */}
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className={`fixed inset-0 ${isPreviewRoute ? 'z-[111]' : 'z-[58]'} bg-black/20 backdrop-blur-[1px]`}
        />
      )}

      <div className={`fixed ${zIndexClass} pointer-events-auto ${anchorClass}`}>
        {/* Floating Support Popover Card */}
        {open && (
          <div
            role="dialog"
            aria-label="Hỗ trợ khách hàng Mơ Màng Show"
            className={`absolute ${cardPositionClass} mm-support-card-enter w-[296px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#0A1328]/[0.97] backdrop-blur-2xl border border-[#E8B951]/40 shadow-[0_20px_56px_rgba(0,0,0,0.75)] overflow-hidden`}
          >
            {/* Champagne top accent line */}
            <div className="h-[2.5px] w-full bg-gradient-to-r from-[#C9922A] via-[#F9DE91] to-[#C9922A]" />

            {/* Card Header */}
            <div className="px-4 py-3 border-b border-white/10 bg-gradient-to-b from-white/[0.05] to-transparent">
              <h3 className="text-[13.5px] font-extrabold text-[#F9DE91] leading-snug">
                {config.title}
              </h3>
              <p className="mt-0.5 text-[11.5px] text-white/70 leading-snug">{config.subtitle}</p>
            </div>

            {/* Channel Rows */}
            <div className="p-2 space-y-1">
              {/* Hotline Row */}
              {config.hotlines.length > 0 && (
                <div className="rounded-xl px-2.5 py-2.5 bg-white/[0.03] border border-white/[0.06] flex items-start gap-3">
                  <span className="mt-0.5 w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-white leading-tight">Hotline</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {config.hotlines.map((phone, idx) => (
                        <a
                          key={`${phone}-${idx}`}
                          href={toTelHref(phone)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#E8B951]/[0.14] hover:bg-[#E8B951]/25 border border-[#E8B951]/35 text-[11.5px] font-mono font-bold text-[#F9DE91] tabular-nums transition active:scale-95"
                        >
                          {phone}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Messenger Row */}
              {messengerHref && (
                <a
                  href={messengerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="group rounded-xl px-2.5 py-2.5 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-[#0084FF]/45 flex items-center gap-3 transition active:scale-[0.98]"
                >
                  <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                    <MessengerBrandIcon />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-white leading-tight">Messenger</div>
                    <div className="mt-0.5 text-[11px] text-white/65 truncate">
                      {config.messengerLabel}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/35 group-hover:text-[#F9DE91] group-hover:translate-x-0.5 transition shrink-0" />
                </a>
              )}

              {/* Zalo 1 Row */}
              {zalo1Href && (
                <a
                  href={zalo1Href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="group rounded-xl px-2.5 py-2.5 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-[#0068FF]/50 flex items-center gap-3 transition active:scale-[0.98]"
                >
                  <ZaloBrandIcon />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-white leading-tight">Zalo</div>
                    <div className="mt-0.5 text-[11px] text-white/65 truncate">
                      {config.zalo1Label}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/35 group-hover:text-[#F9DE91] group-hover:translate-x-0.5 transition shrink-0" />
                </a>
              )}

              {/* Zalo 2 Row */}
              {zalo2Href && (
                <a
                  href={zalo2Href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="group rounded-xl px-2.5 py-2.5 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] hover:border-[#0068FF]/50 flex items-center gap-3 transition active:scale-[0.98]"
                >
                  <ZaloBrandIcon />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-white leading-tight">Zalo</div>
                    <div className="mt-0.5 text-[11px] text-white/65 truncate">
                      {config.zalo2Label}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/35 group-hover:text-[#F9DE91] group-hover:translate-x-0.5 transition shrink-0" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Circular Floating Launcher Button with Subtle Halo Pulse */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? 'Đóng khung liên hệ hỗ trợ' : 'Liên hệ hỗ trợ khách hàng'}
          title={config.title}
          className={`relative ${fabSizeClass} rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
            open
              ? 'bg-[#0D162C] text-[#F9DE91] border border-[#E8B951]/65 shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
              : 'bg-gradient-to-br from-[#FBE29D] via-[#E8B951] to-[#C88E24] text-[#141008] border border-[#FFF4CE]/75 shadow-[0_8px_26px_rgba(232,185,81,0.48)] hover:brightness-105'
          }`}
        >
          {!open && (
            <span
              aria-hidden="true"
              className="mm-fab-pulse pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[#F9DE91]/55"
            />
          )}
          {open ? (
            <X className={isMobileOn2DMap ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
          ) : (
            <MessageCircleMore
              className={isMobileOn2DMap ? 'w-5 h-5' : 'w-6 h-6'}
              strokeWidth={2.2}
            />
          )}
        </button>
      </div>
    </>
  );
}
