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
        isMobileViewport ? 'bg-white/95' : 'bg-white/95 backdrop-blur-md'
      }`}
    >
      <MoMangLogo tone="dark" />
      <div className="mt-4 w-56 h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div
          className="h-full bg-[#0F172A] transition-all duration-300"
          style={{ width: `${Math.max(12, pct)}%` }}
        />
      </div>
      <div className="mt-2.5 text-xs font-medium tracking-wide text-slate-700 tabular-nums">
        Đang khởi tạo không gian 3D Mơ Màng Show... {pct}%
      </div>
    </div>
  );
}
