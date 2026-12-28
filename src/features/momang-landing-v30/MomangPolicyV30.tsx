import { useEffect, useState } from 'react';
import { MomangSocialLinks } from './MomangSocialLinks';
import './momang-v30.css';

export interface MomangPolicyV30Props {
  onBackHome: () => void;
  onOpenSchedule: () => void;
  onOpenMyTickets: () => void;
  onOpenBlog?: () => void;
  onOpenRules?: () => void;
  onOpenSellerPortal?: () => void;
}

const POLICY_SECTIONS = [
  {
    id: 'dat-cho',
    num: '1',
    title: 'Chính sách đặt chỗ',
    bullets: [
      'Thanh toán trực tuyến qua cổng PayOS · VietQR 24/7 áp dụng cho tất cả đơn hàng đặt vé trên website momangshow.vn.',
      'Quý khách vui lòng hoàn tất thanh toán trong vòng 10 phút tính từ thời điểm khởi tạo mã QR giữ chỗ.',
      'Đơn đặt chỗ không thực hiện đúng và đủ các bước, chuyển sai số tiền/nội dung hoặc quá thời gian 10 phút quy định sẽ tự động bị hủy và nhả ghế về hệ thống mà không cần thông báo trước.',
      'Chính sách vé trẻ em: Người trên 12 tuổi tính 100% giá vé; trẻ em từ 6 đến 12 tuổi cần ghế riêng vui lòng đặt ghế cùng đơn với người lớn đi cùng (hỗ trợ ưu đãi theo từng chương trình tại quầy/hotline); trẻ em dưới 6 tuổi miễn phí khi ngồi cùng ghế với người lớn (không có ghế riêng).',
      'Mỗi vé đặt thành công đã bao gồm 01 đồ uống tại Quầy Nước Mơ Màng (kèm mã Vé Nước dùng chung cho cả đơn hàng gửi trong email xác nhận).',
    ],
  },
  {
    id: 'khi-den-show',
    num: '2',
    title: 'Khi đến xem show',
    bullets: [
      'Khuôn viên Mơ Màng Coffee & Show mở cổng đón khách từ 15:00 để ngắm hoàng hôn; kiểm tra vé và ổn định chỗ ngồi từ 18:00 – 20:00; chương trình biểu diễn chính thức diễn ra từ 20:00 – 22:30.',
      'Quý khách vui lòng lưu giữ và xuất trình vé điện tử QR (từ email xác nhận đặt chỗ thành công) tại cổng check-in và mã Vé Nước tại Quầy Nước.',
      'Vui lòng không mang đồ ăn, nước uống từ bên ngoài vào khu vực tổ chức sân khấu.',
      'Tam Đảo về đêm thường se lạnh (khoảng 15–19°C), Quý khách nên chuẩn bị thêm áo khoác mỏng. Chương trình diễn ra ngoài trời và Ban tổ chức luôn chuẩn bị sẵn phương án hỗ trợ ô/áo mưa hoặc bạt che khi thời tiết thay đổi.',
      'Ban tổ chức không hỗ trợ giải quyết các trường hợp tranh chấp liên quan đến việc mua bán lại, chuyển nhượng hoặc vé không chính chủ.',
    ],
  },
  {
    id: 'giao-nhan',
    num: '3',
    title: 'Chính sách giao nhận vé',
    bullets: [
      'Ngay sau khi thanh toán thành công, bộ vé điện tử QR (kèm mã Vé Nước tổng và file PDF A4 in vé) sẽ được hệ thống tự động gửi ngay về địa chỉ email Quý khách đã cung cấp.',
      'Sau khi đặt vé, Quý khách vui lòng kiểm tra hộp thư đến (bao gồm mục Quảng cáo / Thư rác) hoặc chủ động liên hệ Hotline / Zalo 0963 310 889 kèm mã đơn hàng để được đội ngũ Mơ Màng Show xác nhận và hỗ trợ gửi lại vé nhanh nhất.',
    ],
  },
  {
    id: 'bao-luu-doi-ngay',
    num: '4',
    title: 'Chính sách bảo lưu vé và dời ngày',
    bullets: [
      'BTC không hỗ trợ hoàn hủy thanh toán dưới mọi hình thức.',
      'Trường hợp hỗ trợ bảo lưu, dời ngày cần thông báo tới BTC trước 24 giờ, gọi điện vào số Hotline 0963 310 889 để được hỗ trợ; sau khoảng thời gian trên sẽ không được hỗ trợ.',
    ],
  },
  {
    id: 'bao-mat-thong-tin',
    num: '5',
    title: 'Bảo mật thông tin',
    bullets: [
      'Mơ Màng Coffee & Show cam kết không bán, chia sẻ hay trao đổi thông tin cá nhân của Quý khách cho bất kỳ bên thứ ba nào không liên quan.',
      'Thông tin thu thập (họ tên, số điện thoại, địa chỉ email) chỉ được sử dụng nội bộ để xác nhận và xử lý đơn đặt vé, phát hành vé điện tử QR, hỗ trợ check-in, tiếp nhận khiếu nại và thông báo lịch diễn/ưu đãi khi Quý khách có nhu cầu.',
      'Dữ liệu được lưu trữ an toàn cho đến khi khách hàng yêu cầu hủy bỏ hoặc Mơ Màng Show tự hủy bỏ theo quy định; chỉ bộ phận vận hành vé và chăm sóc khách hàng được phép tiếp cận để hỗ trợ Quý khách.',
      'Chỉnh sửa hoặc yêu cầu xóa dữ liệu cá nhân: vui lòng gọi Hotline 0963 310 889 hoặc gửi email về momangshow@gmail.com.',
      'Nếu phát hiện thông tin cá nhân bị sử dụng sai mục đích, Quý khách vui lòng gửi email kèm thông tin/bằng chứng về momangshow@gmail.com — Mơ Màng Show cam kết tiếp nhận và xử lý trong vòng 24 giờ.',
    ],
  },
] as const;

