import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Eye,
  Home,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Umbrella,
} from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import type { SeatRecord, SeatStatus, SeatStatusFilter, TicketTier } from '@/types/venue';

export interface InteractiveSeatMap2DProps {
  compact?: boolean;
  variant?: 'hero' | 'compact';
  onSeatPicked?: (seatId: string) => void;
  className?: string;
}

const VB_X = -8;
const VB_Y = 18;
const VB_WIDTH = 652;
const VB_HEIGHT = 436;
const CENTER_X = VB_X + VB_WIDTH / 2;
const CENTER_Y = VB_Y + VB_HEIGHT / 2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;
const DRAG_THRESHOLD_PX = 6;

/** Daylight high-contrast architectural tier palette (WCAG AA+ on white/alabaster decks) */
const MAP_TIER_VISUAL: Record<
  TicketTier,
  { fill: string; backrest: string; border: string }
> = {
  VVIP: {
    fill: '#C0267D',
    backrest: '#F472B6',
    border: 'rgba(131, 24, 67, 0.42)',
  },
  VIP: {
    fill: '#DC2626',
    backrest: '#FCA5A5',
    border: 'rgba(153, 27, 27, 0.42)',
  },
  Standard: {
    fill: '#2563EB',
    backrest: '#93C5FD',
    border: 'rgba(30, 64, 175, 0.42)',
  },
  Economy: {
    fill: '#B45309',
    backrest: '#FCD34D',
    border: 'rgba(120, 53, 15, 0.42)',
  },
};

const QUICK_ZONE_PRESETS: Array<{
  id: string;
  label: string;
  zones: string[];
}> = [
  { id: 'all', label: 'Toàn cảnh', zones: [] },
  { id: 'vvip', label: 'A1–A2 & LV', zones: ['A1 - A2', 'Lưới võng trung tâm'] },
  { id: 'cliff-a', label: 'Lưới A3–A6', zones: ['A3 (Lưới)', 'A4 - A5', 'A6'] },
  { id: 'zone-c', label: 'A7–A9 & C', zones: ['A7 - A9', 'C (Trong nhà)'] },
  { id: 'zone-b', label: 'Khu B', zones: ['B1 - B4', 'B5 - B6', 'B7 - B12'] },
  { id: 'zone-d', label: 'Khán đài D', zones: ['D1 - D2', 'D3 - D10'] },
  { id: 'zone-e', label: 'Tầng 2–3 (E)', zones: ['E0 - E5', 'E7 - E12'] },
];

const FAIRY_STRING_BULBS: Array<{ x: number; y: number; r: number }> = [
  { x: 256, y: 108, r: 1.3 },
  { x: 222, y: 98, r: 1.15 },
  { x: 186, y: 92, r: 1.2 },
  { x: 146, y: 94, r: 1.1 },
  { x: 104, y: 102, r: 1.2 },
  { x: 62, y: 112, r: 1.1 },
  { x: 420, y: 104, r: 1.3 },
  { x: 454, y: 90, r: 1.2 },
  { x: 490, y: 72, r: 1.15 },
  { x: 526, y: 52, r: 1.1 },
  { x: 268, y: 158, r: 1.15 },
  { x: 214, y: 214, r: 1.1 },
  { x: 412, y: 158, r: 1.15 },
  { x: 468, y: 212, r: 1.1 },
];

const HYDRANGEA_DOTS: Array<{ x: number; y: number; fill: string; r: number }> = [
  { x: 288, y: 159, fill: '#93C5FD', r: 2.1 },
  { x: 294, y: 162, fill: '#F9A8D4', r: 1.9 },
  { x: 301, y: 164, fill: '#C4B5FD', r: 2.2 },
  { x: 308, y: 166, fill: '#93C5FD', r: 1.8 },
  { x: 315, y: 167, fill: '#FDE68A', r: 1.7 },
  { x: 361, y: 167, fill: '#F9A8D4', r: 1.8 },
  { x: 368, y: 166, fill: '#93C5FD', r: 2.1 },
  { x: 375, y: 164, fill: '#C4B5FD', r: 2.0 },
  { x: 382, y: 162, fill: '#F9A8D4', r: 1.9 },
  { x: 388, y: 159, fill: '#93C5FD', r: 2.1 },
];

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function clampPan(px: number, py: number, z: number): { x: number; y: number } {
  if (z <= 1.005) return { x: 0, y: 0 };
  const maxPanX = Math.min(325, (VB_WIDTH / 2) * (z - 1));
  const maxPanY = Math.min(225, (VB_HEIGHT / 2) * (z - 1));
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, px)),
    y: Math.max(-maxPanY, Math.min(maxPanY, py)),
  };
}

function matchesStatusFilter(status: SeatStatus, filter: SeatStatusFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'available') return status === 'available';
  if (filter === 'reserved') return status === 'reserved';
  if (filter === 'sold') return status === 'sold' || status === 'unavailable';
  return true;
}

function matchesSearchQuery(seat: SeatRecord, queryNorm: string): boolean {
  if (!queryNorm) return true;
  const corpus = `${seat.id} | ${seat.groupCode} | KHU ${seat.groupCode} | KHU ${seat.section} | ${seat.zoneLabel} | KHU ${seat.zoneLabel}`.toUpperCase();
  return corpus.includes(queryNorm);
}

function getStatusLabel(status: SeatStatus, isInCart: boolean): string {
  if (isInCart) return 'Đang chọn';
  switch (status) {
    case 'available':
      return 'Còn trống';
    case 'reserved':
      return 'Đang giữ chỗ';
    case 'sold':
      return 'Đã bán';
    case 'unavailable':
      return 'Tạm khóa';
    default:
      return 'Đang chọn';
  }
}

function getShelterLabel(shelter: 'covered' | 'semi-covered' | 'open-air'): string {
  if (shelter === 'covered') return 'Có mái che';
  if (shelter === 'semi-covered') return 'Bán mái che';
  return 'Ngoài trời';
}

