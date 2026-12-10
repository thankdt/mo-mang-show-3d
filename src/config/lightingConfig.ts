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

export const LIGHTING_CONFIGS: Record<LightingMood, LightingPresetConfig> = {
  night: {
    id: 'night',
    label: 'Ban đêm',
    skyTop: '#050A14',
    skyMid: '#0D1C34',
    skyBottom: '#16253E',
    fogColor: '#0A1322',
    fogDensity: 0.0105,
    ambientColor: '#2F4670',
    ambientIntensity: 0.48,
    hemiSky: '#2E4F86',
    hemiGround: '#3E2716',
    hemiIntensity: 0.62,
    keyColor: '#9BB6E8',
    keyIntensity: 0.78,
    keyPosition: [-18, 24, 14],
    stageWashColor: '#6D6AFF',
    stageWashIntensity: 2.6,
    warmFillColor: '#FFB85C',
    warmFillIntensity: 2.45,
    fairyEmissiveIntensity: 2.8,
    ledStripIntensity: 2.2,
    bloomIntensity: 0.7,
    bloomThreshold: 0.9,
    exposure: 1.1,
    starsOpacity: 0.9,
    valleyLightsOpacity: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    skyTop: '#261F58',
    skyMid: '#BE526E',
    skyBottom: '#FFAA63',
    fogColor: '#8B5060',
    fogDensity: 0.0075,
    ambientColor: '#E59072',
    ambientIntensity: 0.92,
    hemiSky: '#FFA477',
    hemiGround: '#4F3224',
    hemiIntensity: 1.18,
    keyColor: '#FF8D42',
    keyIntensity: 2.85,
    keyPosition: [-32, 13, -4],
    stageWashColor: '#9461FF',
    stageWashIntensity: 1.35,
    warmFillColor: '#FFBA66',
    warmFillIntensity: 1.45,
    fairyEmissiveIntensity: 1.65,
    ledStripIntensity: 1.35,
    bloomIntensity: 0.48,
    bloomThreshold: 0.94,
    exposure: 1.15,
    starsOpacity: 0.18,
    valleyLightsOpacity: 0.45,
  },
  day: {
    id: 'day',
    label: 'Ban ngày',
    skyTop: '#2977D4',
    skyMid: '#7AC0F2',
    skyBottom: '#E6F3FC',
    fogColor: '#C9E1F4',
    fogDensity: 0.0042,
    ambientColor: '#DCECFB',
    ambientIntensity: 1.35,
    hemiSky: '#CDE7FF',
    hemiGround: '#6B7A58',
    hemiIntensity: 1.45,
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
