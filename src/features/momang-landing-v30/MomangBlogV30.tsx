import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Link2,
  PenSquare,
  Search,
  Share2,
  Sparkles,
  Tag,
} from 'lucide-react';
import { fetchAllBlogPosts } from '@/services/blogApi';
import { useVenueStore } from '@/store/useVenueStore';
import type { ShowEvent } from '@/types/venue';
import { BLOG_CATEGORIES, DEFAULT_BLOG_POSTS, type BlogCategory, type BlogPost } from './blogSeedData';
import { MomangSocialLinks } from './MomangSocialLinks';
import { adaptLiveShowsForV30 } from './v30Adapter';
import './momang-v30.css';

const MomangBlogStudioModal = lazy(() =>
  import('./MomangBlogStudioModal').then((m) => ({ default: m.MomangBlogStudioModal })),
);

export interface MomangBlogV30Props {
  activeSlug: string | null;
  onNavigateBlog: (slug: string | null) => void;
  onBackHome: () => void;
  onOpenSchedule: () => void;
  onSelectShow: (show: ShowEvent) => void;
  onOpenMyTickets: () => void;
  onOpenPolicy?: () => void;
  onOpenRules?: () => void;
  onOpenSellerPortal?: () => void;
}

const SITE_ORIGIN = 'https://momangshow.vn';
const MAPS_URL =
  'https://www.google.com/maps?q=FJ3R+5C+M%C6%A1+M%C3%A0ng+Coffee+%26+Show+Tam+%C4%90%E1%BA%A3o,+Tam+%C4%90%E1%BA%A3o,+Ph%C3%BA+Th%E1%BB%8D&ftid=0x3134e7230f2f6cb3:0x879a14fe1dc8956c';

function formatViDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Mới cập nhật';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function toAbsoluteUrl(url: string): string {
  if (!url) return `${SITE_ORIGIN}/landing-v30/og-cover.jpg?v=1`;
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

interface TocHeading {
  id: string;
  text: string;
}

interface ParsedBlock {
  type: 'h2' | 'h3' | 'p' | 'ul' | 'ol' | 'quote' | 'tip' | 'image';
  id?: string;
  text?: string;
  items?: string[];
  src?: string;
  alt?: string;
}

function parseEditorialMarkdown(raw: string): { blocks: ParsedBlock[]; headings: TocHeading[] } {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  const headings: TocHeading[] = [];
  let h2Idx = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Standalone image: ![caption](url)
    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      blocks.push({ type: 'image', alt: imgMatch[1].trim(), src: imgMatch[2].trim() });
      i++;
      continue;
    }

    // H2 heading
    if (line.startsWith('## ')) {
      h2Idx++;
      const text = line.slice(3).trim();
      const id = `blog-sec-${h2Idx}`;
      headings.push({ id, text });
      blocks.push({ type: 'h2', id, text });
      i++;
      continue;
    }

    // H3 heading
    if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
      i++;
      continue;
    }

    // Blockquote or [!TIP] callout
    if (line.startsWith('>')) {
      const collected: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        collected.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const joined = collected.join('\n').trim();
      if (/^\[!TIP\]/i.test(joined)) {
        blocks.push({ type: 'tip', text: joined.replace(/^\[!TIP\]\s*/i, '').trim() });
      } else {
        blocks.push({ type: 'quote', text: joined });
      }
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Regular paragraph (merge consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('##') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^!\[[^\]]*\]\([^)]+\)$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'p', text: paraLines.join(' ') });
  }

  return { blocks, headings };
}

function renderInlineRichText(
  text: string,
  onInternalRoute: (href: string) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIdx, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={key++}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) {
        const [, label, href] = m;
        const isInternal = href.startsWith('/');
        nodes.push(
          <a
            key={key++}
            href={href}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            onClick={(e) => {
              if (isInternal) {
                e.preventDefault();
                onInternalRoute(href);
              }
            }}
          >
            {label}
          </a>,
        );
      }
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIdx)}</Fragment>);
  }
  return nodes;
}

/**
 * Modern Editorial SEO Magazine & Show Stories Page (`/blog` & `/blog/:slug`) — Mơ Màng Show Tam Đảo.
 * Backed by live PostgreSQL CMS (`GET /api/v1/cms/pages/blog-posts-v1`) with built-in Blog Studio writer CMS.
 */
