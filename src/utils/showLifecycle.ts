import type { ShowEvent } from '@/types/venue';

export type EffectiveShowStatus = 'open' | 'sold_out' | 'all_held' | 'paused' | 'ended';

export interface ShowLifecycleDisplay {
  effectiveStatus: EffectiveShowStatus;
  label: string;
  shortBadge: string;
  isBookable: boolean;
  isClosed: boolean;
  availableCount: number | null;
  darkBadgeClass: string;
  lightBadgeClass: string;
  noticeText: string | null;
}

export function getShowEndTimestampMs(show: ShowEvent): number | null {
  if (show.endAtIso) {
    const parsed = Date.parse(show.endAtIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  const m = String(show.showDate || '').match(/^(\d{4}-\d{2}-\d{2})/) ||
    (() => {
      const dm = String(show.dateLabel || '').match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
      return dm ? [`${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`] : null;
    })();
  if (!m) return null;
  const ymd = m[0];
  const times = Array.from(String(show.timeLabel || '').matchAll(/(\d{1,2})\s*[:hH]\s*(\d{2})/g)).map((t) => ({
    h: Math.min(23, Math.max(0, Number(t[1]))),
    min: Math.min(59, Math.max(0, Number(t[2]))),
  }));
  let endH = 23;
  let endMin = 59;
  let nextDay = false;
  if (times.length >= 2) {
    endH = times[times.length - 1].h;
    endMin = times[times.length - 1].min;
    if (endH * 60 + endMin <= times[0].h * 60 + times[0].min) nextDay = true;
  }
  const ms = Date.parse(`${ymd}T${String(endH).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00+07:00`);
  if (!Number.isFinite(ms)) return null;
  return ms + (nextDay ? 86_400_000 : 0);
}

/**
 * Returns true if the show is already marked ended or its scheduled Vietnam end time has elapsed.
 */
export function isShowEnded(show: ShowEvent, nowMs = Date.now()): boolean {
  if (show.status === 'ended' || show.effectiveStatus === 'ended') {
    return true;
  }
  const endMs = getShowEndTimestampMs(show);
  return endMs !== null && nowMs >= endMs;
}

/**
 * Filters public storefront shows so ended shows are automatically hidden everywhere.
 */
export function filterVisiblePublicShows(shows: ShowEvent[], nowMs = Date.now()): ShowEvent[] {
  return shows.filter((sh) => !isShowEnded(sh, nowMs));
}

/**
 * Neutral placeholder used only when 0 upcoming shows are currently scheduled so UI
 * never falls back to a hardcoded past show.
 */
export const EMPTY_UPCOMING_SHOW: ShowEvent = {
  id: '',
  slug: 'dang-cap-nhat-lich-dien',
  title: 'Mơ Màng Show — Đang cập nhật lịch diễn',
  artist: 'Mơ Màng Show',
  subtitle: 'Lịch diễn mới sẽ tự động cập nhật trực tiếp từ momangshow.vn',
  dateLabel: 'Đang cập nhật lịch diễn',
  timeLabel: '20:00 – 22:30',
  checkInLabel: '18:00 – 20:00 (Soát vé & An ninh)',
  venue: 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
  hotline: '092 900 9999 - 096 331 0889',
  isDemoData: false,
  posterImage: 'images/official/gallery-05-twilight-wide.webp',
  tierPrices: {
    VVIP: 650000,
    VIP: 520000,
    Standard: 390000,
    Economy: 280000,
  },
  status: 'paused',
  effectiveStatus: 'paused',
  isBookable: false,
  soldSeedOffset: 0,
  accentColor: '#E8B951',
  artistInitials: 'MM',
  genre: 'Live Music Tam Đảo',
  description: 'Hiện chưa có đêm nhạc sắp diễn ra. Lịch diễn mới sẽ tự động hiển thị ngay khi Ban tổ chức mở bán.',
};

/**
 * Single source of truth for show operational lifecycle display across Storefront & Admin.
 * Automatically reflects:
 * - Server `ended` or past Vietnam end time -> "Đã kết thúc"
 * - Admin `paused` -> "Tạm dừng"
 * - 0 seats free with temporary PayOS holds -> "Đang giữ hết chỗ" (auto-reopens if expired)
 * - 0 seats free & 0 holds -> "Hết vé" (auto-reopens if cancelled/unlocked)
 * - Low stock (<= 30 seats) -> "Sắp hết • còn X ghế"
 * - Normal -> "Đang mở bán"
 */
export function getShowLifecycle(
  show: ShowEvent,
  fallbackAvailable?: number,
  nowMs = Date.now(),
): ShowLifecycleDisplay {
  const avail =
    typeof show.availableCount === 'number'
      ? show.availableCount
      : typeof fallbackAvailable === 'number'
        ? fallbackAvailable
        : null;

  let eff: EffectiveShowStatus = show.effectiveStatus || 'open';
  if (isShowEnded(show, nowMs)) {
    eff = 'ended';
  } else if (!show.effectiveStatus) {
    if (show.status === 'paused') {
      eff = 'paused';
    } else if (avail !== null && avail <= 0) {
      eff = (show.lockedCount ?? 0) > 0 ? 'all_held' : 'sold_out';
    } else {
      eff = 'open';
    }
  }

  if (eff === 'ended') {
    return {
      effectiveStatus: 'ended',
      label: 'Đã kết thúc',
      shortBadge: 'Đã kết thúc',
      isBookable: false,
      isClosed: true,
      availableCount: avail,
      darkBadgeClass: 'bg-slate-500/25 text-slate-300 border border-slate-400/30',
      lightBadgeClass: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
      noticeText: 'Đêm diễn này đã kết thúc — bạn chỉ có thể xem lại sơ đồ 3D/2D.',
    };
  }

  if (eff === 'paused') {
    return {
      effectiveStatus: 'paused',
      label: 'Tạm dừng',
      shortBadge: 'Tạm dừng',
      isBookable: false,
      isClosed: true,
      availableCount: avail,
      darkBadgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
      lightBadgeClass: 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]',
      noticeText: 'Suất diễn đang tạm đóng mở bán theo thông báo của Ban tổ chức.',
    };
  }

  if (eff === 'sold_out') {
    return {
      effectiveStatus: 'sold_out',
      label: 'Hết vé',
      shortBadge: 'Hết vé',
      isBookable: false,
      isClosed: false,
      availableCount: 0,
      darkBadgeClass: 'bg-rose-500/25 text-rose-200 border border-rose-400/50',
      lightBadgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FCA5A5]',
      noticeText: 'Suất diễn đã bán hết 869/869 vé. Hệ thống sẽ tự động mở lại ngay nếu có vé hủy.',
    };
  }

  if (eff === 'all_held') {
    return {
      effectiveStatus: 'all_held',
      label: 'Đang giữ hết chỗ',
      shortBadge: 'Giữ hết chỗ',
      isBookable: false,
      isClosed: false,
      availableCount: 0,
      darkBadgeClass: 'bg-amber-500/25 text-amber-200 border border-amber-400/50',
      lightBadgeClass: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
      noticeText: 'Tất cả ghế cuối cùng đang có khách giữ chỗ thanh toán PayOS (10 phút) — ghế sẽ tự mở lại nếu giao dịch không hoàn tất.',
    };
  }

  const isLow = avail !== null && avail > 0 && avail <= 30;
  return {
    effectiveStatus: 'open',
    label: 'Đang mở bán',
    shortBadge: isLow ? `Sắp hết • còn ${avail}` : avail !== null ? `Còn ${avail} ghế` : 'Đang mở bán',
    isBookable: true,
    isClosed: false,
    availableCount: avail,
    darkBadgeClass: isLow
      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35',
    lightBadgeClass: isLow
      ? 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
      : 'bg-[#ECFDF5] text-[#047857] border border-[#86EFAC]',
    noticeText: null,
  };
}
