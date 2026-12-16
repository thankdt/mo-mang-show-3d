import { useMemo } from 'react';
import { Calendar, Check, Sparkles } from 'lucide-react';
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
        className="shrink-0 bg-[#060C18]/95 border-b border-white/[0.08] px-2.5 py-1.5"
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
                className={`relative overflow-hidden shrink-0 snap-start rounded-xl p-1.5 pr-2.5 flex items-center gap-2 border transition active:scale-[0.98] cursor-pointer max-w-[234px] ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#E8B951]/20 via-[#E8A849]/10 to-[#0B1528] border-[#E8B951] shadow-[0_0_18px_rgba(232,185,81,0.22)]'
                    : 'bg-[#0A1324]/85 border-white/10 hover:border-white/25'
                }`}
              >
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.artist}
                  className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/15"
                  loading="eager"
                  decoding="async"
                />
                <div className="text-left min-w-0 leading-tight">
                  <div className="flex items-center gap-1">
                    <span
                      className={`text-[11.5px] font-bold truncate ${
                        isSelected ? 'text-[#F9DE91]' : 'text-[#F6F1E7]'
                      }`}
                    >
                      {sh.artist}
                    </span>
                    {isSelected && <Check className="w-3 h-3 text-[#E8A849] shrink-0" />}
                  </div>
                  <div className="text-[9.5px] text-white/65 truncate mt-0.5">{sh.dateLabel}</div>
                  <div className="text-[9.5px] text-emerald-300/95 font-semibold truncate mt-0.5">
                    Còn {avail} ghế • Từ {Math.round(minPrice / 1000)}k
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
      className="shrink-0 bg-[#060B16]/95 border-b border-white/[0.08] px-3 xl:px-5 py-2"
    >
      <div className="grid grid-cols-5 gap-2">
        {DEMO_SHOWS.map((sh, idx) => {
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
                  ? 'bg-gradient-to-r from-[#241C10]/95 via-[#131D33]/95 to-[#0B1324]/95 border-[#E8B951] shadow-[0_6px_24px_rgba(232,185,81,0.2)]'
                  : 'bg-[#0A1222]/85 border-white/[0.08] hover:border-[#E8B951]/45 hover:bg-[#0F1A30]'
              }`}
            >
              {/* Left Champagne Gold Active Accent Bar */}
              {isSelected && (
                <span className="absolute left-0 inset-y-1.5 w-[3px] rounded-r-full bg-gradient-to-b from-[#FCE7A8] via-[#E8B951] to-[#C9922A]" />
              )}

              <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-[#121A2A] shadow-sm">
                <img
                  src={assetUrl(sh.posterImage)}
                  alt={sh.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="eager"
                  decoding="async"
                />
                {idx === 0 && (
                  <span className="absolute top-0.5 left-0.5 px-1 py-[1px] rounded bg-[#E8B951] text-[#141008] text-[7.5px] font-extrabold leading-none flex items-center gap-0.5">
                    <Sparkles className="w-2 h-2" /> HOT
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11.5px] font-extrabold truncate ${
                      isSelected ? 'text-[#F9DE91]' : 'text-[#F6F1E7] group-hover:text-white'
                    }`}
                  >
                    {sh.artist}
                  </span>
                  {isSelected && (
                    <span className="shrink-0 w-3.5 h-3.5 rounded-full bg-[#E8B951] text-[#141008] flex items-center justify-center shadow-sm">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 text-[10px] text-white/65 truncate mt-0.5">
                  <Calendar className="w-2.5 h-2.5 text-[#E8B951] shrink-0" />
                  <span className="truncate">{sh.dateLabel}</span>
                </div>

                <div className="flex items-center justify-between gap-1.5 mt-0.5 text-[10px]">
                  <span className="text-emerald-300/95 font-semibold truncate">
                    Còn {avail} ghế
                  </span>
                  <span className="text-[#F9DE91]/95 font-bold shrink-0">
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
