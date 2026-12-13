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
 * Calibrated directly against momangshow.vn official night & blue-hour concert photography (2619, 2620, 2625, 2639):
 * Deep jewel-box cobalt twilight mountain sky + warm golden amber architectural glow + crisp cool concert accents!
 */
export const LIGHTING_CONFIGS: Record<LightingMood, LightingPresetConfig> = {
  night: {
    id: 'night',
    label: 'Ban đêm',
    skyTop: '#030814',
    skyMid: '#0A1935',
    skyBottom: '#152A4E',
    fogColor: '#071124',
    fogDensity: 0.0072,
    ambientColor: '#304A78',
    ambientIntensity: 0.44,
    hemiSky: '#345CA0',
    hemiGround: '#4A2D16',
    hemiIntensity: 0.62,
    keyColor: '#9DBDF0',
    keyIntensity: 0.66,
    keyPosition: [-18, 26, 16],
    stageWashColor: '#636BFF',
    stageWashIntensity: 2.7,
    warmFillColor: '#FFA644',
    warmFillIntensity: 2.55,
    fairyEmissiveIntensity: 2.2,
    ledStripIntensity: 1.85,
    bloomIntensity: 0.46,
    bloomThreshold: 1.02,
    exposure: 1.12,
    starsOpacity: 0.92,
    valleyLightsOpacity: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    skyTop: '#1E1D58',
    skyMid: '#BD516E',
    skyBottom: '#FFA85C',
    fogColor: '#78485C',
    fogDensity: 0.006,
    ambientColor: '#E28F70',
    ambientIntensity: 0.72,
    hemiSky: '#FFA274',
    hemiGround: '#452A1C',
    hemiIntensity: 0.98,
    keyColor: '#FF8D42',
    keyIntensity: 2.65,
    keyPosition: [-32, 13, -4],
    stageWashColor: '#8B5CF6',
    stageWashIntensity: 1.3,
    warmFillColor: '#FFB254',
    warmFillIntensity: 1.45,
    fairyEmissiveIntensity: 1.65,
    ledStripIntensity: 1.35,
    bloomIntensity: 0.38,
    bloomThreshold: 1.05,
    exposure: 1.12,
    starsOpacity: 0.18,
    valleyLightsOpacity: 0.5,
  },
  day: {
    id: 'day',
    label: 'Ban ngày',
    skyTop: '#246EC9',
    skyMid: '#73BAE9',
    skyBottom: '#E0F0FB',
    fogColor: '#C2DCF0',
    fogDensity: 0.0038,
    ambientColor: '#D6E8F8',
    ambientIntensity: 1.18,
    hemiSky: '#C4E2FF',
    hemiGround: '#5F6E4E',
    hemiIntensity: 1.28,
    keyColor: '#FFF8EA',
    keyIntensity: 3.05,
    keyPosition: [16, 36, 18],
    stageWashColor: '#8DA2FF',
    stageWashIntensity: 0.08,
    warmFillColor: '#FFE8C8',
    warmFillIntensity: 0.08,
    fairyEmissiveIntensity: 0.0,
    ledStripIntensity: 0.0,
    bloomIntensity: 0.06,
    bloomThreshold: 1.35,
    exposure: 1.12,
    starsOpacity: 0.0,
    valleyLightsOpacity: 0.0,
  },
};
