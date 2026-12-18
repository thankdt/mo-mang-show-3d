export function MoMangLogo({
  compact = false,
  tone = 'dark',
}: {
  compact?: boolean;
  tone?: 'dark' | 'light' | 'green-header';
}) {
  if (tone === 'green-header') {
    return (
      <div className="tb-keep-dark inline-flex items-center gap-2.5 select-none">
        <span
          className={`inline-flex items-center justify-center rounded-[8px] bg-[#18181B] text-[#2DC275] shrink-0 ${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          }`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 28 28" className={compact ? 'w-5 h-5' : 'w-[22px] h-[22px]'} fill="none">
            <path
              d="M7.5 18.5C5.2 18.5 3.5 16.9 3.5 14.8C3.5 13 4.8 11.6 6.6 11.3C7.4 9.1 9.5 7.7 12 8C13.6 7 16.1 7.2 17.6 8.6C19.6 8.1 21.8 9.2 22.6 11.1C24.3 11.6 25.5 13.1 25.5 14.9C25.5 17 23.8 18.5 21.5 18.5H14.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 21.5H19.5"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="flex flex-col leading-none text-left">
          <span
            className={`font-bold tracking-tight text-[#18181B] ${
              compact ? 'text-[15px]' : 'text-[17px]'
            }`}
          >
            Mơ Màng
          </span>
          <span className="text-[9.5px] font-bold tracking-[0.22em] text-[#18181B]/85 uppercase mt-0.5">
            SHOW • TAM ĐẢO
          </span>
        </span>
      </div>
    );
  }

  if (tone === 'light') {
    return (
      <div className="inline-flex items-center gap-2.5 select-none">
        <span
          className={`inline-flex items-center justify-center rounded-[8px] bg-[#2DC275] text-[#18181B] shrink-0 ${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          }`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 28 28" className={compact ? 'w-5 h-5' : 'w-[22px] h-[22px]'} fill="none">
            <path
              d="M7.5 18.5C5.2 18.5 3.5 16.9 3.5 14.8C3.5 13 4.8 11.6 6.6 11.3C7.4 9.1 9.5 7.7 12 8C13.6 7 16.1 7.2 17.6 8.6C19.6 8.1 21.8 9.2 22.6 11.1C24.3 11.6 25.5 13.1 25.5 14.9C25.5 17 23.8 18.5 21.5 18.5H14.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 21.5H19.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="flex flex-col leading-none text-left">
          <span
            className={`font-bold tracking-tight text-white ${
              compact ? 'text-[15px]' : 'text-[17px]'
            }`}
          >
            Mơ Màng
          </span>
          <span className="text-[9.5px] font-bold tracking-[0.22em] text-[#2DC275] uppercase mt-0.5">
            SHOW • TAM ĐẢO
          </span>
        </span>
      </div>
    );
  }

  // tone === 'dark' (preserved for white #FFFFFF 3D HUD pills & LoadingOverlay)
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-[8px] bg-[#153D33] text-white shrink-0 ${
          compact ? 'w-7 h-7' : 'w-8 h-8'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className={compact ? 'w-4 h-4' : 'w-5 h-5'} fill="none">
          <path
            d="M7.5 18.5C5.2 18.5 3.5 16.9 3.5 14.8C3.5 13 4.8 11.6 6.6 11.3C7.4 9.1 9.5 7.7 12 8C13.6 7 16.1 7.2 17.6 8.6C19.6 8.1 21.8 9.2 22.6 11.1C24.3 11.6 25.5 13.1 25.5 14.9C25.5 17 23.8 18.5 21.5 18.5H14.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 21.5H19.5"
            stroke="#E6C994"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none text-left">
        <span
          className={`font-bold tracking-tight text-[#153D33] ${
            compact ? 'text-[14px]' : 'text-[16px]'
          }`}
        >
          Mơ Màng
        </span>
        <span className="text-[9px] font-bold tracking-[0.2em] text-[#8A6329] uppercase mt-0.5">
          SHOW
        </span>
      </span>
    </div>
  );
}
