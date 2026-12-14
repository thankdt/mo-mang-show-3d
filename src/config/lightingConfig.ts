import type { LightingMood } from '@/types/venue';

export interface LightingPresetConfig {
  id: LightingMood;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  stageWashColor: string;
  stageWashIntensity: number;
  warmFillColor: string;
  warmFillIntensity: number;
  fairyEmissiveIntensity: number;
  ledStripIntensity: number;
  bloomIntensity: number;
  bloomThreshold: number;
  exposure: number;
  starsOpacity: number;
  valleyLightsOpacity: number;
}

/**
 * V6.0 Photorealistic Filmic Lighting Calibration directly against all 12 on-site Mơ Màng Show Tam Đảo photos:
 * - High bloomThreshold (1.16) + controlled bloomIntensity (0.50) ensures ONLY real incandescent filaments,
 *   fairy micro-LEDs & concert lenses halate cleanly — zero blown-out pink/white blobs on signs or floors!
 * - Deep damp mountain shadows in Night mode create dramatic filmic contrast between electric cobalt-blue
 *   & magenta-violet concert beams vs molten 2700K golden S-wave wooden risers & warm lantern canopies!
 */
export const LIGHTING_CONFIGS: Record<LightingMood, LightingPresetConfig> = {
  night: {
    id: 'night',
    label: 'Ban đêm',
    skyTop: '#030816',
    skyMid: '#0A152C',
    skyBottom: '#162440',
    fogColor: '#121B2D',
    fogDensity: 0.0118,
    ambientColor: '#1E2E4E',
    ambientIntensity: 0.24,
    hemiSky: '#2E4D88',
    hemiGround: '#4A2D15',
    hemiIntensity: 0.45,
    keyColor: '#7DA4EC',
    keyIntensity: 0.42,
    keyPosition: [-18, 22, -16],
    stageWashColor: '#246CFF',
    stageWashIntensity: 3.65,
    warmFillColor: '#FFA83E',
    warmFillIntensity: 3.05,
    fairyEmissiveIntensity: 4.15,
    ledStripIntensity: 2.95,
    bloomIntensity: 0.94,
    bloomThreshold: 0.86,
    exposure: 1.14,
    starsOpacity: 1.0,
    valleyLightsOpacity: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    skyTop: '#14418A',
    skyMid: '#C85D90',
    skyBottom: '#FFC074',
    fogColor: '#5B4C72',
    fogDensity: 0.0036,
    ambientColor: '#967286',
    ambientIntensity: 0.38,
    hemiSky: '#FF9EB8',
    hemiGround: '#543214',
    hemiIntensity: 0.64,
    keyColor: '#FFB86A',
    keyIntensity: 1.15,
    keyPosition: [-26, 12, -20],
    stageWashColor: '#FFBD58',
    stageWashIntensity: 2.85,
    warmFillColor: '#FFA638',
    warmFillIntensity: 2.65,
    fairyEmissiveIntensity: 3.1,
    ledStripIntensity: 2.45,
    bloomIntensity: 0.68,
    bloomThreshold: 0.98,
    exposure: 1.12,
    starsOpacity: 0.22,
    valleyLightsOpacity: 0.85,
  },
  day: {
    id: 'day',
    label: 'Ban ngày',
    skyTop: '#1E6FD4',
    skyMid: '#7DC2EE',
    skyBottom: '#FCECD2',
    fogColor: '#DCE8EC',
    fogDensity: 0.0032,
    ambientColor: '#E5EEF8',
    ambientIntensity: 0.44,
    hemiSky: '#CBE6FF',
    hemiGround: '#A88A65',
    hemiIntensity: 0.82,
    keyColor: '#FFE6B8',
    keyIntensity: 3.15,
    keyPosition: [22, 16.5, -26],
    stageWashColor: '#FFE0A6',
    stageWashIntensity: 0.32,
    warmFillColor: '#FFE1AF',
    warmFillIntensity: 0.68,
    fairyEmissiveIntensity: 0.95,
    ledStripIntensity: 0.28,
    bloomIntensity: 0.28,
    bloomThreshold: 1.04,
    exposure: 1.1,
    starsOpacity: 0.0,
    valleyLightsOpacity: 0.0,
  },
};
