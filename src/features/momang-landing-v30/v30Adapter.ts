import { ALL_SEATS } from '@/data/seatsData';
import type { ShowEvent, TicketTier } from '@/types/venue';
import { assetUrl } from '@/utils/assetUrl';
import {
  formatExactCompactVnd,
  getShowActiveTiers,
  getShowTierColor,
  resolveOfficialTamDaoTier,
} from '@/utils/seatPricing';
import { filterVisiblePublicShows, getShowLifecycle } from '@/utils/showLifecycle';

export interface V30ShowItem {
  id: string;
  slug: string;
  raw: ShowEvent;
  isSpecial: boolean;
  isBookable: boolean;
  statusBadge: string;
  dateIso: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  monthLabel: string; // "Tháng 12"
  dayNum: string; // "01"
  dayMonthShort: string; // "01/01"
  monthShortUpper: string; // "THÁNG 1"
  weekdayShort: string; // "Thứ sáu"
  isWeekend: boolean;
  startTime: string; // "20:00"
  titleClean: string; // "Khắc Việt – Nam Em"
  subtitleClean: string; // "Minishow Mùa Yêu Đầu" | "Ban nhạc & Ca sĩ Mơ Màng"
  minPriceVnd: number;
  minPriceLabel: string; // "650.000₫"
  posterUrl: string;
  fallbackPosterUrl: string;
  daysFromNow: number;
}

export interface V30MonthOption {
  key: string;
  label: string;
}

export interface V30TierSummary {
  tier: TicketTier;
  name: string;
  poeticTag: string;
  description: string;
  colorHex: string;
  regularSeatCount: number;
  specialSeatCount: number;
  regularPriceVnd: number | null;
  specialPriceVnd: number | null;
}

const WEEKDAYS_VN = [
  'Chủ nhật',
  'Thứ hai',
  'Thứ ba',
  'Thứ tư',
  'Thứ năm',
  'Thứ sáu',
  'Thứ bảy',
];

const FALLBACK_POSTERS = [
  '/landing-v29/poster-3.webp',
  '/landing-v29/poster-4.webp',
  '/landing-v29/poster-5.webp',
  '/landing-v29/poster-1.webp',
  '/landing-v29/poster-2.webp',
];

const KEEP_UPPER = new Set(['VVIP', 'VIP', 'DJ', 'MC', '3D', '2D', 'II', 'III']);

