export function MoMangLogo({
  compact = false,
  tone = 'dark',
}: {
  compact?: boolean;
  tone?: 'dark' | 'light';
}) {
  const isLight = tone === 'light';
  const cloudStroke = isLight ? '#FFFFFF' : '#153D33';
  const accentStroke = isLight ? '#E6C994' : '#B58A4A';
  const scriptFill = isLight ? '#FFFFFF' : '#153D33';
  const showFill = isLight ? '#E6C994' : '#8A6329';

  return (
    <div className="flex items-center select-none">
      <svg
        viewBox="0 0 180 86"
        className={compact ? 'h-8 w-auto' : 'h-10 w-auto'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Mơ Màng Show Logo"
      >
        {/* Authentic Mơ Màng cloud contour */}
        <path
          d="M36 66C19 66 8 56 8 43C8 32 16 23 28 22C33 10 47 4 63 7C73 2 90 2 101 11C113 7 130 13 135 25C153 26 168 37 168 51C168 63 156 71 140 71H116"
          stroke={cloudStroke}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.94"
        />
        <path
          d="M42 66H64"
          stroke={accentStroke}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <text
          x="88"
          y="46"
          textAnchor="middle"
          fill={scriptFill}
          style={{
            fontFamily: '"Dancing Script", "Playfair Display", cursive',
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
          fill={showFill}
          style={{
            fontFamily: '"Be Vietnam Pro", sans-serif',
            fontSize: '13.5px',
            fontWeight: 600,
            letterSpacing: '2.8px',
          }}
        >
          SHOW
        </text>
      </svg>
    </div>
  );
}
