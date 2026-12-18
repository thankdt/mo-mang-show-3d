import { Moon, Sun } from 'lucide-react';
import { useVenueStore } from '@/store/useVenueStore';

export interface ThemeToggle2DProps {
  /**
   * - `green-header`: High-contrast dark-ink button placed directly on the `#2DC275` Ticketbox green header.
   * - `surface`: Adaptive surface button placed on 2D workspace, checkout, and confirmation headers.
   */
  variant?: 'green-header' | 'surface';
  compact?: boolean;
}

export function ThemeToggle2D({ variant = 'surface', compact = false }: ThemeToggle2DProps) {
  const uiTheme2D = useVenueStore((s) => s.uiTheme2D);
  const toggleUiTheme2D = useVenueStore((s) => s.toggleUiTheme2D);

  const isLight = uiTheme2D === 'light';
  const nextLabel = isLight ? 'Chuyển sang giao diện Tối' : 'Chuyển sang giao diện Sáng';

  if (variant === 'green-header') {
    return (
      <button
        type="button"
        onClick={toggleUiTheme2D}
        title={nextLabel}
        aria-label={nextLabel}
        data-testid="theme-toggle-2d"
        className={`tb-keep-dark rounded-[8px] bg-[#18181B]/[0.14] hover:bg-[#18181B]/[0.24] text-[#18181B] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors motion-reduce:transition-none cursor-pointer shrink-0 ${
          compact ? 'w-11 h-11' : 'h-11 px-3.5 text-[13.5px]'
        }`}
      >
        {isLight ? (
          <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        {!compact && <span>{isLight ? 'Tối' : 'Sáng'}</span>}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleUiTheme2D}
      title={nextLabel}
      aria-label={nextLabel}
      data-testid="theme-toggle-2d"
      className={`tb-btn-secondary rounded-[8px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
        compact ? 'w-10 h-10' : 'h-10 px-3 text-[12.5px] xl:text-[13px]'
      }`}
    >
      {isLight ? (
        <Moon className="w-4 h-4 text-[#2DC275] shrink-0" aria-hidden="true" />
      ) : (
        <Sun className="w-4 h-4 text-[#FFB547] shrink-0" aria-hidden="true" />
      )}
      {!compact && <span>{isLight ? 'Tối' : 'Sáng'}</span>}
    </button>
  );
}
