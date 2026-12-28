import { getHuyApiBaseUrl } from '@/services/huyApiClient';

export const HOMEPAGE_CMS_SLUG = 'homepage-v30-v1';

export interface HomepageMarqueePhoto {
  src: string;
  alt: string;
  variant: 'tall' | 'wide' | 'med';
  objectPosition?: string;
}

export interface HomepageMomentCard {
  image: string;
  imageAlt: string;
  tag: string;
  items: { color: string; text: string }[];
}

export interface HomepageTimelineStep {
  time: string;
  color: string;
  title: string;
  desc: string;
}

export interface HomepageFaqItem {
  q: string;
  a: string;
}

export interface HomepageCmsConfig {
  hero: {
    kicker: string;
    titleLine1: string;
    titleLine2: string;
    description: string;
    desktopImage: string;
    mobileImage: string;
    cta1Label: string;
    cta2Label: string;
    cta3Label: string;
    cta4Label: string;
  };
  creamBand: {
    kicker: string;
    heading: string;
    description: string;
    marqueeTop: HomepageMarqueePhoto[];
    marqueeBottom: HomepageMarqueePhoto[];
  };
  tiemNuong: {
    image: string;
    imageAlt: string;
    kicker: string;
    titlePrefix: string;
    titleAccent: string;
    description: string;
    meta1: string;
    meta2: string;
    ctaLabel: string;
    phone: string;
  };
  moMangHouse: {
    image: string;
    imageAlt: string;
    kicker: string;
    titlePrefix: string;
    titleAccent: string;
    description: string;
    meta1: string;
    meta2: string;
    ctaLabel: string;
    phone: string;
  };
  moments: {
    kicker: string;
    heading: string;
    ctaLabel: string;
    cards: HomepageMomentCard[];
  };
  visit: {
    image: string;
    kicker: string;
    heading: string;
    address: string;
    mapsUrl: string;
    hotline: string;
    timelineHeading: string;
    timelineSteps: HomepageTimelineStep[];
    tipText: string;
  };
  faq: {
    kicker: string;
    heading: string;
    description: string;
    helpText: string;
    items: HomepageFaqItem[];
  };
  footer: {
    quote: string;
    subAddress: string;
    brandTag: string;
    brandDesc: string;
    hotline: string;
    email: string;
    hours: { label: string; value: string }[];
    fullAddressNote: string;
    socials: {
      facebook: string;
      messenger: string;
      zalo: string;
      youtube: string;
      tiktok: string;
    };
  };
}

