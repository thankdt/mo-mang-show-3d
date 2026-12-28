import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ALL_SEATS, MACRO_ZONES, SEATS_BY_ID } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent } from '@/types/venue';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import { filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';
import { adaptLiveShowsForV30, formatVndShort } from './v30Adapter';

const InteractiveSeatMap2D = lazy(() =>
  import('@/features/seat-map/InteractiveSeatMap2D').then((m) => ({
    default: m.InteractiveSeatMap2D,
  })),
);

export interface MomangLiveSeatModalProps {
  open: boolean;
  initialShowId?: string | null;
  onClose: () => void;
  onOpenIn3D: (show: ShowEvent) => void;
}

function formatHoldCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Live Interactive 869-Seat Booking Modal for `/trang-chu-moi` & `/lich-dien-moi`.
 * Portaled directly to `document.body` so ZERO `.mmv30` CSS rules leak into `InteractiveSeatMap2D`!
 * Includes live Show Switcher, real Socket.IO statuses, 10:00 seat hold countdown, and direct PayOS checkout.
 */
export function MomangLiveSeatModal({
  open,
  initialShowId,
  onClose,
  onOpenIn3D,
}: MomangLiveSeatModalProps) {
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const syncServerShowState = useVenueStore((s) => s.syncServerShowState);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const holdExpiresAt = useVenueStore((s) => s.holdExpiresAt);
  const expireHoldIfNeeded = useVenueStore((s) => s.expireHoldIfNeeded);
  const removeSeatFromCart = useVenueStore((s) => s.removeSeatFromCart);
  const clearCart = useVenueStore((s) => s.clearCart);
  const setBookingModalOpen = useVenueStore((s) => s.setBookingModalOpen);
  const isBookingModalOpen = useVenueStore((s) => s.isBookingModalOpen);
  const seatOverridesByShow = useVenueStore((s) => s.seatOverridesByShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const filterZone = useVenueStore((s) => s.filterZone);
  const setFilterZone = useVenueStore((s) => s.setFilterZone);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resetViewSeq, setResetViewSeq] = useState(0);
  const [isMobileModal, setIsMobileModal] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileModal(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Reset zone filter back to full overview each time modal opens cleanly
  useEffect(() => {
    if (!open) return;
    setFilterZone('ALL');
    setResetViewSeq((n) => n + 1);
  }, [open, setFilterZone]);

  const visibleShows = useMemo(() => filterVisiblePublicShows(shows), [shows]);
  const { allItems } = useMemo(() => adaptLiveShowsForV30(shows), [shows]);

  // Ensure a valid visible bookable show is selected when modal opens
  useEffect(() => {
    if (!open || visibleShows.length === 0) return;
    if (initialShowId && visibleShows.some((s) => s.id === initialShowId)) {
      if (selectedShowId !== initialShowId) {
        selectShow(initialShowId);
      } else {
        void syncServerShowState(initialShowId, { lightweightResync: true });
      }
      return;
    }
    const alreadyValid = visibleShows.some((s) => s.id === selectedShowId);
    if (!alreadyValid) {
      const preferred =
        visibleShows.find((s) => getShowLifecycle(s).isBookable) ?? visibleShows[0];
      if (preferred) selectShow(preferred.id);
    } else if (selectedShowId) {
      void syncServerShowState(selectedShowId, { lightweightResync: true });
    }
  }, [open, initialShowId, visibleShows, selectedShowId, selectShow, syncServerShowState]);

  // Live 1-second hold countdown ticker
  useEffect(() => {
    if (!open || !holdExpiresAt || cartSeatIds.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const cur = Date.now();
      setNowMs(cur);
      if (cur >= holdExpiresAt) {
        expireHoldIfNeeded();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, holdExpiresAt, cartSeatIds.length, expireHoldIfNeeded]);

  // Lock page scroll while modal is open & handle Escape cleanly (yields to BookingModal if open)
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    html.classList.add('mmv30-lock-scroll');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBookingModalOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      html.classList.remove('mmv30-lock-scroll');
      window.removeEventListener('keydown', onKey);
    };
  }, [open, isBookingModalOpen, onClose]);

  const activeShow = useMemo(
    () =>
      visibleShows.find((s) => s.id === selectedShowId) ??
      visibleShows[0] ??
      shows[0],
    [visibleShows, selectedShowId, shows],
  );

  const activeOverrides = activeShow ? seatOverridesByShow[activeShow.id] : undefined;
  const activeStatuses = activeShow ? seatStatusesByShow[activeShow.id] : undefined;

  const availableCount = useMemo(() => {
    if (!activeStatuses) return ALL_SEATS.length;
    let count = 0;
    for (const s of ALL_SEATS) {
      const st = activeStatuses[s.id];
      if (!st || st === 'available') count++;
    }
    return count;
  }, [activeStatuses]);

  const zoneCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const mz of MACRO_ZONES) map[mz.label] = 0;
    for (const s of ALL_SEATS) {
      const st = activeStatuses?.[s.id];
      if (st && st !== 'available') continue;
      if (s.zoneLabel in map) {
        map[s.zoneLabel] = (map[s.zoneLabel] ?? 0) + 1;
      }
    }
    return map;
  }, [activeStatuses]);

  const cartSummary = useMemo(() => {
    if (!activeShow || cartSeatIds.length === 0) {
      return { items: [] as Array<{ id: string; price: number }>, total: 0 };
    }
    let total = 0;
    const items = cartSeatIds.map((id) => {
      const seat = SEATS_BY_ID[id];
      const pricing = seat
        ? getEffectiveSeatPricing(activeShow, seat, activeOverrides)
        : { price: 0 };
      total += pricing.price;
      return { id, price: pricing.price };
    });
    return { items, total };
  }, [activeShow, cartSeatIds, activeOverrides]);

  const isBookable = activeShow ? getShowLifecycle(activeShow).isBookable : false;
  const holdRemainingMs = holdExpiresAt ? Math.max(0, holdExpiresAt - nowMs) : 0;

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="mmv30-live-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Chọn ghế và đặt vé trực tiếp trên sơ đồ 869 ghế Mơ Màng Show"
    >
      <div className="mmv30-live-modal-shell">
        {/* Top Bar: Official Logo + Live Show Switcher + 3D Handoff + Close */}
        <header className="mmv30-live-modal-head">
          <div className="mmv30-live-modal-title-group">
            <img
              src="/images/brand/logo-momang.webp"
              alt="Mơ Màng Show"
              className="mmv30-live-modal-logo"
            />
            <div className="mmv30-live-modal-select-wrap">
              <label htmlFor="mmv30-live-show-select" className="mmv30-live-modal-eyebrow">
                CHỌN SUẤT DIỄN · {availableCount}/{ALL_SEATS.length} GHẾ TRỐNG
              </label>
              <select
                id="mmv30-live-show-select"
                className="mmv30-live-show-select"
                value={activeShow?.id || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  if (nextId && nextId !== selectedShowId) {
                    selectShow(nextId);
                  }
                }}
              >
                {allItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.isSpecial ? '★ ' : ''}
                    {item.dayMonthShort} ({item.weekdayShort}) · {item.titleClean} · từ{' '}
                    {item.minPriceLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mmv30-live-modal-actions">
            {activeShow && (
              <button
                type="button"
                className="mmv30-live-3d-btn"
                onClick={() => {
                  onClose();
                  onOpenIn3D(activeShow);
                }}
              >
                <span className="mmv30-live-3d-full">Xem góc nhìn 3D →</span>
                <span className="mmv30-live-3d-short">3D →</span>
              </button>
            )}
            <button
              type="button"
              className="mmv30-live-close-btn"
              onClick={onClose}
              aria-label="Đóng sơ đồ chọn ghế"
            >
              <span className="mmv30-live-close-full">Đóng ✕</span>
              <span className="mmv30-live-close-short" aria-hidden="true">✕</span>
            </button>
          </div>
        </header>

        {/* Mobile Quick-Zoom Zone Strip (1-thumb zone jump matching MobileExperience!) */}
        {isMobileModal && (
          <div className="mmv30-live-zone-strip" role="tablist" aria-label="Chọn nhanh khu vực ghế">
            <button
              type="button"
              role="tab"
              aria-selected={filterZone === 'ALL'}
              className={`mmv30-live-zone-chip${filterZone === 'ALL' ? ' is-active' : ''}`}
              onClick={() => {
                setFilterZone('ALL');
                setResetViewSeq((n) => n + 1);
              }}
            >
              Tất cả <span>{availableCount}</span>
            </button>
            {MACRO_ZONES.map((mz) => {
              const cnt = zoneCounts[mz.label] ?? 0;
              const isSelected = filterZone === mz.label;
              const shortLabel = mz.label
                .replace(' (Trong nhà)', '')
                .replace(' (Lưới)', ' Lưới')
                .replace(/^C$/, 'Khu C');
              return (
                <button
                  key={mz.label}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`mmv30-live-zone-chip${isSelected ? ' is-active' : ''}${cnt === 0 ? ' is-empty' : ''}`}
                  onClick={() => setFilterZone(isSelected ? 'ALL' : mz.label)}
                >
                  {shortLabel} <span>{cnt}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Interactive Real 869-Seat 2D Floorplan (outside .mmv30 -> 0 CSS conflict!) */}
        <div className="mmv30-live-modal-body">
          <Suspense
            fallback={
              <div className="mmv30-live-modal-loading">
                Đang tải sơ đồ tương tác 869 ghế thật...
              </div>
            }
          >
            <InteractiveSeatMap2D
              fillHeight={!isMobileModal}
              mobileHero={isMobileModal}
              resetViewSeq={resetViewSeq}
            />
          </Suspense>
        </div>

        {/* Sticky Live Cart, 10:00 Hold Countdown & Direct Checkout Bar */}
        <footer className="mmv30-live-modal-foot">
          <div className="mmv30-live-cart-left">
            {cartSummary.items.length > 0 ? (
              <>
                <div className="mmv30-live-seat-chips">
                  {cartSummary.items.slice(0, 8).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="mmv30-live-seat-chip"
                      title={`Bỏ chọn ghế ${s.id}`}
                      onClick={() => void removeSeatFromCart(s.id)}
                    >
                      <span>{s.id}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  {cartSummary.items.length > 8 && (
                    <span className="mmv30-live-seat-more">
                      +{cartSummary.items.length - 8} ghế
                    </span>
                  )}
                  <button
                    type="button"
                    className="mmv30-live-clear-btn"
                    onClick={() => void clearCart()}
                  >
                    Xóa hết
                  </button>
                </div>
                <div className="mmv30-live-cart-meta-row">
                  <span className="mmv30-live-cart-note">
                    {cartSummary.items.length} vé đã chọn · Đã bao gồm 01 đồ uống/vé
                  </span>
                  {holdRemainingMs > 0 && (
                    <span className="mmv30-live-hold-pill">
                      Giữ chỗ {formatHoldCountdown(holdRemainingMs)}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <p className="mmv30-live-cart-hint">
                Chạm trực tiếp vào ghế trống trên sơ đồ để chọn chỗ và mua vé ngay · Đã gồm 01 đồ
                uống/vé.
              </p>
            )}
          </div>

          <div className="mmv30-live-cart-right">
            {cartSummary.items.length > 0 && (
              <div className="mmv30-live-total">
                <small>Tạm tính</small>
                <strong>{formatVndShort(cartSummary.total)}</strong>
              </div>
            )}
            <button
              type="button"
              className="mmv30-live-checkout-btn"
              disabled={!isBookable || cartSummary.items.length === 0}
              onClick={() => setBookingModalOpen(true)}
            >
              {!isBookable
                ? 'Suất diễn chưa mở bán'
                : cartSummary.items.length > 0
                  ? `Thanh toán & Giữ chỗ (${cartSummary.items.length}) →`
                  : 'Chọn ghế để đặt vé'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
