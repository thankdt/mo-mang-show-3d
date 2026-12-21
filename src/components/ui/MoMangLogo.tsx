import { assetUrl } from '@/utils/assetUrl';

export function MoMangLogo({
  compact = false,
  variant = 'dark',
  className = '',
}: {
  compact?: boolean;
  variant?: 'dark' | 'light';
  className?: string;
}) {
  const isLight = variant === 'light';
  const sizeClass = className || (compact ? 'h-9 w-auto' : 'h-11 sm:h-12 w-auto');

  return (
    <div className="flex items-center select-none shrink-0">
      <picture>
        <source srcSet={assetUrl('images/brand/logo-momang.webp')} type="image/webp" />
        <img
          src={assetUrl('images/brand/logo-momang.png')}
          alt="Mơ Màng Show"
          width={640}
          height={388}
          decoding="async"
          draggable={false}
          className={`${sizeClass} object-contain ${
            isLight
              ? 'drop-shadow-[0_1px_3px_rgba(15,23,42,0.14)]'
              : 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]'
          }`}
        />
      </picture>
    </div>
  );
}
