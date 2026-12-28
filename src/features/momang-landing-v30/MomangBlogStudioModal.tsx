import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  FilePlus2,
  ImagePlus,
  LogOut,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  blogStudioLogin,
  getSavedBlogStudioSession,
  saveBlogPostsToCms,
  saveBlogStudioSession,
  uploadBlogImageToCms,
  type BlogStudioSession,
} from '@/services/blogApi';
import type { ShowEvent } from '@/types/venue';
import {
  BLOG_CATEGORIES,
  estimateReadingMinutes,
  slugifyVietnamese,
  type BlogCategory,
  type BlogPost,
} from './blogSeedData';

export interface MomangBlogStudioModalProps {
  posts: BlogPost[];
  shows: ShowEvent[];
  initialEditPostId?: string | null;
  onClose: () => void;
  onPostsSaved: (nextPosts: BlogPost[]) => void;
}

function createBlankPost(authorName: string): BlogPost {
  const id = `post-${Date.now().toString(36)}`;
  return {
    id,
    slug: '',
    title: '',
    excerpt: '',
    category: 'Giới thiệu Show',
    tags: ['Mơ Màng Show', 'Tam Đảo'],
    coverImage: '/images/official/gallery-08-glass-canopy.webp',
    coverCaption: '',
    authorName: authorName || 'Ban Biên Tập Mơ Màng',
    authorRole: 'Biên tập Nội dung',
    publishedAt: new Date().toISOString(),
    readingMinutes: 4,
    featured: false,
    status: 'draft',
    linkedShowSlug: '',
    seoTitle: '',
    seoDescription: '',
    seoKeywords: ['Mơ Màng Show Tam Đảo'],
    content: `## 1. Giới thiệu đêm nhạc\n\nViết đoạn mở đầu giàu cảm xúc về nghệ sĩ, không gian sân khấu ngoài trời giữa rừng thông Tam Đảo và lý do khán giả không nên bỏ lỡ...\n\n> “Một câu trích dẫn ấn tượng giúp bài viết có nhịp thở như tạp chí.”\n\n## 2. Gợi ý chọn ghế & trải nghiệm trọn vẹn\n\n- **Hạng VVIP & VIP:** Tầm nhìn trực diện sân khấu.\n- **Tiệm Nướng & Mơ Màng House:** Dùng bữa tối trước giờ diễn và nghỉ ngơi ngay gần sân khấu.\n\n> [!TIP] Mẹo đặt vé: Khán giả có thể chuyển sang chế độ **Xem Sơ Đồ 3D** trên momangshow.vn để ngồi thử từng vị trí trước khi thanh toán.\n`,
  };
}

