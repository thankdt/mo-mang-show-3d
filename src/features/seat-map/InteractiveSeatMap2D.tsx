import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Expand,
  Eye,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Sun,
  Umbrella,
  X,
} from 'lucide-react';
import { ALL_SEATS, SEATS_BY_ID } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import {
  formatVnd,
  getSeatStatusText,
  SHELTER_LABELS_2D,
  TIER_DESIGN_2D,
  TIER_ORDER,
} from '@/features/booking-2d/designTokens2D';
import { useVenueStore } from '@/store/useVenueStore';
import type {
  SeatRecord,
  SeatShelterFilter,
  SeatStatus,
  SeatStatusFilter,
  TicketTier,
} from '@/types/venue';

export interface InteractiveSeatMap2DProps {
  compact?: boolean;
  variant?: 'hero' | 'compact';
  onSeatPicked?: (seatId: string) => void;
  className?: string;
}

const VB_X = -10;
const VB_Y = 14;
const VB_WIDTH = 656;
const VB_HEIGHT = 442;
const CENTER_X = VB_X + VB_WIDTH / 2;
const CENTER_Y = VB_Y + VB_HEIGHT / 2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.6;
const DRAG_THRESHOLD_PX = 6;
const MOBILE_OVERVIEW_ZOOM_GATE = 1.42;

const QUICK_ZONE_PRESETS: Array<{
  id: string;
  label: string;
  zones: string[];
}> = [
  { id: 'all', label: 'Toàn cảnh', zones: [] },
  { id: 'vvip', label: 'A1–A2 & Lưới võng', zones: ['A1 - A2', 'Lưới võng trung tâm'] },
  { id: 'cliff-a', label: 'Khu lưới A3–A6', zones: ['A3 (Lưới)', 'A4 - A5', 'A6'] },
  { id: 'zone-c', label: 'A7–A9 & Khu C', zones: ['A7 - A9', 'C (Trong nhà)'] },
  { id: 'zone-b', label: 'Khán đài B', zones: ['B1 - B4', 'B5 - B6', 'B7 - B12'] },
  { id: 'zone-d', label: 'Khán đài D', zones: ['D1 - D2', 'D3 - D10'] },
  { id: 'zone-e', label: 'Tầng 2–3 (Khu E)', zones: ['E0 - E5', 'E7 - E12'] },
];

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function clampPan(px: number, py: number, z: number): { x: number; y: number } {
  if (z <= 1.005) return { x: 0, y: 0 };
  const maxPanX = Math.min(330, (VB_WIDTH / 2) * (z - 1));
  const maxPanY = Math.min(230, (VB_HEIGHT / 2) * (z - 1));
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, px)),
    y: Math.max(-maxPanY, Math.min(maxPanY, py)),
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function matchesStatusFilter(status: SeatStatus, filter: SeatStatusFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'available') return status === 'available';
  if (filter === 'reserved') return status === 'reserved';
  if (filter === 'sold') return status === 'sold' || status === 'unavailable';
  return true;
}

function matchesShelterFilter(
  shelter: SeatRecord['shelter'],
  filter: SeatShelterFilter
): boolean {
  if (filter === 'ALL') return true;
  return shelter === filter;
}

function matchesSearchQuery(seat: SeatRecord, queryNorm: string): boolean {
  if (!queryNorm) return true;
  const corpus = `${seat.id} | ${seat.groupCode} | KHU ${seat.groupCode} | KHU ${seat.section} | ${seat.zoneLabel} | KHU ${seat.zoneLabel}`.toUpperCase();
  return corpus.includes(queryNorm);
}

