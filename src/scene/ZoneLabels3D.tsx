import { Html } from '@react-three/drei';
import { useVenueStore } from '@/store/useVenueStore';

const ZONE_PINS: Array<{
  label: string;
  presetId: string;
  pos: [number, number, number];
}> = [
  { label: 'A1–A2', presetId: 'zone-a1-a2', pos: [0.8, 1.5, 1.2] },
  { label: 'Lưới A3', presetId: 'zone-a3', pos: [-10.3, 1.55, -9.4] },
  { label: 'A4–A5', presetId: 'zone-a4-a5', pos: [-10.2, 1.5, -5.8] },
  { label: 'Khu B', presetId: 'zone-b', pos: [0.8, 3.0, 7.4] },
  { label: 'Khu C', presetId: 'zone-c', pos: [8.8, 2.35, -9.65] },
  { label: 'Khán đài D', presetId: 'zone-d', pos: [12.7, 6.8, -7.2] },
  { label: 'Tầng E', presetId: 'zone-e', pos: [0.5, 7.0, 8.8] },
];

/**
 * Ultra-refined minimalist spatial micro-pins (OFF by default for pure cinematic 3D).
 */
export function ZoneLabels3D() {
  const showZoneLabels = useVenueStore((s) => s.showZoneLabels);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const goToPreset = useVenueStore((s) => s.goToPreset);
  const setHoveredZoneId = useVenueStore((s) => s.setHoveredZoneId);

  const isWideView = activePresetId === 'overview' || activePresetId === 'top-down';

  if (!showZoneLabels || cameraMode !== 'overview' || !isWideView) {
    return null;
  }

  return (
    <group name="ZoneLabels3D">
      {ZONE_PINS.map((pin) => (
        <Html key={pin.label} position={pin.pos} center zIndexRange={[10, 0]}>
          <button
            type="button"
            onMouseEnter={() => setHoveredZoneId(pin.presetId)}
            onMouseLeave={() => setHoveredZoneId(null)}
            onClick={(e) => {
              e.stopPropagation();
              goToPreset(pin.presetId);
            }}
            className="group flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 hover:bg-slate-900 text-slate-900 hover:text-white border border-slate-300 hover:border-slate-900 text-[10.5px] font-semibold tracking-wider uppercase shadow-md backdrop-blur-md transition-all duration-200 whitespace-nowrap select-none cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] group-hover:bg-amber-300" />
            <span>{pin.label}</span>
          </button>
        </Html>
      ))}
    </group>
  );
}
