import { useState, type ReactNode } from 'react';

interface SmartPosterImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'auto' | 'low';
  /** Aspect ratio threshold above which wide landscape posters switch to ambient-blur + contain framing inside portrait/square frames */
  wideThreshold?: number;
  /** Optional corner badge rendered cleanly without obstructing center faces */
  overlay?: ReactNode;
}

/**
 * Adaptive Show Poster thumbnail that handles mixed 4:5 portrait (1600×2000),
 * 16:9 widescreen (1920×1080), and 2.6:1 banner (960×369) artwork cleanly:
 * - Portrait/4:5/4:3 artwork renders full-bleed with `object-top` so singer heads are NEVER sliced.
 * - Wide landscape artwork renders uncropped (`object-contain`) over a softly blurred matching backdrop
 *   so both singers and poster typography stay 100% legible without side-cropping.
 */
export function SmartPosterImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority = 'auto',
  wideThreshold = 1.42,
  overlay,
}: SmartPosterImageProps) {
  const [isWide, setIsWide] = useState(false);

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        background: 'linear-gradient(145deg, #2A192D 0%, #171324 55%, #0C101B 100%)',
      }}
    >
      {isWide && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center scale-125 blur-md opacity-55 brightness-75"
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        {...({ fetchpriority: fetchPriority } as Record<string, string>)}
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) {
            setIsWide(naturalWidth / naturalHeight > wideThreshold);
          }
        }}
        className={`relative z-[1] w-full h-full transition-opacity duration-200 ${
          isWide ? 'object-contain object-center' : 'object-cover object-top'
        }`}
      />
      {overlay}
    </div>
  );
}