export const DEFAULT_HOMEPAGE_CMS: HomepageCmsConfig = {
  hero: {
    kicker: 'MƠ MÀNG SHOW · TAM ĐẢO',
    titleLine1: 'Đêm nhạc',
    titleLine2: 'trên mây.',
    description:
      'Một chút hoàng hôn, những giai điệu yêu thích và người mình thương — giữa thị trấn mây Tam Đảo.',
    desktopImage: '/landing-v30/hero-desktop.webp?v=3',
    mobileImage: '/landing-v30/hero-mobile.webp?v=5',
    cta1Label: 'Đặt Vé Mơ\u00A0Màng\u00A0Show',
    cta2Label: 'Tiệm Nướng Mơ Màng',
    cta3Label: 'Mơ Màng House',
    cta4Label: 'Một Đêm trên mây →',
  },
  creamBand: {
    kicker: 'ẨM THỰC & LƯU TRÚ · TAM ĐẢO',
    heading: 'Ở lại thêm một chút.',
    description:
      'Từ bữa tối bên bếp nướng than hồng giữa se lạnh phố núi đến một sớm thức dậy ngắm mây Tam Đảo qua\u00A0ô\u00A0kính.',
    marqueeTop: [
      {
        src: '/images/official/gallery-01.webp',
        alt: 'Sân khấu Mơ Màng Show Tam Đảo lúc hoàng hôn chạng vạng',
        variant: 'tall',
        objectPosition: 'center 45%',
      },
      {
        src: '/images/official/gallery-02.webp',
        alt: 'Toàn cảnh sân khấu bậc gỗ vàng và bảng hiệu Mơ Màng Show',
        variant: 'wide',
      },
      {
        src: '/landing-v29/grill-illustration.webp',
        alt: 'Tiệm Nướng Mơ Màng Tam Đảo bên bếp than hồng ấm áp',
        variant: 'med',
      },
      {
        src: '/images/official/gallery-03.webp',
        alt: 'Khoảnh khắc giao lưu nghệ sĩ dưới tán thông Tam Đảo',
        variant: 'tall',
        objectPosition: 'center 22%',
      },
      {
        src: '/landing-v29/venue-overview.webp',
        alt: 'Khán đài 3 tầng lung linh ánh đèn giữa rừng thông Tam Đảo',
        variant: 'wide',
      },
      {
        src: '/landing-v30/visit-sparkle.webp',
        alt: 'Không gian đêm nhạc ngoài trời lung linh tại Mơ Màng Show',
        variant: 'med',
      },
    ],
    marqueeBottom: [
      {
        src: '/images/official/gallery-08-glass-canopy.webp',
        alt: 'Sân khấu mái kính tròn có đèn đám mây Mơ Màng Show',
        variant: 'wide',
      },
      {
        src: '/images/official/gallery-04.webp',
        alt: 'Khoảnh khắc ca sĩ hát live trong làn sương vàng dưới tán thông Tam Đảo',
        variant: 'tall',
        objectPosition: 'center 20%',
      },
      {
        src: '/landing-v29/venue-audience.webp',
        alt: 'Khán giả kín khán đài thưởng thức đêm nhạc trên mây',
        variant: 'wide',
      },
      {
        src: '/landing-v30/house-hd.webp',
        alt: 'Mơ Màng House Tam Đảo — không gian nghỉ dưỡng nhà tròn kính giữa rừng thông',
        variant: 'med',
      },
      {
        src: '/images/official/gallery-07-audience-3tier.webp',
        alt: 'Góc nhìn từ sân khấu ra biển khán giả 3 tầng Mơ Màng Show',
        variant: 'tall',
        objectPosition: '58% 28%',
      },
      {
        src: '/images/official/gallery-06-night-bowl.webp',
        alt: 'Không gian đêm nhạc ngoài trời 3 tầng rực rỡ ánh đèn',
        variant: 'wide',
      },
    ],
  },
  tiemNuong: {
    image: '/landing-v29/grill-illustration.webp',
    imageAlt: 'Tiệm Nướng Mơ Màng Tam Đảo bên bếp than hồng',
    kicker: 'ẨM THỰC · TAM ĐẢO',
    titlePrefix: 'Tiệm Nướng',
    titleAccent: 'Mơ Màng',
    description:
      'Quây quần bên bếp nướng nóng hổi cùng bạn bè và gia đình trước giờ lên nhạc. Một bữa tối thân mật để buổi tối ở Tam Đảo bắt đầu thật chậm rãi và ấm áp.',
    meta1: '17:00 – 22:30',
    meta2: 'Đặt bàn trước giữ chỗ đẹp',
    ctaLabel: 'Đặt bàn Tiệm Nướng',
    phone: '0963 310 889',
  },
  moMangHouse: {
    image: '/landing-v30/house-hd.webp',
    imageAlt: 'Mơ Màng House Tam Đảo — không gian nghỉ dưỡng nhà tròn kính giữa rừng thông',
    kicker: 'LƯU TRÚ · TAM ĐẢO',
    titlePrefix: 'Mơ Màng',
    titleAccent: 'House',
    description:
      'Thức dậy giữa sương mây, ngắm đồi núi qua ô kính và giữ trọn dư âm đêm nhạc bằng một giấc ngủ yên lành ngay gần không gian sân khấu.',
    meta1: 'Nhận phòng từ 14:00',
    meta2: 'Gần sân khấu Mơ Màng Show',
    ctaLabel: 'Đặt phòng Mơ Màng House',
    phone: '0963 310 889',
  },
  moments: {
    kicker: 'MỘT ĐÊM Ở MƠ MÀNG',
    heading: '4 khoảnh khắc trên mây.',
    ctaLabel: 'Khám phá sân khấu 3D →',
    cards: [
      {
        image: '/landing-v30/hero-desktop.webp?v=3',
        imageAlt: 'Hoàng hôn Tam Đảo trước giờ diễn',
        tag: 'TRƯỚC SHOW',
        items: [
          { color: '#F8C8A8', text: '17:30 · Đón hoàng hôn & check-in' },
          { color: '#F29CC2', text: '18:30 · Bữa tối Tiệm Nướng' },
        ],
      },
      {
        image: '/images/official/gallery-08-glass-canopy.webp',
        imageAlt: 'Đêm nhạc sân khấu mái kính Mơ Màng Show',
        tag: 'TRONG SHOW · 20:00 – 22:30',
        items: [
          { color: '#F29CC2', text: '20:00 · Nhạc lên dưới tán thông' },
          { color: '#7EA6FF', text: '21:15 · Cả khán đài hòa giọng' },
        ],
      },
      {
        image: '/landing-v30/house-hd.webp',
        imageAlt: 'Nghỉ dưỡng yên bình tại Mơ Màng House Tam Đảo',
        tag: 'SAU SHOW',
        items: [{ color: '#5ED2C0', text: 'Sau 22:30 · Chill & nghỉ tại Mơ Màng House' }],
      },
    ],
  },
  visit: {
    image: '/landing-v30/visit-sparkle.webp',
    kicker: 'GHÉ THĂM',
    heading: 'Hẹn bạn ở Tam Đảo.',
    address: 'Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    mapsUrl:
      'https://www.google.com/maps?q=FJ3R+5C+M%C6%A1+M%C3%A0ng+Coffee+%26+Show+Tam+%C4%90%E1%BA%A3o,+Tam+%C4%90%E1%BA%A3o,+Ph%C3%BA+Th%E1%BB%8D&ftid=0x3134e7230f2f6cb3:0x879a14fe1dc8956c',
    hotline: '0963 310 889',
    timelineHeading: 'Từ ly nước đầu tiên đến bài hát cuối cùng.',
    timelineSteps: [
      {
        time: '17:30',
        color: '#F8C8A8',
        title: 'Hoàng hôn Tam Đảo',
        desc: 'Đón gió núi, dạo quanh sân khấu kính và chụp những khung hình sớm.',
      },
      {
        time: '18:30',
        color: '#F29CC2',
        title: 'Bữa tối ấm áp',
        desc: 'Quây quần bên bếp than Tiệm\u00A0Nướng\u00A0Mơ\u00A0Màng trước giờ lên nhạc.',
      },
      {
        time: '20:00',
        color: '#7EA6FF',
        title: 'Đêm nhạc lên đèn',
        desc: 'Đổi đồ uống đi kèm vé và hòa mình vào không gian live giữa rừng thông.',
      },
      {
        time: '22:30',
        color: '#5ED2C0',
        title: 'Ở lại giữa mây',
        desc: 'Khép lại buổi tối trọn vẹn với giấc ngủ yên lành tại Mơ\u00A0Màng\u00A0House.',
      },
    ],
    tipText:
      'Tam Đảo về đêm khá se lạnh (15–19°C) — bạn nhớ mang theo một chiếc áo khoác mỏng để thưởng thức trọn vẹn đêm nhạc nhé.',
  },
  faq: {
    kicker: 'HỎI NHANH',
    heading: 'Câu hỏi thường gặp',
    description:
      'Vé điện tử, góc nhìn 3D, đồ uống, giờ đón khách — những điều bạn hay hỏi trước khi lên Tam Đảo.',
    helpText:
      'Cần đặt bàn nhóm đông, tổ chức sinh nhật hay chọn vị trí riêng tư? Liên hệ trực tiếp đội ngũ Mơ Màng Show.',
    items: [
      {
        q: 'Giá vé Mơ Màng Show đã bao gồm đồ uống chưa?',
        a: 'Có. Mỗi vé đặt thành công đều đi kèm 01 đồ uống tại Quầy Nước (kèm mã Vé Nước dùng chung cho cả đơn hàng gửi trong email). Quý khách chỉ cần xuất trình mã Vé Nước tại quầy đồ uống trước hoặc trong giờ diễn.',
      },
      {
        q: 'Tôi có thể xem trước góc nhìn từ ghế trước khi đặt không?',
        a: 'Có — đây là điểm khác biệt của Mơ Màng Show Tam Đảo. Sau khi chọn đêm diễn, bạn có thể chuyển sang chế độ Sân khấu 3D 360° để ngồi thử ở từng vị trí trong số 869 ghế thật trước khi chốt đơn.',
      },
      {
        q: 'Chính sách vé dành cho trẻ em như thế nào?',
        a: 'Trẻ em dưới 6 tuổi được miễn phí khi ngồi cùng ghế với người lớn. Trẻ lớn hơn hoặc cần chỗ ngồi riêng vui lòng đặt ghế tương ứng để đảm bảo tầm nhìn thoải mái nhất.',
      },
      {
        q: 'Tôi nên có mặt tại Mơ Màng Show lúc mấy giờ?',
        a: 'Khuôn viên mở cổng đón khách từ 15:00 để ngắm hoàng hôn và chụp ảnh. Chương trình âm nhạc bắt đầu lúc 20:00 (kết thúc 22:30). Nếu dùng bữa tối tại Tiệm Nướng Mơ Màng, bạn nên đến từ 17:30 – 18:30.',
      },
      {
        q: 'Trời Tam Đảo về đêm có lạnh không và khi trời mưa thì sao?',
        a: 'Tam Đảo về đêm se lạnh quanh năm (khoảng 15–19°C), bạn nên mang thêm áo khoác mỏng. Không gian biểu diễn là sân khấu ngoài trời, đội ngũ Mơ Màng Show luôn chuẩn bị sẵn phương án hỗ trợ ô/áo mưa và bạt che khi thời tiết thay đổi.',
      },
      {
        q: 'Thanh toán xong tôi nhận vé điện tử bằng cách nào?',
        a: 'Ngay sau khi thanh toán QR thành công, hệ thống tự động phát hành bộ vé QR/Barcode độc lập cho từng ghế kèm file PDF A4 gửi thẳng về email đăng ký. Bạn cũng có thể mở lại bất cứ lúc nào ở mục “Vé của tôi”.',
      },
    ],
  },
  footer: {
    quote: '“Một chút hoàng hôn, một chút âm nhạc, và người mình thương.”',
    subAddress: 'Mơ Màng Coffee & Show · Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ',
    brandTag: 'Tam Đảo · Phú Thọ',
    brandDesc:
      'Sân khấu âm nhạc ngoài trời giữa biển mây Tam Đảo — nơi âm nhạc live, Tiệm Nướng than hồng và Mơ Màng House hòa làm một đêm trọn vẹn.',
    hotline: '0963 310 889',
    email: 'momangshow@gmail.com',
    hours: [
      { label: 'Mở cổng ngắm hoàng hôn', value: '15:00 – 23:00' },
      { label: 'Tiệm Nướng Mơ Màng', value: '17:00 – 22:30' },
      { label: 'Đêm nhạc Live mỗi tối', value: '20:00 – 22:30' },
      { label: 'Mơ Màng House', value: 'Từ 14:00' },
    ],
    fullAddressNote:
      'Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ · Cách Hà Nội khoảng 1 giờ 30 phút di chuyển.',
    socials: {
      facebook: 'https://www.facebook.com/momangshowtamdao',
      messenger: 'https://m.me/momangshowtamdao',
      zalo: 'https://zalo.me/0963310889',
      youtube: 'https://www.youtube.com/@momangshow',
      tiktok: 'https://www.tiktok.com/@momangshow',
    },
  },
};

