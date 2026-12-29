export type BlogCategory =
  | 'Giới thiệu Show'
  | 'Kinh nghiệm đi Show'
  | 'Ẩm thực & Lưu trú'
  | 'Tin tức & Hậu trường';

export const BLOG_CATEGORIES: readonly BlogCategory[] = [
  'Giới thiệu Show',
  'Kinh nghiệm đi Show',
  'Ẩm thực & Lưu trú',
  'Tin tức & Hậu trường',
] as const;

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  tags: string[];
  coverImage: string;
  coverCaption?: string;
  authorName: string;
  authorRole?: string;
  publishedAt: string;
  updatedAt?: string;
  readingMinutes: number;
  featured?: boolean;
  status: 'published' | 'draft';
  /** Optional slug matching a live ShowEvent so the article renders a live 1-click booking card */
  linkedShowSlug?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  /** Rich Markdown-lite editorial content */
  content: string;
}

export function slugifyVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 110);
}

export function estimateReadingMinutes(content: string): number {
  const words = content
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#>*_`[\]()-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(2, Math.min(25, Math.round(words / 210)));
}

/**
 * 4 flagship SEO editorial articles tailored to Mơ Màng Show Tam Đảo's real live 2027 schedule,
 * 869-seat outdoor pine amphitheater, Tiệm Nướng Mơ Màng, and Mơ Màng House.
 */
