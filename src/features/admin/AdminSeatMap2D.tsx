import { useMemo, useRef, useState } from 'react';
import { CheckSquare, Maximize2, Minus, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { TIER_META } from '@/config/venueConfig';
import { ALL_SEATS, MACRO_ZONES, SEATS_BY_ID } from '@/data/seatsData';
import { getEffectiveSeatPricing } from '@/utils/seatPricing';
import type { SeatOverrideRecord, SeatStatus, ShowEvent, TicketTier } from '@/types/venue';

interface AdminSeatMap2DProps {
  show: ShowEvent;
  statuses: Record<string, SeatStatus>;
  overrides?: Record<string, SeatOverrideRecord>;
  selectedSeatIds: string[];
  onToggleSeat: (seatId: string) => void;
  onReplaceSelection?: (seatIds: string[]) => void;
  mode: 'pricing' | 'booking';
  maxSelected?: number;
}

/**
 * High-precision 2D SVG Seat Map for Admin Portal V2 (all 876 canonical seats matching official venue geometry).
 * - mode='pricing': Admin can click seats or entire zones to Lock/Unlock, Override Tier, or Set Custom VND Price.
 * - mode='booking': Staff/Agents pick available seats visually for Manual Booking or Atomic Seat Swap.
 */
export function AdminSeatMap2D({
  show,
  statuses,
  overrides,
  selectedSeatIds,
  onToggleSeat,
  onReplaceSelection,
  mode,
  maxSelected = 100,
}: AdminSeatMap2DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [filterZone, setFilterZone] = useState<string>('ALL');
  const [filterTier, setFilterTier] = useState<TicketTier | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredSeatId, setHoveredSeatId] = useState<string | null>(null);

  const dragRef = useRef<{ active: boolean; moved: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    moved: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const queryNorm = searchQuery.trim().toUpperCase();

  const stats = useMemo(() => {
    let available = 0;
    let sold = 0;
    let reserved = 0;
    let locked = 0;
    let customPriced = 0;
    for (const s of ALL_SEATS) {
      const st = statuses[s.id] ?? 'available';
      if (st === 'available') available++;
      else if (st === 'sold') sold++;
      else if (st === 'reserved') reserved++;
      else if (st === 'unavailable') locked++;
      const ov = overrides?.[s.id];
      if (ov && (ov.price_override != null || ov.tier_override)) {
        customPriced++;
      }
    }
    return { available, sold, reserved, locked, customPriced };
  }, [statuses, overrides]);

  const hoveredSeat = hoveredSeatId ? SEATS_BY_ID[hoveredSeatId] : null;
  const hoveredEff = hoveredSeat ? getEffectiveSeatPricing(show, hoveredSeat, overrides) : null;

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(1, Math.min(3.5, z - Math.sign(e.deltaY) * 0.25)));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1.02) return;
    dragRef.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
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

  const handleSelectFilteredZone = () => {
    if (!onReplaceSelection) return;
    const ids = ALL_SEATS.filter((s) => {
      const st = statuses[s.id] ?? 'available';
      if (mode === 'booking' && st !== 'available') return false;
      if (mode === 'pricing' && st === 'sold') return false;
      const eff = getEffectiveSeatPricing(show, s, overrides);
      if (filterZone !== 'ALL' && s.zoneLabel !== filterZone) return false;
      if (filterTier !== 'ALL' && eff.tier !== filterTier) return false;
      if (queryNorm && !s.id.toUpperCase().includes(queryNorm)) return false;
      return true;
    })
      .slice(0, maxSelected)
      .map((s) => s.id);
    onReplaceSelection(ids);
  };

  return (
    <div className="rounded-2xl overflow-hidden bg-[#060E21] border border-white/12 flex flex-col">
      {/* Map Controls Toolbar */}
      <div className="px-3 py-2 bg-[#0A1632] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ghế (A1-5, LV-1...)"
              className="pl-7 pr-2.5 py-1 rounded-lg bg-black/45 border border-white/15 text-[11px] text-white w-36 focus:border-[#E8B951] outline-none"
            />
          </div>

          <select
            value={filterZone}
            onChange={(e) => setFilterZone(e.target.value)}
            className="px-2 py-1 rounded-lg bg-black/45 border border-white/15 text-[11px] text-white"
          >
            <option value="ALL">Tất cả khu (876 ghế)</option>
            {MACRO_ZONES.map((z) => (
              <option key={z.label} value={z.label}>
                Khu {z.label} ({z.count} ghế)
              </option>
            ))}
          </select>

          <select
            value={filterTier}
            onChange={(e) => setFilterTier(e.target.value as TicketTier | 'ALL')}
            className="px-2 py-1 rounded-lg bg-black/45 border border-white/15 text-[11px] text-white"
          >
            <option value="ALL">Mọi hạng</option>
            <option value="VVIP">VVIP</option>
            <option value="VIP">VIP</option>
            <option value="Standard">Standard</option>
            <option value="Economy">Economy</option>
          </select>

          {mode === 'pricing' && onReplaceSelection && (filterZone !== 'ALL' || filterTier !== 'ALL' || queryNorm) && (
            <button
              type="button"
              onClick={handleSelectFilteredZone}
              className="px-2.5 py-1 rounded-lg bg-[#E8B951]/20 hover:bg-[#E8B951]/35 border border-[#E8B951]/45 text-[11px] font-bold text-[#F9DE91] flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-3 h-3" /> Chọn cả bộ lọc
            </button>
          )}

          {selectedSeatIds.length > 0 && onReplaceSelection && (
            <button
              type="button"
              onClick={() => onReplaceSelection([])}
              className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-[11px] text-red-200 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> Bỏ chọn ({selectedSeatIds.length})
            </button>
          )}
        </div>

        {/* Zoom Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 0.35))}
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/85 cursor-pointer"
            title="Thu nhỏ"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10.5px] font-mono text-[#F9DE91] w-9 text-center">{zoom.toFixed(1)}x</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, z + 0.35))}
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/85 cursor-pointer"
            title="Phóng to"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/18 text-white/85 cursor-pointer"
            title="Đặt lại góc nhìn"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Interactive SVG Floorplan */}
      <div
        className={`admin-keep-dark relative w-full aspect-[640/460] max-h-[520px] select-none overflow-hidden bg-gradient-to-b from-[#071430] to-[#040B1A] ${
          zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <svg viewBox="0 0 640 460" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <g transform={`translate(${320 + pan.x * zoom}, ${230 + pan.y * zoom}) scale(${zoom}) translate(-320, -230)`}>
            {/* Stage */}
            <ellipse cx="348" cy="140" rx="64" ry="44" fill="#3C2F22" stroke="#E8B951" strokeWidth="2.4" />
            <text x="348" y="134" textAnchor="middle" fill="#F9DE91" fontSize="16" fontWeight="700">
              Mơ Màng
            </text>
            <text x="348" y="154" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" letterSpacing="1.2">
              SÂN KHẤU
            </text>
            <rect x="328" y="185" width="40" height="34" rx="2" fill="#714C2C" stroke="#E8B951" strokeWidth="0.8" />

            {/* Main Horizontal Promenade */}
            <rect x="166" y="218" width="444" height="16" rx="3" fill="#E2E8F0" opacity="0.88" />
            <text x="280" y="229" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800">
              LỐI ĐI
            </text>
            <text x="486" y="229" textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="800">
              LỐI ĐI
            </text>

            {/* Left Cliff Zones */}
            <rect x="6" y="140" width="66" height="148" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="39" y="282" textAnchor="middle" fill="#93C5FD" fontSize="7.5" fontWeight="700">B12 – B7</text>
            <rect x="76" y="138" width="24" height="96" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="88" y="232" textAnchor="middle" fill="#CBD5E1" fontSize="8" fontWeight="700">A6</text>
            <rect x="104" y="144" width="124" height="32" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <text x="160" y="155" textAnchor="middle" fill="#FDE68A" fontSize="8.5" fontWeight="800">KHU LƯỚI (A3)</text>
            <rect x="102" y="180" width="160" height="38" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="256" y="196" textAnchor="end" fill="#FCA5A5" fontSize="8" fontWeight="700">A4</text>
            <text x="256" y="213" textAnchor="end" fill="#93C5FD" fontSize="8" fontWeight="700">A5</text>

            {/* Bar + B5-B6 + B1-B3 Left */}
            <rect x="166" y="238" width="90" height="24" rx="4" fill="#D4A617" />
            <text x="211" y="253" textAnchor="middle" fill="#171206" fontSize="8" fontWeight="800">QUẦY VÉ • BAR</text>
            <rect x="166" y="266" width="94" height="24" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="0.9" />
            <text x="172" y="276" fill="#CBD5E1" fontSize="7" fontWeight="700">B5</text>
            <text x="172" y="286" fill="#CBD5E1" fontSize="7" fontWeight="700">B6</text>
            <rect x="200" y="288" width="60" height="34" rx="4" fill="#0B214B" stroke="#3B5B9A" strokeWidth="0.9" />
            <text x="206" y="297" fill="#FCA5A5" fontSize="6.8" fontWeight="700">B1</text>
            <text x="206" y="307" fill="#93C5FD" fontSize="6.8" fontWeight="700">B2</text>
            <text x="206" y="317" fill="#93C5FD" fontSize="6.8" fontWeight="700">B3</text>

            {/* Center: A1, A2, LV, B1-B3, B4, E0-E5 */}
            <rect x="272" y="235" width="234" height="24" rx="4.5" fill="#0C224D" stroke="#EC008C" strokeWidth="1.1" />
            <text x="276" y="250" fill="#F9A8D4" fontSize="7.5" fontWeight="800">A1</text>
            <rect x="272" y="261.5" width="160" height="13.5" rx="4" fill="#13214A" stroke="#F472B6" strokeWidth="1" />
            <text x="276" y="271" fill="#FBCFE8" fontSize="7.2" fontWeight="800">A2</text>
            <rect x="272" y="277" width="234" height="13" rx="3.5" fill="#1C190B" stroke="#EAB308" strokeWidth="1" />
            <text x="276" y="286" fill="#FDE047" fontSize="6.8" fontWeight="800">LV</text>
            <text x="501" y="286" textAnchor="end" fill="#FDE047" fontSize="6.3" fontWeight="700">LƯỚI VÕNG</text>
            <rect x="272" y="290" width="256" height="32" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <rect x="272" y="334" width="268" height="30" rx="5" fill="#0B214B" stroke="#3B5B9A" strokeWidth="1" />
            <text x="276" y="352" fill="#E2E8F0" fontSize="8" fontWeight="700">B4</text>

            {/* E0-E5 & E7-E12 */}
            <rect x="184" y="370" width="360" height="76" rx="6" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
              <text key={lbl} x="188" y={383 + idx * 11} fill="#FDE68A" fontSize="7" fontWeight="700">
                {lbl}
              </text>
            ))}
            <rect x="88" y="290" width="66" height="146" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <text x="121" y="446" textAnchor="middle" fill="#FDBA74" fontSize="7.5" fontWeight="700">E12 – E7</text>

            {/* Right Wing: A7-A9, Khu C, D1-D2, D3-D10, Stairs */}
            <text x="444" y="208" textAnchor="middle" fill="#FCA5A5" fontSize="8" fontWeight="700">A7–A9</text>
            <rect x="476" y="96" width="46" height="76" rx="5" fill="#0B214B" stroke="#E8B951" strokeWidth="1.2" />
            <text x="499" y="92" textAnchor="middle" fill="#F9DE91" fontSize="8.5" fontWeight="800">KHU C</text>
            <rect x="478" y="208" width="52" height="24" rx="4" fill="#0B214B" stroke="#F97316" strokeWidth="0.9" />
            <text x="533" y="218" fill="#FCA5A5" fontSize="7" fontWeight="700">D1</text>
            <text x="533" y="228" fill="#FCA5A5" fontSize="7" fontWeight="700">D2</text>
            <rect x="530" y="48" width="90" height="172" rx="5" fill="#0B214B" stroke="#F97316" strokeWidth="1" />
            <rect x="532" y="136" width="86" height="10" rx="2" fill="#23488C" opacity="0.9" />
            <text x="575" y="143" textAnchor="middle" fill="#DBEAFE" fontSize="6.8" fontWeight="700">LỐI ĐI D</text>
            <text x="575" y="232" textAnchor="middle" fill="#FDBA74" fontSize="8" fontWeight="700">D3 – D10</text>
            <rect x="562" y="242" width="44" height="58" rx="4" fill="#714C2C" opacity="0.85" />
            <text x="584" y="274" textAnchor="middle" fill="#FDE68A" fontSize="7.5" fontWeight="800">CẦU THANG</text>

            {/* All 876 Canonical Interactive Seats */}
            {ALL_SEATS.map((seat) => {
              const status = statuses[seat.id] ?? 'available';
              const eff = getEffectiveSeatPricing(show, seat, overrides);
              const isSelected = selectedSet.has(seat.id);
              const isHovered = hoveredSeatId === seat.id;
              const matchesFilter =
                (filterZone === 'ALL' || seat.zoneLabel === filterZone) &&
                (filterTier === 'ALL' || eff.tier === filterTier) &&
                (!queryNorm || seat.id.toUpperCase().includes(queryNorm));

              const canClick =
                mode === 'pricing'
                  ? status !== 'sold'
                  : status === 'available' || isSelected;

              const fill = isSelected
                ? '#F9DE91'
                : status === 'sold'
                  ? '#334155'
                  : status === 'reserved'
                    ? '#D97706'
                    : status === 'unavailable'
                      ? '#1E293B'
                      : TIER_META[eff.tier].color;

              const r = isSelected || isHovered ? 4.3 : 3.0;

              return (
                <g
                  key={seat.id}
                  className={canClick ? 'cursor-pointer' : 'cursor-not-allowed'}
                  opacity={matchesFilter ? (status === 'sold' ? 0.48 : 1) : 0.14}
                  onMouseEnter={() => setHoveredSeatId(seat.id)}
                  onMouseLeave={() => setHoveredSeatId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) {
                      dragRef.current.moved = false;
                      return;
                    }
                    if (!canClick) return;
                    if (!isSelected && selectedSeatIds.length >= maxSelected) return;
                    onToggleSeat(seat.id);
                  }}
                >
                  {(isSelected || isHovered) && (
                    <circle
                      cx={seat.map2D.x}
                      cy={seat.map2D.y}
                      r={6.4}
                      fill="none"
                      stroke={isSelected ? '#F9DE91' : '#FFFFFF'}
                      strokeWidth="1.5"
                    />
                  )}
                  {(eff.hasCustomPrice || eff.hasCustomTier) && !isSelected && status === 'available' && (
                    <circle
                      cx={seat.map2D.x}
                      cy={seat.map2D.y}
                      r={4.7}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="1.0"
                    />
                  )}
                  <circle
                    cx={seat.map2D.x}
                    cy={seat.map2D.y}
                    r={r}
                    fill={fill}
                    stroke={
                      isSelected
                        ? '#141008'
                        : status === 'unavailable'
                          ? '#EF4444'
                          : 'rgba(255,255,255,0.28)'
                    }
                    strokeWidth={status === 'unavailable' ? 1.1 : 0.45}
                  />
                  {status === 'sold' && (
                    <path
                      d={`M${seat.map2D.x - 1.7} ${seat.map2D.y - 1.7} L${seat.map2D.x + 1.7} ${seat.map2D.y + 1.7}`}
                      stroke="#EF4444"
                      strokeWidth="0.9"
                    />
                  )}
                  <title>{`${seat.id} (Khu ${seat.zoneLabel} • ${eff.tier} • ${eff.price.toLocaleString('vi-VN')}đ${
                    eff.hasCustomPrice ? ' [Giá riêng]' : ''
                  }${eff.hasCustomTier ? ' [Đổi hạng]' : ''}) — ${
                    status === 'available'
                      ? 'Còn trống'
                      : status === 'sold'
                        ? 'Đã bán'
                        : status === 'reserved'
                          ? 'Đang giữ chỗ'
                          : 'Đang khóa'
                  }`}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Live Hovered Seat Pill */}
        {hoveredSeat && hoveredEff && (
          <div className="pointer-events-none absolute bottom-2 left-2 px-3 py-1.5 rounded-xl bg-[#070E1D]/92 border border-[#E8B951]/45 text-[11px] text-white shadow-xl flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: TIER_META[hoveredEff.tier].color }}
            />
            <span className="font-bold">{hoveredSeat.id}</span>
            <span className="text-white/60">Khu {hoveredSeat.zoneLabel}</span>
            <span className="font-bold text-[#F9DE91]">{hoveredEff.price.toLocaleString('vi-VN')}đ</span>
            {hoveredEff.hasCustomPrice && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[9.5px] font-bold">Giá riêng</span>
            )}
            <span className="text-[10px] text-white/65">
              •{' '}
              {(statuses[hoveredSeat.id] ?? 'available') === 'available'
                ? 'Trống'
                : statuses[hoveredSeat.id] === 'sold'
                  ? 'Đã bán'
                  : statuses[hoveredSeat.id] === 'reserved'
                    ? 'Đang giữ'
                    : 'Đang khóa'}
            </span>
          </div>
        )}

        {zoom > 1.05 && (
          <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/70 text-[10px] text-[#F9DE91] flex items-center gap-1">
            <Maximize2 className="w-3 h-3" /> {zoom.toFixed(1)}x (Kéo để di chuyển)
          </div>
        )}
      </div>

      {/* Legend & Live Counters */}
      <div className="px-3 py-2 bg-[#071127] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
        <div className="flex flex-wrap items-center gap-3">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1 text-white/80">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
              <b>{t}</b> ({Math.round(show.tierPrices[t] / 1000)}k)
            </span>
          ))}
          <span className="inline-flex items-center gap-1 text-[#F9DE91]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F9DE91]" /> Đang chọn
          </span>
          <span className="inline-flex items-center gap-1 text-white/60">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-600" /> Đã bán ({stats.sold})
          </span>
          <span className="inline-flex items-center gap-1 text-red-300">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-red-400" /> Khóa ({stats.locked})
          </span>
          {stats.customPriced > 0 && (
            <span className="inline-flex items-center gap-1 text-sky-300">
              <span className="w-2.5 h-2.5 rounded-full border border-sky-400" /> Giá/Hạng riêng ({stats.customPriced})
            </span>
          )}
        </div>
        <div className="text-white/60">
          Trống: <strong className="text-emerald-300">{stats.available}</strong> • Giữ chỗ:{' '}
          <strong className="text-amber-300">{stats.reserved}</strong>
        </div>
      </div>
    </div>
  );
}