function getSeatFacingOn2D(groupCode: string): 'up' | 'right' | 'left' {
  if (
    groupCode === 'A6' ||
    groupCode.startsWith('B7') ||
    groupCode.startsWith('B8') ||
    groupCode.startsWith('B9') ||
    groupCode.startsWith('B10') ||
    groupCode.startsWith('B11') ||
    groupCode.startsWith('B12') ||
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

function getSvgRenderMetrics(svgEl: SVGSVGElement | null) {
  if (!svgEl) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.min(rect.width / VB_WIDTH, rect.height / VB_HEIGHT);
  const renderedW = VB_WIDTH * scale;
  const renderedH = VB_HEIGHT * scale;
  return {
    scale,
    offsetX: rect.left + (rect.width - renderedW) / 2,
    offsetY: rect.top + (rect.height - renderedH) / 2,
  };
}

function clientToSvg(
  clientX: number,
  clientY: number,
  svgEl: SVGSVGElement | null
): { x: number; y: number } {
  const { scale, offsetX, offsetY } = getSvgRenderMetrics(svgEl);
  if (scale <= 0) return { x: CENTER_X, y: CENTER_Y };
  return {
    x: VB_X + (clientX - offsetX) / scale,
    y: VB_Y + (clientY - offsetY) / scale,
  };
}

/**
 * Art-Directed Interactive 2D Architectural Venue & Seat Map
 * ("SƠ ĐỒ KHÁN ĐÀI MƠ MÀNG SHOW TAM ĐẢO" — 876 seats across 45 groups, zero overlap)
 */
export function InteractiveSeatMap2D({
  compact = false,
  variant = 'hero',
  onSeatPicked,
  className,
}: InteractiveSeatMap2DProps) {
  const isCompact = compact || variant === 'compact';

  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const activeSeatId = useVenueStore((s) => s.activeSeatId);
  const hoveredSeatId = useVenueStore((s) => s.hoveredSeatId);
  const cartSeatIds = useVenueStore((s) => s.cartSeatIds);
  const filterTier = useVenueStore((s) => s.filterTier);
  const filterZone = useVenueStore((s) => s.filterZone);
  const filterStatus = useVenueStore((s) => s.filterStatus);
  const onlyAvailable = useVenueStore((s) => s.onlyAvailable);
  const searchQuery = useVenueStore((s) => s.searchQuery);
  const experienceMode = useVenueStore((s) => s.experienceMode);
  const map2DFocusRequest = useVenueStore((s) => s.map2DFocusRequest);

  const focusSeat = useVenueStore((s) => s.focusSeat);
  const enterSeatView = useVenueStore((s) => s.enterSeatView);
  const setHoveredSeat = useVenueStore((s) => s.setHoveredSeat);
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);
  const setFilterTier = useVenueStore((s) => s.setFilterTier);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [activeQuickPreset, setActiveQuickPreset] = useState<string>('all');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewRef = useRef<{ zoom: number; pan: { x: number; y: number } }>({
    zoom: 1,
    pan: { x: 0, y: 0 },
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'idle' | 'single' | 'pinch';
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    didDrag: boolean;
    suppressClickUntil: number;
    prevPinchDist: number;
    prevPinchMidSvg: { x: number; y: number };
  }>({
    mode: 'idle',
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
    didDrag: false,
    suppressClickUntil: 0,
    prevPinchDist: 0,
    prevPinchMidSvg: { x: CENTER_X, y: CENTER_Y },
  });
  const lastFocusSeqRef = useRef<number>(map2DFocusRequest.seq);

  const commitView = useCallback((rawZoom: number, rawPan: { x: number; y: number }) => {
    const nextZoom = rawZoom <= 1.01 ? 1 : clampZoom(rawZoom);
    const nextPan = nextZoom <= 1.01 ? { x: 0, y: 0 } : clampPan(rawPan.x, rawPan.y, nextZoom);
    viewRef.current = { zoom: nextZoom, pan: nextPan };
    setZoom(nextZoom);
    setPan(nextPan);
    if (nextZoom <= 1.01) {
      setActiveQuickPreset('all');
    }
  }, []);

  const resetView = useCallback(() => {
    setActiveQuickPreset('all');
    commitView(1, { x: 0, y: 0 });
  }, [commitView]);

  const stepZoom = useCallback(
    (delta: number) => {
      const { zoom: z0, pan: p0 } = viewRef.current;
      const nextZoom = clampZoom(z0 + delta);
      commitView(nextZoom, p0);
    },
    [commitView]
  );

  const zoomToZones = useCallback(
    (zoneLabels: string[], presetId?: string) => {
      if (zoneLabels.length === 0) {
        resetView();
        return;
      }
      const zoneSet = new Set(zoneLabels);
      const zoneSeats = ALL_SEATS.filter((s) => zoneSet.has(s.zoneLabel));
      if (zoneSeats.length === 0) return;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const s of zoneSeats) {
        if (s.map2D.x < minX) minX = s.map2D.x;
        if (s.map2D.x > maxX) maxX = s.map2D.x;
        if (s.map2D.y < minY) minY = s.map2D.y;
        if (s.map2D.y > maxY) maxY = s.map2D.y;
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const spanX = Math.max(64, maxX - minX + 68);
      const spanY = Math.max(64, maxY - minY + 68);
      const fitZoom = Math.min(VB_WIDTH / spanX, VB_HEIGHT / spanY);
      const targetZoom = Math.max(1.65, Math.min(2.65, fitZoom));
      if (presetId) {
        setActiveQuickPreset(presetId);
      }
      commitView(targetZoom, {
        x: CENTER_X - cx,
        y: CENTER_Y - cy,
      });
    },
    [commitView, resetView]
  );

  // Native non-passive wheel listener to zoom toward mouse cursor smoothly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { zoom: z0, pan: p0 } = viewRef.current;
      const normDelta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      const clampedDelta = Math.max(-180, Math.min(180, normDelta));
      const factor = Math.pow(0.9978, clampedDelta);
      let nextZoom = clampZoom(z0 * factor);
      if (nextZoom < 1.03 && factor < 1) {
        nextZoom = 1;
      }

      if (nextZoom <= 1.005) {
        commitView(1, { x: 0, y: 0 });
        return;
      }

      const cursorSvg = clientToSvg(e.clientX, e.clientY, svgRef.current);
      const nextPan = {
        x: p0.x + (cursorSvg.x - CENTER_X) * (1 / nextZoom - 1 / z0),
        y: p0.y + (cursorSvg.y - CENTER_Y) * (1 / nextZoom - 1 / z0),
      };
      commitView(nextZoom, nextPan);
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, [commitView]);

  // Safety cleanup if a pointer is released outside the map surface
  useEffect(() => {
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.delete(e.pointerId);
      if (gestureRef.current.didDrag) {
        gestureRef.current.suppressClickUntil = performance.now() + 120;
      }
      if (pointersRef.current.size === 0) {
        gestureRef.current.mode = 'idle';
        gestureRef.current.didDrag = false;
      }
    };
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
    };
  }, []);

  // Programmatic zoom/pan sync from store (search, adjacent seats, zone focus)
  useEffect(() => {
    if (map2DFocusRequest.seq === 0 || map2DFocusRequest.seq === lastFocusSeqRef.current) return;
    lastFocusSeqRef.current = map2DFocusRequest.seq;

    if (map2DFocusRequest.seatId) {
      const seat = SEATS_BY_ID[map2DFocusRequest.seatId];
      if (!seat) return;
      const targetZoom = clampZoom(Math.max(2.45, viewRef.current.zoom));
      commitView(targetZoom, {
        x: CENTER_X - seat.map2D.x,
        y: CENTER_Y - seat.map2D.y,
      });
      return;
    }

    if (map2DFocusRequest.zoneLabel) {
      zoomToZones([map2DFocusRequest.zoneLabel]);
      return;
    }

    resetView();
  }, [map2DFocusRequest, commitView, resetView, zoomToZones]);

  const startPinchFromActivePointers = () => {
    const entries = Array.from(pointersRef.current.values());
    if (entries.length < 2) return;
    const [p1, p2] = entries;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const midSvg = clientToSvg((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, svgRef.current);
    gestureRef.current.mode = 'pinch';
    gestureRef.current.didDrag = true;
    gestureRef.current.prevPinchDist = dist;
    gestureRef.current.prevPinchMidSvg = midSvg;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      startPinchFromActivePointers();
      return;
    }

    gestureRef.current.mode = 'single';
    gestureRef.current.startClientX = e.clientX;
    gestureRef.current.startClientY = e.clientY;
    gestureRef.current.startPanX = viewRef.current.pan.x;
    gestureRef.current.startPanY = viewRef.current.pan.y;
    gestureRef.current.didDrag = false;
    gestureRef.current.suppressClickUntil = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const entries = Array.from(pointersRef.current.values());
      const [p1, p2] = entries;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midSvg = clientToSvg((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, svgRef.current);

      if (gestureRef.current.mode !== 'pinch') {
        startPinchFromActivePointers();
        return;
      }

      const prevDist = gestureRef.current.prevPinchDist;
      const prevMid = gestureRef.current.prevPinchMidSvg;
      if (prevDist > 4 && dist > 4) {
        const { zoom: z0, pan: p0 } = viewRef.current;
        const nextZoom = clampZoom(z0 * (dist / prevDist));
        const nextPan =
          nextZoom <= 1.005
            ? { x: 0, y: 0 }
            : {
                x: p0.x + (midSvg.x - CENTER_X) / nextZoom - (prevMid.x - CENTER_X) / z0,
                y: p0.y + (midSvg.y - CENTER_Y) / nextZoom - (prevMid.y - CENTER_Y) / z0,
              };
        commitView(nextZoom, nextPan);
      }
      gestureRef.current.prevPinchDist = dist;
      gestureRef.current.prevPinchMidSvg = midSvg;
      return;
    }

    if (gestureRef.current.mode === 'single') {
      const moveDist = Math.hypot(
        e.clientX - gestureRef.current.startClientX,
        e.clientY - gestureRef.current.startClientY
      );
      if (!gestureRef.current.didDrag && moveDist > DRAG_THRESHOLD_PX) {
        gestureRef.current.didDrag = true;
        if (viewRef.current.zoom > 1.02) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore if pointer is no longer active
          }
        }
      }

      if (gestureRef.current.didDrag && viewRef.current.zoom > 1.02) {
        const { scale } = getSvgRenderMetrics(svgRef.current);
        const denom = Math.max(0.1, scale * viewRef.current.zoom);
        const dx = (e.clientX - gestureRef.current.startClientX) / denom;
        const dy = (e.clientY - gestureRef.current.startClientY) / denom;
        commitView(viewRef.current.zoom, {
          x: gestureRef.current.startPanX + dx,
          y: gestureRef.current.startPanY + dy,
        });
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.delete(e.pointerId);

    if (gestureRef.current.didDrag) {
      gestureRef.current.suppressClickUntil = performance.now() + 120;
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      gestureRef.current.mode = 'single';
      gestureRef.current.startClientX = remaining.x;
      gestureRef.current.startClientY = remaining.y;
      gestureRef.current.startPanX = viewRef.current.pan.x;
      gestureRef.current.startPanY = viewRef.current.pan.y;
      gestureRef.current.didDrag = true;
      return;
    }

    if (pointersRef.current.size === 0) {
      gestureRef.current.mode = 'idle';
      gestureRef.current.didDrag = false;
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (gestureRef.current.didDrag && viewRef.current.zoom > 1.02) return;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current.mode = 'idle';
      gestureRef.current.didDrag = false;
    }
  };

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);
  const queryNorm = searchQuery.trim().replace(/\s+/g, ' ').toUpperCase();
  const effectiveStatusFilter: SeatStatusFilter =
    filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';

  const currentShow = useMemo(
    () => DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0],
    [selectedShowId]
  );

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    const availByTier: Record<TicketTier, number> = {
      VVIP: 0,
      VIP: 0,
      Standard: 0,
      Economy: 0,
    };
    for (const s of ALL_SEATS) {
      const st = statuses[s.id] ?? 'available';
      if (st === 'available') {
        availByTier[s.tier]++;
      }
      if (filterTier !== 'ALL' && s.tier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (!matchesSearchQuery(s, queryNorm)) continue;
      if (!matchesStatusFilter(st, effectiveStatusFilter)) continue;
      total++;
      if (st === 'available') available++;
    }
    return { total, available, availByTier };
  }, [statuses, filterTier, filterZone, effectiveStatusFilter, queryNorm]);

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const hoveredStatus: SeatStatus = hoveredSeat
    ? (statuses[hoveredSeat.id] ?? 'available')
    : 'available';
  const hoveredInCart = hoveredSeat ? cartSet.has(hoveredSeat.id) : false;

  const hitTargetRadius = isCompact ? 3.2 : 3.25;
  const showSeatNumbers = zoom >= 1.85;

  const handleZoneHeaderClick = (e: React.MouseEvent, zones: string[]) => {
    if (performance.now() < gestureRef.current.suppressClickUntil || gestureRef.current.didDrag) {
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    zoomToZones(zones);
  };

  return (
    <div
      className={`surface-card rounded-2xl overflow-hidden flex flex-col ${
        isCompact ? '' : 'flex-1 min-h-0 h-full'
      } ${className ?? ''}`}
    >
      {/* Top Studio Header + Quick-Zone Navigation */}
      <div className="px-2.5 xl:px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-200 shrink-0 bg-white">
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <span className="inline-flex items-center gap-1.5 min-w-0 text-[10.5px] xl:text-[11px] font-bold tracking-[0.03em] text-[#0F172A] uppercase">
            <Sparkles className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
            <span className="truncate">SƠ ĐỒ SÂN KHẤU MƠ MÀNG</span>
          </span>
          {!isCompact && (
            <span className="hidden 2xl:inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10.5px] font-medium text-slate-600 whitespace-nowrap tabular-nums shrink-0">
              876 ghế • 45 nhóm • Tam Đảo
            </span>
          )}
        </div>

        {/* Center Quick-Zone Zoom Pills (Hero Desktop/Tablet) */}
        {!isCompact && (
          <div className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
            {QUICK_ZONE_PRESETS.map((pz) => {
              const isSelected = activeQuickPreset === pz.id;
              return (
                <button
                  key={pz.id}
                  type="button"
                  onClick={() => zoomToZones(pz.zones, pz.id)}
                  className={`px-2 py-1 rounded-full text-[10.5px] font-semibold border whitespace-nowrap transition cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70 hover:text-[#0F172A]'
                  }`}
                >
                  {pz.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap mr-1 tabular-nums">
            {stats.available}/{stats.total} trống
          </span>
          <span className="text-[11px] font-mono font-semibold text-slate-800 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 tabular-nums">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => stepZoom(0.5)}
            disabled={zoom >= MAX_ZOOM - 0.01}
            title="Phóng to sơ đồ 2D"
            aria-label="Phóng to sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-35 text-slate-700 border border-slate-200 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepZoom(-0.5)}
            disabled={zoom <= MIN_ZOOM + 0.01}
            title="Thu nhỏ sơ đồ 2D"
            aria-label="Thu nhỏ sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-35 text-slate-700 border border-slate-200 transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="Đặt lại góc nhìn toàn cảnh 1.0x"
            aria-label="Đặt lại sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white hover:bg-slate-50 text-[#B45309] border border-slate-200 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan/Pinch Architectural SVG Canvas */}
      <div
        ref={viewportRef}
        style={{
          touchAction: 'none',
          backgroundColor: '#F2F4F7',
        }}
        className={`touch-map-surface relative w-full overflow-hidden ${
          isCompact ? 'h-[245px]' : 'flex-1 min-h-0'
        } ${zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerLeave}
      >
        <svg
          ref={svgRef}
          viewBox={`${VB_X} ${VB_Y} ${VB_WIDTH} ${VB_HEIGHT}`}
          style={{ overflow: 'visible' }}
          className="w-full h-full block"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Soft Daylight Stage Warmth Aura */}
            <radialGradient id="stageAura2d" cx="50%" cy="46%" r="58%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.14" />
              <stop offset="52%" stopColor="#FDE68A" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#F2F4F7" stopOpacity="0" />
            </radialGradient>

            {/* Acoustic Spotlight Fan Toward Audience Bowl */}
            <linearGradient id="spotlightFanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.08" />
              <stop offset="55%" stopColor="#CBD5E1" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#F2F4F7" stopOpacity="0" />
            </linearGradient>

            {/* Warm Cedar Wood Stage Deck Gradient */}
            <linearGradient id="cedarStageGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C88E58" />
              <stop offset="55%" stopColor="#B87D4B" />
              <stop offset="100%" stopColor="#A9703E" />
            </linearGradient>

            {/* Clean Architectural White/Alabaster Zone Deck */}
            <linearGradient id="zoneDeckGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F8FAFC" />
            </linearGradient>

            {/* VVIP Front Deck Subtle Rose-Tint Accent */}
            <linearGradient id="vvipDeckGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF5FA" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FDF2F8" />
            </linearGradient>

            {/* Indoor Glass Chalet Khu C */}
            <linearGradient id="chaletCabinGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F0F9FF" />
              <stop offset="100%" stopColor="#E0F2FE" />
            </linearGradient>

            {/* Crisp Architectural Slate Walkway */}
            <linearGradient id="promenadeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="50%" stopColor="#E9EEF5" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>

            {/* Warm Light Cedar Stairs & Bar */}
            <linearGradient id="walnutTimberGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D6A87C" />
              <stop offset="100%" stopColor="#B98456" />
            </linearGradient>

            {/* Woven Rope Net Pattern for Khu Lưới A3 & Lưới Võng LV */}
            <pattern
              id="wovenNetPattern"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="7" height="7" fill="#FFFBEB" />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="#D97706"
                strokeOpacity="0.28"
                strokeWidth="0.85"
                strokeDasharray="2 1.5"
              />
              <line
                x1="0"
                y1="0"
                x2="7"
                y2="0"
                stroke="#D97706"
                strokeOpacity="0.28"
                strokeWidth="0.85"
                strokeDasharray="2 1.5"
              />
            </pattern>

            {/* Cloud Stage Clip Path for Cedar Wood Planks */}
            <clipPath id="cloudStageClip">
              <path d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z" />
            </clipPath>
          </defs>

          <g
            transform={`translate(${CENTER_X + pan.x * zoom}, ${CENTER_Y + pan.y * zoom}) scale(${zoom}) translate(${-CENTER_X}, ${-CENTER_Y})`}
          >
            {/* ==============================================================
                LAYER 0: TAM ĐẢO VALLEY TOPOGRAPHIC CONTOURS (DAYLIGHT)
                ============================================================== */}
            <g pointerEvents="none">
              {/* Topographic Mountain Contour Arcs */}
              <path
                d="M -220 140 Q 90 12, 338 28 T 880 132"
                fill="none"
                stroke="#CBD5E1"
                strokeOpacity="0.85"
                strokeWidth="1"
              />
              <path
                d="M -240 185 Q 100 44, 338 56 T 900 176"
                fill="none"
                stroke="#CBD5E1"
                strokeOpacity="0.7"
                strokeWidth="0.9"
                strokeDasharray="6 6"
              />
              <path
                d="M -220 390 Q 90 486, 340 472 T 880 384"
                fill="none"
                stroke="#CBD5E1"
                strokeOpacity="0.75"
                strokeWidth="1"
              />

              {/* Subtle Pine Forest Ridge Silhouettes Behind Stage (North Valley) */}
              {[
                { x: 236, y: 66, s: 0.9 },
                { x: 256, y: 58, s: 1.15 },
                { x: 280, y: 52, s: 0.85 },
                { x: 396, y: 52, s: 0.9 },
                { x: 418, y: 57, s: 1.1 },
                { x: 440, y: 63, s: 0.8 },
              ].map((tree, idx) => (
                <g
                  key={idx}
                  transform={`translate(${tree.x}, ${tree.y}) scale(${tree.s})`}
                  opacity="0.5"
                >
                  <polygon points="0,-16 -8,-3 8,-3" fill="#94A3B8" />
                  <polygon points="0,-10 -10,4 10,4" fill="#CBD5E1" />
                  <rect x="-1.2" y="4" width="2.4" height="5" fill="#94A3B8" />
                </g>
              ))}

              {/* Widescreen Architectural Compass & Valley Elevation Watermarks */}
              {!isCompact && (
                <>
                  <g transform="translate(-82, 92)" opacity="0.82">
                    <circle cx="0" cy="0" r="18" fill="none" stroke="#CBD5E1" strokeWidth="0.9" />
                    <circle cx="0" cy="0" r="13" fill="none" stroke="#94A3B8" strokeWidth="0.6" strokeDasharray="2 2" />
                    <polygon points="0,-15 -3,-3 0,-6 3,-3" fill="#B45309" />
                    <polygon points="0,15 -2.5,3 0,6 2.5,3" fill="#64748B" />
                    <text x="0" y="-22" textAnchor="middle" fill="#475569" fontSize="6.5" fontWeight="700" letterSpacing="1.2">
                      BẮC
                    </text>
                    <text x="0" y="31" textAnchor="middle" fill="#64748B" fontSize="6" fontWeight="700" letterSpacing="1">
                      THUNG LŨNG MÂY
                    </text>
                    <text x="0" y="40" textAnchor="middle" fill="#B45309" fontSize="5.6" fontWeight="600" letterSpacing="0.8">
                      TAM ĐẢO • 980M
                    </text>
                  </g>

                  <g transform="translate(724, 92)" opacity="0.8">
                    <circle cx="0" cy="0" r="18" fill="none" stroke="#CBD5E1" strokeWidth="0.9" />
                    <path d="M -8 4 Q 0 -10 8 4 M -12 8 Q 0 -14 12 8" fill="none" stroke="#64748B" strokeWidth="1" />
                    <circle cx="0" cy="5" r="2" fill="#B45309" />
                    <text x="0" y="31" textAnchor="middle" fill="#64748B" fontSize="6" fontWeight="700" letterSpacing="1">
                      L-ACOUSTICS
                    </text>
                    <text x="0" y="40" textAnchor="middle" fill="#B45309" fontSize="5.6" fontWeight="600" letterSpacing="0.8">
                      TRỤC ÂM THANH
                    </text>
                  </g>
                </>
              )}

              {/* Soft Acoustic Spotlight Fan & Stage Warm Aura */}
              <polygon points="338,136 156,396 548,396" fill="url(#spotlightFanGrad)" />
              <ellipse cx="338" cy="128" rx="112" ry="74" fill="url(#stageAura2d)" />

              {/* Subtle Architectural Lighting String Guides */}
              <path
                d="M 272 114 Q 162 78 52 118"
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.45"
                strokeWidth="0.75"
                strokeDasharray="2 3"
              />
              <path
                d="M 404 112 Q 470 86 534 44"
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.45"
                strokeWidth="0.75"
                strokeDasharray="2 3"
              />
              <path
                d="M 282 152 Q 238 192 186 234"
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.4"
                strokeWidth="0.7"
                strokeDasharray="2 3"
              />
              <path
                d="M 394 152 Q 438 190 482 218"
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.4"
                strokeWidth="0.7"
                strokeDasharray="2 3"
              />
              {FAIRY_STRING_BULBS.map((b, i) => (
                <circle
                  key={i}
                  cx={b.x}
                  cy={b.y}
                  r={b.r}
                  fill="#D97706"
                  opacity="0.42"
                />
              ))}
            </g>

            {/* ==============================================================
                LAYER 1: SCULPTED CLOUD-CREST WARM CEDAR STAGE ("Mơ Màng SÂN KHẤU")
                ============================================================== */}
            <g>
              {/* Outer Circular Canopy Rim */}
              <ellipse
                cx="338"
                cy="126"
                rx="78"
                ry="52"
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.5"
                strokeWidth="0.9"
                strokeDasharray="4 3"
              />

              {/* Stage Front 5-Step S-Wave Cedar Stairs connecting down to LỐI ĐI (y=165..218) */}
              <path
                d="M 315 165 L 361 165 L 365 218 L 311 218 Z"
                fill="url(#walnutTimberGrad)"
                stroke="#784922"
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              {[174, 183, 192, 201, 210].map((sy, idx) => (
                <path
                  key={sy}
                  d={`M ${314 - idx * 0.4} ${sy} Q 327 ${sy - 2.6}, 338 ${sy} T ${362 + idx * 0.4} ${sy}`}
                  fill="none"
                  stroke="#FFFBEB"
                  strokeOpacity="0.82"
                  strokeWidth="0.9"
                />
              ))}

              {/* Multi-Lobed Cloud Wooden Stage Deck */}
              <path
                d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z"
                fill="url(#cedarStageGrad)"
              />

              {/* Subtle Horizontal Cedar Plank Lines inside Cloud Stage */}
              <g clipPath="url(#cloudStageClip)" pointerEvents="none">
                {[88, 96, 104, 112, 120, 128, 136, 144, 152, 160].map((py) => (
                  <line
                    key={py}
                    x1="258"
                    y1={py}
                    x2="418"
                    y2={py}
                    stroke="#784922"
                    strokeOpacity="0.2"
                    strokeWidth="0.7"
                  />
                ))}
                <ellipse cx="338" cy="120" rx="54" ry="30" fill="#FEF3C7" opacity="0.16" />
              </g>

              {/* Crisp Cedar Stage Rim */}
              <path
                d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z"
                fill="none"
                stroke="#784922"
                strokeWidth="1.8"
              />

              {/* Pastel Hydrangea Floral Garland Along Stage Front Lip */}
              {HYDRANGEA_DOTS.map((fl, i) => (
                <circle key={i} cx={fl.x} cy={fl.y} r={fl.r} fill={fl.fill} opacity="0.92" stroke="#FFFFFF" strokeWidth="0.4" />
              ))}

              {/* Living Stage Pine Crest Icon */}
              <g transform="translate(338, 95)" pointerEvents="none">
                <polygon points="0,-8 -5,-1 5,-1" fill="#FFFBEB" opacity="0.95" />
                <polygon points="0,-4 -6.5,3.5 6.5,3.5" fill="#FEF3C7" opacity="0.95" />
                <rect x="-0.9" y="3.5" width="1.8" height="3" fill="#FFFBEB" />
              </g>

              {/* Editorial Stage Crest Typography */}
              <text
                x="338"
                y="123"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="18.5"
                fontWeight="700"
                fontStyle="italic"
                fontFamily="Cormorant Garamond, Georgia, serif"
              >
                Mơ Màng
              </text>
              <text
                x="338"
                y="134"
                textAnchor="middle"
                fill="#FEF3C7"
                fontSize="6.2"
                fontWeight="700"
                letterSpacing="2.4"
              >
                LIVE IN THE MIST
              </text>
              <rect
                x="303"
                y="140"
                width="70"
                height="13.5"
                rx="6.75"
                fill="#FFFFFF"
                fillOpacity="0.94"
                stroke="#784922"
                strokeOpacity="0.65"
                strokeWidth="0.8"
              />
              <text
                x="338"
                y="149.3"
                textAnchor="middle"
                fill="#784922"
                fontSize="7.8"
                fontWeight="800"
                letterSpacing="1.6"
              >
                SÂN KHẤU
              </text>
            </g>

            {/* ==============================================================
                LAYER 2: CONNECTED ARCHITECTURAL SLATE WALKWAYS & STAIRCASES
                ============================================================== */}
            <g pointerEvents="none">
              {/* Main Horizontal Promenade ("LỐI ĐI CHÍNH") */}
              <rect
                x="154"
                y="218"
                width="472"
                height="15"
                rx="3.5"
                fill="url(#promenadeGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.9"
              />
              {/* Subtle Stepping Stone Paver Joints */}
              {[190, 226, 262, 298, 376, 412, 448, 484, 520, 556, 592].map((px) => (
                <line
                  key={px}
                  x1={px}
                  y1="219.5"
                  x2={px}
                  y2="231.5"
                  stroke="#CBD5E1"
                  strokeOpacity="0.8"
                  strokeWidth="0.7"
                />
              ))}
              <text
                x="244"
                y="228"
                textAnchor="middle"
                fill="#475569"
                fontSize="7.6"
                fontWeight="700"
                letterSpacing="1.8"
              >
                LỐI ĐI CHÍNH
              </text>
              <text
                x="466"
                y="228"
                textAnchor="middle"
                fill="#475569"
                fontSize="7.6"
                fontWeight="700"
                letterSpacing="1.8"
              >
                LỐI ĐI CHÍNH
              </text>

              {/* Left Cliff Step-Down & Vertical Gallery Corridor */}
              <path
                d="M 80 237 L 168 237 L 168 333 L 154 333 L 154 249 L 80 249 Z"
                fill="url(#promenadeGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.85"
              />
              <text
                x="118"
                y="245.5"
                textAnchor="middle"
                fill="#475569"
                fontSize="6.4"
                fontWeight="700"
                letterSpacing="1.2"
              >
                LỐI ĐI
              </text>

              {/* Mid-Gallery Horizontal Walkway (cleanly between B1-B3 y=321 and B4 y=335) */}
              <rect
                x="154"
                y="323"
                width="408"
                height="10"
                rx="2.5"
                fill="url(#promenadeGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.85"
              />
              <text
                x="232"
                y="330.2"
                textAnchor="middle"
                fill="#475569"
                fontSize="6.2"
                fontWeight="700"
                letterSpacing="1.4"
              >
                LỐI ĐI
              </text>
              <text
                x="410"
                y="330.2"
                textAnchor="middle"
                fill="#475569"
                fontSize="6.2"
                fontWeight="700"
                letterSpacing="1.4"
              >
                LỐI ĐI TẦNG GIỮA
              </text>

              {/* Right Main Wooden Staircase ("CẦU THANG") */}
              <g>
                <rect
                  x="564"
                  y="238"
                  width="52"
                  height="83"
                  rx="4"
                  fill="#F1E6D8"
                  stroke="#C49B74"
                  strokeWidth="0.9"
                />
                {[246, 254, 262, 270, 278, 286, 294, 302, 310].map((ty) => (
                  <line
                    key={ty}
                    x1="567"
                    y1={ty}
                    x2="613"
                    y2={ty}
                    stroke="#B98456"
                    strokeOpacity="0.45"
                    strokeWidth="0.75"
                  />
                ))}
                <rect
                  x="570"
                  y="271"
                  width="40"
                  height="15"
                  rx="3"
                  fill="#FFFFFF"
                  stroke="#B98456"
                  strokeWidth="0.75"
                />
                <text
                  x="590"
                  y="280.8"
                  textAnchor="middle"
                  fill="#784922"
                  fontSize="6.3"
                  fontWeight="800"
                  letterSpacing="0.7"
                >
                  CẦU THANG
                </text>

                {/* Lower Right Stair Flight beside B4 / E0-E5 */}
                <rect
                  x="564"
                  y="335"
                  width="62"
                  height="27"
                  rx="4"
                  fill="#F1E6D8"
                  stroke="#C49B74"
                  strokeWidth="0.85"
                />
                {[341, 347, 353, 359].map((ty) => (
                  <line
                    key={ty}
                    x1="567"
                    y1={ty}
                    x2="623"
                    y2={ty}
                    stroke="#B98456"
                    strokeOpacity="0.45"
                    strokeWidth="0.7"
                  />
                ))}
                <rect
                  x="574"
                  y="341.5"
                  width="42"
                  height="13"
                  rx="2.5"
                  fill="#FFFFFF"
                  fillOpacity="0.92"
                />
                <text
                  x="595"
                  y="350.2"
                  textAnchor="middle"
                  fill="#784922"
                  fontSize="6.1"
                  fontWeight="800"
                  letterSpacing="0.6"
                >
                  CẦU THANG
                </text>
              </g>
            </g>

            {/* ==============================================================
                LAYER 3: ARCHITECTURAL WHITE/ALABASTER ZONE DECKS & CLICKABLE HEADERS
                ============================================================== */}

            {/* 1. LEFT WING: KHÁN ĐÀI B7 - B12 */}
            <g>
              <rect
                x="10"
                y="124"
                width="66"
                height="154"
                rx="6"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <rect
                x="11"
                y="125"
                width="64"
                height="15"
                rx="5"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['B7 - B12'])}
              />
              <text
                x="43"
                y="135"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.8"
                fontWeight="700"
                letterSpacing="0.6"
                pointerEvents="none"
              >
                B12 – B7
              </text>
            </g>

            {/* 2. LEFT CLIFF: A6 */}
            <g>
              <rect
                x="80"
                y="124"
                width="26"
                height="108"
                rx="5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <rect
                x="81"
                y="125"
                width="24"
                height="15"
                rx="4"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A6'])}
              />
              <text
                x="93"
                y="135"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7"
                fontWeight="700"
                pointerEvents="none"
              >
                A6
              </text>
            </g>

            {/* 3. LEFT CLIFF ROPE NET: KHU LƯỚI (A3) */}
            <g>
              <rect
                x="110"
                y="124"
                width="152"
                height="39"
                rx="6"
                fill="url(#wovenNetPattern)"
                stroke="#D97706"
                strokeOpacity="0.6"
                strokeWidth="1.1"
              />
              <rect
                x="111"
                y="125"
                width="150"
                height="14"
                rx="5"
                fill="#FEF3C7"
                stroke="#F59E0B"
                strokeOpacity="0.55"
                strokeWidth="0.6"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A3 (Lưới)'])}
              />
              <text
                x="186"
                y="134.5"
                textAnchor="middle"
                fill="#92400E"
                fontSize="7.2"
                fontWeight="800"
                letterSpacing="1"
                pointerEvents="none"
              >
                KHU LƯỚI • A3
              </text>
            </g>

            {/* 4. LEFT GARDEN TERRACE: A4 - A5 */}
            <g>
              <rect
                x="110"
                y="167"
                width="155"
                height="47"
                rx="6"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <text
                x="117"
                y="181"
                textAnchor="middle"
                fill="#DC2626"
                fontSize="6.6"
                fontWeight="800"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A4 - A5'])}
              >
                A4
              </text>
              <text
                x="117"
                y="193"
                textAnchor="middle"
                fill="#DC2626"
                fontSize="6.6"
                fontWeight="800"
                pointerEvents="none"
              >
                A4
              </text>
              <text
                x="156"
                y="206"
                textAnchor="middle"
                fill="#2563EB"
                fontSize="6.8"
                fontWeight="800"
                pointerEvents="none"
              >
                A5
              </text>
            </g>

            {/* 5. RIGHT STAGE-SIDE STEPPED TERRACE: A7 - A9 */}
            <g>
              <path
                d="M 438 92 L 468 92 L 468 212 L 415 212 L 415 116 Z"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <rect
                x="419"
                y="198.5"
                width="45"
                height="11.5"
                rx="3.5"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A7 - A9'])}
              />
              <text
                x="441.5"
                y="206.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.8"
                fontWeight="700"
                letterSpacing="0.6"
                pointerEvents="none"
              >
                A7 – A9
              </text>
            </g>

            {/* 6. GROUND-FLOOR INDOOR GLASS CHALET: KHU C (TRONG NHÀ) */}
            <g>
              <rect
                x="473"
                y="70"
                width="50"
                height="86"
                rx="6"
                fill="url(#chaletCabinGrad)"
                stroke="#0284C7"
                strokeOpacity="0.48"
                strokeWidth="1.2"
              />
              {/* Subtle Glass Sheen Diagonal */}
              <path
                d="M 476 92 L 502 72 L 514 72 L 476 102 Z"
                fill="#FFFFFF"
                opacity="0.65"
                pointerEvents="none"
              />
              <rect
                x="474"
                y="71"
                width="48"
                height="16.5"
                rx="5"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['C (Trong nhà)'])}
              />
              <text
                x="498"
                y="78.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.5"
                fontWeight="800"
                letterSpacing="0.6"
                pointerEvents="none"
              >
                KHU C
              </text>
              <text
                x="498"
                y="85"
                textAnchor="middle"
                fill="#FDE68A"
                fontSize="4.9"
                fontWeight="700"
                letterSpacing="0.4"
                pointerEvents="none"
              >
                TRONG NHÀ
              </text>
            </g>

            {/* 7. ELEVATED SE VIP TERRACE: D1 - D2 */}
            <g>
              <rect
                x="473"
                y="162"
                width="50"
                height="46"
                rx="5.5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <rect
                x="474"
                y="163"
                width="48"
                height="13.5"
                rx="4.5"
                fill="#334155"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['D1 - D2'])}
              />
              <text
                x="498"
                y="172"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.6"
                fontWeight="700"
                letterSpacing="0.6"
                pointerEvents="none"
              >
                D1 – D2
              </text>
            </g>

            {/* 8. STEEP EAST COVERED GRANDSTAND: KHÁN ĐÀI D (D3 - D10) */}
            <g>
              <rect
                x="528"
                y="24"
                width="98"
                height="190"
                rx="6.5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1.05"
              />
              <rect
                x="529"
                y="25"
                width="96"
                height="13"
                rx="5.5"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['D3 - D10'])}
              />
              <text
                x="577"
                y="34"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.8"
                fontWeight="700"
                letterSpacing="0.8"
                pointerEvents="none"
              >
                KHÁN ĐÀI D (D3–D10)
              </text>

              {/* Center Aisle LỐI ĐI D */}
              <rect
                x="531"
                y="122.5"
                width="92"
                height="10"
                rx="2.5"
                fill="url(#promenadeGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.6"
                pointerEvents="none"
              />
              <text
                x="577"
                y="129.6"
                textAnchor="middle"
                fill="#475569"
                fontSize="6"
                fontWeight="700"
                letterSpacing="1.2"
                pointerEvents="none"
              >
                LỐI ĐI D
              </text>
            </g>

            {/* 9. QUẦY VÉ • MƠ MÀNG COFFEE & BAR */}
            <g pointerEvents="none">
              <rect
                x="172"
                y="237"
                width="94"
                height="23"
                rx="5"
                fill="#FEF3C7"
                stroke="#D97706"
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <text
                x="219"
                y="247.5"
                textAnchor="middle"
                fill="#78350F"
                fontSize="6.7"
                fontWeight="800"
                letterSpacing="0.7"
              >
                QUẦY VÉ • QUẦY BAR
              </text>
              <text
                x="219"
                y="255.5"
                textAnchor="middle"
                fill="#B45309"
                fontSize="5.2"
                fontWeight="700"
                letterSpacing="0.8"
              >
                MƠ MÀNG COFFEE
              </text>
            </g>

            {/* 10. BALCONY ABOVE BAR: B5 - B6 */}
            <g>
              <rect
                x="172"
                y="263"
                width="94"
                height="26"
                rx="5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.95"
              />
              <text
                x="180"
                y="273"
                textAnchor="middle"
                fill="#334155"
                fontSize="6.4"
                fontWeight="800"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['B5 - B6'])}
              >
                B5
              </text>
              <text
                x="180"
                y="284"
                textAnchor="middle"
                fill="#334155"
                fontSize="6.4"
                fontWeight="800"
                pointerEvents="none"
              >
                B6
              </text>
            </g>

            {/* 11. B1 - B3 LEFT WING (Seats 01..04) */}
            <g>
              <rect
                x="194"
                y="291.5"
                width="72"
                height="29.5"
                rx="5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="0.95"
              />
              <text x="202" y="299" textAnchor="middle" fill="#DC2626" fontSize="6.2" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="202" y="308.5" textAnchor="middle" fill="#2563EB" fontSize="6.2" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="202" y="318" textAnchor="middle" fill="#2563EB" fontSize="6.2" fontWeight="800" pointerEvents="none">
                B3
              </text>
            </g>

            {/* 12. CENTER FRONT VVIP: A1 - A2 */}
            <g>
              <rect
                x="270"
                y="237"
                width="278"
                height="37"
                rx="6"
                fill="url(#vvipDeckGrad)"
                stroke="#C0267D"
                strokeOpacity="0.48"
                strokeWidth="1.15"
              />
              <text x="279" y="247" textAnchor="middle" fill="#9D174D" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A1
              </text>
              <text x="279" y="258" textAnchor="middle" fill="#9D174D" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A1
              </text>
              <text x="279" y="269" textAnchor="middle" fill="#9D174D" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A2
              </text>
              {/* Clickable VVIP Badge in open right pocket of A2 */}
              <rect
                x="462"
                y="261.5"
                width="79"
                height="10.5"
                rx="5.25"
                fill="#FDF2F8"
                stroke="#C0267D"
                strokeOpacity="0.65"
                strokeWidth="0.7"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A1 - A2'])}
              />
              <text
                x="501.5"
                y="268.6"
                textAnchor="middle"
                fill="#9D174D"
                fontSize="5.7"
                fontWeight="800"
                letterSpacing="0.8"
                pointerEvents="none"
              >
                VVIP TRỰC DIỆN
              </text>
            </g>

            {/* 13. CENTER HAMMOCK LOUNGE: LƯỚI VÕNG (LV) */}
            <g>
              <rect
                x="270"
                y="275.5"
                width="278"
                height="14.5"
                rx="4.5"
                fill="url(#wovenNetPattern)"
                stroke="#D97706"
                strokeOpacity="0.65"
                strokeWidth="1"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['Lưới võng trung tâm'])}
              />
              <text x="279" y="285" textAnchor="middle" fill="#92400E" fontSize="6.5" fontWeight="800" pointerEvents="none">
                LV
              </text>
              <text x="541" y="285" textAnchor="end" fill="#92400E" fontSize="6" fontWeight="800" letterSpacing="0.8" pointerEvents="none">
                LƯỚI VÕNG
              </text>
            </g>

            {/* 14. CENTER COVERED GALLERY: B1 - B3 (Seats 05..23) */}
            <g>
              <rect
                x="270"
                y="291.5"
                width="278"
                height="29.5"
                rx="5.5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <text x="279" y="299" textAnchor="middle" fill="#DC2626" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="279" y="308.5" textAnchor="middle" fill="#2563EB" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="279" y="318" textAnchor="middle" fill="#2563EB" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B3
              </text>
              <text x="540" y="299" textAnchor="middle" fill="#DC2626" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="540" y="308.5" textAnchor="middle" fill="#2563EB" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="540" y="318" textAnchor="middle" fill="#2563EB" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B3
              </text>
            </g>

            {/* 15. CURVED WOODEN LOUNGE BENCH: B4 */}
            <g>
              <rect
                x="270"
                y="335"
                width="286"
                height="27"
                rx="5.5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1"
              />
              <text
                x="279"
                y="350.5"
                textAnchor="middle"
                fill="#0F172A"
                fontSize="7"
                fontWeight="800"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['B1 - B4'])}
              >
                B4
              </text>
            </g>

            {/* 16. FLOOR 2 PANORAMIC GRANDSTAND: E0 - E5 */}
            <g>
              <rect
                x="172"
                y="366"
                width="386"
                height="78"
                rx="6.5"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1.05"
              />
              {/* Subtle Riser Step Lines Between E0..E5 */}
              {[381.8, 393.3, 404.8, 416.3, 427.8].map((ry) => (
                <line
                  key={ry}
                  x1="190"
                  y1={ry}
                  x2="552"
                  y2={ry}
                  stroke="#E2E8F0"
                  strokeWidth="0.7"
                  pointerEvents="none"
                />
              ))}
              {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
                <text
                  key={lbl}
                  x="181"
                  y={378 + idx * 11.5}
                  textAnchor="middle"
                  fill={idx === 5 ? '#B45309' : '#334155'}
                  fontSize="6.6"
                  fontWeight="800"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneHeaderClick(e, ['E0 - E5'])}
                >
                  {lbl}
                </text>
              ))}
            </g>

            {/* 17. FLOOR 3 HIGH WEST GRANDSTAND: E12 - E7 */}
            <g>
              <rect
                x="80"
                y="286"
                width="70"
                height="158"
                rx="6"
                fill="url(#zoneDeckGrad)"
                stroke="#CBD5E1"
                strokeWidth="1.05"
              />
              <rect
                x="81"
                y="287"
                width="68"
                height="14.5"
                rx="5"
                fill="#0F172A"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['E7 - E12'])}
              />
              <text
                x="115"
                y="296.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="6.4"
                fontWeight="700"
                letterSpacing="0.5"
                pointerEvents="none"
              >
                E12 – E7 (TẦNG 3)
              </text>
            </g>

            {/* ==============================================================
                LAYER 4: ALL 876 SCULPTED VECTOR SEATS (ORIENTED TO STAGE)
                ============================================================== */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const isInCart = cartSet.has(seat.id);
              const isActive = activeSeatId === seat.id;
              const isHovered = hoveredSeatId === seat.id;
              const isHighlighted = isInCart || isActive || isHovered;
              const isSoldOrLocked = (status === 'sold' || status === 'unavailable') && !isInCart;
              const isReserved = status === 'reserved' && !isInCart;

              const matchesFilter =
                (filterTier === 'ALL' || seat.tier === filterTier) &&
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                matchesStatusFilter(status, effectiveStatusFilter) &&
                matchesSearchQuery(seat, queryNorm);

              const tv = MAP_TIER_VISUAL[seat.tier];
              const fill = isInCart
                ? '#047857'
                : isSoldOrLocked
                  ? '#E2E8F0'
                  : isReserved
                    ? '#FDE68A'
                    : tv.fill;

              const backrestFill = isInCart
                ? '#A7F3D0'
                : isSoldOrLocked
                  ? '#CBD5E1'
                  : isReserved
                    ? '#F59E0B'
                    : tv.backrest;

              const strokeColor = isInCart
                ? '#064E3B'
                : isActive || isHovered
                  ? '#0F172A'
                  : isSoldOrLocked
                    ? '#94A3B8'
                    : isReserved
                      ? '#B45309'
                      : tv.border;

              const cx = seat.map2D.x;
              const cy = seat.map2D.y;
              const isPillow = seat.seatType === 'hammock-beanbag';
              const isBench = seat.seatType === 'bench-cushion';
              const facing = getSeatFacingOn2D(seat.groupCode);

              const w = (isPillow ? 8.2 : isBench ? 5.8 : 4.9) * (isHighlighted ? 1.16 : 1);
              const h = (isPillow ? 5.4 : 4.7) * (isHighlighted ? 1.16 : 1);
              const rx = isPillow ? 2.5 : 1.35;

              return (
                <g
                  key={seat.id}
                  className="cursor-pointer"
                  opacity={matchesFilter ? (isSoldOrLocked ? 0.82 : 1) : 0.16}
                  onMouseEnter={() => setHoveredSeat(seat.id)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  onClick={(e) => {
                    if (
                      performance.now() < gestureRef.current.suppressClickUntil ||
                      gestureRef.current.didDrag
                    ) {
                      e.stopPropagation();
                      return;
                    }
                    e.stopPropagation();
                    if (e.detail >= 2) {
                      return;
                    }
                    focusSeat(seat.id, experienceMode === '3d');
                    if (status === 'available' || isInCart) {
                      void toggleSeatInCart(seat.id);
                    }
                    onSeatPicked?.(seat.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    enterSeatView(seat.id);
                  }}
                >
                  {/* Safe Invisible Hit Target (<= 3.25 SVG units < 3.30 half-min-distance) */}
                  <circle cx={cx} cy={cy} r={hitTargetRadius} fill="transparent" />

                  {/* Active / Hover / Cart Outer Halo */}
                  {isHighlighted && (
                    <rect
                      x={cx - w / 2 - 1.35}
                      y={cy - h / 2 - 1.35}
                      width={w + 2.7}
                      height={h + 2.7}
                      rx={rx + 1.1}
                      fill="none"
                      stroke={isInCart ? '#047857' : '#0F172A'}
                      strokeWidth="1.2"
                    />
                  )}

                  {/* Sculpted Seat Cushion */}
                  <rect
                    x={cx - w / 2}
                    y={cy - h / 2}
                    width={w}
                    height={h}
                    rx={rx}
                    fill={fill}
                    stroke={strokeColor}
                    strokeWidth={isInCart ? 0.8 : isActive || isHovered ? 0.75 : 0.45}
                  />

                  {/* Stage-Oriented Backrest / Plush Pillow Tuft Accent */}
                  {isPillow ? (
                    <rect
                      x={cx - w * 0.3}
                      y={cy - h * 0.18}
                      width={w * 0.6}
                      height={h * 0.36}
                      rx={0.9}
                      fill={backrestFill}
                      opacity="0.48"
                      pointerEvents="none"
                    />
                  ) : facing === 'up' ? (
                    <rect
                      x={cx - w * 0.36}
                      y={cy + h / 2 - 1.15}
                      width={w * 0.72}
                      height={0.9}
                      rx={0.45}
                      fill={backrestFill}
                      opacity="0.65"
                      pointerEvents="none"
                    />
                  ) : facing === 'right' ? (
                    <rect
                      x={cx - w / 2 + 0.25}
                      y={cy - h * 0.34}
                      width={0.9}
                      height={h * 0.68}
                      rx={0.45}
                      fill={backrestFill}
                      opacity="0.65"
                      pointerEvents="none"
                    />
                  ) : (
                    <rect
                      x={cx + w / 2 - 1.15}
                      y={cy - h * 0.34}
                      width={0.9}
                      height={h * 0.68}
                      rx={0.45}
                      fill={backrestFill}
                      opacity="0.65"
                      pointerEvents="none"
                    />
                  )}

                  {/* Cart Checkmark OR Semantic-Zoom Seat Number */}
                  {isInCart ? (
                    <path
                      d={`M ${cx - 1.25} ${cy + 0.05} L ${cx - 0.3} ${cy + 1.0} L ${cx + 1.4} ${cy - 0.85}`}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="0.95"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  ) : (showSeatNumbers || isActive || isHovered) && !isSoldOrLocked ? (
                    <text
                      x={cx}
                      y={cy + 0.75}
                      textAnchor="middle"
                      fill={isReserved ? '#0F172A' : '#FFFFFF'}
                      fontSize="2.2"
                      fontWeight="800"
                      pointerEvents="none"
                    >
                      {seat.seatNumber}
                    </text>
                  ) : isSoldOrLocked ? (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="0.65"
                      fill="#94A3B8"
                      pointerEvents="none"
                    />
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating Daylight Hover Card (Desktop) */}
        {hoveredSeat && (
          <div className="pointer-events-none hidden lg:block absolute top-3 left-3 z-20 w-[260px] rounded-2xl p-3 bg-white/95 backdrop-blur-md border border-slate-200 shadow-hud text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-[#0F172A] text-sm">Ghế {hoveredSeat.id}</span>
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-white shrink-0"
                  style={{ backgroundColor: MAP_TIER_VISUAL[hoveredSeat.tier].fill }}
                >
                  {TIER_META[hoveredSeat.tier].shortLabel}
                </span>
              </div>
              <span className="font-bold text-[#0F172A] shrink-0 tabular-nums">
                {currentShow.tierPrices[hoveredSeat.tier].toLocaleString('vi-VN')}đ
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 tabular-nums">
              <span>Khu {hoveredSeat.zoneLabel}</span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                <Eye className="w-3 h-3 text-[#B45309]" />~{hoveredSeat.distanceToStage}m tới sân
                khấu
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                {hoveredSeat.zoneLabel.includes('Trong nhà') ? (
                  <Home className="w-3 h-3 text-[#B45309]" />
                ) : hoveredSeat.shelter === 'open-air' ? (
                  <Sun className="w-3 h-3 text-amber-600" />
                ) : (
                  <Umbrella className="w-3 h-3 text-sky-600" />
                )}
                {getShelterLabel(hoveredSeat.shelter)}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-semibold border ${
                  hoveredInCart
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : hoveredStatus === 'available'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : hoveredStatus === 'reserved'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {getStatusLabel(hoveredStatus, hoveredInCart)}
              </span>
            </div>

            {hoveredSeat.obstructionNote && (
              <div className="flex items-start gap-1.5 text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" />
                <span>{hoveredSeat.obstructionNote}</span>
              </div>
            )}

            <div className="text-[10.5px] text-slate-500 pt-1 border-t border-slate-200 flex items-center justify-between">
              <span>Nhấp để chọn ghế</span>
              <span className="font-medium text-slate-700">Nhấp đúp: 360°</span>
            </div>
          </div>
        )}

        {/* Mobile Quick-Zone Floating Strip */}
        {!isCompact && (
          <div className="md:hidden absolute top-2 inset-x-2 z-10 flex items-center gap-1 overflow-x-auto no-scrollbar pointer-events-auto">
            {QUICK_ZONE_PRESETS.map((pz) => {
              const isSelected = activeQuickPreset === pz.id;
              return (
                <button
                  key={pz.id}
                  type="button"
                  onClick={() => zoomToZones(pz.zones, pz.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-semibold border shadow-sm transition ${
                    isSelected
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white/95 text-slate-700 border-slate-200'
                  }`}
                >
                  {pz.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom-Right Gesture / Zoom Pill */}
        {zoom > 1.05 ? (
          <button
            type="button"
            onClick={resetView}
            className="absolute bottom-2 right-2 md:bottom-2.5 md:right-2.5 px-2.5 md:px-3 py-1 rounded-full surface-hud text-[10.5px] md:text-[11px] font-semibold text-[#0F172A] flex items-center gap-1.5 cursor-pointer transition hover:bg-white tabular-nums max-w-[calc(100%-1rem)]"
          >
            <Maximize2 className="w-3 h-3 text-[#B45309] shrink-0" />
            <span className="truncate">
              <span className="hidden md:inline">{zoom.toFixed(1)}x • Kéo để di chuyển • Đặt lại</span>
              <span className="md:hidden">{zoom.toFixed(1)}x • Kéo để xem • Đặt lại</span>
            </span>
          </button>
        ) : (
          !isCompact && (
            <div className="pointer-events-none absolute bottom-2 right-2 md:bottom-2.5 md:right-2.5 px-2.5 md:px-3 py-1 rounded-full surface-hud text-[10px] md:text-[10.5px] text-slate-700 flex items-center gap-1.5 max-w-[calc(100%-1rem)]">
              <Compass className="w-3 h-3 text-[#B45309] shrink-0" />
              <span className="hidden md:inline">
                Cuộn chuột / chạm tên khu để phóng to • Nhấp đúp ghế xem 360°
              </span>
              <span className="md:hidden truncate">
                Chạm khu để phóng to • Chạm đúp ghế xem 360°
              </span>
            </div>
          )
        )}
      </div>

      {/* Sleek Single-Row Interactive Tier & Status Legend */}
      <div className="px-3 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier: TicketTier) => {
            const active = filterTier === tier;
            const tierPrice = currentShow.tierPrices[tier];
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setFilterTier(active ? 'ALL' : tier)}
                title={
                  active
                    ? `Bỏ lọc hạng ${TIER_META[tier].shortLabel}`
                    : `Lọc nhanh hạng ${TIER_META[tier].shortLabel}`
                }
                className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-[11px] transition cursor-pointer tabular-nums whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] border-[#0F172A] text-white font-semibold'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-[3px] sm:rounded-[4px] shrink-0 border border-black/10"
                  style={{ backgroundColor: MAP_TIER_VISUAL[tier].fill }}
                />
                <span className="font-semibold">{TIER_META[tier].shortLabel}</span>
                {!isCompact && (
                  <span
                    className={`hidden xl:inline text-[10.5px] font-semibold ${
                      active ? 'text-amber-300' : 'text-slate-700'
                    }`}
                  >
                    {Math.round(tierPrice / 1000)}k
                  </span>
                )}
                {!isCompact && (
                  <span
                    className={`hidden 2xl:inline text-[10px] ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    ({stats.availByTier[tier]})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 text-[11px] text-slate-600 w-full sm:w-auto">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C0267D] border border-black/15" />
            <span>Còn trống</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#047857] border border-[#064E3B]" />
            <span className="text-emerald-800 font-semibold">Đang chọn</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#FDE68A] border border-[#B45309]" />
            <span>Đang giữ</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#E2E8F0] border border-[#94A3B8]" />
            <span>Đã bán</span>
          </span>
        </div>
      </div>
    </div>
  );
}