function getSeatFacingOn2D(groupCode: string): 'up' | 'right' | 'left' {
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

function getSvgRenderMetrics(svgEl: SVGSVGElement | null) {
  if (!svgEl) {
    return { scale: 1, offsetX: 0, offsetY: 0, rectLeft: 0, rectTop: 0, rectW: 1, rectH: 1 };
  }
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0, rectLeft: 0, rectTop: 0, rectW: 1, rectH: 1 };
  }
  const scale = Math.min(rect.width / VB_WIDTH, rect.height / VB_HEIGHT);
  const renderedW = VB_WIDTH * scale;
  const renderedH = VB_HEIGHT * scale;
  return {
    scale,
    offsetX: rect.left + (rect.width - renderedW) / 2,
    offsetY: rect.top + (rect.height - renderedH) / 2,
    rectLeft: rect.left,
    rectTop: rect.top,
    rectW: rect.width,
    rectH: rect.height,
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

function svgToContainerPx(
  svgX: number,
  svgY: number,
  zoom: number,
  pan: { x: number; y: number },
  svgEl: SVGSVGElement | null
): { x: number; y: number; containerW: number; containerH: number } {
  const { scale, offsetX, offsetY, rectLeft, rectTop, rectW, rectH } = getSvgRenderMetrics(svgEl);
  const transformedX = CENTER_X + (svgX - CENTER_X + pan.x) * zoom;
  const transformedY = CENTER_Y + (svgY - CENTER_Y + pan.y) * zoom;
  const clientX = offsetX + (transformedX - VB_X) * scale;
  const clientY = offsetY + (transformedY - VB_Y) * scale;
  return {
    x: clientX - rectLeft,
    y: clientY - rectTop,
    containerW: rectW,
    containerH: rectH,
  };
}

interface SeatGlyph2DProps {
  seat: SeatRecord;
  status: SeatStatus;
  isInCart: boolean;
  isActive: boolean;
  isHovered: boolean;
  matchesFilter: boolean;
  showSeatNumber: boolean;
  hitTargetRadius: number;
  onHover: (seatId: string | null) => void;
  onActivate: (
    seat: SeatRecord,
    status: SeatStatus,
    isInCart: boolean,
    e: React.MouseEvent<SVGGElement>
  ) => void;
  onDoubleActivate: (seatId: string, e: React.MouseEvent<SVGGElement>) => void;
}

/**
 * Memoized Top-Down Architectural Vector Seat Component.
 * Re-renders ONLY when this individual seat's status, selection, hover, or semantic zoom changes.
 */
const SeatGlyph2D = memo(function SeatGlyph2D({
  seat,
  status,
  isInCart,
  isActive,
  isHovered,
  matchesFilter,
  showSeatNumber,
  hitTargetRadius,
  onHover,
  onActivate,
  onDoubleActivate,
}: SeatGlyph2DProps) {
  const isHighlighted = isInCart || isActive || isHovered;
  const isSoldOrLocked = (status === 'sold' || status === 'unavailable') && !isInCart;
  const isReserved = status === 'reserved' && !isInCart;

  const tv = TIER_DESIGN_2D[seat.tier];

  // Fill: Selected -> Deep Forest Pine #153D33 | Sold -> #D9DDDB | Reserved -> Hatch pattern | Available -> Tier
  const fill = isInCart
    ? '#153D33'
    : isSoldOrLocked
      ? '#D9DDDB'
      : isReserved
        ? 'url(#mmReservedHatch)'
        : tv.fill;

  const backrestFill = isInCart
    ? '#5FA892'
    : isSoldOrLocked
      ? '#C5CAC7'
      : isReserved
        ? '#B7B0A2'
        : tv.backrest;

  const strokeColor = isInCart
    ? '#FFFFFF'
    : isActive || isHovered
      ? '#171B19'
      : isSoldOrLocked
        ? '#C5CAC7'
        : isReserved
          ? '#A59E90'
          : tv.border;

  const cx = seat.map2D.x;
  const cy = seat.map2D.y;
  const isPillow = seat.seatType === 'hammock-beanbag';
  const isBench = seat.seatType === 'bench-cushion';
  const facing = getSeatFacingOn2D(seat.groupCode);

  const w = isPillow ? 8.0 : isBench ? 5.6 : 4.8;
  const h = isPillow ? 5.2 : 4.6;
  const rx = isPillow ? 2.4 : 1.35;

  return (
    <g
      data-seat-id={seat.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
      className={`mm-seat-node ${isSoldOrLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      opacity={matchesFilter ? (isSoldOrLocked ? 0.78 : 1) : 0.14}
      onMouseEnter={() => onHover(seat.id)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => onActivate(seat, status, isInCart, e)}
      onDoubleClick={(e) => onDoubleActivate(seat.id, e)}
    >
      {/* Safe invisible hit target (<= 3.25 SVG units < 3.30 half-min-distance) */}
      <circle cx={cx} cy={cy} r={hitTargetRadius} fill="transparent" />

      {/* Outer Halo for Selected / Active / Hovered */}
      {isHighlighted && (
        <rect
          x={cx - w / 2 - 1.15}
          y={cy - h / 2 - 1.15}
          width={w + 2.3}
          height={h + 2.3}
          rx={rx + 0.9}
          fill="none"
          stroke={isInCart ? '#153D33' : '#171B19'}
          strokeWidth={isInCart ? 1.05 : 0.95}
        />
      )}

      {/* Top-Down Architectural Seat Cushion */}
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={rx}
        fill={fill}
        stroke={strokeColor}
        strokeWidth={isInCart ? 0.75 : isActive || isHovered ? 0.7 : 0.42}
      />

      {/* Oriented Backrest / Lounge Pillow Contour */}
      {isPillow ? (
        <rect
          x={cx - w * 0.28}
          y={cy - h * 0.17}
          width={w * 0.56}
          height={h * 0.34}
          rx={0.85}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.35 : 0.52}
          pointerEvents="none"
        />
      ) : facing === 'up' ? (
        <rect
          x={cx - w * 0.34}
          y={cy + h / 2 - 1.05}
          width={w * 0.68}
          height={0.8}
          rx={0.4}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.45 : 0.75}
          pointerEvents="none"
        />
      ) : facing === 'right' ? (
        <rect
          x={cx - w / 2 + 0.25}
          y={cy - h * 0.32}
          width={0.8}
          height={h * 0.64}
          rx={0.4}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.45 : 0.75}
          pointerEvents="none"
        />
      ) : (
        <rect
          x={cx + w / 2 - 1.05}
          y={cy - h * 0.32}
          width={0.8}
          height={h * 0.64}
          rx={0.4}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.45 : 0.75}
          pointerEvents="none"
        />
      )}

      {/* Non-Color Redundant Status Cues + Semantic Zoom Seat Number */}
      {isInCart ? (
        <path
          d={`M ${cx - 1.2} ${cy + 0.05} L ${cx - 0.28} ${cy + 0.95} L ${cx + 1.35} ${cy - 0.85}`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="0.95"
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      ) : isSoldOrLocked ? (
        <line
          x1={cx - 1.0}
          y1={cy}
          x2={cx + 1.0}
          y2={cy}
          stroke="#9CA4A0"
          strokeWidth="0.7"
          strokeLinecap="round"
          pointerEvents="none"
        />
      ) : isReserved ? (
        <circle
          cx={cx}
          cy={cy}
          r="0.85"
          fill="#8A8273"
          pointerEvents="none"
        />
      ) : showSeatNumber || isActive || isHovered ? (
        <text
          x={cx}
          y={cy + 0.72}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="2.15"
          fontWeight="700"
          pointerEvents="none"
        >
          {seat.seatNumber}
        </text>
      ) : null}
    </g>
  );
});

/**
 * Premium Architectural Interactive 2D Venue & Seat Map
 * ("An intimate live music experience above the clouds" — 876 seats across 45 groups)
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
  const filterShelter = useVenueStore((s) => s.filterShelter);
  const filterMaxPrice = useVenueStore((s) => s.filterMaxPrice);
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
  const [hoveredZoneGroup, setHoveredZoneGroup] = useState<{
    title: string;
    zones: string[];
  } | null>(null);
  const [isFullscreenMap, setIsFullscreenMap] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRafRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');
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

  const stopViewAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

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

  const animateToView = useCallback(
    (rawTargetZoom: number, rawTargetPan: { x: number; y: number }, durationMs = 350) => {
      stopViewAnimation();
      const targetZoom = rawTargetZoom <= 1.01 ? 1 : clampZoom(rawTargetZoom);
      const targetPan =
        targetZoom <= 1.01 ? { x: 0, y: 0 } : clampPan(rawTargetPan.x, rawTargetPan.y, targetZoom);

      if (prefersReducedMotion() || durationMs <= 0) {
        commitView(targetZoom, targetPan);
        return;
      }

      const startZoom = viewRef.current.zoom;
      const startPanX = viewRef.current.pan.x;
      const startPanY = viewRef.current.pan.y;
      if (
        Math.abs(targetZoom - startZoom) < 0.01 &&
        Math.abs(targetPan.x - startPanX) < 0.5 &&
        Math.abs(targetPan.y - startPanY) < 0.5
      ) {
        commitView(targetZoom, targetPan);
        return;
      }

      const startTime = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const curZ = startZoom + (targetZoom - startZoom) * eased;
        const curX = startPanX + (targetPan.x - startPanX) * eased;
        const curY = startPanY + (targetPan.y - startPanY) * eased;
        commitView(curZ, { x: curX, y: curY });
        if (t < 1) {
          animRafRef.current = requestAnimationFrame(tick);
        } else {
          animRafRef.current = null;
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [commitView, stopViewAnimation]
  );

  useEffect(() => stopViewAnimation, [stopViewAnimation]);

  // ESC exits expanded fullscreen map mode cleanly
  useEffect(() => {
    if (!isFullscreenMap) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreenMap(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenMap]);

  const resetView = useCallback(() => {
    setActiveQuickPreset('all');
    animateToView(1, { x: 0, y: 0 }, 320);
  }, [animateToView]);

  const stepZoom = useCallback(
    (delta: number) => {
      const { zoom: z0, pan: p0 } = viewRef.current;
      const nextZoom = clampZoom(z0 + delta);
      animateToView(nextZoom, p0, 220);
    },
    [animateToView]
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
      const spanX = Math.max(66, maxX - minX + 74);
      const spanY = Math.max(66, maxY - minY + 74);
      const fitZoom = Math.min(VB_WIDTH / spanX, VB_HEIGHT / spanY);
      const targetZoom = Math.max(1.75, Math.min(2.75, fitZoom));
      if (presetId) {
        setActiveQuickPreset(presetId);
      }
      animateToView(
        targetZoom,
        {
          x: CENTER_X - cx,
          y: CENTER_Y - cy,
        },
        360
      );
    },
    [animateToView, resetView]
  );

  const currentShow = useMemo(
    () => DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0],
    [selectedShowId]
  );

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);
  const queryNorm = searchQuery.trim().replace(/\s+/g, ' ').toUpperCase();
  const effectiveStatusFilter: SeatStatusFilter =
    filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';

  const fitFilteredView = useCallback(() => {
    const matching = ALL_SEATS.filter((s) => {
      if (filterTier !== 'ALL' && s.tier !== filterTier) return false;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (!matchesShelterFilter(s.shelter, filterShelter)) return false;
      if (filterMaxPrice !== null && currentShow.tierPrices[s.tier] > filterMaxPrice) return false;
      if (!matchesSearchQuery(s, queryNorm)) return false;
      const st = statuses[s.id] ?? 'available';
      return matchesStatusFilter(st, effectiveStatusFilter);
    });

    if (matching.length === 0 || matching.length === ALL_SEATS.length) {
      resetView();
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of matching) {
      if (s.map2D.x < minX) minX = s.map2D.x;
      if (s.map2D.x > maxX) maxX = s.map2D.x;
      if (s.map2D.y < minY) minY = s.map2D.y;
      if (s.map2D.y > maxY) maxY = s.map2D.y;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const spanX = Math.max(80, maxX - minX + 90);
    const spanY = Math.max(80, maxY - minY + 90);
    const fitZoom = Math.max(1, Math.min(2.6, Math.min(VB_WIDTH / spanX, VB_HEIGHT / spanY)));
    animateToView(fitZoom, { x: CENTER_X - cx, y: CENTER_Y - cy }, 340);
  }, [
    animateToView,
    currentShow.tierPrices,
    effectiveStatusFilter,
    filterMaxPrice,
    filterShelter,
    filterTier,
    filterZone,
    queryNorm,
    resetView,
    statuses,
  ]);

  // Native non-passive wheel listener to zoom smoothly toward cursor
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopViewAnimation();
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
  }, [commitView, stopViewAnimation, isFullscreenMap]);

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
      animateToView(
        targetZoom,
        {
          x: CENTER_X - seat.map2D.x,
          y: CENTER_Y - seat.map2D.y,
        },
        360
      );
      return;
    }

    if (map2DFocusRequest.zoneLabel) {
      zoomToZones([map2DFocusRequest.zoneLabel]);
      return;
    }

    resetView();
  }, [map2DFocusRequest, animateToView, resetView, zoomToZones]);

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
    lastPointerTypeRef.current = e.pointerType;
    stopViewAnimation();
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

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    const availByTier: Record<TicketTier, number> = {
      VVIP: 0,
      VIP: 0,
      Standard: 0,
      Economy: 0,
    };
    const zoneMetrics: Record<
      string,
      { total: number; available: number; minPrice: number; maxPrice: number }
    > = {};

    for (const s of ALL_SEATS) {
      const st = statuses[s.id] ?? 'available';
      const price = currentShow.tierPrices[s.tier];
      if (st === 'available') {
        availByTier[s.tier]++;
      }

      if (!zoneMetrics[s.zoneLabel]) {
        zoneMetrics[s.zoneLabel] = {
          total: 0,
          available: 0,
          minPrice: price,
          maxPrice: price,
        };
      }
      const zm = zoneMetrics[s.zoneLabel];
      zm.total++;
      if (st === 'available') zm.available++;
      if (price < zm.minPrice) zm.minPrice = price;
      if (price > zm.maxPrice) zm.maxPrice = price;

      if (filterTier !== 'ALL' && s.tier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (!matchesShelterFilter(s.shelter, filterShelter)) continue;
      if (filterMaxPrice !== null && price > filterMaxPrice) continue;
      if (!matchesSearchQuery(s, queryNorm)) continue;
      if (!matchesStatusFilter(st, effectiveStatusFilter)) continue;
      total++;
      if (st === 'available') available++;
    }
    return { total, available, availByTier, zoneMetrics };
  }, [
    statuses,
    currentShow.tierPrices,
    filterTier,
    filterZone,
    filterShelter,
    filterMaxPrice,
    effectiveStatusFilter,
    queryNorm,
  ]);

  const hoveredZoneSummary = useMemo(() => {
    if (!hoveredZoneGroup) return null;
    let total = 0;
    let available = 0;
    let minPrice = Infinity;
    let maxPrice = 0;
    for (const z of hoveredZoneGroup.zones) {
      const zm = stats.zoneMetrics[z];
      if (!zm) continue;
      total += zm.total;
      available += zm.available;
      if (zm.minPrice < minPrice) minPrice = zm.minPrice;
      if (zm.maxPrice > maxPrice) maxPrice = zm.maxPrice;
    }
    if (total === 0) return null;
    const priceLabel =
      minPrice === maxPrice
        ? formatVnd(minPrice)
        : `${formatVnd(minPrice)} – ${formatVnd(maxPrice)}`;
    return {
      title: hoveredZoneGroup.title,
      total,
      available,
      priceLabel,
    };
  }, [hoveredZoneGroup, stats.zoneMetrics]);

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const hoveredStatus: SeatStatus = hoveredSeat
    ? (statuses[hoveredSeat.id] ?? 'available')
    : 'available';
  const hoveredInCart = hoveredSeat ? cartSet.has(hoveredSeat.id) : false;

  const tooltipPlacement = useMemo(() => {
    if (!hoveredSeat) return null;
    const pos = svgToContainerPx(hoveredSeat.map2D.x, hoveredSeat.map2D.y, zoom, pan, svgRef.current);
    const cardW = 244;
    const cardH = hoveredSeat.obstructionNote ? 148 : 118;
    let left = pos.x + 14;
    if (left + cardW > pos.containerW - 12) {
      left = Math.max(12, pos.x - cardW - 14);
    }
    let top = pos.y - cardH - 12;
    if (top < 12) {
      top = Math.min(pos.containerH - cardH - 12, pos.y + 16);
    }
    return { left, top };
  }, [hoveredSeat, zoom, pan]);

  const hitTargetRadius = isCompact ? 3.2 : 3.25;
  const showSeatNumbers = zoom >= 1.75;

  const handleZoneClick = useCallback(
    (e: React.MouseEvent, zones: string[]) => {
      if (
        performance.now() < gestureRef.current.suppressClickUntil ||
        gestureRef.current.didDrag
      ) {
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      zoomToZones(zones);
    },
    [zoomToZones]
  );

  const handleSeatHover = useCallback(
    (seatId: string | null) => {
      setHoveredSeat(seatId);
    },
    [setHoveredSeat]
  );

  const handleSeatActivate = useCallback(
    (
      seat: SeatRecord,
      status: SeatStatus,
      isInCart: boolean,
      e: React.MouseEvent<SVGGElement>
    ) => {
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

      // Smart touch-first mobile precision guard (Section 12):
      // If user taps on a small phone screen at overview zoom (< 1.42x), zoom smoothly into the zone first!
      const isTouchOnSmallScreen =
        lastPointerTypeRef.current === 'touch' &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024;
      if (!isCompact && isTouchOnSmallScreen && viewRef.current.zoom < MOBILE_OVERVIEW_ZOOM_GATE) {
        zoomToZones([seat.zoneLabel]);
        return;
      }

      focusSeat(seat.id, experienceMode === '3d');
      if (status === 'available' || isInCart) {
        void toggleSeatInCart(seat.id);
      }
      onSeatPicked?.(seat.id);
    },
    [experienceMode, focusSeat, isCompact, onSeatPicked, toggleSeatInCart, zoomToZones]
  );

  const handleSeatDoubleActivate = useCallback(
    (seatId: string, e: React.MouseEvent<SVGGElement>) => {
      e.stopPropagation();
      enterSeatView(seatId);
    },
    [enterSeatView]
  );

  const isZoneHighlighted = (zones: string[]) => {
    if (!hoveredZoneGroup) return false;
    return zones.some((z) => hoveredZoneGroup.zones.includes(z));
  };

  const zoneDeckFill = (zones: string[], special?: 'indoor' | 'net') => {
    if (isZoneHighlighted(zones)) return '#EDF4F0';
    if (special === 'indoor') return '#F5F9F7';
    if (special === 'net') return 'url(#mmWovenNet)';
    return '#FFFFFF';
  };

  const zoneDeckStroke = (zones: string[]) =>
    isZoneHighlighted(zones) ? '#153D33' : '#DCE2DD';

  const zoneDeckStrokeWidth = (zones: string[]) =>
    isZoneHighlighted(zones) ? 1.35 : 0.95;

  const containerClasses = isFullscreenMap
    ? 'fixed inset-3 sm:inset-5 z-50 surface-card rounded-2xl overflow-hidden flex flex-col shadow-2xl'
    : `surface-card rounded-2xl overflow-hidden flex flex-col ${
        isCompact ? '' : 'flex-1 min-h-0 h-full'
      } ${className ?? ''}`;

  return (
    <>
      {isFullscreenMap && (
        <div
          className="fixed inset-0 z-40 bg-[#171B19]/35 backdrop-blur-[2px]"
          onClick={() => setIsFullscreenMap(false)}
          aria-hidden="true"
        />
      )}

      <div className={containerClasses}>
        {/* Minimalist Quick-Zone Bar (Clean, airy, zero heavy borders or uppercase shouting) */}
        {!isCompact && (
          <div className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[#E5E8E5] bg-white shrink-0">
            <div
              data-testid="quick-zone-tabs"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1"
            >
              {QUICK_ZONE_PRESETS.map((pz) => {
                const isSelected = activeQuickPreset === pz.id;
                return (
                  <button
                    key={pz.id}
                    type="button"
                    onClick={() => zoomToZones(pz.zones, pz.id)}
                    className={`h-8 px-2.5 xl:px-3 rounded-lg text-[12px] xl:text-[12.5px] font-medium whitespace-nowrap transition cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-[#153D33] text-white shadow-sm'
                        : 'text-[#5B6661] hover:bg-[#F2F4F0] hover:text-[#171B19]'
                    }`}
                  >
                    {pz.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden 2xl:flex items-center gap-2.5 shrink-0 text-[12.5px] text-[#5B6661] tabular-nums">
              <span>
                Còn <strong className="font-semibold text-[#153D33]">{stats.available}</strong>/{stats.total} ghế
              </span>
            </div>

            {isFullscreenMap && (
              <button
                type="button"
                onClick={() => setIsFullscreenMap(false)}
                className="h-8 px-2.5 rounded-lg btn-secondary text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Thu gọn</span>
              </button>
            )}
          </div>
        )}

        {/* Interactive Zoom/Pan/Pinch Architectural Canvas */}
        <div
          ref={viewportRef}
          style={{
            touchAction: 'none',
            backgroundColor: '#F4F5F1',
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
              {/* Soft Architectural Sightline Fan From Stage */}
              <radialGradient id="mmStageSightline" cx="50%" cy="22%" r="65%">
                <stop offset="0%" stopColor="#153D33" stopOpacity="0.065" />
                <stop offset="55%" stopColor="#B58A4A" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#F4F5F1" stopOpacity="0" />
              </radialGradient>

              {/* Deep Forest Pine Architectural Stage Deck */}
              <linearGradient id="mmStageForestGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1A473B" />
                <stop offset="100%" stopColor="#13352C" />
              </linearGradient>

              {/* Soft Woven Pattern for Khu Lưới A3 & Lưới Võng */}
              <pattern
                id="mmWovenNet"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="8" height="8" fill="#FAF8F3" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="#B58A4A"
                  strokeOpacity="0.16"
                  strokeWidth="0.7"
                />
                <line
                  x1="0"
                  y1="0"
                  x2="8"
                  y2="0"
                  stroke="#B58A4A"
                  strokeOpacity="0.16"
                  strokeWidth="0.7"
                />
              </pattern>

              {/* Diagonal Hatch Pattern for Reserved Seats (Non-Color Redundancy) */}
              <pattern
                id="mmReservedHatch"
                width="3.2"
                height="3.2"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="3.2" height="3.2" fill="#ECEAE3" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="3.2"
                  stroke="#A8A193"
                  strokeWidth="1.05"
                />
              </pattern>
            </defs>

            <g
              transform={`translate(${CENTER_X + pan.x * zoom}, ${CENTER_Y + pan.y * zoom}) scale(${zoom}) translate(${-CENTER_X}, ${-CENTER_Y})`}
            >
              {/* ============================================================
                  LAYER 0: SUBTLE TOPOGRAPHIC CONTOURS & TAM ĐẢO PINE SILHOUETTE
                  ============================================================ */}
              <g pointerEvents="none">
                <path
                  d="M -180 128 Q 110 16, 338 30 T 820 124"
                  fill="none"
                  stroke="#E2E6E0"
                  strokeWidth="0.9"
                />
                <path
                  d="M -200 172 Q 115 48, 338 58 T 840 168"
                  fill="none"
                  stroke="#E5E9E3"
                  strokeWidth="0.8"
                  strokeDasharray="5 6"
                />
                <path
                  d="M -180 404 Q 120 478, 340 468 T 820 398"
                  fill="none"
                  stroke="#E4E8E2"
                  strokeWidth="0.85"
                />

                {/* Whisper-subtle Pine Ridge Silhouettes Behind Stage */}
                {[
                  { x: 244, y: 63, s: 0.85 },
                  { x: 263, y: 56, s: 1.05 },
                  { x: 412, y: 56, s: 1.0 },
                  { x: 432, y: 62, s: 0.8 },
                ].map((tree, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${tree.x}, ${tree.y}) scale(${tree.s})`}
                    opacity="0.32"
                  >
                    <polygon points="0,-14 -7,-2 7,-2" fill="#CBD5CF" />
                    <polygon points="0,-9 -8.5,4 8.5,4" fill="#D5DDD8" />
                  </g>
                ))}

                {/* Soft Directional Audience Sightline Field */}
                <ellipse cx="338" cy="242" rx="248" ry="165" fill="url(#mmStageSightline)" />
              </g>

              {/* ============================================================
                  LAYER 1: ARCHITECTURAL TOP-DOWN STAGE ("Mơ Màng • SÂN KHẤU")
                  ============================================================ */}
              <g pointerEvents="none">
                {/* Subtle Glass Canopy Outer Architectural Projection */}
                <ellipse
                  cx="338"
                  cy="125"
                  rx="75"
                  ry="49"
                  fill="none"
                  stroke="#C8D1CC"
                  strokeWidth="0.8"
                  strokeDasharray="3.5 3.5"
                />

                {/* 5-Step Architectural Front Apron Stairs */}
                <path
                  d="M 315 164 L 361 164 L 364 218 L 312 218 Z"
                  fill="#EAE6DC"
                  stroke="#CFC7B8"
                  strokeWidth="0.9"
                />
                {[174, 183, 192, 201, 210].map((sy) => (
                  <path
                    key={sy}
                    d={`M 314 ${sy} Q 338 ${sy - 2.2}, 362 ${sy}`}
                    fill="none"
                    stroke="#C5BBA8"
                    strokeWidth="0.8"
                  />
                ))}

                {/* Signature Cloud-Contoured Stage Deck in Deep Forest Pine */}
                <path
                  d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z"
                  fill="url(#mmStageForestGrad)"
                  stroke="#0F2D25"
                  strokeWidth="1.2"
                />

                {/* Delicate Champagne Gold Inner Rim */}
                <path
                  d="M 284 156 C 263 153, 259 126, 276 114 C 274 94, 296 82, 316 90 C 327 76, 349 76, 360 90 C 380 82, 402 94, 400 114 C 417 126, 413 153, 392 156 C 378 168, 298 168, 284 156 Z"
                  transform="translate(338, 124) scale(0.935) translate(-338, -124)"
                  fill="none"
                  stroke="#B58A4A"
                  strokeOpacity="0.62"
                  strokeWidth="0.85"
                />

                {/* Brand Wordmark & Stage Title */}
                <text
                  x="338"
                  y="121"
                  textAnchor="middle"
                  fill="#FAF9F5"
                  fontSize="19"
                  fontWeight="600"
                  fontFamily='"Dancing Script", "Playfair Display", serif'
                >
                  Mơ Màng
                </text>
                <text
                  x="338"
                  y="141"
                  textAnchor="middle"
                  fill="#E5C896"
                  fontSize="7.4"
                  fontWeight="700"
                  letterSpacing="2.2"
                >
                  SÂN KHẤU
                </text>
                {/* Subtle Sightline Direction Chevron */}
                <path
                  d="M 333 150 L 338 153.5 L 343 150"
                  fill="none"
                  stroke="#B58A4A"
                  strokeOpacity="0.85"
                  strokeWidth="0.95"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* ============================================================
                  LAYER 2: NEUTRAL ARCHITECTURAL WALKWAYS, STAIRS & COFFEE BAR
                  ============================================================ */}
              <g pointerEvents="none">
                {/* Main Horizontal Promenade ("Lối đi chính") */}
                <rect
                  x="154"
                  y="218"
                  width="472"
                  height="15"
                  rx="4"
                  fill="#E8EBE6"
                  stroke="#D8DDD6"
                  strokeWidth="0.8"
                />
                <text
                  x="244"
                  y="228"
                  textAnchor="middle"
                  fill="#6E7973"
                  fontSize="7.1"
                  fontWeight="600"
                  letterSpacing="1.2"
                >
                  LỐI ĐI CHÍNH
                </text>
                <text
                  x="466"
                  y="228"
                  textAnchor="middle"
                  fill="#6E7973"
                  fontSize="7.1"
                  fontWeight="600"
                  letterSpacing="1.2"
                >
                  LỐI ĐI CHÍNH
                </text>

                {/* Left Cliff Step-Down & Vertical Corridor */}
                <path
                  d="M 80 237 L 168 237 L 168 333 L 154 333 L 154 249 L 80 249 Z"
                  fill="#E8EBE6"
                  stroke="#D8DDD6"
                  strokeWidth="0.75"
                />
                <text
                  x="118"
                  y="245.5"
                  textAnchor="middle"
                  fill="#75807A"
                  fontSize="6.1"
                  fontWeight="600"
                  letterSpacing="0.9"
                >
                  LỐI ĐI
                </text>

                {/* Mid-Gallery Horizontal Walkway */}
                <rect
                  x="154"
                  y="323"
                  width="408"
                  height="10"
                  rx="2.5"
                  fill="#E8EBE6"
                  stroke="#D8DDD6"
                  strokeWidth="0.75"
                />
                <text
                  x="232"
                  y="330.1"
                  textAnchor="middle"
                  fill="#75807A"
                  fontSize="5.9"
                  fontWeight="600"
                  letterSpacing="1"
                >
                  LỐI ĐI
                </text>
                <text
                  x="410"
                  y="330.1"
                  textAnchor="middle"
                  fill="#75807A"
                  fontSize="5.9"
                  fontWeight="600"
                  letterSpacing="1"
                >
                  LỐI ĐI TẦNG GIỮA
                </text>

                {/* Quầy Vé & Mơ Màng Coffee Bar */}
                <rect
                  x="172"
                  y="237"
                  width="94"
                  height="23"
                  rx="5.5"
                  fill="#EFECE4"
                  stroke="#D7D0C1"
                  strokeWidth="0.85"
                />
                <text
                  x="219"
                  y="247.2"
                  textAnchor="middle"
                  fill="#5A5345"
                  fontSize="6.3"
                  fontWeight="700"
                  letterSpacing="0.5"
                >
                  Quầy vé • Quầy bar
                </text>
                <text
                  x="219"
                  y="255.2"
                  textAnchor="middle"
                  fill="#877C68"
                  fontSize="5.2"
                  fontWeight="600"
                  letterSpacing="0.5"
                >
                  Mơ Màng Coffee
                </text>

                {/* Right Staircases ("Cầu thang") */}
                <rect
                  x="564"
                  y="238"
                  width="52"
                  height="83"
                  rx="5"
                  fill="#EFECE4"
                  stroke="#D7D0C1"
                  strokeWidth="0.85"
                />
                {[247, 256, 265, 293, 302, 311].map((ty) => (
                  <line
                    key={ty}
                    x1="569"
                    y1={ty}
                    x2="611"
                    y2={ty}
                    stroke="#D5CEBF"
                    strokeWidth="0.7"
                  />
                ))}
                <text
                  x="590"
                  y="281.5"
                  textAnchor="middle"
                  fill="#665E4F"
                  fontSize="6.2"
                  fontWeight="600"
                  letterSpacing="0.4"
                >
                  Cầu thang
                </text>

                <rect
                  x="564"
                  y="335"
                  width="62"
                  height="27"
                  rx="5"
                  fill="#EFECE4"
                  stroke="#D7D0C1"
                  strokeWidth="0.85"
                />
                <text
                  x="595"
                  y="350.5"
                  textAnchor="middle"
                  fill="#665E4F"
                  fontSize="6.1"
                  fontWeight="600"
                  letterSpacing="0.4"
                >
                  Cầu thang
                </text>
              </g>

              {/* ============================================================
                  LAYER 3: REFINED ARCHITECTURAL ZONE PLATFORMS (ZERO BLACK BARS!)
                  ============================================================ */}

              {/* 1. LEFT WING: KHÁN ĐÀI B7 - B12 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khán đài B (B7 – B12)', zones: ['B7 - B12'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="10"
                  y="124"
                  width="66"
                  height="154"
                  rx="6.5"
                  fill={zoneDeckFill(['B7 - B12'])}
                  stroke={zoneDeckStroke(['B7 - B12'])}
                  strokeWidth={zoneDeckStrokeWidth(['B7 - B12'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['B7 - B12'])}
                />
                <text
                  x="43"
                  y="135.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.8"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['B7 - B12'])}
                >
                  B12 – B7
                </text>
              </g>

              {/* 2. LEFT CLIFF: A6 */}
              <g
                onMouseEnter={() => setHoveredZoneGroup({ title: 'Khu A6', zones: ['A6'] })}
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="80"
                  y="124"
                  width="26"
                  height="108"
                  rx="6"
                  fill={zoneDeckFill(['A6'])}
                  stroke={zoneDeckStroke(['A6'])}
                  strokeWidth={zoneDeckStrokeWidth(['A6'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['A6'])}
                />
                <text
                  x="93"
                  y="135.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.9"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['A6'])}
                >
                  A6
                </text>
              </g>

              {/* 3. LEFT CLIFF ROPE NET: KHU LƯỚI A3 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu lưới A3', zones: ['A3 (Lưới)'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="110"
                  y="124"
                  width="152"
                  height="39"
                  rx="6.5"
                  fill={zoneDeckFill(['A3 (Lưới)'], 'net')}
                  stroke={isZoneHighlighted(['A3 (Lưới)']) ? '#153D33' : '#DFD5C3'}
                  strokeWidth={zoneDeckStrokeWidth(['A3 (Lưới)'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['A3 (Lưới)'])}
                />
                <text
                  x="186"
                  y="135.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="7"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['A3 (Lưới)'])}
                >
                  Khu lưới A3
                </text>
              </g>

              {/* 4. LEFT GARDEN TERRACE: A4 - A5 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu A4 – A5', zones: ['A4 - A5'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="110"
                  y="167"
                  width="155"
                  height="47"
                  rx="6.5"
                  fill={zoneDeckFill(['A4 - A5'])}
                  stroke={zoneDeckStroke(['A4 - A5'])}
                  strokeWidth={zoneDeckStrokeWidth(['A4 - A5'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['A4 - A5'])}
                />
                <text
                  x="117.5"
                  y="181"
                  textAnchor="middle"
                  fill="#4E5B55"
                  fontSize="6.4"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  A4
                </text>
                <text
                  x="117.5"
                  y="193"
                  textAnchor="middle"
                  fill="#4E5B55"
                  fontSize="6.4"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  A4
                </text>
                <text
                  x="155"
                  y="206"
                  textAnchor="middle"
                  fill="#4E5B55"
                  fontSize="6.5"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  A5
                </text>
              </g>

              {/* 5. RIGHT STAGE-SIDE STEPPED TERRACE: A7 - A9 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu A7 – A9', zones: ['A7 - A9'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <path
                  d="M 438 92 L 468 92 L 468 212 L 415 212 L 415 116 Z"
                  fill={zoneDeckFill(['A7 - A9'])}
                  stroke={zoneDeckStroke(['A7 - A9'])}
                  strokeWidth={zoneDeckStrokeWidth(['A7 - A9'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['A7 - A9'])}
                />
                <text
                  x="441.5"
                  y="206.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.8"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['A7 - A9'])}
                >
                  A7 – A9
                </text>
              </g>

              {/* 6. GROUND-FLOOR INDOOR HOUSE: KHU C (TRONG NHÀ) */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu C (Trong nhà)', zones: ['C (Trong nhà)'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="473"
                  y="70"
                  width="50"
                  height="86"
                  rx="6.5"
                  fill={zoneDeckFill(['C (Trong nhà)'], 'indoor')}
                  stroke={isZoneHighlighted(['C (Trong nhà)']) ? '#153D33' : '#C3D3CB'}
                  strokeWidth={zoneDeckStrokeWidth(['C (Trong nhà)'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['C (Trong nhà)'])}
                />
                <text
                  x="498"
                  y="79.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.6"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['C (Trong nhà)'])}
                >
                  Khu C
                </text>
                <text
                  x="498"
                  y="86"
                  textAnchor="middle"
                  fill="#5B6661"
                  fontSize="5"
                  fontWeight="600"
                  pointerEvents="none"
                >
                  Trong nhà
                </text>
              </g>

              {/* 7. ELEVATED SE TERRACE: D1 - D2 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu D1 – D2', zones: ['D1 - D2'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="473"
                  y="162"
                  width="50"
                  height="46"
                  rx="6"
                  fill={zoneDeckFill(['D1 - D2'])}
                  stroke={zoneDeckStroke(['D1 - D2'])}
                  strokeWidth={zoneDeckStrokeWidth(['D1 - D2'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['D1 - D2'])}
                />
                <text
                  x="498"
                  y="173"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.6"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['D1 - D2'])}
                >
                  D1 – D2
                </text>
              </g>

              {/* 8. STEEP EAST COVERED GRANDSTAND: KHÁN ĐÀI D (D3 - D10) */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khán đài D (D3 – D10)', zones: ['D3 - D10'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="528"
                  y="24"
                  width="98"
                  height="190"
                  rx="7"
                  fill={zoneDeckFill(['D3 - D10'])}
                  stroke={zoneDeckStroke(['D3 - D10'])}
                  strokeWidth={zoneDeckStrokeWidth(['D3 - D10'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['D3 - D10'])}
                />
                <text
                  x="577"
                  y="34.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.8"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['D3 - D10'])}
                >
                  Khán đài D (D3–D10)
                </text>

                {/* Center Aisle Lối đi D */}
                <rect
                  x="531"
                  y="122.5"
                  width="92"
                  height="10"
                  rx="2.5"
                  fill="#E8EBE6"
                  pointerEvents="none"
                />
                <text
                  x="577"
                  y="129.4"
                  textAnchor="middle"
                  fill="#6E7973"
                  fontSize="5.8"
                  fontWeight="600"
                  letterSpacing="0.8"
                  pointerEvents="none"
                >
                  LỐI ĐI D
                </text>
              </g>

              {/* 9. BALCONY ABOVE BAR: B5 - B6 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu B5 – B6', zones: ['B5 - B6'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="172"
                  y="263"
                  width="94"
                  height="26"
                  rx="5.5"
                  fill={zoneDeckFill(['B5 - B6'])}
                  stroke={zoneDeckStroke(['B5 - B6'])}
                  strokeWidth={zoneDeckStrokeWidth(['B5 - B6'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['B5 - B6'])}
                />
                <text
                  x="180"
                  y="273"
                  textAnchor="middle"
                  fill="#4E5B55"
                  fontSize="6.3"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  B5
                </text>
                <text
                  x="180"
                  y="284"
                  textAnchor="middle"
                  fill="#4E5B55"
                  fontSize="6.3"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  B6
                </text>
              </g>

              {/* 10. B1 - B3 LEFT WING (Seats 01..04) */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu B1 – B4', zones: ['B1 - B4'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="194"
                  y="291.5"
                  width="72"
                  height="29.5"
                  rx="5.5"
                  fill={zoneDeckFill(['B1 - B4'])}
                  stroke={zoneDeckStroke(['B1 - B4'])}
                  strokeWidth={zoneDeckStrokeWidth(['B1 - B4'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['B1 - B4'])}
                />
                <text x="202.5" y="299" textAnchor="middle" fill="#4E5B55" fontSize="6" fontWeight="700" pointerEvents="none">
                  B1
                </text>
                <text x="202.5" y="308.5" textAnchor="middle" fill="#4E5B55" fontSize="6" fontWeight="700" pointerEvents="none">
                  B2
                </text>
                <text x="202.5" y="318" textAnchor="middle" fill="#4E5B55" fontSize="6" fontWeight="700" pointerEvents="none">
                  B3
                </text>
              </g>

              {/* 11. CENTER FRONT VVIP: A1 - A2 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu A1 – A2 (VVIP)', zones: ['A1 - A2'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="270"
                  y="237"
                  width="278"
                  height="37"
                  rx="6.5"
                  fill={isZoneHighlighted(['A1 - A2']) ? '#F5F1E7' : '#FFFFFF'}
                  stroke={isZoneHighlighted(['A1 - A2']) ? '#153D33' : '#DFD5C3'}
                  strokeWidth={zoneDeckStrokeWidth(['A1 - A2'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['A1 - A2'])}
                />
                <text x="279.5" y="247" textAnchor="middle" fill="#78571D" fontSize="6.6" fontWeight="700" pointerEvents="none">
                  A1
                </text>
                <text x="279.5" y="258" textAnchor="middle" fill="#78571D" fontSize="6.6" fontWeight="700" pointerEvents="none">
                  A1
                </text>
                <text x="279.5" y="269" textAnchor="middle" fill="#78571D" fontSize="6.6" fontWeight="700" pointerEvents="none">
                  A2
                </text>
                <text
                  x="502"
                  y="269"
                  textAnchor="middle"
                  fill="#876128"
                  fontSize="6.2"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['A1 - A2'])}
                >
                  Khu A1 – A2 (VVIP)
                </text>
              </g>

              {/* 12. CENTER HAMMOCK LOUNGE: LƯỚI VÕNG (LV) */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({
                    title: 'Lưới võng trung tâm (LV)',
                    zones: ['Lưới võng trung tâm'],
                  })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="270"
                  y="275.5"
                  width="278"
                  height="14.5"
                  rx="5"
                  fill={zoneDeckFill(['Lưới võng trung tâm'], 'net')}
                  stroke={isZoneHighlighted(['Lưới võng trung tâm']) ? '#153D33' : '#DFD5C3'}
                  strokeWidth={zoneDeckStrokeWidth(['Lưới võng trung tâm'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['Lưới võng trung tâm'])}
                />
                <text x="280" y="285" textAnchor="middle" fill="#78571D" fontSize="6.3" fontWeight="700" pointerEvents="none">
                  LV
                </text>
                <text
                  x="541"
                  y="285"
                  textAnchor="end"
                  fill="#78571D"
                  fontSize="6.1"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  Lưới võng
                </text>
              </g>

              {/* 13. CENTER COVERED GALLERY: B1 - B3 (Seats 05..23) */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu B1 – B4', zones: ['B1 - B4'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="270"
                  y="291.5"
                  width="278"
                  height="29.5"
                  rx="6"
                  fill={zoneDeckFill(['B1 - B4'])}
                  stroke={zoneDeckStroke(['B1 - B4'])}
                  strokeWidth={zoneDeckStrokeWidth(['B1 - B4'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['B1 - B4'])}
                />
                <text x="279.5" y="299" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B1
                </text>
                <text x="279.5" y="308.5" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B2
                </text>
                <text x="279.5" y="318" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B3
                </text>
                <text x="539.5" y="299" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B1
                </text>
                <text x="539.5" y="308.5" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B2
                </text>
                <text x="539.5" y="318" textAnchor="middle" fill="#4E5B55" fontSize="6.1" fontWeight="700" pointerEvents="none">
                  B3
                </text>
              </g>

              {/* 14. CURVED WOODEN LOUNGE BENCH: B4 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Khu B1 – B4', zones: ['B1 - B4'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="270"
                  y="335"
                  width="286"
                  height="27"
                  rx="6"
                  fill={zoneDeckFill(['B1 - B4'])}
                  stroke={zoneDeckStroke(['B1 - B4'])}
                  strokeWidth={zoneDeckStrokeWidth(['B1 - B4'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['B1 - B4'])}
                />
                <text
                  x="279.5"
                  y="350.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.8"
                  fontWeight="700"
                  pointerEvents="none"
                >
                  B4
                </text>
              </g>

              {/* 15. FLOOR 2 PANORAMIC GRANDSTAND: E0 - E5 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Tầng 2 (E0 – E5)', zones: ['E0 - E5'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="172"
                  y="366"
                  width="386"
                  height="78"
                  rx="7"
                  fill={zoneDeckFill(['E0 - E5'])}
                  stroke={zoneDeckStroke(['E0 - E5'])}
                  strokeWidth={zoneDeckStrokeWidth(['E0 - E5'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['E0 - E5'])}
                />
                {[381.8, 393.3, 404.8, 416.3, 427.8].map((ry) => (
                  <line
                    key={ry}
                    x1="191"
                    y1={ry}
                    x2="551"
                    y2={ry}
                    stroke="#ECEFED"
                    strokeWidth="0.65"
                    pointerEvents="none"
                  />
                ))}
                {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
                  <text
                    key={lbl}
                    x="181.5"
                    y={378 + idx * 11.5}
                    textAnchor="middle"
                    fill="#4E5B55"
                    fontSize="6.4"
                    fontWeight="700"
                    pointerEvents="none"
                  >
                    {lbl}
                  </text>
                ))}
              </g>

              {/* 16. FLOOR 3 HIGH WEST GRANDSTAND: E12 - E7 */}
              <g
                onMouseEnter={() =>
                  setHoveredZoneGroup({ title: 'Tầng 3 (E7 – E12)', zones: ['E7 - E12'] })
                }
                onMouseLeave={() => setHoveredZoneGroup(null)}
              >
                <rect
                  x="80"
                  y="286"
                  width="70"
                  height="158"
                  rx="7"
                  fill={zoneDeckFill(['E7 - E12'])}
                  stroke={zoneDeckStroke(['E7 - E12'])}
                  strokeWidth={zoneDeckStrokeWidth(['E7 - E12'])}
                  className="cursor-pointer transition-colors"
                  onClick={(e) => handleZoneClick(e, ['E7 - E12'])}
                />
                <text
                  x="115"
                  y="297.5"
                  textAnchor="middle"
                  fill="#153D33"
                  fontSize="6.4"
                  fontWeight="700"
                  className="cursor-pointer"
                  onClick={(e) => handleZoneClick(e, ['E7 - E12'])}
                >
                  E12 – E7 (Tầng 3)
                </text>
              </g>

              {/* ============================================================
                  LAYER 4: ALL 876 MEMOIZED VECTOR SEATS
                  ============================================================ */}
              {ALL_SEATS.map((seat) => {
                const status = statuses[seat.id] ?? 'available';
                const isInCart = cartSet.has(seat.id);
                const isActive = activeSeatId === seat.id;
                const isHovered = hoveredSeatId === seat.id;
                const price = currentShow.tierPrices[seat.tier];

                const matchesFilter =
                  (filterTier === 'ALL' || seat.tier === filterTier) &&
                  (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                  matchesShelterFilter(seat.shelter, filterShelter) &&
                  (filterMaxPrice === null || price <= filterMaxPrice) &&
                  matchesStatusFilter(status, effectiveStatusFilter) &&
                  matchesSearchQuery(seat, queryNorm);

                return (
                  <SeatGlyph2D
                    key={seat.id}
                    seat={seat}
                    status={status}
                    isInCart={isInCart}
                    isActive={isActive}
                    isHovered={isHovered}
                    matchesFilter={matchesFilter}
                    showSeatNumber={showSeatNumbers}
                    hitTargetRadius={hitTargetRadius}
                    onHover={handleSeatHover}
                    onActivate={handleSeatActivate}
                    onDoubleActivate={handleSeatDoubleActivate}
                  />
                );
              })}
            </g>
          </svg>

          {/* Back to Overview Floating Pill (when zoomed in) */}
          {zoom > 1.08 && (
            <button
              type="button"
              onClick={resetView}
              className="absolute top-3 left-3 z-20 h-9 px-3.5 rounded-xl bg-white/95 hover:bg-white border border-[#E5E8E5] shadow-[0_4px_16px_rgba(23,27,25,0.08)] text-[12.5px] font-semibold text-[#153D33] flex items-center gap-1.5 cursor-pointer transition mm-popover-anim"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại toàn cảnh</span>
            </button>
          )}

          {/* Zone Hover Summary Pill (when hovering a zone platform & not hovering a specific seat) */}
          {!hoveredSeat && hoveredZoneSummary && !isCompact && (
            <div className="pointer-events-none hidden md:flex items-center gap-2.5 absolute top-3 right-14 z-20 px-3.5 py-2 rounded-xl bg-white/95 backdrop-blur-md border border-[#E5E8E5] shadow-[0_6px_20px_rgba(23,27,25,0.08)] text-xs mm-popover-anim">
              <span className="font-semibold text-[#171B19]">{hoveredZoneSummary.title}</span>
              <span className="text-[#D0D7D2]">•</span>
              <span className="text-[#153D33] font-semibold tabular-nums">
                {hoveredZoneSummary.priceLabel}
              </span>
              <span className="text-[#D0D7D2]">•</span>
              <span className="text-[#5B6661] tabular-nums">
                Còn {hoveredZoneSummary.available}/{hoveredZoneSummary.total} ghế
              </span>
            </div>
          )}

          {/* Floating Seat Hover Tooltip (Desktop — follows hovered seat cleanly) */}
          {hoveredSeat && tooltipPlacement && !isCompact && (
            <div
              style={{
                left: `${tooltipPlacement.left}px`,
                top: `${tooltipPlacement.top}px`,
              }}
              className="pointer-events-none hidden lg:block absolute z-30 w-[244px] rounded-xl p-3 bg-white/95 backdrop-blur-md border border-[#E5E8E5] shadow-[0_12px_32px_rgba(23,27,25,0.12)] text-xs space-y-1.5 mm-popover-anim"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-[#171B19] text-[13.5px]">
                    Ghế {hoveredSeat.id}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold text-white shrink-0"
                    style={{ backgroundColor: TIER_DESIGN_2D[hoveredSeat.tier].fill }}
                  >
                    {TIER_DESIGN_2D[hoveredSeat.tier].shortLabel}
                  </span>
                </div>
                <span className="font-bold text-[#153D33] shrink-0 tabular-nums text-[13px]">
                  {formatVnd(currentShow.tierPrices[hoveredSeat.tier])}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#5B6661] tabular-nums">
                <span>Khu {hoveredSeat.zoneLabel}</span>
                <span className="text-[#D0D7D2]">•</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3 h-3 text-[#153D33]" />
                  Cách sân khấu ~{hoveredSeat.distanceToStage}m
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-[#5B6661]">
                  {hoveredSeat.zoneLabel.includes('Trong nhà') ? (
                    <Home className="w-3 h-3 text-[#153D33]" />
                  ) : hoveredSeat.shelter === 'open-air' ? (
                    <Sun className="w-3 h-3 text-[#B58A4A]" />
                  ) : (
                    <Umbrella className="w-3 h-3 text-[#37826C]" />
                  )}
                  {SHELTER_LABELS_2D[hoveredSeat.shelter]}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-semibold ${
                    hoveredInCart
                      ? 'bg-[#E9F1ED] text-[#153D33]'
                      : hoveredStatus === 'available'
                        ? 'bg-[#E9F1ED] text-[#24835C]'
                        : hoveredStatus === 'reserved'
                          ? 'bg-[#F8F3EA] text-[#876128]'
                          : 'bg-[#F2F4F0] text-[#5B6661]'
                  }`}
                >
                  {getSeatStatusText(hoveredStatus, hoveredInCart)}
                </span>
              </div>

              {hoveredSeat.obstructionNote && (
                <div className="flex items-start gap-1.5 text-[11px] text-[#876128] bg-[#F8F3EA] border border-[#E5D3B3] rounded-lg px-2 py-1">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-[#B58A4A]" />
                  <span>{hoveredSeat.obstructionNote}</span>
                </div>
              )}
            </div>
          )}

          {/* Floating Map Controls (Bottom-Right Empty Pocket — Never Obscures Any Seat!) */}
          <div className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-20 flex flex-col items-center gap-1 p-1 rounded-xl bg-white/95 backdrop-blur-md border border-[#E5E8E5] shadow-[0_6px_20px_rgba(23,27,25,0.08)]">
            <button
              type="button"
              onClick={() => stepZoom(0.55)}
              disabled={zoom >= MAX_ZOOM - 0.01}
              title="Phóng to (+)"
              aria-label="Phóng to sơ đồ"
              className="w-9 h-9 rounded-lg hover:bg-[#F2F4F0] disabled:opacity-35 text-[#171B19] flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepZoom(-0.55)}
              disabled={zoom <= MIN_ZOOM + 0.01}
              title="Thu nhỏ (-)"
              aria-label="Thu nhỏ sơ đồ"
              className="w-9 h-9 rounded-lg hover:bg-[#F2F4F0] disabled:opacity-35 text-[#171B19] flex items-center justify-center transition cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="w-5 h-px bg-[#E5E8E5]" />
            <button
              type="button"
              onClick={fitFilteredView}
              title="Căn vừa khung hình"
              aria-label="Căn vừa khung hình"
              className="w-9 h-9 rounded-lg hover:bg-[#F2F4F0] text-[#171B19] flex items-center justify-center transition cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            {!isCompact && (
              <button
                type="button"
                onClick={() => setIsFullscreenMap((v) => !v)}
                title={isFullscreenMap ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                aria-label={isFullscreenMap ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                className="hidden sm:flex w-9 h-9 rounded-lg hover:bg-[#F2F4F0] text-[#171B19] items-center justify-center transition cursor-pointer"
              >
                {isFullscreenMap ? (
                  <Minimize2 className="w-4 h-4 text-[#153D33]" />
                ) : (
                  <Expand className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={resetView}
              title="Đặt lại góc nhìn mặc định"
              aria-label="Đặt lại góc nhìn mặc định"
              className="w-9 h-9 rounded-lg hover:bg-[#F2F4F0] text-[#5B6661] hover:text-[#153D33] flex items-center justify-center transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Separated Dynamic Tier Price Legend & Seat Status Legend (Section 9) */}
        <div className="px-2.5 2xl:px-3.5 py-2 bg-white border-t border-[#E5E8E5] flex flex-col xl:flex-row xl:items-center justify-between gap-2 shrink-0">
          {/* Left: Dynamic Tier Price Legend (Clickable to filter/highlight; zero clipping at 1024..1920) */}
          <div
            data-testid="tier-price-legend"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            <span className="inline lg:hidden 2xl:inline text-[12px] font-medium text-[#5B6661] shrink-0 mr-0.5">
              Hạng vé:
            </span>
            {TIER_ORDER.map((tier) => {
              const active = filterTier === tier;
              const tierPrice = currentShow.tierPrices[tier];
              const td = TIER_DESIGN_2D[tier];
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setFilterTier(active ? 'ALL' : tier)}
                  aria-pressed={active}
                  title={
                    active
                      ? `Bỏ lọc hạng ${td.shortLabel}`
                      : `Lọc hạng ${td.shortLabel} (${formatVnd(tierPrice)})`
                  }
                  className={`h-8 px-2 2xl:px-2.5 rounded-lg border text-[11.5px] 2xl:text-[12px] flex items-center gap-1.5 shrink-0 transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#E9F1ED] border-[#153D33] text-[#153D33] font-semibold'
                      : 'bg-white border-[#E5E8E5] hover:bg-[#F7F7F4] text-[#171B19]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 2xl:w-3 2xl:h-3 rounded-[3.5px] shrink-0"
                    style={{
                      backgroundColor: td.fill,
                      boxShadow: `inset 0 0 0 1px ${td.border}`,
                    }}
                  />
                  <span className="font-semibold">{td.shortLabel}</span>
                  <span className={active ? 'text-[#153D33]' : 'text-[#5B6661]'}>
                    {formatVnd(tierPrice)}
                  </span>
                  {active && <X className="w-3 h-3 text-[#153D33] ml-0.5" />}
                </button>
              );
            })}
          </div>

          {/* Right: Distinct Seat Status Legend (Separated visually from Tier Legend) */}
          <div
            data-testid="seat-status-legend"
            className="flex items-center gap-2 2xl:gap-3.5 text-[11.5px] 2xl:text-[12px] text-[#5B6661] xl:pl-2.5 xl:border-l xl:border-[#E5E8E5] overflow-x-auto no-scrollbar shrink-0"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-3.5 h-3.5 rounded-[4px] bg-[#37826C] border border-[#25614F]" />
              <span>Còn trống</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-3.5 h-3.5 rounded-[4px] bg-[#153D33] text-white flex items-center justify-center text-[9px] font-bold leading-none">
                ✓
              </span>
              <span className="font-medium text-[#171B19]">Đang chọn</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                className="w-3.5 h-3.5 rounded-[4px] border border-[#A59E90] flex items-center justify-center"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(45deg, #ECEAE3 0px, #ECEAE3 2px, #C6BFB1 2px, #C6BFB1 3px)',
                }}
              >
                <Lock className="w-2 h-2 text-[#5B5548]" />
              </span>
              <span>Đang giữ</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-3.5 h-3.5 rounded-[4px] bg-[#D9DDDB] border border-[#C5CAC7] flex items-center justify-center text-[#87918C] text-[9px] leading-none">
                –
              </span>
              <span>Đã bán</span>
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
