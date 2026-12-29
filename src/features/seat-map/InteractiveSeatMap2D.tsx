import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Maximize2, Minus, Plus, RotateCcw, Save, X } from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, MACRO_ZONES } from '@/data/seatsData';
import {
  formatDisplayZoneLabel,
  getMacroZoneDescription,
  getSeatZoneInfo,
} from '@/data/zoneDescriptions';
import { useVenueStore } from '@/store/useVenueStore';
import { assetUrl } from '@/utils/assetUrl';
import {
  getEffectiveSeatPricing,
  getOfficialPresetDisplayName,
  getShowActiveTiers,
  getShowTierColor,
} from '@/utils/seatPricing';
import { EMPTY_UPCOMING_SHOW } from '@/utils/showLifecycle';
import type { SeatRecord, TicketTier } from '@/types/venue';

interface InteractiveSeatMap2DProps {
  compact?: boolean;
  /** Large desktop popup mode: expands SVG canvas to fill 100% of modal height */
  fillHeight?: boolean;
  /** Full-bleed responsive mobile 2D canvas mode (fills parent flex height, uses floating glass controls) */
  mobileHero?: boolean;
  /** Optional lifecycle status badge shown inside floating map overlay (e.g. "Đã kết thúc") */
  statusBadge?: { label: string; className: string } | null;
  /** Increment to force-reset zoom/pan back to overview (e.g. mobile "Chọn lại") */
  resetViewSeq?: number;
  onSeatPicked?: (seatId: string) => void;
}

const STAR_PARTICLES: Array<{ x: number; y: number; r: number; o: number }> = [
  { x: 24, y: 26, r: 1.1, o: 0.7 },
  { x: 76, y: 42, r: 0.9, o: 0.55 },
  { x: 132, y: 22, r: 1.3, o: 0.8 },
  { x: 186, y: 54, r: 0.8, o: 0.5 },
  { x: 238, y: 32, r: 1.2, o: 0.75 },
  { x: 282, y: 48, r: 1.0, o: 0.65 },
  { x: 408, y: 28, r: 1.2, o: 0.75 },
  { x: 452, y: 52, r: 0.9, o: 0.6 },
  { x: 504, y: 22, r: 1.1, o: 0.7 },
  { x: 618, y: 32, r: 1.0, o: 0.65 },
  { x: 46, y: 92, r: 1.0, o: 0.5 },
  { x: 148, y: 98, r: 1.1, o: 0.6 },
  { x: 242, y: 88, r: 0.9, o: 0.55 },
  { x: 440, y: 74, r: 1.0, o: 0.55 },
  { x: 30, y: 342, r: 1.1, o: 0.55 },
  { x: 66, y: 386, r: 0.9, o: 0.45 },
  { x: 28, y: 432, r: 1.2, o: 0.6 },
  { x: 172, y: 332, r: 0.9, o: 0.45 },
  { x: 608, y: 332, r: 1.1, o: 0.55 },
  { x: 586, y: 422, r: 1.0, o: 0.5 },
];

interface ZoneCameraSpec {
  /** Exact architectural framing box (includes zone labels & borders so nothing is clipped on zoom) */
  frame: { minX: number; maxX: number; minY: number; maxY: number };
  /** One or more exact SVG rectangles highlighted in champagne gold when this zone is active */
  highlights: Array<{ x: number; y: number; w: number; h: number; rx?: number }>;
}

const FLOORPLAN_BOUNDS = { minX: 0, maxX: 628, minY: 0, maxY: 454 };

/** Calibrated 1:1 to the architectural zone boxes & labels in the official Mơ Màng floorplan SVG */
const ZONE_CAMERA_SPECS: Record<string, ZoneCameraSpec> = {
  A1: {
    frame: { minX: 266, maxX: 506, minY: 222, maxY: 264 },
    highlights: [{ x: 270, y: 234, w: 234, h: 22, rx: 4 }],
  },
  A2: {
    frame: { minX: 266, maxX: 432, minY: 248, maxY: 280 },
    highlights: [{ x: 270, y: 255, w: 160, h: 13, rx: 3.5 }],
  },
  'A3 (Lưới)': {
    frame: { minX: 102, maxX: 240, minY: 140, maxY: 175 },
    highlights: [{ x: 104, y: 143, w: 134, h: 30, rx: 4 }],
  },
  'A4 - A5': {
    frame: { minX: 101, maxX: 271, minY: 176, maxY: 215 },
    highlights: [{ x: 103, y: 179, w: 166, h: 34, rx: 4 }],
  },
  A6: {
    frame: { minX: 73, maxX: 103, minY: 140, maxY: 232 },
    highlights: [{ x: 76, y: 143, w: 24, h: 87, rx: 4 }],
  },
  'A7 - A9': {
    frame: { minX: 422, maxX: 468, minY: 100, maxY: 212 },
    highlights: [{ x: 424, y: 101, w: 43, h: 111, rx: 4 }],
  },
  'B1 - B4': {
    frame: { minX: 195, maxX: 540, minY: 286, maxY: 365 },
    highlights: [
      { x: 197, y: 289, w: 60, h: 30, rx: 4 },
      { x: 270, y: 288, w: 254, h: 31, rx: 4 },
      { x: 270, y: 335, w: 268, h: 28, rx: 4 },
    ],
  },
  'B5 - B6': {
    frame: { minX: 162, maxX: 260, minY: 262, maxY: 290 },
    highlights: [{ x: 164, y: 266, w: 94, h: 21.5, rx: 4 }],
  },
  'B7 - B12': {
    frame: { minX: 5, maxX: 70, minY: 141, maxY: 285 },
    highlights: [{ x: 6, y: 143, w: 62, h: 140, rx: 4 }],
  },
  'C (Trong nhà)': {
    frame: { minX: 472, maxX: 524, minY: 78, maxY: 172 },
    highlights: [{ x: 476, y: 96, w: 45, h: 74, rx: 4 }],
  },
  'D1 - D2': {
    frame: { minX: 460, maxX: 525, minY: 186, maxY: 215 },
    highlights: [{ x: 477, y: 189, w: 46, h: 24, rx: 3.5 }],
  },
  'D3 - D10': {
    frame: { minX: 528, maxX: 618, minY: 43, maxY: 231 },
    highlights: [{ x: 533, y: 45, w: 83, h: 173, rx: 4 }],
  },
  'E0 - E5': {
    frame: { minX: 178, maxX: 545, minY: 369, maxY: 446 },
    highlights: [{ x: 180, y: 371, w: 363, h: 73, rx: 5 }],
  },
  'E7 - E12': {
    frame: { minX: 85, maxX: 157, minY: 294, maxY: 444 },
    highlights: [{ x: 87, y: 297, w: 68, h: 145, rx: 4 }],
  },
};

/** Owner hand-calibrated exact Mobile 2D zone camera presets (zoom + SVG world center cx, cy) */
const MOBILE_CALIBRATED_ZONE_CAMERAS: Record<string, { zoom: number; cx: number; cy: number }> = {
  A1: { zoom: 2.36, cx: 387, cy: 218.4 },
  A2: { zoom: 3.42, cx: 350, cy: 236.7 },
  'A3 (Lưới)': { zoom: 4.5, cx: 170.1, cy: 141 },
  'A4 - A5': { zoom: 3.3, cx: 186, cy: 181 },
  A6: { zoom: 3.75, cx: 91.8, cy: 176.6 },
  'A7 - A9': { zoom: 3.75, cx: 434.1, cy: 156.7 },
  'B1 - B4': { zoom: 1.63, cx: 367.5, cy: 303.1 },
  'B5 - B6': { zoom: 4.5, cx: 208.4, cy: 252.2 },
  'B7 - B12': { zoom: 2.98, cx: 78.8, cy: 211.7 },
  'C (Trong nhà)': { zoom: 4.5, cx: 485.5, cy: 125.6 },
  'D1 - D2': { zoom: 4.5, cx: 484, cy: 186.9 },
  'D3 - D10': { zoom: 2.41, cx: 504.9, cy: 127.5 },
  'E0 - E5': { zoom: 1.53, cx: 361.5, cy: 366.4 },
  'E7 - E12': { zoom: 2.99, cx: 129.8, cy: 369 },
};

