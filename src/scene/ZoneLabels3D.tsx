import { Html } from '@react-three/drei';
import { useVenueStore } from '@/store/useVenueStore';

const ZONE_PINS: Array<{
  label: string;
  presetId: string;
  pos: [number, number, number];
}> = [
  { label: 'A1–A2', presetId: 'zone-a1-a2', pos: [0.8, 1.5, 0.4] },
  { label: 'Lưới A3', presetId: 'zone-a3', pos: [-9.4, 1.55, -7.4] },
  { label: 'A4–A5', presetId: 'zone-a4-a5', pos: [-9.2, 1.5, -4.6] },
  { label: 'Khu B', presetId: 'zone-b', pos: [0.6, 3.0, 5.4] },
  { label: 'Tầng C', presetId: 'zone-c', pos: [9.1, 5.8, -12.3] },
  { label: 'Khán đài D', presetId: 'zone-d', pos: [11.4, 7.3, -5.0] },
  { label: 'Tầng E', presetId: 'zone-e', pos: [0.4, 7.3, 6.2] },
];

/**
 * Ultra-refined minimalist spatial micro-pins (OFF by default for pure cinematic 3D;
 * toggleable via Spatial Dock Settings popover).
 */
export function ZoneLabels3D() {
  const showZoneLabels = useVenueStore((s) => s.showZoneLabels);
  const cameraMode = useVenueStore((s) => s.cameraMode);
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const goToPreset = useVenueStore((s) => s.goToPreset);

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
            onClick={(e) => {
              e.stopPropagation();
              goToPreset(pin.presetId);
            }}
            className="group flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#070C16]/70 hover:bg-[#E8B951] text-[#F5F5F5] hover:text-[#141008] border border-white/20 hover:border-[#F9DE91] text-[10px] font-medium tracking-wider uppercase shadow-lg backdrop-blur-xl transition-all duration-200 whitespace-nowrap select-none cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#E8B951] group-hover:bg-[#141008]" />
            <span>{pin.label}</span>
          </button>
        </Html>
      ))}
    </group>
  );
}
