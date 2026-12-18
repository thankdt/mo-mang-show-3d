import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { useVenueStore } from '@/store/useVenueStore';

export function LoadingOverlay({ isMobileViewport = false }: { isMobileViewport?: boolean }) {
  const experienceMode = useVenueStore((s) => s.experienceMode);
  const hasActivated3D = useVenueStore((s) => s.hasActivated3D);
  const sceneLoaded = useVenueStore((s) => s.sceneLoaded);
  const pct = useVenueStore((s) => s.sceneLoadProgress);

  if (!hasActivated3D || experienceMode !== '3d' || sceneLoaded) return null;

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center transition-opacity duration-300 ${
        isMobileViewport ? 'bg-[#F7F7F4]/95' : 'bg-[#F7F7F4]/95 backdrop-blur-md'
      }`}
    >
      <MoMangLogo tone="dark" />
      <div className="mt-5 w-56 h-1.5 rounded-full bg-[#E5E8E5] overflow-hidden">
        <div
          className="h-full bg-[#153D33] transition-all duration-300"
          style={{ width: `${Math.max(12, pct)}%` }}
        />
      </div>
      <div className="mt-3 text-[13px] font-medium text-[#5B6661] tabular-nums">
        Đang mở không gian 3D Mơ Màng Show... {pct}%
      </div>
    </div>
  );
}
