import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { OFFICIAL_BRAND_INFO } from '@/data/showsData';
import { navigateTo, ROUTES } from '@/router/useAppRouter';
import { useVenueStore } from '@/store/useVenueStore';

export function SiteFooter() {
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);

  return (
    <footer className="bg-[#18181B] border-t border-[#48484E] text-[#B8B8C0]">
      <div className="max-w-[1280px] mx-auto px-4 lg:px-6 pt-10 pb-28 lg:pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand & Venue Info */}
          <div className="md:col-span-5 space-y-4">
            <a
              href={ROUTES.home()}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.home());
              }}
              className="inline-flex rounded-[8px]"
            >
              <MoMangLogo tone="light" />
            </a>

            <div className="space-y-2 text-[13.5px] leading-relaxed">
              <div className="font-semibold text-white">{OFFICIAL_BRAND_INFO.name}</div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#2DC275] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{OFFICIAL_BRAND_INFO.address}</span>
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <Phone className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
                <span>Hotline: {OFFICIAL_BRAND_INFO.hotline}</span>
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
            </div>
          </div>

          {/* Navigation */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-[14px] font-bold text-white uppercase tracking-wide">
              Điều hướng
            </h3>
            <ul className="space-y-2.5 text-[13.5px]">
              <li>
                <a
                  href={ROUTES.home()}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(ROUTES.home());
                  }}
                  className="hover:text-[#2DC275] transition-colors motion-reduce:transition-none"
                >
                  Lịch diễn sắp tới
                </a>
              </li>
              <li>
                <a
                  href={ROUTES.myTickets()}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(ROUTES.myTickets());
                  }}
                  className="hover:text-[#2DC275] transition-colors motion-reduce:transition-none"
                >
                  Vé của tôi
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setExperienceMode('3d')}
                  className="hover:text-[#2DC275] transition-colors motion-reduce:transition-none cursor-pointer text-left"
                >
                  Trải nghiệm 3D sân khấu
                </button>
              </li>
              <li>
                <a
                  href={OFFICIAL_BRAND_INFO.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#2DC275] transition-colors motion-reduce:transition-none"
                >
                  <span>Website chính thức</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={OFFICIAL_BRAND_INFO.fanpage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#2DC275] transition-colors motion-reduce:transition-none"
                >
                  <span>Fanpage Facebook</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          {/* Official Policies Summary */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-[14px] font-bold text-white uppercase tracking-wide">
              Quy định &amp; Chính sách vé
            </h3>
            <ul className="space-y-2 text-[13px] leading-relaxed">
              {OFFICIAL_BRAND_INFO.policies.map((policy, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#2DC275] shrink-0 mt-2"
                    aria-hidden="true"
                  />
                  <span>{policy}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-[#4B4B50] mt-8 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[12.5px] text-[#92929D]">
          <span>
            © {new Date().getFullYear()} {OFFICIAL_BRAND_INFO.name} — Tam Đảo, Phú Thọ.
          </span>
          <span>Nền tảng đặt vé sơ đồ 2D &amp; trải nghiệm 3D / góc nhìn 360°.</span>
        </div>
      </div>
    </footer>
  );
}
