export const MAP_VIEWBOX = {
  x: -10,
  y: 14,
  width: 656,
  height: 442,
} as const;

export const MAP_CENTER = {
  x: MAP_VIEWBOX.x + MAP_VIEWBOX.width / 2,
  y: MAP_VIEWBOX.y + MAP_VIEWBOX.height / 2,
} as const;

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4.6;
export const DRAG_THRESHOLD_PX = 6;
export const MOBILE_OVERVIEW_ZOOM_GATE = 1.42;
export const SEMANTIC_NUMBER_ZOOM = 1.75;

export interface QuickZonePreset {
  id: string;
  label: string;
  zones: string[];
}

export const QUICK_ZONE_PRESETS: readonly QuickZonePreset[] = [
  { id: 'all', label: 'Toàn cảnh', zones: [] },
  { id: 'vvip', label: 'A1–A2 & Lưới võng', zones: ['A1 - A2', 'Lưới võng trung tâm'] },
  { id: 'cliff-a', label: 'Khu lưới A3–A6', zones: ['A3 (Lưới)', 'A4 - A5', 'A6'] },
  { id: 'zone-c', label: 'A7–A9 & Khu C', zones: ['A7 - A9', 'C (Trong nhà)'] },
  { id: 'zone-b', label: 'Khán đài B', zones: ['B1 - B4', 'B5 - B6', 'B7 - B12'] },
  { id: 'zone-d', label: 'Khán đài D', zones: ['D1 - D2', 'D3 - D10'] },
  { id: 'zone-e', label: 'Tầng 2–3 (Khu E)', zones: ['E0 - E5', 'E7 - E12'] },
] as const;

export const STAGE_GEOMETRY = {
  deckX: 274,
  deckY: 80,
  deckWidth: 128,
  deckHeight: 74,
  deckRx: 10,
  apronX: 312,
  apronY: 154,
  apronWidth: 52,
  apronHeight: 58,
  apronRx: 4,
  centerX: 338,
  labelY: 117,
  subLabelY: 132,
  chevronPath: 'M 332 140 L 338 145 L 344 140',
} as const;

export const WALKWAY_GEOMETRY = {
  mainPromenade: { x: 154, y: 218, width: 472, height: 15, rx: 4 },
  mainPromenadeLabels: [
    { x: 244, y: 228, text: 'LỐI ĐI CHÍNH' },
    { x: 466, y: 228, text: 'LỐI ĐI CHÍNH' },
  ],
  leftCorridorPath: 'M 80 237 L 168 237 L 168 333 L 154 333 L 154 249 L 80 249 Z',
  leftCorridorLabel: { x: 118, y: 245.5, text: 'LỐI ĐI' },
  midWalkway: { x: 154, y: 323, width: 408, height: 10, rx: 2.5 },
  midWalkwayLabels: [
    { x: 232, y: 330.1, text: 'LỐI ĐI' },
    { x: 410, y: 330.1, text: 'LỐI ĐI TẦNG GIỮA' },
  ],
  serviceBar: { x: 172, y: 237, width: 94, height: 23, rx: 5.5 },
  staircaseUpper: {
    x: 564,
    y: 238,
    width: 52,
    height: 83,
    rx: 5,
    treadYs: [247, 256, 265, 293, 302, 311],
    labelX: 590,
    labelY: 281.5,
  },
  staircaseLower: {
    x: 564,
    y: 335,
    width: 62,
    height: 27,
    rx: 5,
    labelX: 595,
    labelY: 350.5,
  },
} as const;

export interface SectionDeckLabel {
  x: number;
  y: number;
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  fontSize?: number;
  interactive?: boolean;
  muted?: boolean;
}

export interface SectionDeckSpec {
  id: string;
  title: string;
  zones: string[];
  special?: 'indoor' | 'net';
  shape:
    | { kind: 'rect'; x: number; y: number; width: number; height: number; rx: number }
    | { kind: 'path'; d: string };
  labels: SectionDeckLabel[];
  internalAisle?: {
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    labelX: number;
    labelY: number;
    label: string;
  };
  rowLines?: {
    x1: number;
    x2: number;
    ys: number[];
  };
}

