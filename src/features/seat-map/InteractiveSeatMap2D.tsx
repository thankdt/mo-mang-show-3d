import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS } from '@/data/seatsData';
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
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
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

  // Reset zoom/pan cleanly when switching shows so previous show's viewport never carries over
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [selectedShowId]);

  // Auto-zoom cleanly onto the chosen zone when customer taps a zone pill (and reset cleanly on 'ALL')
  useEffect(() => {
    if (filterZone === 'ALL') {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const b = zoneBounds.get(filterZone);
    if (!b) return;
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const spanX = Math.max(76, b.maxX - b.minX + 54);
    const spanY = Math.max(66, b.maxY - b.minY + 48);
    const targetZoom = Math.max(1.55, Math.min(2.85, Math.min(640 / spanX, 460 / spanY)));
    setZoom(targetZoom);
    setPan({
      x: Math.max(-255, Math.min(255, 320 - cx)),
      y: Math.max(-195, Math.min(195, 230 - cy)),
    });
  }, [filterZone, zoneBounds]);

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    let sold = 0;
    let held = 0;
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
    }
    return { total, available, sold, held };
  }, [show, statuses, overrides, filterTier, filterZone, queryNorm]);

  // Attach native non-passive wheel & touchmove listeners so preventDefault() blocks page scroll cleanly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => {
        const next = Math.max(1, Math.min(3.8, z - Math.sign(e.deltaY) * 0.3));
        if (next <= 1.02) setPan({ x: 0, y: 0 });
        return next;
      });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current.active) {
        e.preventDefault();
        pinchRef.current.didPinch = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const nextZoom = Math.max(
          1,
          Math.min(3.8, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
        );
        const midX = (t1.clientX + t2.clientX) / 2;
        const midY = (t1.clientY + t2.clientY) / 2;
        const dx = (midX - pinchRef.current.startMidX) / nextZoom;
        const dy = (midY - pinchRef.current.startMidY) / nextZoom;
        setZoom(nextZoom);
        if (nextZoom <= 1.02) {
          setPan({ x: 0, y: 0 });
        } else {
          setPan({
            x: Math.max(-265, Math.min(265, pinchRef.current.startPanX + dx)),
            y: Math.max(-205, Math.min(205, pinchRef.current.startPanY + dy)),
          });
        }
        return;
      }
      if (e.touches.length === 1 && dragRef.current.active && zoomRef.current > 1.02) {
        e.preventDefault();
        const t = e.touches[0];
        if (Math.hypot(t.clientX - dragRef.current.sx, t.clientY - dragRef.current.sy) > 5) {
          dragRef.current.moved = true;
        }
        const dx = (t.clientX - dragRef.current.sx) / zoomRef.current;
        const dy = (t.clientY - dragRef.current.sy) / zoomRef.current;
        setPan({
          x: Math.max(-265, Math.min(265, dragRef.current.px + dx)),
          y: Math.max(-205, Math.min(205, dragRef.current.py + dy)),
        });
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (zoomRef.current <= 1.02) return;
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
    if (Math.hypot(e.clientX - dragRef.current.sx, e.clientY - dragRef.current.sy) > 5) {
      dragRef.current.moved = true;
    }
    const dx = (e.clientX - dragRef.current.sx) / zoomRef.current;
    const dy = (e.clientY - dragRef.current.sy) / zoomRef.current;
    setPan({
      x: Math.max(-265, Math.min(265, dragRef.current.px + dx)),
      y: Math.max(-205, Math.min(205, dragRef.current.py + dy)),
    });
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
    } else if (e.touches.length === 1 && zoomRef.current > 1.02) {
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
    setZoom(1);
    setPan({ x: 0, y: 0 });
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
              onClick={() => setZoom((z) => Math.min(3.8, z + 0.55))}
              title="Phóng to sơ đồ 2D"
              className="rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer p-1"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = Math.max(1, z - 0.55);
                  if (next <= 1.02) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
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
        } ${zoom > 1.02 ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-default touch-pan-y'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <svg
          viewBox={mobileHero ? '2 -34 624 486' : '2 6 624 446'}
          className="w-full h-full"
          preserveAspectRatio={mobileHero ? 'xMidYMin meet' : 'xMidYMid meet'}
        >
          <defs>
            {/* Official starry royal-blue backdrop gradients */}
            <linearGradient id="mm2dBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#072276" />
              <stop offset="48%" stopColor="#08247D" />
              <stop offset="100%" stopColor="#041246" />
            </linearGradient>
            <radialGradient id="mm2dStageBeam" cx="50%" cy="18%" r="48%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
              <stop offset="55%" stopColor="#1D4ED8" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#061754" stopOpacity="0" />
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
            className={isInteracting ? '' : 'transition-transform duration-300 ease-out'}
            transform={`translate(${320 + pan.x * zoom}, ${230 + pan.y * zoom}) scale(${zoom}) translate(-320, -230)`}
          >
            {/* === LUMINOUS STARRY MIDNIGHT BACKDROP (Matching Official Map!) === */}
            <rect x="-240" y="-180" width="1120" height="1060" fill="url(#mm2dBg)" />
            <rect x="0" y="0" width="640" height="460" fill="url(#mm2dStageBeam)" />
            {/* Subtle concert light shafts */}
            <polygon points="300,0 396,0 442,218 254,218" fill="#60A5FA" opacity="0.065" />
            <polygon points="212,0 264,0 288,180 180,180" fill="#93C5FD" opacity="0.045" />
            <polygon points="432,0 484,0 508,180 400,180" fill="#93C5FD" opacity="0.045" />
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

            {/* === RIGHT WING: A7–A9, TẦNG TRÊN C, D1–D2 (CLEANLY ABOVE LỐI ĐI!), D3–D10 (CONTINUOUS D10!) === */}
            <text x="431" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A7</text>
            <text x="442" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A8</text>
            <text x="453" y="209" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="800">A9</text>

            <rect x="476" y="96" width="45" height="74" rx="4" fill="#05174D" stroke="#60A5FA" strokeWidth="1" opacity="0.92" />
            <text x="498.5" y="84" textAnchor="middle" fill="#BFDBFE" fontSize="5.4" fontWeight="700">
              TẦNG TRÊN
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

              const tierColor = getShowTierColor(show, eff.tier);
              const fill = isInCart
                ? '#F9DE91'
                : isSold
                  ? '#050505'
                  : isHeldOther
                    ? '#D97706'
                    : isBlocked
                      ? '#334155'
                      : tierColor;

              const stroke = isInCart
                ? '#141008'
                : isSold
                  ? '#71717A'
                  : isHeldOther
                    ? '#FEF08A'
                    : 'rgba(255,255,255,0.24)';

              const boxW = isInCart || isActive || isHovered ? 7.8 : 6.6;
              const boxH = isInCart || isActive || isHovered ? 7.2 : 5.8;
              const halfW = boxW / 2;
              const halfH = boxH / 2;
              const isTwoDigit = seat.seatNumber >= 10;

              return (
                <g
                  key={seat.id}
                  className={isSold || isBlocked || isHeldOther ? 'cursor-not-allowed' : 'cursor-pointer'}
                  opacity={matchesFilter ? (isBlocked ? 0.5 : 1) : 0.14}
                  onMouseEnter={() => setHoveredSeat(seat.id)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (suppressClickRef.current) return;
                    focusSeat(seat.id, true);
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
                  {(isInCart || isActive || isHovered) && (
                    <rect
                      x={sx - halfW - 1.8}
                      y={sy - halfH - 1.8}
                      width={boxW + 3.6}
                      height={boxH + 3.6}
                      rx={2.3}
                      fill="none"
                      stroke={isInCart ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.45"
                    />
                  )}
                  <rect
                    x={sx - halfW}
                    y={sy - halfH}
                    width={boxW}
                    height={boxH}
                    rx={1.35}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isInCart ? 0.8 : isSold ? 0.55 : 0.32}
                  />
                  {isSold ? (
                    <path
                      d={`M${sx - 1.65} ${sy - 1.65} L${sx + 1.65} ${sy + 1.65} M${sx + 1.65} ${sy - 1.65} L${sx - 1.65} ${sy + 1.65}`}
                      stroke="#D4D4D8"
                      strokeWidth="0.75"
                    />
                  ) : (
                    <text
                      x={sx}
                      y={sy + 0.15}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isInCart ? '#141008' : '#FFFFFF'}
                      fontSize={isTwoDigit ? '3.15' : '3.55'}
                      fontWeight="700"
                      letterSpacing={isTwoDigit ? '-0.18' : '0'}
                      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
                      className="pointer-events-none select-none"
                    >
                      {seat.seatNumber}
                    </text>
                  )}
                  <title>{`${seat.id} (${seat.zoneLabel} • ${eff.tier} • ${eff.price.toLocaleString('vi-VN')}đ) — ${
                    isInCart
                      ? 'Đang chọn (giữ 5 phút)'
                      : status === 'available'
                        ? 'Còn trống (Chạm để chọn • Nhấn đúp ngồi thử 3D)'
                        : isSold
                          ? 'Đã có khách đặt'
                          : isBlocked
                            ? 'Tạm khóa'
                            : 'Đang có khách giữ chỗ'
                  }`}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {/* === FLOATING GLASS OVERLAYS (Mobile Hero Mode — Bottom Sky Only so 2D Map sits clean & high at top!) === */}
        {mobileHero && (
          <>
            {/* Bottom-left compact live availability + zoom/pinch hint in open lower sky */}
            <div className="pointer-events-none absolute bottom-2 left-2.5 z-10 flex flex-wrap items-center gap-1.5 max-w-[66%]">
              <span className="px-2 py-0.5 rounded-full bg-[#06102B]/80 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-[#BFDBFE] flex items-center gap-1 shadow-lg tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {stats.available}/{stats.total} trống
              </span>
              {statusBadge && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold backdrop-blur-md shadow-lg ${statusBadge.className}`}
                >
                  {statusBadge.label}
                </span>
              )}
              {zoom > 1.05 ? (
                <span className="px-2 py-0.5 rounded-full bg-[#06102B]/80 backdrop-blur-md border border-[#E8B951]/35 text-[10px] font-semibold text-[#F9DE91] flex items-center gap-1 shadow-lg tabular-nums">
                  <Maximize2 className="w-2.5 h-2.5" /> {zoom.toFixed(1)}x
                </span>
              ) : !activeSeatId && cartSeatIds.length === 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-[#06102B]/72 backdrop-blur-md border border-white/15 text-[9.5px] text-white/75 shadow-lg">
                  Chụm 2 ngón phóng to
                </span>
              ) : null}
            </div>

            {/* Bottom-right thumb-reachable compact horizontal zoom capsule */}
            <div className="absolute bottom-2 right-2.5 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#06102B]/82 backdrop-blur-md border border-white/15 shadow-xl">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3.8, z + 0.55))}
                aria-label="Phóng to sơ đồ"
                className="w-7 h-7 rounded-lg bg-white/10 active:bg-white/25 text-white flex items-center justify-center transition"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(1, z - 0.55);
                    if (next <= 1.02) setPan({ x: 0, y: 0 });
                    return next;
                  })
                }
                aria-label="Thu nhỏ sơ đồ"
                className="w-7 h-7 rounded-lg bg-white/10 active:bg-white/25 text-white flex items-center justify-center transition"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              {zoom > 1.05 && (
                <button
                  type="button"
                  onClick={resetView}
                  aria-label="Về toàn cảnh sơ đồ"
                  className="w-7 h-7 rounded-lg bg-[#E8B951]/25 active:bg-[#E8B951]/40 text-[#F9DE91] flex items-center justify-center transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </>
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
                onClick={() => setZoom((z) => Math.min(3.8, z + 0.55))}
                title="Phóng to sơ đồ 2D"
                aria-label="Phóng to sơ đồ 2D"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(1, z - 0.55);
                    if (next <= 1.02) setPan({ x: 0, y: 0 });
                    return next;
                  })
                }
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
