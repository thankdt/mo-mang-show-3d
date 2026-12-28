import { useEffect, useState } from 'react';
import { MomangSocialLinks } from './MomangSocialLinks';
import './momang-v30.css';

export interface MomangRulesV30Props {
  onBackHome: () => void;
  onOpenSchedule: () => void;
  onOpenMyTickets: () => void;
  onOpenBlog?: () => void;
  onOpenPolicy: () => void;
  onOpenSellerPortal?: () => void;
}

interface RuleItem {
  id: string;
  title: string;
  prohibited: boolean;
  text: string;
  icon: 'food' | 'weapon' | 'banner' | 'pet' | 'camera' | 'attire' | 'security';
}

const SHOW_RULE_ITEMS: RuleItem[] = [
  {
    id: 'food',
    title: 'Không mang đồ ăn & nước uống',
    prohibited: true,
    text: 'Vui lòng không mang đồ ăn, nước uống bên ngoài vào khu vực biểu diễn.',
    icon: 'food',
  },
  {
    id: 'weapon',
    title: 'Cấm vũ khí & chất kích thích',
    prohibited: true,
    text: 'Cấm mang vào sự kiện các loại vũ khí, vật sắc nhọn, chất nổ, chất độc, chất dễ cháy và chất phóng xạ, chất gây nghiện và chất kích thích.',
    icon: 'weapon',
  },
  {
    id: 'banner',
    title: 'Cấm áp-phích & băng rôn nhạy cảm',
    prohibited: true,
    text: 'Cấm mang vào địa điểm áp-phích, bảng cổ vũ, bảng chỉ dẫn… có nội dung liên quan đến chính trị, tôn giáo hoặc chứa ngôn từ không phù hợp với thuần phong mỹ tục.',
    icon: 'banner',
  },
  {
    id: 'pet',
    title: 'Không mang theo thú nuôi',
    prohibited: true,
    text: 'Cấm các loài động vật hoặc thú nuôi.',
    icon: 'pet',
  },
  {
    id: 'camera',
    title: 'Không livestream & ghi hình chuyên nghiệp',
    prohibited: true,
    text: 'Không phát trực tiếp (livestream) và không ghi hình trực tiếp toàn bộ chương trình. Không chụp ảnh, quay video hoặc ghi âm chuyên nghiệp theo bất kỳ hình thức nào trong suốt thời điểm chương trình diễn ra. BTC có quyền yêu cầu người vi phạm ra khỏi khu vực sự kiện và không hoàn trả tiền vé.',
    icon: 'camera',
  },
  {
    id: 'attire',
    title: 'Trang phục lịch sự, văn minh',
    prohibited: false,
    text: 'Trang phục tham gia lịch sự, không phản cảm, không chứa họa tiết, thông điệp tuyên truyền về tôn giáo, chính trị, công kích cá nhân, tổ chức hoặc bất kỳ những vấn đề nào trái với thuần phong mỹ tục.',
    icon: 'attire',
  },
  {
    id: 'security',
    title: 'Kiểm tra an ninh & quyền từ chối',
    prohibited: true,
    text: 'BTC có quyền yêu cầu kiểm tra túi/balo/túi xách, xem xét và từ chối quyền tham gia sự kiện đối với cá nhân/nhóm có dấu hiệu thực hiện các hành vi trái pháp luật, hay bất kỳ hoạt động nào làm ảnh hưởng tiêu cực đến sự kiện.',
    icon: 'security',
  },
];

const GENERAL_RULES = [
  'Thời lượng chương trình dự kiến: khoảng 100 phút.',
  'BTC không hỗ trợ hoàn thanh toán dưới mọi hình thức.',
  'Trường hợp bảo lưu cần thông báo tới BTC trước 24 giờ (gọi Hotline 0963 310 889 để được hỗ trợ), sau khoảng thời gian trên sẽ không được hỗ trợ.',
] as const;