const CALIB_SESSION_KEY = 'mm_calibrate_2d_session_v1';
const CALIB_STORAGE_KEY = 'mm_calibrate_2d_zones_v1';

interface SavedZoneCalibration {
  zoom: number;
  cx: number;
  cy: number;
  panX: number;
  panY: number;
}

function detectInitialCalibrateMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const flag = params.get('calibrate');
    return flag === '1' || flag === 'true';
  } catch {
    return false;
  }
}

function loadSavedCalibrations(): Record<string, SavedZoneCalibration> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CALIB_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedZoneCalibration>) : {};
  } catch {
    return {};
  }
}

const CALIB_ZONE_SEQUENCE = ['ALL', ...MACRO_ZONES.map((z) => z.label)];

/** Visual 2D projection helper: seatsData.ts natively stores exact official NEW 2D floorplan coordinates */
function getVisualSeatXY(seat: SeatRecord): { x: number; y: number } {
  return seat.map2D;
}

/**
 * Interactive Zoom/Pan 2D SVG Seat Map ("SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW")
 * Faithfully mirrors the official Mơ Màng Show Tam Đảo floorplan with luminous midnight-blue
 * starry sky, cloud stage with real photo, crisp walkways, color-coded rounded-square seats
 * with dynamic seat numbers on zoom, and 1-tap auto-zoom by zone.
 */
