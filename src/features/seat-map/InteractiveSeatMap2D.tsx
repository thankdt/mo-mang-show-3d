import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Check,
  Expand,
  Eye,
  Home,
  List,
  Lock,
  Map as MapIcon,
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
} from '@/features/booking-2d/designTokens2D';
import {
  DRAG_THRESHOLD_PX,
  getSeatFacingOn2D,
  MAP_CENTER,
  MAP_VIEWBOX,
  MAX_ZOOM,
  MIN_ZOOM,
  MOBILE_OVERVIEW_ZOOM_GATE,
  QUICK_ZONE_PRESETS,
  SECTION_DECKS,
  SEMANTIC_NUMBER_ZOOM,
  STAGE_GEOMETRY,
  WALKWAY_GEOMETRY,
} from '@/features/seat-map/mapGeometry';
import { useVenueStore } from '@/store/useVenueStore';
import type {
  SeatRecord,
  SeatShelterFilter,
  SeatStatus,
  SeatStatusFilter,
} from '@/types/venue';

export interface InteractiveSeatMap2DProps {
  compact?: boolean;
  variant?: 'hero' | 'compact';
  onSeatPicked?: (seatId: string) => void;
  className?: string;
  viewMode?: 'map' | 'list';
  onToggleViewMode?: () => void;
}

const VB_X = MAP_VIEWBOX.x;
const VB_Y = MAP_VIEWBOX.y;
const VB_WIDTH = MAP_VIEWBOX.width;
const VB_HEIGHT = MAP_VIEWBOX.height;
const CENTER_X = MAP_CENTER.x;
const CENTER_Y = MAP_CENTER.y;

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
  const corpus =
    `${seat.id} | ${seat.groupCode} | KHU ${seat.groupCode} | KHU ${seat.section} | ${seat.zoneLabel} | KHU ${seat.zoneLabel}`.toUpperCase();
  return corpus.includes(queryNorm);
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
  isLight: boolean;
  matchesFilter: boolean;
  showSeatNumber: boolean;
  hitTargetRadius: number;
  onHover: (seatId: string | null) => void;
  onActivate: (seatId: string, e: React.MouseEvent<SVGGElement>) => void;
  onDoubleActivate: (seatId: string, e: React.MouseEvent<SVGGElement>) => void;
}

/**
 * Memoized Vector Seat Node (Supports both Ticketbox Dark & Seats.io Light palettes).
 * Strictly primitive props + stable ref-backed callbacks ensure only the 1-2 changed seats re-render.
 */
