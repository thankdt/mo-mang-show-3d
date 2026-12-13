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
    skyTop: '#061128',
    skyMid: '#122954',
    skyBottom: '#233F70',
    fogColor: '#0D1C38',
    fogDensity: 0.0068,
    ambientColor: '#3B5888',
    ambientIntensity: 0.62,
    hemiSky: '#3A66AE',
    hemiGround: '#54351C',
    hemiIntensity: 0.82,
    keyColor: '#B4CCF5',
    keyIntensity: 0.92,
    keyPosition: [-18, 26, 16],
    stageWashColor: '#5C76FF',
    stageWashIntensity: 2.9,
    warmFillColor: '#FFBA5E',
    warmFillIntensity: 2.95,
    fairyEmissiveIntensity: 3.1,
    ledStripIntensity: 2.6,
    bloomIntensity: 0.78,
    bloomThreshold: 0.88,
    exposure: 1.16,
    starsOpacity: 0.88,
    valleyLightsOpacity: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    skyTop: '#242366',
    skyMid: '#C85A78',
    skyBottom: '#FFB36B',
    fogColor: '#8D556A',
    fogDensity: 0.0058,
    ambientColor: '#EE9B7B',
    ambientIntensity: 0.96,
    hemiSky: '#FFAB7E',
    hemiGround: '#543525',
    hemiIntensity: 1.24,
    keyColor: '#FF9248',
    keyIntensity: 2.9,
    keyPosition: [-32, 13, -4],
    stageWashColor: '#9461FF',
    stageWashIntensity: 1.4,
    warmFillColor: '#FFBC68',
    warmFillIntensity: 1.6,
    fairyEmissiveIntensity: 1.8,
    ledStripIntensity: 1.5,
    bloomIntensity: 0.52,
    bloomThreshold: 0.92,
    exposure: 1.18,
    starsOpacity: 0.16,
    valleyLightsOpacity: 0.5,
  },
  day: {
    id: 'day',
    label: 'Ban ngày',
    skyTop: '#2977D4',
    skyMid: '#7AC0F2',
    skyBottom: '#E6F3FC',
    fogColor: '#C9E1F4',
    fogDensity: 0.0038,
    ambientColor: '#DCECFB',
    ambientIntensity: 1.38,
    hemiSky: '#CDE7FF',
    hemiGround: '#6B7A58',
    hemiIntensity: 1.48,
    keyColor: '#FFF9EC',
    keyIntensity: 3.15,
    keyPosition: [16, 36, 18],
    stageWashColor: '#8DA2FF',
    stageWashIntensity: 0.1,
    warmFillColor: '#FFE8C8',
    warmFillIntensity: 0.12,
    fairyEmissiveIntensity: 0.0,
    ledStripIntensity: 0.0,
    bloomIntensity: 0.08,
    bloomThreshold: 1.35,
    exposure: 1.18,
    starsOpacity: 0.0,
    valleyLightsOpacity: 0.0,
  },
};
