import type { ShowEvent, TicketTier } from '@/types/venue';
import { assetUrl } from '@/utils/assetUrl';
import { filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';

export interface LandingShowItem {
  raw: ShowEvent;
  id: string;
  slug: string;
  anchorId: string;
  kind: 'special' | 'regular';
  dateIso: string;
  dayNum: string;
  monthShort: string;
  weekdayShort: string;
  weekdayLong: string;
  startTime: string;
  dotDateTime: string;
  cardTitle: string;
  cardSubtitle: string;
  upcomingTitle: string;
  minPriceVnd: number;
  minPriceFormatted: string;
  posterUrl: string;
  fallbackPosterUrl: string;
  isBookable: boolean;
  statusShortBadge: string;
}

export interface LandingDateOption {
  dateIso: string;
  weekdayShort: string;
  dayNum: string;
  monthShort: string;
}

const FALLBACK_POSTERS = [
  '/landing-v29/poster-3.webp',
  '/landing-v29/poster-4.webp',
  '/landing-v29/poster-5.webp',
  '/landing-v29/poster-1.webp',
  '/landing-v29/poster-2.webp',
];

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const WEEKDAY_LONG = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const KEEP_UPPER_WORDS = new Set(['VVIP', 'VIP', 'DJ', 'MC', '3D', '2D', 'II', 'III']);

function toVietnameseTitleCase(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return trimmed;
  // Preserve already mixed-case editorial titles
  const letters = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, '');
  const isAllUpper = letters.length > 2 && letters === letters.toUpperCase();
  if (!isAllUpper) return trimmed;

  return trimmed
    .toLowerCase()
    .split(/(\s+|[–—\-·•/()"“”'‘’]+)/)
    .map((token) => {
      if (!token || /^[\s–—\-·•/()"“”'‘’]+$/.test(token)) return token;
      const upper = token.toUpperCase();
      if (KEEP_UPPER_WORDS.has(upper)) return upper;
      return token.charAt(0).toUpperCase() + token.slice(1);
    })
    .join('');
}

function extractDateIso(show: ShowEvent): string {
  const rawShowDate = String(show.showDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(rawShowDate)) {
    return rawShowDate.slice(0, 10);
  }
  if (show.endAtIso) {
    const dt = new Date(show.endAtIso);
    if (Number.isFinite(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(dt);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    }
  }
  const m = String(show.dateLabel || '').match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '2027-01-01';
}

function extractStartTime(show: ShowEvent): string {
  const m = String(show.timeLabel || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return '20:00';
}

function computeMinPrice(show: ShowEvent): number {
  const active: TicketTier[] =
    show.activeTiers && show.activeTiers.length > 0
      ? show.activeTiers
      : (['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]);
  const prices = active
    .map((code) => show.tierPrices?.[code])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (prices.length === 0) return 0;
  return Math.min(...prices);
}

function formatPriceVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Liên hệ';
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function formatShowLabels(show: ShowEvent): {
  cardTitle: string;
  cardSubtitle: string;
  upcomingTitle: string;
} {
  const isSpecial = show.showType === 'SPECIAL';
  const rawArtist = String(show.artist || '').trim();
  const rawTitle = String(show.title || '').trim();

  // Strip leading "SHOW 26.12: " or "01.01.2027 - " or "01.01.2027: " prefixes
  const cleanedTitle = rawTitle
    .replace(/^(?:SHOW\s*)?\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\s*[:\-–—]\s*/i, '')
    .trim();

  if (isSpecial) {
    // Handle patterns like "Khắc Việt • Khách mời Nam Em" or "Phương Linh • Dương Hùng Band"
    const artistParts = rawArtist
      .split(/\s*[•·|]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (artistParts.length >= 2) {
      const mainArtist = toVietnameseTitleCase(artistParts[0]);
      const secondary = toVietnameseTitleCase(artistParts.slice(1).join(' · '));
      const shortGuest = secondary.replace(/^Khách mời\s+/i, '').trim();
      const upcomingTitle =
        secondary.toLowerCase().startsWith('khách mời') && shortGuest
          ? `${mainArtist} · ${shortGuest}`
          : mainArtist;
      return {
        cardTitle: mainArtist,
        cardSubtitle: secondary,
        upcomingTitle,
      };
    }

    // Extract minishow quoted name if available (e.g. MINISHOW "KẺ SAY TÌNH")
    const minishowMatch = cleanedTitle.match(/MINISHOW\s*["“]([^"”]+)["”]/i);
    const primaryName = toVietnameseTitleCase(
      rawArtist ||
        cleanedTitle
          .replace(/\s*[-–—]\s*MINISHOW.*$/i, '')
          .replace(/\s+-\s+/g, ' – ')
          .trim() ||
        rawTitle,
    );

    const subFromTitle = minishowMatch
      ? `Minishow “${toVietnameseTitleCase(minishowMatch[1])}”`
      : show.subtitle
        ? show.subtitle.replace(/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}(?:\s*\([^)]*\))?\s*[•·\-–—]\s*/i, '').trim()
        : 'Show đặc biệt';

    return {
      cardTitle: primaryName,
      cardSubtitle: subFromTitle || 'Show đặc biệt',
      upcomingTitle: primaryName,
    };
  }

  // Regular show: e.g. "HOÀNG SƠN - ANH THƠ" -> "Hoàng Sơn – Anh Thơ"
  const normalizedRegular = toVietnameseTitleCase(
    (cleanedTitle || rawArtist || rawTitle).replace(/\s+-\s+/g, ' – '),
  );
  return {
    cardTitle: normalizedRegular,
    cardSubtitle: 'Show thường',
    upcomingTitle: normalizedRegular,
  };
}

function resolvePoster(show: ShowEvent, fallbackIdx: number): {
  posterUrl: string;
  fallbackPosterUrl: string;
} {
  const fallbackPosterUrl = FALLBACK_POSTERS[fallbackIdx % FALLBACK_POSTERS.length];
  const raw = String(show.posterImage || '').trim();
  if (!raw) {
    return { posterUrl: fallbackPosterUrl, fallbackPosterUrl };
  }
  if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) {
    return { posterUrl: raw, fallbackPosterUrl };
  }
  return { posterUrl: assetUrl(raw), fallbackPosterUrl };
}

export function adaptLiveShowsForLanding(shows: ShowEvent[]): {
  items: LandingShowItem[];
  dateOptions: LandingDateOption[];
  upcomingItems: LandingShowItem[];
  referenceDateLabel: string;
} {
  const visible = filterVisiblePublicShows(shows);

  const items: LandingShowItem[] = visible
    .map((show, idx) => {
      const dateIso = extractDateIso(show);
      const [yStr, mStr, dStr] = dateIso.split('-');
      const dt = new Date(`${dateIso}T12:00:00+07:00`);
      const dow = Number.isFinite(dt.getTime()) ? dt.getDay() : 0;
      const dayNum = (dStr || '01').padStart(2, '0');
      const monthNum = (mStr || '01').padStart(2, '0');
      const yearNum = yStr || '2026';
      const startTime = extractStartTime(show);
      const minPriceVnd = computeMinPrice(show);
      const { cardTitle, cardSubtitle, upcomingTitle } = formatShowLabels(show);
      const { posterUrl, fallbackPosterUrl } = resolvePoster(show, idx);
      const lifecycle = getShowLifecycle(show);

      return {
        raw: show,
        id: show.id,
        slug: show.slug,
        anchorId: `show-${show.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
        kind: (show.showType === 'SPECIAL' ? 'special' : 'regular') as 'special' | 'regular',
        dateIso,
        dayNum,
        monthShort: `THG ${monthNum}`,
        weekdayShort: WEEKDAY_SHORT[dow],
        weekdayLong: WEEKDAY_LONG[dow],
        startTime,
        dotDateTime: `${dayNum}.${monthNum}.${yearNum} · ${startTime}`,
        cardTitle,
        cardSubtitle,
        upcomingTitle,
        minPriceVnd,
        minPriceFormatted: formatPriceVnd(minPriceVnd),
        posterUrl,
        fallbackPosterUrl,
        isBookable: lifecycle.isBookable,
        statusShortBadge: lifecycle.shortBadge,
      };
    })
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

  const seenDates = new Set<string>();
  const dateOptions: LandingDateOption[] = [];
  for (const item of items) {
    if (seenDates.has(item.dateIso)) continue;
    seenDates.add(item.dateIso);
    dateOptions.push({
      dateIso: item.dateIso,
      weekdayShort: item.weekdayShort,
      dayNum: item.dayNum,
      monthShort: item.monthShort,
    });
  }

  // Hero rotating bulletin: soonest upcoming shows (include soonest regular + upcoming special shows)
  const upcomingItems = items.slice(0, Math.min(items.length, 8));

  const nowParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  return {
    items,
    dateOptions,
    upcomingItems,
    referenceDateLabel: nowParts,
  };
}