/**
 * Editorial Terms & Policies Page (`/chinh-sach`) — Mơ Màng Show Tam Đảo.
 * Styled 1:1 in Tam Đảo Twilight V30 typography (Noto Serif Display + Montserrat) & palette.
 */
export function MomangPolicyV30({
  onBackHome,
  onOpenSchedule,
  onOpenMyTickets,
  onOpenBlog,
  onOpenRules,
  onOpenSellerPortal,
}: MomangPolicyV30Props) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Điều khoản và chính sách — Mơ Màng Show Tam Đảo';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mmv30 mmv30-policy-page">
      {/* UNIFIED LUXURY HEADER */}
      <header
        className={`mmv30-header${scrolled ? ' is-scrolled' : ''}${menuOpen ? ' is-menu-open' : ''}`}
      >
        <div className="mmv30-nav-inner">
          <a
            href="/"
            className="mmv30-brand"
            aria-label="Quay về trang chủ Mơ Màng Show Tam Đảo"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onBackHome();
            }}
          >
            <img
              src="/landing-v30/momang-script-white.webp?v=3"
              alt="Mơ Màng Show"
              className="mmv30-brand-script"
            />
          </a>

          <nav className="mmv30-nav-links" aria-label="Điều hướng chính sách">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackHome();
              }}
            >
              Trang chủ
            </a>
            <a
              href="/lich-dien"
              onClick={(e) => {
                e.preventDefault();
                onOpenSchedule();
              }}
            >
              Toàn bộ lịch diễn
            </a>
            {onOpenBlog && (
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenBlog();
                }}
              >
                Blog
              </a>
            )}
            <a
              href="/chinh-sach"
              aria-current="location"
              onClick={(e) => e.preventDefault()}
            >
              Điều khoản &amp; Chính sách
            </a>
            {onOpenRules && (
              <a
                href="/quy-dinh-tham-gia-show"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenRules();
                }}
              >
                Quy định tham gia show
              </a>
            )}
            <a
              href="/?view=my-tickets"
              onClick={(e) => {
                e.preventDefault();
                onOpenMyTickets();
              }}
            >
              Vé của tôi
            </a>
          </nav>

          <div className="mmv30-nav-end">
            <button
              type="button"
              className="mmv30-btn mmv30-btn-ivory mmv30-header-cta"
              onClick={onOpenSchedule}
            >
              Xem lịch diễn
            </button>
            <button
              type="button"
              className="mmv30-menu-toggle"
              aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE DRAWER */}
      <div className={`mmv30-mobile-drawer${menuOpen ? ' is-open' : ''}`} aria-hidden={!menuOpen}>
        <nav>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onBackHome();
            }}
          >
            Trang chủ Mơ Màng Show
          </a>
          <a
            href="/lich-dien"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onOpenSchedule();
            }}
          >
            Toàn bộ lịch diễn
          </a>
          {onOpenBlog && (
            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenBlog();
              }}
            >
              Blog &amp; Tạp chí
            </a>
          )}
          {onOpenRules && (
            <a
              href="/quy-dinh-tham-gia-show"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenRules();
              }}
            >
              Quy định tham gia show
            </a>
          )}
          <a
            href="/?view=my-tickets"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onOpenMyTickets();
            }}
          >
            Vé của tôi
          </a>
        </nav>
        <button
          type="button"
          className="mmv30-btn mmv30-btn-ivory"
          style={{ width: '100%' }}
          onClick={() => {
            setMenuOpen(false);
            onOpenSchedule();
          }}
        >
          Xem lịch diễn &amp; Đặt vé
        </button>
      </div>

      {/* POLICY EDITORIAL CONTENT */}
      <main className="mmv30-starry mmv30-policy-main">
        <div className="mmv30-policy-shell">
          <div className="mmv30-policy-hero">
            <button
              type="button"
              className="mmv30-sched-back-pill"
              onClick={onBackHome}
            >
              ← Về trang chủ
            </button>
            <p className="mmv30-kicker-accent mmv30-sched-kicker">
              MƠ MÀNG COFFEE &amp; SHOW · TAM ĐẢO
            </p>
            <h1 className="mmv30-policy-h1">Điều khoản và chính sách</h1>
            <p className="mmv30-policy-intro">
              Website <strong>momangshow.vn</strong> thuộc quyền sở hữu và quản lý bởi{' '}
              <strong>Mơ Màng Coffee &amp; Show Tam Đảo</strong>. Bằng việc đặt chỗ và sử dụng dịch
              vụ trên website, Quý khách được coi như đã đọc, hiểu và chấp nhận các điều khoản dưới
              đây.
            </p>

            {/* Quick Section Jump Pills */}
            <nav className="mmv30-policy-toc" aria-label="Mục lục điều khoản">
              {POLICY_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="mmv30-policy-toc-pill"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(sec.id);
                  }}
                >
                  <span>{sec.num}.</span> {sec.title}
                </a>
              ))}
            </nav>
          </div>

          <div className="mmv30-policy-sections">
            {POLICY_SECTIONS.map((sec) => (
              <section key={sec.id} id={sec.id} className="mmv30-policy-card">
                <header className="mmv30-policy-card-head">
                  <span className="mmv30-policy-num">0{sec.num}</span>
                  <h2>{sec.title}</h2>
                </header>
                <ul className="mmv30-policy-list">
                  {sec.bullets.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Contact & Legal Identification Box */}
          <div className="mmv30-policy-contact">
            <div>
              <strong>Mơ Màng Coffee &amp; Show · Tam Đảo</strong>
              <p>
                Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ · Hotline / Zalo:{' '}
                <a href="tel:0963310889">0963 310 889</a> –{' '}
                <a href="tel:0929009999">092 900 9999</a> · Email:{' '}
                <a href="mailto:momangshow@gmail.com">momangshow@gmail.com</a>
              </p>
            </div>
            <div className="mmv30-policy-contact-actions">
              <a href="tel:0963310889" className="mmv30-btn mmv30-btn-amber">
                Gọi 0963 310 889
              </a>
              <button
                type="button"
                className="mmv30-btn mmv30-btn-ivory"
                onClick={onOpenSchedule}
              >
                Xem lịch diễn →
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* CONSISTENT COMPACT FOOTER */}
      <footer className="mmv30-footer" style={{ paddingTop: 32, paddingBottom: 36 }}>
        <div className="mmv30-shell">
          <div className="mmv30-footer-bottom" style={{ paddingTop: 0 }}>
            <div className="mmv30-ft-legal-left">
              <span>© 2026 Mơ Màng Coffee &amp; Show · Tam Đảo</span>
              <MomangSocialLinks compact />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              {onOpenBlog && (
                <a
                  href="/blog"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenBlog();
                  }}
                >
                  Blog
                </a>
              )}
              {onOpenRules && (
                <a
                  href="/quy-dinh-tham-gia-show"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenRules();
                  }}
                >
                  Quy định tham gia show
                </a>
              )}
              {onOpenSellerPortal && (
                <button
                  type="button"
                  className="mmv30-back-top"
                  onClick={onOpenSellerPortal}
                >
                  Cổng Sale / CTV
                </button>
              )}
              <button
                type="button"
                className="mmv30-back-top"
                onClick={onBackHome}
              >
                ← Quay về trang chủ
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
