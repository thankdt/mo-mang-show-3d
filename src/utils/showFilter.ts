import { getShowLifecycle } from '@/utils/showLifecycle';
import type { ShowEvent } from '@/types/venue';

export type ShowCategoryFilter = 'ALL' | 'SPECIAL' | 'REGULAR';

export interface ShowMonthOption {
  key: string;
  label: string;
  count: number;
}

export function normalizeViSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getShowMonthKey(show: ShowEvent): string | null {
  const dateStr = (show.showDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  if (show.endAtIso) {
    const dt = new Date(show.endAtIso);
    if (Number.isFinite(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(dt);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      if (y && m) return `${y}-${m}`;
    }
  }
  const m = show.dateLabel.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

export function extractShowMonths(shows: ShowEvent[]): ShowMonthOption[] {
  const counts = new Map<string, number>();
  for (const sh of shows) {
    const key = getShowMonthKey(sh);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const keys = Array.from(counts.keys()).sort();
  const years = new Set(keys.map((k) => k.slice(0, 4)));
  const multiYear = years.size > 1;
  return keys.map((key) => {
    const [year, monthRaw] = key.split('-');
    const monthNum = Number(monthRaw);
    return {
      key,
      label: multiYear ? `T${monthNum}/${year.slice(2)}` : `Tháng ${monthNum}`,
      count: counts.get(key) ?? 0,
    };
  });
}

export function filterShowsByCriteria(
  shows: ShowEvent[],
  options: {
    query?: string;
    category?: ShowCategoryFilter;
    onlyBookable?: boolean;
    monthKey?: string;
    availableByShow?: Record<string, number>;
  },
): ShowEvent[] {
  const normQ = normalizeViSearch(options.query ?? '');
  const category = options.category ?? 'ALL';
  const onlyBookable = Boolean(options.onlyBookable);
  const monthKey = options.monthKey && options.monthKey !== 'ALL' ? options.monthKey : null;

  return shows.filter((sh) => {
    const isSpecial = sh.showType === 'SPECIAL';
    if (category === 'SPECIAL' && !isSpecial) return false;
    if (category === 'REGULAR' && isSpecial) return false;

    if (onlyBookable) {
      const avail =
        typeof sh.availableCount === 'number'
          ? sh.availableCount
          : options.availableByShow?.[sh.id];
      if (!getShowLifecycle(sh, avail).isBookable) return false;
    }

    if (monthKey && getShowMonthKey(sh) !== monthKey) return false;

    if (normQ) {
      const haystack = normalizeViSearch(
        [
          sh.title,
          sh.artist,
          sh.subtitle,
          sh.dateLabel,
          sh.showDate ?? '',
          sh.timeLabel,
          sh.genre,
          isSpecial ? 'show dac biet special sao' : 'show thuong regular',
        ].join(' '),
      );
      if (!haystack.includes(normQ)) return false;
    }

    return true;
  });
}
