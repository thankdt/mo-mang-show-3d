import { Html } from '@react-three/drei';
import { useVenueStore } from '@/store/useVenueStore';

const ZONE_PINS: Array<{
  label: string;
  presetId: string;
  pos: [number, number, number];
}> = [
  { label: 'A1 - A2', presetId: 'zone-a1-a2', pos: [0.8, 1.5, 0.4] },
  { label: 'A3 (Lưới)', presetId: 'zone-a3', pos: [-9.4, 1.55, -7.4] },
  { label: 'A4 - A5', presetId: 'zone-a4-a5', pos: [-9.2, 1.5, -4.6] },
  { label: 'A6', presetId: 'zone-a4-a5', pos: [-15.4, 2.7, -5.2] },
  { label: 'A7 - A9', presetId: 'zone-a1-a2', pos: [6.2, 1.55, -6.0] },
  { label: 'B (Đèn lồng)', presetId: 'zone-b', pos: [0.6, 3.0, 5.4] },
  { label: 'C (Tầng trên)', presetId: 'zone-c', pos: [9.1, 5.8, -12.3] },
  { label: 'D (Tầng 2–3)', presetId: 'zone-d', pos: [11.4, 7.3, -5.0] },
  { label: 'E (Tầng 2–3)', presetId: 'zone-e', pos: [0.4, 7.3, 6.2] },
];

/**
 * Floating dark-glass 3D Zone Badges calibrated to V3.1 steep open-air tiers.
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
            className="px-2 py-0.5 rounded-md bg-[#0A111C]/88 hover:bg-[#E8B951] hover:text-[#141008] text-[#F5F5F5] border border-white/25 hover:border-[#F9DE91] text-[10px] font-semibold tracking-wide shadow-md backdrop-blur-md transition-all duration-150 whitespace-nowrap select-none cursor-pointer"
          >
            {pin.label}
          </button>
        </Html>
      ))}
    </group>
  );
}
