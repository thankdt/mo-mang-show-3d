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

/** Enhanced jewel-tone seat fills tuned for high contrast on dark architectural glass */
const MAP_TIER_VISUAL: Record<
  TicketTier,
  { fill: string; backrest: string; border: string }
> = {
  VVIP: {
    fill: '#F0149A',
    backrest: '#FF9AD5',
    border: 'rgba(255, 196, 232, 0.45)',
  },
  VIP: {
    fill: '#EB343C',
    backrest: '#FCA5A5',
    border: 'rgba(254, 202, 202, 0.42)',
  },
  Standard: {
    fill: '#346BFF',
    backrest: '#93C5FD',
    border: 'rgba(191, 219, 254, 0.42)',
  },
  Economy: {
    fill: '#F59E0B',
    backrest: '#FDE68A',
    border: 'rgba(254, 240, 138, 0.45)',
  },
};

const QUICK_ZONE_PRESETS: Array<{
  id: string;
  label: string;
  zones: string[];
}> = [
  { id: 'all', label: 'Toàn cảnh', zones: [] },
  { id: 'vvip', label: 'VVIP A1–A2 & LV', zones: ['A1 - A2', 'Lưới võng trung tâm'] },
  { id: 'cliff-a', label: 'Khu Lưới A3–A6', zones: ['A3 (Lưới)', 'A4 - A5', 'A6'] },
  { id: 'zone-c', label: 'A7–A9 & Khu C', zones: ['A7 - A9', 'C (Trong nhà)'] },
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
      className={`rounded-2xl overflow-hidden bg-gradient-to-b from-[#071329] via-[#061022] to-[#040A16] border border-[#E8B951]/24 shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col ${
        isCompact ? '' : 'flex-1 min-h-0 h-full'
      } ${className ?? ''}`}
    >
      {/* Top Studio Header + Quick-Zone Navigation */}
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-white/[0.08] shrink-0 bg-[#060E1F]/90">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.08em] text-[#F9DE91] uppercase whitespace-nowrap">
            <Sparkles className="w-3 h-3 text-[#E8B951] shrink-0" />
            <span>SƠ ĐỒ SÂN KHẤU MƠ MÀNG</span>
          </span>
          {!isCompact && (
            <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] text-white/65 whitespace-nowrap">
              876 ghế • 45 nhóm • Tam Đảo
            </span>
          )}
        </div>

        {/* Center Quick-Zone Zoom Pills (Hero Desktop/Tablet) */}
        {!isCompact && (
          <div className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar mx-2">
            {QUICK_ZONE_PRESETS.map((pz) => {
              const isSelected = activeQuickPreset === pz.id;
              return (
                <button
                  key={pz.id}
                  type="button"
                  onClick={() => zoomToZones(pz.zones, pz.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border whitespace-nowrap transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#E8B951]/22 border-[#E8B951]/70 text-[#F9DE91] shadow-[0_0_12px_rgba(232,185,81,0.2)]'
                      : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white hover:border-white/25'
                  }`}
                >
                  {pz.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10.5px] font-semibold text-emerald-300/95 whitespace-nowrap mr-1">
            {stats.available}/{stats.total} trống
          </span>
          <span className="text-[10px] font-mono text-[#F9DE91] px-1.5 py-0.5 rounded-md bg-black/45 border border-[#E8B951]/30">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => stepZoom(0.5)}
            disabled={zoom >= MAX_ZOOM - 0.01}
            title="Phóng to sơ đồ 2D"
            aria-label="Phóng to sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] disabled:opacity-35 text-white border border-white/10 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepZoom(-0.5)}
            disabled={zoom <= MIN_ZOOM + 0.01}
            title="Thu nhỏ sơ đồ 2D"
            aria-label="Thu nhỏ sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] disabled:opacity-35 text-white border border-white/10 transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="Đặt lại góc nhìn toàn cảnh 1.0x"
            aria-label="Đặt lại sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.18] text-[#F9DE91] border border-white/10 transition cursor-pointer"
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
          background:
            'radial-gradient(ellipse 68% 62% at 52% 28%, rgba(232,185,81,0.11) 0%, rgba(16,35,71,0.52) 48%, rgba(5,10,22,0.98) 100%)',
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
            {/* Stage Ambient Golden Aura */}
            <radialGradient id="stageAura2d" cx="50%" cy="46%" r="58%">
              <stop offset="0%" stopColor="#F9DE91" stopOpacity="0.34" />
              <stop offset="48%" stopColor="#E8A849" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#071329" stopOpacity="0" />
            </radialGradient>

            {/* Acoustic Spotlight Fan Toward Audience Bowl */}
            <linearGradient id="spotlightFanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F9DE91" stopOpacity="0.16" />
              <stop offset="55%" stopColor="#E8B951" stopOpacity="0.045" />
              <stop offset="100%" stopColor="#071329" stopOpacity="0" />
            </linearGradient>

            {/* Cedar Wood Stage Deck Gradient */}
            <linearGradient id="cedarStageGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6D4728" />
              <stop offset="52%" stopColor="#4D311B" />
              <stop offset="100%" stopColor="#311E0F" />
            </linearGradient>

            {/* Architectural Zone Deck Dark Glass */}
            <linearGradient id="zoneDeckGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F2143" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#08142B" stopOpacity="0.95" />
            </linearGradient>

            {/* VVIP Front Deck Accent */}
            <linearGradient id="vvipDeckGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1B163B" stopOpacity="0.94" />
              <stop offset="50%" stopColor="#121E42" stopOpacity="0.94" />
              <stop offset="100%" stopColor="#1D1435" stopOpacity="0.94" />
            </linearGradient>

            {/* Indoor Glass Chalet Khu C */}
            <linearGradient id="chaletCabinGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#16325C" />
              <stop offset="100%" stopColor="#0B1D3B" />
            </linearGradient>

            {/* Slate & Sandstone Promenade Walkway */}
            <linearGradient id="promenadeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1C2E4C" />
              <stop offset="50%" stopColor="#243B61" />
              <stop offset="100%" stopColor="#1B2C49" />
            </linearGradient>

            {/* Warm Walnut Timber Stairs & Bar */}
            <linearGradient id="walnutTimberGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5C3D22" />
              <stop offset="100%" stopColor="#382312" />
            </linearGradient>

            {/* Woven Rope Net Pattern for Khu Lưới A3 & Lưới Võng LV */}
            <pattern
              id="wovenNetPattern"
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="7" height="7" fill="#171A16" fillOpacity="0.72" />
              <line x1="0" y1="0" x2="0" y2="7" stroke="#E8B951" strokeOpacity="0.18" strokeWidth="0.9" />
              <line x1="0" y1="0" x2="7" y2="0" stroke="#E8B951" strokeOpacity="0.18" strokeWidth="0.9" />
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
                LAYER 0: TAM ĐẢO VALLEY TOPOGRAPHIC CONTOURS & FAIRY AMBIENCE
                (Extends smoothly into widescreen flanks so zero boxy cutoff!)
                ============================================================== */}
            <g pointerEvents="none">
              {/* Topographic Mountain Contour Arcs */}
              <path
                d="M -220 140 Q 90 12, 338 28 T 880 132"
                fill="none"
                stroke="#E8B951"
                strokeOpacity="0.08"
                strokeWidth="1"
              />
              <path
                d="M -240 185 Q 100 44, 338 56 T 900 176"
                fill="none"
                stroke="#93C5FD"
                strokeOpacity="0.06"
                strokeWidth="0.9"
                strokeDasharray="6 6"
              />
              <path
                d="M -220 390 Q 90 486, 340 472 T 880 384"
                fill="none"
                stroke="#E8B951"
                strokeOpacity="0.065"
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
                  opacity="0.22"
                >
                  <polygon points="0,-16 -8,-3 8,-3" fill="#2A4858" />
                  <polygon points="0,-10 -10,4 10,4" fill="#1F3847" />
                  <rect x="-1.2" y="4" width="2.4" height="5" fill="#3C2A1A" />
                </g>
              ))}

              {/* Widescreen Architectural Compass & Valley Elevation Watermarks */}
              {!isCompact && (
                <>
                  <g transform="translate(-82, 92)" opacity="0.48">
                    <circle cx="0" cy="0" r="18" fill="none" stroke="#E8B951" strokeOpacity="0.32" strokeWidth="0.8" />
                    <circle cx="0" cy="0" r="13" fill="none" stroke="#93C5FD" strokeOpacity="0.2" strokeWidth="0.6" strokeDasharray="2 2" />
                    <polygon points="0,-15 -3,-3 0,-6 3,-3" fill="#E8B951" />
                    <polygon points="0,15 -2.5,3 0,6 2.5,3" fill="#64748B" />
                    <text x="0" y="-22" textAnchor="middle" fill="#F9DE91" fontSize="6.5" fontWeight="800" letterSpacing="1.2">
                      BẮC
                    </text>
                    <text x="0" y="31" textAnchor="middle" fill="#94A3B8" fontSize="6" fontWeight="700" letterSpacing="1">
                      THUNG LŨNG MÂY
                    </text>
                    <text x="0" y="40" textAnchor="middle" fill="#E8B951" fontSize="5.6" fontWeight="600" letterSpacing="0.8">
                      TAM ĐẢO • 980M
                    </text>
                  </g>

                  <g transform="translate(724, 92)" opacity="0.45">
                    <circle cx="0" cy="0" r="18" fill="none" stroke="#E8B951" strokeOpacity="0.28" strokeWidth="0.8" />
                    <path d="M -8 4 Q 0 -10 8 4 M -12 8 Q 0 -14 12 8" fill="none" stroke="#F9DE91" strokeWidth="1" />
                    <circle cx="0" cy="5" r="2" fill="#E8B951" />
                    <text x="0" y="31" textAnchor="middle" fill="#94A3B8" fontSize="6" fontWeight="700" letterSpacing="1">
                      L-ACOUSTICS
                    </text>
                    <text x="0" y="40" textAnchor="middle" fill="#E8B951" fontSize="5.6" fontWeight="600" letterSpacing="0.8">
                      TRỤC ÂM THANH
                    </text>
                  </g>
                </>
              )}

              {/* Soft Acoustic Spotlight Fan & Stage Golden Halo */}
              <polygon points="338,136 156,396 548,396" fill="url(#spotlightFanGrad)" />
              <ellipse cx="338" cy="128" rx="112" ry="74" fill="url(#stageAura2d)" />

              {/* Overhead Warm Fairy-Light Catenary Strings */}
              <path
                d="M 272 114 Q 162 78 52 118"
                fill="none"
                stroke="#F9DE91"
                strokeOpacity="0.22"
                strokeWidth="0.75"
                strokeDasharray="2 3"
              />
              <path
                d="M 404 112 Q 470 86 534 44"
                fill="none"
                stroke="#F9DE91"
                strokeOpacity="0.22"
                strokeWidth="0.75"
                strokeDasharray="2 3"
              />
              <path
                d="M 282 152 Q 238 192 186 234"
                fill="none"
                stroke="#F9DE91"
                strokeOpacity="0.18"
                strokeWidth="0.7"
                strokeDasharray="2 3"
              />
              <path
                d="M 394 152 Q 438 190 482 218"
                fill="none"
                stroke="#F9DE91"
                strokeOpacity="0.18"
                strokeWidth="0.7"
                strokeDasharray="2 3"
              />
              {FAIRY_STRING_BULBS.map((b, i) => (
                <circle
                  key={i}
                  cx={b.x}
                  cy={b.y}
                  r={b.r}
                  fill="#FCE7A8"
                  opacity="0.58"
                />
              ))}
            </g>

            {/* ==============================================================
                LAYER 1: SCULPTED CLOUD-CREST WOODEN STAGE ("Mơ Màng SÂN KHẤU")
                ============================================================== */}
            <g>
              {/* Outer Circular Glass Canopy Rim */}
              <ellipse
                cx="338"
                cy="126"
                rx="78"
                ry="52"
                fill="none"
                stroke="#F9DE91"
                strokeOpacity="0.22"
                strokeWidth="0.9"
                strokeDasharray="4 3"
              />

              {/* Stage Front 5-Step S-Wave Cedar Stairs connecting down to LỐI ĐI (y=165..218) */}
              <path
                d="M 315 165 L 361 165 L 365 218 L 311 218 Z"
                fill="url(#walnutTimberGrad)"
                stroke="#E8B951"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
              {[174, 183, 192, 201, 210].map((sy, idx) => (
                <path
                  key={sy}
                  d={`M ${314 - idx * 0.4} ${sy} Q 327 ${sy - 2.6}, 338 ${sy} T ${362 + idx * 0.4} ${sy}`}
                  fill="none"
                  stroke="#FCE7A8"
                  strokeOpacity="0.75"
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
                    stroke="#F9DE91"
                    strokeOpacity="0.1"
                    strokeWidth="0.7"
                  />
                ))}
                {/* Warm Stage Footlight Glow */}
                <ellipse cx="338" cy="120" rx="54" ry="30" fill="#F9DE91" opacity="0.08" />
              </g>

              {/* Double Champagne-Gold LED Stage Rim */}
              <path
                d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z"
                fill="none"
                stroke="#E8B951"
                strokeWidth="2.1"
              />

              {/* Pastel Hydrangea Floral Garland Along Stage Front Lip */}
              {HYDRANGEA_DOTS.map((fl, i) => (
                <circle key={i} cx={fl.x} cy={fl.y} r={fl.r} fill={fl.fill} opacity="0.88" />
              ))}

              {/* Living Stage Pine Crest Icon */}
              <g transform="translate(338, 95)" pointerEvents="none">
                <polygon points="0,-8 -5,-1 5,-1" fill="#F9DE91" opacity="0.9" />
                <polygon points="0,-4 -6.5,3.5 6.5,3.5" fill="#E8B951" opacity="0.9" />
                <rect x="-0.9" y="3.5" width="1.8" height="3" fill="#FCE7A8" />
              </g>

              {/* Editorial Stage Crest Typography */}
              <text
                x="338"
                y="123"
                textAnchor="middle"
                fill="#FCE7A8"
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
                fill="#E8B951"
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
                fill="#181109"
                fillOpacity="0.78"
                stroke="#F9DE91"
                strokeOpacity="0.65"
                strokeWidth="0.8"
              />
              <text
                x="338"
                y="149.3"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7.8"
                fontWeight="800"
                letterSpacing="1.6"
              >
                SÂN KHẤU
              </text>
            </g>

            {/* ==============================================================
                LAYER 2: CONNECTED ARCHITECTURAL STONE WALKWAYS & STAIRCASES
                (Refined Slate-Sandstone Palette — Zero Collision With Seats!)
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
                stroke="#6482B4"
                strokeOpacity="0.38"
                strokeWidth="0.85"
              />
              {/* Subtle Stepping Stone Paver Joints */}
              {[190, 226, 262, 298, 376, 412, 448, 484, 520, 556, 592].map((px) => (
                <line
                  key={px}
                  x1={px}
                  y1="219.5"
                  x2={px}
                  y2="231.5"
                  stroke="#93C5FD"
                  strokeOpacity="0.12"
                  strokeWidth="0.7"
                />
              ))}
              <text
                x="244"
                y="228"
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="7.6"
                fontWeight="800"
                letterSpacing="1.8"
              >
                LỐI ĐI CHÍNH
              </text>
              <text
                x="466"
                y="228"
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="7.6"
                fontWeight="800"
                letterSpacing="1.8"
              >
                LỐI ĐI CHÍNH
              </text>

              {/* Left Cliff Step-Down & Vertical Gallery Corridor */}
              <path
                d="M 80 237 L 168 237 L 168 333 L 154 333 L 154 249 L 80 249 Z"
                fill="url(#promenadeGrad)"
                stroke="#6482B4"
                strokeOpacity="0.32"
                strokeWidth="0.8"
              />
              <text
                x="118"
                y="245.5"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="6.4"
                fontWeight="800"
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
                stroke="#6482B4"
                strokeOpacity="0.32"
                strokeWidth="0.8"
              />
              <text
                x="232"
                y="330.2"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="6.2"
                fontWeight="800"
                letterSpacing="1.4"
              >
                LỐI ĐI
              </text>
              <text
                x="410"
                y="330.2"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="6.2"
                fontWeight="800"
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
                  fill="url(#walnutTimberGrad)"
                  stroke="#C9922A"
                  strokeOpacity="0.55"
                  strokeWidth="0.9"
                />
                {[246, 254, 262, 270, 278, 286, 294, 302, 310].map((ty) => (
                  <line
                    key={ty}
                    x1="567"
                    y1={ty}
                    x2="613"
                    y2={ty}
                    stroke="#F9DE91"
                    strokeOpacity="0.22"
                    strokeWidth="0.75"
                  />
                ))}
                <rect
                  x="570"
                  y="271"
                  width="40"
                  height="15"
                  rx="3"
                  fill="#181109"
                  fillOpacity="0.82"
                  stroke="#E8B951"
                  strokeOpacity="0.5"
                  strokeWidth="0.6"
                />
                <text
                  x="590"
                  y="280.8"
                  textAnchor="middle"
                  fill="#F9DE91"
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
                  fill="url(#walnutTimberGrad)"
                  stroke="#C9922A"
                  strokeOpacity="0.5"
                  strokeWidth="0.85"
                />
                {[341, 347, 353, 359].map((ty) => (
                  <line
                    key={ty}
                    x1="567"
                    y1={ty}
                    x2="623"
                    y2={ty}
                    stroke="#F9DE91"
                    strokeOpacity="0.18"
                    strokeWidth="0.7"
                  />
                ))}
                <text
                  x="595"
                  y="350.8"
                  textAnchor="middle"
                  fill="#FDE68A"
                  fontSize="6.2"
                  fontWeight="800"
                  letterSpacing="0.7"
                >
                  CẦU THANG
                </text>
              </g>
            </g>

            {/* ==============================================================
                LAYER 3: ARCHITECTURAL ZONE DECKS & CLICKABLE ZONE HEADERS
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
                stroke="#4B6CA8"
                strokeOpacity="0.5"
                strokeWidth="1"
              />
              <rect
                x="11"
                y="125"
                width="64"
                height="15"
                rx="5"
                fill="#132952"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['B7 - B12'])}
              />
              <text
                x="43"
                y="135"
                textAnchor="middle"
                fill="#BFDBFE"
                fontSize="6.8"
                fontWeight="800"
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
                stroke="#4B6CA8"
                strokeOpacity="0.5"
                strokeWidth="1"
              />
              <rect
                x="81"
                y="125"
                width="24"
                height="15"
                rx="4"
                fill="#132952"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A6'])}
              />
              <text
                x="93"
                y="135"
                textAnchor="middle"
                fill="#E2E8F0"
                fontSize="7"
                fontWeight="800"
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
                stroke="#E8A849"
                strokeOpacity="0.72"
                strokeWidth="1.1"
              />
              <rect
                x="111"
                y="125"
                width="150"
                height="14"
                rx="5"
                fill="#261B0E"
                fillOpacity="0.9"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A3 (Lưới)'])}
              />
              <text
                x="186"
                y="134.5"
                textAnchor="middle"
                fill="#F9DE91"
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
                stroke="#4B6CA8"
                strokeOpacity="0.52"
                strokeWidth="1"
              />
              <text
                x="117"
                y="181"
                textAnchor="middle"
                fill="#FCA5A5"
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
                fill="#FCA5A5"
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
                fill="#93C5FD"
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
                stroke="#E8A849"
                strokeOpacity="0.48"
                strokeWidth="1"
              />
              <rect
                x="419"
                y="198.5"
                width="45"
                height="11.5"
                rx="3.5"
                fill="#192848"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A7 - A9'])}
              />
              <text
                x="441.5"
                y="206.5"
                textAnchor="middle"
                fill="#FCA5A5"
                fontSize="6.8"
                fontWeight="800"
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
                stroke="#E8B951"
                strokeWidth="1.3"
              />
              {/* Subtle Glass Sheen Diagonal */}
              <path
                d="M 476 92 L 502 72 L 514 72 L 476 102 Z"
                fill="#FFFFFF"
                opacity="0.045"
                pointerEvents="none"
              />
              <rect
                x="474"
                y="71"
                width="48"
                height="16.5"
                rx="5"
                fill="#1D160B"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['C (Trong nhà)'])}
              />
              <text
                x="498"
                y="78.5"
                textAnchor="middle"
                fill="#F9DE91"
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

            {/* 7. ELEVATED SE VIP TERRACE: D1 - D2 (Cleanly above LỐI ĐI!) */}
            <g>
              <rect
                x="473"
                y="162"
                width="50"
                height="46"
                rx="5.5"
                fill="url(#zoneDeckGrad)"
                stroke="#F97316"
                strokeOpacity="0.58"
                strokeWidth="1"
              />
              <rect
                x="474"
                y="163"
                width="48"
                height="13.5"
                rx="4.5"
                fill="#241815"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['D1 - D2'])}
              />
              <text
                x="498"
                y="172"
                textAnchor="middle"
                fill="#FDBA74"
                fontSize="6.6"
                fontWeight="800"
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
                stroke="#F97316"
                strokeOpacity="0.6"
                strokeWidth="1.1"
              />
              <rect
                x="529"
                y="25"
                width="96"
                height="13"
                rx="5.5"
                fill="#2B1810"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['D3 - D10'])}
              />
              <text
                x="577"
                y="34"
                textAnchor="middle"
                fill="#FDBA74"
                fontSize="6.8"
                fontWeight="800"
                letterSpacing="0.8"
                pointerEvents="none"
              >
                KHÁN ĐÀI D (D3–D10)
              </text>

              {/* Center Aisle LỐI ĐI D (cleanly between seat 12 y=116.6 and seat 13 y=138.6) */}
              <rect
                x="531"
                y="122.5"
                width="92"
                height="10"
                rx="2.5"
                fill="url(#promenadeGrad)"
                stroke="#6482B4"
                strokeOpacity="0.35"
                strokeWidth="0.6"
                pointerEvents="none"
              />
              <text
                x="577"
                y="129.6"
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="6"
                fontWeight="800"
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
                fill="url(#walnutTimberGrad)"
                stroke="#E8B951"
                strokeOpacity="0.78"
                strokeWidth="1"
              />
              <text
                x="219"
                y="247.5"
                textAnchor="middle"
                fill="#FCE7A8"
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
                fill="#E8B951"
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
                stroke="#4B6CA8"
                strokeOpacity="0.5"
                strokeWidth="0.95"
              />
              <text
                x="180"
                y="273"
                textAnchor="middle"
                fill="#CBD5E1"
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
                fill="#CBD5E1"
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
                stroke="#4B6CA8"
                strokeOpacity="0.5"
                strokeWidth="0.95"
              />
              <text x="202" y="299" textAnchor="middle" fill="#FCA5A5" fontSize="6.2" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="202" y="308.5" textAnchor="middle" fill="#93C5FD" fontSize="6.2" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="202" y="318" textAnchor="middle" fill="#93C5FD" fontSize="6.2" fontWeight="800" pointerEvents="none">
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
                stroke="#EC008C"
                strokeOpacity="0.72"
                strokeWidth="1.15"
              />
              <text x="279" y="247" textAnchor="middle" fill="#F9A8D4" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A1
              </text>
              <text x="279" y="258" textAnchor="middle" fill="#F9A8D4" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A1
              </text>
              <text x="279" y="269" textAnchor="middle" fill="#F9A8D4" fontSize="6.8" fontWeight="800" pointerEvents="none">
                A2
              </text>
              {/* Clickable VVIP Badge in open right pocket of A2 */}
              <rect
                x="462"
                y="261.5"
                width="79"
                height="10.5"
                rx="5.25"
                fill="#2D0B24"
                stroke="#EC008C"
                strokeOpacity="0.65"
                strokeWidth="0.7"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['A1 - A2'])}
              />
              <text
                x="501.5"
                y="268.6"
                textAnchor="middle"
                fill="#F9A8D4"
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
                stroke="#E8B951"
                strokeOpacity="0.82"
                strokeWidth="1"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['Lưới võng trung tâm'])}
              />
              <text x="279" y="285" textAnchor="middle" fill="#FDE047" fontSize="6.5" fontWeight="800" pointerEvents="none">
                LV
              </text>
              <text x="541" y="285" textAnchor="end" fill="#F9DE91" fontSize="6" fontWeight="800" letterSpacing="0.8" pointerEvents="none">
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
                stroke="#4B6CA8"
                strokeOpacity="0.52"
                strokeWidth="1"
              />
              <text x="279" y="299" textAnchor="middle" fill="#FCA5A5" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="279" y="308.5" textAnchor="middle" fill="#93C5FD" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="279" y="318" textAnchor="middle" fill="#93C5FD" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B3
              </text>
              <text x="540" y="299" textAnchor="middle" fill="#FCA5A5" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B1
              </text>
              <text x="540" y="308.5" textAnchor="middle" fill="#93C5FD" fontSize="6.3" fontWeight="800" pointerEvents="none">
                B2
              </text>
              <text x="540" y="318" textAnchor="middle" fill="#93C5FD" fontSize="6.3" fontWeight="800" pointerEvents="none">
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
                stroke="#4B6CA8"
                strokeOpacity="0.52"
                strokeWidth="1"
              />
              <text
                x="279"
                y="350.5"
                textAnchor="middle"
                fill="#E2E8F0"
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
                stroke="#E8A849"
                strokeOpacity="0.55"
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
                  stroke="#93C5FD"
                  strokeOpacity="0.08"
                  strokeWidth="0.6"
                  pointerEvents="none"
                />
              ))}
              {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
                <text
                  key={lbl}
                  x="181"
                  y={378 + idx * 11.5}
                  textAnchor="middle"
                  fill={idx === 5 ? '#FDE68A' : '#FDBA74'}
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
                stroke="#E8A849"
                strokeOpacity="0.55"
                strokeWidth="1.05"
              />
              <rect
                x="81"
                y="287"
                width="68"
                height="14.5"
                rx="5"
                fill="#241A12"
                className="cursor-pointer"
                onClick={(e) => handleZoneHeaderClick(e, ['E7 - E12'])}
              />
              <text
                x="115"
                y="296.5"
                textAnchor="middle"
                fill="#FDBA74"
                fontSize="6.4"
                fontWeight="800"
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
                ? '#F9DE91'
                : isSoldOrLocked
                  ? '#19253A'
                  : isReserved
                    ? '#784815'
                    : tv.fill;

              const backrestFill = isInCart
                ? '#FFF7D6'
                : isSoldOrLocked
                  ? '#283956'
                  : isReserved
                    ? '#B4691E'
                    : tv.backrest;

              const strokeColor = isInCart
                ? '#141008'
                : isActive || isHovered
                  ? '#FFFFFF'
                  : isSoldOrLocked
                    ? 'rgba(148,163,184,0.22)'
                    : isReserved
                      ? 'rgba(251,191,36,0.45)'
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
                  opacity={matchesFilter ? (isSoldOrLocked ? 0.48 : 1) : 0.13}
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
                      stroke={isInCart ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.15"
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
                    strokeWidth={isInCart ? 0.75 : 0.45}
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
                      opacity="0.38"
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
                      opacity="0.55"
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
                      opacity="0.55"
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
                      opacity="0.55"
                      pointerEvents="none"
                    />
                  )}

                  {/* Cart Checkmark OR Semantic-Zoom Seat Number */}
                  {isInCart ? (
                    <path
                      d={`M ${cx - 1.25} ${cy + 0.05} L ${cx - 0.3} ${cy + 1.0} L ${cx + 1.4} ${cy - 0.85}`}
                      fill="none"
                      stroke="#141008"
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
                      fill="#FFFFFF"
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
                      fill="#64748B"
                      opacity="0.65"
                      pointerEvents="none"
                    />
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating Glass Hover Concierge Card (Desktop) */}
        {hoveredSeat && (
          <div className="pointer-events-none hidden lg:block absolute top-3 left-3 z-20 w-[256px] rounded-2xl p-3 bg-[#060D1E]/92 backdrop-blur-xl border border-[#E8B951]/45 shadow-[0_16px_40px_rgba(0,0,0,0.65)] text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-extrabold text-[#F6F1E7] text-sm">Ghế {hoveredSeat.id}</span>
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: MAP_TIER_VISUAL[hoveredSeat.tier].fill }}
                >
                  {TIER_META[hoveredSeat.tier].shortLabel}
                </span>
              </div>
              <span className="font-extrabold text-[#F9DE91] shrink-0">
                {currentShow.tierPrices[hoveredSeat.tier].toLocaleString('vi-VN')}đ
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/75">
              <span>Khu {hoveredSeat.zoneLabel}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#93C5FD]">
                <Eye className="w-3 h-3" />~{hoveredSeat.distanceToStage}m tới sân khấu
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.07] border border-white/10 text-white/85">
                {hoveredSeat.zoneLabel.includes('Trong nhà') ? (
                  <Home className="w-3 h-3 text-[#F9DE91]" />
                ) : hoveredSeat.shelter === 'open-air' ? (
                  <Sun className="w-3 h-3 text-amber-300" />
                ) : (
                  <Umbrella className="w-3 h-3 text-sky-300" />
                )}
                {getShelterLabel(hoveredSeat.shelter)}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-semibold ${
                  hoveredInCart
                    ? 'bg-[#E8B951]/25 text-[#F9DE91] border border-[#E8B951]/40'
                    : hoveredStatus === 'available'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : hoveredStatus === 'reserved'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-500/25 text-slate-300'
                }`}
              >
                {getStatusLabel(hoveredStatus, hoveredInCart)}
              </span>
            </div>

            {hoveredSeat.obstructionNote && (
              <div className="flex items-start gap-1.5 text-[10px] text-amber-200 bg-amber-500/15 border border-amber-400/25 rounded-lg px-2 py-1">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-300" />
                <span>{hoveredSeat.obstructionNote}</span>
              </div>
            )}

            <div className="text-[10px] text-[#F9DE91]/75 pt-1 border-t border-white/10 flex items-center justify-between">
              <span>Nhấp để chọn ghế</span>
              <span>Nhấp đúp: 360°</span>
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
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold backdrop-blur-md border transition ${
                    isSelected
                      ? 'bg-[#E8B951] text-[#141008] border-[#FCE7A8]'
                      : 'bg-[#071124]/80 text-white/80 border-white/15'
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
            className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#071124]/90 hover:bg-[#0C1B38] border border-[#E8B951]/45 text-[10.5px] font-semibold text-[#F9DE91] flex items-center gap-1.5 shadow-lg cursor-pointer transition"
          >
            <Maximize2 className="w-3 h-3" />
            <span>{zoom.toFixed(1)}x • Kéo để di chuyển • Đặt lại</span>
          </button>
        ) : (
          !isCompact && (
            <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#060E1E]/80 backdrop-blur-md border border-white/10 text-[10px] text-white/65 flex items-center gap-1.5">
              <Compass className="w-3 h-3 text-[#E8B951]" />
              <span>Cuộn chuột / chạm tên khu để phóng to • Nhấp đúp ghế xem 360°</span>
            </div>
          )
        )}
      </div>

      {/* Sleek Single-Row Interactive Tier & Status Legend */}
      <div className="px-3 py-2 bg-[#060E1E]/95 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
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
                className={`flex items-center justify-center sm:justify-start gap-1.5 min-w-0 px-2.5 py-1 rounded-xl border text-[10.5px] transition cursor-pointer ${
                  active
                    ? 'bg-[#E8B951]/22 border-[#E8B951] text-[#F9DE91] shadow-[0_0_14px_rgba(232,185,81,0.2)]'
                    : 'bg-white/[0.035] border-white/10 hover:bg-white/[0.08] hover:border-white/20 text-[#F6F1E7]'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-[4px] shrink-0 shadow-sm border border-white/30"
                  style={{ backgroundColor: MAP_TIER_VISUAL[tier].fill }}
                />
                <span className="truncate font-bold">{TIER_META[tier].shortLabel}</span>
                {!isCompact && (
                  <span className="hidden xl:inline text-[10px] text-[#F9DE91]/85 font-semibold">
                    {Math.round(tierPrice / 1000)}k
                  </span>
                )}
                {!isCompact && (
                  <span className="hidden 2xl:inline text-[9.5px] text-white/45">
                    ({stats.availByTier[tier]})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 text-[10px] text-white/70 w-full sm:w-auto">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F0149A] border border-white/35" />
            <span>Còn trống</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F9DE91] border border-[#141008]" />
            <span className="text-[#F9DE91] font-semibold">Đang chọn</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#784815] border border-amber-400/50" />
            <span>Đang giữ</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#19253A] border border-slate-500/40" />
            <span>Đã bán</span>
          </span>
        </div>
      </div>
    </div>
  );
}