export function InteractiveSeatMap2D({
  compact = false,
  fillHeight = false,
  mobileHero = false,
  statusBadge = null,
  resetViewSeq = 0,
  onSeatPicked,
}: InteractiveSeatMap2DProps) {
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const overrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? EMPTY_UPCOMING_SHOW;
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const hoveredSeatId = useVenueStore((s) => s.hoveredSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterZone = useVenueStore((s) => s.filterZone);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setHoveredSeat = useVenueStore((s) => s.setHoveredSeat);
  const setFilterTier = useVenueStore((s) => s.setFilterTier);
  const setFilterZone = useVenueStore((s) => s.setFilterZone);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const [calibrateMode, setCalibrateMode] = useState<boolean>(() => detectInitialCalibrateMode());
  const [savedCalibs, setSavedCalibs] = useState<Record<string, SavedZoneCalibration>>(() =>
    loadSavedCalibrations()
  );
  const [calibToast, setCalibToast] = useState<string | null>(null);
  const [calibExportJson, setCalibExportJson] = useState<string | null>(null);
  const savedCalibsRef = useRef(savedCalibs);
  savedCalibsRef.current = savedCalibs;
  const calibrateModeRef = useRef(calibrateMode);
  calibrateModeRef.current = calibrateMode;

  const vbX = 2;
  const vbY = mobileHero ? 0 : 6;
  const vbW = 624;
  const vbH = mobileHero ? 454 : 446;
  const vbCx = vbX + vbW / 2; // 314
  const vbCy = vbY + vbH / 2; // 227 (mobile) | 229 (desktop)

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const viewportSizeRef = useRef(viewportSize);
  viewportSizeRef.current = viewportSize;
  const hasManualCameraRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const dragRef = useRef<{ active: boolean; moved: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    moved: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });
  const pinchRef = useRef<{
    active: boolean;
    didPinch: boolean;
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    didPinch: false,
    startDist: 0,
    startZoom: 1,
    startMidX: 0,
    startMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const markSuppressClick = useCallback(() => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 90);
  }, []);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);
  const queryNorm = searchQuery.trim().toUpperCase();

  // Precompute visual bounding boxes per zone for silky 1-tap auto-zoom on mobile & desktop!
  const zoneBounds = useMemo(() => {
    const map = new Map<string, { minX: number; maxX: number; minY: number; maxY: number }>();
    for (const s of ALL_SEATS) {
      const { x, y } = getVisualSeatXY(s);
      const b = map.get(s.zoneLabel);
      if (!b) {
        map.set(s.zoneLabel, { minX: x, maxX: x, minY: y, maxY: y });
      } else {
        if (x < b.minX) b.minX = x;
        if (x > b.maxX) b.maxX = x;
        if (y < b.minY) b.minY = y;
        if (y > b.maxY) b.maxY = y;
      }
    }
    return map;
  }, []);

  // Measure actual rendered SVG container size so zone auto-zoom & 1:1 finger-pan adapt accurately
  // to every phone aspect ratio (before/after Ticket Morph) and desktop popup window!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setViewportSize((prev) =>
          Math.abs(prev.w - rect.width) > 2 || Math.abs(prev.h - rect.height) > 2
            ? { w: rect.width, h: rect.height }
            : prev
        );
      }
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  /** Exact CSS-px-per-SVG-unit scale & visible SVG user-space window for current viewport */
  const getViewportMetrics = useCallback(() => {
    const domW = viewportSizeRef.current.w;
    const domH = viewportSizeRef.current.h;
    if (domW <= 20 || domH <= 20) {
      return { svgScale: 1, visW: vbW, visH: vbH };
    }
    const svgScale = Math.min(domW / vbW, domH / vbH);
    return {
      svgScale,
      visW: domW / svgScale,
      visH: domH / svgScale,
    };
  }, [vbW, vbH]);

  /** Keep manual drag/pinch fluid all the way to outermost seats while preventing map from drifting off-screen */
  const clampManualPan = useCallback(
    (px: number, py: number, z: number) => {
      const isCalib = calibrateModeRef.current;
      if (!isCalib && z <= 1.02) return { x: 0, y: 0 };
      const { visW, visH } = getViewportMetrics();
      const halfVisW = visW / (2 * Math.max(0.6, z));
      const halfVisH = visH / (2 * Math.max(0.6, z));
      const overDragX = isCalib ? 260 : 96;
      const overDragY = isCalib ? 220 : 80;
      const maxX = Math.max(isCalib ? 280 : 0, (FLOORPLAN_BOUNDS.maxX - FLOORPLAN_BOUNDS.minX) / 2 + overDragX - halfVisW);
      const maxY = Math.max(isCalib ? 240 : 0, (FLOORPLAN_BOUNDS.maxY - FLOORPLAN_BOUNDS.minY) / 2 + overDragY - halfVisH);
      return {
        x: Math.max(-maxX, Math.min(maxX, px)),
        y: Math.max(-maxY, Math.min(maxY, py)),
      };
    },
    [getViewportMetrics]
  );

  // Reset zoom/pan cleanly when switching shows or when caller requests explicit reset (e.g. "Chọn lại")
  useEffect(() => {
    hasManualCameraRef.current = false;
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [selectedShowId, resetViewSeq]);

  // Clear manual-camera override whenever the user picks a new zone pill
  useEffect(() => {
    hasManualCameraRef.current = false;
  }, [filterZone]);

  // Precision architectural auto-zoom onto the chosen zone (and smooth overview reset on 'ALL')
  useEffect(() => {
    // In ?calibrate=1 mode, immediately restore any zone framing the owner already saved so they can review live!
    if (calibrateMode) {
      const saved = savedCalibsRef.current[filterZone];
      if (saved && !hasManualCameraRef.current) {
        setZoom(saved.zoom);
        setPan({ x: vbCx - saved.cx, y: vbCy - saved.cy });
        return;
      }
    }

    if (filterZone === 'ALL') {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    if (hasManualCameraRef.current) return;

    // On Mobile 2D, use the owner's exact hand-calibrated camera framing for each of the 14 zones!
    if (mobileHero) {
      const calibrated = MOBILE_CALIBRATED_ZONE_CAMERAS[filterZone];
      if (calibrated) {
        setZoom(calibrated.zoom);
        setPan({
          x: vbCx - calibrated.cx,
          y: vbCy - calibrated.cy,
        });
        return;
      }
    }

    const spec = ZONE_CAMERA_SPECS[filterZone];
    const seatBox = zoneBounds.get(filterZone);
    const box = spec
      ? spec.frame
      : seatBox
        ? {
            minX: seatBox.minX - 10,
            maxX: seatBox.maxX + 10,
            minY: seatBox.minY - 10,
            maxY: seatBox.maxY + 10,
          }
        : null;
    if (!box) return;

    const { visW, visH } = getViewportMetrics();
    const bw = Math.max(24, box.maxX - box.minX);
    const bh = Math.max(22, box.maxY - box.minY);
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;

    // Proportional breathing room so wide zones (E0-E5, B1-B4) stay crisp & tappable while small zones keep context
    const padX = Math.max(18, Math.min(34, bw * 0.08));
    const padY = Math.max(16, Math.min(28, bh * 0.1));
    const fitW = visW / (bw + padX * 2);
    const fitH = visH / (bh + padY * 2);
    const maxZ = mobileHero ? 2.95 : 2.75;
    const minZ = 1.48;
    const targetZoom = Math.max(minZ, Math.min(maxZ, Math.min(fitW, fitH)));

    // Golden-Balance Centering: heroically center the chosen zone while softly pulling edge zones
    // inward (35% weight) so neighboring landmarks stay visible and edge zones never slam the bezel!
    const halfVisW = visW / (2 * targetZoom);
    const halfVisH = visH / (2 * targetZoom);
    const softEdgePad = 14;

    const minCamX = FLOORPLAN_BOUNDS.minX - softEdgePad + halfVisW;
    const maxCamX = FLOORPLAN_BOUNDS.maxX + softEdgePad - halfVisW;
    const clampedCx = minCamX <= maxCamX ? Math.max(minCamX, Math.min(maxCamX, cx)) : vbCx;
    let targetCx = cx * 0.65 + clampedCx * 0.35;

    const minCamY = FLOORPLAN_BOUNDS.minY - softEdgePad + halfVisH;
    const maxCamY = FLOORPLAN_BOUNDS.maxY + softEdgePad - halfVisH;
    const clampedCy = minCamY <= maxCamY ? Math.max(minCamY, Math.min(maxCamY, cy)) : vbCy;
    let targetCy = cy * 0.65 + clampedCy * 0.35;

    // Hard guarantee: entire architectural zone box + 12 SVG-unit safety margin stays strictly visible!
    const safeM = 12;
    const reqMinCx = box.maxX + safeM - halfVisW;
    const reqMaxCx = box.minX - safeM + halfVisW;
    targetCx = reqMinCx <= reqMaxCx ? Math.max(reqMinCx, Math.min(reqMaxCx, targetCx)) : cx;

    const reqMinCy = box.maxY + safeM - halfVisH;
    const reqMaxCy = box.minY - safeM + halfVisH;
    targetCy = reqMinCy <= reqMaxCy ? Math.max(reqMinCy, Math.min(reqMaxCy, targetCy)) : cy;

    setZoom(targetZoom);
    setPan({
      x: vbCx - targetCx,
      y: vbCy - targetCy,
    });
  }, [filterZone, zoneBounds, viewportSize, mobileHero, vbCx, vbCy, getViewportMetrics, calibrateMode]);

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    let sold = 0;
    let held = 0;
    let blocked = 0;
    for (const s of ALL_SEATS) {
      const effTier = getEffectiveSeatPricing(show, s, overrides).tier;
      if (filterTier !== 'ALL' && effTier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (queryNorm && !s.id.toUpperCase().includes(queryNorm)) continue;
      total++;
      const st = statuses[s.id] ?? 'available';
      if (st === 'available') available++;
      else if (st === 'sold') sold++;
      else if (st === 'reserved') held++;
      else if (st === 'unavailable') blocked++;
    }
    return { total, available, sold, held, blocked };
  }, [show, statuses, overrides, filterTier, filterZone, queryNorm]);

  // Attach native non-passive wheel & touchmove listeners so preventDefault() blocks page scroll cleanly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      hasManualCameraRef.current = true;
      const maxZoom = 4.8;
      const minZoom = calibrateModeRef.current ? 0.85 : 1;
      setZoom((z) => {
        const next = Math.max(minZoom, Math.min(maxZoom, z - Math.sign(e.deltaY) * 0.25));
        if (!calibrateModeRef.current && next <= 1.02) {
          setPan({ x: 0, y: 0 });
        } else {
          setPan((p) => clampManualPan(p.x, p.y, next));
        }
        return next;
      });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current.active) {
        e.preventDefault();
        hasManualCameraRef.current = true;
        pinchRef.current.didPinch = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const maxZoom = 4.8;
        const minZoom = calibrateModeRef.current ? 0.85 : 1;
        const nextZoom = Math.max(
          minZoom,
          Math.min(maxZoom, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
        );
        const { svgScale } = getViewportMetrics();
        const midX = (t1.clientX + t2.clientX) / 2;
        const midY = (t1.clientY + t2.clientY) / 2;
        const dx = (midX - pinchRef.current.startMidX) / (svgScale * nextZoom);
        const dy = (midY - pinchRef.current.startMidY) / (svgScale * nextZoom);
        setZoom(nextZoom);
        if (!calibrateModeRef.current && nextZoom <= 1.02) {
          setPan({ x: 0, y: 0 });
        } else {
          setPan(clampManualPan(pinchRef.current.startPanX + dx, pinchRef.current.startPanY + dy, nextZoom));
        }
        return;
      }
      if (e.touches.length === 1 && dragRef.current.active && (calibrateModeRef.current || zoomRef.current > 1.02)) {
        e.preventDefault();
        hasManualCameraRef.current = true;
        const t = e.touches[0];
        if (Math.hypot(t.clientX - dragRef.current.sx, t.clientY - dragRef.current.sy) > 5) {
          dragRef.current.moved = true;
        }
        const { svgScale } = getViewportMetrics();
        const dx = (t.clientX - dragRef.current.sx) / (svgScale * zoomRef.current);
        const dy = (t.clientY - dragRef.current.sy) / (svgScale * zoomRef.current);
        setPan(clampManualPan(dragRef.current.px + dx, dragRef.current.py + dy, zoomRef.current));
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, [clampManualPan, getViewportMetrics]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (!calibrateModeRef.current && zoomRef.current <= 1.02) return;
    setIsInteracting(true);
    dragRef.current = {
      active: true,
      moved: false,
      sx: e.clientX,
      sy: e.clientY,
      px: panRef.current.x,
      py: panRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !dragRef.current.active) return;
    hasManualCameraRef.current = true;
    if (Math.hypot(e.clientX - dragRef.current.sx, e.clientY - dragRef.current.sy) > 5) {
      dragRef.current.moved = true;
    }
    const { svgScale } = getViewportMetrics();
    const dx = (e.clientX - dragRef.current.sx) / (svgScale * zoomRef.current);
    const dy = (e.clientY - dragRef.current.sy) / (svgScale * zoomRef.current);
    setPan(clampManualPan(dragRef.current.px + dx, dragRef.current.py + dy, zoomRef.current));
  };

  const handlePointerUp = () => {
    if (dragRef.current.moved) {
      markSuppressClick();
    }
    dragRef.current.active = false;
    dragRef.current.moved = false;
    setIsInteracting(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      setIsInteracting(true);
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchRef.current = {
        active: true,
        didPinch: false,
        startDist: Math.max(10, dist),
        startZoom: zoomRef.current,
        startMidX: (t1.clientX + t2.clientX) / 2,
        startMidY: (t1.clientY + t2.clientY) / 2,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
      };
      dragRef.current.active = false;
      dragRef.current.moved = false;
    } else if (e.touches.length === 1 && (calibrateModeRef.current || zoomRef.current > 1.02)) {
      setIsInteracting(true);
      const t = e.touches[0];
      dragRef.current = {
        active: true,
        moved: false,
        sx: t.clientX,
        sy: t.clientY,
        px: panRef.current.x,
        py: panRef.current.y,
      };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (pinchRef.current.didPinch || dragRef.current.moved) {
      markSuppressClick();
    }
    if (e.touches.length < 2) {
      pinchRef.current.active = false;
      pinchRef.current.didPinch = false;
    }
    if (e.touches.length === 0) {
      dragRef.current.active = false;
      dragRef.current.moved = false;
      setIsInteracting(false);
    }
  };

  const resetView = () => {
    hasManualCameraRef.current = false;
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const zoomInStep = () => {
    hasManualCameraRef.current = true;
    setZoom((z) => {
      const next = Math.min(4.8, z + 0.55);
      setPan((p) => clampManualPan(p.x, p.y, next));
      return next;
    });
  };

  const zoomOutStep = () => {
    hasManualCameraRef.current = true;
    setZoom((z) => {
      const minZ = calibrateModeRef.current ? 0.85 : 1;
      const next = Math.max(minZ, z - 0.55);
      if (!calibrateModeRef.current && next <= 1.02) setPan({ x: 0, y: 0 });
      else setPan((p) => clampManualPan(p.x, p.y, next));
      return next;
    });
  };

  // === HIDDEN ?calibrate=1 HELPER ACTIONS ===
  const flashCalibToast = (msg: string) => {
    setCalibToast(msg);
    window.setTimeout(() => {
      setCalibToast((cur) => (cur === msg ? null : cur));
    }, 2000);
  };

  const handleCalibSaveCurrentZone = () => {
    const entry: SavedZoneCalibration = {
      zoom: Number(zoom.toFixed(2)),
      cx: Number((vbCx - pan.x).toFixed(1)),
      cy: Number((vbCy - pan.y).toFixed(1)),
      panX: Number(pan.x.toFixed(1)),
      panY: Number(pan.y.toFixed(1)),
    };
    const next = { ...savedCalibs, [filterZone]: entry };
    setSavedCalibs(next);
    try {
      localStorage.setItem(CALIB_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    flashCalibToast(`Đã lưu ${filterZone === 'ALL' ? 'Tất cả' : filterZone}`);
  };

  const handleCalibResetZone = () => {
    const next = { ...savedCalibs };
    delete next[filterZone];
    setSavedCalibs(next);
    try {
      localStorage.setItem(CALIB_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    hasManualCameraRef.current = false;
    // Trigger clean recompute
    setViewportSize((v) => ({ w: v.w + 0.01, h: v.h }));
    flashCalibToast(`Đã đặt lại ${filterZone === 'ALL' ? 'Tất cả' : filterZone}`);
  };

  const handleCalibStepZone = (delta: number) => {
    const curIdx = Math.max(0, CALIB_ZONE_SEQUENCE.indexOf(filterZone));
    const nextIdx = (curIdx + delta + CALIB_ZONE_SEQUENCE.length) % CALIB_ZONE_SEQUENCE.length;
    setFilterZone(CALIB_ZONE_SEQUENCE[nextIdx]);
  };

  const handleCalibCopyJson = async () => {
    const payload = {
      mode: mobileHero ? 'mobile' : 'desktop',
      viewport: { w: Math.round(viewportSize.w), h: Math.round(viewportSize.h) },
      zones: savedCalibs,
    };
    const text = JSON.stringify(payload, null, 2);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        flashCalibToast(`Đã copy ${Object.keys(savedCalibs).length} khu!`);
        return;
      }
    } catch {
      // Fall through to manual select modal (e.g. iOS Safari clipboard restriction)
    }
    setCalibExportJson(text);
  };

  const handleExitCalibrateMode = () => {
    setCalibrateMode(false);
    setCalibExportJson(null);
    try {
      sessionStorage.removeItem(CALIB_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const stagePhotoUrl = assetUrl('images/official/gallery-05-twilight-wide.webp');
  const activeTiers = useMemo(() => getShowActiveTiers(show), [show]);
  const officialPresetLabel = getOfficialPresetDisplayName(activeTiers);
  const hasVVIP = activeTiers.includes('VVIP');

  return (
    <div
      className={
        mobileHero
          ? 'relative w-full h-full flex flex-col overflow-hidden bg-gradient-to-b from-[#061A5E] via-[#072074] to-[#04103B]'
          : fillHeight
            ? 'w-full h-full flex-1 min-h-0 rounded-2xl overflow-hidden bg-gradient-to-b from-[#061A5E] via-[#072074] to-[#04103B] border border-[#3B6FE0]/45 shadow-inner flex flex-col'
            : 'rounded-xl overflow-hidden bg-gradient-to-b from-[#061A5E] via-[#072074] to-[#04103B] border border-[#3B6FE0]/45 shadow-inner flex flex-col'
      }
    >
      {/* Compact Header (Drawer & Admin mode only; Mobile Hero & Desktop Popup float controls directly over the 2D canvas to maximize map viewing area!) */}
      {!mobileHero && !fillHeight && (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#04113D]/75 shrink-0 px-2.5 py-1.5">
          <span className="font-bold tracking-wide text-white uppercase whitespace-nowrap truncate text-[10px]">
            SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[#93C5FD] font-semibold whitespace-nowrap mr-1 text-[10px]">
              {stats.available}/{stats.total} trống
            </span>
            <button
              type="button"
              onClick={zoomInStep}
              title="Phóng to sơ đồ 2D"
              className="rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer p-1"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={zoomOutStep}
              title="Thu nhỏ sơ đồ 2D"
              className="rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer p-1"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Đặt lại sơ đồ 2D"
              className="rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer p-1"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Zoom/Pan SVG mirroring official Mơ Màng Show floorplan */}
      <div
        ref={viewportRef}
        className={`relative w-full select-none overflow-hidden ${
          mobileHero || fillHeight ? 'flex-1 min-h-0' : compact ? 'h-[248px]' : 'h-[310px] sm:h-[365px]'
        } ${
          calibrateMode || zoom > 1.02
            ? 'cursor-grab active:cursor-grabbing touch-none'
            : 'cursor-default touch-pan-y'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <svg
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          className="w-full h-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Seamless circular ambient stage glow (fades smoothly to 0 before edge — zero seams on Mobile or PC!) */}
            <radialGradient id="mm2dStageBeam" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
              <stop offset="52%" stopColor="#1D4ED8" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#072074" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mm2dStageOverlay" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.12" />
              <stop offset="65%" stopColor="#1E140B" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0B0908" stopOpacity="0.72" />
            </linearGradient>
            <linearGradient id="mm2dWoodStairs" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#855830" />
              <stop offset="100%" stopColor="#5C3B1E" />
            </linearGradient>
            {/* Iconic fluffy Mơ Màng Cloud silhouette matching official stage emblem */}
            <clipPath id="mm2dStageCloudClip">
              <path d="M292 174 C272 174 260 159 262 143 C264 128 276 118 290 118 C293 101 309 88 329 90 C340 78 364 78 376 92 C394 90 410 102 412 119 C426 121 436 134 434 148 C432 164 418 175 400 174 C389 182 371 183 358 177 C344 184 323 183 312 176 C305 178 298 176 292 174 Z" />
            </clipPath>
          </defs>

          <g
            style={{
              transformBox: 'view-box',
              transformOrigin: '0px 0px',
              transform: `translate(${vbCx + pan.x * zoom}px, ${vbCy + pan.y * zoom}px) scale(${zoom}) translate(${-vbCx}px, ${-vbCy}px)`,
              transition: isInteracting ? 'none' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* === SEAMLESS AMBIENT STAGE GLOW & STARFIELD (Transparent over single unified canvas gradient!) === */}
            <circle cx="348" cy="126" r="240" fill="url(#mm2dStageBeam)" className="pointer-events-none" />
            {STAR_PARTICLES.map((p, idx) => (
              <circle key={idx} cx={p.x} cy={p.y} r={p.r} fill="#DBEAFE" opacity={p.o} />
            ))}

            {/* Official Map Header Title with Twin Mơ Màng Cloud Emblems (Matching Official Poster!) */}
            <g opacity="0.92">
              {/* Left Official Mơ Màng Show Logo */}
              <image
                href={assetUrl('images/brand/logo-momang.png')}
                x="12"
                y="6"
                width="68"
                height="41"
                preserveAspectRatio="xMidYMid meet"
              />

              {/* Center Official Title */}
              <text
                x="316"
                y="31"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="18"
                fontWeight="900"
                letterSpacing="1.8"
              >
                SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW
              </text>

              {/* Right Official Tier-Plan Name (MƠ MÀNG / MỘNG MƠ / VƯƠNG VẤN — Matching Official NEW Maps!) */}
              <rect
                x="534"
                y="14"
                width="82"
                height="24"
                rx="6"
                fill="#071952"
                fillOpacity="0.82"
                stroke="#F9DE91"
                strokeOpacity="0.65"
                strokeWidth="0.95"
              />
              <text
                x="575"
                y="29.5"
                textAnchor="middle"
                fill="#F9DE91"
                fontSize="10.2"
                fontWeight="900"
                letterSpacing="0.9"
              >
                {officialPresetLabel}
              </text>
            </g>

            {/* === ARCHITECTURAL CONNECTING WALKWAYS (Matching Official NEW Maps!) === */}
            {/* Left entrance CỔNG CHÍNH vertical warm brown bar */}
            <rect x="150" y="218" width="14" height="58" rx="2.5" fill="#6D4724" opacity="0.96" />
            <text
              x="157"
              y="247"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="5.4"
              fontWeight="800"
              letterSpacing="0.5"
              transform="rotate(-90 157 247)"
            >
              CỔNG CHÍNH
            </text>

            {/* Blue walkway above E12–E7 */}
            <rect x="74" y="280" width="84" height="12" rx="2" fill="#2A5BD0" opacity="0.92" />
            <text x="116" y="288.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
              LỐI ĐI
            </text>

            {/* Blue horizontal corridor separating B1-B3 from B4 & connecting to right stairs */}
            <rect x="166" y="321" width="398" height="10" rx="2" fill="#2A5BD0" opacity="0.92" />
            <text x="220" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
              LỐI ĐI
            </text>
            <text x="382" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
              LỐI ĐI
            </text>
            <text x="514" y="328.5" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800">
              LỐI ĐI
            </text>
            {/* Right vertical blue connector down to lower CẦU THANG */}
            <rect x="548" y="321" width="18" height="44" rx="2" fill="#2A5BD0" opacity="0.92" />

            {/* Vertical SÂN CẦN MỘNG MƠ blue strip between C/D1-D2 and D3-D10 */}
            <rect x="524" y="46" width="9" height="170" rx="2" fill="#2A5BD0" opacity="0.92" />
            <text
              x="528.5"
              y="124"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="5.2"
              fontWeight="800"
              letterSpacing="0.4"
              transform="rotate(-90 528.5 124)"
            >
              SÂN CẦN MỘNG MƠ
            </text>

            {/* === STAGE ("SÂN KHẤU" — Iconic Cloud with Real Twilight Stage Photo!) === */}
            {/* Wooden stairs descending from stage down to white LỐI ĐI */}
            <rect
              x="326"
              y="176"
              width="44"
              height="44"
              rx="2"
              fill="url(#mm2dWoodStairs)"
              stroke="#E8B951"
              strokeWidth="0.7"
            />
            {[183, 189, 195, 201, 207, 213].map((sy) => (
              <line key={sy} x1="327" y1={sy} x2="369" y2={sy} stroke="#3B2410" strokeWidth="0.8" opacity="0.7" />
            ))}

            {/* Stage Cloud real photo + scrim */}
            <g clipPath="url(#mm2dStageCloudClip)">
              <image
                href={stagePhotoUrl}
                x="258"
                y="76"
                width="180"
                height="112"
                preserveAspectRatio="xMidYMid slice"
              />
              <rect x="258" y="76" width="180" height="112" fill="url(#mm2dStageOverlay)" />
            </g>
            {/* Crisp white cloud border matching official floorplan */}
            <path
              d="M292 174 C272 174 260 159 262 143 C264 128 276 118 290 118 C293 101 309 88 329 90 C340 78 364 78 376 92 C394 90 410 102 412 119 C426 121 436 134 434 148 C432 164 418 175 400 174 C389 182 371 183 358 177 C344 184 323 183 312 176 C305 178 298 176 292 174 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
            />
            <text
              x="348"
              y="167"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="13"
              fontWeight="900"
              letterSpacing="0.8"
              style={{ paintOrder: 'stroke', stroke: '#0F172A', strokeWidth: '2.5px' }}
            >
              SÂN KHẤU
            </text>

            {/* === MAIN BRIGHT WHITE HORIZONTAL PROMENADE ("LỐI ĐI") === */}
            <rect x="166" y="218" width="444" height="13" rx="2.5" fill="#F8FAFC" opacity="0.97" />
            <text x="272" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="900" letterSpacing="1.1">
              LỐI ĐI
            </text>
            <text x="488" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="900" letterSpacing="1.1">
              LỐI ĐI
            </text>

            {/* === LEFT CLIFF ZONES: B12–B7 + BỒN HOA, A6, KHU LƯỚI A3, A4–A5 === */}
            <rect x="6" y="143" width="62" height="140" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            {/* Crisp bordered BỒN HOA cleanly beneath B12–B10 and left of B9 */}
            <rect x="8.5" y="251.5" width="28" height="14.5" rx="2" fill="#072276" stroke="#60A5FA" strokeWidth="0.7" />
            <text x="22.5" y="260.8" textAnchor="middle" fill="#FFFFFF" fontSize="4.9" fontWeight="800">
              BỒN HOA
            </text>
            {[
              { lbl: 'B12', x: 12 },
              { lbl: 'B11', x: 22 },
              { lbl: 'B10', x: 32 },
              { lbl: 'B9', x: 42 },
              { lbl: 'B8', x: 52 },
              { lbl: 'B7', x: 62 },
            ].map((col) => (
              <text key={col.lbl} x={col.x} y="276.5" textAnchor="middle" fill="#DBEAFE" fontSize="5.4" fontWeight="800">
                {col.lbl}
              </text>
            ))}

            <rect x="76" y="143" width="24" height="87" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            <text x="88" y="226.5" textAnchor="middle" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
              A6
            </text>

            <rect x="104" y="143" width="134" height="30" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            <text x="164" y="155" textAnchor="middle" fill="#FFFFFF" fontSize="8.4" fontWeight="900" letterSpacing="0.5">
              KHU LƯỚI
            </text>
            <text x="233" y="167.5" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
              A3
            </text>

            <rect x="103" y="179" width="166" height="34" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            <text x="266" y="193" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
              A4
            </text>
            <text x="266" y="207.5" textAnchor="end" fill="#FFFFFF" fontSize="7.4" fontWeight="800">
              A5
            </text>

            {/* QUẦY VÉ • QUẦY BAR + BẬC THANG + B5–B6 + B1–B3 LEFT */}
            <rect x="166" y="238" width="91" height="22" rx="3.5" fill="#FACC15" />
            <text x="211.5" y="252" textAnchor="middle" fill="#0F172A" fontSize="7.4" fontWeight="900">
              QUẦY VÉ • QUẦY BAR
            </text>

            {/* BẬC THANG vertical brown divider between Bar & A1/A2 */}
            <rect x="259" y="236" width="8.5" height="51" rx="2" fill="#6D4724" />
            <text
              x="263.3"
              y="261.5"
              textAnchor="middle"
              fill="#FDE68A"
              fontSize="4.8"
              fontWeight="800"
              transform="rotate(-90 263.3 261.5)"
            >
              BẬC THANG
            </text>

            <rect x="164" y="266" width="94" height="21.5" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.85" opacity="0.9" />
            <text x="166.5" y="274.5" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
              B5
            </text>
            <text x="166.5" y="283.5" fill="#FFFFFF" fontSize="6.4" fontWeight="800">
              B6
            </text>

            <rect x="197" y="289" width="60" height="30" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.85" opacity="0.9" />
            <text x="200" y="296.5" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B1</text>
            <text x="200" y="306" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B2</text>
            <text x="200" y="315.5" fill="#FFFFFF" fontSize="6.3" fontWeight="800">B3</text>

            {/* === CENTER: UNIFIED A1–A2 (3 FRONT ROWS), GOLDEN LƯỚI VÕNG BANNER BELOW A2, B1–B3, B4, E0–E5 === */}
            <rect
              x="270"
              y="234"
              width="234"
              height="34"
              rx="4"
              fill="#071952"
              stroke={hasVVIP ? '#EC008C' : '#60A5FA'}
              strokeWidth="1.05"
            />
            <text x="273" y="248" fill={hasVVIP ? '#F9A8D4' : '#FFFFFF'} fontSize="6.8" fontWeight="900">A1</text>
            <text x="273" y="262.5" fill={hasVVIP ? '#F9A8D4' : '#FFFFFF'} fontSize="6.8" fontWeight="900">A2</text>

            {/* Golden LƯỚI VÕNG banner cleanly BELOW A2 (zero overlapping seats, exact official NEW layout!) */}
            <rect x="282" y="271.5" width="194" height="13" rx="2.5" fill="#FACC15" opacity="0.97" />
            <text x="379" y="280.5" textAnchor="middle" fill="#0F172A" fontSize="7.4" fontWeight="900" letterSpacing="0.8">
              LƯỚI VÕNG
            </text>

            <rect x="270" y="288" width="254" height="31" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            <rect x="270" y="335" width="268" height="28" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.9" />
            <text x="273" y="351" fill="#FFFFFF" fontSize="7.4" fontWeight="800">B4</text>

            {/* E0 – E5 Center Floor 2 */}
            <rect x="180" y="371" width="363" height="73" rx="5" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
            {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
              <text key={lbl} x="183" y={381.5 + idx * 11.2} fill="#FFFFFF" fontSize="6.6" fontWeight="800">
                {lbl}
              </text>
            ))}

            {/* E12 – E7 Left Floor 3 */}
            <rect x="87" y="297" width="68" height="145" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
            {[
              { lbl: 'E12', x: 94 },
              { lbl: 'E11', x: 104.5 },
              { lbl: 'E10', x: 115 },
              { lbl: 'E9', x: 125.5 },
              { lbl: 'E8', x: 136 },
              { lbl: 'E7', x: 146.5 },
            ].map((col) => (
              <text key={col.lbl} x={col.x} y="438" textAnchor="middle" fill="#DBEAFE" fontSize="5.4" fontWeight="800">
                {col.lbl}
              </text>
            ))}

            {/* === RIGHT WING: A7–A9, TẦNG 1 C, D1–D2 (CLEANLY ABOVE LỐI ĐI!), D3–D10 (CONTINUOUS D10!) === */}
            <text x="431" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A7</text>
            <text x="442" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A8</text>
            <text x="453" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A9</text>

            <rect x="476" y="96" width="45" height="74" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="1" opacity="0.92" />
            <text x="498.5" y="84" textAnchor="middle" fill="#BFDBFE" fontSize="5.4" fontWeight="700">
              TẦNG 1
            </text>
            <text x="498.5" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="8.8" fontWeight="900">
              C
            </text>

            {/* D1–D2 positioned cleanly ABOVE white LỐI ĐI */}
            <rect x="477" y="189" width="46" height="24" rx="3.5" fill="#05174D" stroke="#60A5FA" strokeWidth="0.9" opacity="0.95" />
            <text x="474" y="198" textAnchor="end" fill="#FFFFFF" fontSize="6.4" fontWeight="800">D1</text>
            <text x="474" y="208" textAnchor="end" fill="#FFFFFF" fontSize="6.4" fontWeight="800">D2</text>

            {/* D3–D10 Steep Right Grandstand + Horizontal LỐI ĐI stopping cleanly before continuous D10! */}
            <rect x="533" y="45" width="83" height="173" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="0.95" opacity="0.92" />
            <rect x="534" y="133.5" width="69" height="10" rx="1.5" fill="#2A5BD0" opacity="0.95" />
            <text x="568.5" y="140.8" textAnchor="middle" fill="#FFFFFF" fontSize="6.2" fontWeight="800">
              LỐI ĐI
            </text>
            <text x="574" y="227" textAnchor="middle" fill="#0F172A" fontSize="6.6" fontWeight="900">
              D3 – D10
            </text>

            {/* Right CẦU THANG blocks (upper & lower, matching official map) */}
            <rect x="574" y="239" width="26" height="70" rx="3.5" fill="#6D4724" opacity="0.94" />
            <text
              x="587"
              y="274"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="7.4"
              fontWeight="900"
              letterSpacing="0.8"
              transform="rotate(-90 587 274)"
            >
              CẦU THANG
            </text>

            <rect x="554" y="366" width="66" height="22" rx="3.5" fill="#6D4724" opacity="0.94" />
            <text x="587" y="380" textAnchor="middle" fill="#FFFFFF" fontSize="7.6" fontWeight="900" letterSpacing="0.5">
              CẦU THANG
            </text>

            {/* Luminous Champagne-Gold Architectural Spotlight Frame on Active Zone */}
            {filterZone !== 'ALL' && ZONE_CAMERA_SPECS[filterZone] && (
              <g className="pointer-events-none">
                {ZONE_CAMERA_SPECS[filterZone].highlights.map((hl, idx) => (
                  <g key={idx}>
                    <rect
                      x={hl.x - 1.5}
                      y={hl.y - 1.5}
                      width={hl.w + 3}
                      height={hl.h + 3}
                      rx={(hl.rx ?? 4) + 1}
                      fill="#E8B951"
                      fillOpacity="0.06"
                      stroke="#E8B951"
                      strokeOpacity="0.32"
                      strokeWidth="3.2"
                    />
                    <rect
                      x={hl.x}
                      y={hl.y}
                      width={hl.w}
                      height={hl.h}
                      rx={hl.rx ?? 4}
                      fill="none"
                      stroke="#F9DE91"
                      strokeOpacity="0.92"
                      strokeWidth="1.35"
                    />
                  </g>
                ))}
              </g>
            )}

            {/* === ALL 869 CRISP ROUNDED-SQUARE SEATS (SYNCED 1:1 WITH POS: PURE BLACK = SOLD!) === */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const eff = getEffectiveSeatPricing(show, seat, overrides);
              const isSold = status === 'sold';
              const isBlocked = status === 'unavailable';
              const isInCart = cartSet.has(seat.id) && !isSold && !isBlocked;
              const isHeldOther = status === 'reserved' && !isInCart;
              const isActive = activeSeatId === seat.id;
              const isHovered = hoveredSeatId === seat.id;
              const { x: sx, y: sy } = getVisualSeatXY(seat);

              const matchesFilter =
                (filterTier === 'ALL' || eff.tier === filterTier) &&
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                (!onlyAvailable || status === 'available' || isInCart) &&
                (!queryNorm || seat.id.toUpperCase().includes(queryNorm));

              // Whenever a specific zone is selected (Desktop, Tablet & Mobile), lock seat interaction
              // strictly to that zone so dimmed neighboring seats can never be accidentally tapped!
              const isOutsideSelectedZone = filterZone !== 'ALL' && seat.zoneLabel !== filterZone;

              const tierColor = getShowTierColor(show, eff.tier);
              const fill = isInCart
                ? '#F9DE91'
                : isSold
                  ? '#050505'
                  : isHeldOther
                    ? '#D97706'
                    : isBlocked
                      ? '#94A3B8'
                      : tierColor;

              const stroke = isInCart
                ? '#FFFFFF'
                : (isActive || isHovered) && !isOutsideSelectedZone
                  ? '#FFFFFF'
                  : isSold
                    ? '#71717A'
                    : isHeldOther
                      ? '#FEF08A'
                      : isBlocked
                        ? '#E2E8F0'
                        : 'rgba(255,255,255,0.24)';

              // Keep seat dimensions strictly constant within cell pitch so adjacent seats never overlap
              const boxW = 6.6;
              const boxH = 5.8;
              const halfW = boxW / 2;
              const halfH = boxH / 2;
              const isTwoDigit = seat.seatNumber >= 10;

              return (
                <g
                  key={seat.id}
                  className={
                    isOutsideSelectedZone
                      ? 'pointer-events-none'
                      : isSold || isBlocked || isHeldOther
                        ? 'cursor-not-allowed'
                        : 'cursor-pointer'
                  }
                  style={isOutsideSelectedZone ? { pointerEvents: 'none' } : undefined}
                  opacity={matchesFilter ? (isBlocked ? 0.92 : 1) : 0.14}
                  onMouseEnter={() => {
                    if (!isOutsideSelectedZone) setHoveredSeat(seat.id);
                  }}
                  onMouseLeave={() => {
                    if (!isOutsideSelectedZone) setHoveredSeat(null);
                  }}
                  onClick={(e) => {
                    if (calibrateMode || isOutsideSelectedZone) return;
                    e.stopPropagation();
                    if (suppressClickRef.current) return;
                    focusSeat(seat.id, true);
                    if (status === 'available' || isInCart) {
                      void toggleSeatInCart(seat.id);
                    }
                    onSeatPicked?.(seat.id);
                  }}
                  onDoubleClick={(e) => {
                    if (calibrateMode || isOutsideSelectedZone) return;
                    e.stopPropagation();
                    enterSeatView(seat.id);
                  }}
                >
                  <rect
                    x={sx - halfW}
                    y={sy - halfH}
                    width={boxW}
                    height={boxH}
                    rx={1.35}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={
                      isInCart || ((isActive || isHovered) && !isOutsideSelectedZone)
                        ? 0.72
                        : isSold
                          ? 0.55
                          : 0.32
                    }
                  />
                  {isSold ? (
                    <path
                      d={`M${sx - 1.65} ${sy - 1.65} L${sx + 1.65} ${sy + 1.65} M${sx + 1.65} ${sy - 1.65} L${sx - 1.65} ${sy + 1.65}`}
                      stroke="#D4D4D8"
                      strokeWidth="0.75"
                      className="pointer-events-none"
                    />
                  ) : (
                    <text
                      x={sx}
                      y={sy + 0.15}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isInCart || isBlocked ? '#0F172A' : '#FFFFFF'}
                      fontSize={isTwoDigit ? '3.15' : '3.55'}
                      fontWeight="700"
                      letterSpacing={isTwoDigit ? '-0.18' : '0'}
                      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
                      className="pointer-events-none select-none"
                    >
                      {seat.seatNumber}
                    </text>
                  )}
                  <title>{(() => {
                    const zi = getSeatZoneInfo(seat, eff.tier);
                    return `${seat.id} (Khu ${formatDisplayZoneLabel(seat.zoneLabel)} • ${eff.tier} • ${eff.price.toLocaleString('vi-VN')}đ) — ${zi.compactLine} — ${
                      isInCart
                        ? 'Đang chọn (giữ chỗ)'
                        : status === 'available'
                          ? 'Còn trống (Chạm để chọn • Nhấn đúp ngồi thử 3D)'
                          : isSold
                            ? 'Đã có khách đặt'
                            : isBlocked
                              ? 'Ghế dự phòng / Tạm khóa'
                              : 'Đang có khách giữ chỗ'
                    }`;
                  })()}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {/* === HIDDEN ?calibrate=1 ZONE CAMERA CALIBRATION HUD (Invisible to normal customers!) === */}
        {calibrateMode && (
          <>
            {/* Faint center crosshair so owner can eyeball alignment effortlessly */}
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center opacity-40">
              <div className="relative w-5 h-5">
                <span className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-[#F9DE91]" />
                <span className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-[#F9DE91]" />
              </div>
            </div>

            {/* Compact 2-Row Calibration Dock at top of 2D canvas */}
            <div
              className="absolute top-2 inset-x-2 z-30 rounded-xl bg-[#050C1F]/90 backdrop-blur-md border border-[#E8B951]/55 shadow-[0_10px_30px_rgba(0,0,0,0.65)] px-2 py-1.5 flex flex-col gap-1.5"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* Row 1: Active Zone | Live Zoom & Center | Fine +/- | Close */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-[#E8B951] text-[#141008] text-[10px] font-extrabold truncate max-w-[104px]">
                    {filterZone === 'ALL' ? 'Tất cả' : filterZone}
                  </span>
                  {savedCalibs[filterZone] && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                      <Check className="w-3 h-3" /> Đã lưu
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-white/75 tabular-nums truncate">
                    {zoom.toFixed(2)}x • {Math.round(vbCx - pan.x)},{Math.round(vbCy - pan.y)}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      hasManualCameraRef.current = true;
                      setZoom((z) => Math.max(0.85, Number((z - 0.1).toFixed(2))));
                    }}
                    className="w-6 h-6 rounded-md bg-white/10 text-white flex items-center justify-center active:scale-95"
                    aria-label="Thu nhỏ 0.1x"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hasManualCameraRef.current = true;
                      setZoom((z) => Math.min(4.5, Number((z + 0.1).toFixed(2))));
                    }}
                    className="w-6 h-6 rounded-md bg-white/10 text-white flex items-center justify-center active:scale-95"
                    aria-label="Phóng to 0.1x"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleExitCalibrateMode}
                    className="w-6 h-6 rounded-md bg-white/[0.08] text-white/70 flex items-center justify-center active:scale-95"
                    title="Tắt chế độ căn chỉnh"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Row 2: Prev/Next Zone | Save Zone | Reset Zone | Copy JSON */}
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCalibStepZone(-1)}
                    className="px-1.5 py-1 rounded-lg bg-white/[0.08] text-white/90 text-[10px] font-bold flex items-center active:scale-95"
                    title="Khu trước"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCalibStepZone(1)}
                    className="px-1.5 py-1 rounded-lg bg-white/[0.08] text-white/90 text-[10px] font-bold flex items-center active:scale-95"
                    title="Khu sau"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  {savedCalibs[filterZone] && (
                    <button
                      type="button"
                      onClick={handleCalibResetZone}
                      className="px-1.5 py-1 rounded-lg bg-white/[0.06] border border-white/15 text-white/75 text-[10px] font-semibold flex items-center gap-0.5 active:scale-95"
                      title="Đặt lại mặc định khu này"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCalibSaveCurrentZone}
                    className="px-2.5 py-1 rounded-lg bg-[#E8B951] text-[#141008] text-[10.5px] font-extrabold flex items-center gap-1 active:scale-95 shadow-sm"
                  >
                    <Save className="w-3 h-3" />
                    <span>Lưu khu này</span>
                  </button>
                  <button
                    type="button"
                    disabled={Object.keys(savedCalibs).length === 0}
                    onClick={() => void handleCalibCopyJson()}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 active:scale-95 border ${
                      Object.keys(savedCalibs).length > 0
                        ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                        : 'bg-white/[0.04] border-white/10 text-white/35 cursor-not-allowed'
                    }`}
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy ({Object.keys(savedCalibs).length})</span>
                  </button>
                </div>
              </div>

              {calibToast && (
                <div className="text-[10px] font-bold text-[#F9DE91] text-center bg-[#E8B951]/[0.14] rounded py-0.5">
                  ✓ {calibToast}
                </div>
              )}
            </div>

            {/* Fallback selectable JSON sheet (if iOS Safari blocks programmatic clipboard) */}
            {calibExportJson && (
              <div
                className="absolute inset-2 z-40 rounded-xl bg-[#040B1C]/[0.97] border border-[#E8B951]/60 p-2.5 flex flex-col gap-2 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-[#F9DE91]">
                  <span>Chọn tất cả &amp; Sao chép gửi lại cho mình:</span>
                  <button
                    type="button"
                    onClick={() => setCalibExportJson(null)}
                    className="p-1 rounded bg-white/10 text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  readOnly
                  value={calibExportJson}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 w-full rounded-lg bg-black/60 border border-white/15 p-2 text-[10.5px] font-mono text-emerald-200 resize-none focus:outline-none"
                />
              </div>
            )}
          </>
        )}

        {/* === MOBILE HERO OVERLAY: Clean uncluttered map (only show lifecycle badge if show is non-bookable) === */}
        {mobileHero && statusBadge && (
          <div className="pointer-events-none absolute bottom-2 left-2.5 z-10">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md shadow-lg ${statusBadge.className}`}
            >
              {statusBadge.label}
            </span>
          </div>
        )}

        {/* === FLOATING GLASS OVERLAYS (Desktop Popup Mode — Zero Top Bar, Max 2D Map Space!) === */}
        {fillHeight && !mobileHero && (
          <>
            {/* Bottom-left floating live availability pill (+ drag hint when zoomed) over open bottom-left sky */}
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-full bg-[#05102E]/80 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-[#BFDBFE] flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.45)] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {stats.available}/{stats.total} trống
              </span>
              {zoom > 1.05 && (
                <span className="px-2 py-1 rounded-full bg-[#05102E]/78 backdrop-blur-md border border-[#E8B951]/35 text-[10px] font-medium text-[#F9DE91] shadow-lg">
                  Kéo để di chuyển
                </span>
              )}
            </div>

            {/* Bottom-right floating frosted-glass Zoom Control Capsule over open bottom-right space */}
            <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#05102E]/82 backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.08] text-[11px] font-bold text-[#F9DE91] tabular-nums select-none">
                {zoom.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={zoomInStep}
                title="Phóng to sơ đồ 2D"
                aria-label="Phóng to sơ đồ 2D"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={zoomOutStep}
                title="Thu nhỏ sơ đồ 2D"
                aria-label="Thu nhỏ sơ đồ 2D"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetView}
                title="Đặt lại sơ đồ 2D"
                aria-label="Đặt lại sơ đồ 2D"
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  zoom > 1.05
                    ? 'bg-[#E8B951]/25 hover:bg-[#E8B951]/40 text-[#F9DE91]'
                    : 'bg-white/10 hover:bg-white/20 text-white/85'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        {!mobileHero && !fillHeight && zoom > 1.05 && (
          <div className="pointer-events-none absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/65 text-[9px] text-[#F9DE91] flex items-center gap-1">
            <Maximize2 className="w-2.5 h-2.5" /> {zoom.toFixed(1)}x (Kéo để di chuyển)
          </div>
        )}
      </div>

      {/* Compact 1-line Official Zone Info Strip when customer filters a specific zone */}
      {(() => {
        const zoneDesc = getMacroZoneDescription(filterZone);
        if (!zoneDesc) return null;
        return (
          <div
            className={`shrink-0 flex items-center gap-1.5 border-t border-white/10 px-2.5 py-1 text-[10px] leading-snug ${
              zoneDesc.limitedSightline
                ? 'bg-amber-950/55 text-amber-200/95'
                : 'bg-[#071538]/95 text-white/75'
            }`}
          >
            <span className="font-bold text-[#F9DE91] shrink-0">{zoneDesc.title}:</span>
            <span className="truncate">{zoneDesc.note}</span>
            <span className="ml-auto shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-semibold text-white/80">
              {zoneDesc.shelterLabel}
            </span>
          </div>
        );
      })()}

      {/* Bottom Legend Bar: Single Slim Row on Desktop Popup (`fillHeight`) & Mobile Hero (`mobileHero`); Original 2-Row on Drawer/Admin */}
      {fillHeight && !mobileHero ? (
        <div className="shrink-0 flex items-center justify-between gap-3 border-t border-white/10 bg-[#051032]/95 px-3 py-1.5 text-[10.5px]">
          <div className="flex items-center gap-3 text-white/80 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-zinc-500 bg-black" />
              Đã đặt ({stats.sold})
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-yellow-200 bg-amber-600" />
              Đang giữ ({stats.held})
            </span>
            {stats.blocked > 0 && (
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-slate-200 bg-[#94A3B8]" />
                Dự phòng ({stats.blocked})
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-[#F9DE91]">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-[#F9DE91] bg-[#F9DE91]" />
              Đang chọn ({cartSeatIds.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {activeTiers.map((tier) => {
              const price = show.tierPrices[tier];
              const isSelected = filterTier === tier;
              const isDimmed = filterTier !== 'ALL' && !isSelected;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setFilterTier(isSelected ? 'ALL' : tier)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] transition cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-white/[0.12] border-[#F9DE91]/70 shadow-sm'
                      : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]'
                  } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: getShowTierColor(show, tier) }}
                  />
                  <span className="font-bold text-white">{TIER_META[tier].shortLabel}</span>
                  <span className="font-bold text-[#F9DE91] tabular-nums">
                    {price.toLocaleString('vi-VN')}đ
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : mobileHero ? (
        <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/10 bg-[#051032]/95 px-2.5 py-1.5 text-[10px]">
          {/* Clickable 1-line Tier Filter Chips */}
          {activeTiers.map((tier) => {
            const price = show.tierPrices[tier];
            const priceK = Math.round(price / 1000);
            const priceLabel =
              priceK >= 1000
                ? `${(priceK / 1000).toFixed(priceK % 1000 === 0 ? 0 : 1)}tr`
                : `${priceK}k`;
            const isSelected = filterTier === tier;
            const isDimmed = filterTier !== 'ALL' && !isSelected;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setFilterTier(isSelected ? 'ALL' : tier)}
                className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border transition active:scale-95 ${
                  isSelected
                    ? 'bg-white/[0.14] border-[#F9DE91]/75 shadow-sm'
                    : 'bg-white/[0.05] border-white/[0.08]'
                } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
              >
                <span
                  className="w-2 h-2 rounded-[2.5px] shrink-0"
                  style={{ backgroundColor: getShowTierColor(show, tier) }}
                />
                <span className="font-bold text-white leading-none">{TIER_META[tier].shortLabel}</span>
                <span className="font-bold text-[#F9DE91] tabular-nums leading-none">{priceLabel}</span>
              </button>
            );
          })}

          <span className="w-px h-3.5 bg-white/15 shrink-0 mx-0.5" aria-hidden="true" />

          {/* Compact Live Seat Status Dots */}
          <div className="shrink-0 flex items-center gap-2 text-[10px] text-white/80 whitespace-nowrap tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-[2.5px] border border-zinc-500 bg-black" />
              Đã đặt {stats.sold}
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <span className="inline-block h-2 w-2 rounded-[2.5px] border border-yellow-200 bg-amber-600" />
              Giữ {stats.held}
            </span>
            {stats.blocked > 0 && (
              <span className="inline-flex items-center gap-1 text-slate-300">
                <span className="inline-block h-2 w-2 rounded-[2.5px] border border-slate-200 bg-[#94A3B8]" />
                Dự phòng {stats.blocked}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[#F9DE91]">
              <span className="inline-block h-2 w-2 rounded-[2.5px] border border-[#F9DE91] bg-[#F9DE91]" />
              Chọn {cartSeatIds.length}
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* Live Seat Status Strip (Matches Admin POS 2D Map 1:1) */}
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-white/10 bg-[#051032]/95 px-2.5 py-1 text-[10px] text-white/85">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-zinc-500 bg-black" />
              Đen: Đã đặt ({stats.sold})
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-yellow-200 bg-amber-600" />
              Đang giữ ({stats.held})
            </span>
            {stats.blocked > 0 && (
              <span className="inline-flex items-center gap-1 text-slate-300">
                <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-slate-200 bg-[#94A3B8]" />
                Dự phòng ({stats.blocked})
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[#F9DE91]">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] border border-[#F9DE91] bg-[#F9DE91]" />
              Đang chọn ({cartSeatIds.length})
            </span>
          </div>

          {/* Interactive Ticket Tier Legend (Drawer / Admin!) */}
          {(() => {
            const gridColsClass =
              activeTiers.length === 1
                ? 'grid-cols-1'
                : activeTiers.length === 2
                  ? 'grid-cols-2'
                  : activeTiers.length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-4';
            return (
              <div className={`border-t border-white/10 grid ${gridColsClass} shrink-0 gap-1 px-2.5 py-2 bg-[#060F28]/95`}>
                {activeTiers.map((tier) => {
                  const price = show.tierPrices[tier];
                  const priceK = Math.round(price / 1000);
                  const isSelected = filterTier === tier;
                  const isDimmed = filterTier !== 'ALL' && !isSelected;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setFilterTier(isSelected ? 'ALL' : tier)}
                      className={`flex flex-col items-start px-1.5 py-1 rounded-lg border transition text-left min-w-0 cursor-pointer active:scale-[0.97] ${
                        isSelected
                          ? 'bg-white/[0.12] border-[#F9DE91]/70 shadow-sm'
                          : 'bg-white/[0.03] border-transparent hover:bg-white/[0.07]'
                      } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0 shadow-sm"
                          style={{ backgroundColor: getShowTierColor(show, tier) }}
                        />
                        <span className="text-[10px] text-white truncate font-bold leading-none">
                          {TIER_META[tier].shortLabel}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-semibold pl-4 mt-0.5 text-[#F9DE91] leading-none truncate">
                        {priceK >= 1000
                          ? `${(priceK / 1000).toFixed(priceK % 1000 === 0 ? 0 : 1)}tr`
                          : `${priceK}k`}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
