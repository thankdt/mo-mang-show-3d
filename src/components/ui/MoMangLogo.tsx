export function MoMangLogo({
  compact = false,
  variant = 'dark',
}: {
  compact?: boolean;
  variant?: 'dark' | 'light';
}) {
  const isLight = variant === 'light';
  return (
    <div className="flex items-center gap-2 select-none">
      <svg
        viewBox="0 0 180 86"
        className={compact ? 'h-8 w-auto' : 'h-11 w-auto'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Mơ Màng Show Logo"
      >
        {/* Delicate hand-drawn cloud contour matching target design */}
        <path
          d="M36 66C19 66 8 56 8 43C8 32 16 23 28 22C33 10 47 4 63 7C73 2 90 2 101 11C113 7 130 13 135 25C153 26 168 37 168 51C168 63 156 71 140 71H116"
          stroke={isLight ? '#0F172A' : '#F5F5F5'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={isLight ? '0.9' : '0.92'}
        />
        <path
          d="M42 66H64"
          stroke={isLight ? '#C48A18' : '#E8B951'}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.9"
        />
        <text
          x="88"
          y="46"
          textAnchor="middle"
          fill={isLight ? '#0F172A' : '#F9F5EB'}
          style={{
            fontFamily: '"Dancing Script", "Cormorant Garamond", cursive',
            fontSize: '30px',
            fontWeight: 700,
          }}
        >
          Mơ Màng
        </text>
        <text
          x="90"
          y="70"
          textAnchor="middle"
          fill={isLight ? '#B47B12' : '#F9DE91'}
          style={{
            fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif',
            fontSize: '14px',
            fontWeight: 700,
            letterSpacing: '2.6px',
          }}
        >
          SHOW
        </text>
      </svg>
    </div>
  );
}
