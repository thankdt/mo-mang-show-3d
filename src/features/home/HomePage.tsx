import { useMemo, useState } from 'react';
import { Box, Clock, Headphones, LayoutGrid, Mail, MapPin, Phone, Search, Users } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ALL_SEATS, SEAT_GROUPS } from '@/data/seatsData';
import { DEMO_SHOWS, OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { computeShowAvailabilitySummary } from '@/features/booking-2d/bookingSelectors';
import { EventCard } from '@/features/home/EventCard';
import { HeroCarousel } from '@/features/home/HeroCarousel';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

const VENUE_GALLERY_PHOTOS = [
  {
    src: 'images/official/gallery-05-twilight-wide.webp',
    alt: 'Toàn cảnh sân khấu Mơ Màng Show Tam Đảo lúc hoàng hôn',
  },
  {
    src: 'images/official/gallery-06-night-bowl.webp',
    alt: 'Không gian đêm nhạc ngoài trời tại Mơ Màng Show',
  },
  {
    src: 'images/official/gallery-07-audience-3tier.webp',
    alt: 'Khán đài 3 tầng hướng nhìn trực diện sân khấu',
  },
  {
    src: 'images/official/gallery-08-glass-canopy.webp',
    alt: 'Khu vực mái che kính và không gian thưởng thức âm nhạc',
  },
] as const;

export function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const seatStatusesByShow = useVenueStore((s) => s.seatStatusesByShow);
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  const filteredShows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DEMO_SHOWS;
    return DEMO_SHOWS.filter((show) => {
      const corpus =
        `${show.title} ${show.artist} ${show.subtitle} ${show.dateLabel} ${show.genre}`.toLowerCase();
      return corpus.includes(q);
    });
  }, [searchQuery]);

  const showSummaries = useMemo(() => {
    return Object.fromEntries(
      DEMO_SHOWS.map((show) => [show.id, computeShowAvailabilitySummary(show, seatStatusesByShow)])
    );
  }, [seatStatusesByShow]);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#27272A] text-white">
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeScreen="home"
      />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 lg:px-6 py-6 lg:py-8 space-y-12 pb-24 lg:pb-14">
        {/* 1. Promotional Hero Carousel */}
        <HeroCarousel shows={DEMO_SHOWS} />

        {/* 2. Upcoming Events Grid */}
        <section aria-labelledby="upcoming-shows-heading" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1
                id="upcoming-shows-heading"
                className="text-[22px] lg:text-[26px] font-bold text-white tracking-tight"
              >
                Đêm nhạc sắp diễn ra
              </h1>
              <p className="text-[14px] text-[#B8B8C0] mt-1">
                {searchQuery.trim()
                  ? `Tìm thấy ${filteredShows.length} sự kiện cho "${searchQuery.trim()}"`
                  : `${DEMO_SHOWS.length} đêm nhạc chính thức tại Mơ Màng Coffee & Show Tam Đảo`}
              </p>
            </div>
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="h-9 px-3.5 rounded-[8px] bg-[#38383D] hover:bg-[#45454A] border border-[#48484E] text-[13px] font-semibold text-white transition-colors motion-reduce:transition-none cursor-pointer"
              >
                Xóa tìm kiếm
              </button>
            )}
          </div>

          {filteredShows.length === 0 ? (
            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] py-12 px-5 text-center space-y-4">
              <div className="w-12 h-12 rounded-[10px] bg-[#424247] border border-[#48484E] flex items-center justify-center mx-auto text-[#B8B8C0]">
                <Search className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-[17px] font-bold text-white">
                  Không tìm thấy đêm nhạc phù hợp
                </p>
                <p className="text-[14px] text-[#B8B8C0]">
                  Thử tìm theo tên ca sĩ hoặc xóa từ khóa để xem toàn bộ lịch diễn sắp tới.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="h-11 px-5 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[14px] transition-colors motion-reduce:transition-none cursor-pointer"
              >
                Xem tất cả sự kiện
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredShows.map((show) => {
                const summary = showSummaries[show.id];
                return (
                  <EventCard
                    key={show.id}
                    show={show}
                    availableCount={summary?.availableCount ?? 0}
                    minPrice={summary?.minPrice}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Explore Mơ Màng Show (Real Data + Venue Gallery) */}
        <section aria-labelledby="explore-venue-heading" className="space-y-5">
          <div>
            <h2
              id="explore-venue-heading"
              className="text-[20px] lg:text-[24px] font-bold text-white tracking-tight"
            >
              Khám phá Mơ Màng Show
            </h2>
            <p className="text-[14px] text-[#B8B8C0] mt-1">
              Sơ đồ ghế thực tế đồng bộ trực tiếp với không gian khán đài và mô hình 3D tại Tam Đảo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 space-y-2">
              <div className="flex items-center gap-2.5 text-[#2DC275]">
                <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[17px] font-bold tabular-nums">
                  {ALL_SEATS.length} vị trí ngồi thực tế
                </span>
              </div>
              <p className="text-[13.5px] text-[#B8B8C0] leading-relaxed">
                Định vị chính xác từng ghế trên sơ đồ từ khu lưới võng trung tâm, khu khán đài
                ngoài trời đến nhà kính có mái che.
              </p>
            </div>

            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 space-y-2">
              <div className="flex items-center gap-2.5 text-[#2DC275]">
                <LayoutGrid className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[17px] font-bold tabular-nums">
                  {SEAT_GROUPS.length} khu vực &amp; phân hạng rõ ràng
                </span>
              </div>
              <p className="text-[13.5px] text-[#B8B8C0] leading-relaxed">
                Bốn hạng vé VVIP, VIP, Standard và Economy hiển thị trực quan theo màu sắc và khoảng
                cách tới sân khấu.
              </p>
            </div>

            <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 space-y-2">
              <div className="flex items-center gap-2.5 text-[#2DC275]">
                <Headphones className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[17px] font-bold">Âm thanh L-Acoustics &amp; 360°</span>
              </div>
              <p className="text-[13.5px] text-[#B8B8C0] leading-relaxed">
                Trang bị hệ thống âm thanh L-Acoustics, hỗ trợ ô bạt che mưa và xem trước góc nhìn
                360° tại từng vị trí ghế.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {VENUE_GALLERY_PHOTOS.map((photo) => (
              <div
                key={photo.src}
                className="aspect-[16/9] rounded-[10px] overflow-hidden border border-[#48484E] bg-[#18181B]"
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
        </section>

        {/* 4. 3D Space CTA Banner */}
        <section
          aria-labelledby="experience-3d-heading"
          className="bg-[#18181B] border border-[#48484E] rounded-[10px] p-6 lg:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
        >
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] bg-[#2DC275]/15 border border-[#2DC275]/40 text-[#2DC275] text-[12px] font-semibold">
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Không gian 3D &amp; Góc nhìn 360°</span>
            </div>
            <h2
              id="experience-3d-heading"
              className="text-[22px] lg:text-[26px] font-bold text-white tracking-tight"
            >
              Trải nghiệm không gian 3D
            </h2>
            <p className="text-[14px] text-[#B8B8C0] leading-relaxed">
              Di chuyển tự do trong mô hình sân khấu Tam Đảo, kiểm tra tầm nhìn từ từng khu vực ghế
              trước khi quyết định đặt chỗ.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setExperienceMode('3d')}
                className="h-12 px-6 rounded-[8px] bg-[#2DC275] hover:bg-[#26AD67] active:bg-[#21995B] text-[#18181B] font-bold text-[15px] inline-flex items-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer"
              >
                <Box className="w-4 h-4" aria-hidden="true" />
                <span>Khám phá không gian 3D</span>
              </button>
            </div>
          </div>

          <div className="w-full lg:w-[340px] aspect-[16/9] rounded-[8px] overflow-hidden border border-[#48484E] bg-[#27272A] shrink-0">
            <img
              src={assetUrl('images/presets/overview.webp')}
              alt="Mô hình sân khấu 3D Mơ Màng Show Tam Đảo"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        {/* 5. Venue & Customer Support Info */}
        <section aria-labelledby="venue-support-heading" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 lg:p-6 space-y-3">
            <h2 id="venue-support-heading" className="text-[17px] font-bold text-white">
              Địa điểm tổ chức
            </h2>
            <div className="space-y-2 text-[14px] text-[#B8B8C0]">
              <div className="font-semibold text-white">{OFFICIAL_BRAND_INFO.name}</div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{OFFICIAL_BRAND_INFO.address}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Soát vé &amp; An ninh: 18:00 – 20:00 • Biểu diễn: 20:00 – 22:30</span>
              </div>
            </div>
          </div>

          <div className="bg-[#38383D] border border-[#48484E] rounded-[10px] p-5 lg:p-6 space-y-3">
            <h2 className="text-[17px] font-bold text-white">Hỗ trợ khán giả</h2>
            <div className="space-y-2 text-[14px] text-[#B8B8C0]">
              <div className="flex items-center gap-2 tabular-nums">
                <Phone className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
                <span>Hotline / Zalo: {OFFICIAL_BRAND_INFO.hotline}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
                <a
                  href={`mailto:${OFFICIAL_BRAND_INFO.email}`}
                  className="hover:text-white transition-colors motion-reduce:transition-none"
                >
                  {OFFICIAL_BRAND_INFO.email}
                </a>
              </div>
              <p className="text-[13px] text-[#B8B8C0] pt-1">
                Giá vé đã bao gồm 01 đồ uống tại quầy Mơ Màng Coffee &amp; Show.
              </p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
