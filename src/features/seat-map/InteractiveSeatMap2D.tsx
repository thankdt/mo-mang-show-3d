import { useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { DEMO_SHOWS } from '@/data/showsData';
import { useVenueStore } from '@/store/useVenueStore';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';

interface InteractiveSeatMap2DProps {
  compact?: boolean;
  onSeatPicked?: (seatId: string) => void;
}

/**
 * Interactive Zoom/Pan 2D SVG Seat Map ("SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW")
 * Layout matches official floorplan `2778.png` 1-to-1 with all 868 exact seats across 44 groups.
 */
export function InteractiveSeatMap2D({ compact = false, onSeatPicked }: InteractiveSeatMap2DProps) {
  const shows = useVenueStore((s) => s.shows);
  const selectedShowId = useVenueStore((s) => s.selectedShowId);
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
  const overrides = useVenueStore((s) => s.seatOverridesByShow[s.selectedShowId]);
  const show = shows.find((x) => x.id === selectedShowId) ?? shows[0] ?? DEMO_SHOWS[0];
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
  const toggleSeatInCart = useVenueStore((s) => s.toggleSeatInCart);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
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
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
    startMidX: 0,
    startMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);
  const queryNorm = searchQuery.trim().toUpperCase();

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    for (const s of ALL_SEATS) {
      const effTier = overrides?.[s.id]?.tier_override || s.tier;
      if (filterTier !== 'ALL' && effTier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (queryNorm && !s.id.toUpperCase().includes(queryNorm)) continue;
      total++;
      if ((statuses[s.id] ?? 'available') === 'available') available++;
    }
    return { total, available };
  }, [statuses, overrides, filterTier, filterZone, queryNorm]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(1, Math.min(3.5, z - Math.sign(e.deltaY) * 0.28)));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return; // Handled smoothly by dedicated touch/pinch handlers below
    if (zoom <= 1.02) return;
    dragRef.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !dragRef.current.active) return;
    if (Math.hypot(e.clientX - dragRef.current.sx, e.clientY - dragRef.current.sy) > 5) {
      dragRef.current.moved = true;
    }
    const dx = (e.clientX - dragRef.current.sx) / zoom;
    const dy = (e.clientY - dragRef.current.sy) / zoom;
    setPan({
      x: Math.max(-240, Math.min(240, dragRef.current.px + dx)),
      y: Math.max(-190, Math.min(190, dragRef.current.py + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  // UX-4 FIX: Native 2-finger pinch-to-zoom + 1-finger pan on touchscreens (without blocking 1-finger drawer scroll at 1x!)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startZoom: zoom,
        startMidX: (t1.clientX + t2.clientX) / 2,
        startMidY: (t1.clientY + t2.clientY) / 2,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      dragRef.current.active = false;
    } else if (e.touches.length === 1 && zoom > 1.02) {
      const t = e.touches[0];
      dragRef.current = { active: true, moved: false, sx: t.clientX, sy: t.clientY, px: pan.x, py: pan.y };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      e.preventDefault();
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const nextZoom = Math.max(1, Math.min(3.5, pinchRef.current.startZoom * (dist / pinchRef.current.startDist)));
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const dx = (midX - pinchRef.current.startMidX) / nextZoom;
      const dy = (midY - pinchRef.current.startMidY) / nextZoom;
      setZoom(nextZoom);
      if (nextZoom <= 1.02) {
        setPan({ x: 0, y: 0 });
      } else {
        setPan({
          x: Math.max(-240, Math.min(240, pinchRef.current.startPanX + dx)),
          y: Math.max(-190, Math.min(190, pinchRef.current.startPanY + dy)),
        });
      }
      return;
    }
    if (e.touches.length === 1 && dragRef.current.active && zoom > 1.02) {
      e.preventDefault();
      const t = e.touches[0];
      if (Math.hypot(t.clientX - dragRef.current.sx, t.clientY - dragRef.current.sy) > 5) {
        dragRef.current.moved = true;
      }
      const dx = (t.clientX - dragRef.current.sx) / zoom;
      const dy = (t.clientY - dragRef.current.sy) / zoom;
      setPan({
        x: Math.max(-240, Math.min(240, dragRef.current.px + dx)),
        y: Math.max(-190, Math.min(190, dragRef.current.py + dy)),
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchRef.current.active = false;
    }
    if (e.touches.length === 0) {
      dragRef.current.active = false;
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="rounded-xl overflow-hidden bg-gradient-to-b from-[#071534] via-[#07142F] to-[#050E24] border border-[#2B4886]/55 shadow-inner flex flex-col">
      {/* Header */}
      <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 border-b border-white/10">
        <span className="text-[10px] font-bold tracking-wide text-white uppercase whitespace-nowrap truncate">
          SƠ ĐỒ MƠ MÀNG SHOW
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] text-[#93C5FD] whitespace-nowrap mr-0.5">
            {stats.available}/{stats.total} trống
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, z + 0.5))}
            title="Phóng to sơ đồ 2D"
            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
            title="Thu nhỏ sơ đồ 2D"
            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={resetView}
            title="Đặt lại sơ đồ 2D"
            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan SVG mirroring official 2778.png floorplan */}
      <div
        className={`relative w-full select-none overflow-hidden ${compact ? 'h-[245px]' : 'h-[305px] sm:h-[360px]'} ${
          zoom > 1.02 ? 'cursor-grab active:cursor-grabbing touch-none' : 'cursor-default touch-pan-y'
        }`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <svg viewBox="0 0 640 460" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <g
            transform={`translate(${320 + pan.x * zoom}, ${230 + pan.y * zoom}) scale(${zoom}) translate(-320, -230)`}
          >
            {/* === STAGE ("SÂN KHẤU" — Circular Cloud Emblem matching 2778.png!) === */}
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
            {/* Stage front wave steps connecting down to LỐI ĐI */}
            <rect x="328" y="185" width="40" height="34" rx="2" fill="#714C2C" stroke="#E8B951" strokeWidth="0.8" />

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

            {/* === CENTER: SEPARATE KHU A1 (2 FRONT ROWS), SEPARATE KHU A2 (ROW 3), LƯỚI VÕNG, B1-B3 MAIN, B4, E0-E5 === */}
            <rect x="272" y="235" width="234" height="24" rx="4.5" fill="#0C224D" stroke="#EC008C" strokeWidth="1.1" />
            <text x="276" y="250" fill="#F9A8D4" fontSize="7.5" fontWeight="800">A1</text>

            <rect x="272" y="261.5" width="160" height="13.5" rx="4" fill="#13214A" stroke="#F472B6" strokeWidth="1" />
            <text x="276" y="271" fill="#FBCFE8" fontSize="7.2" fontWeight="800">A2</text>

            <rect x="272" y="277" width="234" height="13" rx="3.5" fill="#1C190B" stroke="#EAB308" strokeWidth="1" />
            <text x="276" y="286" fill="#FDE047" fontSize="6.8" fontWeight="800">
              LV
            </text>
            <text x="501" y="286" textAnchor="end" fill="#FDE047" fontSize="6.3" fontWeight="700">
              LƯỚI VÕNG
            </text>

            <rect x="272" y="290" width="256" height="32" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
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

            <rect x="476" y="96" width="46" height="76" rx="5" fill="#0B214B" stroke="#E8B951" strokeWidth="1.2" />
            <text x="499" y="92" textAnchor="middle" fill="#F9DE91" fontSize="8.5" fontWeight="800">
              KHU C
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

            {/* === ALL 868 EXACT INTERACTIVE SVG SEATS FROM 2778.png === */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const eff = getEffectiveSeatPricing(show, seat, overrides);
              const isInCart = cartSet.has(seat.id);
              const isActive = activeSeatId === seat.id;
              const isHovered = hoveredSeatId === seat.id;

              const matchesFilter =
                (filterTier === 'ALL' || eff.tier === filterTier) &&
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                (!onlyAvailable || status === 'available') &&
                (!queryNorm || seat.id.toUpperCase().includes(queryNorm));

              const tierColor = TIER_META[eff.tier].color;
              const fill = isInCart
                ? '#F9DE91'
                : status === 'sold'
                  ? '#334155'
                  : status === 'reserved'
                    ? '#92400E'
                    : status === 'unavailable'
                      ? '#1E293B'
                      : tierColor;

              const r = isInCart || isActive || isHovered ? 4.2 : 2.9;

              return (
                <g
                  key={seat.id}
                  className="cursor-pointer"
                  opacity={matchesFilter ? (status === 'sold' ? 0.42 : 1) : 0.14}
                  onMouseEnter={() => setHoveredSeat(seat.id)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) {
                      dragRef.current.moved = false;
                      return;
                    }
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
                    <circle
                      cx={seat.map2D.x}
                      cy={seat.map2D.y}
                      r={6.4}
                      fill="none"
                      stroke={isInCart ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={seat.map2D.x}
                    cy={seat.map2D.y}
                    r={r}
                    fill={fill}
                    stroke={isInCart ? '#141008' : 'rgba(255,255,255,0.28)'}
                    strokeWidth={isInCart ? 0.8 : 0.4}
                  />
                  {status === 'sold' && (
                    <path
                      d={`M${seat.map2D.x - 1.6} ${seat.map2D.y - 1.6} L${seat.map2D.x + 1.6} ${seat.map2D.y + 1.6}`}
                      stroke="#EF4444"
                      strokeWidth="0.8"
                    />
                  )}
                  <title>{`${seat.id} (${seat.zoneLabel} • ${eff.tier} • ${eff.price.toLocaleString('vi-VN')}đ) — ${
                    isInCart
                      ? 'Đang chọn'
                      : status === 'available'
                        ? 'Còn trống (Click chọn • Double-click ngồi thử)'
                        : status === 'sold'
                          ? 'Đã bán'
                          : status === 'unavailable'
                            ? 'Tạm khóa'
                            : 'Đang giữ chỗ'
                  }`}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {zoom > 1.05 && (
          <div className="pointer-events-none absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/65 text-[9px] text-[#F9DE91] flex items-center gap-1">
            <Maximize2 className="w-2.5 h-2.5" /> {zoom.toFixed(1)}x (Kéo để di chuyển)
          </div>
        )}
      </div>

      {/* Ticket Tier Legend with live per-show prices */}
      <div className="px-2.5 py-2 bg-[#071127]/95 border-t border-white/10 grid grid-cols-4 gap-1 text-[10px]">
        {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier) => {
          const priceK = Math.round(show.tierPrices[tier] / 1000);
          return (
            <div key={tier} className="flex flex-col min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-3 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: TIER_META[tier].color }}
                />
                <span className="text-[#E2E8F0] truncate font-semibold">{TIER_META[tier].shortLabel}</span>
              </div>
              <span className="text-[9.5px] text-[#F9DE91]/85 font-medium pl-[18px] truncate">
                {priceK >= 1000 ? `${(priceK / 1000).toFixed(priceK % 1000 === 0 ? 0 : 1)}tr` : `${priceK}k`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
