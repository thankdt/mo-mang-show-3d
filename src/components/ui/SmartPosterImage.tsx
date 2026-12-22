import { useEffect, useRef, useState, type ReactNode } from 'react';
import { assetUrl } from '@/utils/assetUrl';

interface SmartPosterImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'auto' | 'low';
  /** Displayed inside a bespoke Mơ Màng luxury poster when the show has no uploaded poster or image fails to load */
  fallbackTitle?: string;
  fallbackDate?: string;
  /** Compact mode for small switcher thumbnails (hides text inside fallback card) */
  compactFallback?: boolean;
  /** Zooms slightly into the upper-portrait face region on small square/pill avatars so bottom poster typography never bleeds into tiny thumbs */
  faceFocus?: boolean;
  /** Optional corner overlay */
  overlay?: ReactNode;
}

/** Strips redundant leading "SHOW DD.MM:" prefix when the date is already shown right underneath */
export function formatShowDisplayName(artistOrTitle?: string): string {
  const raw = (artistOrTitle ?? '').trim();
  if (!raw) return 'Mơ Màng Show';
  const stripped = raw.replace(/^SHOW\s+\d{1,2}\.\d{1,2}(?:\.\d{4})?\s*[:\-–—]\s*/i, '').trim();
  return stripped || raw;
}

/**
 * Computes exact focal-point `object-position` so singer faces stay centered and
 * full-bleed inside 4:5 portrait cards across mixed 4:5, 16:9, and 2.6:1 banners
 * with ZERO blurry letterbox bars and ZERO cropped heads.
 */
function getPosterFocalPosition(src: string, isLandscape: boolean): string {
  const lower = src.toLowerCase();
  if (lower.includes('show-khac-viet')) return '53% 15%';
  if (lower.includes('show-phuong-linh')) return '37% 14%';
  if (lower.includes('show-quoc-thien')) return '49% 12%';
  if (lower.includes('show-ung-hoang-phuc')) return '67% 20%';
  if (lower.includes('show-thanh-va')) return '50% 18%';
  return isLandscape ? '49% 14%' : '50% 0%';
}

function isGenericFallbackPoster(src: string): boolean {
  const lower = src.toLowerCase();
  return !lower.trim() || lower.includes('gallery-05-twilight-wide');
}

function extractShortDateBadge(dateLabel?: string): string | null {
  if (!dateLabel) return null;
  const match = dateLabel.match(/(\d{1,2}\/\d{1,2})/);
  return match ? match[1].replace('/', '.') : null;
}

function cleanArtistDisplay(title?: string): string {
  if (!title) return 'Mơ Màng Show';
  return title
    .replace(/\s*[—–-]\s*Minishow.*$/i, '')
    .replace(/^SHOW\s+\d{1,2}\.\d{1,2}(?:\.\d{4})?\s*:\s*/i, '')
    .trim();
}

/**
 * Full-bleed adaptive Show Poster frame:
 * - Always renders crisp edge-to-edge `object-cover` with artist-aware focal points (no ugly blurry bars).
 * - Shows a smooth shimmer while decoding heavy posters on mobile 4G/5G.
 * - Renders a bespoke Mơ Màng Show twilight gold poster card when a show has no uploaded poster yet or fails to load.
 */
export function SmartPosterImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  fallbackTitle,
  fallbackDate,
  compactFallback = false,
  faceFocus = false,
  overlay,
}: SmartPosterImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setIsLandscape(el.naturalWidth > el.naturalHeight * 1.08);
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  const showCustomPoster = failed || isGenericFallbackPoster(src);
  const shortDate = extractShortDateBadge(fallbackDate);
  const artistName = cleanArtistDisplay(fallbackTitle || alt);

  if (showCustomPoster) {
    return (
      <div
        className={`relative overflow-hidden select-none flex flex-col items-center justify-between text-center ${
          compactFallback ? 'p-1.5' : 'p-2'
        } ${className}`}
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% 18%, rgba(232,185,81,0.34) 0%, rgba(138,76,112,0.22) 48%, rgba(14,17,30,0.96) 100%), linear-gradient(160deg, #2C1930 0%, #161426 55%, #0A0E1B 100%)',
        }}
      >
        {/* Subtle inner champagne frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 rounded-[9px] border border-[#E8B951]/35"
        />

        {/* Brand Emblem */}
        <img
          src={assetUrl('images/brand/logo-momang.webp')}
          alt="Mơ Màng Show"
          decoding="async"
          className={`relative z-[1] object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] ${
            compactFallback ? 'w-7 h-5 my-auto' : 'w-11 h-7 mt-0.5'
          }`}
        />

        {!compactFallback && (
          <>
            <div className="relative z-[1] px-0.5 my-auto">
              <div className="text-[7.5px] uppercase tracking-[0.18em] text-[#F9DE91]/85 font-semibold">
                Minishow
              </div>
              <div className="mt-0.5 text-[11px] leading-[1.2] font-extrabold text-white line-clamp-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                {artistName}
              </div>
            </div>

            <div className="relative z-[1] mb-0.5 px-2 py-0.5 rounded-full bg-[#E8B951]/20 border border-[#E8B951]/45 text-[9px] font-bold text-[#F9DE91] tabular-nums">
              {shortDate || 'Tam Đảo'}
            </div>
          </>
        )}
        {overlay}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        background: 'linear-gradient(145deg, #2A192D 0%, #171324 55%, #0C101B 100%)',
      }}
    >
      {!loaded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-br from-white/[0.06] via-[#E8B951]/[0.08] to-white/[0.03] animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        {...({ fetchpriority: fetchPriority } as Record<string, string>)}
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) {
            setIsLandscape(naturalWidth > naturalHeight * 1.08);
          }
          setLoaded(true);
        }}
        onError={() => {
          setFailed(true);
        }}
        style={
          faceFocus && !isLandscape
            ? { objectPosition: '50% 20%', transform: 'scale(1.36)', transformOrigin: '50% 24%' }
            : { objectPosition: getPosterFocalPosition(src, isLandscape) }
        }
        className="relative z-[1] block w-full h-full object-cover"
      />
      {overlay}
    </div>
  );
}
