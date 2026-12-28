import { useEffect, useState } from 'react';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

export function LoadingOverlay({ isMobileViewport = false }: { isMobileViewport?: boolean }) {
  const sceneLoaded = useVenueStore((s) => s.sceneLoaded);
  const rawPct = useVenueStore((s) => s.sceneLoadProgress);
  const hasPickedShow = useVenueStore((s) => s.hasPickedShow);
  const mobileViewMode = useVenueStore((s) => s.mobileViewMode);
  const isMapPanelOpen = useVenueStore((s) => s.isMapPanelOpen);

  // Smooth optimistic progress floor so users immediately see live progress while JS chunks & shaders warm up
  const [floorPct, setFloorPct] = useState(18);

  useEffect(() => {
    if (sceneLoaded) return;
    const t1 = setTimeout(() => setFloorPct((p) => Math.max(p, 42)), 280);
    const t2 = setTimeout(() => setFloorPct((p) => Math.max(p, 68)), 900);
    const t3 = setTimeout(() => setFloorPct((p) => Math.max(p, 86)), 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [sceneLoaded]);

  if (sceneLoaded) return null;
  // On mobile, only display the 3D loading splash when user explicitly switches into 3D mode (never blocks show picker or 2D seat map!)
  if (isMobileViewport && (!hasPickedShow || mobileViewMode !== '3d')) return null;
  // On desktop, never cover the instant 2D seat map modal while 3D loads quietly in the background
  if (!isMobileViewport && isMapPanelOpen) return null;

  const pct = Math.max(floorPct, rawPct);
  const stageText =
    pct < 45
      ? 'Đang tải không gian 3D Mơ Màng Show...'
      : pct < 85
        ? 'Đang dựng sân khấu & 869 vị trí ghế...'
        : 'Đang hoàn thiện ánh sáng Tam Đảo...';

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#060A12] overflow-hidden transition-opacity duration-300">
      {/* Subtle instant atmospheric Tam Đảo venue preview behind loader (zero harsh black flash!) */}
      <img
        src={assetUrl('images/presets/overview.webp')}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-25 scale-105 blur-[10px]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#060A12]/70 via-[#060A12]/55 to-[#060A12]/90" />

      <div className="relative z-10 flex flex-col items-center">
        <MoMangLogo className="h-16 sm:h-20 w-auto" />
        <div className="mt-5 w-60 h-1.5 rounded-full bg-white/12 overflow-hidden shadow-inner">
          <div
            className="h-full bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F9DE91] transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2.5 text-[11.5px] font-medium tracking-wide text-[#F9DE91]/95 tabular-nums">
          {stageText} {pct}%
        </div>
      </div>
    </div>
  );
}
