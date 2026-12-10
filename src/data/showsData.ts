import type { ShowEvent } from '@/types/venue';

/**
 * Sample demo concert schedule for Mơ Màng Show Tam Đảo.
 * Clearly flagged with isDemoData = true per Master Specification Section 20.
 */
export const DEMO_SHOWS: ShowEvent[] = [
  {
    id: 'show-thanh-dat-2026-12-19',
    title: 'Minishow Thành Đạt',
    artist: 'Thành Đạt',
    subtitle: 'Đêm nhạc Acoustic giữa mây ngàn Tam Đảo',
    dateLabel: 'Thứ 7, 19/12/2026',
    timeLabel: '20:00 – 22:30',
    venue: 'Mơ Màng Show — Tam Đảo, Vĩnh Phúc',
    isDemoData: true,
    tierPrices: {
      VVIP: 550000,
      VIP: 450000,
      Standard: 350000,
      Economy: 250000,
    },
    soldSeedOffset: 17,
    accentColor: '#E8B951',
    artistInitials: 'TĐ',
    genre: 'Acoustic / Ballad',
    description:
      'Đêm nhạc ngoài trời ấm cúng giữa rừng thông Tam Đảo với những bản tình ca sâu lắng (Dữ liệu lịch diễn & giá vé mẫu).',
  },
  {
    id: 'show-ha-nhi-2026-12-26',
    title: 'Liveshow Hà Nhi — Chưa Quên Người Yêu Cũ',
    artist: 'Hà Nhi',
    subtitle: 'Giáng Sinh lung linh trên đỉnh sương mù',
    dateLabel: 'Thứ 7, 26/12/2026',
    timeLabel: '19:30 – 22:00',
    venue: 'Mơ Màng Show — Tam Đảo, Vĩnh Phúc',
    isDemoData: true,
    tierPrices: {
      VVIP: 650000,
      VIP: 520000,
      Standard: 390000,
      Economy: 280000,
    },
    soldSeedOffset: 43,
    accentColor: '#EC008C',
    artistInitials: 'HN',
    genre: 'Pop / Soul Ballad',
    description:
      'Đêm nhạc mùa lễ hội với hệ thống âm thanh L-Acoustics & ánh đèn dây rực rỡ (Dữ liệu lịch diễn & giá vé mẫu).',
  },
  {
    id: 'show-trung-quan-2027-01-02',
    title: 'Đêm Nhạc Trung Quân — Bướm Mặt Trăng',
    artist: 'Trung Quân Idol',
    subtitle: 'Chào năm mới 2027 trên thung lũng mây',
    dateLabel: 'Thứ 7, 02/01/2027',
    timeLabel: '20:00 – 22:30',
    venue: 'Mơ Màng Show — Tam Đảo, Vĩnh Phúc',
    isDemoData: true,
    tierPrices: {
      VVIP: 700000,
      VIP: 550000,
      Standard: 420000,
      Economy: 300000,
    },
    soldSeedOffset: 89,
    accentColor: '#60A5FA',
    artistInitials: 'TQ',
    genre: 'Live Vocal / Ballad',
    description:
      'Mở màn năm mới đầy cảm xúc cùng giọng ca nội lực giữa khung cảnh rừng thông (Dữ liệu lịch diễn & giá vé mẫu).',
  },
];
