import { CAMERA_PRESETS } from '@/config/cameraPresets';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';

/**
 * Ambient visual accents for each preset thumbnail card (enhanced automatically
 * if real captured WebGL renders exist in /images/presets/<id>.png).
 */
const PRESET_GRADIENTS: Record<string, string> = {
  overview: 'from-[#1B2B4B] via-[#3D2E20] to-[#B46B24]',
  stage: 'from-[#2A235C] via-[#7A4A2E] to-[#E59D3E]',
  'zone-a1-a2': 'from-[#361A14] via-[#B44618] to-[#F17A28]',
  'zone-a3': 'from-[#281E38] via-[#A92662] to-[#EAB308]',
  'zone-a4-a5': 'from-[#1D283A] via-[#545D6C] to-[#C8A677]',
  'zone-b': 'from-[#162738] via-[#4A3B28] to-[#D48D3A]',
  'zone-c': 'from-[#122038] via-[#383328] to-[#CF6B2A]',
  'zone-d': 'from-[#17233B] via-[#8F441C] to-[#EA7828]',
  'zone-e': 'from-[#1A2538] via-[#5B4530] to-[#DDA24C]',
};

/**
 * Floating Bottom Camera Preset Thumbnail Strip matching target-ui-night.png:
 * Toàn cảnh | Sân khấu | Khu A1-A2 | Khu A3 (Lưới) | Khu A4-A5 | Khu B | Khu C (Tầng trên) | Khu D | Khu E
 */
export function BottomPresetStrip() {
  const activePresetId = useVenueStore((s) => s.activePresetId);
  const goToPreset = useVenueStore((s) => s.goToPreset);
  const isZenFullscreen = useVenueStore((s) => s.isZenFullscreen);

  if (isZenFullscreen) return null;

  return (
    <div className="pointer-events-auto hidden md:flex absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-138px)] px-1">
      <div className="glass-panel rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border border-white/15 shadow-glass">
        {CAMERA_PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => goToPreset(preset.id)}
              title={`${preset.label} — ${preset.description} (${preset.thumbnailNote})`}
              className={`group relative shrink-0 w-[86px] h-[58px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer ${
                active
                  ? 'ring-2 ring-[#F9DE91] shadow-gold scale-[1.03]'
                  : 'ring-1 ring-white/15 hover:ring-[#E8B951]/65 opacity-90 hover:opacity-100'
              }`}
            >
              {/* Crisp Stylized Stage/Lighting Backdrop + Optional Live WebGL Capture Image */}
              <div
                className={`absolute inset-0 bg-gradient-to-tr ${
                  PRESET_GRADIENTS[preset.id] ?? 'from-slate-900 to-amber-700'
                }`}
              />
              {/* Attempt to show captured WebGL preset thumbnail if available */}
              <img
                src={assetUrl(`images/presets/${preset.id}.png`)}
                alt={preset.label}
                className="absolute inset-0 w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              {/* Subtle glowing fairy bokeh accent overlay */}
              <div
                className="absolute inset-0 opacity-45"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 30% 25%, rgba(255,220,140,0.55) 0%, transparent 45%), radial-gradient(circle at 75% 40%, rgba(255,175,75,0.4) 0%, transparent 40%)',
                }}
              />
              {/* Bottom gradient caption bar */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-3 pb-1 px-1 text-center">
                <span
                  className={`block text-[10px] font-semibold truncate ${
                    active ? 'text-[#F9DE91]' : 'text-[#F1F5F9]'
                  }`}
                >
                  {preset.shortLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