const SeatGlyph2D = memo(function SeatGlyph2D({
  seat,
  status,
  isInCart,
  isActive,
  isHovered,
  isLight,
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

  const fill = isInCart
    ? '#2DC275'
    : isSoldOrLocked
      ? isLight
        ? '#CBD5E1'
        : '#505056'
      : isReserved
        ? isLight
          ? '#94A3B8'
          : '#85858F'
        : tv.fill;

  const backrestFill = isInCart
    ? '#86EFAC'
    : isSoldOrLocked
      ? isLight
        ? '#94A3B8'
        : '#3F3F46'
      : isReserved
        ? isLight
          ? '#64748B'
          : '#6E6E78'
        : tv.backrest;

  const activeOutline = isLight ? '#0F172A' : '#FFFFFF';

  const strokeColor = isInCart
    ? activeOutline
    : isActive || isHovered
      ? activeOutline
      : isSoldOrLocked
        ? isLight
          ? '#94A3B8'
          : '#3F3F46'
        : isReserved
          ? isLight
            ? '#64748B'
            : '#6E6E78'
          : tv.border;

  const cx = seat.map2D.x;
  const cy = seat.map2D.y;
  const isPillow = seat.seatType === 'hammock-beanbag';
  const isBench = seat.seatType === 'bench-cushion';
  const facing = getSeatFacingOn2D(seat.groupCode);

  const w = isPillow ? 7.8 : isBench ? 5.5 : 4.8;
  const h = isPillow ? 5.0 : 4.6;
  const rx = isPillow ? 2.2 : 1.25;

  return (
    <g
      data-seat-id={seat.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
      className={`tb-seat-node ${isSoldOrLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      opacity={matchesFilter ? (isSoldOrLocked ? 0.85 : 1) : 0.14}
      onMouseEnter={() => onHover(seat.id)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => onActivate(seat.id, e)}
      onDoubleClick={(e) => onDoubleActivate(seat.id, e)}
    >
      {/* Safe invisible hit target (<= 3.25 SVG units < 3.30 half-min-distance) */}
      <circle cx={cx} cy={cy} r={hitTargetRadius} fill="transparent" />

      {/* Outer Ring for Selected / Active / Hovered */}
      {isHighlighted && (
        <rect
          x={cx - w / 2 - 1.1}
          y={cy - h / 2 - 1.1}
          width={w + 2.2}
          height={h + 2.2}
          rx={rx + 0.8}
          fill="none"
          stroke={isInCart ? activeOutline : '#2DC275'}
          strokeWidth={isInCart ? 1.0 : 0.95}
        />
      )}

      {/* Clean Vector Seat Body */}
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={rx}
        fill={fill}
        stroke={strokeColor}
        strokeWidth={isInCart ? 0.75 : isActive || isHovered ? 0.7 : 0.4}
      />

      {/* Directional Backrest Accent (subtle orientation cue without clutter) */}
      {isPillow ? (
        <rect
          x={cx - w * 0.28}
          y={cy - h * 0.17}
          width={w * 0.56}
          height={h * 0.34}
          rx={0.8}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.25 : 0.38}
          pointerEvents="none"
        />
      ) : facing === 'up' ? (
        <rect
          x={cx - w * 0.34}
          y={cy + h / 2 - 1.0}
          width={w * 0.68}
          height={0.7}
          rx={0.35}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.3 : 0.62}
          pointerEvents="none"
        />
      ) : facing === 'right' ? (
        <rect
          x={cx - w / 2 + 0.25}
          y={cy - h * 0.32}
          width={0.7}
          height={h * 0.64}
          rx={0.35}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.3 : 0.62}
          pointerEvents="none"
        />
      ) : (
        <rect
          x={cx + w / 2 - 0.95}
          y={cy - h * 0.32}
          width={0.7}
          height={h * 0.64}
          rx={0.35}
          fill={backrestFill}
          opacity={isSoldOrLocked ? 0.3 : 0.62}
          pointerEvents="none"
        />
      )}

      {/* Non-Color Status Indicators + Semantic Zoom Seat Number */}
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
        <g
          pointerEvents="none"
          stroke={isLight ? '#64748B' : '#B8B8C0'}
          strokeWidth="0.65"
          strokeLinecap="round"
        >
          <line x1={cx - 0.95} y1={cy - 0.95} x2={cx + 0.95} y2={cy + 0.95} />
          <line x1={cx + 0.95} y1={cy - 0.95} x2={cx - 0.95} y2={cy + 0.95} />
        </g>
      ) : isReserved ? (
        <g pointerEvents="none">
          <line
            x1={cx - 1.15}
            y1={cy + 1.05}
            x2={cx + 1.15}
            y2={cy - 1.05}
            stroke="#27272A"
            strokeWidth="0.55"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="0.85" fill="#18181B" stroke="#E4E4E7" strokeWidth="0.35" />
        </g>
      ) : showSeatNumber || isActive || isHovered ? (
        <text
          x={cx}
          y={cy + 0.72}
          textAnchor="middle"
          fill="#18181B"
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
 * Ticketbox & Seats.io Inspired Dark Interactive 2D Venue & Seat Map (876 Seats)
 */
export function InteractiveSeatMap2D({
  compact = false,
  variant = 'hero',
  onSeatPicked,
  className,
  viewMode = 'map',
  onToggleViewMode,
}: InteractiveSeatMap2DProps) {
  const isCompact = compact || variant === 'compact';
  const uiTheme2D = useVenueStore((s) => s.uiTheme2D);
  const isLight = !isCompact && uiTheme2D === 'light';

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
  const setExperienceMode = useVenueStore((s) => s.setExperienceMode);
  const setMap2DViewport = useVenueStore((s) => s.setMap2DViewport);

  // Initialize from persisted map2DViewport ONLY when !isCompact (3D compact drawer stays isolated)
  const initialViewport = useMemo(() => {
    if (isCompact) {
      return { zoom: 1, pan: { x: 0, y: 0 }, activeQuickPreset: 'all' };
    }
    const saved = useVenueStore.getState().map2DViewport;
    return {
      zoom: clampZoom(saved.zoom || 1),
      pan: clampPan(saved.pan?.x ?? 0, saved.pan?.y ?? 0, clampZoom(saved.zoom || 1)),
      activeQuickPreset: saved.activeQuickPreset || 'all',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCompact]);

  const [zoom, setZoom] = useState(initialViewport.zoom);
  const [pan, setPan] = useState(initialViewport.pan);
  const [activeQuickPreset, setActiveQuickPreset] = useState<string>(
    initialViewport.activeQuickPreset
  );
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
    zoom: initialViewport.zoom,
    pan: initialViewport.pan,
  });
  const activePresetRef = useRef<string>(initialViewport.activeQuickPreset);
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
  const wheelSyncTimerRef = useRef<number | null>(null);

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);

  // Ref mirrors for stable seat callbacks (R4: prevents 876-node re-render on cart/status change)
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  const cartSetRef = useRef(cartSet);
  cartSetRef.current = cartSet;
  const experienceModeRef = useRef(experienceMode);
  experienceModeRef.current = experienceMode;

  const persistViewport = useCallback(
    (z: number, p: { x: number; y: number }, preset?: string) => {
      if (isCompact) return;
      const nextPreset = preset ?? activePresetRef.current;
      setMap2DViewport({
        zoom: z,
        pan: p,
        activeQuickPreset: nextPreset,
      });
    },
    [isCompact, setMap2DViewport]
  );

  // Flush viewport on unmount when in hero mode
  useEffect(() => {
    if (isCompact) return;
    return () => {
      if (wheelSyncTimerRef.current !== null) {
        window.clearTimeout(wheelSyncTimerRef.current);
      }
      setMap2DViewport({
        zoom: viewRef.current.zoom,
        pan: viewRef.current.pan,
        activeQuickPreset: activePresetRef.current,
      });
    };
  }, [isCompact, setMap2DViewport]);

  const stopViewAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  const commitView = useCallback(
    (rawZoom: number, rawPan: { x: number; y: number }) => {
      const nextZoom = rawZoom <= 1.01 ? 1 : clampZoom(rawZoom);
      const nextPan = nextZoom <= 1.01 ? { x: 0, y: 0 } : clampPan(rawPan.x, rawPan.y, nextZoom);
      viewRef.current = { zoom: nextZoom, pan: nextPan };
      setZoom(nextZoom);
      setPan(nextPan);
      if (nextZoom <= 1.01) {
        activePresetRef.current = 'all';
        setActiveQuickPreset('all');
      }
    },
    []
  );

  const animateToView = useCallback(
    (
      rawTargetZoom: number,
      rawTargetPan: { x: number; y: number },
      durationMs = 350,
      presetOverride?: string
    ) => {
      stopViewAnimation();
      const targetZoom = rawTargetZoom <= 1.01 ? 1 : clampZoom(rawTargetZoom);
      const targetPan =
        targetZoom <= 1.01 ? { x: 0, y: 0 } : clampPan(rawTargetPan.x, rawTargetPan.y, targetZoom);

      if (prefersReducedMotion() || durationMs <= 0) {
        commitView(targetZoom, targetPan);
        persistViewport(targetZoom, targetPan, presetOverride);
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
        persistViewport(targetZoom, targetPan, presetOverride);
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
          persistViewport(targetZoom, targetPan, presetOverride);
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [commitView, persistViewport, stopViewAnimation]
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
    activePresetRef.current = 'all';
    setActiveQuickPreset('all');
    animateToView(1, { x: 0, y: 0 }, 320, 'all');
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
      const targetZoom = Math.max(SEMANTIC_NUMBER_ZOOM, Math.min(2.75, fitZoom));
      if (presetId) {
        activePresetRef.current = presetId;
        setActiveQuickPreset(presetId);
      }
      animateToView(
        targetZoom,
        {
          x: CENTER_X - cx,
          y: CENTER_Y - cy,
        },
        360,
        presetId
      );
    },
    [animateToView, resetView]
  );

  const currentShow = useMemo(
    () => DEMO_SHOWS.find((x) => x.id === selectedShowId) ?? DEMO_SHOWS[0],
    [selectedShowId]
  );

  const queryNorm = searchQuery.trim().replace(/\s+/g, ' ').toUpperCase();
  const effectiveStatusFilter: SeatStatusFilter =
    filterStatus !== 'ALL' ? filterStatus : onlyAvailable ? 'available' : 'ALL';

  const filteredSeatIdSet = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < ALL_SEATS.length; i++) {
      const s = ALL_SEATS[i];
      if (filterTier !== 'ALL' && s.tier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (!matchesShelterFilter(s.shelter, filterShelter)) continue;
      if (filterMaxPrice !== null && currentShow.tierPrices[s.tier] > filterMaxPrice) continue;
      if (!matchesSearchQuery(s, queryNorm)) continue;
      const st = statuses[s.id] ?? 'available';
      if (!matchesStatusFilter(st, effectiveStatusFilter)) continue;
      set.add(s.id);
    }
    return set;
  }, [
    currentShow.tierPrices,
    effectiveStatusFilter,
    filterMaxPrice,
    filterShelter,
    filterTier,
    filterZone,
    queryNorm,
    statuses,
  ]);

  const fitFilteredView = useCallback(() => {
    if (filteredSeatIdSet.size === 0 || filteredSeatIdSet.size === ALL_SEATS.length) {
      resetView();
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < ALL_SEATS.length; i++) {
      const s = ALL_SEATS[i];
      if (!filteredSeatIdSet.has(s.id)) continue;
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
  }, [animateToView, filteredSeatIdSet, resetView]);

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
      } else {
        const cursorSvg = clientToSvg(e.clientX, e.clientY, svgRef.current);
        const nextPan = {
          x: p0.x + (cursorSvg.x - CENTER_X) * (1 / nextZoom - 1 / z0),
          y: p0.y + (cursorSvg.y - CENTER_Y) * (1 / nextZoom - 1 / z0),
        };
        commitView(nextZoom, nextPan);
      }

      if (!isCompact) {
        if (wheelSyncTimerRef.current !== null) {
          window.clearTimeout(wheelSyncTimerRef.current);
        }
        wheelSyncTimerRef.current = window.setTimeout(() => {
          persistViewport(viewRef.current.zoom, viewRef.current.pan);
        }, 120);
      }
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, [commitView, isCompact, persistViewport, stopViewAnimation, isFullscreenMap]);

  // Safety cleanup if a pointer is released outside the map surface
  useEffect(() => {
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.delete(e.pointerId);
      if (gestureRef.current.didDrag) {
        gestureRef.current.suppressClickUntil = performance.now() + 120;
        persistViewport(viewRef.current.zoom, viewRef.current.pan);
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
  }, [persistViewport]);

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
            // ignore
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
      persistViewport(viewRef.current.zoom, viewRef.current.pan);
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
    const zoneMetrics: Record<
      string,
      { total: number; available: number; minPrice: number; maxPrice: number }
    > = {};

    for (let i = 0; i < ALL_SEATS.length; i++) {
      const s = ALL_SEATS[i];
      const st = statuses[s.id] ?? 'available';
      const price = currentShow.tierPrices[s.tier];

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

      if (filteredSeatIdSet.has(s.id)) {
        total++;
        if (st === 'available') available++;
      }
    }
    return { total, available, zoneMetrics };
  }, [statuses, currentShow.tierPrices, filteredSeatIdSet]);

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
    const cardW = 248;
    const cardH = hoveredSeat.obstructionNote ? 152 : 122;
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
  const showSeatNumbers = zoom >= SEMANTIC_NUMBER_ZOOM;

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
    (seatId: string, e: React.MouseEvent<SVGGElement>) => {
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

      const seat = SEATS_BY_ID[seatId];
      if (!seat) return;

      const isTouchOnSmallScreen =
        lastPointerTypeRef.current === 'touch' &&
        typeof window !== 'undefined' &&
        window.innerWidth < 1024;
      if (!isCompact && isTouchOnSmallScreen && viewRef.current.zoom < MOBILE_OVERVIEW_ZOOM_GATE) {
        zoomToZones([seat.zoneLabel]);
        return;
      }

      const status = statusesRef.current[seat.id] ?? 'available';
      const isInCart = cartSetRef.current.has(seat.id);

      focusSeat(seat.id, experienceModeRef.current === '3d');
      if (status === 'available' || isInCart) {
        void toggleSeatInCart(seat.id);
      }
      onSeatPicked?.(seat.id);
    },
    [focusSeat, isCompact, onSeatPicked, toggleSeatInCart, zoomToZones]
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
    if (isLight) {
      if (isZoneHighlighted(zones)) return '#ECFDF5';
      if (special === 'indoor') return '#F8FAFC';
      if (special === 'net') return 'url(#tbWovenNetLight)';
      return '#FFFFFF';
    }
    if (isZoneHighlighted(zones)) return '#38383D';
    if (special === 'indoor') return '#2C2C32';
    if (special === 'net') return 'url(#tbWovenNetDark)';
    return '#27272A';
  };

  const zoneDeckStroke = (zones: string[], special?: 'indoor' | 'net') => {
    if (isLight) {
      if (isZoneHighlighted(zones)) return '#12874A';
      if (special === 'indoor') return '#94A3B8';
      return '#CBD5E1';
    }
    if (isZoneHighlighted(zones)) return '#2DC275';
    if (special === 'indoor') return '#52525B';
    return '#48484E';
  };

  const zoneDeckStrokeWidth = (zones: string[]) =>
    isZoneHighlighted(zones) ? 1.35 : 0.9;

  const containerClasses = isFullscreenMap
    ? 'fixed inset-3 sm:inset-5 z-50 bg-[#202023] border border-[#48484E] rounded-[10px] overflow-hidden flex flex-col shadow-2xl'
    : `bg-[#202023] border border-[#48484E] rounded-[10px] overflow-hidden flex flex-col ${
        isCompact ? '' : 'flex-1 min-h-0 h-full'
      } ${className ?? ''}`;

  return (
    <>
      {isFullscreenMap && (
        <div
          className="fixed inset-0 z-40 bg-[#18181B]/80"
          onClick={() => setIsFullscreenMap(false)}
          aria-hidden="true"
        />
      )}

      <div className={containerClasses}>
        {/* Quick Zone Navigation Bar (Hero 2D Workspace Only) */}
        {!isCompact && (
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 border-b border-[#48484E] bg-[#18181B] shrink-0">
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
                    className={`h-7 px-2.5 rounded-[6px] text-[12px] font-medium whitespace-nowrap transition cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-[#2DC275] text-[#18181B] font-bold'
                        : 'text-[#B8B8C0] hover:bg-[#38383D] hover:text-white'
                    }`}
                  >
                    {pz.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden 2xl:flex items-center gap-2 shrink-0 text-[12px] text-[#B8B8C0] tabular-nums">
              <span>
                Còn <strong className="font-bold text-[#2DC275]">{stats.available}</strong>/{stats.total} ghế
              </span>
            </div>

            {isFullscreenMap && (
              <button
                type="button"
                onClick={() => setIsFullscreenMap(false)}
                className="h-7 px-2.5 rounded-[6px] bg-[#424247] border border-[#48484E] text-white text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer hover:bg-[#45454A]"
              >
                <X className="w-3.5 h-3.5" />
                <span>Thu gọn</span>
              </button>
            )}
          </div>
        )}

        {/* Interactive Vector 2D Seat Map Canvas */}
        <div
          ref={viewportRef}
          style={{
            touchAction: 'none',
            backgroundColor: isLight ? '#EBEEF4' : '#202023',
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
              {/* Subtle Dark Grid Pattern for Net Seating Zones (A3 & Lưới võng) */}
              <pattern
                id="tbWovenNetDark"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="8" height="8" fill="#25252A" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="#48484E"
                  strokeOpacity="0.45"
                  strokeWidth="0.65"
                />
                <line
                  x1="0"
                  y1="0"
                  x2="8"
                  y2="0"
                  stroke="#48484E"
                  strokeOpacity="0.45"
                  strokeWidth="0.65"
                />
              </pattern>

              {/* Clean Light Grid Pattern for Net Seating Zones */}
              <pattern
                id="tbWovenNetLight"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="8" height="8" fill="#F8FAFC" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="#CBD5E1"
                  strokeOpacity="0.65"
                  strokeWidth="0.65"
                />
                <line
                  x1="0"
                  y1="0"
                  x2="8"
                  y2="0"
                  stroke="#CBD5E1"
                  strokeOpacity="0.65"
                  strokeWidth="0.65"
                />
              </pattern>
            </defs>

            <g
              transform={`translate(${CENTER_X + pan.x * zoom}, ${CENTER_Y + pan.y * zoom}) scale(${zoom}) translate(${-CENTER_X}, ${-CENTER_Y})`}
            >
              {/* ============================================================
                  LAYER 1: CLEAN FLAT VECTOR STAGE ("SÂN KHẤU")
                  ============================================================ */}
              <g pointerEvents="none">
                {/* Front Stage Apron */}
                <rect
                  x={STAGE_GEOMETRY.apronX}
                  y={STAGE_GEOMETRY.apronY}
                  width={STAGE_GEOMETRY.apronWidth}
                  height={STAGE_GEOMETRY.apronHeight}
                  rx={STAGE_GEOMETRY.apronRx}
                  fill={isLight ? '#334155' : '#242428'}
                  stroke={isLight ? '#1E293B' : '#48484E'}
                  strokeWidth="0.8"
                />

                {/* Flat Geometric Stage Deck */}
                <rect
                  x={STAGE_GEOMETRY.deckX}
                  y={STAGE_GEOMETRY.deckY}
                  width={STAGE_GEOMETRY.deckWidth}
                  height={STAGE_GEOMETRY.deckHeight}
                  rx={STAGE_GEOMETRY.deckRx}
                  fill={isLight ? '#1E293B' : '#27272A'}
                  stroke={isLight ? '#0F172A' : '#48484E'}
                  strokeWidth="1.25"
                />
                <rect
                  x={STAGE_GEOMETRY.deckX + 4}
                  y={STAGE_GEOMETRY.deckY + 4}
                  width={STAGE_GEOMETRY.deckWidth - 8}
                  height={STAGE_GEOMETRY.deckHeight - 8}
                  rx={STAGE_GEOMETRY.deckRx - 2}
                  fill="none"
                  stroke={isLight ? '#475569' : '#38383D'}
                  strokeWidth="0.8"
                />

                <text
                  x={STAGE_GEOMETRY.centerX}
                  y={STAGE_GEOMETRY.labelY}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11.5"
                  fontWeight="800"
                  letterSpacing="2.2"
                >
                  SÂN KHẤU
                </text>
                <text
                  x={STAGE_GEOMETRY.centerX}
                  y={STAGE_GEOMETRY.subLabelY}
                  textAnchor="middle"
                  fill={isLight ? '#CBD5E1' : '#92929D'}
                  fontSize="6"
                  fontWeight="600"
                  letterSpacing="1"
                >
                  MƠ MÀNG SHOW
                </text>

                {/* Stage-facing directional chevron */}
                <path
                  d={STAGE_GEOMETRY.chevronPath}
                  fill="none"
                  stroke="#2DC275"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* ============================================================
                  LAYER 2: ARCHITECTURAL WALKWAYS, BAR & STAIRCASES
                  ============================================================ */}
              <g pointerEvents="none">
                <rect
                  x={WALKWAY_GEOMETRY.mainPromenade.x}
                  y={WALKWAY_GEOMETRY.mainPromenade.y}
                  width={WALKWAY_GEOMETRY.mainPromenade.width}
                  height={WALKWAY_GEOMETRY.mainPromenade.height}
                  rx={WALKWAY_GEOMETRY.mainPromenade.rx}
                  fill={isLight ? '#DCE2EC' : '#18181B'}
                  stroke={isLight ? '#CBD5E1' : '#38383D'}
                  strokeWidth="0.75"
                />
                {WALKWAY_GEOMETRY.mainPromenadeLabels.map((lbl) => (
                  <text
                    key={lbl.x}
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    fill={isLight ? '#475569' : '#92929D'}
                    fontSize="6.6"
                    fontWeight="600"
                    letterSpacing="1.1"
                  >
                    {lbl.text}
                  </text>
                ))}

                <path
                  d={WALKWAY_GEOMETRY.leftCorridorPath}
                  fill={isLight ? '#DCE2EC' : '#18181B'}
                  stroke={isLight ? '#CBD5E1' : '#38383D'}
                  strokeWidth="0.75"
                />
                <text
                  x={WALKWAY_GEOMETRY.leftCorridorLabel.x}
                  y={WALKWAY_GEOMETRY.leftCorridorLabel.y}
                  textAnchor="middle"
                  fill={isLight ? '#475569' : '#92929D'}
                  fontSize="6"
                  fontWeight="600"
                  letterSpacing="0.9"
                >
                  {WALKWAY_GEOMETRY.leftCorridorLabel.text}
                </text>

                <rect
                  x={WALKWAY_GEOMETRY.midWalkway.x}
                  y={WALKWAY_GEOMETRY.midWalkway.y}
                  width={WALKWAY_GEOMETRY.midWalkway.width}
                  height={WALKWAY_GEOMETRY.midWalkway.height}
                  rx={WALKWAY_GEOMETRY.midWalkway.rx}
                  fill={isLight ? '#DCE2EC' : '#18181B'}
                  stroke={isLight ? '#CBD5E1' : '#38383D'}
                  strokeWidth="0.75"
                />
                {WALKWAY_GEOMETRY.midWalkwayLabels.map((lbl) => (
                  <text
                    key={lbl.x}
                    x={lbl.x}
                    y={lbl.y}
                    textAnchor="middle"
                    fill={isLight ? '#475569' : '#92929D'}
                    fontSize="5.8"
                    fontWeight="600"
                    letterSpacing="1"
                  >
                    {lbl.text}
                  </text>
                ))}

                {/* Bar & Ticket Service Area */}
                <rect
                  x={WALKWAY_GEOMETRY.serviceBar.x}
                  y={WALKWAY_GEOMETRY.serviceBar.y}
                  width={WALKWAY_GEOMETRY.serviceBar.width}
                  height={WALKWAY_GEOMETRY.serviceBar.height}
                  rx={WALKWAY_GEOMETRY.serviceBar.rx}
                  fill={isLight ? '#F8FAFC' : '#2C2C31'}
                  stroke={isLight ? '#CBD5E1' : '#48484E'}
                  strokeWidth="0.85"
                />
                <text
                  x="219"
                  y="247.2"
                  textAnchor="middle"
                  fill={isLight ? '#0F172A' : '#FFFFFF'}
                  fontSize="6.2"
                  fontWeight="700"
                  letterSpacing="0.4"
                >
                  Quầy vé • Quầy bar
                </text>
                <text
                  x="219"
                  y="255.2"
                  textAnchor="middle"
                  fill={isLight ? '#475569' : '#B8B8C0'}
                  fontSize="5.2"
                  fontWeight="500"
                  letterSpacing="0.4"
                >
                  Mơ Màng Coffee
                </text>

                {/* Staircases */}
                <rect
                  x={WALKWAY_GEOMETRY.staircaseUpper.x}
                  y={WALKWAY_GEOMETRY.staircaseUpper.y}
                  width={WALKWAY_GEOMETRY.staircaseUpper.width}
                  height={WALKWAY_GEOMETRY.staircaseUpper.height}
                  rx={WALKWAY_GEOMETRY.staircaseUpper.rx}
                  fill={isLight ? '#E4E9F2' : '#27272A'}
                  stroke={isLight ? '#CBD5E1' : '#48484E'}
                  strokeWidth="0.8"
                />
                {WALKWAY_GEOMETRY.staircaseUpper.treadYs.map((ty) => (
                  <line
                    key={ty}
                    x1="569"
                    y1={ty}
                    x2="611"
                    y2={ty}
                    stroke={isLight ? '#CBD5E1' : '#48484E'}
                    strokeWidth="0.7"
                  />
                ))}
                <text
                  x={WALKWAY_GEOMETRY.staircaseUpper.labelX}
                  y={WALKWAY_GEOMETRY.staircaseUpper.labelY}
                  textAnchor="middle"
                  fill={isLight ? '#475569' : '#B8B8C0'}
                  fontSize="6.2"
                  fontWeight="600"
                >
                  Cầu thang
                </text>

                <rect
                  x={WALKWAY_GEOMETRY.staircaseLower.x}
                  y={WALKWAY_GEOMETRY.staircaseLower.y}
                  width={WALKWAY_GEOMETRY.staircaseLower.width}
                  height={WALKWAY_GEOMETRY.staircaseLower.height}
                  rx={WALKWAY_GEOMETRY.staircaseLower.rx}
                  fill={isLight ? '#E4E9F2' : '#27272A'}
                  stroke={isLight ? '#CBD5E1' : '#48484E'}
                  strokeWidth="0.8"
                />
                <text
                  x={WALKWAY_GEOMETRY.staircaseLower.labelX}
                  y={WALKWAY_GEOMETRY.staircaseLower.labelY}
                  textAnchor="middle"
                  fill={isLight ? '#475569' : '#B8B8C0'}
                  fontSize="6.1"
                  fontWeight="600"
                >
                  Cầu thang
                </text>
              </g>

              {/* ============================================================
                  LAYER 3: ARCHITECTURAL SECTION DECKS
                  ============================================================ */}
              {SECTION_DECKS.map((deck) => {
                const highlighted = isZoneHighlighted(deck.zones);
                const fill = zoneDeckFill(deck.zones, deck.special);
                const stroke = zoneDeckStroke(deck.zones, deck.special);
                const strokeWidth = zoneDeckStrokeWidth(deck.zones);

                return (
                  <g
                    key={deck.id}
                    onMouseEnter={() =>
                      setHoveredZoneGroup({ title: deck.title, zones: deck.zones })
                    }
                    onMouseLeave={() => setHoveredZoneGroup(null)}
                  >
                    {deck.shape.kind === 'rect' ? (
                      <rect
                        x={deck.shape.x}
                        y={deck.shape.y}
                        width={deck.shape.width}
                        height={deck.shape.height}
                        rx={deck.shape.rx}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        className="cursor-pointer transition-colors"
                        onClick={(e) => handleZoneClick(e, deck.zones)}
                      />
                    ) : (
                      <path
                        d={deck.shape.d}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        className="cursor-pointer transition-colors"
                        onClick={(e) => handleZoneClick(e, deck.zones)}
                      />
                    )}

                    {deck.rowLines &&
                      deck.rowLines.ys.map((ry) => (
                        <line
                          key={ry}
                          x1={deck.rowLines!.x1}
                          y1={ry}
                          x2={deck.rowLines!.x2}
                          y2={ry}
                          stroke={isLight ? '#E2E8F0' : '#38383D'}
                          strokeWidth="0.65"
                          pointerEvents="none"
                        />
                      ))}

                    {deck.internalAisle && (
                      <>
                        <rect
                          x={deck.internalAisle.x}
                          y={deck.internalAisle.y}
                          width={deck.internalAisle.width}
                          height={deck.internalAisle.height}
                          rx={deck.internalAisle.rx}
                          fill={isLight ? '#DCE2EC' : '#18181B'}
                          pointerEvents="none"
                        />
                        <text
                          x={deck.internalAisle.labelX}
                          y={deck.internalAisle.labelY}
                          textAnchor="middle"
                          fill={isLight ? '#475569' : '#92929D'}
                          fontSize="5.8"
                          fontWeight="600"
                          letterSpacing="0.8"
                          pointerEvents="none"
                        >
                          {deck.internalAisle.label}
                        </text>
                      </>
                    )}

                    {deck.labels.map((lbl, idx) => (
                      <text
                        key={`${deck.id}-lbl-${idx}`}
                        x={lbl.x}
                        y={lbl.y}
                        textAnchor={lbl.anchor ?? 'middle'}
                        fill={
                          isLight
                            ? highlighted
                              ? '#12874A'
                              : lbl.muted
                                ? '#475569'
                                : '#0F172A'
                            : highlighted
                              ? '#FFFFFF'
                              : showSeatNumbers
                                ? '#E4E4E7'
                                : lbl.muted
                                  ? '#B8B8C0'
                                  : '#FFFFFF'
                        }
                        fontSize={lbl.fontSize ?? 6.5}
                        fontWeight="700"
                        className={lbl.interactive ? 'cursor-pointer' : undefined}
                        pointerEvents={lbl.interactive ? 'auto' : 'none'}
                        onClick={
                          lbl.interactive ? (e) => handleZoneClick(e, deck.zones) : undefined
                        }
                      >
                        {lbl.text}
                      </text>
                    ))}
                  </g>
                );
              })}

              {/* ============================================================
                  LAYER 4: ALL 876 MEMOIZED VECTOR SEATS
                  ============================================================ */}
              {ALL_SEATS.map((seat) => (
                <SeatGlyph2D
                  key={seat.id}
                  seat={seat}
                  status={statuses[seat.id] ?? 'available'}
                  isInCart={cartSet.has(seat.id)}
                  isActive={activeSeatId === seat.id}
                  isHovered={hoveredSeatId === seat.id}
                  isLight={isLight}
                  matchesFilter={
                    filteredSeatIdSet.has(seat.id) ||
                    (effectiveStatusFilter === 'available' && cartSet.has(seat.id))
                  }
                  showSeatNumber={showSeatNumbers}
                  hitTargetRadius={hitTargetRadius}
                  onHover={handleSeatHover}
                  onActivate={handleSeatActivate}
                  onDoubleActivate={handleSeatDoubleActivate}
                />
              ))}
            </g>
          </svg>

          {/* Back to Overview Floating Pill (when zoomed in) */}
          {zoom > 1.08 && (
            <button
              type="button"
              onClick={resetView}
              className="absolute top-3 left-3 z-20 h-9 px-3 rounded-[8px] bg-[#38383D] hover:bg-[#45454A] border border-[#48484E] text-[12.5px] font-semibold text-white flex items-center gap-1.5 cursor-pointer transition tb-popover-anim"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#2DC275]" />
              <span>Quay lại toàn cảnh</span>
            </button>
          )}

          {/* Zone Hover Summary Pill */}
          {!hoveredSeat && hoveredZoneSummary && !isCompact && (
            <div className="pointer-events-none hidden lg:flex items-center gap-2.5 absolute top-3 right-14 z-20 px-3 py-1.5 rounded-[8px] bg-[#18181B] border border-[#48484E] text-xs tb-popover-anim">
              <span className="font-semibold text-white">{hoveredZoneSummary.title}</span>
              <span className="text-[#4B4B50]">•</span>
              <span className="text-[#2DC275] font-semibold tabular-nums">
                {hoveredZoneSummary.priceLabel}
              </span>
              <span className="text-[#4B4B50]">•</span>
              <span className="text-[#B8B8C0] tabular-nums">
                Còn {hoveredZoneSummary.available}/{hoveredZoneSummary.total} ghế
              </span>
            </div>
          )}

          {/* Floating Dark Hover Tooltip (Desktop) */}
          {hoveredSeat && tooltipPlacement && !isCompact && (
            <div
              style={{
                left: `${tooltipPlacement.left}px`,
                top: `${tooltipPlacement.top}px`,
              }}
              className="pointer-events-none hidden lg:block absolute z-30 w-[248px] rounded-[10px] p-3 bg-[#18181B] border border-[#48484E] shadow-xl text-xs space-y-1.5 tb-popover-anim"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-white text-[13.5px]">
                    Ghế {hoveredSeat.id}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-[6px] text-[10.5px] font-bold shrink-0"
                    style={{
                      backgroundColor: TIER_DESIGN_2D[hoveredSeat.tier].fill,
                      color: TIER_DESIGN_2D[hoveredSeat.tier].textOnFill,
                    }}
                  >
                    {TIER_DESIGN_2D[hoveredSeat.tier].shortLabel}
                  </span>
                </div>
                <span className="font-bold text-[#2DC275] shrink-0 tabular-nums text-[13px]">
                  {formatVnd(currentShow.tierPrices[hoveredSeat.tier])}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#B8B8C0] tabular-nums">
                <span>Khu {hoveredSeat.zoneLabel}</span>
                <span className="text-[#4B4B50]">•</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3 h-3 text-[#2DC275]" />
                  Cách sân khấu ~{hoveredSeat.distanceToStage}m
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-[#B8B8C0]">
                  {hoveredSeat.zoneLabel.includes('Trong nhà') ? (
                    <Home className="w-3 h-3 text-[#2DC275]" />
                  ) : hoveredSeat.shelter === 'open-air' ? (
                    <Sun className="w-3 h-3 text-[#FFB547]" />
                  ) : (
                    <Umbrella className="w-3 h-3 text-[#5498F5]" />
                  )}
                  {SHELTER_LABELS_2D[hoveredSeat.shelter]}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-[6px] font-semibold ${
                    hoveredInCart
                      ? 'bg-[#2DC275] text-[#18181B]'
                      : hoveredStatus === 'available'
                        ? 'bg-[#2DC275]/15 text-[#2DC275]'
                        : hoveredStatus === 'reserved'
                          ? 'bg-[#85858F]/25 text-[#E4E4E7]'
                          : 'bg-[#505056]/40 text-[#B8B8C0]'
                  }`}
                >
                  {getSeatStatusText(hoveredStatus, hoveredInCart)}
                </span>
              </div>

              {hoveredSeat.obstructionNote && (
                <div className="flex items-start gap-1.5 text-[11px] text-[#FFB547] bg-[#38383D] border border-[#FFB547]/40 rounded-[6px] px-2 py-1">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-[#FFB547]" />
                  <span>{hoveredSeat.obstructionNote}</span>
                </div>
              )}
            </div>
          )}

          {/* Right Vertical Map Controls (+, -, Fit, Fullscreen, Reset) */}
          <div className="absolute top-2.5 right-2.5 lg:top-auto lg:bottom-3 lg:right-3 z-20 flex flex-col items-center gap-1 p-1 rounded-[10px] bg-[#38383D] border border-[#48484E]">
            <button
              type="button"
              onClick={() => stepZoom(0.55)}
              disabled={zoom >= MAX_ZOOM - 0.01}
              title="Phóng to (+)"
              aria-label="Phóng to sơ đồ"
              className="w-10 h-10 lg:w-9 lg:h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepZoom(-0.55)}
              disabled={zoom <= MIN_ZOOM + 0.01}
              title="Thu nhỏ (-)"
              aria-label="Thu nhỏ sơ đồ"
              className="w-10 h-10 lg:w-9 lg:h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="w-5 h-px bg-[#4B4B50]" />
            <button
              type="button"
              onClick={fitFilteredView}
              title="Căn vừa"
              aria-label="Căn vừa khung hình"
              className="w-10 h-10 lg:w-9 lg:h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white flex items-center justify-center transition cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            {!isCompact && (
              <button
                type="button"
                onClick={() => setIsFullscreenMap((v) => !v)}
                title={isFullscreenMap ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                aria-label={isFullscreenMap ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                className="hidden sm:flex w-10 h-10 lg:w-9 lg:h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white items-center justify-center transition cursor-pointer"
              >
                {isFullscreenMap ? (
                  <Minimize2 className="w-4 h-4 text-[#2DC275]" />
                ) : (
                  <Expand className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={resetView}
              title="Đặt lại"
              aria-label="Đặt lại góc nhìn mặc định"
              className="w-10 h-10 lg:w-9 lg:h-9 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-[#B8B8C0] hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom Map Bar: Status Legend + 2D Workspace Toggles (omitted in 3D compact mode) */}
        {!isCompact && (
          <div className="px-3 py-2 bg-[#18181B] border-t border-[#48484E] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div
              data-testid="seat-status-legend"
              className="flex items-center gap-3 text-[12px] text-[#B8B8C0] overflow-x-auto no-scrollbar"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3.5 h-3.5 rounded-[4px] bg-[#F5B942] border border-[#D99B26] inline-block" />
                <span>Còn trống</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`tb-keep-dark w-3.5 h-3.5 rounded-[4px] bg-[#2DC275] border text-white flex items-center justify-center ${
                    isLight ? 'border-[#0F172A]' : 'border-white'
                  }`}
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span className="font-semibold text-white">Đang chọn</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center ${
                    isLight
                      ? 'bg-[#94A3B8] border-[#64748B]'
                      : 'bg-[#85858F] border-[#6E6E78]'
                  }`}
                >
                  <Lock className="w-2 h-2 text-[#18181B]" />
                </span>
                <span>Đang giữ</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center text-[9px] font-bold leading-none ${
                    isLight
                      ? 'bg-[#CBD5E1] border-[#94A3B8] text-[#64748B]'
                      : 'bg-[#505056] border-[#3F3F46] text-[#B8B8C0]'
                  }`}
                >
                  ×
                </span>
                <span>Đã bán</span>
              </span>
            </div>

            <div className="hidden lg:flex items-center gap-2 shrink-0">
              {onToggleViewMode && (
                <button
                  type="button"
                  onClick={onToggleViewMode}
                  className="h-8 px-3 rounded-[8px] bg-[#424247] hover:bg-[#45454A] border border-[#48484E] text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  {viewMode === 'map' ? (
                    <>
                      <List className="w-3.5 h-3.5 text-[#B8B8C0]" />
                      <span>Danh sách ghế</span>
                    </>
                  ) : (
                    <>
                      <MapIcon className="w-3.5 h-3.5 text-[#2DC275]" />
                      <span>Xem sơ đồ</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setExperienceMode('3d')}
                className="h-8 px-3 rounded-[8px] bg-[#2DC275]/15 hover:bg-[#2DC275]/25 border border-[#2DC275]/45 text-[#2DC275] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Box className="w-3.5 h-3.5" />
                <span>Trải nghiệm 3D</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