function RuleIcon({ kind, prohibited }: { kind: RuleItem['icon']; prohibited: boolean }) {
  return (
    <div className={`mmv30-rule-icon${prohibited ? ' is-prohibited' : ' is-info'}`} aria-hidden="true">
      {kind === 'food' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8h1a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-1" />
          <path d="M4 11h11a1 1 0 0 1 1 1v1a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-1a1 1 0 0 1 1-1Z" />
          <path d="M4 11c0-3 2.5-5 5.5-5S15 8 15 11" />
          <path d="M17 5h4l-1 13h-2.5" />
          <path d="M19 2v3" />
        </svg>
      )}
      {kind === 'weapon' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L3 7v6c0 5 3.8 8.4 9 9 5.2-.6 9-4 9-9V7l-9-5Z" />
          <path d="M12 8v5" />
          <circle cx="12" cy="16.5" r="0.8" fill="currentColor" />
        </svg>
      )}
      {kind === 'banner' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7c4-2 12 2 16 0v8c-4 2-12-2-16 0V7Z" />
          <path d="M4 15v5" />
          <path d="M20 15v5" />
        </svg>
      )}
      {kind === 'pet' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7.5" cy="9" r="1.7" />
          <circle cx="12" cy="6.5" r="1.7" />
          <circle cx="16.5" cy="9" r="1.7" />
          <path d="M8.5 14.5c.8-1.5 2-2.5 3.5-2.5s2.7 1 3.5 2.5c.7 1.3.4 3.5-1.5 3.5h-4c-1.9 0-2.2-2.2-1.5-3.5Z" />
        </svg>
      )}
      {kind === 'camera' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="7" width="13" height="10" rx="2" />
          <path d="m16 10 5-2.5v9L16 14" />
          <circle cx="9.5" cy="12" r="2.2" />
        </svg>
      )}
      {kind === 'attire' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 4 3 7l2.5 2.5L7 8v11h10V8l1.5 1.5L21 7l-3.5-3h-3a2.5 2.5 0 0 1-5 0h-3Z" />
        </svg>
      )}
      {kind === 'security' && (
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 11V6a1.5 1.5 0 0 0-3 0v3" />
          <path d="M15 9V5a1.5 1.5 0 0 0-3 0v4" />
          <path d="M12 9V6a1.5 1.5 0 0 0-3 0v6" />
          <path d="M9 12v-1a1.5 1.5 0 0 0-3 0v4a6 6 0 0 0 6 6h1a5 5 0 0 0 5-5v-5Z" />
        </svg>
      )}
      {prohibited && <span className="mmv30-rule-slash" />}
    </div>
  );
}

/**
 * Dedicated Editorial Show Attendance Rules Page (`/quy-dinh-tham-gia-show`) — Mơ Màng Show Tam Đảo.
 */
export function MomangRulesV30({
  onBackHome,
  onOpenSchedule,
  onOpenMyTickets,
  onOpenBlog,
  onOpenPolicy,
  onOpenSellerPortal,
}: MomangRulesV30Props) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Quy định tham gia show — Mơ Màng Show Tam Đảo';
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

          <nav className="mmv30-nav-links" aria-label="Điều hướng quy định">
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
              href="/quy-dinh-tham-gia-show"
              aria-current="location"
              onClick={(e) => e.preventDefault()}
            >
              Quy định tham gia show
            </a>
            <a
              href="/chinh-sach"
              onClick={(e) => {
                e.preventDefault();
                onOpenPolicy();
              }}
            >
              Điều khoản &amp; Chính sách
            </a>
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
          <a
            href="/chinh-sach"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onOpenPolicy();
            }}
          >
            Điều khoản và chính sách
          </a>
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

      {/* MAIN RULES EDITORIAL CONTENT */}
      <main className="mmv30-starry mmv30-policy-main">
        <div className="mmv30-policy-shell mmv30-rules-shell">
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
            <h1 className="mmv30-policy-h1">Quy định tham gia show</h1>
            <p className="mmv30-policy-intro">
              Để mỗi đêm nhạc trên mây tại <strong>Mơ Màng Show Tam Đảo</strong> diễn ra trọn vẹn,
              an toàn và giàu cảm xúc nhất cho toàn thể khán giả, Quý khách vui lòng lưu ý các quy
              định tham gia dưới đây.
            </p>
          </div>

          {/* SECTION 1: PROHIBITED ITEMS & CONDUCT GRID */}
          <section className="mmv30-rules-block" aria-labelledby="mmv30-rules-prohibited">
            <div className="mmv30-rules-banner">
              <h2 id="mmv30-rules-prohibited">
                Các vật dụng không được mang vào bên trong khu vực biểu diễn
              </h2>
            </div>

            <div className="mmv30-rules-grid">
              {SHOW_RULE_ITEMS.map((item) => (
                <article key={item.id} className="mmv30-rule-card">
                  <RuleIcon kind={item.icon} prohibited={item.prohibited} />
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </section>

          {/* SECTION 2: GENERAL INFORMATION & RULES */}
          <section className="mmv30-policy-card mmv30-rules-general" aria-labelledby="mmv30-rules-general">
            <header className="mmv30-policy-card-head">
              <span className="mmv30-policy-num">★</span>
              <h2 id="mmv30-rules-general">Thông tin &amp; Quy định chung</h2>
            </header>
            <ul className="mmv30-policy-list mmv30-rules-general-list">
              {GENERAL_RULES.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>

          {/* CONTACT & CROSS-LINK TO POLICY */}
          <div className="mmv30-policy-contact">
            <div>
              <strong>Cần hỗ trợ bảo lưu hoặc giải đáp thêm?</strong>
              <p>
                Hotline / Zalo BTC: <a href="tel:0963310889">0963 310 889</a> –{' '}
                <a href="tel:0929009999">092 900 9999</a> · Xem thêm{' '}
                <a
                  href="/chinh-sach"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPolicy();
                  }}
                >
                  Điều khoản và chính sách
                </a>
                .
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
              <a
                href="/chinh-sach"
                className="mmv30-back-top"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPolicy();
                }}
              >
                Điều khoản và chính sách
              </a>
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