export const SECTION_DECKS: readonly SectionDeckSpec[] = [
  {
    id: 'deck-b7-b12',
    title: 'Khán đài B (B7 – B12)',
    zones: ['B7 - B12'],
    shape: { kind: 'rect', x: 10, y: 124, width: 66, height: 154, rx: 6.5 },
    labels: [{ x: 43, y: 135.5, text: 'B12 – B7', fontSize: 6.8, interactive: true }],
  },
  {
    id: 'deck-a6',
    title: 'Khu A6',
    zones: ['A6'],
    shape: { kind: 'rect', x: 80, y: 124, width: 26, height: 108, rx: 6 },
    labels: [{ x: 93, y: 135.5, text: 'A6', fontSize: 6.9, interactive: true }],
  },
  {
    id: 'deck-a3',
    title: 'Khu lưới A3',
    zones: ['A3 (Lưới)'],
    special: 'net',
    shape: { kind: 'rect', x: 110, y: 124, width: 152, height: 39, rx: 6.5 },
    labels: [{ x: 186, y: 135.5, text: 'Khu lưới A3', fontSize: 7, interactive: true }],
  },
  {
    id: 'deck-a4-a5',
    title: 'Khu A4 – A5',
    zones: ['A4 - A5'],
    shape: { kind: 'rect', x: 110, y: 167, width: 155, height: 47, rx: 6.5 },
    labels: [
      { x: 117.5, y: 181, text: 'A4', fontSize: 6.4, muted: true },
      { x: 117.5, y: 193, text: 'A4', fontSize: 6.4, muted: true },
      { x: 155, y: 206, text: 'A5', fontSize: 6.5, muted: true },
    ],
  },
  {
    id: 'deck-a7-a9',
    title: 'Khu A7 – A9',
    zones: ['A7 - A9'],
    shape: { kind: 'path', d: 'M 438 92 L 468 92 L 468 212 L 415 212 L 415 116 Z' },
    labels: [{ x: 441.5, y: 206.5, text: 'A7 – A9', fontSize: 6.8, interactive: true }],
  },
  {
    id: 'deck-c',
    title: 'Khu C (Trong nhà)',
    zones: ['C (Trong nhà)'],
    special: 'indoor',
    shape: { kind: 'rect', x: 473, y: 70, width: 50, height: 86, rx: 6.5 },
    labels: [
      { x: 498, y: 79.5, text: 'Khu C', fontSize: 6.6, interactive: true },
      { x: 498, y: 86, text: 'Trong nhà', fontSize: 5, muted: true },
    ],
  },
  {
    id: 'deck-d1-d2',
    title: 'Khu D1 – D2',
    zones: ['D1 - D2'],
    shape: { kind: 'rect', x: 473, y: 162, width: 50, height: 46, rx: 6 },
    labels: [{ x: 498, y: 173, text: 'D1 – D2', fontSize: 6.6, interactive: true }],
  },
  {
    id: 'deck-d3-d10',
    title: 'Khán đài D (D3 – D10)',
    zones: ['D3 - D10'],
    shape: { kind: 'rect', x: 528, y: 24, width: 98, height: 190, rx: 7 },
    labels: [{ x: 577, y: 34.5, text: 'Khán đài D (D3–D10)', fontSize: 6.8, interactive: true }],
    internalAisle: {
      x: 531,
      y: 122.5,
      width: 92,
      height: 10,
      rx: 2.5,
      labelX: 577,
      labelY: 129.4,
      label: 'LỐI ĐI D',
    },
  },
  {
    id: 'deck-b5-b6',
    title: 'Khu B5 – B6',
    zones: ['B5 - B6'],
    shape: { kind: 'rect', x: 172, y: 263, width: 94, height: 26, rx: 5.5 },
    labels: [
      { x: 180, y: 273, text: 'B5', fontSize: 6.3, muted: true },
      { x: 180, y: 284, text: 'B6', fontSize: 6.3, muted: true },
    ],
  },
  {
    id: 'deck-b1-b3-left',
    title: 'Khu B1 – B4',
    zones: ['B1 - B4'],
    shape: { kind: 'rect', x: 194, y: 291.5, width: 72, height: 29.5, rx: 5.5 },
    labels: [
      { x: 202.5, y: 299, text: 'B1', fontSize: 6, muted: true },
      { x: 202.5, y: 308.5, text: 'B2', fontSize: 6, muted: true },
      { x: 202.5, y: 318, text: 'B3', fontSize: 6, muted: true },
    ],
  },
  {
    id: 'deck-a1-a2',
    title: 'Khu A1 – A2 (VVIP)',
    zones: ['A1 - A2'],
    shape: { kind: 'rect', x: 270, y: 237, width: 278, height: 37, rx: 6.5 },
    labels: [
      { x: 279.5, y: 247, text: 'A1', fontSize: 6.6, muted: true },
      { x: 279.5, y: 258, text: 'A1', fontSize: 6.6, muted: true },
      { x: 279.5, y: 269, text: 'A2', fontSize: 6.6, muted: true },
      { x: 502, y: 269, text: 'Khu A1 – A2 (VVIP)', fontSize: 6.2, interactive: true },
    ],
  },
  {
    id: 'deck-lv',
    title: 'Lưới võng trung tâm (LV)',
    zones: ['Lưới võng trung tâm'],
    special: 'net',
    shape: { kind: 'rect', x: 270, y: 275.5, width: 278, height: 14.5, rx: 5 },
    labels: [
      { x: 280, y: 285, text: 'LV', fontSize: 6.3, muted: true },
      { x: 541, y: 285, text: 'Lưới võng', anchor: 'end', fontSize: 6.1, muted: true },
    ],
  },
  {
    id: 'deck-b1-b3-center',
    title: 'Khu B1 – B4',
    zones: ['B1 - B4'],
    shape: { kind: 'rect', x: 270, y: 291.5, width: 278, height: 29.5, rx: 6 },
    labels: [
      { x: 279.5, y: 299, text: 'B1', fontSize: 6.1, muted: true },
      { x: 279.5, y: 308.5, text: 'B2', fontSize: 6.1, muted: true },
      { x: 279.5, y: 318, text: 'B3', fontSize: 6.1, muted: true },
      { x: 539.5, y: 299, text: 'B1', fontSize: 6.1, muted: true },
      { x: 539.5, y: 308.5, text: 'B2', fontSize: 6.1, muted: true },
      { x: 539.5, y: 318, text: 'B3', fontSize: 6.1, muted: true },
    ],
  },
  {
    id: 'deck-b4',
    title: 'Khu B1 – B4',
    zones: ['B1 - B4'],
    shape: { kind: 'rect', x: 270, y: 335, width: 286, height: 27, rx: 6 },
    labels: [{ x: 279.5, y: 350.5, text: 'B4', fontSize: 6.8, muted: true }],
  },
  {
    id: 'deck-e0-e5',
    title: 'Tầng 2 (E0 – E5)',
    zones: ['E0 - E5'],
    shape: { kind: 'rect', x: 172, y: 366, width: 386, height: 78, rx: 7 },
    rowLines: {
      x1: 191,
      x2: 551,
      ys: [381.8, 393.3, 404.8, 416.3, 427.8],
    },
    labels: ['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => ({
      x: 181.5,
      y: 378 + idx * 11.5,
      text: lbl,
      fontSize: 6.4,
      muted: true,
    })),
  },
  {
    id: 'deck-e7-e12',
    title: 'Tầng 3 (E7 – E12)',
    zones: ['E7 - E12'],
    shape: { kind: 'rect', x: 80, y: 286, width: 70, height: 158, rx: 7 },
    labels: [{ x: 115, y: 297.5, text: 'E12 – E7 (Tầng 3)', fontSize: 6.4, interactive: true }],
  },
];

export function getSeatFacingOn2D(groupCode: string): 'up' | 'right' | 'left' {
  if (
    groupCode === 'A6' ||
    groupCode === 'B7' ||
    groupCode === 'B8' ||
    groupCode === 'B9' ||
    groupCode === 'B10' ||
    groupCode === 'B11' ||
    groupCode === 'B12' ||
    groupCode === 'E7' ||
    groupCode === 'E8' ||
    groupCode === 'E9' ||
    groupCode === 'E10' ||
    groupCode === 'E11' ||
    groupCode === 'E12'
  ) {
    return 'right';
  }
  if (
    groupCode === 'A7' ||
    groupCode === 'A8' ||
    groupCode === 'A9' ||
    groupCode === 'C' ||
    groupCode === 'D3' ||
    groupCode === 'D4' ||
    groupCode === 'D5' ||
    groupCode === 'D6' ||
    groupCode === 'D7' ||
    groupCode === 'D8' ||
    groupCode === 'D9' ||
    groupCode === 'D10'
  ) {
    return 'left';
  }
  return 'up';
}
