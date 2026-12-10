import { useProgress } from '@react-three/drei';
import { MoMangLogo } from '@/components/ui/MoMangLogo';
import { useVenueStore } from '@/store/useVenueStore';

export function LoadingOverlay() {
  const { progress, active } = useProgress();
  const sceneLoaded = useVenueStore((s) => s.sceneLoaded);

  if (sceneLoaded && !active) return null;

  const pct = Math.min(100, Math.round(progress));

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#070B10]/85 backdrop-blur-md transition-opacity duration-500">
      <MoMangLogo />
      <div className="mt-4 w-56 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#C9922A] via-[#E8B951] to-[#F9DE91] transition-all duration-300"
          style={{ width: `${Math.max(12, pct)}%` }}
        />
      </div>
      <div className="mt-2 text-[11px] tracking-wide text-[#F9DE91]">
        Đang khởi tạo không gian 3D Mơ Màng Show... {pct}%
      </div>
    </div>
  );
}
