import { Calendar } from 'lucide-react';
import { formatVnd } from '@/features/booking-2d/bookingSelectors';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { assetUrl } from '@/utils/assetUrl';
import type { ShowEvent } from '@/types/venue';

export interface EventCardProps {
  show: ShowEvent;
  availableCount: number;
  minPrice?: number;
}

export function EventCard({ show, availableCount, minPrice }: EventCardProps) {
  const startingPrice = minPrice ?? Math.min(...Object.values(show.tierPrices));

  return (
    <a
      href={ROUTES.eventDetail(show.slug)}
      onClick={(e) => {
        e.preventDefault();
        navigateTo(ROUTES.eventDetail(show.slug));
      }}
      className="bg-[#38383D] border border-[#48484E] hover:border-[#2DC275] rounded-[10px] overflow-hidden flex flex-col transition-colors motion-reduce:transition-none group"
    >
      <div className="w-full aspect-[16/9] bg-[#18181B] overflow-hidden">
        <img
          src={assetUrl(show.posterImage)}
          alt={show.title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-200 motion-reduce:transition-none"
        />
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="text-[15.5px] font-bold text-white leading-snug line-clamp-2 group-hover:text-[#2DC275] transition-colors motion-reduce:transition-none">
            {show.title}
          </h3>
          <p className="text-[13px] text-[#B8B8C0] mt-1 truncate">{show.artist}</p>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#4B4B50]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[15px] font-bold text-[#2DC275] tabular-nums">
              Từ {formatVnd(startingPrice)}
            </span>
            <span
              className={`text-[12px] font-semibold px-2 py-0.5 rounded-[6px] border tabular-nums ${
                availableCount > 0
                  ? 'bg-[#27272A] border-[#48484E] text-[#B8B8C0]'
                  : 'bg-[#27272A] border-[#FF5757]/50 text-[#FF5757]'
              }`}
            >
              {availableCount > 0 ? `Còn ${availableCount} ghế` : 'Hết vé'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[13px] text-[#B8B8C0]">
            <Calendar className="w-4 h-4 text-[#92929D] shrink-0" aria-hidden="true" />
            <span className="truncate">{show.dateLabel}</span>
          </div>
        </div>
      </div>
    </a>
  );
}
