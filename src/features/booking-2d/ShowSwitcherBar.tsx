import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, Clock, MapPin, X } from 'lucide-react';
import { ALL_SEATS } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

export interface ShowSwitcherBarProps {
  variant?: 'desktop' | 'mobile';
}

function extractShowSubtitleName(title: string, artist: string): string {
  const parts = title.split('—');
  if (parts.length > 1) {
    return parts.slice(1).join('—').trim();
  }
  return title !== artist ? title : '';
}

/**
 * Editorial Event Selector (Section 5):
 * - Height-efficient active event showcase preserving maximum viewport height for the 2D seat map.
 * - Full artist name, concert title, date & time, venue, starting price, remaining seats, and "Đổi đêm diễn" trigger.
 * - Selected event card uses soft pine tint (#E9F1ED), subtle deep forest border (#153D33), and check icon.
 */
export function ShowSwitcherBar({ variant = 'desktop' }: ShowSwitcherBarProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!isPickerOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPickerOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isPickerOpen]);

  const activeShow = DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0];
  const activeAvail = availableByShow[activeShow.id] ?? ALL_SEATS.length;
  const activeMinPrice = activeShow.tierPrices.Economy;
  const activeShowName = extractShowSubtitleName(activeShow.title, activeShow.artist);

  if (variant === 'mobile') {
    return (
      <section
        aria-label="Chọn đêm nhạc"
        className="shrink-0 bg-white border-b border-[#E5E8E5] px-3 py-2"
      >
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory">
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
                className={`relative shrink-0 snap-start rounded-xl p-2 pr-3 flex items-center gap-2.5 border text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#E9F1ED] border-[#153D33]'
                    : 'bg-white border-[#E5E8E5] hover:bg-[#F7F7F4]'
                }`}
              >
                <div className="w-16 aspect-[16/9] rounded-lg overflow-hidden shrink-0 bg-[#F2F4F0] border border-[#E5E8E5]">
                  <img
                    src={assetUrl(sh.posterImage)}
                    alt={sh.title}
                    className="w-full h-full object-cover"
                    loading="eager"
                    decoding="async"
                  />
                </div>
                <div className="min-w-0 leading-snug">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-[#171B19] whitespace-nowrap">
                      {sh.artist}
                    </span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-[#153D33] text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[2.8]" />
                      </span>
                    )}
                  </div>
                  <div className="text-[11.5px] text-[#5B6661] whitespace-nowrap">
                    {sh.dateLabel}
                  </div>
                  <div className="text-[11.5px] font-medium tabular-nums flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                    <span className="text-[#153D33] font-semibold">Từ {formatVnd(minPrice)}</span>
                    <span className="text-[#D0D7D2]">•</span>
                    <span className="text-[#24835C]">Còn {avail} ghế</span>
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
      ref={containerRef}
      aria-label="Đêm nhạc đang chọn"
      className="relative shrink-0 bg-white border-b border-[#E5E8E5] px-5 xl:px-6 py-2.5 z-30"
    >
      <div className="flex items-center justify-between gap-4">
        {/* Left: Editorial Featured Event Summary */}
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsPickerOpen((v) => !v)}
            className="group relative w-24 aspect-[16/9] rounded-xl overflow-hidden shrink-0 border border-[#E5E8E5] bg-[#F2F4F0] cursor-pointer"
            title="Xem danh sách 5 đêm diễn"
          >
            <img
              src={assetUrl(activeShow.posterImage)}
              alt={activeShow.title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="eager"
              decoding="async"
            />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="font-editorial text-[20px] xl:text-[22px] font-semibold text-[#171B19] leading-tight">
                {activeShow.artist}
              </h1>
              {activeShowName && (
                <span className="text-[14px] font-medium text-[#5B6661]">
                  {activeShowName}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-[#5B6661] mt-1">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#171B19]">
                <Calendar className="w-3.5 h-3.5 text-[#153D33] shrink-0" />
                <span>{activeShow.dateLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#87918C] shrink-0" />
                <span>{activeShow.timeLabel}</span>
              </span>
              <span className="hidden xl:inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#87918C] shrink-0" />
                <span>Mơ Màng Coffee &amp; Show, Tam Đảo</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Starting Price, Remaining Seats & Change Concert Action */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden md:flex items-center gap-4 pr-1 text-right tabular-nums">
            <div>
              <div className="text-[11.5px] text-[#87918C]">Giá vé từ</div>
              <div className="text-[14.5px] font-semibold text-[#171B19]">
                {formatVnd(activeMinPrice)}
              </div>
            </div>
            <div className="h-7 w-px bg-[#E5E8E5]" />
            <div>
              <div className="text-[11.5px] text-[#87918C]">Tình trạng</div>
              <div className="text-[14px] font-semibold text-[#24835C]">
                Còn {activeAvail} ghế
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsPickerOpen((v) => !v)}
            aria-expanded={isPickerOpen}
            className={`h-11 px-4 rounded-xl text-[13.5px] font-semibold flex items-center gap-2 transition cursor-pointer ${
              isPickerOpen
                ? 'bg-[#E9F1ED] text-[#153D33] border border-[#153D33]'
                : 'btn-secondary'
            }`}
          >
            <span>Đổi đêm diễn</span>
            <ChevronDown
              className={`w-4 h-4 text-[#5B6661] transition-transform duration-200 ${
                isPickerOpen ? 'rotate-180 text-[#153D33]' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Expandable Editorial 5-Concert Selector Popover */}
      {isPickerOpen && (
        <div
          role="dialog"
          aria-label="Chọn đêm diễn Mơ Màng Show"
          className="absolute left-5 right-5 xl:left-6 xl:right-6 top-[calc(100%+6px)] rounded-2xl bg-white border border-[#E5E8E5] shadow-[0_20px_48px_rgba(23,27,25,0.14)] p-4 mm-popover-anim z-40"
        >
          <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#E5E8E5]">
            <div>
              <div className="text-[14px] font-semibold text-[#171B19]">
                Chọn đêm nhạc tại Mơ Màng Show Tam Đảo
              </div>
              <div className="text-[12.5px] text-[#5B6661]">
                Giá vé đã bao gồm 01 đồ uống • Chuyển đêm diễn sẽ cập nhật sơ đồ ghế tương ứng
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPickerOpen(false)}
              className="w-9 h-9 rounded-lg hover:bg-[#F2F4F0] text-[#5B6661] flex items-center justify-center transition cursor-pointer"
              aria-label="Đóng danh sách đêm diễn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {DEMO_SHOWS.map((sh) => {
              const isSelected = sh.id === selectedShowId;
              const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
              const minPrice = sh.tierPrices.Economy;
              const subTitle = extractShowSubtitleName(sh.title, sh.artist);

              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    selectShow(sh.id);
                    setIsPickerOpen(false);
                  }}
                  aria-pressed={isSelected}
                  className={`group text-left rounded-xl overflow-hidden border transition flex flex-col cursor-pointer ${
                    isSelected
                      ? 'bg-[#E9F1ED] border-[#153D33] shadow-sm'
                      : 'bg-white border-[#E5E8E5] hover:border-[#153D33]/45 hover:bg-[#FAFBF9]'
                  }`}
                >
                  {/* Natural 16:9 High-Quality Artist Poster */}
                  <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#F2F4F0] border-b border-[#E5E8E5]/70">
                    <img
                      src={assetUrl(sh.posterImage)}
                      alt={sh.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="eager"
                      decoding="async"
                    />
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#153D33] text-white flex items-center justify-center shadow-sm">
                        <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                      </span>
                    )}
                  </div>

                  {/* Full Un-Truncated Artist & Show Info */}
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="text-[14.5px] font-semibold text-[#171B19] leading-snug">
                        {sh.artist}
                      </div>
                      {subTitle && (
                        <div className="text-[12.5px] text-[#5B6661] leading-snug">
                          {subTitle}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-[#153D33]/10 text-[12px]">
                      <div className="text-[#5B6661] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#153D33] shrink-0" />
                        <span>{sh.dateLabel}</span>
                      </div>
                      <div className="text-[#87918C] flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{sh.timeLabel}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 tabular-nums">
                        <span className="font-semibold text-[#153D33]">
                          Từ {formatVnd(minPrice)}
                        </span>
                        <span className="font-medium text-[#24835C]">
                          Còn {avail} ghế
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