export function MomangBlogV30({
  activeSlug,
  onNavigateBlog,
  onBackHome,
  onOpenSchedule,
  onSelectShow,
  onOpenMyTickets,
  onOpenPolicy,
  onOpenRules,
  onOpenSellerPortal,
}: MomangBlogV30Props) {
  const shows = useVenueStore((s) => s.shows);
  const { specialShows, allItems } = useMemo(() => adaptLiveShowsForV30(shows), [shows]);

  const [posts, setPosts] = useState<BlogPost[]>(DEFAULT_BLOG_POSTS);
  const [selectedCategory, setSelectedCategory] = useState<'Tất cả' | BlogCategory>('Tất cả');
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [studioOpen, setStudioOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get('studio') === '1';
    } catch {
      return false;
    }
  });

  // Load live CMS posts on mount (gracefully merges/falls back to 4 curated seed articles)
  useEffect(() => {
    let mounted = true;
    fetchAllBlogPosts().then(({ posts: loaded }) => {
      if (mounted && loaded.length > 0) {
        setPosts(loaded);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const publishedPosts = useMemo(
    () => posts.filter((p) => p.status === 'published'),
    [posts],
  );

  const activePost = useMemo(() => {
    if (!activeSlug) return null;
    const needle = activeSlug.trim().toLowerCase();
    return publishedPosts.find((p) => p.slug.toLowerCase() === needle) || null;
  }, [activeSlug, publishedPosts]);

  // Scroll to top when toggling between /blog index and /blog/:slug
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    setReadProgress(0);
    setCopiedLink(false);
  }, [activeSlug]);

  // Header scroll state + reading progress bar
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      if (activePost) {
        const doc = document.documentElement;
        const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
        setReadProgress(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
      } else {
        setReadProgress(0);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [activePost]);

  // Dynamic SEO Head + Open Graph + Schema.org JSON-LD (Blog / BlogPosting + BreadcrumbList)
  useEffect(() => {
    const prevTitle = document.title;
    const canonical = activePost
      ? `${SITE_ORIGIN}/blog/${activePost.slug}`
      : `${SITE_ORIGIN}/blog`;
    const metaTitle = activePost
      ? `${activePost.seoTitle || activePost.title} — Mơ Màng Show Tam Đảo`
      : 'Blog & Tạp chí — Mơ Màng Show Tam Đảo | Giới thiệu Show & Kinh nghiệm đi Show';
    const metaDesc = activePost
      ? activePost.seoDescription || activePost.excerpt
      : 'Cập nhật tin tức đêm nhạc đặc biệt, minishow ca sĩ khách mời, kinh nghiệm chọn ghế 2D/3D 869 chỗ và cẩm nang ẩm thực – lưu trú tại Mơ Màng Show Tam Đảo.';
    const metaImage = activePost
      ? toAbsoluteUrl(activePost.coverImage)
      : `${SITE_ORIGIN}/landing-v30/og-cover.jpg?v=1`;

    document.title = metaTitle;
    setCanonicalLink(canonical);
    setMetaTag('name', 'description', metaDesc);
    if (activePost?.seoKeywords?.length) {
      setMetaTag('name', 'keywords', activePost.seoKeywords.join(', '));
    }
    setMetaTag('property', 'og:type', activePost ? 'article' : 'website');
    setMetaTag('property', 'og:title', metaTitle);
    setMetaTag('property', 'og:description', metaDesc);
    setMetaTag('property', 'og:url', canonical);
    setMetaTag('property', 'og:image', metaImage);
    setMetaTag('name', 'twitter:title', metaTitle);
    setMetaTag('name', 'twitter:description', metaDesc);
    setMetaTag('name', 'twitter:image', metaImage);

    // Structured data JSON-LD for Google Rich Results
    const scriptId = 'mmv30-blog-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }

    const ldJson = activePost
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'BlogPosting',
              headline: activePost.seoTitle || activePost.title,
              description: metaDesc,
              image: [metaImage],
              datePublished: activePost.publishedAt,
              dateModified: activePost.updatedAt || activePost.publishedAt,
              author: {
                '@type': 'Organization',
                name: activePost.authorName || 'Mơ Màng Show Tam Đảo',
              },
              publisher: {
                '@type': 'Organization',
                name: 'Mơ Màng Show Tam Đảo',
                logo: {
                  '@type': 'ImageObject',
                  url: `${SITE_ORIGIN}/landing-v29/logo.webp`,
                },
              },
              mainEntityOfPage: {
                '@type': 'WebPage',
                '@id': canonical,
              },
              keywords: (activePost.seoKeywords || activePost.tags).join(', '),
              articleSection: activePost.category,
              inLanguage: 'vi-VN',
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: SITE_ORIGIN },
                { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog` },
                { '@type': 'ListItem', position: 3, name: activePost.title, item: canonical },
              ],
            },
          ],
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'Blog',
          name: 'Tạp chí & Blog Mơ Màng Show Tam Đảo',
          description: metaDesc,
          url: `${SITE_ORIGIN}/blog`,
          inLanguage: 'vi-VN',
          blogPost: publishedPosts.slice(0, 10).map((p) => ({
            '@type': 'BlogPosting',
            headline: p.title,
            url: `${SITE_ORIGIN}/blog/${p.slug}`,
            datePublished: p.publishedAt,
            image: toAbsoluteUrl(p.coverImage),
          })),
        };

    scriptEl.textContent = JSON.stringify(ldJson);

    return () => {
      document.title = prevTitle;
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [activePost, publishedPosts]);

  // Index filtering
  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedPosts.filter((p) => {
      if (selectedCategory !== 'Tất cả' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [publishedPosts, selectedCategory, searchQuery]);

  const showSpotlight = selectedCategory === 'Tất cả' && !searchQuery.trim() && filteredPosts.length > 0;
  const spotlightPost = useMemo(() => {
    if (!showSpotlight) return null;
    return filteredPosts.find((p) => p.featured) || filteredPosts[0] || null;
  }, [showSpotlight, filteredPosts]);

  const gridPosts = useMemo(() => {
    if (!spotlightPost) return filteredPosts;
    return filteredPosts.filter((p) => p.id !== spotlightPost.id);
  }, [filteredPosts, spotlightPost]);

  const parsedArticle = useMemo(() => {
    if (!activePost) return { blocks: [], headings: [] };
    return parseEditorialMarkdown(activePost.content);
  }, [activePost]);

  const linkedShowItem = useMemo(() => {
    if (!activePost?.linkedShowSlug) return null;
    const needle = activePost.linkedShowSlug.trim().toLowerCase();
    return (
      allItems.find(
        (item) =>
          item.slug.toLowerCase() === needle || item.id.toLowerCase() === needle,
      ) || null
    );
  }, [activePost, allItems]);

  const relatedPosts = useMemo(() => {
    if (!activePost) return [];
    return publishedPosts
      .filter((p) => p.id !== activePost.id)
      .sort((a, b) => {
        const aSame = a.category === activePost.category ? 1 : 0;
        const bSame = b.category === activePost.category ? 1 : 0;
        return bSame - aSame;
      })
      .slice(0, 3);
  }, [activePost, publishedPosts]);

  const handleInternalLink = (href: string) => {
    const clean = href.replace(/\/+$/, '') || '/';
    if (clean === '/lich-dien') {
      onOpenSchedule();
      return;
    }
    if (clean === '/chinh-sach' && onOpenPolicy) {
      onOpenPolicy();
      return;
    }
    if (clean === '/quy-dinh-tham-gia-show' && onOpenRules) {
      onOpenRules();
      return;
    }
    if (clean === '/blog') {
      onNavigateBlog(null);
      return;
    }
    if (clean.startsWith('/blog/')) {
      onNavigateBlog(clean.slice(6));
      return;
    }
    const matchedShow = allItems.find((s) => `/${s.slug}` === clean);
    if (matchedShow) {
      onSelectShow(matchedShow.raw);
      return;
    }
    onBackHome();
  };

  const handleCopyShareUrl = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFacebookShare = () => {
    if (typeof window === 'undefined') return;
    const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer,width=640,height=520');
  };

  const categoryCount = (cat: BlogCategory) =>
    publishedPosts.filter((p) => p.category === cat).length;

  return (
    <div className="mmv30 mmv30-blog-page">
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

          <nav className="mmv30-nav-links" aria-label="Điều hướng Blog">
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
              Lịch diễn
            </a>
            <a
              href="/blog"
              aria-current="location"
              onClick={(e) => {
                e.preventDefault();
                onNavigateBlog(null);
              }}
            >
              Blog
            </a>
            {onOpenPolicy && (
              <a
                href="/chinh-sach"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPolicy();
                }}
              >
                Chính sách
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
            <a
              href="/lich-dien"
              className="mmv30-btn mmv30-btn-ivory mmv30-header-cta"
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(false);
                onOpenSchedule();
              }}
            >
              Đặt chỗ
            </a>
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

        {/* Reading progress ribbon when reading a single article */}
        {activePost && (
          <div className="mmv30-blog-progress" aria-hidden="true">
            <span style={{ width: `${readProgress}%` }} />
          </div>
        )}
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
            Trang chủ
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
          <a
            href="/blog"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              onNavigateBlog(null);
            }}
          >
            Blog &amp; Tạp chí
          </a>
          {onOpenPolicy && (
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
          <button
            type="button"
            className="mmv30-btn mmv30-btn-ivory"
            style={{ marginTop: 18, width: '100%' }}
            onClick={() => {
              setMenuOpen(false);
              onOpenSchedule();
            }}
          >
            Chọn show &amp; đặt ghế →
          </button>
        </nav>
      </div>

      {/* =====================================================================
          MODE A: ARTICLE READER (`/blog/:slug`)
          ===================================================================== */}
      {activeSlug ? (
        activePost ? (
          <main className="mmv30-blog-main is-reader">
            <div className="mmv30-blog-shell">
              {/* Breadcrumb + Back bar */}
              <div className="mmv30-blog-crumb-bar">
                <button
                  type="button"
                  className="mmv30-blog-back"
                  onClick={() => onNavigateBlog(null)}
                >
                  <ArrowLeft size={15} />
                  <span>Tất cả bài viết</span>
                </button>
                <nav className="mmv30-blog-crumbs" aria-label="Breadcrumb">
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      onBackHome();
                    }}
                  >
                    Trang chủ
                  </a>
                  <span>/</span>
                  <a
                    href="/blog"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigateBlog(null);
                    }}
                  >
                    Blog
                  </a>
                  <span>/</span>
                  <span>{activePost.category}</span>
                </nav>
              </div>

              {/* Editorial Article Masthead */}
              <header className="mmv30-article-head">
                <div className="mmv30-article-meta-top">
                  <span className="mmv30-blog-cat-pill">{activePost.category}</span>
                  <span className="mmv30-blog-meta-dot">
                    <Calendar size={13} /> {formatViDate(activePost.publishedAt)}
                  </span>
                  <span className="mmv30-blog-meta-dot">
                    <Clock size={13} /> {activePost.readingMinutes} phút đọc
                  </span>
                </div>

                <h1>{activePost.title}</h1>
                <p className="mmv30-article-lead">{activePost.excerpt}</p>

                <div className="mmv30-article-author-row">
                  <div className="mmv30-article-author">
                    <span className="mmv30-article-avatar" aria-hidden="true">
                      MM
                    </span>
                    <div>
                      <strong>{activePost.authorName}</strong>
                      <span>{activePost.authorRole || 'Mơ Màng Show Tam Đảo'}</span>
                    </div>
                  </div>

                  <div className="mmv30-article-share">
                    <button
                      type="button"
                      className="mmv30-blog-share-btn"
                      onClick={handleCopyShareUrl}
                    >
                      {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                      <span>{copiedLink ? 'Đã sao chép' : 'Sao chép link'}</span>
                    </button>
                    <button
                      type="button"
                      className="mmv30-blog-share-btn"
                      onClick={handleFacebookShare}
                    >
                      <Share2 size={14} />
                      <span>Chia sẻ</span>
                    </button>
                  </div>
                </div>
              </header>

              {/* Full-Width Cinema Cover */}
              <figure className="mmv30-article-cover">
                <img src={activePost.coverImage} alt={activePost.title} decoding="async" />
                {activePost.coverCaption && <figcaption>{activePost.coverCaption}</figcaption>}
              </figure>

              {/* 2-Column Reading Grid: Editorial Prose + Sticky TOC & Live Ticket Card */}
              <div className="mmv30-article-layout">
                <article className="mmv30-article-prose">
                  {parsedArticle.blocks.map((block, idx) => {
                    if (block.type === 'h2') {
                      return (
                        <h2 key={idx} id={block.id}>
                          {block.text}
                        </h2>
                      );
                    }
                    if (block.type === 'h3') {
                      return <h3 key={idx}>{block.text}</h3>;
                    }
                    if (block.type === 'image' && block.src) {
                      return (
                        <figure key={idx} className="mmv30-prose-figure">
                          <img src={block.src} alt={block.alt || activePost.title} loading="lazy" />
                          {block.alt && <figcaption>{block.alt}</figcaption>}
                        </figure>
                      );
                    }
                    if (block.type === 'quote' && block.text) {
                      return (
                        <blockquote key={idx} className="mmv30-prose-quote">
                          {renderInlineRichText(block.text, handleInternalLink)}
                        </blockquote>
                      );
                    }
                    if (block.type === 'tip' && block.text) {
                      return (
                        <div key={idx} className="mmv30-prose-callout">
                          <div className="mmv30-prose-callout-head">
                            <Sparkles size={14} />
                            <span>GỢI Ý TỪ MƠ MÀNG SHOW</span>
                          </div>
                          <div className="mmv30-prose-callout-body">
                            {block.text.split('\n').map((l, li) => (
                              <p key={li}>
                                {renderInlineRichText(l.replace(/^[-*•]\s*/, '• '), handleInternalLink)}
                              </p>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    if (block.type === 'ul' && block.items) {
                      return (
                        <ul key={idx}>
                          {block.items.map((item, ii) => (
                            <li key={ii}>{renderInlineRichText(item, handleInternalLink)}</li>
                          ))}
                        </ul>
                      );
                    }
                    if (block.type === 'ol' && block.items) {
                      return (
                        <ol key={idx}>
                          {block.items.map((item, ii) => (
                            <li key={ii}>{renderInlineRichText(item, handleInternalLink)}</li>
                          ))}
                        </ol>
                      );
                    }
                    if (block.type === 'p' && block.text) {
                      return (
                        <p key={idx}>{renderInlineRichText(block.text, handleInternalLink)}</p>
                      );
                    }
                    return null;
                  })}

                  {/* EMBEDDED LIVE SHOW TICKET CARD (When article is linked to a show!) */}
                  {linkedShowItem && (
                    <div className="mmv30-blog-ticket-embed">
                      <img
                        src={linkedShowItem.posterUrl}
                        alt={`Poster ${linkedShowItem.titleClean}`}
                        className="mmv30-blog-ticket-poster"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fb) return;
                          img.dataset.fb = '1';
                          img.src = linkedShowItem.fallbackPosterUrl;
                        }}
                      />
                      <div className="mmv30-blog-ticket-info">
                        <span className="mmv30-blog-ticket-eyebrow">
                          ĐÊM NHẠC ĐANG MỞ BÁN VÉ TRỰC TUYẾN
                        </span>
                        <h3>{linkedShowItem.titleClean}</h3>
                        <p>
                          {linkedShowItem.weekdayShort}, {linkedShowItem.dayMonthShort} ·{' '}
                          {linkedShowItem.startTime} · Giá từ{' '}
                          <strong>{linkedShowItem.minPriceLabel}</strong> (đã gồm 01 đồ uống)
                        </p>
                        <div className="mmv30-blog-ticket-actions">
                          <a
                            href={`/${encodeURIComponent(linkedShowItem.slug)}`}
                            className="mmv30-btn mmv30-btn-ivory"
                            onClick={(e) => {
                              e.preventDefault();
                              onSelectShow(linkedShowItem.raw);
                            }}
                          >
                            Chọn ghế 2D / 3D ngay →
                          </a>
                          <a
                            href="/lich-dien"
                            className="mmv30-btn mmv30-btn-glass"
                            onClick={(e) => {
                              e.preventDefault();
                              onOpenSchedule();
                            }}
                          >
                            Xem toàn bộ lịch diễn
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tags & Bottom Navigation */}
                  {activePost.tags.length > 0 && (
                    <div className="mmv30-article-tags">
                      <Tag size={14} />
                      {activePost.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className="mmv30-blog-tag"
                          onClick={() => {
                            setSearchQuery(tag);
                            setSelectedCategory('Tất cả');
                            onNavigateBlog(null);
                          }}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </article>

                {/* STICKY RIGHT SIDEBAR */}
                <aside className="mmv30-article-aside">
                  {parsedArticle.headings.length > 0 && (
                    <div className="mmv30-aside-card">
                      <h4>MỤC LỤC BÀI VIẾT</h4>
                      <ol className="mmv30-aside-toc">
                        {parsedArticle.headings.map((h) => (
                          <li key={h.id}>
                            <a
                              href={`#${h.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                document.getElementById(h.id)?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                              }}
                            >
                              {h.text}
                            </a>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Next upcoming special shows mini widget */}
                  {specialShows.length > 0 && (
                    <div className="mmv30-aside-card">
                      <h4>SHOW ĐẶC BIỆT SẮP DIỄN</h4>
                      <div className="mmv30-aside-shows">
                        {specialShows.slice(0, 3).map((item) => (
                          <a
                            key={item.id}
                            href={`/${encodeURIComponent(item.slug)}`}
                            className="mmv30-aside-show-row"
                            onClick={(e) => {
                              e.preventDefault();
                              onSelectShow(item.raw);
                            }}
                          >
                            <img
                              src={item.posterUrl}
                              alt=""
                              loading="lazy"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.dataset.fb) return;
                                img.dataset.fb = '1';
                                img.src = item.fallbackPosterUrl;
                              }}
                            />
                            <div>
                              <small>
                                {item.dayMonthShort} · {item.weekdayShort}
                              </small>
                              <strong>{item.titleClean}</strong>
                              <span>từ {item.minPriceLabel}</span>
                            </div>
                          </a>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="mmv30-btn mmv30-btn-ivory"
                        style={{ width: '100%', marginTop: 14, padding: '11px 16px', fontSize: 13 }}
                        onClick={onOpenSchedule}
                      >
                        Xem tất cả lịch diễn →
                      </button>
                    </div>
                  )}

                  <div className="mmv30-aside-card is-highlight">
                    <h4>ĐẶT PHÒNG &amp; BÀN NƯỚNG</h4>
                    <p>
                      Cần giữ bàn Tiệm Nướng Mơ Màng hoặc đặt phòng Mơ Màng House hưởng ưu đãi vé
                      show?
                    </p>
                    <a href="tel:0963310889" className="mmv30-aside-phone">
                      Hotline / Zalo: 0963 310 889
                    </a>
                  </div>
                </aside>
              </div>

              {/* RELATED STORIES */}
              {relatedPosts.length > 0 && (
                <section className="mmv30-blog-related" aria-label="Bài viết liên quan">
                  <div className="mmv30-blog-section-head">
                    <div>
                      <p className="mmv30-kicker-accent">ĐỌC TIẾP</p>
                      <h2>Bài viết liên quan</h2>
                    </div>
                    <button
                      type="button"
                      className="mmv30-text-link"
                      onClick={() => onNavigateBlog(null)}
                    >
                      Tất cả bài viết →
                    </button>
                  </div>

                  <div className="mmv30-blog-grid">
                    {relatedPosts.map((post) => (
                      <article
                        key={post.id}
                        className="mmv30-blog-card"
                        onClick={() => onNavigateBlog(post.slug)}
                      >
                        <a
                          href={`/blog/${encodeURIComponent(post.slug)}`}
                          className="mmv30-blog-card-media"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onNavigateBlog(post.slug);
                          }}
                        >
                          <img src={post.coverImage} alt={post.title} loading="lazy" />
                        </a>
                        <div className="mmv30-blog-card-body">
                          <div className="mmv30-blog-card-meta">
                            <span className="mmv30-blog-cat-pill">{post.category}</span>
                            <span>{formatViDate(post.publishedAt)}</span>
                          </div>
                          <h3>
                            <a
                              href={`/blog/${encodeURIComponent(post.slug)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onNavigateBlog(post.slug);
                              }}
                            >
                              {post.title}
                            </a>
                          </h3>
                          <p>{post.excerpt}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </main>
        ) : (
          /* Slug not found */
          <main className="mmv30-blog-main">
            <div className="mmv30-blog-shell" style={{ textAlign: 'center', padding: '64px 0' }}>
              <p className="mmv30-kicker-accent">KHÔNG TÌM THẤY BÀI VIẾT</p>
              <h1 style={{ fontFamily: 'var(--v30-serif)', fontSize: 'clamp(32px, 5vw, 52px)', fontWeight: 400, margin: '0 0 16px' }}>
                Bài viết này hiện không tồn tại hoặc đã được gỡ.
              </h1>
              <button
                type="button"
                className="mmv30-btn mmv30-btn-ivory"
                onClick={() => onNavigateBlog(null)}
              >
                ← Quay về trang Blog Mơ Màng Show
              </button>
            </div>
          </main>
        )
      ) : (
        /* =====================================================================
           MODE B: MODERN EDITORIAL BLOG INDEX (`/blog`)
           ===================================================================== */
        <main className="mmv30-blog-main">
          <div className="mmv30-blog-shell">
            {/* Editorial Magazine Hero */}
            <header className="mmv30-blog-hero">
              <div className="mmv30-blog-hero-copy">
                <p className="mmv30-kicker-accent">TẠP CHÍ MƠ MÀNG · TAM ĐẢO</p>
                <h1>Chuyện của mây &amp; những đêm nhạc.</h1>
                <p className="mmv30-blog-hero-sub">
                  Góc giới thiệu các đêm minishow đặc biệt, cẩm nang chọn ghế 2D/3D trên sơ đồ 869
                  chỗ và cảm hứng nghỉ dưỡng giữa rừng thông Tam Đảo.
                </p>
              </div>
              <button
                type="button"
                className="mmv30-blog-studio-trigger"
                onClick={() => setStudioOpen(true)}
              >
                <PenSquare size={15} />
                <span>Viết bài · Quản trị Blog</span>
              </button>
            </header>

            {/* Category Filter Pills + Instant Search */}
            <div className="mmv30-blog-toolbar">
              <div className="mmv30-blog-cats" role="tablist" aria-label="Chuyên mục Blog">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'Tất cả'}
                  className={`mmv30-pill${selectedCategory === 'Tất cả' ? ' is-active' : ''}`}
                  onClick={() => setSelectedCategory('Tất cả')}
                >
                  Tất cả ({publishedPosts.length})
                </button>
                {BLOG_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat}
                    className={`mmv30-pill${selectedCategory === cat ? ' is-active' : ''}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat} ({categoryCount(cat)})
                  </button>
                ))}
              </div>

              <label className="mmv30-blog-search">
                <Search size={15} />
                <input
                  type="search"
                  placeholder="Tìm ca sĩ, show diễn, kinh nghiệm..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>
            </div>

            {/* FEATURED SPOTLIGHT ARTICLE (Magazine 2-Col Feature Card) */}
            {spotlightPost && (
              <article
                className="mmv30-blog-spotlight"
                onClick={() => onNavigateBlog(spotlightPost.slug)}
              >
                <a
                  href={`/blog/${encodeURIComponent(spotlightPost.slug)}`}
                  className="mmv30-blog-spot-media"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onNavigateBlog(spotlightPost.slug);
                  }}
                >
                  <img
                    src={spotlightPost.coverImage}
                    alt={spotlightPost.title}
                    decoding="async"
                  />
                  <span className="mmv30-blog-spot-badge">
                    <Sparkles size={12} /> BÀI VIẾT NỔI BẬT
                  </span>
                </a>

                <div className="mmv30-blog-spot-body">
                  <div className="mmv30-blog-card-meta">
                    <span className="mmv30-blog-cat-pill">{spotlightPost.category}</span>
                    <span>
                      <Calendar size={12} /> {formatViDate(spotlightPost.publishedAt)}
                    </span>
                    <span>
                      <Clock size={12} /> {spotlightPost.readingMinutes} phút đọc
                    </span>
                  </div>

                  <h2>
                    <a
                      href={`/blog/${encodeURIComponent(spotlightPost.slug)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onNavigateBlog(spotlightPost.slug);
                      }}
                    >
                      {spotlightPost.title}
                    </a>
                  </h2>
                  <p>{spotlightPost.excerpt}</p>

                  {spotlightPost.tags.length > 0 && (
                    <div className="mmv30-blog-spot-tags">
                      {spotlightPost.tags.slice(0, 4).map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                    </div>
                  )}

                  <div className="mmv30-blog-spot-foot">
                    <span className="mmv30-blog-readmore">
                      Đọc trọn bài viết <ArrowRight size={15} />
                    </span>
                  </div>
                </div>
              </article>
            )}

            {/* 3-COLUMN EDITORIAL ARTICLES GRID */}
            {gridPosts.length > 0 ? (
              <div className="mmv30-blog-grid">
                {gridPosts.map((post) => (
                  <article
                    key={post.id}
                    className="mmv30-blog-card"
                    onClick={() => onNavigateBlog(post.slug)}
                  >
                    <a
                      href={`/blog/${encodeURIComponent(post.slug)}`}
                      className="mmv30-blog-card-media"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onNavigateBlog(post.slug);
                      }}
                    >
                      <img src={post.coverImage} alt={post.title} loading="lazy" />
                      {post.linkedShowSlug && (
                        <span className="mmv30-blog-has-show">Có link đặt vé</span>
                      )}
                    </a>

                    <div className="mmv30-blog-card-body">
                      <div className="mmv30-blog-card-meta">
                        <span className="mmv30-blog-cat-pill">{post.category}</span>
                        <span>{formatViDate(post.publishedAt)}</span>
                        <span>· {post.readingMinutes} phút</span>
                      </div>

                      <h3>
                        <a
                          href={`/blog/${encodeURIComponent(post.slug)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onNavigateBlog(post.slug);
                          }}
                        >
                          {post.title}
                        </a>
                      </h3>
                      <p>{post.excerpt}</p>

                      <div className="mmv30-blog-card-foot">
                        <span className="mmv30-blog-author-mini">{post.authorName}</span>
                        <span className="mmv30-blog-readmore-sm">
                          Đọc tiếp <ArrowRight size={13} />
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : !spotlightPost ? (
              <div className="mmv30-shows-empty" style={{ marginTop: 24 }}>
                <p style={{ margin: '0 0 16px', color: 'rgba(232,237,255,0.78)' }}>
                  Không tìm thấy bài viết phù hợp với từ khóa “{searchQuery}”.
                </p>
                <button
                  type="button"
                  className="mmv30-btn mmv30-btn-ivory"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('Tất cả');
                  }}
                >
                  Xem tất cả bài viết
                </button>
              </div>
            ) : null}

            {/* LIVE SHOWS CONVERSION BANNER */}
            {specialShows.length > 0 && (
              <section className="mmv30-blog-shows-strip" aria-label="Show diễn sắp mở bán">
                <div className="mmv30-blog-section-head">
                  <div>
                    <p className="mmv30-kicker-accent">ĐẶT CHỖ TRỰC TUYẾN 2D &amp; 3D</p>
                    <h2>Đêm nhạc đặc biệt sắp diễn ra</h2>
                  </div>
                  <a
                    href="/lich-dien"
                    className="mmv30-text-link"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenSchedule();
                    }}
                  >
                    Xem toàn bộ lịch diễn →
                  </a>
                </div>

                <div className="mmv30-blog-shows-grid">
                  {specialShows.slice(0, 4).map((item) => (
                    <a
                      key={item.id}
                      href={`/${encodeURIComponent(item.slug)}`}
                      className="mmv30-blog-show-mini"
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectShow(item.raw);
                      }}
                    >
                      <img
                        src={item.posterUrl}
                        alt={item.titleClean}
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fb) return;
                          img.dataset.fb = '1';
                          img.src = item.fallbackPosterUrl;
                        }}
                      />
                      <div>
                        <small>
                          {item.dayMonthShort} · {item.weekdayShort}
                        </small>
                        <strong>{item.titleClean}</strong>
                        <span>từ {item.minPriceLabel} · Chọn ghế →</span>
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
        </main>
      )}

      {/* UNIFIED EDITORIAL FOOTER (1:1 Synced with Homepage) */}
      <footer className="mmv30-footer">
        <div className="mmv30-shell">
          <div className="mmv30-ft-grid">
            <div className="mmv30-ft-col-brand">
              <a
                href="/"
                className="mmv30-ft-brand-lockup"
                aria-label="Mơ Màng Show Tam Đảo"
                onClick={(e) => {
                  e.preventDefault();
                  onBackHome();
                }}
              >
                <img
                  src="/landing-v30/momang-script-white.webp?v=3"
                  alt="Mơ Màng Show"
                  className="mmv30-ft-brand-script"
                  loading="lazy"
                />
                <span className="mmv30-ft-brand-tag">TAM ĐẢO · PHÚ THỌ</span>
              </a>
              <p className="mmv30-ft-desc">
                Sân khấu âm nhạc ngoài trời giữa biển mây Tam Đảo — nơi âm nhạc live, Tiệm Nướng
                than hồng và Mơ Màng House hòa làm một đêm trọn vẹn.
              </p>
              <div className="mmv30-ft-quick-links">
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="mmv30-ft-chip">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  Google Maps
                </a>
                <a href="tel:0963310889" className="mmv30-ft-chip">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                  0963 310 889
                </a>
              </div>
              <MomangSocialLinks />
            </div>

            <div className="mmv30-ft-col mmv30-ft-col-nav">
              <h3>Khám phá</h3>
              <ul className="mmv30-ft-nav">
                <li>
                  <a href="/" onClick={(e) => { e.preventDefault(); onBackHome(); }}>
                    Trang chủ
                  </a>
                </li>
                <li>
                  <a href="/lich-dien" onClick={(e) => { e.preventDefault(); onOpenSchedule(); }}>
                    Toàn bộ lịch diễn
                  </a>
                </li>
                <li>
                  <a href="/blog" onClick={(e) => { e.preventDefault(); onNavigateBlog(null); }}>
                    Blog &amp; Tạp chí
                  </a>
                </li>
                {onOpenPolicy && (
                  <li>
                    <a href="/chinh-sach" onClick={(e) => { e.preventDefault(); onOpenPolicy(); }}>
                      Điều khoản và chính sách
                    </a>
                  </li>
                )}
                {onOpenRules && (
                  <li>
                    <a href="/quy-dinh-tham-gia-show" onClick={(e) => { e.preventDefault(); onOpenRules(); }}>
                      Quy định tham gia show
                    </a>
                  </li>
                )}
                <li>
                  <a href="/?view=my-tickets" onClick={(e) => { e.preventDefault(); onOpenMyTickets(); }}>
                    Tra cứu vé của tôi
                  </a>
                </li>
                {onOpenSellerPortal && (
                  <li>
                    <a href="/?seller=1" onClick={(e) => { e.preventDefault(); onOpenSellerPortal(); }}>
                      Cổng Sale / CTV &amp; Đại lý
                    </a>
                  </li>
                )}
              </ul>
            </div>

            <div className="mmv30-ft-col mmv30-ft-col-hours">
              <h3>Giờ đón khách</h3>
              <dl className="mmv30-ft-hours">
                <div>
                  <dt>Mở cổng ngắm hoàng hôn</dt>
                  <dd>15:00 – 23:00</dd>
                </div>
                <div>
                  <dt>Tiệm Nướng Mơ Màng</dt>
                  <dd>17:00 – 22:30</dd>
                </div>
                <div>
                  <dt>Đêm nhạc Live mỗi tối</dt>
                  <dd>20:00 – 22:30</dd>
                </div>
                <div>
                  <dt>Mơ Màng House</dt>
                  <dd>Từ 14:00</dd>
                </div>
              </dl>
              <p className="mmv30-ft-address">
                Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ · Cách Hà Nội khoảng 1 giờ 30 phút di chuyển.
              </p>
            </div>

            <div className="mmv30-ft-support-card">
              <span className="mmv30-ft-support-kicker">ĐẶT VÉ · TIỆM NƯỚNG · LƯU TRÚ</span>
              <a href="tel:0963310889" className="mmv30-ft-hotline">
                0963 310 889
              </a>
              <p className="mmv30-ft-support-row">
                Hỗ trợ đặt chỗ show, bàn Tiệm Nướng &amp; Mơ Màng House
              </p>
              <div className="mmv30-ft-divider" aria-hidden="true" />
              <p className="mmv30-ft-trust-note">
                Email biên tập &amp; truyền thông: <strong>momangshow@gmail.com</strong>
              </p>
              <button
                type="button"
                className="mmv30-ft-ticket-btn"
                onClick={() => setStudioOpen(true)}
              >
                Quản trị viết bài Blog →
              </button>
            </div>
          </div>

          <div className="mmv30-footer-bottom">
            <div className="mmv30-ft-legal-left">
              <span>© 2026 Mơ Màng Coffee &amp; Show · Tam Đảo, Phú Thọ</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <a
                href="/blog"
                className="mmv30-back-top"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateBlog(null);
                }}
              >
                Blog
              </a>
              {onOpenPolicy && (
                <a
                  href="/chinh-sach"
                  className="mmv30-back-top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPolicy();
                  }}
                >
                  Điều khoản &amp; Chính sách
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
              <button type="button" className="mmv30-back-top" onClick={onBackHome}>
                ← Trang chủ
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* BUILT-IN BLOG WRITER STUDIO CMS MODAL */}
      {studioOpen && (
        <Suspense fallback={null}>
          <MomangBlogStudioModal
            posts={posts}
            shows={shows}
            initialEditPostId={activePost?.id || null}
            onClose={() => setStudioOpen(false)}
            onPostsSaved={(nextPosts) => setPosts(nextPosts)}
          />
        </Suspense>
      )}
    </div>
  );
}
