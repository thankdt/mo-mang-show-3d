import { useMemo, useRef, useState } from 'react';
import { CheckSquare, Maximize2, Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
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
    <div className="rounded-xl overflow-hidden bg-white border border-[#CBD5E1] shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex flex-col">
      {/* High-Contrast Toolbar (Clean 2-row responsive layout on Mobile!) */}
      <div className="p-3 sm:px-3.5 sm:py-2.5 bg-[#F8FAFC] border-b border-[#CBD5E1] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-36">
            <Search className="w-3.5 h-3.5 text-[#475569] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={2} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã ghế..."
              className="pl-8 pr-2.5 py-1.5 text-[13px] w-full"
            />
          </div>

          <div className="grid grid-cols-2 sm:contents gap-2">
            <select
              value={filterZone}
              onChange={(e) => setFilterZone(e.target.value)}
              className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
            >
              <option value="ALL">Mọi khu (869)</option>
              {MACRO_ZONES.map((z) => (
                <option key={z.label} value={z.label}>
                  Khu {z.label} ({z.count})
                </option>
              ))}
            </select>

            <select
              value={filterTier}
              onChange={(e) => setFilterTier(e.target.value as TicketTier | 'ALL')}
              className="w-full sm:w-auto px-2.5 py-1.5 text-[13px]"
            >
              <option value="ALL">Mọi hạng</option>
              <option value="VVIP">VVIP</option>
              <option value="VIP">VIP</option>
              <option value="Standard">Standard</option>
              <option value="Economy">Economy</option>
            </select>
          </div>

          {mode === 'pricing' && onReplaceSelection && (filterZone !== 'ALL' || filterTier !== 'ALL' || queryNorm) && (
            <button
              type="button"
              onClick={handleSelectFilteredZone}
              className="apple-btn-primary min-h-[38px] sm:min-h-0 px-3 py-1.5 text-[12.5px] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" /> Chọn theo lọc
            </button>
          )}

          {selectedSeatIds.length > 0 && onReplaceSelection && (
            <button
              type="button"
              onClick={() => onReplaceSelection([])}
              className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FCA5A5] hover:bg-[#FEE2E2] text-[12.5px] font-semibold text-[#B91C1C] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Bỏ chọn ({selectedSeatIds.length})
            </button>
          )}
        </div>

        {/* Zoom Controls — Comfortable 36x36 mobile tap targets */}
        <div className="inline-flex items-center justify-between sm:justify-start gap-1 bg-[#E2E8F0] border border-[#CBD5E1] p-1 rounded-xl self-stretch sm:self-auto">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, z - 0.35))}
            className="min-w-[36px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[#1E293B] hover:bg-white cursor-pointer"
            title="Thu nhỏ"
          >
            <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
          </button>
          <span className="text-[12.5px] font-bold tabular-nums text-[#0F172A] px-2 text-center">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, z + 0.35))}
            className="min-w-[36px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[#1E293B] hover:bg-white cursor-pointer"
            title="Phóng to"
          >
            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="min-w-[36px] min-h-[34px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[#1E293B] hover:bg-white cursor-pointer"
            title="Đặt lại"
          >
            <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Crisp Blueprint SVG Floorplan */}
      <div
        className={`admin-keep-dark relative w-full aspect-[640/460] max-h-[500px] select-none overflow-hidden bg-gradient-to-b from-[#0C1629] to-[#08101E] ${
          zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <svg viewBox="2 6 624 446" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
          <g transform={`translate(${320 + pan.x * zoom}, ${230 + pan.y * zoom}) scale(${zoom}) translate(-320, -230)`}>
            {/* Stage */}
            <ellipse cx="348" cy="140" rx="64" ry="44" fill="#2A231B" stroke="#E8B951" strokeWidth="2.2" />
            <text x="348" y="134" textAnchor="middle" fill="#F9DE91" fontSize="15" fontWeight="700">
              Mơ Màng
            </text>
            <text x="348" y="153" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700" letterSpacing="1.2">
              SÂN KHẤU
            </text>
            <rect x="328" y="185" width="40" height="34" rx="2" fill="#5A3E24" stroke="#E8B951" strokeWidth="0.8" />

            {/* Main Horizontal Promenade */}
            <rect x="166" y="218" width="444" height="13" rx="2.5" fill="#E2E8F0" opacity="0.92" />
            <text x="272" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="800">LỐI ĐI</text>
            <text x="488" y="227.5" textAnchor="middle" fill="#0F172A" fontSize="8.8" fontWeight="800">LỐI ĐI</text>

            {/* Left Cliff Zones: B12–B7 + BỒN HOA, A6, KHU LƯỚI A3, A4–A5 */}
            <rect x="6" y="143" width="62" height="140" rx="4" fill="#10213D" stroke="#334E7B" strokeWidth="1" />
            <rect x="8.5" y="251.5" width="28" height="14.5" rx="2" fill="#0C1B36" stroke="#334E7B" strokeWidth="0.8" />
            <text x="22.5" y="260.8" textAnchor="middle" fill="#CBD5E1" fontSize="4.9" fontWeight="700">BỒN HOA</text>
            <text x="37" y="276.5" textAnchor="middle" fill="#93C5FD" fontSize="6.6" fontWeight="700">B12 – B7</text>

            <rect x="76" y="143" width="24" height="87" rx="4" fill="#10213D" stroke="#334E7B" strokeWidth="1" />
            <text x="88" y="226.5" textAnchor="middle" fill="#CBD5E1" fontSize="7.4" fontWeight="700">A6</text>

            <rect x="104" y="143" width="134" height="30" rx="4" fill="#10213D" stroke="#60A5FA" strokeWidth="1" />
            <text x="164" y="155" textAnchor="middle" fill="#DBEAFE" fontSize="8" fontWeight="700">KHU LƯỚI (A3)</text>

            <rect x="103" y="179" width="166" height="34" rx="4" fill="#10213D" stroke="#334E7B" strokeWidth="1" />
            <text x="266" y="193" textAnchor="end" fill="#FCA5A5" fontSize="7.4" fontWeight="700">A4</text>
            <text x="266" y="207.5" textAnchor="end" fill="#93C5FD" fontSize="7.4" fontWeight="700">A5</text>

            {/* Bar + B5-B6 + B1-B3 Left */}
            <rect x="166" y="238" width="91" height="22" rx="3.5" fill="#D4A617" />
            <text x="211.5" y="252" textAnchor="middle" fill="#171206" fontSize="7.4" fontWeight="700">QUẦY VÉ • BAR</text>
            <rect x="164" y="266" width="94" height="21.5" rx="4" fill="#10213D" stroke="#334E7B" strokeWidth="0.9" />
            <text x="167" y="274.5" fill="#CBD5E1" fontSize="6.5" fontWeight="600">B5</text>
            <text x="167" y="283.5" fill="#CBD5E1" fontSize="6.5" fontWeight="600">B6</text>
            <rect x="197" y="289" width="60" height="30" rx="4" fill="#10213D" stroke="#334E7B" strokeWidth="0.9" />
            <text x="200" y="296.5" fill="#FCA5A5" fontSize="6.4" fontWeight="600">B1</text>
            <text x="200" y="306" fill="#93C5FD" fontSize="6.4" fontWeight="600">B2</text>
            <text x="200" y="315.5" fill="#93C5FD" fontSize="6.4" fontWeight="600">B3</text>

            {/* Center: Unified A1–A2 (3 front rows), Golden LƯỚI VÕNG below A2, B1–B3, B4, E0–E5 */}
            <rect x="270" y="234" width="234" height="34" rx="4" fill="#122347" stroke="#EC008C" strokeWidth="1" />
            <text x="273" y="248" fill="#F9A8D4" fontSize="7" fontWeight="700">A1</text>
            <text x="273" y="262.5" fill="#F9A8D4" fontSize="7" fontWeight="700">A2</text>
            <rect x="282" y="271.5" width="194" height="13" rx="2.5" fill="#EAB308" opacity="0.92" />
            <text x="379" y="280.5" textAnchor="middle" fill="#0F172A" fontSize="7.2" fontWeight="800" letterSpacing="0.8">LƯỚI VÕNG</text>
            <rect x="270" y="288" width="254" height="31" rx="4.5" fill="#10213D" stroke="#334E7B" strokeWidth="1" />
            <rect x="270" y="335" width="268" height="28" rx="4.5" fill="#10213D" stroke="#334E7B" strokeWidth="1" />
            <text x="273" y="351" fill="#E2E8F0" fontSize="7.8" fontWeight="600">B4</text>

            {/* E0-E5 & E7-E12 */}
            <rect x="180" y="371" width="363" height="73" rx="5.5" fill="#10213D" stroke="#F59E0B" strokeWidth="0.9" />
            {['E0', 'E1', 'E2', 'E3', 'E4', 'E5'].map((lbl, idx) => (
              <text key={lbl} x="183" y={381.5 + idx * 11.2} fill="#FDE68A" fontSize="6.8" fontWeight="600">
                {lbl}
              </text>
            ))}
            <rect x="87" y="297" width="68" height="145" rx="4.5" fill="#10213D" stroke="#F59E0B" strokeWidth="0.9" />
            <text x="121" y="438" textAnchor="middle" fill="#FDBA74" fontSize="7.2" fontWeight="700">E12 – E7</text>

            {/* Right Wing */}
            <text x="442" y="209" textAnchor="middle" fill="#FCA5A5" fontSize="7.6" fontWeight="600">A7–A9</text>
            <rect x="476" y="96" width="45" height="74" rx="4.5" fill="#10213D" stroke="#E8B951" strokeWidth="1" />
            <text x="498.5" y="92" textAnchor="middle" fill="#F9DE91" fontSize="8" fontWeight="700">KHU C</text>
            <rect x="477" y="189" width="46" height="24" rx="3.5" fill="#10213D" stroke="#F59E0B" strokeWidth="0.9" />
            <text x="474" y="198" textAnchor="end" fill="#FCA5A5" fontSize="6.6" fontWeight="700">D1</text>
            <text x="474" y="208" textAnchor="end" fill="#FCA5A5" fontSize="6.6" fontWeight="700">D2</text>
            <rect x="533" y="45" width="83" height="173" rx="4.5" fill="#10213D" stroke="#F59E0B" strokeWidth="0.9" />
            <rect x="534" y="133.5" width="69" height="10" rx="1.5" fill="#23488C" opacity="0.95" />
            <text x="568.5" y="140.8" textAnchor="middle" fill="#DBEAFE" fontSize="6.2" fontWeight="700">LỐI ĐI</text>
            <text x="574" y="227" textAnchor="middle" fill="#0F172A" fontSize="6.8" fontWeight="800">D3 – D10</text>
            <rect x="574" y="239" width="26" height="70" rx="3.5" fill="#5A3E24" opacity="0.9" />
            <text
              x="587"
              y="274"
              textAnchor="middle"
              fill="#FDE68A"
              fontSize="7"
              fontWeight="700"
              transform="rotate(-90 587 274)"
            >
              CẦU THANG
            </text>

            {/* 869 Canonical Interactive Seats */}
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
                mode === 'pricing' ? status !== 'sold' : status === 'available' || isSelected;

              const fill = isSelected
                ? '#FFFFFF'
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
                      stroke={isSelected ? '#38BDF8' : '#FFFFFF'}
                      strokeWidth="1.6"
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
                        ? '#0071E3'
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
                  <title>{`${seat.id} (Khu ${seat.zoneLabel} • ${eff.tier} • ${eff.price.toLocaleString('vi-VN')}đ)`}</title>
                </g>
              );
            })}
          </g>
        </svg>

        {hoveredSeat && hoveredEff && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-black/80 backdrop-blur-md border border-white/15 text-[12px] text-white shadow-lg flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: TIER_META[hoveredEff.tier].color }}
            />
            <span className="font-semibold">{hoveredSeat.id}</span>
            <span className="text-white/65">Khu {hoveredSeat.zoneLabel}</span>
            <span className="font-semibold text-[#F9DE91] tabular-nums">{hoveredEff.price.toLocaleString('vi-VN')}đ</span>
            {hoveredEff.hasCustomPrice && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200 text-[10px] font-medium">Giá riêng</span>
            )}
          </div>
        )}

        {zoom > 1.05 && (
          <div className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 text-[11px] text-white/90 flex items-center gap-1">
            <Maximize2 className="w-3 h-3" /> {zoom.toFixed(1)}x
          </div>
        )}
      </div>

      {/* Crisp Legend Bar */}
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#CBD5E1] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#334155]">
        <div className="flex flex-wrap items-center gap-3.5">
          {(['VVIP', 'VIP', 'Standard', 'Economy'] as TicketTier[]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: TIER_META[t].color }} />
              <span className="font-bold text-[#0F172A]">{t}</span>
              <span className="text-[#475569] font-medium tabular-nums">{Math.round(show.tierPrices[t] / 1000)}k</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-[#0071E3]" /> Đang chọn
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Đã bán ({stats.sold})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-red-500" /> Khóa ({stats.locked})
          </span>
        </div>
        <div className="tabular-nums text-[#334155] font-medium">
          Trống <strong className="text-[#0F172A] font-bold">{stats.available}</strong> • Giữ chỗ{' '}
          <strong className="text-[#0F172A] font-bold">{stats.reserved}</strong>
        </div>
      </div>
    </div>
  );
}