function toEditorialTitleCase(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return trimmed;
  const letters = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, '');
  if (!letters) return trimmed;
  const upperCount = (letters.match(/[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g) || []).length;
  if (upperCount / letters.length < 0.65) return trimmed;

  return trimmed
    .toLowerCase()
    .split(/(\s+|[–—\-·•/()"“”'‘’]+)/)
    .map((token) => {
      if (!token || /^[\s–—\-·•/()"“”'‘’]+$/.test(token)) return token;
      const upper = token.toUpperCase();
      if (KEEP_UPPER.has(upper)) return upper;
      return token.charAt(0).toUpperCase() + token.slice(1);
    })
    .join('');
}

function cleanShowTitleAndSubtitle(
  show: ShowEvent,
  isSpecial: boolean,
): { title: string; subtitle: string } {
  const rawArtist = String(show.artist || '').trim();
  const rawTitle = String(show.title || '').trim();
  const cleanedTitle = rawTitle
    .replace(/^(?:SHOW\s*)?\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\s*[:\-–—]\s*/i, '')
    .trim();

  if (isSpecial) {
    const artistParts = rawArtist
      .split(/\s*[•·|]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (artistParts.length >= 2) {
      const mainArtist = toEditorialTitleCase(artistParts[0]);
      const secondary = toEditorialTitleCase(artistParts.slice(1).join(' · '));
      const shortGuest = secondary.replace(/^Khách mời\s+/i, '').trim();
      const title =
        secondary.toLowerCase().startsWith('khách mời') && shortGuest
          ? `${mainArtist} & ${shortGuest}`
          : mainArtist;
      return {
        title,
        subtitle: secondary.toLowerCase().startsWith('khách mời')
          ? 'Đêm nhạc đặc biệt Tam Đảo'
          : secondary,
      };
    }

    const minishowMatch = cleanedTitle.match(/MINISHOW\s*["“]([^"”]+)["”]/i);
    // Strip leading date prefix & "- MINISHOW ..." when rawArtist fell back to rawTitle (e.g. artists: [])
    const normalizedArtist = rawArtist
      .replace(/^(?:SHOW\s*)?\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\s*[:\-–—]\s*/i, '')
      .replace(/\s*[-–—]\s*MINISHOW.*$/i, '')
      .replace(/\s+-\s+/g, ' – ')
      .trim();
    const cleanedPrimaryFromTitle = cleanedTitle
      .replace(/\s*[-–—]\s*MINISHOW.*$/i, '')
      .replace(/\s+-\s+/g, ' – ')
      .trim();
    const primaryName = toEditorialTitleCase(
      normalizedArtist || cleanedPrimaryFromTitle || rawTitle,
    );

    const subFromTitle = minishowMatch
      ? `Minishow “${toEditorialTitleCase(minishowMatch[1])}”`
      : show.subtitle
        ? show.subtitle
            .replace(/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}(?:\s*\([^)]*\))?\s*[•·\-–—]\s*/i, '')
            .trim()
        : 'Đêm nhạc nghệ sĩ đặc biệt';

    return {
      title: primaryName || 'Mơ Màng Show',
      subtitle: subFromTitle || 'Đêm nhạc nghệ sĩ đặc biệt',
    };
  }

  const regularTitle = toEditorialTitleCase(
    cleanedTitle.replace(/\s+-\s+/g, ' – ').trim() || rawArtist || rawTitle,
  );
  return {
    title: regularTitle || 'Đêm nhạc Mơ Màng',
    subtitle: 'Ban nhạc & Ca sĩ Mơ Màng',
  };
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
  return '2026-12-26';
}

function extractStartTime(show: ShowEvent): string {
  const m = String(show.timeLabel || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return '20:00';
}

function resolveTierPrice(show: ShowEvent | undefined, tier: TicketTier, fallback: number): number {
  const val = show?.tierPrices?.[tier];
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  return fallback;
}

function resolveMinPrice(show: ShowEvent): number {
  const active: TicketTier[] =
    show.activeTiers && show.activeTiers.length > 0
      ? show.activeTiers
      : (['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]);
  const prices = active
    .map((code) => show.tierPrices?.[code])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (prices.length === 0) return 150000;
  return Math.min(...prices);
}

export function formatVndShort(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Liên hệ';
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

export function formatVndK(amount: number): string {
  return formatExactCompactVnd(amount, { decimalSeparator: ',' });
}

export function adaptLiveShowsForV30(rawShows: ShowEvent[]): {
  allItems: V30ShowItem[];
  specialShows: V30ShowItem[];
  regularShows: V30ShowItem[];
  heroShows: V30ShowItem[];
  monthOptions: V30MonthOption[];
  nearestShow: V30ShowItem | null;
  regularRefShow: ShowEvent | null;
  specialRefShow: ShowEvent | null;
  tierSummaries: V30TierSummary[];
} {
  const visible = filterVisiblePublicShows(rawShows);
  const nowDay = new Date();
  const todayUtc = Date.UTC(nowDay.getFullYear(), nowDay.getMonth(), nowDay.getDate());

  const allItems: V30ShowItem[] = visible.map((show, idx) => {
    const isSpecial = show.showType === 'SPECIAL';
    const lifecycle = getShowLifecycle(show);
    const dateIso = extractDateIso(show);
    const [yStr, mStr, dStr] = dateIso.split('-');
    const y = Number(yStr) || 2026;
    const m = Number(mStr) || 12;
    const d = Number(dStr) || 26;
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const dow = dateObj.getUTCDay();
    const isWeekend = dow === 0 || dow === 5 || dow === 6;
    const daysFromNow = Math.round((dateObj.getTime() - todayUtc) / 86_400_000);

    const { title, subtitle } = cleanShowTitleAndSubtitle(show, isSpecial);
    const minPriceVnd = resolveMinPrice(show);
    const startTime = extractStartTime(show);
    const fallbackPosterUrl = FALLBACK_POSTERS[idx % FALLBACK_POSTERS.length];
    const rawPoster = String(show.posterImage || '').trim();
    const posterUrl = !rawPoster
      ? fallbackPosterUrl
      : /^https?:\/\//i.test(rawPoster) || rawPoster.startsWith('/')
        ? rawPoster
        : assetUrl(rawPoster);

    return {
      id: show.id,
      slug: show.slug || show.id,
      raw: show,
      isSpecial,
      isBookable: lifecycle.isBookable,
      statusBadge: lifecycle.isBookable ? 'Đang mở bán' : lifecycle.shortBadge || 'Sắp diễn',
      dateIso,
      monthKey: `${yStr}-${mStr}`,
      monthLabel: `Tháng ${m}`,
      dayNum: dStr.padStart(2, '0'),
      dayMonthShort: `${dStr.padStart(2, '0')}/${mStr.padStart(2, '0')}`,
      monthShortUpper: `THÁNG ${m}`,
      weekdayShort: WEEKDAYS_VN[dow] || 'Thứ bảy',
      isWeekend,
      startTime,
      titleClean: title,
      subtitleClean: subtitle,
      minPriceVnd,
      minPriceLabel: formatVndShort(minPriceVnd),
      posterUrl,
      fallbackPosterUrl,
      daysFromNow,
    };
  });

  allItems.sort((a, b) => a.dateIso.localeCompare(b.dateIso));

  const specialShows = allItems.filter((s) => s.isSpecial);
  const regularShows = allItems.filter((s) => !s.isSpecial);

  // Hero glass panel showcases ALL Special Artist headliners purely when >= 4 exist (zero repetitive regular names!)
  const heroShows: V30ShowItem[] = [...specialShows];
  if (heroShows.length < 4) {
    const usedTitles = new Set(heroShows.map((s) => s.titleClean.toLowerCase()));
    for (const s of regularShows) {
      if (heroShows.length >= 6) break;
      const key = s.titleClean.toLowerCase();
      if (!usedTitles.has(key)) {
        heroShows.push(s);
        usedTitles.add(key);
      }
    }
  }
  heroShows.sort((a, b) => a.dateIso.localeCompare(b.dateIso));

  const monthMap = new Map<string, string>();
  for (const s of allItems) {
    if (!monthMap.has(s.monthKey)) {
      monthMap.set(s.monthKey, s.monthLabel);
    }
  }
  const monthOptions: V30MonthOption[] = Array.from(monthMap.entries()).map(([key, label]) => ({
    key,
    label,
  }));

  const nearestShow = specialShows.find((s) => s.isBookable) ?? allItems.find((s) => s.isBookable) ?? allItems[0] ?? null;

  const specialRefShow = specialShows.find((s) => s.isBookable)?.raw ?? specialShows[0]?.raw ?? null;
  const regularRefShow = regularShows.find((s) => s.isBookable)?.raw ?? regularShows[0]?.raw ?? null;

  const specialActiveTiers: TicketTier[] = specialRefShow
    ? getShowActiveTiers(specialRefShow)
    : ['VVIP', 'VIP', 'Standard', 'Economy'];
  const regularActiveTiers: TicketTier[] = regularRefShow
    ? getShowActiveTiers(regularRefShow)
    : ['VIP', 'Standard'];

  const countSeatsForTiers = (activeTiers: readonly TicketTier[]) => {
    const counts: Record<TicketTier, number> = { VVIP: 0, VIP: 0, Standard: 0, Economy: 0 };
    for (const seat of ALL_SEATS) {
      const resolved = resolveOfficialTamDaoTier(seat, activeTiers);
      counts[resolved] += 1;
    }
    return counts;
  };

  const specialCounts = countSeatsForTiers(specialActiveTiers);
  const regularCounts = countSeatsForTiers(regularActiveTiers);

  const regularPriceFor = (tier: TicketTier): number | null => {
    if (!regularActiveTiers.includes(tier)) return null;
    if (regularRefShow) {
      const val = regularRefShow.tierPrices?.[tier];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
    }
    return tier === 'VIP' ? 200000 : 150000;
  };

  const specialPriceFor = (tier: TicketTier, fallback: number): number | null => {
    if (!specialActiveTiers.includes(tier)) return null;
    return resolveTierPrice(specialRefShow ?? undefined, tier, fallback);
  };

  const colorRef = specialRefShow ?? regularRefShow ?? undefined;

  const tierSummaries: V30TierSummary[] = [
    {
      tier: 'VVIP',
      name: 'VVIP',
      poeticTag: 'Chính diện A1 & Võng lưới A2',
      description:
        'A1 (tầng 1 ngoài trời giật cấp) & A2 (võng lưới tầng 2 có mái che) trực diện sân khấu, view thoáng dễ quan sát nhất.',
      colorHex: getShowTierColor(colorRef, 'VVIP'),
      regularSeatCount: regularCounts.VVIP,
      specialSeatCount: specialCounts.VVIP,
      regularPriceVnd: regularPriceFor('VVIP'),
      specialPriceVnd: specialPriceFor('VVIP', 1350000),
    },
    {
      tier: 'VIP',
      name: 'VIP',
      poeticTag: 'View thoáng đẹp & Giao lưu ca sĩ',
      description:
        'Gồm A4, A7–A9 (cánh trái giao lưu ca sĩ), D1–D2 chính diện ngoài trời và các hàng đỏ view thoáng thuộc khu B, C (có mái che), D, tầng 3 E.',
      colorHex: getShowTierColor(colorRef, 'VIP'),
      regularSeatCount: regularCounts.VIP,
      specialSeatCount: specialCounts.VIP,
      regularPriceVnd: regularPriceFor('VIP'),
      specialPriceVnd: specialPriceFor('VIP', 1250000),
    },
    {
      tier: 'Standard',
      name: 'Tiêu chuẩn (Standard)',
      poeticTag: 'Đa dạng khu có mái che & ngoài trời',
      description:
        'Gồm B2–B3, băng trước B4, hàng xanh dương khu B/C/D3–D10/tầng 3 E và A3, A5–A6 (lưu ý A3, A6 tầm nhìn hạn chế hơn).',
      colorHex: getShowTierColor(colorRef, 'Standard'),
      regularSeatCount: regularCounts.Standard,
      specialSeatCount: specialCounts.Standard,
      regularPriceVnd: regularPriceFor('Standard'),
      specialPriceVnd: specialPriceFor('Standard', 950000),
    },
    {
      tier: 'Economy',
      name: 'Phổ thông (Economy)',
      poeticTag: 'Tầng 2 & Tầng 3 tiết kiệm',
      description:
        'Khu B11–B12 (tầng 2 cánh phải có mái che) và dãy E5 (tầng 3 giật cấp có mái che linh hoạt), mức giá nhẹ nhàng nhất.',
      colorHex: getShowTierColor(colorRef, 'Economy'),
      regularSeatCount: regularCounts.Economy,
      specialSeatCount: specialCounts.Economy,
      regularPriceVnd: regularPriceFor('Economy'),
      specialPriceVnd: specialPriceFor('Economy', 650000),
    },
  ];

  return {
    allItems,
    specialShows,
    regularShows,
    heroShows,
    monthOptions,
    nearestShow,
    regularRefShow,
    specialRefShow,
    tierSummaries,
  };
}