export function MomangBlogStudioModal({
  posts,
  shows,
  initialEditPostId,
  onClose,
  onPostsSaved,
}: MomangBlogStudioModalProps) {
  const [session, setSession] = useState<BlogStudioSession | null>(() => getSavedBlogStudioSession());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [draftPosts, setDraftPosts] = useState<BlogPost[]>(() => [...posts]);
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialEditPostId && posts.some((p) => p.id === initialEditPostId)) {
      return initialEditPostId;
    }
    return posts[0]?.id || '';
  });
  const [listQuery, setListQuery] = useState('');
  const [editorTab, setEditorTab] = useState<'write' | 'seo' | 'preview'>('write');
  const [autoSlugLocked, setAutoSlugLocked] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

  const currentPost = useMemo(
    () => draftPosts.find((p) => p.id === selectedId) || draftPosts[0] || null,
    [draftPosts, selectedId],
  );

  const filteredList = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return draftPosts;
    return draftPosts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [draftPosts, listQuery]);

  const sortedShows = useMemo(
    () =>
      [...shows].sort(
        (a, b) =>
          new Date(a.showDate || '').getTime() - new Date(b.showDate || '').getTime(),
      ),
    [shows],
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Vui lòng nhập email và mật khẩu quản trị.');
      return;
    }
    setLoginLoading(true);
    setLoginError('');
    const res = await blogStudioLogin(loginEmail, loginPassword);
    setLoginLoading(false);
    if (!res.ok || !res.session) {
      setLoginError(res.message || 'Đăng nhập không thành công.');
      return;
    }
    setSession(res.session);
    setLoginPassword('');
  };

  const handleLogout = () => {
    saveBlogStudioSession(null);
    setSession(null);
  };

  const updateCurrent = (patch: Partial<BlogPost>) => {
    if (!currentPost) return;
    setDraftPosts((prev) =>
      prev.map((p) => {
        if (p.id !== currentPost.id) return p;
        const merged: BlogPost = {
          ...p,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        if (typeof patch.content === 'string') {
          merged.readingMinutes = estimateReadingMinutes(patch.content);
        }
        return merged;
      }),
    );
  };

  const handleCreateNew = () => {
    const fresh = createBlankPost(session?.fullName || 'Ban Biên Tập Mơ Màng');
    setDraftPosts((prev) => [fresh, ...prev]);
    setSelectedId(fresh.id);
    setAutoSlugLocked(false);
    setEditorTab('write');
    setFeedback(null);
  };

  const handleDeleteCurrent = () => {
    if (!currentPost) return;
    if (draftPosts.length <= 1) {
      setFeedback({ type: 'err', text: 'Cần giữ lại ít nhất 1 bài viết trên Blog.' });
      return;
    }
    const ok = window.confirm(`Xóa bài viết "${currentPost.title || 'Chưa đặt tiêu đề'}"?`);
    if (!ok) return;
    const remaining = draftPosts.filter((p) => p.id !== currentPost.id);
    setDraftPosts(remaining);
    setSelectedId(remaining[0]?.id || '');
    setFeedback({ type: 'ok', text: 'Đã xóa khỏi danh sách nháp. Nhấn "Lưu & Xuất bản" để cập nhật lên web.' });
  };

  const handleToggleFeatured = (postId: string) => {
    setDraftPosts((prev) =>
      prev.map((p) => ({
        ...p,
        featured: p.id === postId ? !p.featured : false,
      })),
    );
  };

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    if (!currentPost) return;
    const el = textareaRef.current;
    if (!el) {
      updateCurrent({ content: `${currentPost.content}\n${before}${placeholder}${after}` });
      return;
    }
    const start = el.selectionStart ?? currentPost.content.length;
    const end = el.selectionEnd ?? currentPost.content.length;
    const selected = currentPost.content.slice(start, end) || placeholder;
    const next =
      currentPost.content.slice(0, start) + before + selected + after + currentPost.content.slice(end);
    updateCurrent({ content: next });
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !session) return;
    setUploadingCover(true);
    setFeedback(null);
    const res = await uploadBlogImageToCms(session.accessToken, file);
    setUploadingCover(false);
    if (!res.ok || !res.url) {
      setFeedback({ type: 'err', text: res.message || 'Tải ảnh bìa thất bại.' });
      return;
    }
    updateCurrent({ coverImage: res.url });
    setFeedback({ type: 'ok', text: 'Đã tải ảnh bìa HD lên máy chủ thành công!' });
  };

  const handleInlineUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !session) return;
    setUploadingInline(true);
    setFeedback(null);
    const res = await uploadBlogImageToCms(session.accessToken, file);
    setUploadingInline(false);
    if (!res.ok || !res.url) {
      setFeedback({ type: 'err', text: res.message || 'Tải ảnh minh họa thất bại.' });
      return;
    }
    insertSnippet(`\n\n![Chú thích ảnh tại Mơ Màng Show Tam Đảo](${res.url})\n\n`);
    setFeedback({ type: 'ok', text: 'Đã chèn ảnh vào nội dung bài viết!' });
  };

  const handleSaveAll = async () => {
    if (!session) return;
    const sanitized: BlogPost[] = [];
    const usedSlugs = new Set<string>();

    for (const p of draftPosts) {
      const title = p.title.trim();
      if (!title) {
        setFeedback({ type: 'err', text: 'Có bài viết chưa nhập Tiêu đề. Vui lòng kiểm tra trước khi lưu.' });
        return;
      }
      let slug = slugifyVietnamese(p.slug || title);
      if (!slug) slug = `bai-viet-${Date.now().toString(36)}`;
      let candidate = slug;
      let suffix = 2;
      while (usedSlugs.has(candidate)) {
        candidate = `${slug}-${suffix++}`;
      }
      usedSlugs.add(candidate);
      sanitized.push({
        ...p,
        title,
        slug: candidate,
        excerpt:
          p.excerpt.trim() ||
          p.content.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/[#>*_`[\]()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 190),
        readingMinutes: estimateReadingMinutes(p.content),
      });
    }

    setSaving(true);
    setFeedback(null);
    const res = await saveBlogPostsToCms(session.accessToken, sanitized);
    setSaving(false);
    if (!res.ok || !res.posts) {
      setFeedback({ type: 'err', text: res.message || 'Lưu bài viết thất bại.' });
      if (res.message?.includes('hết hạn')) {
        setSession(null);
      }
      return;
    }
    setDraftPosts(res.posts);
    onPostsSaved(res.posts);
    setFeedback({ type: 'ok', text: 'Đã lưu & xuất bản thành công lên momangshow.vn!' });
  };

  // SEO checklist score for current post
  const seoChecks = useMemo(() => {
    if (!currentPost) return [];
    const metaTitle = (currentPost.seoTitle || currentPost.title).trim();
    const metaDesc = (currentPost.seoDescription || currentPost.excerpt).trim();
    const hasH2 = /^##\s+/m.test(currentPost.content);
    const hasImage = Boolean(currentPost.coverImage.trim());
    const hasSlug = slugifyVietnamese(currentPost.slug || currentPost.title).length >= 5;
    return [
      {
        ok: metaTitle.length >= 30 && metaTitle.length <= 72,
        label: `Tiêu đề SEO (${metaTitle.length} ký tự — chuẩn 45–68)`,
      },
      {
        ok: metaDesc.length >= 100 && metaDesc.length <= 175,
        label: `Mô tả Meta (${metaDesc.length} ký tự — chuẩn 120–165)`,
      },
      { ok: hasSlug, label: `Đường dẫn thân thiện (/blog/${slugifyVietnamese(currentPost.slug || currentPost.title) || '...'})` },
      { ok: hasH2, label: 'Có thẻ tiêu đề phụ H2 (##) giúp Google dễ lập chỉ mục' },
      { ok: hasImage, label: 'Có ảnh bìa hiển thị Open Graph (Facebook / Zalo)' },
    ];
  }, [currentPost]);

  return (
    <div
      className="mmv30-studio-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Blog Studio — Quản trị nội dung SEO Mơ Màng Show"
    >
      <div className="mmv30-studio-shell">
        {/* TOP BAR */}
        <header className="mmv30-studio-bar">
          <div className="mmv30-studio-bar-left">
            <span className="mmv30-studio-badge">
              <Sparkles size={13} /> BLOG STUDIO CMS
            </span>
            <strong>Quản trị bài viết SEO &amp; Giới thiệu Show</strong>
          </div>

          <div className="mmv30-studio-bar-right">
            {session && (
              <>
                <span className="mmv30-studio-user">{session.fullName}</span>
                <button
                  type="button"
                  className="mmv30-studio-btn is-primary"
                  disabled={saving}
                  onClick={handleSaveAll}
                >
                  <Save size={15} />
                  <span>{saving ? 'Đang lưu...' : 'Lưu & Xuất bản'}</span>
                </button>
                <button
                  type="button"
                  className="mmv30-studio-btn is-ghost"
                  onClick={handleLogout}
                  title="Đăng xuất"
                >
                  <LogOut size={15} />
                </button>
              </>
            )}
            <button
              type="button"
              className="mmv30-studio-close"
              aria-label="Đóng Blog Studio"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* AUTH GATE OR FULL EDITOR */}
        {!session ? (
          <div className="mmv30-studio-login-wrap">
            <form className="mmv30-studio-login-card" onSubmit={handleLogin}>
              <p className="mmv30-studio-login-kicker">BIÊN TẬP VIÊN &amp; QUẢN TRỊ VIÊN</p>
              <h2>Đăng nhập Blog Studio</h2>
              <p className="mmv30-studio-login-desc">
                Sử dụng tài khoản quản trị Mơ Màng Show (quyền <code>cms.manage</code>) để viết bài
                SEO mới, tải ảnh HD lên máy chủ và gắn link đặt vé trực tiếp cho từng show diễn.
              </p>

              <label className="mmv30-studio-field">
                <span>Email tài khoản</span>
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="admin@momangshow.vn"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </label>

              <label className="mmv30-studio-field">
                <span>Mật khẩu</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
              </label>

              {loginError && <p className="mmv30-studio-err">{loginError}</p>}

              <button
                type="submit"
                className="mmv30-studio-btn is-primary is-full"
                disabled={loginLoading}
              >
                {loginLoading ? 'Đang xác thực...' : 'Đăng nhập vào Blog Studio'}
              </button>
            </form>
          </div>
        ) : (
          <div className="mmv30-studio-body">
            {/* LEFT SIDEBAR: POSTS LIST */}
            <aside className="mmv30-studio-sidebar">
              <div className="mmv30-studio-side-head">
                <button
                  type="button"
                  className="mmv30-studio-btn is-primary is-full"
                  onClick={handleCreateNew}
                >
                  <FilePlus2 size={15} />
                  <span>Viết bài mới</span>
                </button>
                <div className="mmv30-studio-search">
                  <Search size={14} />
                  <input
                    type="text"
                    placeholder="Tìm bài viết..."
                    value={listQuery}
                    onChange={(e) => setListQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="mmv30-studio-list">
                {filteredList.map((post) => {
                  const isActive = currentPost?.id === post.id;
                  return (
                    <div
                      key={post.id}
                      role="button"
                      tabIndex={0}
                      className={`mmv30-studio-item${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        setSelectedId(post.id);
                        setAutoSlugLocked(Boolean(post.slug));
                        setFeedback(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(post.id);
                          setAutoSlugLocked(Boolean(post.slug));
                        }
                      }}
                    >
                      <img src={post.coverImage} alt="" className="mmv30-studio-thumb" />
                      <div className="mmv30-studio-item-meta">
                        <div className="mmv30-studio-item-badges">
                          <span
                            className={`mmv30-studio-status${post.status === 'published' ? ' is-live' : ''}`}
                          >
                            {post.status === 'published' ? 'Công khai' : 'Bản nháp'}
                          </span>
                          {post.featured && <span className="mmv30-studio-star">★ Nổi bật</span>}
                        </div>
                        <strong>{post.title || 'Bài viết chưa có tiêu đề'}</strong>
                        <small>{post.category}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT MAIN EDITOR */}
            {currentPost && (
              <div className="mmv30-studio-editor">
                {feedback && (
                  <div className={`mmv30-studio-toast ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}>
                    <span>{feedback.text}</span>
                    <button type="button" onClick={() => setFeedback(null)} aria-label="Đóng thông báo">
                      <X size={14} />
                    </button>
                  </div>
                )}

                <div className="mmv30-studio-tabs">
                  <div className="mmv30-studio-tab-group">
                    <button
                      type="button"
                      className={editorTab === 'write' ? 'is-active' : ''}
                      onClick={() => setEditorTab('write')}
                    >
                      Soạn nội dung
                    </button>
                    <button
                      type="button"
                      className={editorTab === 'seo' ? 'is-active' : ''}
                      onClick={() => setEditorTab('seo')}
                    >
                      Tối ưu SEO &amp; Google
                    </button>
                    <button
                      type="button"
                      className={editorTab === 'preview' ? 'is-active' : ''}
                      onClick={() => setEditorTab('preview')}
                    >
                      <Eye size={14} /> Xem trước
                    </button>
                  </div>

                  <div className="mmv30-studio-quick-actions">
                    <button
                      type="button"
                      className={`mmv30-studio-pill-btn${currentPost.featured ? ' is-gold' : ''}`}
                      onClick={() => handleToggleFeatured(currentPost.id)}
                      title="Ghim lên vị trí Bài Nổi Bật đầu trang Blog"
                    >
                      <Star size={13} />
                      <span>{currentPost.featured ? 'Đang ghim nổi bật' : 'Ghim nổi bật'}</span>
                    </button>
                    <select
                      aria-label="Trạng thái xuất bản"
                      className="mmv30-studio-select"
                      value={currentPost.status}
                      onChange={(e) =>
                        updateCurrent({ status: e.target.value === 'draft' ? 'draft' : 'published' })
                      }
                    >
                      <option value="published">Trạng thái: Công khai</option>
                      <option value="draft">Trạng thái: Bản nháp</option>
                    </select>
                    <button
                      type="button"
                      className="mmv30-studio-icon-danger"
                      onClick={handleDeleteCurrent}
                      title="Xóa bài viết này"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {editorTab === 'write' && (
                  <div className="mmv30-studio-form">
                    <label className="mmv30-studio-field">
                      <span>Tiêu đề bài viết (H1)</span>
                      <input
                        type="text"
                        placeholder="VD: Quốc Thiên trở lại Tam Đảo với Minishow Kẻ Say Tình..."
                        value={currentPost.title}
                        onChange={(e) => {
                          const nextTitle = e.target.value;
                          const patch: Partial<BlogPost> = { title: nextTitle };
                          if (!autoSlugLocked) {
                            patch.slug = slugifyVietnamese(nextTitle);
                          }
                          updateCurrent(patch);
                        }}
                      />
                    </label>

                    <div className="mmv30-studio-grid-2">
                      <label className="mmv30-studio-field">
                        <span>Chuyên mục</span>
                        <select
                          value={currentPost.category}
                          onChange={(e) =>
                            updateCurrent({ category: e.target.value as BlogCategory })
                          }
                        >
                          {BLOG_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="mmv30-studio-field">
                        <span>Gắn Show diễn đặt vé trực tiếp trong bài</span>
                        <select
                          value={currentPost.linkedShowSlug || ''}
                          onChange={(e) =>
                            updateCurrent({ linkedShowSlug: e.target.value || undefined })
                          }
                        >
                          <option value="">— Không gắn show cụ thể —</option>
                          {sortedShows.map((sh) => (
                            <option key={sh.id} value={sh.slug || sh.id}>
                              {sh.dateLabel || sh.showDate || ''} · {sh.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="mmv30-studio-field">
                      <span>Đoạn mở đầu / Tóm tắt ngắn (Excerpt)</span>
                      <textarea
                        rows={2}
                        placeholder="Tóm tắt hấp dẫn trong 2–3 câu hiển thị ở danh sách bài viết..."
                        value={currentPost.excerpt}
                        onChange={(e) => updateCurrent({ excerpt: e.target.value })}
                      />
                    </label>

                    {/* COVER IMAGE UPLOADER */}
                    <div className="mmv30-studio-cover-box">
                      <img src={currentPost.coverImage} alt="" className="mmv30-studio-cover-preview" />
                      <div className="mmv30-studio-cover-controls">
                        <label className="mmv30-studio-field" style={{ marginBottom: 8 }}>
                          <span>Đường dẫn ảnh bìa (tỷ lệ ngang 16:9 đẹp nhất)</span>
                          <input
                            type="text"
                            placeholder="/landing-v30/blog/... hoặc https://..."
                            value={currentPost.coverImage}
                            onChange={(e) => updateCurrent({ coverImage: e.target.value })}
                          />
                        </label>
                        <div className="mmv30-studio-cover-row">
                          <input
                            ref={coverInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            hidden
                            onChange={handleCoverUpload}
                          />
                          <button
                            type="button"
                            className="mmv30-studio-btn is-ghost"
                            disabled={uploadingCover}
                            onClick={() => coverInputRef.current?.click()}
                          >
                            <Upload size={14} />
                            <span>{uploadingCover ? 'Đang tải lên...' : 'Tải ảnh bìa từ máy'}</span>
                          </button>
                          <input
                            type="text"
                            className="mmv30-studio-caption-input"
                            placeholder="Chú thích ảnh bìa (tùy chọn)..."
                            value={currentPost.coverCaption || ''}
                            onChange={(e) => updateCurrent({ coverCaption: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* RICH FORMATTING TOOLBAR */}
                    <div className="mmv30-studio-field">
                      <span>Nội dung bài viết (hỗ trợ tiêu đề H2/H3, ảnh xen giữa, hộp mẹo &amp; trích dẫn)</span>
                      <div className="mmv30-studio-toolbar">
                        <button type="button" onClick={() => insertSnippet('\n## ', '\n', 'Tiêu đề mục H2')}>
                          H2
                        </button>
                        <button type="button" onClick={() => insertSnippet('\n### ', '\n', 'Tiêu đề phụ H3')}>
                          H3
                        </button>
                        <button type="button" onClick={() => insertSnippet('**', '**', 'chữ in đậm')}>
                          <b>B</b>
                        </button>
                        <button type="button" onClick={() => insertSnippet('*', '*', 'chữ in nghiêng')}>
                          <em>I</em>
                        </button>
                        <button type="button" onClick={() => insertSnippet('\n> ', '\n', 'Câu trích dẫn nổi bật')}>
                          “Trích dẫn”
                        </button>
                        <button type="button" onClick={() => insertSnippet('\n> [!TIP] ', '\n', 'Mẹo hay cho khán giả:')}>
                          Hộp Mẹo
                        </button>
                        <button type="button" onClick={() => insertSnippet('\n- ', '\n', 'Ý chính thứ nhất')}>
                          • Danh sách
                        </button>
                        <button
                          type="button"
                          onClick={() => insertSnippet('[', '](/lich-dien)', 'Xem lịch diễn')}
                        >
                          Chèn Link
                        </button>
                        <input
                          ref={inlineInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          hidden
                          onChange={handleInlineUpload}
                        />
                        <button
                          type="button"
                          className="is-accent"
                          disabled={uploadingInline}
                          onClick={() => inlineInputRef.current?.click()}
                        >
                          <ImagePlus size={14} />
                          <span>{uploadingInline ? 'Đang tải...' : 'Chèn ảnh'}</span>
                        </button>
                      </div>
                      <textarea
                        ref={textareaRef}
                        className="mmv30-studio-textarea"
                        rows={15}
                        value={currentPost.content}
                        onChange={(e) => updateCurrent({ content: e.target.value })}
                        placeholder="Viết nội dung bài viết tại đây..."
                      />
                    </div>
                  </div>
                )}

                {editorTab === 'seo' && (
                  <div className="mmv30-studio-form">
                    {/* LIVE GOOGLE SERP PREVIEW */}
                    <div className="mmv30-studio-serp">
                      <span className="mmv30-studio-serp-label">XEM TRƯỚC HIỂN THỊ TRÊN GOOGLE</span>
                      <div className="mmv30-studio-serp-url">
                        momangshow.vn › blog ›{' '}
                        {slugifyVietnamese(currentPost.slug || currentPost.title) || 'duong-dan-bai-viet'}
                      </div>
                      <div className="mmv30-studio-serp-title">
                        {currentPost.seoTitle || currentPost.title || 'Tiêu đề bài viết trên Google'}
                      </div>
                      <div className="mmv30-studio-serp-desc">
                        {currentPost.seoDescription ||
                          currentPost.excerpt ||
                          'Đoạn mô tả meta thu hút người dùng nhấp vào kết quả tìm kiếm...'}
                      </div>
                    </div>

                    <div className="mmv30-studio-grid-2">
                      <label className="mmv30-studio-field">
                        <span>Đường dẫn URL (Slug tiếng Việt không dấu)</span>
                        <input
                          type="text"
                          value={currentPost.slug}
                          onChange={(e) => {
                            setAutoSlugLocked(true);
                            updateCurrent({ slug: e.target.value });
                          }}
                          placeholder="tu-dong-tao-tu-tieu-de"
                        />
                      </label>

                      <label className="mmv30-studio-field">
                        <span>Tác giả / Nhóm biên tập</span>
                        <input
                          type="text"
                          value={currentPost.authorName}
                          onChange={(e) => updateCurrent({ authorName: e.target.value })}
                        />
                      </label>
                    </div>

                    <label className="mmv30-studio-field">
                      <span>SEO Meta Title (nên từ 45 – 68 ký tự)</span>
                      <input
                        type="text"
                        value={currentPost.seoTitle || ''}
                        onChange={(e) => updateCurrent({ seoTitle: e.target.value })}
                        placeholder={currentPost.title}
                      />
                    </label>

                    <label className="mmv30-studio-field">
                      <span>SEO Meta Description (nên từ 120 – 165 ký tự)</span>
                      <textarea
                        rows={3}
                        value={currentPost.seoDescription || ''}
                        onChange={(e) => updateCurrent({ seoDescription: e.target.value })}
                        placeholder={currentPost.excerpt}
                      />
                    </label>

                    <label className="mmv30-studio-field">
                      <span>Thẻ Tags &amp; Từ khóa SEO (ngăn cách bởi dấu phẩy)</span>
                      <input
                        type="text"
                        value={currentPost.tags.join(', ')}
                        onChange={(e) => {
                          const list = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          updateCurrent({ tags: list, seoKeywords: list });
                        }}
                        placeholder="Mơ Màng Show, Khắc Việt Tam Đảo, Đặt vé show Tam Đảo"
                      />
                    </label>

                    <div className="mmv30-studio-checklist">
                      <h4>Điểm chuẩn SEO tự động</h4>
                      <ul>
                        {seoChecks.map((item, i) => (
                          <li key={i} className={item.ok ? 'is-pass' : ''}>
                            <Check size={14} />
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {editorTab === 'preview' && (
                  <div className="mmv30-studio-preview">
                    <span className="mmv30-blog-cat-pill">{currentPost.category}</span>
                    <h1>{currentPost.title || 'Chưa có tiêu đề'}</h1>
                    <p className="mmv30-studio-preview-lead">{currentPost.excerpt}</p>
                    {currentPost.coverImage && (
                      <img src={currentPost.coverImage} alt="" className="mmv30-studio-preview-cover" />
                    )}
                    <div className="mmv30-studio-preview-body">
                      {currentPost.content.split(/\n{2,}/).map((block, idx) => {
                        const trimmed = block.trim();
                        if (!trimmed) return null;
                        if (trimmed.startsWith('## ')) return <h2 key={idx}>{trimmed.slice(3)}</h2>;
                        if (trimmed.startsWith('### ')) return <h3 key={idx}>{trimmed.slice(4)}</h3>;
                        const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
                        if (imgMatch) {
                          return (
                            <figure key={idx}>
                              <img src={imgMatch[2]} alt={imgMatch[1]} />
                              {imgMatch[1] && <figcaption>{imgMatch[1]}</figcaption>}
                            </figure>
                          );
                        }
                        if (trimmed.startsWith('> ')) {
                          return <blockquote key={idx}>{trimmed.replace(/^>\s*(\[!TIP\]\s*)?/gm, '')}</blockquote>;
                        }
                        return <p key={idx}>{trimmed}</p>;
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
