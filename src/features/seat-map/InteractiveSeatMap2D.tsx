import { useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS } from '@/data/seatsData';
import { useVenueStore } from '@/store/useVenueStore';

interface InteractiveSeatMap2DProps {
  compact?: boolean;
  onSeatPicked?: (seatId: string) => void;
}

/**
 * Interactive Zoom/Pan 2D SVG Seat Map ("SƠ ĐỒ SÂN KHẤU MƠ MÀNG SHOW")
 * Synchronized 2-way with the 3D WebGL Digital Twin via Zustand single-source-of-truth.
 * Renders all 868 individual interactive seats across all 44 groups (ZERO static JPG map!).
 */
export function InteractiveSeatMap2D({ compact = false, onSeatPicked }: InteractiveSeatMap2DProps) {
  const statuses = useVenueStore((s) => s.seatStatusesByShow[s.selectedShowId] ?? {});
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
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  const cartSet = useMemo(() => new Set(cartSeatIds), [cartSeatIds]);
  const queryNorm = searchQuery.trim().toUpperCase();

  // Compute live available/total count matching active filters
  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    for (const s of ALL_SEATS) {
      if (filterTier !== 'ALL' && s.tier !== filterTier) continue;
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) continue;
      if (queryNorm && !s.id.toUpperCase().includes(queryNorm)) continue;
      total++;
      if ((statuses[s.id] ?? 'available') === 'available') available++;
    }
    return { total, available };
  }, [statuses, filterTier, filterZone, queryNorm]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(1, Math.min(3.4, z - Math.sign(e.deltaY) * 0.25)));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1.02) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const dx = (e.clientX - dragRef.current.sx) / zoom;
    const dy = (e.clientY - dragRef.current.sy) / zoom;
    setPan({
      x: Math.max(-220, Math.min(220, dragRef.current.px + dx)),
      y: Math.max(-180, Math.min(180, dragRef.current.py + dy)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="rounded-xl overflow-hidden bg-gradient-to-b from-[#071534] via-[#07142F] to-[#050E24] border border-[#2B4886]/55 shadow-inner flex flex-col">
      {/* Header matching the blue floorplan card in target-ui-night.png */}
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
            onClick={() => setZoom((z) => Math.min(3.4, z + 0.45))}
            title="Phóng to sơ đồ 2D"
            className="p-1 rounded bg-white/10 hover:bg-white/20 text-white"
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 0.45))}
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

      {/* Interactive Zoom/Pan SVG Floorplan Canvas */}
      <div
        className={`relative w-full select-none overflow-hidden ${compact ? 'h-[235px]' : 'h-[285px]'} ${
          zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <svg
          viewBox="0 0 600 432"
          className="w-full h-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <g
            transform={`translate(${300 + pan.x * zoom}, ${216 + pan.y * zoom}) scale(${zoom}) translate(-300, -216)`}
          >
            {/* Architectural Zone Containers & Walkways */}
            {/* Stage Curved Emblem ("SÂN KHẤU") */}
            <path
              d="M235 46 C235 28, 365 28, 365 46 L365 98 C345 128, 255 128, 235 98 Z"
              fill="#3F3223"
              stroke="#E8B951"
              strokeWidth="2.2"
            />
            <text
              x="300"
              y="72"
              textAnchor="middle"
              fill="#F9DE91"
              fontSize="16"
              fontWeight="700"
              fontFamily="Cormorant Garamond, serif"
            >
              Mơ Màng
            </text>
            <text
              x="300"
              y="92"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight="700"
              letterSpacing="1.2"
            >
              SÂN KHẤU
            </text>

            {/* Zone backdrop rectangles */}
            {/* Khu Lưới A3 + A4-A5 */}
            <rect x="64" y="54" width="132" height="84" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="126" y="67" textAnchor="middle" fill="#93C5FD" fontSize="9" fontWeight="700">
              A3 (LƯỚI TRÁI)
            </text>
            <text x="186" y="111" textAnchor="end" fill="#CBD5E1" fontSize="8.5" fontWeight="700">A4</text>
            <text x="186" y="127" textAnchor="end" fill="#CBD5E1" fontSize="8.5" fontWeight="700">A5</text>

            {/* A6 left outer terrace */}
            <rect x="26" y="54" width="32" height="122" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="42" y="172" textAnchor="middle" fill="#FDE68A" fontSize="9" fontWeight="700">A6</text>

            {/* A7-A9 & D1-D10 right-top grandstand */}
            <rect x="404" y="42" width="180" height="118" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="430" y="156" textAnchor="middle" fill="#E2E8F0" fontSize="8.5" fontWeight="700">A7-A9</text>
            <text x="516" y="156" textAnchor="middle" fill="#FDE68A" fontSize="9" fontWeight="700">D1 – D10</text>

            {/* Main horizontal walkway ("LỐI ĐI") */}
            <rect x="148" y="148" width="312" height="20" rx="4" fill="#23488C" opacity="0.85" />
            <text x="304" y="161" textAnchor="middle" fill="#DBEAFE" fontSize="9.5" fontWeight="700" letterSpacing="1.5">
              LỐI ĐI CHÍNH
            </text>

            {/* Center A1-A2 & Yellow LƯỚI VÕNG */}
            <rect x="150" y="174" width="304" height="58" rx="6" fill="#0C224D" stroke="#3B5B9A" strokeWidth="1" />
            <text x="157" y="187" fill="#F9A8D4" fontSize="8.5" fontWeight="700">A1</text>
            <text x="157" y="201" fill="#F9A8D4" fontSize="8.5" fontWeight="700">A2</text>
            <rect x="206" y="209" width="192" height="16" rx="4" fill="#D4A617" />
            <text x="302" y="220" textAnchor="middle" fill="#171206" fontSize="8.5" fontWeight="800" letterSpacing="0.8">
              LƯỚI VÕNG TRUNG TÂM
            </text>

            {/* Left wing B7-B12 & B5-B6 */}
            <rect x="24" y="186" width="116" height="222" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="66" y="420" textAnchor="middle" fill="#93C5FD" fontSize="9" fontWeight="700">B7 – B12</text>
            <text x="119" y="290" textAnchor="middle" fill="#FCA5A5" fontSize="8.5" fontWeight="700">B5-6</text>

            {/* Center B1-B4 covered gallery & bench */}
            <rect x="150" y="236" width="304" height="68" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="157" y="247" fill="#FCA5A5" fontSize="8" fontWeight="700">B1</text>
            <text x="157" y="261" fill="#FCA5A5" fontSize="8" fontWeight="700">B2</text>
            <text x="157" y="275" fill="#FCA5A5" fontSize="8" fontWeight="700">B3</text>
            <text x="157" y="295" fill="#F9A8D4" fontSize="8.5" fontWeight="700">B4</text>

            {/* Center bottom E0-E5 */}
            <rect x="150" y="310" width="304" height="94" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="157" y="323" fill="#FCA5A5" fontSize="8" fontWeight="700">E0</text>
            <text x="157" y="337" fill="#FCA5A5" fontSize="8" fontWeight="700">E1</text>
            <text x="157" y="365" fill="#93C5FD" fontSize="8" fontWeight="700">E3</text>
            <text x="157" y="393" fill="#93C5FD" fontSize="8" fontWeight="700">E5</text>

            {/* Right C (Tầng trên) + Stairs + E7-E12 */}
            <rect x="462" y="186" width="122" height="60" rx="6" fill="#0B214B" stroke="#E8B951" strokeWidth="1.2" />
            <text x="523" y="198" textAnchor="middle" fill="#F9DE91" fontSize="9.5" fontWeight="700">
              KHU C (TẦNG TRÊN)
            </text>

            <rect x="462" y="254" width="122" height="48" rx="5" fill="#1E3A6E" opacity="0.8" />
            <text x="523" y="282" textAnchor="middle" fill="#FDE68A" fontSize="9.5" fontWeight="700" letterSpacing="1.2">
              CẦU THANG
            </text>

            <rect x="462" y="310" width="122" height="94" rx="6" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="523" y="418" textAnchor="middle" fill="#FCD34D" fontSize="9" fontWeight="700">
              E7 – E12
            </text>

            {/* === ALL 868 INTERACTIVE INDIVIDUAL SVG SEATS === */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const isInCart = cartSet.has(seat.id);
              const isActive = activeSeatId === seat.id;
              const isHovered = hoveredSeatId === seat.id;

              const matchesFilter =
                (filterTier === 'ALL' || seat.tier === filterTier) &&
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                (!onlyAvailable || status === 'available') &&
                (!queryNorm || seat.id.toUpperCase().includes(queryNorm));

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

              const r = isInCart || isActive || isHovered ? 4.4 : 3.2;

              return (
                <g
                  key={seat.id}
                  className="cursor-pointer"
                  opacity={matchesFilter ? (status === 'sold' ? 0.45 : 1) : 0.14}
                  onMouseEnter={() => setHoveredSeat(seat.id)}
                  onMouseLeave={() => setHoveredSeat(null)}
                  onClick={(e) => {
                    e.stopPropagation();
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
                      r={6.8}
                      fill="none"
                      stroke={isInCart ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.6"
                    />
                  )}
                  <circle
                    cx={seat.map2D.x}
                    cy={seat.map2D.y}
                    r={r}
                    fill={fill}
                    stroke={isInCart ? '#141008' : 'rgba(255,255,255,0.28)'}
                    strokeWidth={isInCart ? 0.9 : 0.5}
                  />
                  {status === 'sold' && (
                    <path
                      d={`M${seat.map2D.x - 1.8} ${seat.map2D.y - 1.8} L${seat.map2D.x + 1.8} ${seat.map2D.y + 1.8}`}
                      stroke="#EF4444"
                      strokeWidth="0.9"
                    />
                  )}
                  <title>{`${seat.id} (${seat.zoneLabel} • ${seat.tier}) — ${
                    isInCart
                      ? 'Đang chọn'
                      : status === 'available'
                        ? 'Còn trống (Click chọn • Double-click ngồi thử)'
                        : status === 'sold'
                          ? 'Đã bán'
                          : 'Đang giữ chỗ'
                  }`}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Zoom level badge */}
        {zoom > 1.05 && (
          <div className="pointer-events-none absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/65 text-[9px] text-[#F9DE91] flex items-center gap-1">
            <Maximize2 className="w-2.5 h-2.5" /> {zoom.toFixed(1)}x (Kéo để di chuyển)
          </div>
        )}
      </div>

      {/* Ticket Tier Color Legend matching Target UI Screenshot */}
      <div className="px-2.5 py-2 bg-[#071127]/95 border-t border-white/10 grid grid-cols-4 gap-1 text-[10px]">
        {(['VVIP', 'VIP', 'Standard', 'Economy'] as const).map((tier) => (
          <div key={tier} className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-3.5 h-2.5 rounded-[3px] shrink-0"
              style={{ backgroundColor: TIER_META[tier].color }}
            />
            <span className="text-[#E2E8F0] truncate font-medium">{TIER_META[tier].shortLabel}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
