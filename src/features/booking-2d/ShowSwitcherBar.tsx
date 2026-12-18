import { useMemo } from 'react';
import { Calendar, Check } from 'lucide-react';
import { ALL_SEATS } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

export interface ShowSwitcherBarProps {
  variant?: 'desktop' | 'mobile';
}

/**
 * Dải poster chọn nhanh 5 đêm nhạc Mơ Màng Show Tam Đảo (1 chạm chuyển show tức thì).
 */
export function ShowSwitcherBar({ variant = 'desktop' }: ShowSwitcherBarProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);

  const availableByShow = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sh of DEMO_SHOWS) {
      const st = seatStatusesByShow[sh.id] ?? {};
      let avail = 0;
      for (let i = 0; i < ALL_SEATS.length; i++) {
        if ((st[ALL_SEATS[i].id] ?? 'available') === 'available') avail++;
      }
      map[sh.id] = avail;
    }
    return map;
  }, [seatStatusesByShow]);

  if (variant === 'mobile') {
    return (
      <section
        aria-label="Chọn đêm nhạc"
        className="shrink-0 bg-white border-b border-slate-200 px-2.5 py-2"
      >
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory">
          {DEMO_SHOWS.map((sh) => {
            const isSelected = sh.id === selectedShowId;
            const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
            const minPrice = sh.tierPrices.Economy;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => selectShow(sh.id)}
                aria-pressed={isSelected}
                className={`relative overflow-hidden shrink-0 snap-start rounded-xl p-1.5 pr-2.5 flex items-center gap-2 border transition active:scale-[0.98] cursor-pointer max-w-[236px] ${
                  isSelected
                    ? 'bg-amber-50/75 border-amber-600 ring-1 ring-amber-600/20'
                    : 'bg-slate-50/80 border-slate-200 hover:bg-white hover:border-slate-300'
                }`}
              >
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.artist}
                  className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200"
                  loading="eager"
                  decoding="async"
                />
                <div className="text-left min-w-0 leading-tight">
                  <div className="flex items-center gap-1">
                    <span
                      className={`text-[11.5px] font-semibold truncate ${
                        isSelected ? 'text-[#0F172A]' : 'text-slate-800'
                      }`}
                    >
                      {sh.artist}
                    </span>
                    {isSelected && <Check className="w-3 h-3 text-[#B45309] shrink-0" />}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate mt-0.5">{sh.dateLabel}</div>
                  <div className="text-[10px] font-semibold truncate mt-0.5 tabular-nums flex items-center gap-1">
                    <span className="text-emerald-700">Còn {avail} ghế</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-900">Từ {Math.round(minPrice / 1000)}k</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Danh sách 5 đêm nhạc Mơ Màng Show"
      className="shrink-0 bg-white border-b border-slate-200 px-4 xl:px-5 py-2"
    >
      <div className="grid grid-cols-5 gap-2.5">
        {DEMO_SHOWS.map((sh) => {
          const isSelected = sh.id === selectedShowId;
          const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
          const minPrice = sh.tierPrices.Economy;

          return (
            <button
              key={sh.id}
              type="button"
              onClick={() => selectShow(sh.id)}
              aria-pressed={isSelected}
              className={`group relative overflow-hidden text-left rounded-xl p-1.5 pr-2.5 flex items-center gap-2.5 border transition-all cursor-pointer min-w-0 ${
                isSelected
                  ? 'bg-amber-50/60 border-amber-600 ring-1 ring-amber-600/20 shadow-sm'
                  : 'bg-slate-50/70 border-slate-200 hover:bg-white hover:border-slate-300'
              }`}
            >
              {/* Left Warm Tam Đảo Accent Bar */}
              {isSelected && (
                <span className="absolute left-0 inset-y-1.5 w-[3px] rounded-r-full bg-[#B45309]" />
              )}

              <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-100">
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="eager"
                  decoding="async"
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[12px] font-semibold truncate ${
                      isSelected ? 'text-[#0F172A]' : 'text-slate-800 group-hover:text-[#0F172A]'
                    }`}
                  >
                    {sh.artist}
                  </span>
                  {isSelected && (
                    <span className="shrink-0 w-4 h-4 rounded-full bg-[#B45309] text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 text-[10.5px] text-slate-500 truncate mt-0.5">
                  <Calendar className="w-3 h-3 text-[#B45309] shrink-0" />
                  <span className="truncate">{sh.dateLabel}</span>
                </div>

                <div className="flex items-center justify-between gap-1.5 mt-0.5 text-[10.5px] tabular-nums">
                  <span className="text-emerald-700 font-medium truncate">Còn {avail} ghế</span>
                  <span className="text-slate-900 font-semibold shrink-0">
                    Từ {Math.round(minPrice / 1000)}k
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
