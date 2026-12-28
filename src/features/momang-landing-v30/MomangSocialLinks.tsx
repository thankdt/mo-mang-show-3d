export const MOMANG_SOCIALS = [
  {
    id: 'facebook',
    label: 'Facebook Mơ Màng Show Tam Đảo',
    href: 'https://www.facebook.com/momangshowtamdao',
    accent: '#1877F2',
  },
  {
    id: 'messenger',
    label: 'Nhắn tin Messenger Mơ Màng Show',
    href: 'https://m.me/momangshowtamdao',
    accent: '#0084FF',
  },
  {
    id: 'zalo',
    label: 'Zalo Mơ Màng Show (0963 310 889)',
    href: 'https://zalo.me/0963310889',
    accent: '#0068FF',
  },
  {
    id: 'youtube',
    label: 'YouTube Mơ Màng Show Tam Đảo',
    href: 'https://www.youtube.com/@momangshow',
    accent: '#FF0033',
  },
  {
    id: 'tiktok',
    label: 'TikTok Mơ Màng Show',
    href: 'https://www.tiktok.com/@momangshow',
    accent: '#FE2C55',
  },
] as const;

export interface MomangSocialOverrides {
  facebook?: string;
  messenger?: string;
  zalo?: string;
  youtube?: string;
  tiktok?: string;
}

export function MomangSocialLinks({
  compact = false,
  overrides,
}: {
  compact?: boolean;
  overrides?: MomangSocialOverrides;
}) {
  const links = MOMANG_SOCIALS.map((item) => ({
    ...item,
    href: (overrides && overrides[item.id]) || item.href,
  })).filter((item) => Boolean(item.href && item.href.trim()));

  return (
    <div
      className={`mmv30-ft-socials${compact ? ' is-compact' : ''}`}
      aria-label="Kênh mạng xã hội chính thức Mơ Màng Show"
    >
      {links.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          title={item.label}
          className={`mmv30-ft-social-btn is-${item.id}`}
        >
          {item.id === 'facebook' && (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M13.5 21v-7.5h2.55l.4-3h-2.95V8.6c0-.87.25-1.46 1.5-1.46h1.6V4.46c-.28-.04-1.23-.12-2.34-.12-2.32 0-3.9 1.42-3.9 4.02v2.14H7.8v3h2.56V21h3.14Z" />
            </svg>
          )}
          {item.id === 'messenger' && (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M12 2.5C6.65 2.5 2.5 6.45 2.5 11.42c0 2.83 1.41 5.35 3.62 7v3.08l2.97-1.63c.92.25 1.9.39 2.91.39 5.35 0 9.5-3.95 9.5-8.84S17.35 2.5 12 2.5Zm1.02 11.88-2.42-2.58-4.72 2.58 5.19-5.51 2.48 2.58 4.66-2.58-5.19 5.51Z" />
            </svg>
          )}
          {item.id === 'zalo' && (
            <span className="mmv30-ft-zalo-glyph" aria-hidden="true">
              Zalo
            </span>
          )}
          {item.id === 'youtube' && (
            <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
              <path d="M21.58 7.19a2.51 2.51 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42A2.51 2.51 0 0 0 2.42 7.2 26.2 26.2 0 0 0 2 12a26.2 26.2 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42a2.51 2.51 0 0 0 1.77-1.77A26.2 26.2 0 0 0 22 12a26.2 26.2 0 0 0-.42-4.81ZM10 15.1V8.9l5.2 3.1-5.2 3.1Z" />
            </svg>
          )}
          {item.id === 'tiktok' && (
            <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.3 6.34 6.34 0 0 0 9.49 21.6a6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.16Z" />
            </svg>
          )}
        </a>
      ))}
    </div>
  );
}
