import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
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

const SVG_WIDTH = 640;
const SVG_HEIGHT = 460;
const CENTER_X = SVG_WIDTH / 2;
const CENTER_Y = SVG_HEIGHT / 2;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;
const DRAG_THRESHOLD_PX = 6;

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function clampPan(px: number, py: number, z: number): { x: number; y: number } {
  if (z <= 1.005) return { x: 0, y: 0 };
  const maxPanX = Math.min(315, CENTER_X * (z - 1));
  const maxPanY = Math.min(225, CENTER_Y * (z - 1));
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

function getSvgRenderMetrics(svgEl: SVGSVGElement | null) {
  if (!svgEl) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.min(rect.width / SVG_WIDTH, rect.height / SVG_HEIGHT);
  const renderedW = SVG_WIDTH * scale;
  const renderedH = SVG_HEIGHT * scale;
  return {
    scale,
    offsetX: rect.left + (rect.width - renderedW) / 2,
    offsetY: rect.top + (rect.height - renderedH) / 2,
  };
}

function clientToSvg(clientX: number, clientY: number, svgEl: SVGSVGElement | null): { x: number; y: number } {
  const { scale, offsetX, offsetY } = getSvgRenderMetrics(svgEl);
  if (scale <= 0) return { x: CENTER_X, y: CENTER_Y };
  return {
    x: (clientX - offsetX) / scale,
    y: (clientY - offsetY) / scale,
  };
}

/**
 * Interactive Zoom/Pan/Pinch 2D SVG Seat Map ("SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW")
 * Renders all 876 exact seats across 45 groups inside viewBox="0 0 640 460".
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
  }, []);

  const resetView = useCallback(() => {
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

  // Native non-passive wheel listener to zoom toward mouse cursor without browser passive warnings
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
      const targetZoom = clampZoom(Math.max(2.4, viewRef.current.zoom));
      commitView(targetZoom, {
        x: CENTER_X - seat.map2D.x,
        y: CENTER_Y - seat.map2D.y,
      });
      return;
    }

    if (map2DFocusRequest.zoneLabel) {
      const zoneSeats = ALL_SEATS.filter((s) => s.zoneLabel === map2DFocusRequest.zoneLabel);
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
      const spanX = Math.max(48, maxX - minX + 56);
      const spanY = Math.max(48, maxY - minY + 56);
      const fitZoom = Math.min(SVG_WIDTH / spanX, SVG_HEIGHT / spanY);
      const targetZoom = Math.max(1.7, Math.min(2.3, fitZoom));
      commitView(targetZoom, {
        x: CENTER_X - cx,
        y: CENTER_Y - cy,
      });
      return;
    }

    // Both seatId and zoneLabel are null/empty -> reset map to 1.0x overview
    resetView();
  }, [map2DFocusRequest, commitView, resetView]);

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
    for (const s of ALL_SEATS) {
      if (filterTier !== 'ALL' && s.tier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (!matchesSearchQuery(s, queryNorm)) continue;
      const st = statuses[s.id] ?? 'available';
      if (!matchesStatusFilter(st, effectiveStatusFilter)) continue;
      total++;
      if (st === 'available') available++;
    }
    return { total, available };
  }, [statuses, filterTier, filterZone, effectiveStatusFilter, queryNorm]);

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const hoveredStatus: SeatStatus = hoveredSeat ? (statuses[hoveredSeat.id] ?? 'available') : 'available';
  const hoveredInCart = hoveredSeat ? cartSet.has(hoveredSeat.id) : false;

  const hitTargetRadius = isCompact ? 3.4 : 3.8;

  return (
    <div
      className={`rounded-2xl overflow-hidden bg-gradient-to-b from-[#071534] via-[#07142F] to-[#050E24] border border-[#2B4886]/55 shadow-inner flex flex-col ${
        isCompact ? '' : 'flex-1 min-h-0 h-full'
      } ${className ?? ''}`}
    >
      {/* Header */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-white/10 shrink-0 bg-[#06112B]/80">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold tracking-wide text-white uppercase whitespace-nowrap truncate">
            SƠ ĐỒ MƠ MÀNG SHOW
          </span>
          {!isCompact && (
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] text-white/65 whitespace-nowrap">
              876 ghế • 45 nhóm
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10.5px] font-semibold text-[#93C5FD] whitespace-nowrap mr-1">
            {stats.available}/{stats.total} trống
          </span>
          <span className="text-[10px] font-mono text-[#F9DE91]/85 px-1.5 py-0.5 rounded bg-black/35 border border-white/10">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => stepZoom(0.5)}
            disabled={zoom >= MAX_ZOOM - 0.01}
            title="Phóng to sơ đồ 2D"
            aria-label="Phóng to sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => stepZoom(-0.5)}
            disabled={zoom <= MIN_ZOOM + 0.01}
            title="Thu nhỏ sơ đồ 2D"
            aria-label="Thu nhỏ sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="Đặt lại góc nhìn sơ đồ 2D"
            aria-label="Đặt lại sơ đồ 2D"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan/Pinch SVG Floorplan */}
      <div
        ref={viewportRef}
        style={{ touchAction: 'none' }}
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
          viewBox="0 0 640 460"
          className="w-full h-full block"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <radialGradient id="stageGlow2d" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#E8B951" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#3C2F22" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="indoorCabinGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0E2A5C" />
              <stop offset="100%" stopColor="#091B3D" />
            </linearGradient>
          </defs>

          <g
            transform={`translate(${CENTER_X + pan.x * zoom}, ${CENTER_Y + pan.y * zoom}) scale(${zoom}) translate(${-CENTER_X}, ${-CENTER_Y})`}
          >
            {/* Ambient Stage Halo */}
            <ellipse cx="348" cy="140" rx="88" ry="62" fill="url(#stageGlow2d)" />

            {/* === STAGE ("Mơ Màng SÂN KHẤU") === */}
            <ellipse cx="348" cy="140" rx="64" ry="44" fill="#3C2F22" stroke="#E8B951" strokeWidth="2.4" />
            <text
              x="348"
              y="134"
              textAnchor="middle"
              fill="#F9DE91"
              fontSize="16"
              fontWeight="700"
              fontFamily="Cormorant Garamond, serif"
            >
              Mơ Màng
            </text>
            <text x="348" y="154" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" letterSpacing="1.2">
              SÂN KHẤU
            </text>

            {/* Stage front S-wave stairs connecting down to LỐI ĐI */}
            <rect x="328" y="185" width="40" height="34" rx="3" fill="#714C2C" stroke="#E8B951" strokeWidth="0.9" />
            <path
              d="M331 192 Q340 189 348 192 T365 192 M331 199 Q340 196 348 199 T365 199 M331 206 Q340 203 348 206 T365 206 M331 213 Q340 210 348 213 T365 213"
              fill="none"
              stroke="#F9DE91"
              strokeWidth="0.85"
              opacity="0.8"
            />

            {/* === MAIN HORIZONTAL PROMENADE ("LỐI ĐI") === */}
            <rect x="166" y="218" width="444" height="16" rx="3" fill="#E2E8F0" opacity="0.9" />
            <text x="280" y="229" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800" letterSpacing="1.2">
              LỐI ĐI
            </text>
            <text x="486" y="229" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800" letterSpacing="1.2">
              LỐI ĐI
            </text>

            {/* === LEFT CLIFF ZONES: B7-B12, A6, KHU LƯỚI A3, A4-A5 === */}
            <rect x="6" y="140" width="66" height="148" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="39" y="282" textAnchor="middle" fill="#93C5FD" fontSize="7.5" fontWeight="700">
              B12 – B7
            </text>

            <rect x="76" y="138" width="24" height="96" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="88" y="232" textAnchor="middle" fill="#CBD5E1" fontSize="8" fontWeight="700">
              A6
            </text>

            <rect x="104" y="144" width="124" height="32" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <text x="160" y="155" textAnchor="middle" fill="#FDE68A" fontSize="8.5" fontWeight="800">
              KHU LƯỚI (A3)
            </text>

            <rect x="102" y="180" width="160" height="38" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="256" y="196" textAnchor="end" fill="#FCA5A5" fontSize="8" fontWeight="700">
              A4
            </text>
            <text x="256" y="213" textAnchor="end" fill="#93C5FD" fontSize="8" fontWeight="700">
              A5
            </text>

            {/* QUẦY VÉ & QUẦY BAR + B5-B6 + B1-B3 LEFT */}
            <rect x="166" y="238" width="90" height="24" rx="4" fill="#D4A617" />
            <text x="211" y="253" textAnchor="middle" fill="#171206" fontSize="8" fontWeight="800">
              QUẦY VÉ • QUẦY BAR
            </text>

            <rect x="166" y="266" width="94" height="24" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="0.9" />
            <text x="172" y="276" fill="#CBD5E1" fontSize="7" fontWeight="700">
              B5
            </text>
            <text x="172" y="286" fill="#CBD5E1" fontSize="7" fontWeight="700">
              B6
            </text>

            <rect x="200" y="288" width="60" height="34" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="0.9" />
            <text x="206" y="297" fill="#FCA5A5" fontSize="6.8" fontWeight="700">B1</text>
            <text x="206" y="307" fill="#93C5FD" fontSize="6.8" fontWeight="700">B2</text>
            <text x="206" y="317" fill="#93C5FD" fontSize="6.8" fontWeight="700">B3</text>

            {/* === CENTER: A1-A2, LƯỚI VÕNG (LV), B1-B3 MAIN, B4, E0-E5 === */}
            <rect x="272" y="236" width="234" height="40" rx="5" fill="#0C224D" stroke="#EC008C" strokeWidth="1" />
            <text x="276" y="251" fill="#F9A8D4" fontSize="7.5" fontWeight="700">A1</text>
            <text x="276" y="271" fill="#F9A8D4" fontSize="7.5" fontWeight="700">A2</text>

            <rect x="272" y="277" width="234" height="13" rx="3.5" fill="#1C190B" stroke="#EAB308" strokeWidth="1" />
            <text x="276" y="286" fill="#FDE047" fontSize="6.8" fontWeight="800">
              LV
            </text>
            <text x="501" y="286" textAnchor="end" fill="#FDE047" fontSize="6.3" fontWeight="700">
              LƯỚI VÕNG
            </text>

            <rect x="272" y="290" width="256" height="32" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="524" y="298" textAnchor="end" fill="#FCA5A5" fontSize="6.5" fontWeight="700">B1</text>
            <text x="524" y="308" textAnchor="end" fill="#93C5FD" fontSize="6.5" fontWeight="700">B2</text>
            <text x="524" y="318" textAnchor="end" fill="#93C5FD" fontSize="6.5" fontWeight="700">B3</text>

            <rect x="272" y="334" width="268" height="30" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="276" y="352" fill="#E2E8F0" fontSize="8" fontWeight="700">B4</text>

            {/* E0 - E5 Center Floor 2 */}
            <rect x="184" y="370" width="360" height="76" rx="6" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
              <text key={lbl} x="188" y={383 + idx * 11} fill="#FDE68A" fontSize="7" fontWeight="700">
                {lbl}
              </text>
            ))}

            {/* E7 - E12 Left Floor 3 */}
            <rect x="88" y="290" width="66" height="146" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <text x="121" y="446" textAnchor="middle" fill="#FDBA74" fontSize="7.5" fontWeight="700">
              E12 – E7
            </text>

            {/* === RIGHT WING: A7-A9, KHU C (TRONG NHÀ), D1-D2, D3-D10 === */}
            <text x="444" y="208" textAnchor="middle" fill="#FCA5A5" fontSize="8" fontWeight="700">
              A7–A9
            </text>

            {/* KHU C (TRONG NHÀ) glass cabin */}
            <rect
              x="476"
              y="96"
              width="46"
              height="76"
              rx="5"
              fill="url(#indoorCabinGrad)"
              stroke="#E8B951"
              strokeWidth="1.25"
            />
            <rect x="466" y="75" width="62" height="17" rx="4" fill="#1A150B" stroke="#E8B951" strokeWidth="0.8" />
            <text x="497" y="83" textAnchor="middle" fill="#F9DE91" fontSize="6.6" fontWeight="800">
              KHU C
            </text>
            <text x="497" y="90" textAnchor="middle" fill="#FDE68A" fontSize="5.1" fontWeight="700">
              (TRONG NHÀ)
            </text>

            <rect x="478" y="208" width="52" height="24" rx="4" fill="#0B214B" stroke="#F97316" strokeWidth="0.9" />
            <text x="533" y="218" fill="#FCA5A5" fontSize="7" fontWeight="700">D1</text>
            <text x="533" y="228" fill="#FCA5A5" fontSize="7" fontWeight="700">D2</text>

            {/* D3-D10 Steep Right Grandstand + Center Aisle */}
            <rect x="530" y="48" width="90" height="172" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <rect x="532" y="136" width="86" height="10" rx="2" fill="#23488C" opacity="0.9" />
            <text x="575" y="143" textAnchor="middle" fill="#DBEAFE" fontSize="6.8" fontWeight="700">
              LỐI ĐI D
            </text>
            <text x="575" y="232" textAnchor="middle" fill="#FDBA74" fontSize="8" fontWeight="700">
              D3 – D10
            </text>

            {/* Stairs label right */}
            <rect x="562" y="242" width="44" height="58" rx="4" fill="#714C2C" opacity="0.85" />
            <text x="584" y="274" textAnchor="middle" fill="#FDE68A" fontSize="7.5" fontWeight="800">
              CẦU THANG
            </text>

            {/* === ALL 876 INTERACTIVE SVG SEATS === */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const isInCart = cartSet.has(seat.id);
              const isActive = activeSeatId === seat.id;
              const isHovered = hoveredSeatId === seat.id;

              const matchesFilter =
                (filterTier === 'ALL' || seat.tier === filterTier) &&
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                matchesStatusFilter(status, effectiveStatusFilter) &&
                matchesSearchQuery(seat, queryNorm);

              const tierColor = TIER_META[seat.tier].color;
              const fill = isInCart
                ? '#F9DE91'
                : status === 'sold'
                  ? '#334155'
                  : status === 'reserved'
                    ? '#92400E'
                    : status === 'unavailable'
                      ? '#1E293B'
                      : tierColor;

              const visualR = isInCart || isActive || isHovered ? 4.1 : 2.9;

              return (
                <g
                  key={seat.id}
                  className="cursor-pointer"
                  opacity={matchesFilter ? (status === 'sold' || status === 'unavailable' ? 0.44 : 1) : 0.14}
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
                    // Ignore the 2nd click of a double-click so toggleSeatInCart doesn't undo click #1 before onDoubleClick enters 360° view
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
                  {/* Safe invisible hit target (<= 3.8 SVG units to avoid overlapping D3-D10 rows at 6.5 spacing) */}
                  <circle cx={seat.map2D.x} cy={seat.map2D.y} r={hitTargetRadius} fill="transparent" />

                  {(isInCart || isActive || isHovered) && (
                    <circle
                      cx={seat.map2D.x}
                      cy={seat.map2D.y}
                      r={6.1}
                      fill="none"
                      stroke={isInCart ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.45"
                    />
                  )}
                  <circle
                    cx={seat.map2D.x}
                    cy={seat.map2D.y}
                    r={visualR}
                    fill={fill}
                    stroke={isInCart ? '#141008' : 'rgba(255,255,255,0.28)'}
                    strokeWidth={isInCart ? 0.8 : 0.4}
                  />
                  {(status === 'sold' || status === 'unavailable') && !isInCart && (
                    <path
                      d={`M${seat.map2D.x - 1.5} ${seat.map2D.y - 1.5} L${seat.map2D.x + 1.5} ${seat.map2D.y + 1.5}`}
                      stroke="#EF4444"
                      strokeWidth="0.8"
                    />
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating Glass Hover Tooltip (Desktop) */}
        {hoveredSeat && (
          <div className="pointer-events-none hidden lg:block absolute top-2.5 left-2.5 z-20 max-w-[260px] rounded-xl px-3 py-2.5 bg-[#060E20]/90 backdrop-blur-md border border-[#E8B951]/45 shadow-xl text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-white text-sm">{hoveredSeat.id}</span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                  style={{ backgroundColor: TIER_META[hoveredSeat.tier].color }}
                >
                  {TIER_META[hoveredSeat.tier].shortLabel}
                </span>
              </div>
              <span className="font-bold text-[#F9DE91] shrink-0">
                {currentShow.tierPrices[hoveredSeat.tier].toLocaleString('vi-VN')}đ
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-white/80">
              <span>Khu {hoveredSeat.zoneLabel}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3 h-3 text-[#93C5FD]" />~{hoveredSeat.distanceToStage} m
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.08] text-white/85">
                {hoveredSeat.shelter === 'open-air' ? (
                  <Sun className="w-3 h-3 text-amber-300" />
                ) : (
                  <Umbrella className="w-3 h-3 text-sky-300" />
                )}
                {getShelterLabel(hoveredSeat.shelter)}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  hoveredInCart
                    ? 'bg-[#E8B951]/25 text-[#F9DE91]'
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

            <div className="text-[10px] text-white/50 pt-0.5 border-t border-white/10">
              Nhấp để chọn • Nhấp đúp để ngồi thử 360°
            </div>
          </div>
        )}

        {/* Zoom / Gesture Hint Badge */}
        {zoom > 1.05 ? (
          <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 border border-white/10 text-[10px] text-[#F9DE91] flex items-center gap-1">
            <Maximize2 className="w-2.5 h-2.5" /> {zoom.toFixed(1)}x • Kéo để di chuyển
          </div>
        ) : (
          !isCompact && (
            <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/55 border border-white/10 text-[10px] text-white/60">
              Chụm 2 ngón hoặc cuộn chuột để phóng to
            </div>
          )
        )}
      </div>

      {/* Interactive Tier Legend + Status Legend */}
      <div className="px-3 py-2 bg-[#071127]/95 border-t border-white/10 space-y-1.5 shrink-0">
        <div className="grid grid-cols-4 gap-1.5 text-[10.5px]">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier: TicketTier) => {
            const active = filterTier === tier;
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
                className={`flex items-center justify-center sm:justify-start gap-1.5 min-w-0 px-1.5 py-1 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-[#E8B951]/20 border-[#E8B951]/60 text-[#F9DE91]'
                    : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] text-[#E2E8F0]'
                }`}
              >
                <span
                  className="w-3 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: TIER_META[tier].color }}
                />
                <span className="truncate font-semibold">{TIER_META[tier].shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-white/70 pt-0.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EC008C] border border-white/30" />
            Còn trống
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F9DE91] border border-[#141008]" />
            Đang chọn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#92400E] border border-white/25" />
            Đang giữ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#334155] border border-red-400/60" />
            Đã bán
          </span>
        </div>
      </div>
    </div>
  );
}