export const DEFAULT_BLOG_POSTS: BlogPost[] = [
  {
    id: 'blog-khac-viet-nam-em-2027',
    slug: 'khac-viet-nam-em-minishow-chay-ve-noi-phia-anh-tam-dao',
    title:
      'Khắc Việt & Nam Em mở màn năm mới 2027 giữa biển mây Tam Đảo: Minishow “Chạy Về Nơi Phía Anh”',
    excerpt:
      'Tối mùng 1 Tết Dương lịch (01/01/2027), giọng ca gắn liền thanh xuân của hàng triệu khán giả — Khắc Việt — cùng khách mời Nam Em sẽ thắp sáng sân khấu ngoài trời Mơ Màng Show bằng những bản ballad bất hủ giữa màn sương rừng thông Tam Đảo.',
    category: 'Giới thiệu Show',
    tags: [
      'Khắc Việt',
      'Nam Em',
      'Minishow Tam Đảo',
      'Show Tết Dương lịch 2027',
      'Mơ Màng Show',
    ],
    coverImage: '/images/official/gallery-08-glass-canopy.webp',
    coverCaption:
      'Sân khấu mái kính đèn đám mây lung linh trong làn sương đêm tại Mơ Màng Show Tam Đảo.',
    authorName: 'Ban Biên Tập Mơ Màng',
    authorRole: 'Biên tập Nghệ thuật & Sự kiện',
    publishedAt: '2026-12-28T19:00:00+07:00',
    readingMinutes: 5,
    featured: true,
    status: 'published',
    linkedShowSlug: '01012027-khac-viet-minishow-chay-ve-noi-phia-anh',
    seoTitle:
      'Khắc Việt & Nam Em tại Mơ Màng Show Tam Đảo 01/01/2027 — Minishow “Chạy Về Nơi Phía Anh”',
    seoDescription:
      'Đặt vé Minishow Khắc Việt & khách mời Nam Em tối 01/01/2027 tại Mơ Màng Show Tam Đảo. Xem lịch trình đêm nhạc, setlist dự kiến, hạng ghế 2D/3D và ưu đãi vé nước.',
    seoKeywords: [
      'Khắc Việt Mơ Màng Show',
      'Minishow Khắc Việt Tam Đảo',
      'Nam Em Tam Đảo',
      'show ca nhạc Tam Đảo 01/01/2027',
      'đặt vé Mơ Màng Show',
    ],
    content: `Có những giai điệu chỉ cần vang lên giữa tiết trời se lạnh 16°C của phố núi là đủ kéo cả một vùng ký ức quay về. Tối **Thứ Sáu, ngày 01/01/2027**, **Mơ Màng Show Tam Đảo** chính thức khai màn năm mới bằng đêm nhạc đặc biệt **Minishow “Chạy Về Nơi Phía Anh”** với sự góp mặt của nhạc sĩ – ca sĩ **Khắc Việt** và khách mời đặc biệt **Nam Em**.

> “Không gì trọn vẹn hơn ngày đầu tiên của năm mới khi được ngồi cạnh người thương, lắng nghe những bản tình ca quen thuộc vang lên giữa tán thông và biển mây Tam Đảo.”

## 1. Vì sao Minishow “Chạy Về Nơi Phía Anh” là đêm nhạc không thể bỏ lỡ đầu năm 2027?

Suốt hơn một thập kỷ hoạt động nghệ thuật, **Khắc Việt** luôn giữ một vị trí đặc biệt trong lòng khán giả Việt bằng chất giọng mộc mạc, từng trải và khả năng biến mọi sân khấu ngoài trời thành một buổi hòa giọng đầy cảm xúc. Khi đặt những bản hit như *Yêu Lại Từ Đầu*, *Ngỡ*, *Quên*, *Chỉ Anh Hiểu Em* hay *Chạy Về Nơi Phía Anh* vào không gian khán đài gỗ 3 tầng của Mơ Màng Show, khoảng cách giữa nghệ sĩ và khán giả gần như biến mất.

Sự kết hợp cùng khách mời **Nam Em** mang đến một sắc thái mềm mại, nữ tính và đầy tự sự — tạo nên những màn song ca đối thoại giàu chiều sâu cảm xúc cho đêm đầu xuân trên đỉnh núi.

![Poster chính thức Minishow Khắc Việt & khách mời Nam Em tối 01/01/2027 tại Mơ Màng Show Tam Đảo](/images/official/show-khac-viet.webp)

## 2. Không gian âm thanh ngoài trời giữa rừng thông có gì khác biệt?

Khác với những phòng trà kín trong thành phố, **Mơ Màng Show** được kiến tạo ôm theo triền đồi tại **Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ**:

- **869 vị trí ngồi phân tầng khoa học:** Từ khu **VVIP** sát sân khấu, **VIP** trung tâm đối diện ánh nhìn nghệ sĩ, **Lưới Võng / Khu Lưới** bay bổng cho đến **Tầng 1** bao quát trọn vẹn biển đèn khán đài.
- **Trải nghiệm chọn ghế 2D & 3D 360° độc quyền:** Ngay trên website \`momangshow.vn\`, khán giả có thể xem trực quan góc nhìn thực tế từ từng chiếc ghế trước khi chốt vé — đảm bảo đúng vị trí ưng ý nhất.
- **Mỗi vé đã bao gồm 01 đồ uống:** Đặt vé thành công, hệ thống tự động gửi vé điện tử QR kèm mã Vé Nước về email để bạn thảnh thơi thưởng thức trà nóng, cà phê hay đồ uống pha chế tại quầy.

> [!TIP] Mẹo giữ chỗ đẹp cho đêm Khắc Việt (01/01/2027): Các dãy trung tâm **A1–A2 (VVIP)** và hàng đầu khu **VIP** thường được đặt kín sớm nhất vào dịp nghỉ lễ Tết Dương lịch. Nếu đi theo nhóm 4–6 người, hãy thử chuyển sang chế độ **Xem Sơ Đồ 3D** để kiểm tra góc nhìn từng hàng ghế ngay hôm nay.

## 3. Lịch trình lý tưởng cho buổi tối 01/01/2027 tại Mơ Màng

- **15:00 – 17:30:** Khuôn viên mở cổng đón khách sớm. Đây là khung giờ vàng để ngắm hoàng hôn tím hồng buông xuống thung lũng Tam Đảo và check-in góc sân khấu bậc gỗ.
- **17:30 – 19:15:** Thưởng thức bữa tối ấm nóng bên bếp than hồng tại **Tiệm Nướng Mơ Màng** ngay trong khuôn viên — nạp năng lượng trước khi đêm xuống lạnh.
- **19:15 – 20:00:** Xuất trình vé QR điện tử tại cổng check-in, nhận đồ uống theo mã Vé Nước và ổn định chỗ ngồi.
- **20:00 – 22:30:** Chương trình biểu diễn chính thức **Khắc Việt · Khách mời Nam Em** cùng ban nhạc live Mơ Màng Show.

![Toàn cảnh sân khấu Mơ Màng Show Tam Đảo lúc hoàng hôn chạng vạng](/images/official/gallery-01.webp)

## 4. Lưu ý quan trọng trước khi lên núi xem show

Để buổi tối đầu năm diễn ra trọn vẹn và ấm áp nhất, bạn đừng quên chuẩn bị một chiếc **áo khoác giữ ấm** hoặc khăn choàng nhẹ vì nhiệt độ Tam Đảo tối tháng 1 thường dao động khoảng **13°C – 17°C**. Toàn bộ thông tin về [Quy định tham gia show](/quy-dinh-tham-gia-show) và [Chính sách bảo lưu – dời ngày trước 24h](/chinh-sach) đều được công khai minh bạch trên website.

Hãy đặt chỗ ngay ở khung vé phía dưới để giữ vị trí đẹp nhất cho đêm **Khắc Việt & Nam Em — 01/01/2027**!`,
  },

  {
    id: 'blog-phuong-linh-mua-yeu-dau-2027',
    slug: 'phuong-linh-minishow-mua-yeu-dau-tam-dao',
    title:
      'Phương Linh & Minishow “Mùa Yêu Đầu” (02/01/2027): Bản tình ca tinh tế giữa màn sương Tam Đảo',
    excerpt:
      'Tiếp nối đêm khai xuân rực rỡ, giọng hát trong trẻo, giàu kỹ thuật và đầy chất thơ của Phương Linh sẽ trở lại sân khấu trên mây với Minishow “Mùa Yêu Đầu” — một đêm nhạc dành riêng cho những trái tim yêu ballad thuần khiết.',
    category: 'Giới thiệu Show',
    tags: [
      'Phương Linh',
      'Mùa Yêu Đầu',
      'Minishow Phương Linh',
      'Nhạc live Tam Đảo',
      'Show đặc biệt',
    ],
    coverImage: '/landing-v30/visit-sparkle.webp',
    coverCaption:
      'Khán đài 3 tầng lung linh ánh đèn giữa rừng thông Tam Đảo — không gian lý tưởng cho đêm ballad “Mùa Yêu Đầu” của Phương Linh.',
    authorName: 'Ban Biên Tập Mơ Màng',
    authorRole: 'Biên tập Âm nhạc',
    publishedAt: '2026-12-27T18:30:00+07:00',
    readingMinutes: 4,
    featured: false,
    status: 'published',
    linkedShowSlug: '02012027-phuong-linh-minishow-mua-yeu-dau',
    seoTitle:
      'Phương Linh Minishow “Mùa Yêu Đầu” 02/01/2027 tại Mơ Màng Show Tam Đảo — Lịch diễn & Vé',
    seoDescription:
      'Khám phá Minishow “Mùa Yêu Đầu” của ca sĩ Phương Linh tối 02/01/2027 tại Mơ Màng Show Tam Đảo. Đặt ghế trực tuyến 2D/3D, nhận vé QR và đồ uống ngay lập tức.',
    seoKeywords: [
      'Phương Linh Mơ Màng Show',
      'Minishow Mùa Yêu Đầu',
      'Phương Linh Tam Đảo 02/01/2027',
      'đêm nhạc acoustic Tam Đảo',
    ],
    content: `Nếu có một giọng hát sinh ra để hòa quyện với sương mù, ánh đèn vàng ấm và những tán thông trầm mặc của Tam Đảo, thì đó chắc chắn là **Phương Linh**. Tối **Thứ Bảy, ngày 02/01/2027**, nữ ca sĩ sẽ mang **Minishow “Mùa Yêu Đầu”** đến với khán đài ngoài trời của **Mơ Màng Show**.

## 1. “Mùa Yêu Đầu” — Khi cảm xúc được kể bằng thanh âm nguyên bản

Không ồn ào hiệu ứng, sức hút của Phương Linh nằm ở nội lực thanh nhạc tinh tế, cách nhả chữ nhẹ tênh mà sâu lắng và thần thái cuốn hút trên sân khấu live. Đúng như tên gọi **“Mùa Yêu Đầu”**, đêm diễn ngày 02/01/2027 được biên tập theo mạch cảm xúc liền mạch: từ những rung động ban đầu dịu dàng, những bản tình ca kinh điển gắn liền với tên tuổi của cô, cho tới những bản phối acoustic mới mẻ được dàn dựng riêng cho ban nhạc live tại Tam Đảo.

> “Nghe Phương Linh hát trực tiếp giữa trời đêm phố núi là trải nghiệm hoàn toàn khác: bạn nghe rõ từng nhịp thở, tiếng piano ngân dài trong sương và sự tĩnh lặng đầy nâng niu của cả khán đài.”

![Ca sĩ biểu diễn live trong làn sương ánh đèn vàng dưới tán thông Mơ Màng Show](/images/official/gallery-04.webp)

## 2. Gợi ý vị trí ngồi nghe Phương Linh “đã tai” nhất

Với chất nhạc giàu độ động (dynamic) và sắc thái acoustic tinh tế như minishow Phương Linh, việc chọn đúng khu vực ngồi sẽ nâng tầm trải nghiệm gấp nhiều lần:

- **Hạng VVIP (A1–A2):** Nằm ở trục âm thanh trực diện nhất trước sân khấu, khoảng cách cực gần để bắt trọn từng biểu cảm và câu chuyện giao lưu dí dỏm của nữ ca sĩ.
- **Hạng VIP (Khu trung tâm & Bậc thang đối diện):** Tầm nhìn cân đối, ôm trọn cả ban nhạc và nền ánh đèn rừng thông phía sau — đặc biệt lý tưởng cho các cặp đôi đi du lịch cuối tuần.
- **Hạng Standard & Khu Lưới:** Không gian phóng khoáng, vừa thả lỏng ngắm trời đêm Tam Đảo vừa đắm mình trong giai điệu ballad bay bổng.

![Poster chính thức Minishow “Mùa Yêu Đầu” của ca sĩ Phương Linh tối 02/01/2027 tại Mơ Màng Show Tam Đảo](/images/official/show-phuong-linh.webp)

> [!TIP] Gợi ý combo cuối tuần 01–02/01/2027: Rất nhiều khán giả từ Hà Nội lựa chọn lên Tam Đảo 2 đêm để thưởng thức trọn vẹn cả **Khắc Việt (01/01)** lẫn **Phương Linh (02/01)** kết hợp nghỉ dưỡng tại **Mơ Màng House** (khách lưu trú tại Mơ Màng House được ưu đãi giảm **100.000đ/vé** cho các ngày show đặc biệt và vẫn kèm đầy đủ Vé Nước!).

## 3. Thanh toán nhanh qua VietQR — Nhận vé QR sau 10 giây

Toàn bộ quy trình đặt vé trên \`momangshow.vn\` đều tự động 24/7: chọn ghế trực tiếp trên sơ đồ 2D (hoặc xoay góc nhìn 3D), quét mã VietQR trong 10 phút giữ chỗ và nhận ngay vé QR độc lập cho từng ghế cùng file PDF A4 qua email. Nếu cần tư vấn nhóm đông hoặc đặt bàn trước tại Tiệm Nướng, hãy gọi **Hotline / Zalo 0963 310 889**.`,
  },

  {
    id: 'blog-kinh-nghiem-chon-ghe-tam-dao',
    slug: 'kinh-nghiem-chon-ghe-mo-mang-show-tam-dao',
    title:
      'Kinh nghiệm chọn ghế Mơ Màng Show Tam Đảo 2027: Nên ngồi VVIP, VIP, Standard hay Khu Lưới?',
    excerpt:
      'Cẩm nang chi tiết từ A–Z dành cho người lần đầu đi Mơ Màng Show Tam Đảo: phân tích 4 hạng ghế trên sơ đồ 869 chỗ thật, cách xem trước góc nhìn 3D 360°, kinh nghiệm chọn trang phục, giờ check-in và bí kíp săn ghế đẹp.',
    category: 'Kinh nghiệm đi Show',
    tags: [
      'Kinh nghiệm đi Mơ Màng Show',
      'Chọn ghế 3D',
      'Sơ đồ 869 ghế',
      'Giá vé Mơ Màng Show',
      'Cẩm nang Tam Đảo',
    ],
    coverImage: '/images/official/gallery-06-night-bowl.webp',
    coverCaption:
      'Toàn cảnh khán đài ngoài trời 3 tầng, bậc gỗ uốn lượn và sân khấu Mơ Màng Show Tam Đảo rực sáng ánh đèn.',
    authorName: 'Đội ngũ Vận hành Mơ Màng',
    authorRole: 'Cẩm nang Khán giả',
    publishedAt: '2026-12-26T15:00:00+07:00',
    readingMinutes: 6,
    featured: false,
    status: 'published',
    seoTitle:
      'Kinh nghiệm chọn ghế Mơ Màng Show Tam Đảo 2027 — Review chi tiết VVIP, VIP, Standard & Khu Lưới',
    seoDescription:
      'Hướng dẫn chi tiết cách chọn ghế đẹp nhất tại Mơ Màng Show Tam Đảo trên sơ đồ 869 ghế 2D & 3D. So sánh tầm nhìn VVIP, VIP, Standard, Economy và mẹo đi show lần đầu.',
    seoKeywords: [
      'kinh nghiệm đi Mơ Màng Show Tam Đảo',
      'chọn ghế Mơ Màng Show',
      'sơ đồ ghế Mơ Màng Show',
      'giá vé Mơ Màng Show 2027',
      'khu lưới võng Mơ Màng Show',
    ],
    content: `Lần đầu đặt vé tại **Mơ Màng Show Tam Đảo**, câu hỏi phổ biến nhất mà đội ngũ chúng tôi nhận được là: *“Sơ đồ 869 ghế rộng như vậy thì ngồi khu nào đẹp nhất, không bị khuất tầm nhìn và hợp ngân sách?”*

Bài viết này sẽ bóc tách chi tiết từng phân khu trên khán đài thực tế — giúp bạn tự tin chọn đúng “góc mây” lý tưởng chỉ trong 1 phút.

## 1. Tổng quan cấu trúc sân khấu & khán đài 869 chỗ

Sân khấu Mơ Màng Show được thiết kế theo dạng lòng chảo giật cấp tự nhiên ôm quanh cây thông cổ thụ và mái kính đèn đám mây. Nhờ địa hình thoai thoải lên cao dần về phía sau, hầu hết các khu vực đều giữ được độ thoáng khi hướng mắt về tâm sân khấu.

![Sơ đồ sân khấu 869 vị trí thật chính thức của Mơ Màng Show Tam Đảo với đầy đủ khu VVIP, VIP, Standard, Economy, Khu Lưới và Lưới Võng](/landing-v30/seat-map-official.webp)

![Góc nhìn từ sân khấu ra khán đài 3 tầng đông kín khán giả tại Mơ Màng Show](/images/official/gallery-07-audience-3tier.webp)

## 2. So sánh chi tiết 4 hạng ghế & 17 phân khu tại Mơ Màng Show

### Hạng VVIP (Khu A1 & Võng lưới A2 — Chính diện sân khấu)
- **Khu A1 (Ngoài trời):** 2 hàng ghế tầng 1 đối diện sân khấu, hàng sau cao hơn hàng trước, view thoáng và dễ quan sát.
- **Khu A2 (Có mái che):** Hàng võng lưới tầng 2 đối diện sân khấu, view thoáng đẹp và che nắng/mưa tốt.

### Hạng VIP (Các dãy đỏ view thoáng đẹp)
- **A7–A9 (Ngoài trời):** Cánh trái sân khấu, view thoáng đẹp và có thể giao lưu trực tiếp với ca sĩ.
- **A4 & D1–D2 (Ngoài trời):** A4 ghế nhựa trắng cánh phải gần dễ quan sát; D1–D2 đối diện sân khấu view thoáng đẹp.
- **B1, băng sau B4, ghế đỏ B5–B12 & Khu C (Có mái che):** Tầng 2 đối diện & hai cánh, tầm nhìn thoáng đẹp hơn hẳn hạng xanh dương cùng khu.
- **Ghế đỏ D3–D10 & Tầng 3 E0–E5, E7–E12 (Mái che linh hoạt):** Hàng ghế giật cấp view thoáng, dễ quan sát.

### Hạng Standard (Ghế xanh dương — Tiêu chuẩn)
- Gồm **B2–B3**, băng trước **B4**, các hàng xanh dương thuộc **B5–B12, Khu C (cánh trái có mái che), D3–D10 (cánh trái ngoài trời & mái che linh hoạt), E0–E5 & E7–E12 (tầng 3 mái che linh hoạt)** và **A5** (hàng ghế đen cánh phải ngoài trời).
- **Lưu ý minh bạch:** **Khu A3** (võng lưới ngoài trời cánh phải ca sĩ, khá thấp) và **Khu A6** (cánh phải sân khấu có mái che) có tầm nhìn hạn chế hơn các khu chính diện — bạn nên xem thử góc nhìn 3D trước khi chọn.

### Hạng Economy (B11–B12 & E5)
- **Ưu điểm:** Mức giá tiết kiệm nhất tại Mơ Màng Show (tầng 2 có mái che & tầng 3 giật cấp có mái che linh hoạt), vẫn bao gồm **01 đồ uống miễn phí tại Quầy Nước**.

![Không gian bậc gỗ vàng và khán đài ngoài trời Mơ Màng Show Tam Đảo](/images/official/gallery-02.webp)

## 3. Bí kíp dùng tính năng “Xem Sơ Đồ 3D 360°” trước khi trả tiền

Một điểm cực kỳ hữu ích trên \`momangshow.vn\` mà ít nơi có: sau khi chọn đêm diễn ở [Lịch diễn](/lich-dien), bạn sẽ thấy ngay **Sơ đồ 2D** để chạm chọn ghế nhanh. Nếu còn phân vân giữa hai khu vực (ví dụ phân vân giữa hàng A4 và Tầng 1), hãy nhấn nút **“Xem Sơ Đồ 3D”** ở góc trên:

1. Chạm vào bất kỳ chiếc ghế nào trên mô hình 3D để camera bay thẳng tới đúng tầm mắt khi ngồi tại ghế đó.
2. Xoay 360° kiểm tra khoảng cách tới sân khấu, cây thông và hướng nhìn.
3. Chuyển chế độ ánh sáng **Hoàng hôn / Chạng vạng / Đêm nhạc** để cảm nhận đúng không khí thực tế.

> [!TIP] Lưu ý về Khu Lưới & Lưới Võng: Khu vực này mang lại cảm giác chill, bay bổng đặc trưng của Tam Đảo. Hãy mang theo trang phục gọn gàng, thoải mái (quần dài hoặc váy kín đáo kèm giày bệt/sneaker) để di chuyển trên bậc gỗ và thư giãn tự nhiên nhất.

## 4. Checklist 5 điều cần nhớ trước khi đến cổng check-in

- **Đến sớm từ 16:30 – 17:30** để không lỡ khoảnh khắc hoàng hôn Tam Đảo cực đẹp — đẹp không kém gì giờ diễn chính!
- **Lưu sẵn ảnh mã QR vé & mã Vé Nước** từ email xác nhận trong máy phòng khi sóng 4G trên núi chập chờn.
- **Không mang đồ ăn, thức uống từ bên ngoài** vào khu vực biểu diễn (xem chi tiết tại [Quy định tham gia show](/quy-dinh-tham-gia-show)).
- **Chuẩn bị áo khoác mỏng / khăn choàng** ngay cả vào mùa hè, vì đêm Tam Đảo luôn mát lạnh 15–19°C.
- **Cần đổi ngày hoặc bảo lưu vé?** Hãy gọi Hotline **0963 310 889** trước giờ diễn ít nhất **24 giờ** để được đội ngũ BTC hỗ trợ chu đáo nhất.`,
  },

  {
    id: 'blog-lich-trinh-2n1d-tam-dao-mo-mang',
    slug: 'lich-trinh-2-ngay-1-dem-tam-dao-mo-mang-show-tiem-nuong-house',
    title:
      'Lịch trình 2 ngày 1 đêm Tam Đảo trọn vẹn: Ngắm hoàng hôn, ăn Tiệm Nướng, nghe nhạc & ngủ Mơ Màng House',
    excerpt:
      'Không cần chạy vội qua chục điểm check-in đông đúc — gợi ý lịch trình “chậm mà chất” chỉ cách Hà Nội 1,5 giờ lái xe: nghỉ nhà kính giữa rừng thông, ăn nướng than hồng, thưởng thức show âm nhạc trên mây và nhận ưu đãi vé dành riêng cho khách lưu trú.',
    category: 'Ẩm thực & Lưu trú',
    tags: [
      'Du lịch Tam Đảo 2N1Đ',
      'Tiệm Nướng Mơ Màng',
      'Mơ Màng House',
      'Khách lưu trú ưu đãi vé',
      'Tam Đảo cuối tuần',
    ],
    coverImage: '/landing-v30/house-hd.webp',
    coverCaption:
      'Mơ Màng House Tam Đảo — không gian nghỉ dưỡng nhà tròn kính sân thượng gỗ giữa rừng thông và biển mây.',
    authorName: 'Ban Biên Tập Mơ Màng',
    authorRole: 'Trải nghiệm & Lưu trú',
    publishedAt: '2026-12-25T10:30:00+07:00',
    readingMinutes: 5,
    featured: false,
    status: 'published',
    seoTitle:
      'Lịch trình Tam Đảo 2 ngày 1 đêm: Mơ Màng House, Tiệm Nướng Mơ Màng & Mơ Màng Show',
    seoDescription:
      'Gợi ý lịch trình du lịch Tam Đảo 2N1Đ thư giãn tuyệt đối kết hợp lưu trú Mơ Màng House, ăn tối Tiệm Nướng Mơ Màng và xem Mơ Màng Show (kèm ưu đãi vé cho khách lưu trú).',
    seoKeywords: [
      'du lịch Tam Đảo 2 ngày 1 đêm',
      'Mơ Màng House Tam Đảo',
      'Tiệm Nướng Mơ Màng Tam Đảo',
      'homestay gần Mơ Màng Show',
      'ưu đãi khách lưu trú Mơ Màng Show',
    ],
    content: `Chỉ cách trung tâm Hà Nội khoảng **75km (1,5 giờ di chuyển)**, Tam Đảo từ lâu đã là “chốn trốn nắng” lý tưởng cho những kỳ nghỉ cuối tuần ngắn ngày. Nhưng thay vì chen chúc giữa quảng trường đông đúc, xu hướng được giới trẻ và các gia đình yêu thích nhất năm 2027 là một kỳ nghỉ **“tất cả trong một khuôn viên”**: ở **Mơ Màng House**, ăn **Tiệm Nướng Mơ Màng** và nghe nhạc live tại **Mơ Màng Show**.

## Ngày 1: Rời phố thị — Lên mây đón hoàng hôn & đêm nhạc

### 14:00 — Nhận phòng tại Mơ Màng House
Ngay khi vừa lên tới **Thôn 2, Xã Tam Đảo**, cảm giác đầu tiên chạm vào bạn là luồng không khí mát rượi mùi nhựa thông. Nhận phòng tại **Mơ Màng House** với những căn phòng khung kính nhìn thẳng ra đồi núi và mây bảng lảng, cất hành lý, pha một tách trà nóng và để nhịp thở chậm lại.

![Khoảnh khắc hoàng hôn tím hồng tại Mơ Màng Show Tam Đảo trước giờ lên đèn](/landing-v30/hero-desktop.webp?v=3)

### 16:30 — Dạo bước đón hoàng hôn tím hồng trên sân khấu
Vì Mơ Màng House nằm ngay gần không gian sân khấu, bạn chỉ cần tản bộ vài phút là đã có mặt tại khu vực **Mơ Màng Coffee & Show** đúng khung giờ đẹp nhất trong ngày. Ánh chiều tà chuyển sắc từ cam mật sang hồng tím trên nền núi Tam Đảo là phông nền hoàn hảo cho những bức ảnh kỷ niệm.

### 18:00 — Bữa tối ấm áp tại Tiệm Nướng Mơ Màng
Khi nhiệt độ bắt đầu hạ xuống 16–18°C, không gì gây thương nhớ hơn hương thơm nghi ngút từ bếp than hồng của **Tiệm Nướng Mơ Màng** (mở cửa 17:00 – 22:30). Thịt nướng ướp đậm đà, rau củ tươi giòn đặc sản phố núi cùng ly rượu mơ hay nước ép ấm bụng giúp cả nhóm gắn kết thật tự nhiên trước giờ lên nhạc.

![Bữa tối quây quần bên bếp than hồng tại Tiệm Nướng Mơ Màng Tam Đảo](/landing-v29/grill-illustration.webp)

### 20:00 – 22:30 — Đắm mình trong đêm nhạc Mơ Màng Show
Bước từ bàn nướng sang khán đài chưa đầy vài chục bước chân — không lo kẹt xe, không lo tìm đường tối. Bạn thoải mái đắm chìm trong 150 phút âm nhạc live dưới bầu trời sao, nhâm nhi ly đồ uống theo vé và hòa giọng cùng hàng trăm khán giả đồng điệu.

> [!TIP] Đặc quyền dành riêng cho khách lưu trú tại Mơ Màng House:
> - **Ngày Show Thường:** Khách lưu trú được **tặng vé vào cửa miễn phí** (áp dụng ghế xem show, không bao gồm Vé Nước).
> - **Ngày Show Đặc Biệt (Ca sĩ khách mời):** Khách lưu trú được **giảm ngay 100.000đ/vé** và **vẫn tặng kèm đầy đủ Vé Nước** như vé tiêu chuẩn!

## Ngày 2: Săn mây qua ô kính & cà phê sáng nhẹ nhàng

### 07:00 — Thức dậy giữa biển mây
Chẳng cần đặt báo thức từ 4 giờ sáng chạy xe ra đèo, chỉ cần kéo nhẹ tấm rèm kính tại **Mơ Màng House** là bạn đã thấy từng dải mây trắng trôi ngang tán thông ngay trước ban công.

### 08:30 — Ăn sáng, nhâm nhi cà phê phố núi & dạo quanh thị trấn
Thưởng thức bữa sáng nóng hổi, ghé chụp ảnh Nhà thờ Đá Tam Đảo hoặc mua vài bó ngọn su su tươi đặc sản làm quà trước khi trả phòng lúc **12:00** và thong thả trở về Hà Nội trong buổi chiều.

![Khán giả kín khán đài thưởng thức đêm nhạc dưới bầu trời sao tại Mơ Màng Show Tam Đảo](/landing-v29/venue-audience.webp)

## Liên hệ đặt trọn gói Phòng – Bàn Nướng – Vé Show

Để giữ phòng đẹp tại **Mơ Màng House**, đặt trước bàn view đẹp tại **Tiệm Nướng Mơ Màng** và hưởng trọn ưu đãi vé xem show cho khách lưu trú, hãy liên hệ trực tiếp **Hotline / Zalo: 0963 310 889** hoặc xem ngay lịch diễn mới nhất trên [trang Lịch diễn Mơ Màng Show](/lich-dien).`,
  },
];