function strOr(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim() ? val : fallback;
}

export function mergeHomepageCms(raw: unknown): HomepageCmsConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_HOMEPAGE_CMS;
  const r = raw as Partial<HomepageCmsConfig>;
  const d = DEFAULT_HOMEPAGE_CMS;

  const mergeMarquee = (
    list: unknown,
    fallback: HomepageMarqueePhoto[],
  ): HomepageMarqueePhoto[] => {
    if (!Array.isArray(list) || list.length === 0) return fallback;
    const valid = list
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((x) => ({
        src: typeof x.src === 'string' ? x.src.trim() : '',
        alt: typeof x.alt === 'string' ? x.alt : '',
        variant: (x.variant === 'tall' || x.variant === 'wide' || x.variant === 'med'
          ? x.variant
          : 'wide') as 'tall' | 'wide' | 'med',
        objectPosition: typeof x.objectPosition === 'string' ? x.objectPosition : undefined,
      }))
      .filter((x) => Boolean(x.src));
    return valid.length > 0 ? valid : fallback;
  };

  return {
    hero: {
      kicker: strOr(r.hero?.kicker, d.hero.kicker),
      titleLine1: strOr(r.hero?.titleLine1, d.hero.titleLine1),
      titleLine2: strOr(r.hero?.titleLine2, d.hero.titleLine2),
      description: strOr(r.hero?.description, d.hero.description),
      desktopImage: strOr(r.hero?.desktopImage, d.hero.desktopImage),
      mobileImage: strOr(r.hero?.mobileImage, d.hero.mobileImage),
      cta1Label: strOr(r.hero?.cta1Label, d.hero.cta1Label),
      cta2Label: strOr(r.hero?.cta2Label, d.hero.cta2Label),
      cta3Label: strOr(r.hero?.cta3Label, d.hero.cta3Label),
      cta4Label: strOr(r.hero?.cta4Label, d.hero.cta4Label),
    },
    creamBand: {
      kicker: strOr(r.creamBand?.kicker, d.creamBand.kicker),
      heading: strOr(r.creamBand?.heading, d.creamBand.heading),
      description: strOr(r.creamBand?.description, d.creamBand.description),
      marqueeTop: mergeMarquee(r.creamBand?.marqueeTop, d.creamBand.marqueeTop),
      marqueeBottom: mergeMarquee(r.creamBand?.marqueeBottom, d.creamBand.marqueeBottom),
    },
    tiemNuong: {
      image: strOr(r.tiemNuong?.image, d.tiemNuong.image),
      imageAlt: strOr(r.tiemNuong?.imageAlt, d.tiemNuong.imageAlt),
      kicker: strOr(r.tiemNuong?.kicker, d.tiemNuong.kicker),
      titlePrefix: strOr(r.tiemNuong?.titlePrefix, d.tiemNuong.titlePrefix),
      titleAccent: strOr(r.tiemNuong?.titleAccent, d.tiemNuong.titleAccent),
      description: strOr(r.tiemNuong?.description, d.tiemNuong.description),
      meta1: strOr(r.tiemNuong?.meta1, d.tiemNuong.meta1),
      meta2: strOr(r.tiemNuong?.meta2, d.tiemNuong.meta2),
      ctaLabel: strOr(r.tiemNuong?.ctaLabel, d.tiemNuong.ctaLabel),
      phone: strOr(r.tiemNuong?.phone, d.tiemNuong.phone),
    },
    moMangHouse: {
      image: strOr(r.moMangHouse?.image, d.moMangHouse.image),
      imageAlt: strOr(r.moMangHouse?.imageAlt, d.moMangHouse.imageAlt),
      kicker: strOr(r.moMangHouse?.kicker, d.moMangHouse.kicker),
      titlePrefix: strOr(r.moMangHouse?.titlePrefix, d.moMangHouse.titlePrefix),
      titleAccent: strOr(r.moMangHouse?.titleAccent, d.moMangHouse.titleAccent),
      description: strOr(r.moMangHouse?.description, d.moMangHouse.description),
      meta1: strOr(r.moMangHouse?.meta1, d.moMangHouse.meta1),
      meta2: strOr(r.moMangHouse?.meta2, d.moMangHouse.meta2),
      ctaLabel: strOr(r.moMangHouse?.ctaLabel, d.moMangHouse.ctaLabel),
      phone: strOr(r.moMangHouse?.phone, d.moMangHouse.phone),
    },
    moments: {
      kicker: strOr(r.moments?.kicker, d.moments.kicker),
      heading: strOr(r.moments?.heading, d.moments.heading),
      ctaLabel: strOr(r.moments?.ctaLabel, d.moments.ctaLabel),
      cards:
        Array.isArray(r.moments?.cards) && r.moments.cards.length > 0
          ? r.moments.cards
          : d.moments.cards,
    },
    visit: {
      image: strOr(r.visit?.image, d.visit.image),
      kicker: strOr(r.visit?.kicker, d.visit.kicker),
      heading: strOr(r.visit?.heading, d.visit.heading),
      address: strOr(r.visit?.address, d.visit.address),
      mapsUrl: strOr(r.visit?.mapsUrl, d.visit.mapsUrl),
      hotline: strOr(r.visit?.hotline, d.visit.hotline),
      timelineHeading: strOr(r.visit?.timelineHeading, d.visit.timelineHeading),
      timelineSteps:
        Array.isArray(r.visit?.timelineSteps) && r.visit.timelineSteps.length > 0
          ? r.visit.timelineSteps
          : d.visit.timelineSteps,
      tipText: strOr(r.visit?.tipText, d.visit.tipText),
    },
    faq: {
      kicker: strOr(r.faq?.kicker, d.faq.kicker),
      heading: strOr(r.faq?.heading, d.faq.heading),
      description: strOr(r.faq?.description, d.faq.description),
      helpText: strOr(r.faq?.helpText, d.faq.helpText),
      items:
        Array.isArray(r.faq?.items) && r.faq.items.length > 0 ? r.faq.items : d.faq.items,
    },
    footer: {
      quote: strOr(r.footer?.quote, d.footer.quote),
      subAddress: strOr(r.footer?.subAddress, d.footer.subAddress),
      brandTag: strOr(r.footer?.brandTag, d.footer.brandTag),
      brandDesc: strOr(r.footer?.brandDesc, d.footer.brandDesc),
      hotline: strOr(r.footer?.hotline, d.footer.hotline),
      email: strOr(r.footer?.email, d.footer.email),
      hours:
        Array.isArray(r.footer?.hours) && r.footer.hours.length > 0
          ? r.footer.hours
          : d.footer.hours,
      fullAddressNote: strOr(r.footer?.fullAddressNote, d.footer.fullAddressNote),
      socials: {
        facebook: strOr(r.footer?.socials?.facebook, d.footer.socials.facebook),
        messenger: strOr(r.footer?.socials?.messenger, d.footer.socials.messenger),
        zalo: strOr(r.footer?.socials?.zalo, d.footer.socials.zalo),
        youtube: strOr(r.footer?.socials?.youtube, d.footer.socials.youtube),
        tiktok: strOr(r.footer?.socials?.tiktok, d.footer.socials.tiktok),
      },
    },
  };
}

let cachedHomepageCms: HomepageCmsConfig | null = null;
let cachedHomepageAtMs = 0;

export async function fetchHomepageCms(force = false): Promise<HomepageCmsConfig> {
  if (!force && cachedHomepageCms && Date.now() - cachedHomepageAtMs < 60_000) {
    return cachedHomepageCms;
  }
  const base =
    getHuyApiBaseUrl() || (typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1');
  try {
    const res = await fetch(`${base}/cms/pages/${HOMEPAGE_CMS_SLUG}`, {
      cache: 'no-store',
    });
    if (!res.ok) return cachedHomepageCms || DEFAULT_HOMEPAGE_CMS;
    const json = (await res.json()) as { data?: { contentJson?: unknown }; contentJson?: unknown };
    const contentJson = json.data?.contentJson ?? json.contentJson;
    if (contentJson && typeof contentJson === 'object') {
      const merged = mergeHomepageCms(contentJson);
      cachedHomepageCms = merged;
      cachedHomepageAtMs = Date.now();
      return merged;
    }
  } catch {
    // gracefully fall back to defaults
  }
  return cachedHomepageCms || DEFAULT_HOMEPAGE_CMS;
}

export function toTelHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${digits || '0963310889'}`;
}
