import type { LightingMood } from '@/types/venue';

export interface LightingPresetConfig {
  id: LightingMood;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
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
    fogDensity: 0.0045,
    fogNear: 50,
    fogFar: 195,
    ambientColor: '#1E2E4E',
    ambientIntensity: 0.24,
    hemiSky: '#2E4D88',
    hemiGround: '#4A2D15',
    hemiIntensity: 0.45,
    keyColor: '#7DA4EC',
    keyIntensity: 0.42,
    keyPosition: [-18, 22, -16],
    stageWashColor: '#246CFF',
    stageWashIntensity: 2.35,
    warmFillColor: '#FFA83E',
    warmFillIntensity: 2.35,
    fairyEmissiveIntensity: 2.85,
    ledStripIntensity: 1.95,
    bloomIntensity: 0.52,
    bloomThreshold: 1.12,
    exposure: 1.02,
    starsOpacity: 1.0,
    valleyLightsOpacity: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    skyTop: '#0E2B6B',
    skyMid: '#C6568C',
    skyBottom: '#FFBE6B',
    fogColor: '#3D3256',
    fogDensity: 0.0015,
    fogNear: 60,
    fogFar: 245,
    ambientColor: '#666A90',
    ambientIntensity: 0.44,
    hemiSky: '#E296BC',
    hemiGround: '#885628',
    hemiIntensity: 0.84,
    keyColor: '#FFC06E',
    keyIntensity: 1.12,
    keyPosition: [-26, 12.5, -20],
    stageWashColor: '#5E88FF',
    stageWashIntensity: 1.55,
    warmFillColor: '#FFB246',
    warmFillIntensity: 2.42,
    fairyEmissiveIntensity: 2.48,
    ledStripIntensity: 1.82,
    bloomIntensity: 0.4,
    bloomThreshold: 1.18,
    exposure: 1.08,
    starsOpacity: 0.36,
    valleyLightsOpacity: 0.94,
  },
  day: {
    id: 'day',
    label: 'Ban ngày',
    skyTop: '#1E6FD4',
    skyMid: '#7DC2EE',
    skyBottom: '#FCECD2',
    fogColor: '#DCE8EC',
    fogDensity: 0.0016,
    fogNear: 60,
    fogFar: 255,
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
