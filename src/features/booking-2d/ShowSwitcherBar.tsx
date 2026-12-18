import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, Clock, X } from 'lucide-react';
import { ALL_SEATS } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/designTokens2D';
import { replaceRoute, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { ShowEvent } from '@/types/venue';

export interface ShowSwitcherBarProps {
  variant?: 'header' | 'desktop' | 'mobile';
}

function extractShowSubtitleName(title: string, artist: string): string {
  const parts = title.split('—');
  if (parts.length > 1) {
    return parts.slice(1).join('—').trim();
  }
  return title !== artist ? title : '';
}

/**
 * Ticketbox Dark Event Switcher:
 * - Allows switching between all 5 official Mơ Màng Show concerts from the 2D seat selection header.
 * - Synchronizes `selectShow(sh.id)` and `replaceRoute(ROUTES.seatSelection(sh.slug))` (`#/booking/:slug`).
 */
export function ShowSwitcherBar({ variant = 'header' }: ShowSwitcherBarProps) {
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

  const handleSelectShow = (sh: ShowEvent) => {
    selectShow(sh.id);
    replaceRoute(ROUTES.seatSelection(sh.slug));
    setIsPickerOpen(false);
  };

  if (variant === 'mobile') {
    return (
      <div ref={containerRef} className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          aria-expanded={isPickerOpen}
          className="w-full min-w-0 text-left px-2 py-1 rounded-[8px] hover:bg-[#27272A] transition flex items-center gap-1.5 cursor-pointer"
        >
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-bold text-white truncate leading-tight">
              {activeShow.artist}
            </div>
            <div className="text-[11px] text-[#B8B8C0] truncate leading-tight tabular-nums">
              {activeShow.dateLabel}
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-[#2DC275] shrink-0" />
        </button>

        {isPickerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Đổi đêm diễn"
            className="fixed inset-0 z-50 bg-[#18181B]/80 flex flex-col justify-end"
            onClick={() => setIsPickerOpen(false)}
          >
            <div
              className="tb-sheet tb-sheet-anim w-full max-h-[82dvh] rounded-t-[16px] flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#48484E] shrink-0">
                <div>
                  <h2 className="text-[15px] font-bold text-white">Đổi đêm diễn</h2>
                  <p className="text-[12px] text-[#B8B8C0]">
                    Giá vé đã bao gồm 01 đồ uống tại Mơ Màng Show
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(false)}
                  className="w-9 h-9 rounded-[8px] bg-[#424247] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center"
                  aria-label="Đóng danh sách đêm diễn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 space-y-2.5 overflow-y-auto">
                {DEMO_SHOWS.map((sh) => {
                  const isSelected = sh.id === selectedShowId;
                  const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
                  const minPrice = sh.tierPrices.Economy;
                  const subTitle = extractShowSubtitleName(sh.title, sh.artist);

                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => handleSelectShow(sh)}
                      aria-pressed={isSelected}
                      className={`w-full text-left rounded-[10px] p-2.5 border flex items-center gap-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#2DC275]/15 border-[#2DC275]'
                          : 'bg-[#27272A] border-[#48484E] hover:bg-[#424247]'
                      }`}
                    >
                      <div className="w-24 aspect-[16/9] rounded-[6px] overflow-hidden shrink-0 bg-[#18181B] border border-[#48484E]">
                        <img
                          src={assetUrl(sh.posterImage)}
                          alt={sh.title}
                          className="w-full h-full object-cover"
                          loading="eager"
                          decoding="async"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-bold text-white truncate">
                            {sh.artist}
                          </span>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-[#2DC275] text-[#18181B] flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        {subTitle && (
                          <div className="text-[11.5px] text-[#B8B8C0] truncate">{subTitle}</div>
                        )}
                        <div className="text-[11.5px] text-[#B8B8C0] tabular-nums">
                          {sh.dateLabel} • {sh.timeLabel}
                        </div>
                        <div className="flex items-center gap-2 text-[12px] tabular-nums pt-0.5">
                          <span className="font-bold text-[#2DC275]">Từ {formatVnd(minPrice)}</span>
                          <span className="text-[#4B4B50]">•</span>
                          <span className="text-[#B8B8C0]">Còn {avail} ghế</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Desktop Header Dropdown Trigger & 5-Concert Popover
  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsPickerOpen((v) => !v)}
        aria-expanded={isPickerOpen}
        className={`h-10 px-3 xl:px-3.5 rounded-[8px] border text-[12.5px] xl:text-[13px] font-semibold inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
          isPickerOpen
            ? 'bg-[#2DC275]/15 border-[#2DC275] text-[#2DC275]'
            : 'bg-[#27272A] border-[#48484E] hover:bg-[#38383D] text-white'
        }`}
      >
        <span className="hidden xl:inline max-w-[140px] truncate text-[#B8B8C0] font-medium">
          {activeShow.artist}
        </span>
        <span className="hidden xl:inline text-[#4B4B50]">•</span>
        <span>Đổi đêm diễn</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${
            isPickerOpen ? 'rotate-180 text-[#2DC275]' : 'text-[#B8B8C0]'
          }`}
        />
      </button>

      {isPickerOpen && (
        <div
          role="dialog"
          aria-label="Chọn đêm diễn Mơ Màng Show"
          className="fixed right-4 xl:right-6 top-[68px] w-[min(960px,calc(100vw-2rem))] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-[10px] bg-[#38383D] border border-[#48484E] shadow-2xl p-4 tb-popover-anim z-50"
        >
          <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#4B4B50]">
            <div>
              <div className="text-[14px] font-bold text-white">
                Chọn đêm nhạc tại Mơ Màng Show Tam Đảo
              </div>
              <div className="text-[12px] text-[#B8B8C0]">
                Giá vé đã bao gồm 01 đồ uống • Chuyển đêm diễn sẽ cập nhật sơ đồ ghế tương ứng
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPickerOpen(false)}
              className="w-9 h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center transition cursor-pointer"
              aria-label="Đóng danh sách đêm diễn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {DEMO_SHOWS.map((sh) => {
              const isSelected = sh.id === selectedShowId;
              const avail = availableByShow[sh.id] ?? ALL_SEATS.length;
              const minPrice = sh.tierPrices.Economy;
              const subTitle = extractShowSubtitleName(sh.title, sh.artist);

              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => handleSelectShow(sh)}
                  aria-pressed={isSelected}
                  className={`group text-left rounded-[10px] overflow-hidden border transition flex flex-col cursor-pointer ${
                    isSelected
                      ? 'bg-[#2DC275]/15 border-[#2DC275]'
                      : 'bg-[#27272A] border-[#48484E] hover:border-[#2DC275]/60 hover:bg-[#424247]'
                  }`}
                >
                  <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#18181B] border-b border-[#48484E]">
                    <img
                      src={assetUrl(sh.posterImage)}
                      alt={sh.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="eager"
                      decoding="async"
                    />
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#2DC275] text-[#18181B] flex items-center justify-center shadow">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <div className="text-[13.5px] font-bold text-white leading-snug">
                        {sh.artist}
                      </div>
                      {subTitle && (
                        <div className="text-[11.5px] text-[#B8B8C0] leading-snug line-clamp-2">
                          {subTitle}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 pt-2 border-t border-[#4B4B50] text-[11.5px]">
                      <div className="text-[#B8B8C0] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#2DC275] shrink-0" />
                        <span className="truncate">{sh.dateLabel}</span>
                      </div>
                      <div className="text-[#92929D] flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{sh.timeLabel}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 tabular-nums">
                        <span className="font-bold text-[#2DC275]">
                          Từ {formatVnd(minPrice)}
                        </span>
                        <span className="font-medium text-[#B8B8C0]">
                          Còn {avail}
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
    </div>
  );
}
