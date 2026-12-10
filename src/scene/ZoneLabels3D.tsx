import { Html } from '@react-three/drei';
import { VENUE_CONFIG } from '@/config/venueConfig';
import { useVenueStore } from '@/store/useVenueStore';

const S = VENUE_CONFIG.stageCenter;

const ZONE_PINS: Array<{
  label: string;
  presetId: string;
  pos: [number, number, number];
}> = [
  { label: 'A1 - A2', presetId: 'zone-a1-a2', pos: [S.x + 6.7, 1.35, S.z + 1.4] },
  { label: 'A3', presetId: 'zone-a3', pos: [S.x + 6.2, 2.35, S.z - 6.3] },
  { label: 'A4 - A5', presetId: 'zone-a4-a5', pos: [S.x + 8.3, 1.95, S.z - 2.9] },
  { label: 'A6', presetId: 'zone-a3', pos: [S.x + 7.4, 3.85, S.z - 9.0] },
  { label: 'A7 - A9', presetId: 'zone-a1-a2', pos: [S.x + 8.6, 1.85, S.z + 3.6] },
  { label: 'B', presetId: 'zone-b', pos: [S.x + 12.2, 3.45, S.z + 5.2] },
  { label: 'E', presetId: 'zone-e', pos: [S.x + 16.4, 5.25, S.z + 5.4] },
  { label: 'D', presetId: 'zone-d', pos: [S.x + 19.6, 8.2, S.z - 5.2] },
  { label: 'C', presetId: 'zone-c', pos: [S.x + 25.5, 11.4, S.z - 1.8] },
];

/**
 * Floating dark-glass 3D Zone Badges matching target-ui-night.png.
 * Fixed compact screen-space sizing (no runaway distanceFactor blow-up) and auto-hidden
 * on close-up zone presets / from-stage / seat-view so labels never obstruct the scene.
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
