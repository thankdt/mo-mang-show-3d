import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { computeShowAvailabilitySummary, formatVnd } from '@/features/booking-2d/bookingSelectors';
import { TIER_DESIGN_2D, TIER_ORDER } from '@/features/booking-2d/designTokens2D';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import type { ShowEvent } from '@/types/venue';

export interface EventDetailPageProps {
  show: ShowEvent;
}

const VENUE_GALLERY_PHOTOS = [
  {
    src: 'images/official/gallery-05-twilight-wide.webp',
    alt: 'Toàn cảnh sân khấu Mơ Màng Show lúc hoàng hôn',
  },
  {
    src: 'images/official/gallery-06-night-bowl.webp',
    alt: 'Không gian sân khấu đêm tại Mơ Màng Show Tam Đảo',
  },
  {
    src: 'images/official/gallery-07-audience-3tier.webp',
    alt: 'Khán đài 3 tầng nhìn thẳng về sân khấu',
  },
  {
    src: 'images/official/gallery-08-glass-canopy.webp',
    alt: 'Khu vực nhà kính có mái che tại Mơ Màng Show',
  },
] as const;

export function EventDetailPage({ show }: EventDetailPageProps) {
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const selectShow = useVenueStore((s) => s.selectShow);
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const [introExpanded, setIntroExpanded] = useState(true);
  const [policiesExpanded, setPoliciesExpanded] = useState(true);

  const availability = useMemo(
    () => computeShowAvailabilitySummary(show, seatStatusesByShow),
    [show, seatStatusesByShow]
  );

  const handleBookNow = () => {
    if (selectedShowId !== show.id) {
      selectShow(show.id);
    }
    navigateTo(ROUTES.seatSelection(show.slug));
  };

  const handleEnter3D = () => {
    if (selectedShowId !== show.id) {
      selectShow(show.id);
    }
    setExperienceMode('3d');
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#27272A] text-white">
      <SiteHeader activeScreen="event-detail" />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-6 pt-5 lg:pt-8 pb-24 lg:pb-12 space-y-8">
        {/* Mobile Back Link */}
        <div className="lg:hidden">
          <a
            href={ROUTES.home()}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(ROUTES.home());
            }}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#B8B8C0] hover:text-white transition-colors motion-reduce:transition-none py-1"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Quay lại trang chủ</span>
          </a>
        </div>

        {/* Desktop Ticket-Stub Hero (lg:grid lg:grid-cols-12) */}
        <section
          aria-label="Thông tin tổng quan sự kiện"
          className="hidden lg:grid lg:grid-cols-12 rounded-[10px] overflow-hidden border border-[#48484E] bg-[#38383D]"
        >
          {/* Left 5 cols: Event Stub Info */}
          <div className="lg:col-span-5 p-6 xl:p-7 flex flex-col justify-between gap-5 relative border-r border-dashed border-[#4B4B50]">
            {/* Top & Bottom Ticket-Stub Notches */}
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full bg-[#27272A] border border-[#48484E] absolute -right-3 -top-3 z-10"
            />
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full bg-[#27272A] border border-[#48484E] absolute -right-3 -bottom-3 z-10"
            />

            <div className="space-y-4">
              <a
                href={ROUTES.home()}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(ROUTES.home());
                }}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#B8B8C0] hover:text-white transition-colors motion-reduce:transition-none"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Quay lại trang chủ</span>
              </a>

              <div>
                <h1 className="text-[22px] xl:text-[26px] font-bold text-white leading-snug">
                  {show.title}
                </h1>
                <p className="text-[14px] text-[#B8B8C0] font-medium mt-1.5">
                  {show.artist}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-start gap-2.5 text-[14px] font-semibold text-[#2DC275]">
                  <Calendar className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {show.dateLabel} • <span className="tabular-nums">{show.timeLabel}</span>
                  </span>
                </div>

                <div className="flex items-start gap-2.5 text-[13.5px] leading-relaxed">
                  <MapPin className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-[#2DC275]">{OFFICIAL_BRAND_INFO.name}</div>
                    <div className="text-[#B8B8C0]">{OFFICIAL_BRAND_INFO.address}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[#4B4B50] pt-4 space-y-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[12.5px] text-[#B8B8C0]">Giá từ</div>
                  <div className="text-[24px] font-bold text-[#2DC275] tabular-nums leading-tight">
                    {formatVnd(availability.minPrice)}
                  </div>
                </div>
                <span className="text-[12.5px] font-semibold px-2.5 py-1 rounded-[6px] bg-[#27272A] border border-[#48484E] text-[#B8B8C0] tabular-nums">
                  {availability.availableCount > 0
                    ? `Còn ${availability.availableCount} ghế`
                    : 'Hết vé'}
                </span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleBookNow}
                  className="w-full h-12 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[15px] inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
                >
                  <Ticket className="w-4 h-4" aria-hidden="true" />
                  <span>Đặt vé ngay</span>
                </button>

                <button
                  type="button"
                  onClick={handleEnter3D}
                  className="w-full h-11 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
                >
                  <Box className="w-4 h-4 text-[#2DC275]" aria-hidden="true" />
                  <span>Trải nghiệm 3D</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right 7 cols: High-res 16:9 Poster */}
          <div className="lg:col-span-7 bg-[#18181B] flex items-center justify-center">
            <div className="w-full h-full aspect-[16/9]">
              <img
                src={assetUrl(show.posterImage)}
                alt={show.title}
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </section>

        {/* Mobile Hero (< 1024px) */}
        <section
          aria-label="Thông tin sự kiện"
          className="lg:hidden rounded-[10px] overflow-hidden border border-[#48484E] bg-[#38383D]"
        >
          <div className="w-full aspect-[16/9] bg-[#18181B]">
            <img
              src={assetUrl(show.posterImage)}
              alt={show.title}
              className="w-full h-full object-cover object-center"
            />
          </div>

          <div className="p-4 space-y-3.5 border-t border-[#4B4B50]">
            <div>
              <h1 className="text-[20px] font-bold text-white leading-snug">{show.title}</h1>
              <p className="text-[13.5px] text-[#B8B8C0] font-medium mt-1">{show.artist}</p>
            </div>

            <div className="space-y-2 text-[13.5px]">
              <div className="flex items-start gap-2 font-semibold text-[#2DC275]">
                <Calendar className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {show.dateLabel} • <span className="tabular-nums">{show.timeLabel}</span>
                </span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-[#2DC275]">{OFFICIAL_BRAND_INFO.name}</div>
                  <div className="text-[#B8B8C0]">{OFFICIAL_BRAND_INFO.address}</div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#4B4B50] flex items-center justify-between gap-3">
              <div>
                <div className="text-[12px] text-[#B8B8C0]">Giá từ</div>
                <div className="text-[20px] font-bold text-[#2DC275] tabular-nums">
                  {formatVnd(availability.minPrice)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleEnter3D}
                className="h-11 px-4 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white font-semibold text-[13.5px] inline-flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <Box className="w-4 h-4 text-[#2DC275]" aria-hidden="true" />
                <span>Trải nghiệm 3D</span>
              </button>
            </div>
          </div>
        </section>

        {/* Two-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Introduction & Policies */}
          <div className="lg:col-span-7 space-y-6">
            {/* Introduction Collapsible Section */}
            <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] overflow-hidden">
              <button
                type="button"
                onClick={() => setIntroExpanded((v) => !v)}
                aria-expanded={introExpanded}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#424247] transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <h2 className="text-[18px] font-bold text-white">Giới thiệu</h2>
                {introExpanded ? (
                  <ChevronUp className="w-5 h-5 text-[#B8B8C0]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#B8B8C0]" aria-hidden="true" />
                )}
              </button>

              {introExpanded && (
                <div className="px-5 pb-5 pt-2 border-t border-[#4B4B50] space-y-4">
                  <div className="space-y-2 text-[14px] text-[#B8B8C0] leading-relaxed">
                    <p className="text-white font-medium">{show.subtitle}</p>
                    <p>{show.description}</p>
                  </div>

                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-[#B8B8C0] pt-1">
                    <span className="inline-flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
                      <span>Đón khách: {show.checkInLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-2 tabular-nums">
                      <Phone className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
                      <span>Hotline: {show.hotline}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {VENUE_GALLERY_PHOTOS.map((photo) => (
                      <div
                        key={photo.src}
                        className="aspect-[16/9] rounded-[8px] overflow-hidden bg-[#18181B]"
                      >
                        <img
                          src={assetUrl(photo.src)}
                          alt={photo.alt}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Policies & Regulations Collapsible Section */}
            <section className="bg-[#38383D] border border-[#48484E] rounded-[10px] overflow-hidden">
              <button
                type="button"
                onClick={() => setPoliciesExpanded((v) => !v)}
                aria-expanded={policiesExpanded}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#424247] transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#2DC275]" aria-hidden="true" />
                  <h2 className="text-[18px] font-bold text-white">Quy định &amp; Chính sách vé</h2>
                </span>
                {policiesExpanded ? (
                  <ChevronUp className="w-5 h-5 text-[#B8B8C0]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#B8B8C0]" aria-hidden="true" />
                )}
              </button>

              {policiesExpanded && (
                <div className="px-5 pb-5 pt-3 border-t border-[#4B4B50] space-y-2.5">
                  <ul className="space-y-2.5 text-[14px] text-[#B8B8C0] leading-relaxed">
                    {OFFICIAL_BRAND_INFO.policies.map((policy, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#2DC275] shrink-0 mt-2"
                          aria-hidden="true"
                        />
                        <span>{policy}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Ticket Info & Tiers */}
          <aside className="lg:col-span-5">
            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 space-y-4 lg:sticky lg:top-[92px]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18px] font-bold text-white">Thông tin vé</h2>
                <span className="text-[12.5px] font-medium text-[#B8B8C0] tabular-nums">
                  Tổng {availability.totalSeats} vị trí
                </span>
              </div>

              <div className="rounded-[8px] bg-[#27272A] border border-[#48484E] divide-y divide-[#4B4B50] overflow-hidden">
                {TIER_ORDER.map((tier) => {
                  const design = TIER_DESIGN_2D[tier];
                  const tierInfo = availability.byTier[tier];
                  const isSoldOut = tierInfo.available === 0;

                  return (
                    <div
                      key={tier}
                      className="px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: design.fill }}
                            aria-hidden="true"
                          />
                          <span className="text-[14.5px] font-bold text-white">
                            {design.label}
                          </span>
                        </div>
                        <div className="text-[12.5px] text-[#B8B8C0]">
                          Đã bao gồm 01 đồ uống
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-[15.5px] font-bold text-[#2DC275] tabular-nums">
                          {formatVnd(show.tierPrices[tier])}
                        </div>
                        <div
                          className={`text-[12px] font-semibold tabular-nums ${
                            isSoldOut ? 'text-[#FF5757]' : 'text-[#B8B8C0]'
                          }`}
                        >
                          {isSoldOut ? 'Hết vé' : `Còn ${tierInfo.available} ghế`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleBookNow}
                className="w-full h-12 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[15px] inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <Ticket className="w-4 h-4" aria-hidden="true" />
                <span>Đặt vé ngay</span>
              </button>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Fixed Sticky Bottom Booking Bar (< 1024px) */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-[#18181B] border-t border-[#48484E] px-4 py-3 pb-safe">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] text-[#B8B8C0]">Giá từ</div>
            <div className="text-[18px] font-bold text-[#2DC275] tabular-nums leading-tight">
              {formatVnd(availability.minPrice)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleBookNow}
            className="h-11 px-6 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[14.5px] inline-flex items-center justify-center gap-2 shrink-0 transition-colors motion-reduce:transition-none cursor-pointer"
          >
            <Ticket className="w-4 h-4" aria-hidden="true" />
            <span>Đặt vé ngay</span>
          </button>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}
