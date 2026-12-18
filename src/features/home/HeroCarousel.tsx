import { useCallback, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { DEMO_SHOWS } from '@/data/showsData';
import { formatVnd } from '@/features/booking-2d/bookingSelectors';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { ShowEvent } from '@/types/venue';

interface HeroCarouselProps {
  shows?: ShowEvent[];
}

export function HeroCarousel({ shows = DEMO_SHOWS }: HeroCarouselProps) {
  const uiTheme2D = useVenueStore((s) => s.uiTheme2D);
  const isLight = uiTheme2D === 'light';
  const [activeIndex, setActiveIndex] = useState(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const count = shows.length;

  const goPrev = useCallback(() => {
    if (count === 0) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const goNext = useCallback(() => {
    if (count === 0) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    didSwipeRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
      didSwipeRef.current = true;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      didSwipeRef.current = true;
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 150);
    } else {
      didSwipeRef.current = false;
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
    didSwipeRef.current = false;
  };

  if (count === 0) return null;

  const primaryShow = shows[activeIndex];
  const secondaryShow = shows[(activeIndex + 1) % count];
  const desktopSlides = count > 1 ? [primaryShow, secondaryShow] : [primaryShow];

  const renderSlideCard = (show: ShowEvent, isDesktopOnlySecond = false) => {
    const minPrice = Math.min(...Object.values(show.tierPrices));
    return (
      <div
        key={`${show.id}-${isDesktopOnlySecond ? 'second' : 'first'}`}
        className={`rounded-[10px] overflow-hidden border border-[#48484E] bg-[#18181B] flex flex-col ${
          isDesktopOnlySecond ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <a
          href={ROUTES.eventDetail(show.slug)}
          onClick={(e) => {
            e.preventDefault();
            if (didSwipeRef.current) return;
            navigateTo(ROUTES.eventDetail(show.slug));
          }}
          className="block w-full aspect-[16/9] bg-[#18181B] overflow-hidden group"
        >
          <img
            src={assetUrl(show.posterImage)}
            alt={show.title}
            className="w-full h-full object-cover object-center group-hover:scale-[1.015] transition-transform duration-200 motion-reduce:transition-none"
            draggable={false}
          />
        </a>
        <div className="px-4 py-3 flex items-center justify-between gap-3 border-t border-[#48484E] bg-[#18181B]">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] sm:text-[15px] font-bold text-white truncate">
              {show.title}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[12.5px] text-[#B8B8C0]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#92929D] shrink-0" aria-hidden="true" />
                <span>{show.dateLabel}</span>
              </span>
              <span className="font-bold text-[#2DC275] tabular-nums">
                Từ {formatVnd(minPrice)}
              </span>
            </div>
          </div>
          <a
            href={ROUTES.eventDetail(show.slug)}
            onClick={(e) => {
              e.preventDefault();
              if (didSwipeRef.current) return;
              navigateTo(ROUTES.eventDetail(show.slug));
            }}
            className={`h-10 px-4 rounded-[8px] font-bold text-[13px] inline-flex items-center justify-center shrink-0 transition-colors motion-reduce:transition-none ${
              isLight
                ? 'bg-[#2DC275] hover:bg-[#26AD67] text-[#18181B]'
                : 'bg-[#FFFFFF] hover:bg-[#2DC275] text-[#18181B]'
            }`}
          >
            Xem chi tiết
          </a>
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Sự kiện nổi bật" className="space-y-3">
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className="relative touch-pan-y select-none"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {desktopSlides.map((show, idx) => renderSlideCard(show, idx === 1))}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Sự kiện trước"
              className="tb-keep-dark w-11 h-11 rounded-full bg-[#18181B]/90 hover:bg-[#18181B] border border-[#48484E] text-white inline-flex items-center justify-center absolute left-2.5 top-[38%] -translate-y-1/2 z-10 transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Sự kiện tiếp theo"
              className="tb-keep-dark w-11 h-11 rounded-full bg-[#18181B]/90 hover:bg-[#18181B] border border-[#48484E] text-white inline-flex items-center justify-center absolute right-2.5 top-[38%] -translate-y-1/2 z-10 transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Indicator Pills */}
      {count > 1 && (
        <div className="flex items-center justify-center gap-1" role="tablist" aria-label="Chọn sự kiện nổi bật">
          {shows.map((show, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={show.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Hiển thị ${show.title}`}
                onClick={() => setActiveIndex(idx)}
                className="px-1.5 py-2.5 cursor-pointer group inline-flex items-center justify-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                    isActive
                      ? 'w-7 bg-[#2DC275]'
                      : 'w-2.5 bg-[#4B4B50] group-hover:bg-[#92929D]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
